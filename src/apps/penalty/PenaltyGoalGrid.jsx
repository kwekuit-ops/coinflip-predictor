import { motion } from 'framer-motion';
import { Target } from 'lucide-react';

/**
 * Custom-rendered 3 × 5 Penalty Goal Arena visual modeled after 1win × PENALTY.
 * Features perspective white goalposts, fine mesh net, horizontal blue center band,
 * 15 circular football target rings, goalkeeper gloves, and penalty-spot soccer ball.
 */
export default function PenaltyGoalGrid({
  recommendedPosition = null,
  goalkeeperPosition = 'R2C3',
  gameMode = 'single_shot',
  isAnalyzing = false,
}) {
  const activeKeeper = goalkeeperPosition || 'R2C3';

  return (
    <div className="w-full select-none">
      {/* Dark Stadium Arena Container */}
      <div className="relative w-full rounded-2xl overflow-hidden bg-[#12141a] border border-white/10 pt-3 pb-4 px-2.5 sm:px-5 shadow-2xl">
        {/* Top Matchup / Mode Header */}
        <div className="relative z-10 flex items-center justify-center gap-2.5 mb-3">
          <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-display text-[11px] font-black tracking-wide shadow-sm">
            1W
          </span>
          <span className="font-display text-xs font-black italic text-lime-400 tracking-wider">
            VS
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-zinc-200 font-mono text-[10px] font-bold uppercase tracking-wider">
            {gameMode === 'series' ? 'Series' : 'Single Shot'}
          </span>
        </div>

        {/* Perspective 3D Goal Frame + Net + 3×5 Targets */}
        <div className="relative mx-auto max-w-[460px]">
          {/* Horizontal blue 1win-style mid-net ribbon spanning behind the goal */}
          <div
            className="absolute -inset-x-5 top-[46%] -translate-y-1/2 h-[22%] bg-blue-600/35 border-y border-blue-400/35 pointer-events-none flex items-center justify-around overflow-hidden"
            aria-hidden
          >
            {Array.from({ length: 6 }, (_, idx) => (
              <span
                key={idx}
                className="font-display text-[11px] sm:text-xs font-black italic tracking-tight text-blue-200/20 select-none"
              >
                FlipCord
              </span>
            ))}
          </div>

          {/* White Perspective Goalposts & Crossbar */}
          <div className="relative rounded-t-xl border-t-[5px] sm:border-t-[6px] border-x-[5px] sm:border-x-[6px] border-zinc-200/90 bg-[#0d1016]/85 pt-3 pb-3.5 px-2.5 sm:px-4 shadow-[inset_0_8px_24px_rgba(0,0,0,0.75)]">
            {/* Fine Goal Net Mesh */}
            <div
              className="absolute inset-0 opacity-25 pointer-events-none"
              style={{
                backgroundImage:
                  'linear-gradient(rgba(255,255,255,0.28) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.28) 1px, transparent 1px)',
                backgroundSize: '12px 12px',
              }}
              aria-hidden
            />

            {/* Inner Goal Depth Posts */}
            <div
              className="absolute inset-y-0 left-[6%] w-[2px] bg-white/10 pointer-events-none"
              aria-hidden
            />
            <div
              className="absolute inset-y-0 right-[6%] w-[2px] bg-white/10 pointer-events-none"
              aria-hidden
            />

            {/* 3 × 5 (15-Position) Circular Target Matrix */}
            <div className="relative z-10 grid grid-cols-5 gap-2 sm:gap-3">
              {[1, 2, 3].map((row) =>
                [1, 2, 3, 4, 5].map((col) => {
                  const code = `R${row}C${col}`;
                  const isTarget = !isAnalyzing && recommendedPosition === code;
                  const isKeeper = activeKeeper === code;

                  return (
                    <div
                      key={code}
                      className="relative aspect-square flex items-center justify-center"
                    >
                      {/* Target Ring Base (circular football target emblem) */}
                      <motion.div
                        animate={
                          isAnalyzing
                            ? { opacity: [0.35, 0.9, 0.35], scale: [0.95, 1.03, 0.95] }
                            : isTarget
                            ? { scale: [1, 1.06, 1] }
                            : { opacity: 1, scale: 1 }
                        }
                        transition={
                          isAnalyzing
                            ? {
                                duration: 0.9,
                                repeat: Infinity,
                                delay: ((row - 1) * 5 + col) * 0.05,
                              }
                            : isTarget
                            ? { duration: 1.4, repeat: Infinity, ease: 'easeInOut' }
                            : { duration: 0.2 }
                        }
                        className={`relative w-full h-full rounded-full flex items-center justify-center transition-all ${
                          isTarget
                            ? 'bg-emerald-500/30 border-[2.5px] border-emerald-300 shadow-[0_0_22px_rgba(16,185,129,0.85)]'
                            : 'bg-black/35 border-[2px] border-dashed border-white/20'
                        }`}
                      >
                        {isTarget ? (
                          <div className="flex flex-col items-center justify-center">
                            <Target className="w-4 h-4 sm:w-5 sm:h-5 text-white drop-shadow" />
                          </div>
                        ) : isKeeper ? (
                          /* Stylized White Goalkeeper Gloves SVG */
                          <svg
                            viewBox="0 0 64 40"
                            className="w-[88%] h-[88%] drop-shadow-[0_3px_6px_rgba(0,0,0,0.65)]"
                            aria-label="Goalkeeper gloves"
                          >
                            {/* Left glove */}
                            <path
                              d="M11 32 L9 17 C9 14 11 13 12 16 L13 10 C13 8 16 8 16 11 L17 8 C17 6 20 6 20 10 L21 10 C22 8 24 9 24 12 L24 22 L28 19 C30 18 31 20 29 22 L23 30 C21 33 13 34 11 32 Z"
                              fill="#F4F4F5"
                              stroke="#A1A1AA"
                              strokeWidth="1.5"
                            />
                            {/* Right glove */}
                            <path
                              d="M53 32 L55 17 C55 14 53 13 52 16 L51 10 C51 8 48 8 48 11 L47 8 C47 6 44 6 44 10 L43 10 C42 8 40 9 40 12 L40 22 L36 19 C34 18 33 20 35 22 L41 30 C43 33 51 34 53 32 Z"
                              fill="#F4F4F5"
                              stroke="#A1A1AA"
                              strokeWidth="1.5"
                            />
                          </svg>
                        ) : (
                          /* Faint circular football emblem inside each unhighlighted target ring */
                          <div className="w-[58%] h-[58%] rounded-full border border-white/12 bg-white/[0.03] flex items-center justify-center">
                            <span className="w-2 h-2 rounded-full bg-white/10" />
                          </div>
                        )}
                      </motion.div>

                      {/* Floating SHOOT badge on the predicted target */}
                      {isTarget && (
                        <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-1.5 py-0.5 rounded bg-emerald-400 text-black text-[9px] font-mono font-black whitespace-nowrap shadow-md">
                          SHOOT {code}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Pitch Floor Line & Classic Penalty-Spot Soccer Ball */}
          <div className="relative flex flex-col items-center pt-4 pb-1">
            <div className="w-full h-px bg-white/10 mb-3" aria-hidden />
            <motion.div
              animate={
                isAnalyzing
                  ? { y: [0, -4, 0], rotate: [0, 12, -12, 0] }
                  : { y: 0, rotate: 0 }
              }
              transition={
                isAnalyzing
                  ? { duration: 0.7, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 0.3 }
              }
              className="relative"
            >
              {/* Ground shadow */}
              <div
                className="w-12 h-2.5 rounded-full bg-black/70 blur-[2px] absolute -bottom-1.5 left-1/2 -translate-x-1/2"
                aria-hidden
              />
              {/* 3D Soccer Ball SVG */}
              <svg viewBox="0 0 80 80" className="w-14 h-14 sm:w-16 sm:h-16 relative z-10">
                <defs>
                  <radialGradient id="arenaBallGrad" cx="35%" cy="28%" r="70%">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="70%" stopColor="#D4D4D8" />
                    <stop offset="100%" stopColor="#52525B" />
                  </radialGradient>
                </defs>
                <circle cx="40" cy="40" r="36" fill="url(#arenaBallGrad)" stroke="#18181B" strokeWidth="2" />
                <polygon points="40,26 52,35 47,49 33,49 28,35" fill="#18181B" />
                <polygon points="40,4 50,12 40,18 30,12" fill="#18181B" />
                <polygon points="73,27 64,36 70,47 75,37" fill="#18181B" />
                <polygon points="7,27 16,36 10,47 5,37" fill="#18181B" />
                <polygon points="57,71 51,59 63,58 65,65" fill="#18181B" />
                <polygon points="23,71 29,59 17,58 15,65" fill="#18181B" />
                <path
                  d="M40,26 L40,18 M52,35 L64,36 M28,35 L16,36 M47,49 L51,59 M33,49 L29,59"
                  stroke="#27272A"
                  strokeWidth="2"
                />
                <text
                  x="40"
                  y="42"
                  textAnchor="middle"
                  fontFamily="Outfit, Inter, sans-serif"
                  fontWeight="900"
                  fontSize="9"
                  fill="#FFFFFF"
                >
                  FC
                </text>
              </svg>
            </motion.div>
          </div>
        </div>

        {/* Scanning status pill */}
        {isAnalyzing && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center z-30 pointer-events-none">
            <div className="px-4 py-2 rounded-full bg-[#0d1016]/95 border border-emerald-400/45 text-emerald-300 text-xs font-mono font-bold tracking-wider shadow-xl">
              ANALYZING GOAL TARGETS…
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
