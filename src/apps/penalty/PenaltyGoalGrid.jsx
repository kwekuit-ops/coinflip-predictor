import { Target } from 'lucide-react';
import penaltyGoalImg from '../../assets/penalty-goal.jpg';

// Exact center coordinates (%) matching the 3 × 5 circular football target rings on penalty-goal.jpg
const ROW_Y_PCT = {
  1: 31.2, // Top row
  2: 47.4, // Middle row (along the blue 1win band)
  3: 63.8, // Bottom row
};

const COL_X_PCT = {
  1: 24.4, // Far Left
  2: 37.2, // Left
  3: 50.0, // Center
  4: 62.8, // Right
  5: 75.6, // Far Right
};

/**
 * Authentic 1win × PENALTY 3 × 5 Goal Arena Visual.
 * Displays the actual goal visual with 15 aligned target overlays so the
 * recommended shooting position lights up directly on the exact circle to aim at.
 */
export default function PenaltyGoalGrid({
  recommendedPosition = null,
  goalkeeperPosition = null,
  positionStats = [],
  isAnalyzing = false,
}) {
  const statsMap = new Map();
  if (Array.isArray(positionStats)) {
    for (const cell of positionStats) {
      if (cell?.position) statsMap.set(cell.position, cell);
    }
  }

  return (
    <div className="w-full select-none space-y-2">
      {/* Authentic Goal Arena Image + Aligned 15-Zone Overlay */}
      <div className="relative w-full rounded-2xl overflow-hidden border border-white/12 bg-[#0b0d12] shadow-xl">
        <img
          src={penaltyGoalImg}
          alt="1win Penalty 3x5 Goal Grid"
          draggable={false}
          className={`w-full h-auto block transition-opacity duration-300 ${
            isAnalyzing ? 'opacity-65' : 'opacity-100'
          }`}
        />

        {/* Scanning overlay while analyzing screenshot */}
        {isAnalyzing && (
          <div className="absolute inset-0 bg-black/35 flex items-center justify-center z-20 pointer-events-none">
            <div className="px-3.5 py-1.5 rounded-full bg-black/80 border border-emerald-400/40 text-emerald-300 text-xs font-mono font-bold tracking-wider animate-pulse">
              SCANNING 3×5 TARGETS…
            </div>
          </div>
        )}

        {/* 15 Aligned Target Rings (3 rows × 5 columns) */}
        <div className="absolute inset-0 z-10 pointer-events-none">
          {[1, 2, 3].map((row) =>
            [1, 2, 3, 4, 5].map((col) => {
              const code = `R${row}C${col}`;
              const isTarget = !isAnalyzing && recommendedPosition === code;
              const isKeeper = !isAnalyzing && goalkeeperPosition === code;
              const stat = statsMap.get(code);
              const pct =
                stat && typeof stat.empiricalRate === 'number' && stat.trials > 0
                  ? Math.round(stat.empiricalRate * 100)
                  : null;

              return (
                <div
                  key={code}
                  style={{
                    left: `${COL_X_PCT[col]}%`,
                    top: `${ROW_Y_PCT[row]}%`,
                  }}
                  title={
                    stat && stat.trials > 0
                      ? `${code}: ${pct}% scored (${stat.scored}/${stat.trials})`
                      : code
                  }
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-[11.2%] aspect-square flex items-center justify-center pointer-events-auto"
                >
                  {isTarget ? (
                    <>
                      {/* Crisp pulsing outer ring */}
                      <span className="absolute inset-[-12%] rounded-full border-2 border-emerald-400/75 animate-ping opacity-45" />
                      {/* Highlighted target circle */}
                      <div className="relative w-full h-full rounded-full bg-emerald-500/35 border-[2.5px] border-emerald-300 shadow-[0_0_22px_rgba(16,185,129,0.9)] flex flex-col items-center justify-center">
                        <Target className="w-4 h-4 sm:w-5 sm:h-5 text-white drop-shadow" />
                      </div>
                      {/* Floating label pill */}
                      <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-emerald-500 text-black text-[9px] sm:text-[10px] font-mono font-black whitespace-nowrap shadow-md">
                        SHOOT {code}
                      </span>
                    </>
                  ) : isKeeper ? (
                    <div className="w-full h-full rounded-full border border-blue-400/70 bg-blue-500/15" />
                  ) : pct !== null ? (
                    <span className="px-1 py-0.5 rounded bg-black/65 text-[8px] sm:text-[9px] font-mono font-semibold text-zinc-300/90">
                      {pct}%
                    </span>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Compact Legend Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-400 px-1">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" />
            <span>Recommended Target</span>
          </span>
          {goalkeeperPosition && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-400 inline-block" />
              <span>Keeper ({goalkeeperPosition})</span>
            </span>
          )}
        </div>
        <span className="font-mono text-zinc-500">15-Position 3×5 Goal Grid</span>
      </div>
    </div>
  );
}
