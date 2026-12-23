import { motion } from 'framer-motion';
import {
  Zap,
  User,
  Wallet,
  ArrowUpRight,
} from 'lucide-react';

const MinesPosterArtwork = () => (
  <div className="relative w-full h-36 sm:h-44 flex items-center justify-center overflow-visible select-none">
    <motion.div
      animate={{ y: [0, -4, 0] }}
      transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut' }}
      className="relative group-hover:scale-105 transition-transform duration-300"
    >
      <svg
        viewBox="0 0 200 185"
        className="w-36 h-36 sm:w-44 sm:h-44 drop-shadow-[0_14px_18px_rgba(10,36,46,0.35)]"
        aria-label="Mines Classic 3D Tiles"
      >
        <defs>
          {/* Bottom blue tile */}
          <linearGradient id="minesBlueSide" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3B6AA0" />
            <stop offset="50%" stopColor="#264C78" />
            <stop offset="100%" stopColor="#1B395C" />
          </linearGradient>
          <linearGradient id="minesBlueTop" x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#9BC4E8" />
            <stop offset="50%" stopColor="#5B8FC4" />
            <stop offset="100%" stopColor="#3B6AA0" />
          </linearGradient>

          {/* Top copper-orange tile */}
          <linearGradient id="minesOrangeSide" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#B85324" />
            <stop offset="55%" stopColor="#8C3512" />
            <stop offset="100%" stopColor="#6E260A" />
          </linearGradient>
          <linearGradient id="minesOrangeTop" x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#F5A472" />
            <stop offset="48%" stopColor="#E0753C" />
            <stop offset="100%" stopColor="#BC5122" />
          </linearGradient>
          <linearGradient id="minesStarRecess" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7C2D12" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>

        {/* ── BOTTOM ISOMETRIC BLUE TILE (with recessed X) ── */}
        <g transform="translate(94 126)">
          {/* 3D Extruded thickness */}
          <g transform="translate(0 12) scale(1 0.58) rotate(45)">
            <rect x="-54" y="-54" width="108" height="108" rx="18" fill="url(#minesBlueSide)" />
          </g>
          {/* Top face */}
          <g transform="scale(1 0.58) rotate(45)">
            <rect
              x="-54"
              y="-54"
              width="108"
              height="108"
              rx="18"
              fill="url(#minesBlueTop)"
              stroke="#D6ECFF"
              strokeWidth="2.5"
              strokeOpacity="0.65"
            />
            {/* Recessed X cutout */}
            <g transform="rotate(-45)">
              <rect x="-26" y="-8" width="52" height="16" rx="5" fill="#132B47" />
              <rect x="-8" y="-26" width="16" height="52" rx="5" fill="#132B47" />
              <rect x="-24" y="-6" width="48" height="12" rx="4" fill="#1E3F66" opacity="0.6" />
            </g>
          </g>
        </g>

        {/* ── TOP ISOMETRIC ORANGE TILE (with recessed Star) ── */}
        <g transform="translate(106 66)">
          {/* Drop shadow onto blue tile */}
          <g transform="translate(-8 20) scale(1 0.58) rotate(45)" opacity="0.28">
            <rect x="-52" y="-52" width="104" height="104" rx="18" fill="#0A1B2A" />
          </g>
          {/* 3D Extruded thickness */}
          <g transform="translate(0 12) scale(1 0.58) rotate(45)">
            <rect x="-54" y="-54" width="108" height="108" rx="18" fill="url(#minesOrangeSide)" />
          </g>
          {/* Top face */}
          <g transform="scale(1 0.58) rotate(45)">
            <rect
              x="-54"
              y="-54"
              width="108"
              height="108"
              rx="18"
              fill="url(#minesOrangeTop)"
              stroke="#FFE4D1"
              strokeWidth="2.5"
              strokeOpacity="0.7"
            />
            {/* Recessed 5-point Star cutout */}
            <g transform="rotate(-45) translate(-50 -50)">
              <path
                d="M50 16 L60 39 L85 42 L66 59 L72 83 L50 70 L28 83 L34 59 L15 42 L40 39 Z"
                fill="url(#minesStarRecess)"
                stroke="#6C230A"
                strokeWidth="3"
                strokeLinejoin="round"
              />
            </g>
          </g>
        </g>
      </svg>
    </motion.div>
  </div>
);

const CoinFlipPosterArtwork = () => (
  <div className="relative w-full h-36 sm:h-44 flex items-center justify-center overflow-visible select-none">
    <motion.div
      animate={{ y: [0, -4, 0] }}
      transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
      className="relative group-hover:scale-105 transition-transform duration-300"
    >
      <svg
        viewBox="0 0 180 180"
        className="w-36 h-36 sm:w-44 sm:h-44 drop-shadow-[0_14px_18px_rgba(92,35,6,0.35)]"
        aria-label="3D Gold Dollar Coin"
      >
        <defs>
          <linearGradient id="cfRimSide" x1="15%" y1="10%" x2="85%" y2="95%">
            <stop offset="0%" stopColor="#FFF7CC" />
            <stop offset="30%" stopColor="#EAB308" />
            <stop offset="68%" stopColor="#92400E" />
            <stop offset="100%" stopColor="#451A03" />
          </linearGradient>
          <linearGradient id="cfOuterFace" x1="10%" y1="5%" x2="90%" y2="95%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="45%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id="cfInnerFace" x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="55%" stopColor="#EAB308" />
            <stop offset="100%" stopColor="#A16207" />
          </linearGradient>
          <linearGradient id="cfDollarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#713F12" />
            <stop offset="100%" stopColor="#92400E" />
          </linearGradient>
        </defs>

        {/* Tilted 3D Coin Group */}
        <g transform="translate(90 92) rotate(-26)">
          {/* 3D Extruded Edge Thickness (shifted down-left in coin space) */}
          <ellipse cx="-10" cy="8" rx="64" ry="70" fill="url(#cfRimSide)" />
          <ellipse cx="-6" cy="5" rx="64" ry="70" fill="#B45309" opacity="0.5" />

          {/* Main Front Rim */}
          <ellipse
            cx="4"
            cy="-2"
            rx="64"
            ry="70"
            fill="url(#cfOuterFace)"
            stroke="#FEF9C3"
            strokeWidth="2.5"
          />

          {/* Recessed Inner Groove */}
          <ellipse
            cx="4"
            cy="-2"
            rx="50"
            ry="55"
            fill="#78350F"
          />

          {/* Raised Inner Medallion */}
          <ellipse
            cx="6"
            cy="-3"
            rx="47"
            ry="52"
            fill="url(#cfInnerFace)"
            stroke="#FEF08A"
            strokeWidth="1.5"
            strokeOpacity="0.65"
          />

          {/* Embossed Dollar Sign ($) */}
          <g transform="translate(6 -3) scale(0.92 1)">
            {/* Subtle highlight bevel */}
            <text
              x="1.5"
              y="24"
              textAnchor="middle"
              fontFamily="Outfit, Inter, sans-serif"
              fontWeight="900"
              fontSize="68"
              fill="#FEF08A"
              opacity="0.55"
            >
              $
            </text>
            {/* Main recessed dollar emblem */}
            <text
              x="0"
              y="22"
              textAnchor="middle"
              fontFamily="Outfit, Inter, sans-serif"
              fontWeight="900"
              fontSize="68"
              fill="url(#cfDollarGrad)"
            >
              $
            </text>
          </g>
        </g>
      </svg>
    </motion.div>
  </div>
);

const PenaltyPosterArtwork = () => (
  <div className="relative w-full h-36 sm:h-44 flex items-center justify-center overflow-visible select-none">
    <motion.div
      animate={{ y: [0, -4, 0] }}
      transition={{ duration: 4.3, repeat: Infinity, ease: 'easeInOut' }}
      className="relative group-hover:scale-105 transition-transform duration-300"
    >
      <svg
        viewBox="0 0 180 180"
        className="w-36 h-36 sm:w-44 sm:h-44 drop-shadow-[0_14px_18px_rgba(5,32,22,0.45)]"
        aria-label="Penalty Goal & Football"
      >
        <defs>
          <radialGradient id="penBallGrad" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="68%" stopColor="#E4E4E7" />
            <stop offset="100%" stopColor="#71717A" />
          </radialGradient>
        </defs>

        {/* Mini Goal Frame behind ball */}
        <g opacity="0.9">
          <path
            d="M28 118 L36 38 L144 38 L152 118"
            fill="none"
            stroke="#E4E4E7"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Blue mid-net band */}
          <rect x="35" y="68" width="110" height="22" rx="3" fill="#2563EB" opacity="0.45" />
          {/* Highlighted target ring at top-right */}
          <circle cx="122" cy="56" r="11" fill="#10B981" fillOpacity="0.28" stroke="#34D399" strokeWidth="2.5" />
          <circle cx="122" cy="56" r="3.5" fill="#6EE7B7" />
        </g>

        {/* Classic 3D Football */}
        <g transform="translate(90 116)">
          <circle cx="0" cy="0" r="38" fill="url(#penBallGrad)" stroke="#27272A" strokeWidth="2" />
          {/* Center pentagon */}
          <polygon points="0,-14 13,-4 8,11 -8,11 -13,-4" fill="#18181B" />
          {/* Outer seam panels */}
          <polygon points="0,-38 11,-29 0,-23 -11,-29" fill="#18181B" />
          <polygon points="34,-14 26,-4 33,8 37,-3" fill="#18181B" />
          <polygon points="-34,-14 -26,-4 -33,8 -37,-3" fill="#18181B" />
          <polygon points="18,33 12,21 25,20 27,27" fill="#18181B" />
          <polygon points="-18,33 -12,21 -25,20 -27,27" fill="#18181B" />
          {/* Connecting seam lines */}
          <path
            d="M0,-14 L0,-23 M13,-4 L26,-4 M-13,-4 L-26,-4 M8,11 L12,21 M-8,11 L-12,21"
            stroke="#27272A"
            strokeWidth="2"
          />
        </g>
      </svg>
    </motion.div>
  </div>
);

export default function PredictorHub({
  user,
  credits,
  onSelectPredictor,
  onOpenAuth,
  onOpenTopUp,
  onOpenDisclaimer,
}) {
  return (
    <div className="w-full max-w-2xl mx-auto px-3.5 sm:px-4 pt-3 pb-24 sm:pt-5 space-y-4">
      {/* Compact Hero */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center"
      >
        <h1 className="font-display text-2xl sm:text-4xl font-black tracking-tight text-white">
          Choose Your{' '}
          <span className="text-yellow-400">
            Predictor
          </span>
        </h1>
      </motion.div>

      {/* Section label like game lobby */}
      <div className="flex items-center justify-between px-0.5">
        <h2 className="font-display text-sm sm:text-base font-bold text-white tracking-tight">
          Available Predictors
        </h2>
        <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider">
          1win · SportyBet · Betwinner
        </span>
      </div>

      {/* ── VISUAL GAME POSTER TILES ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        {/* TILE 1: MINES CLASSIC */}
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          onClick={() => onSelectPredictor('mines')}
          className="group text-left flex flex-col gap-2 active:scale-[0.98] transition-transform focus:outline-none"
        >
          <div className="relative w-full h-[272px] sm:h-[328px] rounded-2xl sm:rounded-3xl overflow-hidden border-2 border-cyan-200/35 group-hover:border-cyan-200/80 bg-[#5291a1] shadow-[0_14px_34px_rgba(0,0,0,0.45)] transition-all px-3 pb-3 pt-0 sm:px-4 sm:pb-4 sm:pt-0 flex flex-col justify-between">
            {/* Top ribbon tab & bold MINES CLASSIC title */}
            <div className="relative z-10 flex flex-col items-center text-center">
              <span className="inline-block px-3.5 sm:px-4 py-1 sm:py-1.5 rounded-b-xl bg-[#10303b] text-[9px] sm:text-[10px] font-bold tracking-widest text-white/95 uppercase shadow-sm">
                FlipCord AI
              </span>
              <div className="h-[46px] sm:h-[58px] flex flex-col items-center justify-center leading-[0.95] mt-1.5">
                <p className="font-display text-2xl sm:text-[30px] font-black tracking-tight text-white drop-shadow-[0_2px_4px_rgba(12,42,52,0.3)] uppercase">
                  MINES
                </p>
                <p className="font-display text-lg sm:text-[24px] font-black tracking-tight text-white drop-shadow-[0_2px_4px_rgba(12,42,52,0.3)] uppercase">
                  CLASSIC
                </p>
              </div>
            </div>

            {/* 3D Stacked Isometric Mines Tiles */}
            <MinesPosterArtwork />

            {/* Bottom info badge inside poster */}
            <div className="relative z-10 flex items-center justify-between gap-1 pt-1">
              <span className="text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#10303b]/85 border border-white/15 text-cyan-100">
                1 tk / star
              </span>
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#10303b] text-cyan-200 border border-white/15 flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                <ArrowUpRight size={14} strokeWidth={2.75} />
              </span>
            </div>
          </div>

          {/* Live status strip below tile (matching lobby style) */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
              <span>5×5 Matrix</span>
            </div>
            <span className="text-[10px] font-bold text-yellow-400 group-hover:underline">
              {user ? 'Open →' : 'Sign In →'}
            </span>
          </div>
        </motion.button>

        {/* TILE 2: COINFLIP */}
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          onClick={() => onSelectPredictor('coinflip')}
          className="group text-left flex flex-col gap-2 active:scale-[0.98] transition-transform focus:outline-none"
        >
          <div className="relative w-full h-[272px] sm:h-[328px] rounded-2xl sm:rounded-3xl overflow-hidden border-2 border-orange-300/40 group-hover:border-yellow-300 bg-[#ef8f35] shadow-[0_14px_34px_rgba(0,0,0,0.45)] transition-all px-3 pb-3 pt-0 sm:px-4 sm:pb-4 sm:pt-0 flex flex-col justify-between">
            {/* Subtle bottom perspective grid like 1win CoinFlip */}
            <div
              className="absolute inset-x-0 bottom-0 h-28 opacity-25 pointer-events-none"
              style={{
                backgroundImage:
                  'linear-gradient(rgba(255,255,255,0.55) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.55) 1px, transparent 1px)',
                backgroundSize: '26px 26px',
                maskImage: 'linear-gradient(to top, black 35%, transparent 100%)',
                WebkitMaskImage: 'linear-gradient(to top, black 35%, transparent 100%)',
              }}
              aria-hidden
            />

            {/* Top ribbon tab & bold COINFLIP title */}
            <div className="relative z-10 flex flex-col items-center text-center">
              <span className="inline-block px-3.5 sm:px-4 py-1 sm:py-1.5 rounded-b-xl bg-[#8c320d] text-[9px] sm:text-[10px] font-bold tracking-widest text-white/95 uppercase shadow-sm">
                FlipCord AI
              </span>
              <div className="h-[46px] sm:h-[58px] flex items-center justify-center mt-1.5">
                <p className="font-display text-2xl sm:text-[32px] font-black tracking-tight text-white drop-shadow-[0_2px_4px_rgba(120,40,8,0.3)] uppercase leading-none">
                  COINFLIP
                </p>
              </div>
            </div>

            {/* 3D Gold Dollar Coin Centerpiece */}
            <CoinFlipPosterArtwork />

            {/* Bottom info badge inside poster */}
            <div className="relative z-10 flex items-center justify-between gap-1 pt-1">
              <span className="text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#7c2d0b]/85 border border-white/15 text-amber-100">
                1 tk / signal
              </span>
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#7c2d0b] text-yellow-300 border border-white/15 flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                <ArrowUpRight size={14} strokeWidth={2.75} />
              </span>
            </div>
          </div>

          {/* Live status strip below tile */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
              <span>3D Coin Signal</span>
            </div>
            <span className="text-[10px] font-bold text-yellow-400 group-hover:underline">
              {user ? 'Open →' : 'Sign In →'}
            </span>
          </div>
        </motion.button>

        {/* TILE 3: PENALTY SCREENSHOT PREDICTOR */}
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.14 }}
          onClick={() => onSelectPredictor('penalty')}
          className="group col-span-2 sm:col-span-1 text-left flex flex-col gap-2 active:scale-[0.98] transition-transform focus:outline-none"
        >
          <div className="relative w-full h-[272px] sm:h-[328px] rounded-2xl sm:rounded-3xl overflow-hidden border-2 border-emerald-300/35 group-hover:border-emerald-300/80 bg-[#15573e] shadow-[0_14px_34px_rgba(0,0,0,0.45)] transition-all px-3 pb-3 pt-0 sm:px-4 sm:pb-4 sm:pt-0 flex flex-col justify-between">
            {/* Top ribbon tab & bold PENALTY title */}
            <div className="relative z-10 flex flex-col items-center text-center">
              <span className="inline-block px-3.5 sm:px-4 py-1 sm:py-1.5 rounded-b-xl bg-[#0a2e20] text-[9px] sm:text-[10px] font-bold tracking-widest text-white/95 uppercase shadow-sm">
                FlipCord AI
              </span>
              <div className="h-[46px] sm:h-[58px] flex items-center justify-center mt-1.5">
                <p className="font-display text-2xl sm:text-[32px] font-black tracking-tight text-white drop-shadow-[0_2px_4px_rgba(5,32,22,0.35)] uppercase leading-none">
                  PENALTY
                </p>
              </div>
            </div>

            {/* 3D Football & Goal Grid Centerpiece */}
            <PenaltyPosterArtwork />

            {/* Bottom info badge inside poster */}
            <div className="relative z-10 flex items-center justify-between gap-1 pt-1">
              <span className="text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#0a2e20]/85 border border-white/15 text-emerald-100">
                1 tk / scan
              </span>
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#0a2e20] text-emerald-300 border border-white/15 flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                <ArrowUpRight size={14} strokeWidth={2.75} />
              </span>
            </div>
          </div>

          {/* Live status strip below tile */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
              <span>3×5 Screenshot AI</span>
            </div>
            <span className="text-[10px] font-bold text-yellow-400 group-hover:underline">
              {user ? 'Open →' : 'Sign In →'}
            </span>
          </div>
        </motion.button>
      </div>

      {/* Shared Wallet / Account Bar */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.14 }}
        className="glass-card rounded-2xl p-3.5 sm:p-4 border border-yellow-500/15 flex items-center justify-between gap-3"
      >
        {user ? (
          <>
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-yellow-500/15 border border-yellow-500/25 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5 text-yellow-400" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500">
                  Shared Token Wallet
                </p>
                <p className="font-display text-base sm:text-lg font-black text-white leading-tight truncate">
                  {credits}{' '}
                  <span className="text-xs font-bold text-yellow-400">
                    token{credits === 1 ? '' : 's'}
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenTopUp}
              className="px-3.5 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-black text-xs font-black active:scale-[0.98] transition-all flex items-center gap-1.5 shrink-0"
            >
              <Zap size={14} />
              <span>Top Up</span>
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-yellow-500/15 border border-yellow-500/25 flex items-center justify-center shrink-0">
                <User className="w-5 h-5 text-yellow-400" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">One account · Shared tokens</p>
                <p className="text-[11px] text-zinc-400 truncate">
                  Sign in with your phone for both games
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3.5 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-black text-xs font-black active:scale-[0.98] transition-all flex items-center gap-1.5 shrink-0"
            >
              <User size={14} />
              <span>Sign In</span>
            </button>
          </>
        )}
      </motion.div>

      {/* Platform Footer */}
      <div className="pt-1 flex flex-col items-center gap-2 text-[10px] text-zinc-500 text-center">
        <p className="font-medium">
          Instant Mobile Money via Moolre · For entertainment &amp; simulation only
        </p>
        <button
          type="button"
          onClick={onOpenDisclaimer}
          className="text-[10px] font-semibold text-zinc-400 hover:text-amber-400 underline underline-offset-2 transition-colors"
        >
          Read Full Legal &amp; Risk Disclaimer (18+)
        </button>
      </div>
    </div>
  );
}
