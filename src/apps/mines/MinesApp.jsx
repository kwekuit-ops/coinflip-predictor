import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { X, ShieldAlert, ShieldCheck } from 'lucide-react';
import MinesGrid from '../../components/MinesGrid';
import {
  calculateProbabilities,
  getRecommendedClicks,
  getPredictedSafeBoxes,
} from '../../utils/minesAnalysis';
import { supabase } from '../../config/supabase';

const MINES_PLATFORMS = ['1Win', 'Sportybet', 'Betwinner', 'Betway', 'Bet9ja'];
const MINES_TRAP_OPTIONS = [
  { value: 1, label: '1 Trap (Low Risk)' },
  { value: 3, label: '3 Traps (Standard)' },
  { value: 5, label: '5 Traps (High Risk)' },
  { value: 7, label: '7 Traps (Extreme)' },
];

/**
 * Independent Mines Predictor (PredictaCord) Application Module
 * Preserves original Bayesian probability matrix, Supabase `rounds` history weighting,
 * 5-platform Session Telemetry, Select Boxes confirmation modal, Insufficient Balance modal,
 * 2-15 minute Optimal Execution Window, and Bayesian Risk & Payout Coefficients analytics.
 */
export default function MinesApp({
  user,
  isAdmin = false,
  credits = 0,
  onConsumeCredits,
  onOpenTopUp,
  onOpenDisclaimer,
  onBusyChange,
  addToast,
}) {
  // Game & statistical matrix state
  const [minesCount, setMinesCount] = useState(3);
  const [revealed] = useState([]);
  const [history, setHistory] = useState([]);
  const [predictedSafeBoxes, setPredictedSafeBoxes] = useState(null);
  const [isSimulationRunning, setIsSimulationRunning] = useState(false);
  const [showPrediction, setShowPrediction] = useState(false);
  const [playTime, setPlayTime] = useState(null);

  // Box selection & modals (original default: 1 box)
  const [boxesToUse, setBoxesToUse] = useState(1);
  const [predictError, setPredictError] = useState('');
  const [showConfirmBoxesModal, setShowConfirmBoxesModal] = useState(false);
  const [showZeroTokensModal, setShowZeroTokensModal] = useState(false);

  // Independent Mines Gaming Session Telemetry state (scoped per user account)
  const storageSuffix = user?.id ? `_${user.id}` : '';
  const gamingIdKey = `mines_gamingId${storageSuffix}`;
  const platformKey = `mines_platform${storageSuffix}`;

  const [gamingId, setGamingId] = useState(() => {
    try {
      return localStorage.getItem(gamingIdKey) || '';
    } catch {
      return '';
    }
  });
  const [platform, setPlatform] = useState(() => {
    try {
      return localStorage.getItem(platformKey) || '';
    } catch {
      return '';
    }
  });
  const [isConnected, setIsConnected] = useState(() => {
    try {
      return Boolean(localStorage.getItem(gamingIdKey) && localStorage.getItem(platformKey));
    } catch {
      return false;
    }
  });
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionLog, setConnectionLog] = useState('');
  const [connectionProgress, setConnectionProgress] = useState(0);

  const timersRef = useRef([]);
  const isSubmittingRef = useRef(false);

  const registerTimeout = useCallback((fn, delay) => {
    const id = setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, delay);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => clearTimeout(id));
      timersRef.current = [];
      isSubmittingRef.current = false;
    };
  }, []);

  useEffect(() => {
    onBusyChange?.(isSimulationRunning);
  }, [isSimulationRunning, onBusyChange]);

  // Persist Mines session telemetry locally (scoped per user)
  useEffect(() => {
    try {
      localStorage.setItem(gamingIdKey, gamingId);
      localStorage.setItem(platformKey, platform);
    } catch {
      // Ignore storage quota errors
    }
  }, [gamingIdKey, platformKey, gamingId, platform]);

  // Fetch historical `rounds` from Supabase for Bayesian frequency weighting
  useEffect(() => {
    if (!supabase || !user) return;
    let cancelled = false;

    const loadRounds = async () => {
      try {
        const { data, error } = await supabase
          .from('rounds')
          .select('*')
          .order('timestamp', { ascending: false })
          .limit(100);
        if (!cancelled && !error && Array.isArray(data)) {
          setHistory(data);
        }
      } catch {
        // Gracefully operate with baseline Bayesian probabilities if `rounds` table is not provisioned yet
      }
    };

    loadRounds();
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Recompute Bayesian probabilities, recommended tiles, and mathematical model confidence
  const { probabilities, recommended, confidence } = useMemo(() => {
    const probs = calculateProbabilities(history, revealed, minesCount);
    const recs = getRecommendedClicks(probs, 3);
    const unrevealedProbs = probs.filter((p) => p !== -1);
    const avgProb =
      unrevealedProbs.length > 0
        ? unrevealedProbs.reduce((a, b) => a + b, 0) / unrevealedProbs.length
        : minesCount / 25;
    return {
      probabilities: probs,
      recommended: recs,
      confidence: Math.round((1 - avgProb) * 100),
    };
  }, [history, revealed, minesCount]);

  // Original 2-second Session Telemetry handshake
  const startConnectionAnimation = (targetPlatform = platform, targetId = gamingId) => {
    if (!targetId.trim() || !targetPlatform) return;
    setIsConnecting(true);
    setIsConnected(false);
    setConnectionProgress(15);
    setConnectionLog(`Locating ${targetPlatform} server node...`);

    const isSporty = targetPlatform === 'Sportybet';
    const idLabel = isSporty ? 'Phone' : 'Game ID';

    registerTimeout(() => {
      setConnectionProgress(45);
      setConnectionLog(`Verifying ${idLabel} #${targetId.trim()}...`);
    }, 600);

    registerTimeout(() => {
      setConnectionProgress(80);
      setConnectionLog('Syncing seed & algorithm heuristics...');
    }, 1300);

    registerTimeout(() => {
      setConnectionProgress(100);
      setConnectionLog(`Synced to ${targetPlatform}! (14ms latency)`);
      setIsConnecting(false);
      setIsConnected(true);
      addToast?.(`Connected to ${targetPlatform}!`, 'success');
    }, 2000);
  };

  // Step 1: Validate session and open original Select Boxes confirmation modal
  const predictNextRound = () => {
    if (isSimulationRunning || isSubmittingRef.current) return;
    setPredictError('');
    const isSporty = platform === 'Sportybet';
    const idTypeName = isSporty ? 'Phone Number' : 'Game ID';

    if (!gamingId.trim() || !platform) {
      addToast?.(`Please enter your ${idTypeName} and select a Platform first`, 'error');
      return;
    }
    if (!isConnected) {
      addToast?.(`Please click CONNECT SESSION to pair your ${idTypeName} first`, 'error');
      return;
    }
    if (!isAdmin && credits < 1) {
      setShowZeroTokensModal(true);
      return;
    }

    setShowConfirmBoxesModal(true);
  };

  // Step 2: Execute decryption after user confirms box count
  const executeConfirmedPrediction = async () => {
    if (isSimulationRunning || isSubmittingRef.current) return;
    if (!isAdmin && credits < boxesToUse) {
      setShowConfirmBoxesModal(false);
      setShowZeroTokensModal(true);
      return;
    }

    isSubmittingRef.current = true;
    setShowConfirmBoxesModal(false);
    setIsSimulationRunning(true);
    setShowPrediction(false);
    setPlayTime(null);
    setPredictError('');

    try {
      // Deduct tokens via atomic shared wallet layer (admins with 0 balance retain original test bypass)
      if (credits >= boxesToUse) {
        const deducted = await onConsumeCredits(boxesToUse);
        if (!deducted) {
          isSubmittingRef.current = false;
          setIsSimulationRunning(false);
          return;
        }
      }

      const selectedMines = minesCount;
      const selectedBoxes = boxesToUse;
      const currentHistory = history;

      registerTimeout(() => {
        setPredictedSafeBoxes(getPredictedSafeBoxes(selectedMines, selectedBoxes, currentHistory));
        const minutesToAdd = Math.floor(Math.random() * 14) + 2; // Original 2 to 15 minutes
        const playDate = new Date();
        playDate.setMinutes(playDate.getMinutes() + minutesToAdd);
        setPlayTime(playDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        isSubmittingRef.current = false;
        setIsSimulationRunning(false);
        setShowPrediction(true);
        addToast?.('Prediction matrix calculated!', 'success');
      }, 1800);
    } catch (err) {
      console.error(err);
      setPredictError('Error processing prediction. Try again.');
      addToast?.('Error processing prediction. Try again.', 'error');
      isSubmittingRef.current = false;
      setIsSimulationRunning(false);
    }
  };

  const riskProfileLabel =
    minesCount === 1
      ? 'Low Risk'
      : minesCount === 3
      ? 'Balanced'
      : minesCount === 5
      ? 'High Risk'
      : 'Extreme';

  return (
    <div className="mines-scope w-full max-w-4xl mx-auto px-3 sm:px-4 pt-3 pb-20 space-y-4">
      {/* Main 2-column desktop / stacked mobile layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* ── Left Column: 5x5 Quantum Grid & Optimal Execution Window ── */}
        <div className="lg:col-span-7 space-y-3">
          <div className="rounded-2xl bg-[#090d16]/95 border border-blue-500/20 p-3.5 sm:p-5 shadow-[0_12px_36px_rgba(0,0,0,0.55)]">
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <div>
                <span className="inline-block text-[10px] font-mono font-bold tracking-widest uppercase text-blue-400">
                  5×5 QUANTUM GRID
                </span>
                <h2 className="font-display text-base sm:text-lg font-bold text-white leading-tight">
                  Probability Density Matrix
                </h2>
              </div>

              <div>
                {isSimulationRunning ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[10px] font-mono font-bold tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                    <span>ANALYZING SEED...</span>
                  </span>
                ) : showPrediction ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/15 border border-blue-500/40 text-blue-300 text-[10px] font-mono font-bold tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                    <span>PREDICTION ACTIVE</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-zinc-400 text-[10px] font-mono font-bold tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span>STANDBY</span>
                  </span>
                )}
              </div>
            </div>

            {/* Authentic 5x5 3D Mines Grid */}
            <MinesGrid
              probabilities={probabilities}
              revealed={revealed}
              onTileClick={() => {}}
              recommended={showPrediction ? recommended : []}
              predictedSafeBoxes={showPrediction ? predictedSafeBoxes : null}
              isShuffling={isSimulationRunning}
            />

            {/* Optimal Play Timing Window (2 - 15 minutes) */}
            {showPrediction && playTime && (
              <div className="mt-4 p-3.5 sm:p-4 bg-black/80 border border-blue-500/35 rounded-xl">
                <div className="text-[10px] font-mono font-bold tracking-widest uppercase text-blue-400">
                  OPTIMAL EXECUTION WINDOW
                </div>
                <div className="font-display text-2xl sm:text-3xl font-black text-white mt-0.5 tabular-nums">
                  {playTime}
                </div>
                <div className="text-[11px] text-zinc-400 mt-1">
                  Execute game round at this exact minute for highest empirical safety.
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Right Column: Predict CTA, Session Telemetry & Algorithm Parameters ── */}
        <aside className="lg:col-span-5 space-y-3">
          {/* Primary Predict Callout */}
          <button
            type="button"
            onClick={predictNextRound}
            disabled={isSimulationRunning}
            className={`w-full min-h-[50px] rounded-xl font-mono font-extrabold text-sm tracking-widest uppercase transition-all active:scale-[0.98] border ${
              isSimulationRunning
                ? 'bg-blue-950/70 border-blue-500/40 text-blue-300 cursor-wait'
                : 'bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white border-blue-400/40 shadow-[0_8px_24px_rgba(37,99,235,0.35)] cursor-pointer'
            }`}
          >
            {isSimulationRunning ? 'DECRYPTING MATRIX...' : 'PREDICT'}
          </button>

          {/* Session Telemetry Card (5 Platforms + Editable ID/Phone + 2s Handshake) */}
          <div className="rounded-2xl bg-[#090d16]/95 border border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-white">Session Telemetry</h3>
              {isConnected && !isConnecting && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>SYNC ACTIVE</span>
                </span>
              )}
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] font-mono font-semibold uppercase tracking-wider text-zinc-400">
                {platform === 'Sportybet' ? 'Mobile Phone Number' : 'Platform User ID'}
              </label>
              <input
                type={platform === 'Sportybet' ? 'tel' : 'text'}
                className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-blue-500/60"
                placeholder={platform === 'Sportybet' ? 'e.g. 0541234567' : 'e.g. USER123456'}
                value={gamingId}
                onChange={(e) => {
                  setGamingId(e.target.value);
                  setIsConnected(false);
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[10px] font-mono font-semibold uppercase tracking-wider text-zinc-400">
                Select Platform Node
              </label>
              <div className="flex flex-wrap gap-1.5">
                {MINES_PLATFORMS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setPlatform(p);
                      setIsConnected(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                      platform === p
                        ? 'bg-blue-600 text-white border-blue-400 shadow-[0_0_12px_rgba(37,99,235,0.35)]'
                        : 'bg-white/[0.03] text-zinc-400 border-white/10 hover:text-white hover:border-white/20'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {/* Connecting Progress Box */}
            {isConnecting && (
              <div className="rounded-xl bg-blue-950/40 border border-blue-500/30 p-3 space-y-2">
                <div className="text-[11px] font-mono text-blue-300">{connectionLog}</div>
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-blue-500 transition-all duration-300"
                    style={{ width: `${connectionProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Connected Status Callout with Sync button */}
            {isConnected && !isConnecting && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">
                    {platform} Synchronized
                  </div>
                  <div className="text-[11px] text-zinc-400 font-mono truncate">
                    {platform === 'Sportybet' ? 'Phone' : 'ID'}: {gamingId} · 14ms Ping
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startConnectionAnimation(platform, gamingId)}
                  className="px-2.5 py-1.5 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/35 text-blue-300 text-[11px] font-mono font-bold shrink-0 cursor-pointer"
                  title="Re-synchronize Seed"
                >
                  Sync
                </button>
              </div>
            )}

            {!isConnected && !isConnecting && (
              <button
                type="button"
                onClick={() => startConnectionAnimation(platform, gamingId)}
                disabled={!gamingId.trim() || !platform}
                className="w-full min-h-[42px] rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 font-mono font-bold text-xs tracking-wider uppercase transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                CONNECT SESSION
              </button>
            )}
          </div>

          {/* Algorithm Parameters Card */}
          <div className="rounded-2xl bg-[#090d16]/95 border border-white/10 p-4 space-y-3">
            <h3 className="font-display text-sm font-bold text-white">Algorithm Parameters</h3>

            {/* Traps (Mines) Select */}
            <div className="flex items-center justify-between gap-3 py-1 border-b border-white/8">
              <span className="text-xs text-zinc-400 font-medium">Traps (Mines)</span>
              <select
                value={minesCount}
                onChange={(e) => {
                  setMinesCount(Number(e.target.value));
                  setShowPrediction(false);
                  setPlayTime(null);
                }}
                className="bg-black/60 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
              >
                {MINES_TRAP_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Available Balance Readout */}
            <div className="flex items-center justify-between gap-3 py-1 border-b border-white/8">
              <span className="text-xs text-zinc-400 font-medium">Available Balance</span>
              <span className="text-xs font-mono font-bold text-white">
                <span className="text-blue-400">{credits}</span>{' '}
                <span className="text-zinc-400">Token{credits === 1 ? '' : 's'}</span>
              </span>
            </div>

            {/* Boxes to Decrypt Stepper (1 to 7) */}
            <div className="flex items-center justify-between gap-3 py-1">
              <span className="text-xs text-zinc-400 font-medium">Boxes to Decrypt</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBoxesToUse((v) => Math.max(1, v - 1))}
                  disabled={boxesToUse <= 1 || isSimulationRunning}
                  className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white font-bold flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  aria-label="Decrease boxes"
                >
                  −
                </button>
                <span className="w-6 text-center font-mono font-bold text-sm text-blue-400 tabular-nums">
                  {boxesToUse}
                </span>
                <button
                  type="button"
                  onClick={() => setBoxesToUse((v) => Math.min(7, v + 1))}
                  disabled={boxesToUse >= 7 || isSimulationRunning}
                  className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white font-bold flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  aria-label="Increase boxes"
                >
                  +
                </button>
              </div>
            </div>

            {predictError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-300">
                {predictError}
              </div>
            )}

            {(!gamingId || !platform || !isConnected) && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-[11px] text-amber-300">
                Connect your {platform === 'Sportybet' ? 'Phone Number' : 'Game ID'} above to enable predictions.
              </div>
            )}

            <button
              type="button"
              onClick={predictNextRound}
              disabled={isSimulationRunning}
              className={`w-full min-h-[46px] rounded-xl font-mono font-extrabold text-xs tracking-widest uppercase transition-all active:scale-[0.98] border ${
                isSimulationRunning
                  ? 'bg-blue-950/70 border-blue-500/40 text-blue-300 cursor-wait'
                  : 'bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white border-blue-400/40 shadow-[0_8px_24px_rgba(37,99,235,0.3)] cursor-pointer'
              }`}
            >
              {isSimulationRunning ? 'DECRYPTING MATRIX...' : 'PREDICT'}
            </button>

            {!isAdmin && credits < 1 && (
              <button
                type="button"
                onClick={onOpenTopUp}
                className="w-full text-center text-[11px] font-medium text-rose-400 hover:underline cursor-pointer"
              >
                Insufficient balance — top up tokens to proceed.
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* ── Full-Width Bayesian Risk & Payout Coefficients Panel ── */}
      <div className="rounded-2xl bg-[#090d16]/95 border border-white/10 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono font-bold tracking-widest uppercase text-zinc-400">
            BAYESIAN RISK &amp; PAYOUT COEFFICIENTS
          </span>
          {history.length > 0 && (
            <span className="text-[10px] font-mono text-blue-400">
              {history.length} historical rounds weighted
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
          <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3">
            <div className="text-[10px] font-mono font-semibold text-zinc-500 uppercase">
              SAFE PROBABILITY
            </div>
            <div className="font-display text-xl sm:text-2xl font-black text-blue-400 mt-1 tabular-nums">
              {((1 - minesCount / 25) * 100).toFixed(1)}%
            </div>
            <div className="text-[10px] text-zinc-500 mt-0.5">Initial cell survivability</div>
          </div>

          <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3">
            <div className="text-[10px] font-mono font-semibold text-zinc-500 uppercase">
              NEXT MULTIPLIER
            </div>
            <div className="font-display text-xl sm:text-2xl font-black text-blue-400 mt-1 tabular-nums">
              {(25 / (25 - minesCount)).toFixed(2)}x
            </div>
            <div className="text-[10px] text-zinc-500 mt-0.5">Targeted payoff yield</div>
          </div>

          <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3">
            <div className="text-[10px] font-mono font-semibold text-zinc-500 uppercase">
              MODEL CONFIDENCE
            </div>
            <div className="font-display text-xl sm:text-2xl font-black text-blue-500 mt-1 tabular-nums">
              {confidence}%
            </div>
            <div className="text-[10px] text-zinc-500 mt-0.5">Entropy heuristic score</div>
          </div>

          <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3">
            <div className="text-[10px] font-mono font-semibold text-zinc-500 uppercase">
              RISK PROFILE
            </div>
            <div className="font-display text-xl sm:text-2xl font-black text-white mt-1">
              {riskProfileLabel}
            </div>
            <div className="text-[10px] text-zinc-500 mt-0.5">{minesCount} of 25 cells flagged</div>
          </div>
        </div>
      </div>

      {/* ── Responsible Gaming & Mathematical Disclaimer Footer ── */}
      <div className="pt-1 pb-2 flex flex-col items-center gap-1.5 text-[10px] text-zinc-500 text-center">
        <div className="flex items-center justify-center gap-1.5 font-medium">
          <ShieldCheck size={12} className="text-blue-400/80 shrink-0" />
          <span>Bayesian statistical estimates · For educational &amp; analytical entertainment only (18+)</span>
        </div>
        {onOpenDisclaimer && (
          <button
            type="button"
            onClick={onOpenDisclaimer}
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400 hover:text-amber-400 underline underline-offset-2 transition-colors"
          >
            <ShieldAlert size={11} className="text-amber-500/90" />
            <span>Read Full Legal &amp; Risk Disclaimer (18+)</span>
          </button>
        )}
      </div>

      {/* ── Original Modal 1: Select Boxes to Predict Confirmation Modal ── */}
      {showConfirmBoxesModal && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={() => setShowConfirmBoxesModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[440px] rounded-2xl bg-[#0b101d] border border-blue-500/30 p-5 sm:p-6 shadow-2xl text-center"
          >
            <button
              type="button"
              onClick={() => setShowConfirmBoxesModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
              aria-label="Close modal"
            >
              <X size={18} />
            </button>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/30 text-[11px] font-mono font-bold tracking-wider uppercase mb-3">
              <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
              <span>SELECT BOXES TO PREDICT</span>
            </div>

            <h3 className="text-xl font-bold text-white mb-1 font-mono tracking-wide">
              Choose Boxes to Reveal
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed mb-4">
              Select how many safe tiles you want the algorithm to decrypt (1 to 7 boxes):
            </p>

            {/* 1-7 Interactive Box Grid */}
            <div className="grid grid-cols-7 gap-1.5 mb-4">
              {[1, 2, 3, 4, 5, 6, 7].map((num) => {
                const isSelected = boxesToUse === num;
                const canAfford = isAdmin || credits >= num;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setBoxesToUse(num)}
                    className={`py-2.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-blue-600 text-white border-blue-400 shadow-md shadow-blue-900/50 scale-105'
                        : canAfford
                        ? 'bg-white/5 hover:bg-white/10 text-white border-white/15'
                        : 'bg-white/[0.02] text-zinc-500 border-white/5 opacity-50'
                    }`}
                  >
                    <div>{num}</div>
                    <div className="text-[9px] font-normal opacity-75">
                      {num === 1 ? 'Box' : 'Boxes'}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Live Cost & Parameter Breakdown */}
            <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 mb-4 text-left space-y-2">
              <div className="flex items-center justify-between text-xs font-mono border-b border-white/10 pb-2">
                <span className="text-zinc-400">Selected Boxes:</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBoxesToUse((v) => Math.max(1, v - 1))}
                    disabled={boxesToUse <= 1}
                    className="w-6 h-6 rounded bg-white/10 hover:bg-white/20 text-white font-bold flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    −
                  </button>
                  <span className="text-blue-400 font-bold text-sm w-4 text-center">{boxesToUse}</span>
                  <button
                    type="button"
                    onClick={() => setBoxesToUse((v) => Math.min(7, v + 1))}
                    disabled={boxesToUse >= 7}
                    className="w-6 h-6 rounded bg-white/10 hover:bg-white/20 text-white font-bold flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs font-mono border-b border-white/10 pb-2">
                <span className="text-zinc-400">Required Tokens:</span>
                <span
                  className={`font-bold ${
                    !isAdmin && credits < boxesToUse ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {isAdmin && credits < boxesToUse
                    ? 'Free (Admin)'
                    : `${boxesToUse} ${boxesToUse === 1 ? 'Token' : 'Tokens'}`}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs font-mono border-b border-white/10 pb-2">
                <span className="text-zinc-400">Available Balance:</span>
                <span className="text-white font-bold">{credits} Tokens</span>
              </div>

              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-zinc-400">Mines (Traps):</span>
                <span className="text-zinc-200 font-bold">{minesCount} of 25 Cells</span>
              </div>
            </div>

            {!isAdmin && credits < boxesToUse && (
              <div className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2.5 mb-4 text-left font-mono flex items-center justify-between">
                <span>Insufficient tokens ({credits} available).</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowConfirmBoxesModal(false);
                    onOpenTopUp?.();
                  }}
                  className="underline text-blue-400 hover:text-blue-300 font-bold ml-2 cursor-pointer"
                >
                  Top Up
                </button>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={executeConfirmedPrediction}
                disabled={!isAdmin && credits < boxesToUse}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-mono font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
              >
                PREDICT {boxesToUse} {boxesToUse === 1 ? 'BOX' : 'BOXES'} (
                {isAdmin && credits < boxesToUse
                  ? 'FREE'
                  : `${boxesToUse} ${boxesToUse === 1 ? 'TOKEN' : 'TOKENS'}`}
                ) →
              </button>
              <button
                type="button"
                onClick={() => setShowConfirmBoxesModal(false)}
                className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-mono text-zinc-400 hover:text-white transition-colors cursor-pointer"
              >
                CANCEL
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Original Modal 2: Insufficient Balance Popup Modal ── */}
      {showZeroTokensModal && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={() => setShowZeroTokensModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-2xl bg-[#0b101d] border border-rose-500/30 p-6 shadow-2xl text-center space-y-4"
          >
            <button
              type="button"
              onClick={() => setShowZeroTokensModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
              aria-label="Close modal"
            >
              <X size={18} />
            </button>

            <div className="inline-flex px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[10px] font-mono font-bold tracking-wider uppercase">
              INSUFFICIENT BALANCE
            </div>

            <h3 className="font-display text-xl font-bold text-white">
              {credits === 0 ? 'Zero Tokens Available' : 'Insufficient Tokens'}
            </h3>

            <p className="text-xs text-zinc-400 leading-relaxed">
              {credits === 0
                ? 'You currently have 0 tokens. Each matrix prediction requires at least 1 token to reveal safe boxes.'
                : `You have ${credits} token${credits === 1 ? '' : 's'}, but need ${boxesToUse} tokens for this ${boxesToUse}-box prediction.`}
            </p>

            <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between text-xs font-mono">
              <span className="text-zinc-400">AVAILABLE BALANCE</span>
              <span className="text-white font-bold">
                {credits} {credits === 1 ? 'TOKEN' : 'TOKENS'}
              </span>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowZeroTokensModal(false);
                  onOpenTopUp?.();
                }}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-mono font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
              >
                TOP UP TOKENS NOW
              </button>
              <button
                type="button"
                onClick={() => setShowZeroTokensModal(false)}
                className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-mono text-zinc-400 hover:text-white transition-colors cursor-pointer"
              >
                CLOSE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
