import { motion } from 'framer-motion';
import { Target } from 'lucide-react';

// Exact 3 × 5 target center coordinates inside the 520 × 340 broadcast stadium stage
const ROW_Y = { 1: 112, 2: 162, 3: 212 };
const COL_X = { 1: 140, 2: 200, 3: 260, 4: 320, 5: 380 };

/**
 * High-craft custom 3 × 5 Penalty Goal Arena modeled closely after the reference:
 * Smooth charcoal studio backdrop, subtle horizontal dark turf bands,
 * 3D white perspective goalposts sitting in front of a vibrant royal-blue center band,
 * detailed segmented football target rings (3×5), bright 3D goalkeeper gloves,
 * classic penalty-spot soccer ball, and animated emerald shot trajectory.
 */
export default function PenaltyGoalGrid({
  recommendedPosition = null,
  goalkeeperPosition = 'R2C3',
  gameMode = 'single_shot',
  isAnalyzing = false,
}) {
  const activeKeeper = goalkeeperPosition || 'R2C3';

  let targetCoord = null;
  if (!isAnalyzing && recommendedPosition) {
    const match = /^R([1-3])C([1-5])$/.exec(recommendedPosition);
    if (match) {
      targetCoord = { x: COL_X[Number(match[2])], y: ROW_Y[Number(match[1])] };
    }
  }

  return (
    <div className="w-full select-none">
      <div className="relative w-full rounded-2xl overflow-hidden bg-[#181a1f] border border-white/10 shadow-2xl">
        {/* Full Stadium Arena Stage (matches reference proportions) */}
        <div className="relative w-full aspect-[520/340] mx-auto">
          {/* Layer 1: Studio Backdrop, Turf Stripes, Blue Band, Mesh Net, 3D White Goal Frame & Shot Arc */}
          <svg
            viewBox="0 0 520 340"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden
          >
            <defs>
              {/* Smooth charcoal studio sky backdrop */}
              <radialGradient id="stadiumSky" cx="50%" cy="18%" r="75%">
                <stop offset="0%" stopColor="#282b33" />
                <stop offset="55%" stopColor="#181a20" />
                <stop offset="100%" stopColor="#0f1115" />
              </radialGradient>

              {/* Dark stadium turf floor */}
              <linearGradient id="stadiumTurf" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#0b0c10" />
                <stop offset="55%" stopColor="#12141a" />
                <stop offset="100%" stopColor="#0a0b0f" />
              </linearGradient>

              {/* Vibrant royal-blue mid-net banner */}
              <linearGradient id="royalBand" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#1d5fd1" />
                <stop offset="50%" stopColor="#174dad" />
                <stop offset="100%" stopColor="#123d8a" />
              </linearGradient>

              {/* Fine diagonal-capable stadium net mesh */}
              <pattern id="fineGoalNet" width="11" height="11" patternUnits="userSpaceOnUse">
                <path
                  d="M 11 0 L 0 0 0 11"
                  fill="none"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="0.85"
                />
              </pattern>

              {/* Smooth white aluminum goalpost shading */}
              <linearGradient id="whitePostGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="60%" stopColor="#E4E4E7" />
                <stop offset="100%" stopColor="#A1A1AA" />
              </linearGradient>

              {/* Inner back post shading */}
              <linearGradient id="backPostGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#D4D4D8" />
                <stop offset="100%" stopColor="#71717A" />
              </linearGradient>
            </defs>

            {/* Studio Sky */}
            <rect x="0" y="0" width="520" height="340" fill="url(#stadiumSky)" />

            {/* Dark Pitch Turf Floor (y=186..340) with subtle horizontal mower bands */}
            <rect x="0" y="186" width="520" height="154" fill="url(#stadiumTurf)" />
            <rect x="0" y="218" width="520" height="26" fill="rgba(255,255,255,0.018)" />
            <rect x="0" y="272" width="520" height="30" fill="rgba(255,255,255,0.018)" />

            {/* Full-Width Royal Blue Mid-Net Banner (behind posts & net) */}
            <rect x="0" y="142" width="520" height="40" fill="url(#royalBand)" />
            <line x1="0" y1="142" x2="520" y2="142" stroke="#3b82f6" strokeWidth="1.5" opacity="0.85" />
            <line x1="0" y1="182" x2="520" y2="182" stroke="#3b82f6" strokeWidth="1.5" opacity="0.85" />

            {/* Subtle repeating brand watermark along blue ribbon */}
            {[40, 114, 188, 260, 332, 406, 480].map((tx) => (
              <text
                key={tx}
                x={tx}
                y="167"
                textAnchor="middle"
                fontFamily="Outfit, Inter, sans-serif"
                fontWeight="900"
                fontStyle="italic"
                fontSize="13.5"
                fill="rgba(191,219,254,0.28)"
              >
                1win
              </text>
            ))}

            {/* Goal Back Net Shadow & Mesh (Trapezoid) */}
            <polygon
              points="96,72 424,72 404,234 116,234"
              fill="rgba(8,10,14,0.52)"
            />
            <polygon
              points="96,72 424,72 404,234 116,234"
              fill="url(#fineGoalNet)"
            />

            {/* Left & Right Angled Side Net Depth Panels */}
            <polygon
              points="64,242 88,72 116,234 94,242"
              fill="url(#fineGoalNet)"
              opacity="0.85"
            />
            <polygon
              points="456,242 432,72 404,234 426,242"
              fill="url(#fineGoalNet)"
              opacity="0.85"
            />

            {/* Inner Back Goal Depth Stanchions (elbow bars from top corners down to back floor) */}
            <path
              d="M 88 72 L 106 96 L 116 234"
              fill="none"
              stroke="url(#backPostGrad)"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.8"
            />
            <path
              d="M 432 72 L 414 96 L 404 234"
              fill="none"
              stroke="url(#backPostGrad)"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.8"
            />
            <line x1="116" y1="234" x2="404" y2="234" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" />

            {/* Soft Contact Shadows under Goalpost Bases & Soccer Ball */}
            <ellipse cx="64" cy="244" rx="16" ry="4" fill="rgba(0,0,0,0.75)" />
            <ellipse cx="456" cy="244" rx="16" ry="4" fill="rgba(0,0,0,0.75)" />
            <ellipse cx="260" cy="316" rx="34" ry="7.5" fill="rgba(0,0,0,0.78)" />

            {/* Main 3D Perspective White Aluminum Goal Frame (in front of blue ribbon) */}
            <path
              d="M 64 242 L 88 73 Q 89 67 95 67 L 425 67 Q 431 67 432 73 L 456 242"
              fill="none"
              stroke="rgba(0,0,0,0.6)"
              strokeWidth="12.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              transform="translate(0 2.5)"
            />
            <path
              d="M 64 242 L 88 73 Q 89 67 95 67 L 425 67 Q 431 67 432 73 L 456 242"
              fill="none"
              stroke="url(#whitePostGrad)"
              strokeWidth="9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Bright top highlight edge along crossbar */}
            <line x1="95" y1="64.5" x2="425" y2="64.5" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.9" />

            {/* Animated Dotted Trajectory Arc from Penalty Ball to Predicted Target */}
            {targetCoord && (
              <motion.path
                key={recommendedPosition}
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 0.95 }}
                transition={{ duration: 0.5, ease: 'easeOut' }}
                d={`M 260 278 Q ${(260 + targetCoord.x) / 2} ${Math.min(220, targetCoord.y + 52)} ${targetCoord.x} ${targetCoord.y}`}
                fill="none"
                stroke="#34D399"
                strokeWidth="2.8"
                strokeDasharray="6 5"
                strokeLinecap="round"
              />
            )}
          </svg>

          {/* Top Matchup Header: [1W] VS [Mode Badge] (matching reference placement) */}
          <div className="absolute top-[5%] inset-x-0 z-20 flex items-center justify-center gap-2.5">
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#1a8cff] border-[1.5px] border-white/85 flex items-center justify-center text-white font-display text-xs font-black italic shadow-md">
              1W
            </span>
            <span className="font-display text-sm sm:text-base font-black italic text-[#9be12b] tracking-wider drop-shadow">
              VS
            </span>
            <span className="h-8 sm:h-9 px-2.5 rounded-lg bg-[#dc2626] border-[1.5px] border-white/85 flex items-center justify-center text-white font-mono text-[10px] font-extrabold uppercase tracking-wider shadow-md">
              {gameMode === 'series' ? 'SER' : '1×'}
            </span>
          </div>

          {/* Layer 2: 15 Detailed Circular Football Target Rings (3 Rows × 5 Columns) */}
          <div className="absolute inset-0 z-10">
            {[1, 2, 3].map((row) =>
              [1, 2, 3, 4, 5].map((col) => {
                const code = `R${row}C${col}`;
                const isTarget = !isAnalyzing && recommendedPosition === code;
                const isKeeper = activeKeeper === code;
                const leftPct = (COL_X[col] / 520) * 100;
                const topPct = (ROW_Y[row] / 340) * 100;

                return (
                  <div
                    key={code}
                    style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-[10.8%] aspect-square flex items-center justify-center"
                  >
                    <motion.div
                      animate={
                        isAnalyzing
                          ? { opacity: [0.35, 1, 0.35], scale: [0.94, 1.05, 0.94] }
                          : isTarget
                          ? { scale: [1, 1.09, 1] }
                          : { opacity: 1, scale: 1 }
                      }
                      transition={
                        isAnalyzing
                          ? {
                              duration: 0.8,
                              repeat: Infinity,
                              delay: ((row - 1) * 5 + col) * 0.045,
                            }
                          : isTarget
                          ? { duration: 1.3, repeat: Infinity, ease: 'easeInOut' }
                          : { duration: 0.2 }
                      }
                      className={`relative w-full h-full rounded-full flex items-center justify-center ${
                        isTarget
                          ? 'bg-emerald-500/35 border-[2.5px] border-emerald-300 shadow-[0_0_24px_rgba(16,185,129,0.95)]'
                          : ''
                      }`}
                    >
                      {isTarget ? (
                        <>
                          <span className="absolute -inset-1.5 rounded-full border-2 border-emerald-400/75 animate-ping opacity-45" />
                          <Target className="w-4 h-4 sm:w-5 sm:h-5 text-white drop-shadow" />
                        </>
                      ) : (
                        /* Authentic segmented circular target ring with football emblem inside */
                        <svg viewBox="0 0 56 56" className="w-full h-full">
                          <circle
                            cx="28"
                            cy="28"
                            r="24"
                            fill="rgba(0,0,0,0.28)"
                            stroke="rgba(255,255,255,0.26)"
                            strokeWidth="3.2"
                            strokeDasharray="28 10"
                          />
                          <circle
                            cx="28"
                            cy="28"
                            r="16"
                            fill="rgba(0,0,0,0.38)"
                            stroke="rgba(255,255,255,0.16)"
                            strokeWidth="1.4"
                          />
                          <polygon
                            points="28,18 35,23 32.5,32 23.5,32 21,23"
                            fill="rgba(255,255,255,0.12)"
                          />
                        </svg>
                      )}

                      {/* Crisp 3D White Goalkeeper Gloves positioned in front of the keeper cell */}
                      {isKeeper && !isTarget && (
                        <svg
                          viewBox="0 0 88 52"
                          className="absolute w-[148%] h-[148%] z-20 drop-shadow-[0_5px_10px_rgba(0,0,0,0.8)] pointer-events-none"
                          aria-label="Goalkeeper gloves"
                        >
                          <defs>
                            <linearGradient id="proGloveWhite" x1="0%" y1="0%" x2="0%" y2="100%">
                              <stop offset="0%" stopColor="#FFFFFF" />
                              <stop offset="68%" stopColor="#E4E4E7" />
                              <stop offset="100%" stopColor="#A1A1AA" />
                            </linearGradient>
                          </defs>
                          {/* Left Hand Glove (thumb pointing right) */}
                          <path
                            d="M14 42 L10 21 C10 17 14 16 15 20 L16 11 C16 8 20 8 20 12 L22 7 C22 4 26 4 26 10 L28 9 C29 6 33 7 32 12 L31 27 L38 23 C41 21 43 24 40 28 L30 40 C27 44 17 45 14 42 Z"
                            fill="url(#proGloveWhite)"
                            stroke="#71717A"
                            strokeWidth="1.2"
                          />
                          {/* Right Hand Glove (thumb pointing left) */}
                          <path
                            d="M74 42 L78 21 C78 17 74 16 73 20 L72 11 C72 8 68 8 68 12 L66 7 C66 4 62 4 62 10 L60 9 C59 6 55 7 56 12 L57 27 L50 23 C47 21 45 24 48 28 L58 40 C61 44 71 45 74 42 Z"
                            fill="url(#proGloveWhite)"
                            stroke="#71717A"
                            strokeWidth="1.2"
                          />
                        </svg>
                      )}
                    </motion.div>

                    {/* Floating SHOOT target pill */}
                    {isTarget && (
                      <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 z-30 px-1.5 py-0.5 rounded bg-emerald-400 text-black text-[9px] font-mono font-black whitespace-nowrap shadow-lg">
                        SHOOT {code}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Layer 3: Large Crisp 3D Penalty-Spot Soccer Ball */}
          <motion.div
            animate={
              isAnalyzing
                ? { y: [0, -4, 0], rotate: [0, 10, -10, 0] }
                : { y: 0, rotate: 0 }
            }
            transition={
              isAnalyzing
                ? { duration: 0.65, repeat: Infinity, ease: 'easeInOut' }
                : { duration: 0.25 }
            }
            style={{ left: '50%', top: '84%' }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-20 w-[14.5%] aspect-square"
          >
            <svg viewBox="0 0 84 84" className="w-full h-full drop-shadow-[0_6px_10px_rgba(0,0,0,0.85)]">
              <defs>
                <radialGradient id="refBallGrad" cx="35%" cy="25%" r="72%">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="58%" stopColor="#E4E4E7" />
                  <stop offset="88%" stopColor="#71717A" />
                  <stop offset="100%" stopColor="#18181B" />
                </radialGradient>
              </defs>
              <circle cx="42" cy="42" r="38" fill="url(#refBallGrad)" stroke="#18181B" strokeWidth="1.6" />
              <polygon points="42,27 55,36 50,52 34,52 29,36" fill="#18181B" />
              <polygon points="42,4 53,12 42,19 31,12" fill="#18181B" />
              <polygon points="77,28 67,38 73,50 79,40" fill="#18181B" />
              <polygon points="7,28 17,38 11,50 5,40" fill="#18181B" />
              <polygon points="60,75 53,62 66,61 69,68" fill="#18181B" />
              <polygon points="24,75 31,62 18,61 15,68" fill="#18181B" />
              <path
                d="M42,27 L42,19 M55,36 L67,38 M29,36 L17,38 M50,52 L53,62 M34,52 L31,62"
                stroke="#27272A"
                strokeWidth="1.8"
              />
              <ellipse cx="32" cy="22" rx="10" ry="5" transform="rotate(-26 32 22)" fill="#FFFFFF" opacity="0.35" />
              <text
                x="42"
                y="44"
                textAnchor="middle"
                fontFamily="Outfit, Inter, sans-serif"
                fontWeight="900"
                fontStyle="italic"
                fontSize="10"
                fill="#FFFFFF"
              >
                1W
              </text>
            </svg>
          </motion.div>

          {/* Scanning Overlay */}
          {isAnalyzing && (
            <div className="absolute inset-0 bg-black/35 flex items-center justify-center z-30 pointer-events-none">
              <div className="px-4 py-1.5 rounded-full bg-[#0d1016]/95 border border-emerald-400/45 text-emerald-300 text-[11px] font-mono font-bold tracking-wider shadow-xl">
                LOCKING SHOT TARGET…
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
