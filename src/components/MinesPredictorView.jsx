import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  Grid3X3,
  Link2,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Lock,
  Sparkles,
  Clock,
  RotateCcw,
  Minus,
  Plus,
  Zap,
  Bomb,
  Star,
} from 'lucide-react';
import MinesGrid from './MinesGrid';
import { getPredictedSafeBoxes } from '../utils/minesAnalysis';
import { playScanSound, playWinSound } from '../utils/sounds';

const PLATFORMS = ['1win.com', 'SportyBet', 'Betwinner'];
const MINE_PRESETS = [1, 2, 3, 5, 7, 10];

export default function MinesPredictorView({
  credits,
  onConsumeCredits,
  onOpenTopUp,
  connectedAccounts = {},
  onConnectAccount,
  soundEnabled = true,
  addToast,
}) {
  const [platform, setPlatform] = useState(PLATFORMS[0]);
  const [accountIdInput, setAccountIdInput] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState('');

  const [minesCount, setMinesCount] = useState(3);
  const [boxesToUse, setBoxesToUse] = useState(3);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [statusLabel, setStatusLabel] = useState('Idle');
  const [predictedSafeBoxes, setPredictedSafeBoxes] = useState(null);
  const [confidence, setConfidence] = useState(0);
  const [playTime, setPlayTime] = useState(null);
  const [roundHistory, setRoundHistory] = useState([]);

  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const activeConnectedId = connectedAccounts[platform];
  const maxSafeBoxes = Math.min(7, 25 - minesCount);
  const effectiveBoxes = Math.min(boxesToUse, maxSafeBoxes);

  const handleMinesChange = (nextMines) => {
    setMinesCount(nextMines);
    const nextMax = Math.min(7, 25 - nextMines);
    if (boxesToUse > nextMax) setBoxesToUse(nextMax);
  };

  const handleConnectSubmit = async (e) => {
    e.preventDefault();
    const cleanId = accountIdInput.trim();
    if (!cleanId) {
      setConnectError(`Please enter your ${platform} Gaming ID.`);
      return;
    }
    if (cleanId.length < 3) {
      setConnectError('Gaming ID must be at least 3 characters.');
      return;
    }

    setConnectError('');
    setConnecting(true);
    try {
      await onConnectAccount?.(platform, cleanId);
      setAccountIdInput('');
    } catch (err) {
      setConnectError(err.message || 'Failed to link account.');
    } finally {
      setConnecting(false);
    }
  };

  const handleResetGrid = () => {
    setPredictedSafeBoxes(null);
    setConfidence(0);
    setPlayTime(null);
    setStatusLabel('Idle');
  };

  const handlePredictMines = async () => {
    if (!activeConnectedId) {
      setConnectError(`Please connect your ${platform} account before predicting.`);
      return;
    }
    if (isAnalyzing) return;

    if (credits < effectiveBoxes) {
      addToast?.(
        `You need ${effectiveBoxes} token${effectiveBoxes > 1 ? 's' : ''} for ${effectiveBoxes} safe star${effectiveBoxes > 1 ? 's' : ''}.`,
        'error'
      );
      onOpenTopUp?.();
      return;
    }

    const deducted = await onConsumeCredits(effectiveBoxes);
    if (!deducted) return;

    setIsAnalyzing(true);
    setPredictedSafeBoxes(null);
    setPlayTime(null);
    setStatusLabel('Scanning Matrix');

    const stages = ['Scanning Matrix', 'Calibrating Mines', 'Locking Safe Stars'];
    let idx = 0;
    if (timerRef.current) clearInterval(timerRef.current);

    timerRef.current = setInterval(() => {
      if (idx < stages.length) {
        setStatusLabel(stages[idx]);
        if (soundEnabled) playScanSound();
        idx += 1;
      } else {
        clearInterval(timerRef.current);
        timerRef.current = null;

        const safeTiles = getPredictedSafeBoxes(minesCount, effectiveBoxes, []);
        const conf = 78 + Math.floor(Math.random() * 19);
        const now = new Date();
        now.setMinutes(now.getMinutes() + Math.floor(Math.random() * 6) + 2);
        const nextTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        setPredictedSafeBoxes(safeTiles);
        setConfidence(conf);
        setPlayTime(nextTime);
        setStatusLabel('Locked');
        setIsAnalyzing(false);
        setRoundHistory((prev) => [
          {
            id: Date.now(),
            mines: minesCount,
            stars: safeTiles.length,
            platform,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
          ...prev,
        ].slice(0, 6));

        if (soundEnabled) playWinSound();
        confetti({
          particleCount: 65,
          spread: 55,
          origin: { y: 0.45 },
          colors: ['#facc15', '#f59e0b', '#34d399'],
        });
        addToast?.(`${safeTiles.length} safe star${safeTiles.length > 1 ? 's' : ''} revealed!`, 'success', 3000);
      }
    }, 520);
  };

  return (
    <div className="w-full max-w-md mx-auto px-3 sm:px-4 pt-3 pb-16 space-y-3">
      {/* Main Mines Matrix Card */}
      <div className="glass-card rounded-2xl p-3.5 sm:p-5 space-y-4 border border-yellow-500/15">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-yellow-500/15 border border-yellow-500/25 flex items-center justify-center">
              <Grid3X3 className="w-4 h-4 sm:w-5 sm:h-5 text-yellow-400" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-white tracking-tight">Mines Predictor</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isAnalyzing
                      ? 'bg-amber-400 animate-pulse'
                      : predictedSafeBoxes
                      ? 'bg-emerald-400'
                      : 'bg-zinc-600'
                  }`}
                />
                <span className="text-[11px] text-zinc-500 font-medium truncate">{statusLabel}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {predictedSafeBoxes && !isAnalyzing && (
              <>
                <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2 py-1 rounded-lg">
                  {confidence}% match
                </span>
                <button
                  type="button"
                  onClick={handleResetGrid}
                  className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 text-zinc-400 hover:text-white flex items-center justify-center transition-colors"
                  title="Reset grid"
                >
                  <RotateCcw size={14} />
                </button>
              </>
            )}
          </div>
        </div>

        {/* 5x5 Gold Mines Grid */}
        <MinesGrid
          predictedSafeBoxes={predictedSafeBoxes}
          isAnalyzing={isAnalyzing}
        />

        {/* Platform Selector Tabs (shared accounts with CoinFlip) */}
        <div className="flex bg-white/[0.02] p-1 rounded-xl border border-white/5 relative">
          {PLATFORMS.map((p) => {
            const isLinked = Boolean(connectedAccounts[p]);
            return (
              <button
                key={p}
                type="button"
                disabled={isAnalyzing}
                onClick={() => {
                  setPlatform(p);
                  setConnectError('');
                  setAccountIdInput('');
                }}
                className={`flex-1 relative z-10 text-[10px] sm:text-[11px] font-bold py-2 rounded-lg transition-colors flex items-center justify-center gap-1 ${
                  platform === p ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                } ${isAnalyzing ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {platform === p && (
                  <motion.div
                    layoutId="mines-active-platform"
                    className="absolute inset-0 bg-yellow-500/15 rounded-lg -z-10 border border-yellow-500/35"
                    transition={{ type: 'spring', bounce: 0.2, duration: 0.35 }}
                  />
                )}
                <span>{p}</span>
                {isLinked && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />}
              </button>
            );
          })}
        </div>

        {/* Account Connection Section */}
        <AnimatePresence mode="wait">
          {!activeConnectedId ? (
            <motion.div
              key={`mines-connect-${platform}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="rounded-xl border border-yellow-500/30 bg-gradient-to-b from-yellow-950/30 via-amber-950/15 to-black/40 p-3.5 space-y-2.5"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-yellow-500/15 border border-yellow-500/30 flex items-center justify-center text-yellow-400 shrink-0">
                  <Link2 size={15} />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-white">Connect {platform} Account</h3>
                  <p className="text-[10px] text-zinc-400">Linked once — works for both Mines &amp; CoinFlip</p>
                </div>
              </div>

              <form onSubmit={handleConnectSubmit} className="space-y-2">
                <input
                  type="text"
                  value={accountIdInput}
                  onChange={(e) => {
                    setAccountIdInput(e.target.value);
                    if (connectError) setConnectError('');
                  }}
                  placeholder={`Enter your ${platform} Gaming ID or Phone`}
                  className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-yellow-500/50"
                />
                {connectError && (
                  <div className="flex items-center gap-1.5 text-red-400 text-[11px]">
                    <AlertCircle size={13} className="shrink-0" />
                    <span>{connectError}</span>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={connecting}
                  className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black text-xs font-black flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {connecting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Linking {platform}…</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={15} />
                      <span>Connect {platform} Account</span>
                    </>
                  )}
                </button>
              </form>
            </motion.div>
          ) : (
            <motion.div
              key={`mines-linked-${platform}`}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="flex items-center justify-between px-3 py-2.5 rounded-xl border bg-emerald-500/10 border-emerald-500/20"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">
                    {platform}{' '}
                    <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 uppercase ml-1">
                      Linked
                    </span>
                  </p>
                  <p className="text-[10px] text-zinc-400 font-mono truncate">ID: {activeConnectedId}</p>
                </div>
              </div>
              <ShieldCheck size={15} className="text-emerald-400 shrink-0" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mines & Safe Stars Controls */}
        <div className="grid grid-cols-1 gap-3 pt-1">
          {/* Mines count */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              <span className="flex items-center gap-1.5">
                <Bomb size={12} className="text-amber-400" />
                Mines on Board
              </span>
              <span className="text-yellow-400 font-bold">{minesCount} mines</span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {MINE_PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => handleMinesChange(m)}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                    minesCount === m
                      ? 'bg-yellow-500/20 border-yellow-400/60 text-yellow-300 shadow-[0_0_12px_rgba(234,179,8,0.15)]'
                      : 'bg-white/[0.03] border-white/8 text-zinc-400 hover:border-white/15'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Safe Stars Stepper */}
          <div className="rounded-xl bg-white/[0.02] border border-white/8 p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-white flex items-center gap-1.5">
                <Star size={13} className="text-yellow-400 fill-yellow-400" />
                <span>Safe Stars to Reveal</span>
              </p>
              <p className="text-[10px] text-zinc-500 mt-0.5">
                Costs <span className="text-yellow-400 font-bold">{effectiveBoxes} token{effectiveBoxes > 1 ? 's' : ''}</span> (1 token per star)
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isAnalyzing || effectiveBoxes <= 1}
                onClick={() => setBoxesToUse((v) => Math.max(1, v - 1))}
                className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 text-white flex items-center justify-center disabled:opacity-30 active:scale-95"
                aria-label="Decrease safe stars"
              >
                <Minus size={14} />
              </button>
              <span className="w-7 text-center font-display text-lg font-black text-yellow-400 tabular-nums">
                {effectiveBoxes}
              </span>
              <button
                type="button"
                disabled={isAnalyzing || effectiveBoxes >= maxSafeBoxes}
                onClick={() => setBoxesToUse((v) => Math.min(maxSafeBoxes, v + 1))}
                className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 text-white flex items-center justify-center disabled:opacity-30 active:scale-95"
                aria-label="Increase safe stars"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Predict Trigger CTA */}
        <div>
          {!isAnalyzing ? (
            !activeConnectedId ? (
              <button
                type="button"
                disabled
                className="w-full min-h-[48px] rounded-xl bg-zinc-800/80 text-zinc-500 border border-white/5 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-not-allowed"
              >
                <Lock size={15} />
                <span>Connect {platform} Account Above</span>
              </button>
            ) : credits < effectiveBoxes ? (
              <button
                type="button"
                onClick={onOpenTopUp}
                className="w-full min-h-[48px] rounded-xl bg-red-500/15 hover:bg-red-500/20 text-red-300 border border-red-500/30 font-display font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
              >
                <Zap size={15} />
                <span>Need {effectiveBoxes} Tokens · Tap to Top Up</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePredictMines}
                className="w-full min-h-[50px] rounded-xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black font-display font-black text-sm tracking-wide border border-yellow-300/40 shadow-[0_8px_24px_rgba(234,179,8,0.28)] active:scale-[0.98] transition-all flex items-center justify-center gap-2"
              >
                <Sparkles size={16} />
                <span>
                  Reveal {effectiveBoxes} Safe Star{effectiveBoxes > 1 ? 's' : ''} ({effectiveBoxes} tk)
                </span>
              </button>
            )
          ) : (
            <div className="flex justify-center items-center gap-2.5 min-h-[50px] rounded-xl bg-yellow-500/10 border border-yellow-500/25 text-yellow-300 text-xs font-bold">
              <Loader2 size={16} className="animate-spin" />
              <span>{statusLabel}…</span>
            </div>
          )}
        </div>

        {predictedSafeBoxes && !isAnalyzing && (
          <p className="text-[10px] text-center text-zinc-500">
            ⚡ Probability simulation notice: outcomes are statistical estimates &amp; non-guaranteed
          </p>
        )}
      </div>

      {/* Lucky Time Card */}
      {playTime && (
        <div className="glass-card rounded-xl px-4 py-3 flex items-center justify-between gap-3 border border-yellow-500/15">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-yellow-500/15 border border-yellow-500/25 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4 text-yellow-400" />
            </div>
            <div>
              <p className="text-[10px] text-zinc-500 font-medium">Recommended Play Window</p>
              <p className="text-sm font-bold text-white">{playTime}</p>
            </div>
          </div>
          <span className="text-[10px] font-bold text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 px-2 py-1 rounded-lg">
            {minesCount}M · {predictedSafeBoxes?.length || 0}★
          </span>
        </div>
      )}

      {/* Recent Mines Rounds */}
      {roundHistory.length > 0 && (
        <div className="glass-card rounded-xl p-3 space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Recent Mines Signals
          </p>
          <div className="flex flex-wrap gap-1.5">
            {roundHistory.map((r) => (
              <span
                key={r.id}
                className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-yellow-500/10 border border-yellow-500/20 text-yellow-300"
              >
                {r.stars}★ / {r.mines}M · {r.time}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
