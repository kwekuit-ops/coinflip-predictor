import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Brain, Sparkles, Link2, ShieldCheck, CheckCircle2, AlertCircle, Loader2, Lock } from 'lucide-react';
import { playScanSound } from '../utils/sounds';

const platforms = ['1win.com', 'SportyBet', 'Betwinner'];

const PredictorPanel = ({
  history,
  credits,
  isSpinning = false,
  soundEnabled = true,
  isActive = true,
  onStartPredict,
  onPredict,
  connectedAccounts = {},
  onConnectAccount,
}) => {
  const [status, setStatus] = useState('Idle');
  const [prediction, setPrediction] = useState(null);
  const [confidence, setConfidence] = useState(0);
  const [isPredicting, setIsPredicting] = useState(false);
  const [platform, setPlatform] = useState(platforms[0]);

  // Form input state
  const [accountIdInput, setAccountIdInput] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState('');
  const predictTimerRef = useRef(null);
  const predictingLockRef = useRef(false);
  const soundEnabledRef = useRef(soundEnabled);
  const isActiveRef = useRef(isActive);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    return () => {
      if (predictTimerRef.current) clearInterval(predictTimerRef.current);
      predictingLockRef.current = false;
    };
  }, []);

  // Active platform connection check
  const activeConnectedId = connectedAccounts[platform];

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
      if (onConnectAccount) {
        await onConnectAccount(platform, cleanId);
        setAccountIdInput('');
      }
    } catch (err) {
      setConnectError(err.message || 'Failed to link account.');
    } finally {
      setConnecting(false);
    }
  };

  const handlePredict = async () => {
    if (!activeConnectedId) {
      setConnectError(`Please connect your ${platform} account before predicting.`);
      return;
    }

    if (predictingLockRef.current || isPredicting || isSpinning || credits < 1) return;

    predictingLockRef.current = true;
    setIsPredicting(true);
    setPrediction(null);
    setStatus('Authorizing');

    if (onStartPredict) {
      let success;
      try {
        success = await onStartPredict();
      } catch {
        success = false;
      }
      if (!success) {
        predictingLockRef.current = false;
        setIsPredicting(false);
        setStatus('Idle');
        return;
      }
    }

    setStatus('Analyzing');

    const statuses = ['Analyzing', 'Scanning', 'Syncing', 'Locked'];
    let i = 0;
    if (predictTimerRef.current) clearInterval(predictTimerRef.current);
    predictTimerRef.current = setInterval(() => {
      if (i < statuses.length) {
        setStatus(statuses[i]);
        if (soundEnabledRef.current && isActiveRef.current) {
          playScanSound();
        }
        i++;
      } else {
        clearInterval(predictTimerRef.current);
        predictTimerRef.current = null;

        let pred = Math.random() > 0.5 ? 'HEAD' : 'TAIL';
        let conf = 70 + Math.floor(Math.random() * 25);

        if (history?.length >= 2 && history[0] === history[1]) {
          pred = history[0] === 'HEAD' ? 'TAIL' : 'HEAD';
          conf = 88;
        }

        setPrediction(pred);
        setConfidence(conf);
        setStatus('Ready');
        setIsPredicting(false);
        predictingLockRef.current = false;

        onPredict?.(pred);
      }
    }, 500);
  };

  const isHead = prediction === 'HEAD';

  return (
    <div className="glass-card rounded-2xl p-3.5 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center">
            <Brain className="w-4 h-4 sm:w-5 sm:h-5 text-blue-400" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-white tracking-tight">AI Predictor</p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isPredicting ? 'bg-amber-400 animate-pulse' : prediction ? 'bg-emerald-400' : 'bg-zinc-600'
                }`}
              />
              <span className="text-[11px] text-zinc-500 font-medium truncate">{status}</span>
            </div>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {prediction && !isPredicting && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="shrink-0 text-right"
            >
              <p className="text-[10px] font-semibold text-emerald-400/90 uppercase tracking-wider whitespace-nowrap">
                {confidence}% match
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Platform Selector Tabs */}
      <div>
        <div className="flex bg-white/[0.02] p-1 rounded-xl border border-white/5 relative">
          {platforms.map((p) => {
            const isPlatformLinked = Boolean(connectedAccounts[p]);
            return (
              <button
                key={p}
                onClick={() => {
                  setPlatform(p);
                  setConnectError('');
                  setAccountIdInput('');
                }}
                disabled={isPredicting || isSpinning}
                className={`flex-1 relative z-10 text-[10px] sm:text-[11px] font-bold py-2 rounded-lg transition-colors flex items-center justify-center gap-1 ${
                  platform === p ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                } ${isPredicting || isSpinning ? 'cursor-not-allowed opacity-50' : ''}`}
              >
                {platform === p && (
                  <motion.div
                    layoutId="active-platform"
                    className="absolute inset-0 bg-blue-500/20 rounded-lg -z-10 border border-blue-500/30 shadow-[0_0_12px_rgba(59,130,246,0.15)]"
                    transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }}
                  />
                )}
                <span>{p}</span>
                {isPlatformLinked && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" title="Linked" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── SECTION: Per-Platform Account Connection ────────────────── */}
      <AnimatePresence mode="wait">
        {!activeConnectedId ? (
          <motion.div
            key={`form-${platform}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="rounded-xl border border-blue-500/30 bg-gradient-to-b from-blue-950/40 via-blue-900/20 to-black/40 p-4 space-y-3 shadow-lg"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                <Link2 size={16} />
              </div>
              <div>
                <h3 className="text-xs font-bold text-white tracking-tight">Connect {platform} Account</h3>
                <p className="text-[10px] text-zinc-400">One-time setup required for {platform}</p>
              </div>
            </div>

            <form onSubmit={handleConnectSubmit} className="space-y-2.5 pt-1">
              <div>
                <label className="block text-[10px] font-semibold text-zinc-400 uppercase tracking-wider mb-1">
                  {platform} Gaming ID / Phone
                </label>
                <input
                  type="text"
                  value={accountIdInput}
                  onChange={(e) => {
                    setAccountIdInput(e.target.value);
                    if (connectError) setConnectError('');
                  }}
                  placeholder={`Enter your ${platform} Gaming ID or Number`}
                  className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-blue-500/50"
                />
              </div>

              {connectError && (
                <div className="flex items-center gap-1.5 text-red-400 text-[11px]">
                  <AlertCircle size={13} className="shrink-0" />
                  <span>{connectError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={connecting}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 text-white text-xs font-bold border border-blue-400/30 shadow-[0_4px_20px_rgba(59,130,246,0.3)] hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {connecting ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Connecting {platform}…</span>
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
          /* Connected Status Badge for Active Platform */
          <motion.div
            key={`status-${platform}`}
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            className="flex items-center justify-between p-3 rounded-xl border bg-emerald-500/10 border-emerald-500/20"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <CheckCircle2 size={16} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-white truncate">{platform}</span>
                  <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 uppercase tracking-wide shrink-0">
                    LINKED
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 font-mono truncate">ID: {activeConnectedId}</p>
              </div>
            </div>
            <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-400 shrink-0 pl-2">
              <ShieldCheck size={14} />
              <span>Verified</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Prediction Output Display */}
      <AnimatePresence mode="wait">
        {prediction && !isPredicting ? (
          <motion.div
            key="result"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`rounded-xl border px-3 py-2.5 sm:px-4 sm:py-3 text-center ${
              isHead
                ? 'bg-amber-500/10 border-amber-500/25'
                : 'bg-cyan-500/10 border-cyan-500/25'
            }`}
          >
            <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-0.5 sm:mb-1">Next round ({platform})</p>
            <p
              className={`font-display text-2xl sm:text-3xl font-black tracking-tight ${
                isHead ? 'text-amber-400' : 'text-cyan-400'
              }`}
            >
              {prediction}
            </p>
            <p className="text-[9px] text-zinc-500 font-medium mt-1">
              ⚡ Probability simulation notice: outcomes are random & non-guaranteed
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="placeholder"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="rounded-xl border border-dashed border-white/8 bg-white/[0.02] px-3 py-4 sm:px-4 sm:py-5 text-center"
          >
            <Sparkles className="w-4 h-4 text-zinc-600 mx-auto mb-1.5 sm:mb-2" />
            <p className="text-xs text-zinc-500">
              {activeConnectedId
                ? `Tap below to get your ${platform} signal`
                : `Connect your ${platform} account above to unlock signals`}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* History pill list */}
      {history.length > 0 && (
        <div>
          <p className="text-[10px] font-semibold text-zinc-600 uppercase tracking-wider mb-1.5 sm:mb-2">Recent</p>
          <div className="flex flex-wrap gap-1.5">
            {history.slice(0, 8).map((side, i) => (
              <span
                key={`${side}-${i}`}
                className={`text-[10px] font-bold px-2 py-1 rounded-md border ${
                  side === 'HEAD'
                    ? 'bg-amber-500/10 text-amber-400/90 border-amber-500/20'
                    : 'bg-cyan-500/10 text-cyan-400/90 border-cyan-500/20'
                }`}
              >
                {side === 'HEAD' ? 'H' : 'T'}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Prediction Trigger Button */}
      <div>
        {!isPredicting && !isSpinning ? (
          <button
            type="button"
            disabled={!activeConnectedId || credits < 1}
            onClick={handlePredict}
            className={`w-full min-h-[48px] font-display font-bold py-3.5 sm:py-3 rounded-xl text-[14px] sm:text-sm tracking-wide transition-all active:scale-[0.98] ${
              !activeConnectedId
                ? 'bg-zinc-800/80 text-zinc-500 border border-white/5 cursor-not-allowed flex items-center justify-center gap-2'
                : credits < 1
                ? 'bg-red-500/10 text-red-400 border border-red-500/20 cursor-not-allowed'
                : 'bg-gradient-to-r from-blue-600 to-blue-500 text-white border border-blue-400/30 shadow-[0_8px_24px_rgba(59,130,246,0.35)]'
            }`}
          >
            {!activeConnectedId ? (
              <>
                <Lock size={15} />
                <span>Connect {platform} Account Above</span>
              </>
            ) : credits < 1 ? (
              'Need tokens (Tap +)'
            ) : (
              `Predict ${platform} next round`
            )}
          </button>
        ) : (
          <div className="flex justify-center items-center gap-2 min-h-[48px] py-3 rounded-xl bg-white/[0.03] border border-white/5">
            {[0, 1, 2].map((i) => (
              <motion.div
                key={i}
                animate={{ opacity: [0.25, 1, 0.25], scale: [0.85, 1.1, 0.85] }}
                transition={{ repeat: Infinity, duration: 0.7, delay: i * 0.15 }}
                className="w-2 h-2 bg-blue-400 rounded-full"
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default PredictorPanel;
