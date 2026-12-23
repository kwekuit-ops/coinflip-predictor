import { useState, useEffect, useCallback } from 'react';
import {
  RefreshCw,
  Loader2,
  AlertCircle,
  Upload,
  Trash2,
  Plus,
  Image as ImageIcon,
} from 'lucide-react';
import {
  fetchPenaltyAdminOverview,
  addPenaltyHistoricalRecord,
  importPenaltyHistoricalRecords,
  deletePenaltyHistoricalRecord,
} from '../utils/penaltyApi';

export default function PenaltyAdminPanel() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [subTab, setSubTab] = useState('overview'); // 'overview' | 'uploads' | 'dataset' | 'logs'

  // Single historical record form & 1-tap visual logger
  const [formMode, setFormMode] = useState('single_shot');
  const [formScored, setFormScored] = useState(true);
  const [formKick, setFormKick] = useState('');
  const [tappingCell, setTappingCell] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Bulk CSV/JSON import text
  const [bulkText, setBulkText] = useState('');
  const [bulkNotice, setBulkNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchPenaltyAdminOverview();
      setData(res);
    } catch (err) {
      setError(err.message || 'Could not load Penalty admin data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleQuickTapCell = async (row, col) => {
    const code = `R${row}C${col}`;
    if (submitting) return;
    setTappingCell(code);
    setSubmitting(true);
    setError('');
    setBulkNotice('');
    try {
      await addPenaltyHistoricalRecord({
        game_mode: formMode,
        grid_row: row,
        grid_col: col,
        scored: formScored,
        kick_number: formMode === 'series' && formKick ? Number(formKick) : null,
        source: 'admin_quick_tap',
      });
      setBulkNotice(
        `Logged ${formMode === 'series' ? 'Series' : 'Single Shot'} · ${code} (${
          formScored ? 'Scored' : 'Saved/Missed'
        }).`
      );
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setTappingCell(null);
      setSubmitting(false);
    }
  };

  const handleBulkImport = async () => {
    const raw = bulkText.trim();
    if (!raw) return;
    setSubmitting(true);
    setError('');
    setBulkNotice('');
    try {
      let parsed = [];
      if (raw.startsWith('[')) {
        parsed = JSON.parse(raw);
      } else {
        // CSV lines: game_mode,grid_row,grid_col,scored[,kick_number]
        const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        for (const line of lines) {
          if (line.toLowerCase().startsWith('game_mode')) continue;
          const [mode, rowStr, colStr, scoredStr, kickStr] = line.split(',').map((s) => s.trim());
          parsed.push({
            game_mode: mode,
            grid_row: Number(rowStr),
            grid_col: Number(colStr),
            scored: scoredStr === 'true' || scoredStr === '1' || scoredStr?.toLowerCase() === 'scored',
            kick_number: kickStr ? Number(kickStr) : null,
          });
        }
      }
      const count = await importPenaltyHistoricalRecords(parsed);
      setBulkText('');
      setBulkNotice(`Imported ${count} validated historical records.`);
      await load();
    } catch (err) {
      setError(err.message || 'Bulk import failed. Check CSV/JSON format.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRecord = async (id) => {
    try {
      await deletePenaltyHistoricalRecord(id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading && !data) {
    return (
      <div className="py-12 flex flex-col items-center justify-center gap-2 text-zinc-500">
        <Loader2 size={22} className="animate-spin" />
        <span className="text-xs">Loading Penalty analytics…</span>
      </div>
    );
  }

  const s = data?.summary;

  return (
    <div className="space-y-4">
      {/* Sub-navigation & Refresh */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'uploads', label: `Uploads (${data?.uploads?.length || 0})` },
            { id: 'dataset', label: 'Dataset' },
            { id: 'logs', label: `Logs (${data?.logs?.length || 0})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-colors shrink-0 cursor-pointer ${
                subTab === t.id
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-white/[0.03] border-white/8 text-zinc-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-zinc-300 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          <span>Sync</span>
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 text-xs">
          <AlertCircle size={14} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* OVERVIEW & MODE PERFORMANCE */}
      {subTab === 'overview' && s && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3">
              <p className="text-[10px] text-zinc-500 uppercase font-semibold">Tokens Consumed</p>
              <p className="font-display text-xl font-black text-yellow-400 tabular-nums mt-0.5">
                {s.totalTokensConsumed}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3">
              <p className="text-[10px] text-zinc-500 uppercase font-semibold">Valid Uploads</p>
              <p className="font-display text-xl font-black text-emerald-400 tabular-nums mt-0.5">
                {s.validUploads}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3">
              <p className="text-[10px] text-zinc-500 uppercase font-semibold">Rejected / Failed</p>
              <p className="font-display text-xl font-black text-red-400 tabular-nums mt-0.5">
                {s.rejectedUploads}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3">
              <p className="text-[10px] text-zinc-500 uppercase font-semibold">Predictions</p>
              <p className="font-display text-xl font-black text-white tabular-nums mt-0.5">
                {s.totalPredictions}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { key: 'single_shot', label: 'Single Shot Mode' },
              { key: 'series', label: 'Series Mode' },
            ].map(({ key, label }) => {
              const m = s.byMode?.[key] || {};
              return (
                <div key={key} className="rounded-2xl bg-white/[0.03] border border-white/8 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-white">{label}</h4>
                    <span className="text-[10px] font-mono text-emerald-400">
                      {m.historicalRecordsCount || 0} dataset rows
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-zinc-400">
                    <div>Recommended: <strong className="text-white">{m.recommendedCount || 0}</strong></div>
                    <div>Insufficient: <strong className="text-amber-300">{m.insufficientCount || 0}</strong></div>
                    <div>Logged Outcomes: <strong className="text-white">{m.outcomesRecorded || 0}</strong></div>
                    <div>
                      Empirical Hit:{' '}
                      <strong className="text-emerald-400">
                        {typeof m.empiricalHitRate === 'number'
                          ? `${(m.empiricalHitRate * 100).toFixed(1)}%`
                          : '—'}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* UPLOADS & EXTRACTED DATA */}
      {subTab === 'uploads' && (
        <div className="space-y-2.5">
          {(data?.uploads || []).length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-8">No screenshot uploads yet.</p>
          ) : (
            data.uploads.map((u) => {
              const ext = Array.isArray(u.extracted) ? u.extracted[0] : u.extracted;
              return (
                <div
                  key={u.id}
                  className="rounded-xl bg-white/[0.03] border border-white/8 p-3 flex items-start gap-3"
                >
                  {u.screenshotUrl ? (
                    <a href={u.screenshotUrl} target="_blank" rel="noopener noreferrer" className="shrink-0">
                      <img
                        src={u.screenshotUrl}
                        alt="Upload"
                        className="w-12 h-16 rounded-lg object-cover border border-white/10 bg-black"
                      />
                    </a>
                  ) : (
                    <div className="w-12 h-16 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-zinc-600 shrink-0">
                      <ImageIcon size={16} />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1 text-xs">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                          u.status === 'valid'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-red-500/20 text-red-300'
                        }`}
                      >
                        {u.status}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-300 uppercase">{u.game_mode}</span>
                      <span className="text-[10px] text-zinc-500 font-mono">
                        {u.image_width}×{u.image_height}
                      </span>
                    </div>
                    {ext && (
                      <p className="text-[11px] text-zinc-400">
                        Keeper: <strong className="text-white">{ext.goalkeeper_position || 'None'}</strong> · Kick:{' '}
                        <strong className="text-white">{ext.kick_number || 'None'}</strong> · Conf:{' '}
                        <strong className="text-emerald-400">
                          {Math.round(Number(ext.extraction_confidence || 0) * 100)}%
                        </strong>
                      </p>
                    )}
                    {u.rejection_reason && (
                      <p className="text-[11px] text-red-300">{u.rejection_reason}</p>
                    )}
                    <p className="text-[10px] text-zinc-500 font-mono truncate">
                      User: {u.user_id?.slice(0, 8)}… · {new Date(u.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* DATASET MANAGER */}
      {subTab === 'dataset' && (
        <div className="space-y-4">
          {/* 1-Tap Visual 3×5 Goal Logger */}
          <div className="rounded-2xl bg-white/[0.03] border border-emerald-500/25 p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Plus size={13} className="text-emerald-400" />
                  1-Tap Visual Goal Logger
                </h4>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Select mode &amp; outcome, then tap any goal zone to record a real shot instantly.
                </p>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono">
                <span className="px-2 py-0.5 rounded bg-white/8 text-zinc-300">
                  Single: <strong className="text-emerald-400">{s?.byMode?.single_shot?.historicalRecordsCount || 0}/10</strong>
                </span>
                <span className="px-2 py-0.5 rounded bg-white/8 text-zinc-300">
                  Series: <strong className="text-emerald-400">{s?.byMode?.series?.historicalRecordsCount || 0}/10</strong>
                </span>
              </div>
            </div>

            {/* Mode + Outcome Toggles */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div className="flex bg-black/50 p-1 rounded-lg border border-white/10">
                {[
                  { id: 'single_shot', label: 'Single Shot' },
                  { id: 'series', label: 'Series' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setFormMode(m.id)}
                    className={`flex-1 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                      formMode === m.id ? 'bg-yellow-400 text-black' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex bg-black/50 p-1 rounded-lg border border-white/10">
                <button
                  type="button"
                  onClick={() => setFormScored(true)}
                  className={`flex-1 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    formScored ? 'bg-emerald-500 text-black' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Scored
                </button>
                <button
                  type="button"
                  onClick={() => setFormScored(false)}
                  className={`flex-1 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    !formScored ? 'bg-red-500 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Saved/Miss
                </button>
              </div>

              {formMode === 'series' && (
                <select
                  value={formKick}
                  onChange={(e) => setFormKick(e.target.value)}
                  className="col-span-2 sm:col-span-1 bg-black/50 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="">Any Kick #</option>
                  <option value="1">Kick #1 (1.76x)</option>
                  <option value="2">Kick #2 (3.30x)</option>
                  <option value="3">Kick #3 (7.08x)</option>
                  <option value="4">Kick #4 (15.17x)</option>
                  <option value="5">Kick #5 (45.52x)</option>
                </select>
              )}
            </div>

            {/* Interactive 3×5 Goal Grid */}
            <div className="rounded-t-xl border-t-4 border-x-4 border-zinc-300/75 bg-[#0e131b] p-2.5 sm:p-3">
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {[1, 2, 3].map((row) =>
                  [1, 2, 3, 4, 5].map((col) => {
                    const code = `R${row}C${col}`;
                    const isBusy = tappingCell === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        disabled={submitting}
                        onClick={() => handleQuickTapCell(row, col)}
                        className={`aspect-square rounded-full border text-[10px] sm:text-[11px] font-mono font-bold flex flex-col items-center justify-center transition-all active:scale-95 cursor-pointer disabled:opacity-50 ${
                          isBusy
                            ? 'bg-emerald-500 text-black border-emerald-300'
                            : formScored
                            ? 'bg-black/45 hover:bg-emerald-500/20 border-white/15 hover:border-emerald-400 text-zinc-200'
                            : 'bg-black/45 hover:bg-red-500/20 border-white/15 hover:border-red-400 text-zinc-200'
                        }`}
                      >
                        {isBusy ? <Loader2 size={14} className="animate-spin" /> : code}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {bulkNotice && <p className="text-xs text-emerald-400 font-semibold">{bulkNotice}</p>}
          </div>

          {/* Bulk CSV / JSON Import */}
          <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3.5 space-y-2.5">
            <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
              <Upload size={13} className="text-yellow-400" />
              Bulk Import Historical Dataset (CSV or JSON)
            </h4>
            <p className="text-[11px] text-zinc-400">
              CSV format per line: <code className="text-yellow-300">game_mode,grid_row,grid_col,scored,kick_number</code> (e.g. <code className="text-zinc-300">single_shot,1,5,true</code> or <code className="text-zinc-300">series,1,1,false,2</code>)
            </p>
            <textarea
              rows={4}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'single_shot,1,5,true\nsingle_shot,3,1,false\nseries,1,2,true,1'}
              className="w-full bg-black/50 border border-white/10 rounded-xl p-2.5 text-xs font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/40"
            />
            {bulkNotice && <p className="text-xs text-emerald-400 font-semibold">{bulkNotice}</p>}
            <button
              type="button"
              disabled={submitting || !bulkText.trim()}
              onClick={handleBulkImport}
              className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-black text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Import Records
            </button>
          </div>

          {/* Recent Dataset Rows */}
          <div className="space-y-1.5">
            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
              Recent Historical Records ({data?.recentDataset?.length || 0})
            </p>
            {(data?.recentDataset || []).slice(0, 20).map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/[0.02] border border-white/6 text-xs"
              >
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className="text-zinc-400">{r.game_mode}</span>
                  <span className="text-white font-bold">{r.position_code}</span>
                  <span className={r.scored ? 'text-emerald-400' : 'text-red-400'}>
                    {r.scored ? 'SCORED' : 'MISS'}
                  </span>
                  {r.kick_number && <span className="text-zinc-500">K#{r.kick_number}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteRecord(r.id)}
                  className="text-zinc-500 hover:text-red-400 p-1 cursor-pointer"
                  aria-label="Delete record"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ANALYSIS LOGS */}
      {subTab === 'logs' && (
        <div className="space-y-2">
          {(data?.logs || []).length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-8">No analysis logs recorded yet.</p>
          ) : (
            data.logs.map((l) => (
              <div
                key={l.id}
                className="rounded-xl bg-white/[0.03] border border-white/8 p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                        l.status === 'ok'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-red-500/20 text-red-300'
                      }`}
                    >
                      {l.status}
                    </span>
                    <span className="font-mono text-[11px] text-white">{l.stage}</span>
                    {l.error_code && (
                      <span className="font-mono text-[10px] text-amber-300">{l.error_code}</span>
                    )}
                  </div>
                  <span className="text-[10px] text-zinc-500 font-mono">
                    {l.latency_ms ? `${l.latency_ms}ms` : ''} · {new Date(l.created_at).toLocaleTimeString()}
                  </span>
                </div>
                {l.details && Object.keys(l.details).length > 0 && (
                  <p className="text-[10px] text-zinc-400 font-mono break-all">
                    {JSON.stringify(l.details)}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
