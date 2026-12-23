import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload,
  Image as ImageIcon,
  ShieldAlert,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Loader2,
  History,
  Zap,
  Target,
  Clock,
  X,
  RefreshCw,
} from 'lucide-react';
import PenaltyGoalGrid from './PenaltyGoalGrid';
import {
  analyzePenaltyScreenshot,
  fetchPenaltyHistory,
  recordPenaltyOutcome,
} from '../../utils/penaltyApi';

const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg']);
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const SERIES_MULTIPLIERS = [
  { kick: 1, mult: '1.76x' },
  { kick: 2, mult: '3.30x' },
  { kick: 3, mult: '7.08x' },
  { kick: 4, mult: '15.17x' },
  { kick: 5, mult: '45.52x' },
];

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `pen_${crypto.randomUUID()}`;
  }
  return `pen_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function formatTimestamp(ts) {
  if (!ts) return 'Just now';
  try {
    return new Date(ts).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return ts;
  }
}

export default function PenaltyApp({
  user,
  credits = 0,
  onCreditsSync,
  onOpenTopUp,
  onOpenDisclaimer,
  onBusyChange,
  addToast,
}) {
  // Tabs: 'predictor' | 'history'
  const [activeTab, setActiveTab] = useState('predictor');

  // Game Mode: 'single_shot' | 'series' & active Series session state (upload once on Kick 1, Kicks 2–4 reuse session)
  const [gameMode, setGameMode] = useState('single_shot');
  const [seriesKick, setSeriesKick] = useState(1);
  const [activeSeriesUploadId, setActiveSeriesUploadId] = useState(null);

  // Upload Popup Modal state (triggered when user hits PREDICT)
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [fileBase64, setFileBase64] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [modalError, setModalError] = useState('');

  // Analysis & Prediction result state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorBanner, setErrorBanner] = useState(null);
  const [activeResult, setActiveResult] = useState(null);

  // History state (revisiting past predictions costs 0 tokens)
  const [historyItems, setHistoryItems] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [savingOutcomeId, setSavingOutcomeId] = useState(null);

  const fileInputRef = useRef(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    onBusyChange?.(isAnalyzing);
  }, [isAnalyzing, onBusyChange]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const loadHistory = useCallback(async () => {
    if (!user) return;
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const items = await fetchPenaltyHistory();
      setHistoryItems(items);
    } catch (err) {
      setHistoryError(err.message || 'Could not load prediction history.');
    } finally {
      setHistoryLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (activeTab === 'history') {
      loadHistory();
    }
  }, [activeTab, loadHistory]);

  const clearSelectedFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl('');
    setFileBase64('');
    setIdempotencyKey('');
    setModalError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Step 1: User taps PREDICT -> check balance; in an active Series (Kicks 2–4), skip upload popup and predict directly!
  const handleOpenPredictModal = () => {
    if (isAnalyzing) return;
    setErrorBanner(null);
    setModalError('');

    if (credits < 1) {
      setErrorBanner({
        title: 'Insufficient Tokens',
        message: 'You need at least 1 token to run a Penalty prediction.',
        insufficient: true,
      });
      return;
    }

    // Active Series continuation (Kicks 2–5): no need to upload another screenshot
    if (gameMode === 'series' && activeSeriesUploadId && seriesKick < 5) {
      const nextKick = seriesKick + 1;
      handleContinueSeriesKick(nextKick);
      return;
    }

    // Fresh Single Shot or new Series (Kick 1): open screenshot upload popup
    clearSelectedFile();
    setShowUploadModal(true);
  };

  // Continue an active Series (Kicks 2–4) without requiring another screenshot upload
  const handleContinueSeriesKick = async (nextKick) => {
    if (submitLockRef.current || isAnalyzing || !activeSeriesUploadId) return;

    submitLockRef.current = true;
    setIsAnalyzing(true);
    setErrorBanner(null);

    try {
      const [res] = await Promise.all([
        analyzePenaltyScreenshot({
          gameMode: 'series',
          idempotencyKey: makeIdempotencyKey(),
          parentUploadId: activeSeriesUploadId,
          seriesKick: nextKick,
        }),
        new Promise((r) => setTimeout(r, 950)),
      ]);

      if (typeof res.credits === 'number' && !Number.isNaN(res.credits)) {
        onCreditsSync?.(res.credits);
      }

      if (!res.ok) {
        if (res.error_code === 'INVALID_SERIES_SESSION') {
          setActiveSeriesUploadId(null);
          setSeriesKick(1);
        }
        setErrorBanner({
          title: res.error_code === 'INSUFFICIENT_TOKENS' ? 'Insufficient Tokens' : 'Series Kick Failed',
          message: res.error || 'Could not predict next kick. No token was charged.',
          insufficient: res.error_code === 'INSUFFICIENT_TOKENS',
        });
        return;
      }

      setSeriesKick(nextKick);
      // Once Kick 5 completes, clear activeSeriesUploadId so the next series asks for a fresh screenshot
      if (nextKick >= 5) {
        setActiveSeriesUploadId(null);
      }

      setActiveResult({
        prediction: res.prediction,
        extracted: res.extracted,
        screenshotUrl: res.screenshotUrl || activeResult?.screenshotUrl || null,
        charged: Boolean(res.charged),
      });

      if (res.charged) {
        addToast?.(
          `Series Kick #${nextKick}: Shoot ${res.prediction?.recommended_position} (1 token used)`,
          'success',
          4000
        );
      }
    } catch (err) {
      setErrorBanner({
        title: 'Connection Error',
        message: err.message || 'Could not reach server. No token was charged.',
      });
    } finally {
      setIsAnalyzing(false);
      submitLockRef.current = false;
    }
  };

  const handleFilePicked = (file) => {
    if (!file) return;
    setModalError('');

    const mime = (file.type || '').toLowerCase();
    const extOk = /\.(png|jpe?g)$/i.test(file.name || '');
    if (!ALLOWED_MIME_TYPES.has(mime) && !extOk) {
      setModalError('Unsupported file type. Please upload a PNG, JPG, or JPEG screenshot.');
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setModalError('Screenshot exceeds the 5 MB maximum file size.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setIdempotencyKey(makeIdempotencyKey());

    const reader = new FileReader();
    reader.onload = () => {
      setFileBase64(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      setModalError('Could not read the selected image. Please try another screenshot.');
    };
    reader.readAsDataURL(file);
  };

  // Step 2: User confirms screenshot inside popup -> close popup, scan goal arena, reveal target
  const handleConfirmAndPredict = async () => {
    if (submitLockRef.current || isAnalyzing) return;
    if (!selectedFile || !fileBase64) {
      setModalError('Please upload a screenshot of your current Penalty game first.');
      return;
    }

    const payloadBase64 = fileBase64;
    const payloadMime = selectedFile.type || 'image/jpeg';
    const payloadIdem = idempotencyKey || makeIdempotencyKey();
    const fallbackPreview = previewUrl;

    submitLockRef.current = true;
    setShowUploadModal(false);
    setIsAnalyzing(true);
    setErrorBanner(null);

    try {
      // Run server-side validation, CV extraction, prediction engine, and atomic 1-token deduction
      // alongside a brief visual scan duration so the arena feels responsive
      const [res] = await Promise.all([
        analyzePenaltyScreenshot({
          imageBase64: payloadBase64,
          mimeType: payloadMime,
          gameMode,
          idempotencyKey: payloadIdem,
          seriesKick: gameMode === 'series' ? seriesKick : undefined,
        }),
        new Promise((r) => setTimeout(r, 1100)),
      ]);

      if (typeof res.credits === 'number' && !Number.isNaN(res.credits)) {
        onCreditsSync?.(res.credits);
      }

      if (!res.ok) {
        setErrorBanner({
          title:
            res.error_code === 'INSUFFICIENT_TOKENS'
              ? 'Insufficient Tokens'
              : res.error_code === 'INVALID_SCREENSHOT'
              ? 'Invalid Penalty Screenshot'
              : 'Prediction Could Not Complete',
          message: res.error || 'Could not verify screenshot. No token was charged.',
          insufficient: res.error_code === 'INSUFFICIENT_TOKENS',
        });
        return;
      }

      setActiveResult({
        prediction: res.prediction,
        extracted: res.extracted,
        screenshotUrl: res.screenshotUrl || fallbackPreview,
        charged: Boolean(res.charged),
      });

      if (gameMode === 'series') {
        const resolvedKick =
          res.extracted?.kick_number >= 1 && res.extracted?.kick_number <= 5
            ? res.extracted.kick_number
            : seriesKick;
        setSeriesKick(resolvedKick);
        // Keep session active for remaining kicks (2..5) without needing another upload
        setActiveSeriesUploadId(resolvedKick < 5 ? res.prediction?.upload_id || null : null);
      }

      if (res.charged) {
        addToast?.(
          `Target locked: ${res.prediction?.recommended_position} (1 token used)`,
          'success',
          4000
        );
      }
    } catch (err) {
      setErrorBanner({
        title: 'Connection Error',
        message: err.message || 'Could not reach server. No token was charged.',
      });
    } finally {
      setIsAnalyzing(false);
      submitLockRef.current = false;
    }
  };

  const handleRecordOutcome = async (predictionId, outcome) => {
    setSavingOutcomeId(predictionId);
    try {
      const updated = await recordPenaltyOutcome(predictionId, outcome);
      setHistoryItems((prev) =>
        prev.map((item) =>
          item.id === predictionId ? { ...item, actual_outcome: updated.actual_outcome } : item
        )
      );
      if (activeResult?.prediction?.id === predictionId) {
        setActiveResult((prev) => ({
          ...prev,
          prediction: { ...prev.prediction, actual_outcome: updated.actual_outcome },
        }));
      }
      addToast?.(`Outcome logged (${outcome}).`, 'success', 2500);
    } catch (err) {
      addToast?.(err.message || 'Could not record outcome.', 'error');
    } finally {
      setSavingOutcomeId(null);
    }
  };

  const handleInspectHistoryItem = (item) => {
    setActiveResult({
      prediction: item,
      extracted: item.extracted || null,
      screenshotUrl: item.screenshotUrl || null,
      charged: item.tokens_charged === 1,
      fromHistory: true,
    });
    setErrorBanner(null);
    setActiveTab('predictor');
  };

  const pred = activeResult?.prediction || null;
  const ext = activeResult?.extracted || null;
  const isRecommended = pred?.recommendation_status === 'recommended';

  return (
    <div className="penalty-scope w-full max-w-md mx-auto px-3 sm:px-4 pt-3 pb-24 space-y-3.5">
      {/* Compact Top Switcher: Predictor | History */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold text-white tracking-tight">
            Penalty Predictor
          </h2>
          <p className="text-[11px] text-zinc-500">3×5 Goal Target Simulator · 1 token / round</p>
        </div>

        <div className="flex bg-white/[0.04] p-1 rounded-xl border border-white/10">
          <button
            type="button"
            onClick={() => setActiveTab('predictor')}
            className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
              activeTab === 'predictor' ? 'bg-yellow-400 text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Play
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'history' ? 'bg-yellow-400 text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <History size={12} />
            <span>History</span>
          </button>
        </div>
      </div>

      {/* ── TAB 1: MAIN PENALTY PREDICTOR ARENA ── */}
      {activeTab === 'predictor' && (
        <div className="space-y-3.5">
          {/* Custom-Built 3×5 Penalty Goal Arena */}
          <PenaltyGoalGrid
            recommendedPosition={isRecommended ? pred.recommended_position : null}
            goalkeeperPosition={ext?.goalkeeper_position || 'R2C3'}
            gameMode={gameMode}
            isAnalyzing={isAnalyzing}
          />

          {/* 5-Step Series Multiplier Bar (shown in Series mode, matching 1win Penalty) */}
          {gameMode === 'series' && (
            <div className="glass-card rounded-2xl p-2.5 space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
                  Series Progression {activeSeriesUploadId ? '· Active' : ''}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono font-bold text-blue-400">
                    Kick {seriesKick} of 5
                  </span>
                  {activeSeriesUploadId && (
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => {
                        setActiveSeriesUploadId(null);
                        setSeriesKick(1);
                      }}
                      className="text-[10px] font-semibold text-zinc-400 hover:text-yellow-400 underline cursor-pointer"
                    >
                      New Series
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {SERIES_MULTIPLIERS.map(({ kick, mult }) => {
                  const active = seriesKick === kick;
                  const passed = kick < seriesKick;
                  return (
                    <button
                      key={kick}
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => setSeriesKick(kick)}
                      className={`py-2 px-1 rounded-xl border text-center transition-all cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-blue-500/15 border-blue-500 text-white shadow-[0_0_12px_rgba(59,130,246,0.25)]'
                          : passed
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-black/40 border-white/8 text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                      }`}
                    >
                      <div className="text-[9px] font-mono uppercase opacity-75">
                        Kick {kick}
                      </div>
                      <div className="font-display text-xs sm:text-sm font-black tabular-nums mt-0.5">
                        {mult}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Controls Card: Mode Toggle + Primary PREDICT Button */}
          <div className="glass-card rounded-2xl p-4 space-y-3.5">
            {/* Game Mode Toggle */}
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-zinc-400">Game Mode</span>
              <div className="flex bg-black/50 p-1 rounded-xl border border-white/10">
                {[
                  { id: 'single_shot', label: 'Single Shot' },
                  { id: 'series', label: 'Series' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => {
                      setGameMode(m.id);
                      if (m.id === 'single_shot') {
                        setActiveSeriesUploadId(null);
                        setSeriesKick(1);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                      gameMode === m.id
                        ? 'bg-emerald-500 text-black'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Balance Readout */}
            <div className="flex items-center justify-between text-xs pt-2 border-t border-white/8">
              <span className="text-zinc-400">Available Tokens</span>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-white tabular-nums">
                  {credits} <span className="text-yellow-400 font-sans font-semibold">tk</span>
                </span>
                {credits < 1 && (
                  <button
                    type="button"
                    onClick={onOpenTopUp}
                    className="px-2 py-0.5 rounded-md bg-yellow-400 text-black text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Zap size={10} />
                    Top Up
                  </button>
                )}
              </div>
            </div>

            {/* Error Alert (if upload rejected or failed) */}
            {errorBanner && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/25 p-3 space-y-2">
                <div className="flex items-start gap-2 text-xs text-red-300">
                  <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-400" />
                  <div>
                    <p className="font-bold text-red-200">{errorBanner.title}</p>
                    <p className="mt-0.5 leading-relaxed">{errorBanner.message}</p>
                    <p className="text-[10px] text-zinc-400 mt-1">0 tokens deducted.</p>
                  </div>
                </div>
                {errorBanner.insufficient && (
                  <button
                    type="button"
                    onClick={onOpenTopUp}
                    className="w-full py-2 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-black text-xs font-bold cursor-pointer"
                  >
                    Top Up Tokens
                  </button>
                )}
              </div>
            )}

            {/* Primary PREDICT Button -> opens Screenshot Upload Popup */}
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={handleOpenPredictModal}
              className={`w-full min-h-[48px] rounded-xl font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-colors ${
                isAnalyzing
                  ? 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 cursor-wait'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-black cursor-pointer active:scale-[0.98]'
              }`}
            >
              {isAnalyzing ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Predicting Target…</span>
                </>
              ) : (
                <>
                  <Target size={16} />
                  <span>
                    {gameMode === 'series' && activeSeriesUploadId && seriesKick < 5
                      ? `PREDICT KICK ${seriesKick + 1} (1 TOKEN)`
                      : 'PREDICT NEXT SHOT (1 TOKEN)'}
                  </span>
                </>
              )}
            </button>
          </div>

          {/* Active Recommendation Result Card */}
          {pred && isRecommended && (
            <div className="glass-card rounded-2xl p-4 space-y-3 border border-emerald-500/25">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                  <span className="text-sm font-bold text-white">
                    Shoot at {pred.recommended_position}
                  </span>
                </div>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 uppercase">
                  Row {pred.recommended_row} · Col {pred.recommended_col}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-black/40 border border-white/8 p-2.5 text-center">
                  <p className="text-[10px] text-zinc-500">Target Rate</p>
                  <p className="font-display text-base font-bold text-emerald-400 tabular-nums">
                    {typeof pred.estimated_score_rate === 'number'
                      ? `${(pred.estimated_score_rate * 100).toFixed(1)}%`
                      : '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-black/40 border border-white/8 p-2.5 text-center">
                  <p className="text-[10px] text-zinc-500">Mode</p>
                  <p className="font-display text-xs font-bold text-white mt-1">
                    {pred.game_mode === 'series' ? 'Series' : 'Single'}
                  </p>
                </div>
                <div className="rounded-xl bg-black/40 border border-white/8 p-2.5 text-center">
                  <p className="text-[10px] text-zinc-500">Keeper</p>
                  <p className="font-mono text-xs font-bold text-blue-300 mt-1">
                    {ext?.goalkeeper_position || 'R2C3'}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-zinc-400 leading-relaxed">{pred.explanation}</p>

              {/* Optional Outcome Logger */}
              <div className="pt-2 border-t border-white/8 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] text-zinc-500 flex items-center gap-1">
                  <Clock size={11} />
                  {formatTimestamp(pred.created_at)}
                </span>
                <div className="flex items-center gap-1">
                  {['scored', 'saved', 'missed'].map((out) => (
                    <button
                      key={out}
                      type="button"
                      disabled={savingOutcomeId === pred.id}
                      onClick={() => handleRecordOutcome(pred.id, out)}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize border transition-colors cursor-pointer ${
                        pred.actual_outcome === out
                          ? 'bg-emerald-500 text-black border-emerald-400'
                          : 'bg-white/5 hover:bg-white/10 text-zinc-400 border-white/10'
                      }`}
                    >
                      {out}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: ZERO-COST PREDICTION HISTORY ── */}
      {activeTab === 'history' && (
        <div className="glass-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-white">Prediction History</h3>
              <p className="text-[11px] text-zinc-400">Revisit past signals anytime (0 tokens).</p>
            </div>
            <button
              type="button"
              onClick={loadHistory}
              disabled={historyLoading}
              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-zinc-300 flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw size={12} className={historyLoading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          </div>

          {historyLoading ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="w-5 h-5 text-zinc-500 animate-spin" />
            </div>
          ) : historyError ? (
            <div className="rounded-xl bg-red-500/10 border border-red-500/25 p-3 text-xs text-red-300">
              {historyError}
            </div>
          ) : historyItems.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-white/10 rounded-xl bg-black/20 space-y-1.5">
              <ImageIcon className="w-5 h-5 text-zinc-600 mx-auto" />
              <p className="text-xs text-zinc-500">No Penalty predictions yet.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {historyItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleInspectHistoryItem(item)}
                  className="w-full text-left rounded-xl bg-black/35 hover:bg-white/[0.04] border border-white/8 p-3 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.screenshotUrl ? (
                      <img
                        src={item.screenshotUrl}
                        alt="Upload"
                        className="w-10 h-14 rounded-lg object-cover border border-white/10 shrink-0 bg-black"
                      />
                    ) : (
                      <div className="w-10 h-14 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-zinc-600 shrink-0">
                        <ImageIcon size={14} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-white">
                          {item.recommended_position ? `Shoot ${item.recommended_position}` : 'Checked'}
                        </span>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-zinc-300 uppercase">
                          {item.game_mode === 'series' ? 'Series' : 'Single'}
                        </span>
                        {item.actual_outcome && (
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 uppercase">
                            {item.actual_outcome}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-zinc-500 mt-0.5">{formatTimestamp(item.created_at)}</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-yellow-400 shrink-0">
                    {item.tokens_charged} tk →
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Footer Disclaimer */}
      <div className="pt-1 flex flex-col items-center gap-1.5 text-[10px] text-zinc-500 text-center">
        <div className="flex items-center justify-center gap-1.5 font-medium">
          <ShieldCheck size={12} className="text-zinc-500 shrink-0" />
          <span>For entertainment &amp; simulation purposes only (18+)</span>
        </div>
        {onOpenDisclaimer && (
          <button
            type="button"
            onClick={onOpenDisclaimer}
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400 hover:text-amber-400 underline underline-offset-2 transition-colors cursor-pointer"
          >
            <ShieldAlert size={11} className="text-amber-500/90" />
            <span>Read Full Legal &amp; Risk Disclaimer (18+)</span>
          </button>
        )}
      </div>

      {/* ── POPUP MODAL: UPLOAD CURRENT GAMEPLAY SCREENSHOT ── */}
      <AnimatePresence>
        {showUploadModal && (
          <div className="fixed inset-0 z-[140] flex items-end sm:items-center justify-center p-0 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowUploadModal(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#13151b] border border-white/10 p-5 shadow-2xl space-y-4"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    Upload Gameplay Screenshot
                  </h3>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Upload your current 1win Penalty screen to sync the target.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg"
                onChange={(e) => handleFilePicked(e.target.files?.[0])}
                className="hidden"
              />

              {!previewUrl ? (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    handleFilePicked(e.dataTransfer.files?.[0]);
                  }}
                  className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
                    isDragging
                      ? 'border-emerald-400 bg-emerald-500/10'
                      : 'border-white/15 bg-black/35 hover:border-white/30'
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto mb-2.5 text-emerald-400">
                    <Upload size={20} />
                  </div>
                  <p className="text-xs font-bold text-white">Tap to upload screenshot</p>
                  <p className="text-[11px] text-zinc-500 mt-1">PNG, JPG, or JPEG · Max 5 MB</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="rounded-xl overflow-hidden border border-white/10 bg-black/60 max-h-52 flex items-center justify-center">
                    <img
                      src={previewUrl}
                      alt="Gameplay screenshot preview"
                      className="max-h-52 w-auto object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="truncate max-w-[65%] font-mono">{selectedFile?.name}</span>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-yellow-400 hover:underline font-semibold cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                </div>
              )}

              {modalError && (
                <div className="flex items-center gap-2 rounded-xl bg-red-500/10 border border-red-500/25 px-3 py-2 text-xs text-red-300">
                  <AlertCircle size={14} className="shrink-0 text-red-400" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={!selectedFile || !fileBase64}
                  onClick={handleConfirmAndPredict}
                  className="w-full min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-black font-display font-bold text-sm transition-colors cursor-pointer"
                >
                  Confirm &amp; Predict (1 Token)
                </button>
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="w-full py-2 text-xs font-semibold text-zinc-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
