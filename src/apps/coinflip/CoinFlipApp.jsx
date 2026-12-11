import { useState, useCallback, useEffect, useRef } from 'react';
import { Clock, ShieldCheck, ShieldAlert } from 'lucide-react';
import confetti from 'canvas-confetti';
import Coin from '../../components/Coin';
import PredictorPanel from '../../components/PredictorPanel';
import { emailToPhone } from '../../utils/phone';
import { playFlipSound, playWinSound, playLossSound } from '../../utils/sounds';

const getInitialSignalTime = () => {
  const now = new Date();
  const randomMinutes = Math.floor(Math.random() * 4) + 2; // 2 to 5 minutes
  now.setMinutes(now.getMinutes() + randomMinutes);
  return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

/**
 * Independent CoinFlip Predictor Application Module
 * Preserves original CoinFlip engine, state, 3-platform accounts, and electric-blue identity.
 */
export default function CoinFlipApp({
  user,
  credits,
  onConsumeCredits,
  connectedAccounts,
  onConnectAccount,
  soundEnabled = true,
  isActive = true,
  onBusyChange,
  onOpenDisclaimer,
}) {
  const [history, setHistory] = useState([]);
  const [isSpinning, setIsSpinning] = useState(false);
  const [result, setResult] = useState('HEAD');
  const [signalTime, setSignalTime] = useState(getInitialSignalTime);

  const spinTimeoutRef = useRef(null);
  const soundEnabledRef = useRef(soundEnabled);
  const isActiveRef = useRef(isActive);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    onBusyChange?.(isSpinning);
  }, [isSpinning, onBusyChange]);

  useEffect(() => {
    return () => {
      if (spinTimeoutRef.current) clearTimeout(spinTimeoutRef.current);
    };
  }, []);

  const playSoundEffect = useCallback((type) => {
    if (!soundEnabledRef.current || !isActiveRef.current) return;
    if (type === 'flip') playFlipSound();
    if (type === 'win') playWinSound();
    if (type === 'loss') playLossSound();
  }, []);

  const handleStartPredict = useCallback(async () => {
    return onConsumeCredits(1);
  }, [onConsumeCredits]);

  const handlePredictionTrigger = useCallback(
    (predictedSide) => {
      if (isSpinning) return;
      setIsSpinning(true);
      playSoundEffect('flip');

      if (spinTimeoutRef.current) clearTimeout(spinTimeoutRef.current);
      spinTimeoutRef.current = setTimeout(() => {
        spinTimeoutRef.current = null;
        setResult(predictedSide);
        setIsSpinning(false);
        setHistory((prev) => [predictedSide, ...prev].slice(0, 10));

        if (isActiveRef.current) {
          playSoundEffect('win');
          confetti({
            particleCount: 60,
            spread: 50,
            origin: { y: 0.5 },
            colors: ['#f7d358', '#60a5fa'],
          });
        }

        const nextTime = new Date();
        const randomMinutes = Math.floor(Math.random() * 4) + 2; // 2 to 5 minutes
        nextTime.setMinutes(nextTime.getMinutes() + randomMinutes);
        setSignalTime(nextTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }, 3000);
    },
    [isSpinning, playSoundEffect]
  );

  return (
    <div className="coinflip-scope">
      <section className="relative grid-bg flex items-center justify-center px-3 py-2 sm:py-6 min-h-[28dvh] sm:min-h-[32dvh] max-h-[38dvh] sm:max-h-none">
        <div
          className="absolute top-0 inset-x-0 h-16 sm:h-24 bg-gradient-to-b from-[#08080a] to-transparent pointer-events-none z-10"
          aria-hidden
        />
        <Coin result={result} isSpinning={isSpinning} />
        <div
          className="absolute bottom-0 inset-x-0 h-20 sm:h-32 bg-gradient-to-t from-[#08080a] via-[#08080a]/90 to-transparent pointer-events-none z-10"
          aria-hidden
        />
      </section>

      <section className="px-3 sm:px-4 pb-16 safe-bottom">
        <div className="w-full max-w-md mx-auto space-y-2.5 sm:space-y-3">
          <PredictorPanel
            history={history}
            credits={credits}
            isSpinning={isSpinning}
            soundEnabled={soundEnabled}
            isActive={isActive}
            onStartPredict={handleStartPredict}
            onPredict={handlePredictionTrigger}
            connectedAccounts={connectedAccounts}
            onConnectAccount={onConnectAccount}
          />

          {/* Time to play card (original electric-blue accent) */}
          <div className="glass-card rounded-xl px-3.5 py-3 sm:px-4 flex items-center gap-3">
            <div className="shrink-0 w-10 h-10 rounded-lg bg-blue-500/15 border border-blue-500/20 flex items-center justify-center">
              <Clock className="w-4 h-4 text-blue-400" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-zinc-500 font-medium">Time to play</p>
              <p className="text-sm font-bold text-white">{signalTime}</p>
            </div>
          </div>

          {/* Synced account badge */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl border bg-emerald-500/5 border-emerald-500/15 text-emerald-500 text-[10px] font-medium justify-between">
            <span className="truncate">☁️ Synced · {emailToPhone(user.email)}</span>
            {Object.keys(connectedAccounts || {}).length > 0 && (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-300 border border-blue-500/30 shrink-0">
                {Object.keys(connectedAccounts).length} Platform
                {Object.keys(connectedAccounts).length > 1 ? 's' : ''} Linked
              </span>
            )}
          </div>

          {/* Footer Legal & Disclaimer banner */}
          <div className="pt-1 pb-2 flex flex-col items-center gap-1.5 text-[10px] text-zinc-500">
            <div className="flex items-center justify-center gap-1.5 font-medium">
              <ShieldCheck size={12} className="text-zinc-500 shrink-0" />
              <span>For entertainment &amp; simulation purposes only</span>
            </div>
            <button
              type="button"
              onClick={onOpenDisclaimer}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400 hover:text-amber-400 underline underline-offset-2 transition-colors"
            >
              <ShieldAlert size={11} className="text-amber-500/90" />
              <span>Read Full Legal &amp; Risk Disclaimer (18+)</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
