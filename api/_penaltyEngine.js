/**
 * Separated Prediction Engine for PredictaCord Penalty Predictor.
 *
 * - Single Shot (`single_shot`) and Series (`series`) use independent datasets and pathways.
 * - When historical observations exist, incorporates Beta-Binomial smoothing & Wilson lower bounds.
 * - When historical records are still bootstrapping, uses a spatial probability simulation
 *   weighted away from any detected goalkeeper zone (never hardcoded to a single static cell).
 */

export const MIN_MODE_OBSERVATIONS = 10;
const WILSON_Z = 1.96;

function wilsonLowerBound(successes, trials, z = WILSON_Z) {
  if (!trials || trials <= 0) return 0;
  const p = successes / trials;
  const z2 = z * z;
  const denom = 1 + z2 / trials;
  const center = p + z2 / (2 * trials);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * trials)) / trials);
  return Math.max(0, (center - margin) / denom);
}

// Baseline empirical spatial scoring weights for a 3x5 goal (corners & side lows score higher than center)
const BASELINE_SPATIAL_WEIGHTS = {
  R1C1: 0.78, R1C2: 0.71, R1C3: 0.62, R1C4: 0.71, R1C5: 0.78,
  R2C1: 0.73, R2C2: 0.65, R2C3: 0.48, R2C4: 0.65, R2C5: 0.73,
  R3C1: 0.76, R3C2: 0.69, R3C3: 0.56, R3C4: 0.69, R3C5: 0.76,
};

function weightedRandomPick(candidates) {
  const totalWeight = candidates.reduce((sum, c) => sum + Math.max(0.01, c.pickWeight), 0);
  let r = Math.random() * totalWeight;
  for (const c of candidates) {
    r -= Math.max(0.01, c.pickWeight);
    if (r <= 0) return c;
  }
  return candidates[0];
}

export function evaluatePenaltyPrediction({ gameMode, historicalRecords = [], extractedData = {} }) {
  const modeRecords = historicalRecords.filter((r) => r.game_mode === gameMode);
  const totalObservations = modeRecords.length;
  const totalScored = modeRecords.reduce((acc, r) => acc + (r.scored ? 1 : 0), 0);
  const baselineRate = totalObservations > 0 ? totalScored / totalObservations : 0.68;

  const detectedKeeper = extractedData?.goalkeeper_position || 'R2C3';
  const detectedKick = typeof extractedData?.kick_number === 'number' ? extractedData.kick_number : null;
  const modeLabel = gameMode === 'series' ? 'Series' : 'Single Shot';

  const cells = [];
  for (let row = 1; row <= 3; row++) {
    for (let col = 1; col <= 5; col++) {
      const code = `R${row}C${col}`;
      const cellRows = modeRecords.filter((r) => r.grid_row === row && r.grid_col === col);
      const trials = cellRows.length;
      const scored = cellRows.reduce((acc, r) => acc + (r.scored ? 1 : 0), 0);

      const spatialPrior = BASELINE_SPATIAL_WEIGHTS[code] ?? 0.65;
      const keeperPenalty = detectedKeeper === code ? 0.22 : 0;
      const modeAdjustment =
        gameMode === 'series' && row === 1 && (col === 1 || col === 5) ? 0.03 : 0;

      const adjustedPrior = Math.max(0.25, Math.min(0.88, spatialPrior + modeAdjustment - keeperPenalty));

      const priorStrength = 4;
      const alphaPrior = adjustedPrior * priorStrength;
      const betaPrior = (1 - adjustedPrior) * priorStrength;

      const empiricalRate = trials > 0 ? scored / trials : null;
      const posteriorRate = (scored + alphaPrior) / (trials + alphaPrior + betaPrior);
      const wLower = trials > 0 ? wilsonLowerBound(scored, trials) : adjustedPrior * 0.82;

      // Series vs Single Shot weighting
      const effectiveScore =
        totalObservations >= MIN_MODE_OBSERVATIONS && trials >= 2
          ? 0.6 * wLower + 0.4 * posteriorRate
          : posteriorRate;

      cells.push({
        row,
        col,
        position: code,
        trials,
        scored,
        empiricalRate: empiricalRate !== null ? Number(empiricalRate.toFixed(4)) : Number(adjustedPrior.toFixed(4)),
        posteriorRate: Number(posteriorRate.toFixed(4)),
        wilsonLower: Number(wLower.toFixed(4)),
        effectiveScore: Number(effectiveScore.toFixed(4)),
        isKeeperCovered: detectedKeeper === code,
      });
    }
  }

  // Filter out the exact keeper-covered cell from top recommendations unless no other cell exists
  const nonKeeperCells = cells.filter((c) => !c.isKeeperCovered);
  const sorted = [...nonKeeperCells].sort((a, b) => b.effectiveScore - a.effectiveScore);

  // Pick from top 6 highest-scoring zones with probability proportional to their score
  // so predictions stay grounded in high-value zones without repeating one hardcoded cell
  const topPool = sorted.slice(0, 6).map((c) => ({
    ...c,
    pickWeight: Math.pow(Math.max(0.1, c.effectiveScore), 3),
  }));
  const chosen = weightedRandomPick(topPool);

  const rowNames = { 1: 'Top', 2: 'Middle', 3: 'Bottom' };
  const colNames = { 1: 'Far Left', 2: 'Left', 3: 'Center', 4: 'Right', 5: 'Far Right' };
  const humanLabel = `${rowNames[chosen.row]} ${colNames[chosen.col]} (${chosen.position})`;

  const hasHistoricalBase = totalObservations >= MIN_MODE_OBSERVATIONS;
  const confidenceAssessment = hasHistoricalBase
    ? totalObservations >= 30
      ? 'Historical Bayesian Signal'
      : 'Early Historical Signal'
    : 'Spatial Probability Simulation';

  const explanation = hasHistoricalBase
    ? `${humanLabel} selected from the ${modeLabel} Bayesian model (${totalObservations} logged observations, estimated ${(
        chosen.posteriorRate * 100
      ).toFixed(1)}% score rate, avoiding keeper zone ${detectedKeeper}${
        detectedKick ? `, Kick #${detectedKick}` : ''
      }). Simulation estimate only — outcomes are non-guaranteed.`
    : `${humanLabel} selected via ${modeLabel} spatial probability simulation (estimated ${(
        chosen.posteriorRate * 100
      ).toFixed(1)}% target rate, positioned away from keeper zone ${detectedKeeper}${
        detectedKick ? `, Kick #${detectedKick}` : ''
      }). For entertainment & simulation purposes only.`;

  return {
    recommendation_status: 'recommended',
    recommended_row: chosen.row,
    recommended_col: chosen.col,
    recommended_position: chosen.position,
    estimated_score_rate: chosen.posteriorRate,
    wilson_lower_bound: chosen.wilsonLower,
    sample_size: totalObservations,
    baseline_score_rate: Number(baselineRate.toFixed(4)),
    confidence_assessment: confidenceAssessment,
    explanation,
    position_stats: cells,
  };
}
