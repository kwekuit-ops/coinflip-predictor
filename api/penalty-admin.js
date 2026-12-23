import { getAuthenticatedSupabase, getSupabaseAdmin, setCors } from './_moolre.js';

export default async function handler(req, res) {
  setCors(req, res);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    const { user } = await getAuthenticatedSupabase(req);
    if (!user) {
      return res.status(401).json({ ok: false, error: 'Not authenticated' });
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return res.status(500).json({ ok: false, error: 'Server database configuration missing.' });
    }

    // Strict admin authorization check
    const { data: prof } = await admin
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .single();

    if (!prof?.is_admin) {
      return res.status(403).json({ ok: false, error: 'Admin access required.' });
    }

    // GET: Admin monitoring overview, uploads, extracted data, logs, mode performance, dataset counts
    if (req.method === 'GET') {
      const [
        { data: uploads },
        { data: predictions },
        { data: logs },
        { data: tokenTxs },
        { data: histRecords },
      ] = await Promise.all([
        admin
          .from('penalty_screenshot_uploads')
          .select('*, extracted:penalty_extracted_data(*)')
          .order('created_at', { ascending: false })
          .limit(40),
        admin
          .from('penalty_predictions')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
        admin
          .from('penalty_analysis_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(60),
        admin
          .from('token_transactions')
          .select('amount, feature_name, created_at')
          .eq('feature_name', 'Penalty Screenshot Predictor'),
        admin
          .from('penalty_historical_records')
          .select('id, game_mode, grid_row, grid_col, position_code, kick_number, goalkeeper_zone, scored, source, created_at')
          .order('created_at', { ascending: false })
          .limit(500),
      ]);

      const allPreds = predictions || [];
      const allUploads = uploads || [];
      const allLogs = logs || [];
      const allHist = histRecords || [];

      const totalTokensConsumed = (tokenTxs || []).reduce(
        (sum, t) => sum + Math.abs(Number(t.amount) || 0),
        0
      );

      const computeModeStats = (mode) => {
        const modePreds = allPreds.filter((p) => p.game_mode === mode);
        const withOutcome = modePreds.filter((p) => p.actual_outcome);
        const scored = withOutcome.filter((p) => p.actual_outcome === 'scored').length;
        const modeHist = allHist.filter((h) => h.game_mode === mode);
        return {
          totalPredictions: modePreds.length,
          recommendedCount: modePreds.filter((p) => p.recommendation_status === 'recommended').length,
          insufficientCount: modePreds.filter((p) => p.recommendation_status === 'insufficient_evidence').length,
          outcomesRecorded: withOutcome.length,
          scoredCount: scored,
          empiricalHitRate: withOutcome.length > 0 ? Number((scored / withOutcome.length).toFixed(4)) : null,
          historicalRecordsCount: modeHist.length,
        };
      };

      // Sign latest 20 upload thumbnails for admin inspection
      const uploadsWithUrls = await Promise.all(
        allUploads.slice(0, 20).map(async (u) => {
          let screenshotUrl = null;
          if (u.storage_path) {
            const { data: signed } = await admin.storage
              .from('penalty-screenshots')
              .createSignedUrl(u.storage_path, 3600);
            screenshotUrl = signed?.signedUrl || null;
          }
          return { ...u, screenshotUrl };
        })
      );

      return res.status(200).json({
        ok: true,
        summary: {
          totalUploads: allUploads.length,
          validUploads: allUploads.filter((u) => u.status === 'valid').length,
          rejectedUploads: allUploads.filter((u) => u.status === 'rejected' || u.status === 'failed').length,
          totalPredictions: allPreds.length,
          totalTokensConsumed,
          failedLogsCount: allLogs.filter((l) => l.status === 'error' || l.status === 'rejected').length,
          byMode: {
            single_shot: computeModeStats('single_shot'),
            series: computeModeStats('series'),
          },
        },
        uploads: uploadsWithUrls,
        predictions: allPreds.slice(0, 40),
        logs: allLogs,
        recentDataset: allHist.slice(0, 50),
      });
    }

    // POST: Manage historical datasets (add single record, bulk import JSON/CSV rows, or delete record)
    if (req.method === 'POST') {
      const { action, record, records, recordId } = req.body || {};

      if (action === 'add_record' && record) {
        const row = Number(record.grid_row);
        const col = Number(record.grid_col);
        if (
          !['single_shot', 'series'].includes(record.game_mode) ||
          row < 1 || row > 3 || col < 1 || col > 5 ||
          typeof record.scored !== 'boolean'
        ) {
          return res.status(400).json({ ok: false, error: 'Invalid historical record fields.' });
        }

        const { data, error } = await admin
          .from('penalty_historical_records')
          .insert({
            game_mode: record.game_mode,
            grid_row: row,
            grid_col: col,
            position_code: `R${row}C${col}`,
            kick_number: record.kick_number ? Number(record.kick_number) : null,
            goalkeeper_zone: record.goalkeeper_zone || null,
            scored: record.scored,
            source: record.source || 'admin_manual',
            created_by: user.id,
          })
          .select('*')
          .single();

        if (error) return res.status(500).json({ ok: false, error: error.message });
        return res.status(200).json({ ok: true, record: data });
      }

      if (action === 'import_records' && Array.isArray(records)) {
        const sanitized = [];
        for (const r of records.slice(0, 500)) {
          const row = Number(r.grid_row);
          const col = Number(r.grid_col);
          if (
            ['single_shot', 'series'].includes(r.game_mode) &&
            row >= 1 && row <= 3 &&
            col >= 1 && col <= 5 &&
            typeof r.scored === 'boolean'
          ) {
            sanitized.push({
              game_mode: r.game_mode,
              grid_row: row,
              grid_col: col,
              position_code: `R${row}C${col}`,
              kick_number: r.kick_number ? Number(r.kick_number) : null,
              goalkeeper_zone: r.goalkeeper_zone || null,
              scored: r.scored,
              source: r.source || 'admin_bulk_import',
              created_by: user.id,
            });
          }
        }

        if (sanitized.length === 0) {
          return res.status(400).json({ ok: false, error: 'No valid records found in import payload.' });
        }

        const { error } = await admin.from('penalty_historical_records').insert(sanitized);
        if (error) return res.status(500).json({ ok: false, error: error.message });
        return res.status(200).json({ ok: true, importedCount: sanitized.length });
      }

      if (action === 'delete_record' && recordId) {
        const { error } = await admin
          .from('penalty_historical_records')
          .delete()
          .eq('id', recordId);
        if (error) return res.status(500).json({ ok: false, error: error.message });
        return res.status(200).json({ ok: true });
      }

      return res.status(400).json({ ok: false, error: 'Unsupported admin action.' });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('[penalty-admin] error:', err);
    return res.status(500).json({ ok: false, error: err.message || 'Internal error' });
  }
}
