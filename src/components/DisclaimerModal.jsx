import { motion, AnimatePresence } from 'framer-motion';
import { X, ShieldAlert, AlertTriangle, Info, Scale, HeartHandshake } from 'lucide-react';

const DisclaimerModal = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/80 backdrop-blur-md"
        />

        {/* Modal Container */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          className="relative w-full max-w-lg bg-[#0c0d12] border border-white/10 rounded-3xl p-5 sm:p-6 shadow-2xl z-10 space-y-5 max-h-[85vh] flex flex-col"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 pb-4 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-400">
                <ShieldAlert size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">Legal & Risk Disclaimer</h2>
                <p className="text-xs text-zinc-400">Important terms of service & user notice</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-zinc-400 hover:text-white rounded-xl bg-white/5 hover:bg-white/10 border border-white/5 transition-colors"
              aria-label="Close modal"
            >
              <X size={18} />
            </button>
          </div>

          {/* Scrollable Content */}
          <div className="space-y-4 overflow-y-auto pr-1 text-xs text-zinc-300 leading-relaxed font-normal flex-1 custom-scrollbar">
            {/* Alert Banner */}
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-300 flex items-start gap-2.5">
              <AlertTriangle size={18} className="shrink-0 mt-0.5 text-amber-400" />
              <p>
                <strong>Notice:</strong> This application is a statistical probability modeling tool intended strictly for <strong>entertainment and educational purposes only</strong>.
              </p>
            </div>

            {/* Section 1 */}
            <div className="space-y-1.5 p-3.5 rounded-2xl bg-white/[0.02] border border-white/5">
              <div className="flex items-center gap-2 font-bold text-white text-xs">
                <Info size={14} className="text-blue-400 shrink-0" />
                <span>1. No Guarantee of Outcomes</span>
              </div>
              <p className="text-zinc-400">
                Probability algorithms analyze past streak patterns to generate statistical models. Coin flips, mines boards, and casino games utilize Independent Random Number Generators (RNG). Past outcomes do not determine future results, and accuracy is not guaranteed.
              </p>
            </div>

            {/* Section 2 */}
            <div className="space-y-1.5 p-3.5 rounded-2xl bg-white/[0.02] border border-white/5">
              <div className="flex items-center gap-2 font-bold text-white text-xs">
                <Scale size={14} className="text-purple-400 shrink-0" />
                <span>2. Financial & Gambling Risk Notice</span>
              </div>
              <p className="text-zinc-400">
                This software does not offer financial advice, gambling services, or wagering mechanisms. Users assume full personal responsibility for any actions taken on third-party gaming or betting platforms (e.g. 1win, SportyBet, Betwinner).
              </p>
            </div>

            {/* Section 3 */}
            <div className="space-y-1.5 p-3.5 rounded-2xl bg-white/[0.02] border border-white/5">
              <div className="flex items-center gap-2 font-bold text-white text-xs">
                <HeartHandshake size={14} className="text-emerald-400 shrink-0" />
                <span>3. Responsible Gaming (18+)</span>
              </div>
              <p className="text-zinc-400">
                You must be at least 18 years old (or the legal gambling age in your jurisdiction) to use third-party gaming sites. Please play responsibly, set strict budgets, and never risk money you cannot afford to lose.
              </p>
            </div>

            {/* Section 4 */}
            <div className="space-y-1.5 p-3.5 rounded-2xl bg-white/[0.02] border border-white/5">
              <div className="flex items-center gap-2 font-bold text-white text-xs">
                <ShieldAlert size={14} className="text-zinc-400 shrink-0" />
                <span>4. Third-Party Independence</span>
              </div>
              <p className="text-zinc-400">
                FlipCord (CoinFlip &amp; Mines Predictor) is an independent utility and is not affiliated, endorsed, or partnered with 1win, SportyBet, Betwinner, or any gaming operators. All trademarks belong to their respective owners.
              </p>
            </div>
          </div>

          {/* Footer Action */}
          <div className="pt-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 rounded-2xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs border border-white/10 transition-colors"
            >
              I Understand & Accept
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default DisclaimerModal;
