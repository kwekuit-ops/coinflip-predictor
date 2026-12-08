import { motion } from 'framer-motion';
import { Skull, Gem } from 'lucide-react';

const GoldStarIcon = () => (
  <svg viewBox="0 0 100 100" className="w-[76%] h-[76%] drop-shadow-[0_0_12px_rgba(250,204,21,0.55)]">
    <defs>
      <linearGradient id="flipcordStarGold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FEF9C3" />
        <stop offset="35%" stopColor="#FDE047" />
        <stop offset="75%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
    </defs>
    <path
      d="M50 5 L64 35 L97 38 L72 61 L79 94 L50 77 L21 94 L28 61 L3 38 L36 35 Z"
      fill="url(#flipcordStarGold)"
      stroke="#FEF08A"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
  </svg>
);

const MinesGrid = ({
  revealed = [],
  onTileClick,
  predictedSafeBoxes = null,
  isAnalyzing = false,
}) => {
  return (
    <div
      className={`grid grid-cols-5 gap-2 sm:gap-2.5 p-2.5 sm:p-3 rounded-2xl bg-black/50 border border-white/8 shadow-inner transition-opacity ${
        isAnalyzing ? 'animate-pulse' : ''
      }`}
    >
      {Array.from({ length: 25 }, (_, i) => {
        const revealedTile = revealed.find((t) => t.index === i);
        const isPredictedSafe = Array.isArray(predictedSafeBoxes) && predictedSafeBoxes.includes(i);

        // 1. Predicted Safe Gold Star Tile
        if (isPredictedSafe) {
          return (
            <motion.div
              key={`star-${i}`}
              initial={{ scale: 0.7, rotateY: 90, opacity: 0 }}
              animate={{ scale: 1, rotateY: 0, opacity: 1 }}
              transition={{
                delay: (i % 5) * 0.045 + Math.floor(i / 5) * 0.035,
                duration: 0.32,
                ease: 'easeOut',
              }}
              className="aspect-square rounded-xl bg-gradient-to-br from-yellow-500/25 via-amber-500/15 to-yellow-900/30 border border-yellow-400/60 shadow-[0_0_20px_rgba(234,179,8,0.28),inset_0_1px_0_rgba(254,240,138,0.35)] flex items-center justify-center select-none"
            >
              <GoldStarIcon />
            </motion.div>
          );
        }

        // 2. Click-revealed tile (if interactive)
        if (revealedTile) {
          return (
            <motion.div
              key={`rev-${i}`}
              initial={{ scale: 0.8, rotateY: 90 }}
              animate={{ scale: 1, rotateY: 0 }}
              className={`aspect-square rounded-xl border flex items-center justify-center ${
                revealedTile.isMine
                  ? 'bg-red-500/15 border-red-500/40'
                  : 'bg-emerald-500/15 border-emerald-500/40'
              }`}
            >
              {revealedTile.isMine ? (
                <Skull className="w-6 h-6 text-red-400" />
              ) : (
                <Gem className="w-6 h-6 text-emerald-400" />
              )}
            </motion.div>
          );
        }

        // 3. Unrevealed tactile 3D tile
        return (
          <motion.button
            key={`tile-${i}`}
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => onTileClick?.(i)}
            disabled={isAnalyzing}
            aria-label={`Grid tile ${i + 1}`}
            className={`aspect-square rounded-xl border transition-all relative overflow-hidden ${
              isAnalyzing
                ? 'bg-yellow-500/8 border-yellow-500/25'
                : 'bg-gradient-to-b from-[#1e1e26] to-[#131319] border-white/10 hover:border-yellow-500/35 shadow-[0_3px_0_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.06)]'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-white/10 block mx-auto" />
          </motion.button>
        );
      })}
    </div>
  );
};

export default MinesGrid;
