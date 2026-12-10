import { motion } from 'framer-motion';
import { Skull, Gem } from 'lucide-react';

const CleanStarIcon = () => (
  <svg viewBox="0 0 100 100" className="w-[80%] h-[80%]">
    <defs>
      <linearGradient id="starGradBlue" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="30%" stopColor="#BFDBFE" />
        <stop offset="70%" stopColor="#60A5FA" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
    </defs>
    <path
      d="M50 5 L64 35 L97 38 L72 61 L79 94 L50 77 L21 94 L28 61 L3 38 L36 35 Z"
      fill="url(#starGradBlue)"
      stroke="#1D4ED8"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);

const MinesGrid = ({
  probabilities = [],
  revealed = [],
  onTileClick,
  recommended = [],
  predictedSafeBoxes = null,
  isShuffling = false,
}) => {
  return (
    <div className={`mines-grid-matrix ${isShuffling ? 'is-analyzing' : ''}`}>
      {Array.from({ length: 25 }, (_, i) => {
        const isRevealed = revealed.find((t) => t.index === i);
        const isRecommended = recommended.includes(i);
        const isPredicted = Array.isArray(predictedSafeBoxes);
        const tileProb = probabilities[i];

        // 1. Predicted Safe Star Tile (Original PredictaCord Blue & White Star)
        if (isPredicted && predictedSafeBoxes.includes(i)) {
          return (
            <motion.div
              key={`star-${i}`}
              initial={{ scale: 0.85, rotateY: 90, opacity: 0 }}
              animate={{ scale: 1, rotateY: 0, opacity: 1 }}
              transition={{
                delay: (i % 5) * 0.04 + Math.floor(i / 5) * 0.03,
                duration: 0.3,
                ease: 'easeOut',
              }}
              whileHover={{ scale: 1.03 }}
              className="mines-3d-tile tile-predicted-star"
              aria-label={`Predicted safe tile ${i + 1}`}
            >
              <div className="flex items-center justify-center w-full h-full">
                <CleanStarIcon />
              </div>
            </motion.div>
          );
        }

        // 2. Click-revealed states (Mine or Safe Gem)
        if (isRevealed) {
          return (
            <motion.div
              key={`rev-${i}`}
              initial={{ scale: 0.8, rotateY: 90 }}
              animate={{ scale: 1, rotateY: 0 }}
              className={`mines-3d-tile ${
                isRevealed.isMine ? 'tile-revealed-mine' : 'tile-revealed-safe'
              }`}
            >
              {isRevealed.isMine ? (
                <Skull className="text-red-500" size={28} />
              ) : (
                <Gem className="text-blue-400" size={28} />
              )}
            </motion.div>
          );
        }

        // 3. Standard Unrevealed Mines Tile (Authentic 3D teal-blue button)
        return (
          <motion.div
            key={`tile-${i}`}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => onTileClick?.(i)}
            data-prob={typeof tileProb === 'number' ? tileProb.toFixed(3) : undefined}
            className={`mines-3d-tile tile-standard-unrevealed ${
              isRecommended ? 'tile-is-recommended' : ''
            }`}
            aria-label={`Mines tile ${i + 1}`}
          />
        );
      })}
    </div>
  );
};

export default MinesGrid;
