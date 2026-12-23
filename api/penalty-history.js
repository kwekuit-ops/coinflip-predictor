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

    // GET: Fetch user's prediction history (revisiting past predictions costs 0 tokens)
    if (req.method === 'GET') {
      const { data: predictions, error } = await admin
        .from('penalty_predictions')
        .select(`
          *,
          upload:penalty_screenshot_uploads(id, storage_path, file_mime, image_width, image_height, status, created_at),
          extracted:penalty_extracted_data(detected_mode, goalkeeper_position, kick_number, extraction_confidence, raw_notes, other_signals)
        `)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(30);

      if (error) {
        return res.status(500).json({ ok: false, error: error.message });
      }

      // Generate short-lived private signed URLs for each stored screenshot
      const enriched = await Promise.all(
        (predictions || []).map(async (item) => {
          let screenshotUrl = null;
          const path = item.upload?.storage_path;
          if (path) {
            const { data: signed } = await admin.storage
              .from('penalty-screenshots')
              .createSignedUrl(path, 3600);
            screenshotUrl = signed?.signedUrl || null;
          }
          return { ...item, screenshotUrl };
        })
      );

      return res.status(200).json({ ok: true, predictions: enriched });
    }

    // POST: Record actual outcome ('scored' | 'saved' | 'missed') on a past prediction
    if (req.method === 'POST') {
      const { predictionId, actualOutcome } = req.body || {};
      if (!predictionId || !['scored', 'saved', 'missed'].includes(actualOutcome)) {
        return res.status(400).json({
          ok: false,
          error: 'Valid predictionId and actualOutcome (scored, saved, missed) are required.',
        });
      }

      const { data: existing, error: fetchErr } = await admin
        .from('penalty_predictions')
        .select('id, user_id, game_mode, recommended_row, recommended_col, recommended_position, actual_outcome, extracted_id')
        .eq('id', predictionId)
        .eq('user_id', user.id)
        .single();

      if (fetchErr || !existing) {
        return res.status(404).json({ ok: false, error: 'Prediction record not found.' });
      }

      const alreadyRecorded = Boolean(existing.actual_outcome);

      const { data: updated, error: updateErr } = await admin
        .from('penalty_predictions')
        .update({
          actual_outcome: actualOutcome,
          outcome_recorded_at: new Date().toISOString(),
        })
        .eq('id', predictionId)
        .eq('user_id', user.id)
        .select('*')
        .single();

      if (updateErr) {
        return res.status(500).json({ ok: false, error: updateErr.message });
      }

      // If this is the first time recording an outcome for a recommended cell, append to historical dataset
      if (!alreadyRecorded && existing.recommended_row && existing.recommended_col) {
        const { data: ext } = await admin
          .from('penalty_extracted_data')
          .select('kick_number, goalkeeper_position')
          .eq('id', existing.extracted_id)
          .maybeSingle();

        await admin.from('penalty_historical_records').insert({
          game_mode: existing.game_mode,
          grid_row: existing.recommended_row,
          grid_col: existing.recommended_col,
          position_code: existing.recommended_position || `R${existing.recommended_row}C${existing.recommended_col}`,
          kick_number: ext?.kick_number ?? null,
          goalkeeper_zone: ext?.goalkeeper_position ?? null,
          scored: actualOutcome === 'scored',
          source: 'user_reported_outcome',
          created_by: user.id,
        });
      }

      return res.status(200).json({ ok: true, prediction: updated });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('[penalty-history] error:', err);
    return res.status(500).json({ ok: false, error: err.message || 'Internal error' });
  }
}
