import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Upload,
  Image as ImageIcon,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Loader2,
  History,
  Zap,
  Target,
  Clock,
  BarChart3,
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
  // Tabs: 'analyze' | 'history'
  const [activeTab, setActiveTab] = useState('analyze');

  // Game Mode: 'single_shot' | 'series'
  const [gameMode, setGameMode] = useState('single_shot');

  // Selected screenshot file (selecting a file NEVER deducts a token)
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [fileBase64, setFileBase64] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Analysis pipeline state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStage, setAnalysisStage] = useState('');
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
    setErrorBanner(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFilePicked = (file) => {
    if (!file) return;
    setErrorBanner(null);

    const mime = (file.type || '').toLowerCase();
    const extOk = /\.(png|jpe?g)$/i.test(file.name || '');
    if (!ALLOWED_MIME_TYPES.has(mime) && !extOk) {
      setErrorBanner({
        title: 'Unsupported File Type',
        message: 'Please upload a PNG, JPG, or JPEG screenshot of the 1win Penalty game.',
        charged: false,
      });
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setErrorBanner({
        title: 'File Too Large',
        message: 'Screenshot must be 5 MB or smaller.',
        charged: false,
      });
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const objectUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(objectUrl);
    setIdempotencyKey(makeIdempotencyKey());

    const reader = new FileReader();
    reader.onload = () => {
      setFileBase64(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      setErrorBanner({
        title: 'Unreadable Image',
        message: 'Could not read the selected file. Please try another screenshot.',
        charged: false,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleModeChange = (nextMode) => {
    if (isAnalyzing) return;
    setGameMode(nextMode);
    if (selectedFile) {
      // New mode gets a fresh idempotency key so the user can analyze under the chosen mode
      setIdempotencyKey(makeIdempotencyKey());
    }
  };

  const handleAnalyze = async () => {
    if (submitLockRef.current || isAnalyzing) return;

    if (!selectedFile || !fileBase64) {
      setErrorBanner({
        title: 'No Screenshot Selected',
        message: 'Upload a PNG or JPG screenshot of the 1win Penalty game first.',
        charged: false,
      });
      return;
    }

    if (credits < 1) {
      setErrorBanner({
        title: 'Insufficient Tokens',
        message: 'You need at least 1 PredictaCord token to run a Penalty screenshot analysis.',
        insufficient: true,
        charged: false,
      });
      return;
    }

    submitLockRef.current = true;
    setIsAnalyzing(true);
    setErrorBanner(null);
    setAnalysisStage('Validating screenshot integrity…');

    const stageTimer1 = setTimeout(() => setAnalysisStage('Scanning 3×5 goal grid & game state…'), 450);
    const stageTimer2 = setTimeout(
      () =>
        setAnalysisStage(
          `Evaluating ${gameMode === 'series' ? 'Series' : 'Single Shot'} historical dataset…`
        ),
      1100
    );

    try {
      const res = await analyzePenaltyScreenshot({
        imageBase64: fileBase64,
        mimeType: selectedFile.type || 'image/jpeg',
        gameMode,
        idempotencyKey: idempotencyKey || makeIdempotencyKey(),
      });

      if (typeof res.credits === 'number' && !Number.isNaN(res.credits)) {
        onCreditsSync?.(res.credits);
      }

      if (!res.ok) {
        setErrorBanner({
          title:
            res.error_code === 'INSUFFICIENT_TOKENS'
              ? 'Insufficient Tokens'
              : res.error_code === 'INVALID_SCREENSHOT'
              ? 'Screenshot Not Recognized'
              : 'Analysis Failed',
          message: res.error || 'Could not analyze screenshot. No token was charged.',
          insufficient: res.error_code === 'INSUFFICIENT_TOKENS',
          charged: false,
        });
        return;
      }

      setActiveResult({
        prediction: res.prediction,
        extracted: res.extracted,
        screenshotUrl: res.screenshotUrl || previewUrl,
        charged: Boolean(res.charged),
      });

      // Reset file input so next upload generates a fresh idempotency key
      setIdempotencyKey(makeIdempotencyKey());

      if (res.charged) {
        addToast?.(
          `Recommendation ready (${res.prediction?.recommended_position}). 1 token deducted.`,
          'success',
          4000
        );
      } else {
        addToast?.('Analysis complete — insufficient historical evidence (0 tokens charged).', 'info', 4500);
      }
    } catch (err) {
      setErrorBanner({
        title: 'Connection Error',
        message: err.message || 'Could not reach the analysis server. No token was charged.',
        charged: false,
      });
    } finally {
      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);
      setIsAnalyzing(false);
      setAnalysisStage('');
      submitLockRef.current = false;
    }
  };

  const handleRecordOutcome = async (predictionId, outcome) => {
    setSavingOutcomeId(predictionId);
    try {
      const updated = await recordPenaltyOutcome(predictionId, outcome);
      setHistoryItems((prev) =>
        prev.map((item) => (item.id === predictionId ? { ...item, actual_outcome: updated.actual_outcome } : item))
      );
      if (activeResult?.prediction?.id === predictionId) {
        setActiveResult((prev) => ({
          ...prev,
          prediction: { ...prev.prediction, actual_outcome: updated.actual_outcome },
        }));
      }
      addToast?.(`Outcome recorded (${outcome}). Added to historical validation data.`, 'success', 3000);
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
    setActiveTab('analyze');
  };

  const pred = activeResult?.prediction || null;
  const ext = activeResult?.extracted || null;
  const isRecommended = pred?.recommendation_status === 'recommended';

  return (
    <div className="penalty-scope w-full max-w-4xl mx-auto px-3 sm:px-4 pt-3 pb-24 space-y-4">
      {/* Top Bar: Mode Switcher, Balance Indicator & History Toggle */}
      <div className="glass-card rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-base sm:text-lg font-bold text-white tracking-tight">
              Penalty Screenshot Predictor
            </h2>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
              1 tk / analysis
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            Upload a 1win Penalty screenshot for evidence-based 3×5 target analysis.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="flex bg-black/40 p-1 rounded-xl border border-white/10">
            <button
              type="button"
              onClick={() => setActiveTab('analyze')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'analyze' ? 'bg-yellow-400 text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Analyze
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'history' ? 'bg-yellow-400 text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <History size={13} />
              <span>History</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── TAB 1: ANALYZE WORKFLOW ── */}
      {activeTab === 'analyze' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column on desktop (below Goal Visual on mobile): Mode Selection, Token Balance & Screenshot Upload */}
          <div className="order-2 lg:order-1 lg:col-span-5 space-y-3.5">
            {/* Step 1: Game Mode Selector */}
            <div className="glass-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">1. Select Game Mode</span>
                <span className="text-[10px] text-zinc-500 font-mono">Separate Models</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'single_shot', label: 'Single Shot', desc: '1-kick analysis' },
                  { id: 'series', label: 'Series', desc: 'Multi-kick progression' },
                ].map((m) => {
                  const active = gameMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => handleModeChange(m.id)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-emerald-500/15 border-emerald-400/60 text-white'
                          : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white hover:border-white/20'
                      }`}
                    >
                      <div className="text-xs font-bold">{m.label}</div>
                      <div className="text-[10px] opacity-75 mt-0.5">{m.desc}</div>
                    </button>
                  );
                })}
              </div>

              {/* Token Balance Indicator */}
              <div className="rounded-xl bg-black/40 border border-white/8 px-3 py-2.5 flex items-center justify-between gap-2">
                <div className="text-xs text-zinc-400">
                  Available Balance:{' '}
                  <span className="font-mono font-bold text-white tabular-nums">{credits}</span>{' '}
                  <span className="text-yellow-400 font-semibold">
                    token{credits === 1 ? '' : 's'}
                  </span>
                </div>
                {credits < 1 && (
                  <button
                    type="button"
                    onClick={onOpenTopUp}
                    className="px-2.5 py-1 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-black text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Zap size={11} />
                    <span>Top Up</span>
                  </button>
                )}
              </div>
            </div>

            {/* Step 2: Screenshot Upload & Preview */}
            <div className="glass-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">2. Upload 1win Penalty Screenshot</span>
                {selectedFile && !isAnalyzing && (
                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    className="text-[11px] text-zinc-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X size={12} />
                    <span>Clear</span>
                  </button>
                )}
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
                      : 'border-white/15 bg-black/30 hover:border-white/30'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto mb-2.5 text-emerald-400">
                    <Upload size={18} />
                  </div>
                  <p className="text-xs font-semibold text-white">
                    Drop screenshot here or tap to browse
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-1">
                    PNG, JPG, or JPEG · Max 5 MB · Selecting a file does not charge tokens
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="relative rounded-xl overflow-hidden border border-white/10 bg-black/60 max-h-56 flex items-center justify-center">
                    <img
                      src={previewUrl}
                      alt="Selected Penalty screenshot preview"
                      className="max-h-56 w-auto object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-400 px-0.5">
                    <span className="truncate max-w-[65%] font-mono">{selectedFile?.name}</span>
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => fileInputRef.current?.click()}
                      className="text-yellow-400 hover:underline font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Change Image
                    </button>
                  </div>
                </div>
              )}

              {/* Error / Rejection Alert */}
              {errorBanner && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/25 p-3 space-y-2">
                  <div className="flex items-start gap-2 text-red-300 text-xs">
                    <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-400" />
                    <div>
                      <p className="font-bold text-red-200">{errorBanner.title}</p>
                      <p className="text-red-300/90 mt-0.5 leading-relaxed">{errorBanner.message}</p>
                      <p className="text-[10px] text-zinc-400 mt-1">0 tokens deducted.</p>
                    </div>
                  </div>
                  {errorBanner.insufficient && (
                    <button
                      type="button"
                      onClick={onOpenTopUp}
                      className="w-full py-2 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-black text-xs font-bold cursor-pointer"
                    >
                      Top Up Tokens Now
                    </button>
                  )}
                </div>
              )}

              {/* Submit Analysis CTA */}
              <button
                type="button"
                disabled={isAnalyzing || !selectedFile}
                onClick={handleAnalyze}
                className={`w-full min-h-[46px] rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors ${
                  isAnalyzing
                    ? 'bg-emerald-950/70 border border-emerald-500/35 text-emerald-300 cursor-wait'
                    : !selectedFile
                    ? 'bg-zinc-800/80 border border-white/8 text-zinc-500 cursor-not-allowed'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-black cursor-pointer'
                }`}
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>{analysisStage || 'Analyzing Screenshot…'}</span>
                  </>
                ) : (
                  <>
                    <Target size={15} />
                    <span>Analyze Screenshot (1 Token)</span>
                  </>
                )}
              </button>

              <p className="text-[10px] text-zinc-500 text-center leading-relaxed">
                Tokens are only deducted server-side if the screenshot is verified and sufficient historical data exists.
              </p>
            </div>
          </div>

          {/* Right Column on desktop (TOP on mobile): 3×5 Goal Visual & Evidence-Based Recommendation */}
          <div className="order-1 lg:order-2 lg:col-span-7 space-y-3.5">
            <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">
                    3 × 5 Goal Matrix
                  </span>
                  <h3 className="font-display text-base font-bold text-white">
                    {isRecommended
                      ? `Recommended Target: ${pred.recommended_position}`
                      : pred
                      ? 'Insufficient Historical Evidence'
                      : 'Target Recommendation Grid'}
                  </h3>
                </div>

                {activeResult?.fromHistory && (
                  <span className="text-[10px] font-mono px-2 py-1 rounded-md bg-white/5 border border-white/10 text-zinc-300">
                    Saved History · 0 tk
                  </span>
                )}
              </div>

              <PenaltyGoalGrid
                recommendedPosition={isRecommended ? pred.recommended_position : null}
                goalkeeperPosition={ext?.goalkeeper_position || null}
                positionStats={pred?.position_stats || []}
                isAnalyzing={isAnalyzing}
              />

              {/* Result Details */}
              {pred ? (
                <div className="space-y-3">
                  {isRecommended ? (
                    <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                          <span className="text-sm font-bold text-white">
                            Position {pred.recommended_position} (Row {pred.recommended_row}, Col {pred.recommended_col})
                          </span>
                        </div>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 uppercase">
                          {pred.game_mode === 'series' ? 'Series Mode' : 'Single Shot'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-lg bg-black/35 border border-white/8 p-2.5">
                          <div className="text-[10px] text-zinc-500">Historical Score Rate</div>
                          <div className="font-display text-lg font-bold text-emerald-400 tabular-nums">
                            {typeof pred.estimated_score_rate === 'number'
                              ? `${(pred.estimated_score_rate * 100).toFixed(1)}%`
                              : '—'}
                          </div>
                        </div>
                        <div className="rounded-lg bg-black/35 border border-white/8 p-2.5">
                          <div className="text-[10px] text-zinc-500">Observations</div>
                          <div className="font-display text-lg font-bold text-white tabular-nums">
                            {pred.sample_size}
                          </div>
                        </div>
                        <div className="rounded-lg bg-black/35 border border-white/8 p-2.5">
                          <div className="text-[10px] text-zinc-500">95% Lower Bound</div>
                          <div className="font-display text-lg font-bold text-white tabular-nums">
                            {typeof pred.wilson_lower_bound === 'number'
                              ? `${(pred.wilson_lower_bound * 100).toFixed(1)}%`
                              : '—'}
                          </div>
                        </div>
                      </div>

                      <div className="text-xs text-zinc-300 leading-relaxed">
                        <span className="font-semibold text-white">Confidence Assessment: </span>
                        {pred.confidence_assessment}
                      </div>

                      <p className="text-xs text-zinc-400 leading-relaxed">{pred.explanation}</p>

                      {/* Record Actual Outcome for continuous validation */}
                      <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11px] text-zinc-400">
                          {pred.actual_outcome
                            ? `Recorded outcome: ${pred.actual_outcome.toUpperCase()}`
                            : 'Log actual shot outcome:'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {['scored', 'saved', 'missed'].map((out) => (
                            <button
                              key={out}
                              type="button"
                              disabled={savingOutcomeId === pred.id}
                              onClick={() => handleRecordOutcome(pred.id, out)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize border transition-colors cursor-pointer ${
                                pred.actual_outcome === out
                                  ? 'bg-emerald-500 text-black border-emerald-400'
                                  : 'bg-white/5 hover:bg-white/10 text-zinc-300 border-white/10'
                              }`}
                            >
                              {out}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-amber-300">
                        <AlertTriangle size={16} className="shrink-0" />
                        <span className="text-xs font-bold">{pred.confidence_assessment}</span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">{pred.explanation}</p>
                      <p className="text-[11px] font-semibold text-emerald-400">
                        0 tokens were charged for this check.
                      </p>
                    </div>
                  )}

                  {/* Extracted Screenshot Telemetry Metadata */}
                  <div className="rounded-xl bg-black/35 border border-white/8 p-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                    <div className="flex items-center gap-1.5">
                      <Clock size={12} className="text-zinc-500" />
                      <span>{formatTimestamp(pred.created_at)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                      {ext?.goalkeeper_position && (
                        <span className="px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/25">
                          Keeper: {ext.goalkeeper_position}
                        </span>
                      )}
                      {ext?.kick_number && (
                        <span className="px-2 py-0.5 rounded bg-white/8 text-zinc-300">
                          Kick #{ext.kick_number}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-white/8 text-zinc-300">
                        Charged: {pred.tokens_charged} tk
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-white/10 bg-black/25 p-4 text-center space-y-1">
                  <BarChart3 className="w-5 h-5 text-zinc-500 mx-auto" />
                  <p className="text-xs text-zinc-400">
                    Upload a 1win Penalty screenshot on the left to inspect the 15-zone goal grid and generate a statistically validated recommendation.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: ZERO-COST PREDICTION HISTORY ── */}
      {activeTab === 'history' && (
        <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-white">
                Your Penalty Prediction History
              </h3>
              <p className="text-xs text-zinc-400">
                Revisit past screenshots and recommendations anytime without spending another token.
              </p>
            </div>
            <button
              type="button"
              onClick={loadHistory}
              disabled={historyLoading}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-300 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={12} className={historyLoading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          </div>

          {historyLoading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-6 h-6 text-zinc-500 animate-spin" />
            </div>
          ) : historyError ? (
            <div className="rounded-xl bg-red-500/10 border border-red-500/25 p-3 text-xs text-red-300">
              {historyError}
            </div>
          ) : historyItems.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-white/10 rounded-xl bg-black/20 space-y-2">
              <ImageIcon className="w-6 h-6 text-zinc-600 mx-auto" />
              <p className="text-xs text-zinc-400">No penalty screenshot analyses yet.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {historyItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-black/35 border border-white/8 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.screenshotUrl ? (
                      <img
                        src={item.screenshotUrl}
                        alt="Penalty upload"
                        className="w-12 h-16 rounded-lg object-cover border border-white/10 shrink-0 bg-black"
                      />
                    ) : (
                      <div className="w-12 h-16 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-zinc-600 shrink-0">
                        <ImageIcon size={16} />
                      </div>
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-white">
                          {item.recommendation_status === 'recommended'
                            ? `Target ${item.recommended_position}`
                            : 'Insufficient Evidence'}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-zinc-300 uppercase">
                          {item.game_mode === 'series' ? 'Series' : 'Single Shot'}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-yellow-400/15 text-yellow-300">
                          {item.tokens_charged} tk
                        </span>
                        {item.actual_outcome && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 uppercase">
                            {item.actual_outcome}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {item.confidence_assessment} · {item.sample_size} observations
                      </p>
                      <p className="text-[10px] text-zinc-500">{formatTimestamp(item.created_at)}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleInspectHistoryItem(item)}
                      className="px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white cursor-pointer"
                    >
                      View Details
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Footer Disclaimer */}
      <div className="pt-1 flex flex-col items-center gap-1.5 text-[10px] text-zinc-500 text-center">
        <div className="flex items-center justify-center gap-1.5 font-medium">
          <ShieldCheck size={12} className="text-zinc-500 shrink-0" />
          <span>Statistical analysis based on historical observations · Non-guaranteed · 18+</span>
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
    </div>
  );
}
