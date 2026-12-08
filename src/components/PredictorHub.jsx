import { motion } from 'framer-motion';
import {
  Zap,
  ShieldCheck,
  ShieldAlert,
  User,
  Wallet,
  Sparkles,
  ArrowUpRight,
} from 'lucide-react';
import coinImg from '../assets/coin.png';

const MinesPosterArtwork = () => (
  <div className="relative w-full h-36 sm:h-44 flex items-center justify-center overflow-hidden select-none">
    {/* Subtle tilted background 3x3 Mines tiles */}
    <div
      className="grid grid-cols-3 gap-2 opacity-40 -rotate-6 scale-110 pointer-events-none"
      aria-hidden
    >
      {Array.from({ length: 9 }, (_, i) => (
        <div
          key={i}
          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl border ${
            i === 4
              ? 'bg-amber-500/25 border-amber-400/50'
              : i === 2 || i === 6
              ? 'bg-[#1b2944] border-blue-400/20'
              : 'bg-[#152036] border-white/10'
          } shadow-[0_4px_0_rgba(0,0,0,0.45)] flex items-center justify-center`}
        >
          {(i === 2 || i === 6) && (
            <svg viewBox="0 0 100 100" className="w-5 h-5 opacity-45">
              <path
                d="M50 8 L63 36 L94 39 L71 60 L78 90 L50 74 L22 90 L29 60 L6 39 L37 36 Z"
                fill="#fbbf24"
              />
            </svg>
          )}
        </div>
      ))}
    </div>

    {/* Warm radial glow behind hero star */}
    <div
      className="absolute w-32 h-32 rounded-full bg-amber-500/30 blur-2xl pointer-events-none"
      aria-hidden
    />

    {/* Hero 3D Glowing Mines Star */}
    <motion.div
      animate={{ y: [0, -4, 0], rotate: [-2, 2, -2] }}
      transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
      className="absolute inset-0 flex items-center justify-center"
    >
      <svg
        viewBox="0 0 120 120"
        className="w-28 h-28 sm:w-32 sm:h-32 drop-shadow-[0_14px_24px_rgba(245,158,11,0.45)] group-hover:scale-105 transition-transform duration-300"
      >
        <defs>
          <linearGradient id="minesHeroStarFill" x1="15%" y1="5%" x2="85%" y2="95%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="35%" stopColor="#FBBF24" />
            <stop offset="72%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#C2410C" />
          </linearGradient>
          <linearGradient id="minesHeroStarRim" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="100%" stopColor="#EA580C" />
          </linearGradient>
          <linearGradient id="minesHeroStarShine" x1="20%" y1="0%" x2="60%" y2="60%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* 3D bottom extrude shadow */}
        <path
          d="M60 12 L76 43 L110 47 L85 71 L92 105 L60 88 L28 105 L35 71 L10 47 L44 43 Z"
          transform="translate(0 5)"
          fill="#7C2D12"
          opacity="0.75"
        />
        {/* Main glossy star */}
        <path
          d="M60 10 L76 41 L110 45 L85 69 L92 103 L60 86 L28 103 L35 69 L10 45 L44 41 Z"
          fill="url(#minesHeroStarFill)"
          stroke="url(#minesHeroStarRim)"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        {/* Top facet specular highlight */}
        <path
          d="M60 15 L73 42 L60 58 L47 42 Z"
          fill="url(#minesHeroStarShine)"
        />
      </svg>
    </motion.div>
  </div>
);

const CoinFlipPosterArtwork = () => (
  <div className="relative w-full h-36 sm:h-44 flex items-center justify-center overflow-hidden select-none">
    {/* Sunburst / warm studio glow */}
    <div
      className="absolute w-36 h-36 rounded-full bg-yellow-200/35 blur-2xl pointer-events-none"
      aria-hidden
    />

    {/* Floating tilted 3D Coin */}
    <motion.div
      animate={{ y: [0, -5, 0], rotate: [-6, -2, -6] }}
      transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
      className="relative group-hover:scale-105 transition-transform duration-300"
    >
      {/* 3D metallic edge thickness */}
      <div
        className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-gradient-to-br from-amber-700 via-yellow-800 to-amber-950 translate-y-2 translate-x-1 absolute inset-0 shadow-[0_18px_30px_rgba(0,0,0,0.45)]"
        aria-hidden
      />

      {/* Front glossy gold coin face using real coin asset */}
      <div className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-full overflow-hidden border-[4px] border-yellow-200/85 shadow-[inset_0_2px_10px_rgba(255,255,255,0.55)] bg-gradient-to-br from-yellow-300 via-amber-400 to-amber-600">
        <img
          src={coinImg}
          alt="CoinFlip Gold Coin"
          draggable={false}
          className="w-full h-full object-cover scale-[1.08]"
        />
        {/* Glossy specular sweep */}
        <div
          className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/15 to-white/35 pointer-events-none"
          aria-hidden
        />
      </div>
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
    <div className="w-full max-w-2xl mx-auto px-3.5 sm:px-4 pt-4 pb-24 sm:pt-7 space-y-5">
      {/* Compact Hero */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center"
      >
        <h1 className="font-display text-2xl sm:text-4xl font-black tracking-tight text-white">
          Choose Your{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500">
            Predictor
          </span>
        </h1>
      </motion.div>

      {/* Section label like game lobby */}
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-2">
          <Sparkles size={15} className="text-yellow-400" />
          <h2 className="font-display text-sm sm:text-base font-bold text-white tracking-tight">
            Available Predictors
          </h2>
        </div>
        <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider">
          1win · SportyBet · Betwinner
        </span>
      </div>

      {/* ── TWO 1WIN-STYLE VISUAL GAME POSTER TILES (SIDE BY SIDE) ── */}
      <div className="grid grid-cols-2 gap-3 sm:gap-5">
        {/* TILE 1: MINES CLASSIC */}
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          onClick={() => onSelectPredictor('mines')}
          className="group text-left flex flex-col gap-2 active:scale-[0.98] transition-transform focus:outline-none"
        >
          <div className="relative w-full rounded-2xl sm:rounded-3xl overflow-hidden border-2 border-yellow-500/35 group-hover:border-yellow-400/80 bg-gradient-to-b from-[#0f182e] via-[#0b1326] to-[#080d1a] shadow-[0_14px_34px_rgba(0,0,0,0.55)] transition-all p-3 sm:p-4 flex flex-col justify-between min-h-[245px] sm:min-h-[300px]">
            {/* Top pill & title */}
            <div className="relative z-10 text-center space-y-2">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/10 backdrop-blur-sm border border-white/15 text-[9px] font-extrabold tracking-widest text-zinc-200 uppercase">
                FlipCord AI
              </span>
              <div className="leading-[0.95]">
                <p className="font-display text-xl sm:text-3xl font-black tracking-tight text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.65)] uppercase">
                  MINES
                </p>
                <p className="font-display text-sm sm:text-lg font-extrabold tracking-wide text-yellow-300/95 uppercase mt-0.5">
                  CLASSIC
                </p>
              </div>
            </div>

            {/* Mines Tiles + Hero Glowing Star */}
            <MinesPosterArtwork />

            {/* Bottom info badge inside poster */}
            <div className="relative z-10 flex items-center justify-between gap-1 pt-1">
              <span className="text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-lg bg-black/50 border border-yellow-400/30 text-yellow-300">
                1 tk / star
              </span>
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-yellow-400 text-black flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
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
          <div className="relative w-full rounded-2xl sm:rounded-3xl overflow-hidden border-2 border-amber-300/45 group-hover:border-yellow-300 bg-gradient-to-b from-amber-500 via-orange-500 to-amber-700 shadow-[0_14px_34px_rgba(245,158,11,0.22)] transition-all p-3 sm:p-4 flex flex-col justify-between min-h-[245px] sm:min-h-[300px]">
            {/* Subtle vignette for contrast */}
            <div
              className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/20 pointer-events-none"
              aria-hidden
            />

            {/* Top pill & title */}
            <div className="relative z-10 text-center space-y-2">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-black/30 backdrop-blur-sm border border-white/20 text-[9px] font-extrabold tracking-widest text-white uppercase">
                FlipCord AI
              </span>
              <div className="leading-[0.95]">
                <p className="font-display text-xl sm:text-3xl font-black tracking-tight text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.45)] uppercase">
                  COINFLIP
                </p>
                <p className="font-display text-xs sm:text-sm font-extrabold tracking-widest text-yellow-100/90 uppercase mt-1">
                  HEAD · TAIL
                </p>
              </div>
            </div>

            {/* 3D Gold Coin Centerpiece */}
            <CoinFlipPosterArtwork />

            {/* Bottom info badge inside poster */}
            <div className="relative z-10 flex items-center justify-between gap-1 pt-1">
              <span className="text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-lg bg-black/45 border border-white/20 text-yellow-100">
                1 tk / signal
              </span>
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-black/80 text-yellow-300 border border-yellow-300/40 flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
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
              className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black text-xs font-black shadow-[0_6px_20px_rgba(234,179,8,0.28)] active:scale-[0.98] transition-transform flex items-center gap-1.5 shrink-0"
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
              className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black text-xs font-black shadow-[0_6px_20px_rgba(234,179,8,0.28)] active:scale-[0.98] transition-transform flex items-center gap-1.5 shrink-0"
            >
              <User size={14} />
              <span>Sign In</span>
            </button>
          </>
        )}
      </motion.div>

      {/* Platform Footer */}
      <div className="pt-1 flex flex-col items-center gap-2 text-[10px] text-zinc-500 text-center">
        <div className="flex items-center justify-center gap-1.5 font-medium">
          <ShieldCheck size={12} className="text-emerald-400/80 shrink-0" />
          <span>Instant Mobile Money via Moolre · For entertainment &amp; simulation only</span>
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
  );
}
