import { motion } from 'framer-motion';
import { Target } from 'lucide-react';

// Center coordinates (in SVG 500×290 space) for the animated ball-to-target trajectory arc
const ROW_Y = { 1: 78, 2: 126, 3: 174 };
const COL_X = { 1: 112, 2: 181, 3: 250, 4: 319, 5: 388 };

/**
 * Broadcast-grade custom 3 × 5 Penalty Goal Arena visual.
 * True perspective trapezoid goalposts, 3D depth stanchions, fine mesh net,
 * signature blue center ribbon, 15 segmented circular football targets,
 * shaded goalkeeper gloves, penalty-spot soccer ball, and animated shot trajectory.
 */
export default function PenaltyGoalGrid({
  recommendedPosition = null,
  goalkeeperPosition = 'R2C3',
  gameMode = 'single_shot',
  isAnalyzing = false,
}) {
  const activeKeeper = goalkeeperPosition || 'R2C3';

  // Parse recommended row/col for the shot trajectory curve from the penalty spot (250, 246)
  let targetCoord = null;
  if (!isAnalyzing && recommendedPosition) {
    const match = /^R([1-3])C([1-5])$/.exec(recommendedPosition);
    if (match) {
      targetCoord = { x: COL_X[Number(match[2])], y: ROW_Y[Number(match[1])] };
    }
  }

  return (
    <div className="w-full select-none">
      {/* Dark Stadium Arena Shell */}
      <div className="relative w-full rounded-2xl overflow-hidden bg-[#101218] border border-white/10 pt-3 pb-3.5 px-2 sm:px-4 shadow-2xl">
        {/* Subtle overhead stadium light sheen */}
        <div
          className="absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_70%_80%_at_50%_0%,rgba(255,255,255,0.08),transparent)] pointer-events-none"
          aria-hidden
        />

        {/* Top Matchup / Mode Header */}
        <div className="relative z-20 flex items-center justify-center gap-2.5 mb-1.5">
          <span className="px-2.5 py-0.5 rounded-md bg-blue-600 text-white font-display text-[11px] font-black tracking-wide shadow-sm">
            1W
          </span>
          <span className="font-display text-xs font-black italic text-lime-400 tracking-wider">
            VS
          </span>
          <span className="px-2.5 py-0.5 rounded-md bg-white/10 border border-white/15 text-zinc-200 font-mono text-[10px] font-bold uppercase tracking-wider">
            {gameMode === 'series' ? 'Series' : 'Single Shot'}
          </span>
        </div>

        {/* Full Perspective Stadium + Goal SVG Stage + Aligned 3×5 Grid */}
        <div className="relative w-full aspect-[500/290] mx-auto">
          {/* Layer 1: Perspective 3D Goalposts, Depth Net, Blue Ribbon, Turf & Trajectory SVG */}
          <svg
            viewBox="0 0 500 290"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden
          >
            <defs>
              {/* Fine net mesh pattern */}
              <pattern id="penNetMesh" width="12" height="12" patternUnits="userSpaceOnUse">
                <path
                  d="M 12 0 L 0 0 0 12"
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="0.9"
                />
              </pattern>

              {/* Goalpost metallic white shading */}
              <linearGradient id="postMetal" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="65%" stopColor="#D4D4D8" />
                <stop offset="100%" stopColor="#A1A1AA" />
              </linearGradient>

              {/* Turf surface gradient */}
              <linearGradient id="turfGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#0B0D12" />
                <stop offset="100%" stopColor="#141820" />
              </linearGradient>

              {/* Blue mid-net ribbon */}
              <linearGradient id="blueRibbon" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.65" />
                <stop offset="50%" stopColor="#2563EB" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#1E3A8A" stopOpacity="0.65" />
              </linearGradient>
            </defs>

            {/* Dark Stadium Turf Floor (below goal line y=204) */}
            <rect x="0" y="202" width="500" height="88" fill="url(#turfGrad)" />
            <line x1="0" y1="203" x2="500" y2="203" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />

            {/* Penalty Spot dot under soccer ball */}
            <ellipse cx="250" cy="264" rx="26" ry="5.5" fill="rgba(0,0,0,0.65)" />
            <ellipse cx="250" cy="263" rx="6" ry="1.8" fill="rgba(255,255,255,0.22)" />

            {/* Full-Width Signature Blue Mid-Net Banner */}
            <rect x="0" y="106" width="500" height="40" fill="url(#blueRibbon)" />
            <line x1="0" y1="106" x2="500" y2="106" stroke="rgba(96,165,250,0.45)" strokeWidth="1" />
            <line x1="0" y1="146" x2="500" y2="146" stroke="rgba(96,165,250,0.45)" strokeWidth="1" />

            {/* Subtle watermark text along blue ribbon */}
            {[42, 126, 210, 294, 378, 460].map((tx) => (
              <text
                key={tx}
                x={tx}
                y="131"
                textAnchor="middle"
                fontFamily="Outfit, Inter, sans-serif"
                fontWeight="900"
                fontStyle="italic"
                fontSize="13"
                fill="rgba(191,219,254,0.22)"
              >
                FlipCord
              </text>
            ))}

            {/* Inner Back Net Trapezoid */}
            <polygon
              points="76,42 424,42 406,196 94,196"
              fill="rgba(8,10,15,0.72)"
            />
            <polygon
              points="76,42 424,42 406,196 94,196"
              fill="url(#penNetMesh)"
            />

            {/* Left & Right Angled Side Net Depth Panels */}
            <polygon
              points="52,204 76,42 94,196 78,204"
              fill="url(#penNetMesh)"
              opacity="0.7"
            />
            <polygon
              points="448,204 424,42 406,196 422,204"
              fill="url(#penNetMesh)"
              opacity="0.7"
            />

            {/* Inner Back Support Stanchions */}
            <line x1="76" y1="42" x2="94" y2="196" stroke="rgba(255,255,255,0.28)" strokeWidth="2.5" />
            <line x1="424" y1="42" x2="406" y2="196" stroke="rgba(255,255,255,0.28)" strokeWidth="2.5" />
            <line x1="94" y1="196" x2="406" y2="196" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />

            {/* Goalpost Base Shadows */}
            <ellipse cx="52" cy="206" rx="14" ry="3.5" fill="rgba(0,0,0,0.75)" />
            <ellipse cx="448" cy="206" rx="14" ry="3.5" fill="rgba(0,0,0,0.75)" />

            {/* Main 3D Perspective White Goal Frame (Left Post -> Crossbar -> Right Post) */}
            <path
              d="M 52 205 L 74 40 Q 75 34 81 34 L 419 34 Q 425 34 426 40 L 448 205"
              fill="none"
              stroke="rgba(0,0,0,0.55)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeLinejoin="round"
              transform="translate(0 2)"
            />
            <path
              d="M 52 205 L 74 40 Q 75 34 81 34 L 419 34 Q 425 34 426 40 L 448 205"
              fill="none"
              stroke="url(#postMetal)"
              strokeWidth="8.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Top specular highlight along crossbar */}
            <line x1="80" y1="32" x2="420" y2="32" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.85" />

            {/* Animated Dotted Trajectory Arc from Soccer Ball to Predicted Target */}
            {targetCoord && (
              <motion.path
                key={recommendedPosition}
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 0.9 }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
                d={`M 250 236 Q ${(250 + targetCoord.x) / 2} ${Math.min(180, targetCoord.y + 45)} ${targetCoord.x} ${targetCoord.y}`}
                fill="none"
                stroke="#34D399"
                strokeWidth="2.5"
                strokeDasharray="5 5"
                strokeLinecap="round"
              />
            )}
          </svg>

          {/* Layer 2: 15 Precisely Aligned Circular Target Zones (3 Rows × 5 Columns) */}
          <div className="absolute inset-0 z-10">
            {[1, 2, 3].map((row) =>
              [1, 2, 3, 4, 5].map((col) => {
                const code = `R${row}C${col}`;
                const isTarget = !isAnalyzing && recommendedPosition === code;
                const isKeeper = activeKeeper === code;
                const leftPct = (COL_X[col] / 500) * 100;
                const topPct = (ROW_Y[row] / 290) * 100;

                return (
                  <div
                    key={code}
                    style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-[11.2%] aspect-square flex items-center justify-center"
                  >
                    <motion.div
                      animate={
                        isAnalyzing
                          ? { opacity: [0.35, 1, 0.35], scale: [0.94, 1.04, 0.94] }
                          : isTarget
                          ? { scale: [1, 1.08, 1] }
                          : { opacity: 1, scale: 1 }
                      }
                      transition={
                        isAnalyzing
                          ? {
                              duration: 0.85,
                              repeat: Infinity,
                              delay: ((row - 1) * 5 + col) * 0.045,
                            }
                          : isTarget
                          ? { duration: 1.35, repeat: Infinity, ease: 'easeInOut' }
                          : { duration: 0.2 }
                      }
                      className={`relative w-full h-full rounded-full flex items-center justify-center ${
                        isTarget
                          ? 'bg-emerald-500/35 border-[2.5px] border-emerald-300 shadow-[0_0_24px_rgba(16,185,129,0.95)]'
                          : 'bg-black/30'
                      }`}
                    >
                      {isTarget ? (
                        <>
                          <span className="absolute -inset-1.5 rounded-full border border-emerald-400/70 animate-ping opacity-40" />
                          <Target className="w-4 h-4 sm:w-5 sm:h-5 text-white drop-shadow" />
                        </>
                      ) : isKeeper ? (
                        /* Detailed 3D-shaded White Goalkeeper Gloves */
                        <svg
                          viewBox="0 0 72 44"
                          className="w-[115%] h-[115%] drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)]"
                          aria-label="Goalkeeper gloves"
                        >
                          <defs>
                            <linearGradient id="gloveGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                              <stop offset="0%" stopColor="#FFFFFF" />
                              <stop offset="70%" stopColor="#E4E4E7" />
                              <stop offset="100%" stopColor="#A1A1AA" />
                            </linearGradient>
                          </defs>
                          {/* Left Glove */}
                          <g>
                            <path
                              d="M12 36 L9 18 C9 15 12 14 13 17 L14 10 C14 7 17 7 17 11 L19 7 C19 5 22 5 22 10 L24 9 C25 7 28 8 27 12 L26 23 L31 20 C33 19 35 21 32 24 L25 34 C23 37 14 38 12 36 Z"
                              fill="url(#gloveGrad)"
                              stroke="#71717A"
                              strokeWidth="1.2"
                            />
                            <rect x="13" y="33" width="11" height="4" rx="1.5" fill="#27272A" />
                          </g>
                          {/* Right Glove */}
                          <g>
                            <path
                              d="M60 36 L63 18 C63 15 60 14 59 17 L58 10 C58 7 55 7 55 11 L53 7 C53 5 50 5 50 10 L48 9 C47 7 44 8 45 12 L46 23 L41 20 C39 19 37 21 40 24 L47 34 C49 37 58 38 60 36 Z"
                              fill="url(#gloveGrad)"
                              stroke="#71717A"
                              strokeWidth="1.2"
                            />
                            <rect x="48" y="33" width="11" height="4" rx="1.5" fill="#27272A" />
                          </g>
                        </svg>
                      ) : (
                        /* Segmented Circular Football Target Emblem */
                        <svg viewBox="0 0 48 48" className="w-full h-full opacity-55">
                          <circle
                            cx="24"
                            cy="24"
                            r="21"
                            fill="none"
                            stroke="rgba(255,255,255,0.45)"
                            strokeWidth="2.4"
                            strokeDasharray="24 9"
                          />
                          <circle
                            cx="24"
                            cy="24"
                            r="13.5"
                            fill="rgba(0,0,0,0.35)"
                            stroke="rgba(255,255,255,0.22)"
                            strokeWidth="1.2"
                          />
                          <polygon
                            points="24,16 30,21 28,29 20,29 18,21"
                            fill="rgba(255,255,255,0.12)"
                          />
                        </svg>
                      )}
                    </motion.div>

                    {/* Floating SHOOT pill */}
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

          {/* Layer 3: 3D Penalty-Spot Soccer Ball */}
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
            style={{ left: '50%', top: '83.5%' }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-20 w-[13.5%] aspect-square"
          >
            <svg viewBox="0 0 80 80" className="w-full h-full drop-shadow-[0_6px_10px_rgba(0,0,0,0.75)]">
              <defs>
                <radialGradient id="proBallGrad" cx="34%" cy="26%" r="72%">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="55%" stopColor="#E4E4E7" />
                  <stop offset="88%" stopColor="#71717A" />
                  <stop offset="100%" stopColor="#27272A" />
                </radialGradient>
              </defs>
              <circle cx="40" cy="40" r="36" fill="url(#proBallGrad)" stroke="#18181B" strokeWidth="1.8" />
              {/* Center pentagon */}
              <polygon points="40,25 53,34 48,49 32,49 27,34" fill="#18181B" />
              {/* Outer panels */}
              <polygon points="40,4 51,12 40,18 29,12" fill="#18181B" />
              <polygon points="73,27 64,36 70,48 75,38" fill="#18181B" />
              <polygon points="7,27 16,36 10,48 5,38" fill="#18181B" />
              <polygon points="57,71 51,59 63,58 66,65" fill="#18181B" />
              <polygon points="23,71 29,59 17,58 14,65" fill="#18181B" />
              {/* Panel seams */}
              <path
                d="M40,25 L40,18 M53,34 L64,36 M27,34 L16,36 M48,49 L51,59 M32,49 L29,59"
                stroke="#27272A"
                strokeWidth="1.8"
              />
              {/* Specular shine */}
              <ellipse cx="30" cy="22" rx="9" ry="4.5" transform="rotate(-28 30 22)" fill="#FFFFFF" opacity="0.32" />
              <text
                x="40"
                y="42"
                textAnchor="middle"
                fontFamily="Outfit, Inter, sans-serif"
                fontWeight="900"
                fontSize="9"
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
