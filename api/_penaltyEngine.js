/**
 * Separated Statistical Prediction Engine for PredictaCord Penalty Predictor.
 *
 * Strictly decoupled from screenshot image extraction:
 * - Single Shot (`single_shot`) and Series (`series`) use independent datasets and pathways.
 * - Uses Beta-Binomial posterior smoothing + Wilson 95% lower confidence bound.
 * - Never invents arbitrary positions when historical evidence is insufficient.
 */

export const MIN_MODE_OBSERVATIONS = 10;
export const MIN_CELL_OBSERVATIONS = 2;
const WILSON_Z = 1.96; // 95% confidence interval

function wilsonLowerBound(successes, trials, z = WILSON_Z) {
  if (!trials || trials <= 0) return 0;
  const p = successes / trials;
  const z2 = z * z;
  const denom = 1 + z2 / trials;
  const center = p + z2 / (2 * trials);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * trials)) / trials);
  return Math.max(0, (center - margin) / denom);
}

function wilsonUpperBound(successes, trials, z = WILSON_Z) {
  if (!trials || trials <= 0) return 1;
  const p = successes / trials;
  const z2 = z * z;
  const denom = 1 + z2 / trials;
  const center = p + z2 / (2 * trials);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * trials)) / trials);
  return Math.min(1, (center + margin) / denom);
}

/**
 * Evaluate the 3x5 goal grid using historical records for the selected game mode.
 *
 * @param {object} params
 * @param {'single_shot'|'series'} params.gameMode
 * @param {Array} params.historicalRecords - Rows from `penalty_historical_records` filtered by `game_mode`
 * @param {object} params.extractedData - Structured output from `_penaltyVision.js`
 */
export function evaluatePenaltyPrediction({ gameMode, historicalRecords = [], extractedData = {} }) {
  const modeRecords = historicalRecords.filter((r) => r.game_mode === gameMode);
  const totalObservations = modeRecords.length;
  const totalScored = modeRecords.reduce((acc, r) => acc + (r.scored ? 1 : 0), 0);
  const baselineRate = totalObservations > 0 ? totalScored / totalObservations : 0;

  const detectedKeeper = extractedData?.goalkeeper_position || null;
  const detectedKick = typeof extractedData?.kick_number === 'number' ? extractedData.kick_number : null;

  // Build 15-cell statistical matrix (rows 1..3, cols 1..5)
  const cells = [];
  for (let row = 1; row <= 3; row++) {
    for (let col = 1; col <= 5; col++) {
      const code = `R${row}C${col}`;
      const cellRows = modeRecords.filter((r) => r.grid_row === row && r.grid_col === col);
      const trials = cellRows.length;
      const scored = cellRows.reduce((acc, r) => acc + (r.scored ? 1 : 0), 0);

      // Contextual subset (kick_number in Series mode, or goalkeeper_zone when available)
      const contextRows =
        gameMode === 'series' && detectedKick
          ? cellRows.filter((r) => r.kick_number === detectedKick)
          : detectedKeeper
          ? cellRows.filter((r) => r.goalkeeper_zone === detectedKeeper)
          : [];

      const contextTrials = contextRows.length;
      const contextScored = contextRows.reduce((acc, r) => acc + (r.scored ? 1 : 0), 0);

      // Empirical & Beta-Binomial smoothed posterior (weak prior of strength 4 anchored at mode baseline)
      const priorStrength = 4;
      const alphaPrior = Math.max(0.5, baselineRate * priorStrength);
      const betaPrior = Math.max(0.5, (1 - baselineRate) * priorStrength);

      const empiricalRate = trials > 0 ? scored / trials : null;
      const posteriorRate =
        trials > 0 ? (scored + alphaPrior) / (trials + alphaPrior + betaPrior) : null;
      const wLower = trials > 0 ? wilsonLowerBound(scored, trials) : 0;
      const wUpper = trials > 0 ? wilsonUpperBound(scored, trials) : 1;

      // Two-sided z-score against mode baseline
      const se =
        trials > 0 && baselineRate > 0 && baselineRate < 1
          ? Math.sqrt((baselineRate * (1 - baselineRate)) / trials)
          : 0;
      const zScore = trials > 0 && se > 0 ? (empiricalRate - baselineRate) / se : 0;

      // Contextual blend if at least 5 matching contextual observations exist
      const effectiveScore =
        contextTrials >= 5
          ? 0.65 * wLower + 0.35 * wilsonLowerBound(contextScored, contextTrials)
          : wLower;

      cells.push({
        row,
        col,
        position: code,
        trials,
        scored,
        empiricalRate: empiricalRate !== null ? Number(empiricalRate.toFixed(4)) : null,
        posteriorRate: posteriorRate !== null ? Number(posteriorRate.toFixed(4)) : null,
        wilsonLower: Number(wLower.toFixed(4)),
        wilsonUpper: Number(wUpper.toFixed(4)),
        zScore: Number(zScore.toFixed(3)),
        contextTrials,
        contextScored,
        effectiveScore: Number(effectiveScore.toFixed(4)),
        isKeeperCovered: detectedKeeper === code,
      });
    }
  }

  const modeLabel = gameMode === 'series' ? 'Series' : 'Single Shot';

  // Gate 1: Minimum overall historical dataset size for this mode
  if (totalObservations < MIN_MODE_OBSERVATIONS) {
    return {
      recommendation_status: 'insufficient_evidence',
      recommended_row: null,
      recommended_col: null,
      recommended_position: null,
      estimated_score_rate: null,
      wilson_lower_bound: null,
      sample_size: totalObservations,
      baseline_score_rate: totalObservations > 0 ? Number(baselineRate.toFixed(4)) : null,
      confidence_assessment: 'Insufficient Historical Data',
      explanation: `Only ${totalObservations} historical ${modeLabel} record${
        totalObservations === 1 ? '' : 's'
      } are available (minimum ${MIN_MODE_OBSERVATIONS} required for statistical validation). No token was deducted. Record or import more ${modeLabel} outcomes in the Admin Dataset Manager to unlock validated recommendations.`,
      position_stats: cells,
    };
  }

  // Filter cells that meet per-cell minimum sample threshold
  const eligible = cells.filter((c) => c.trials >= MIN_CELL_OBSERVATIONS);
  if (eligible.length === 0) {
    return {
      recommendation_status: 'insufficient_evidence',
      recommended_row: null,
      recommended_col: null,
      recommended_position: null,
      estimated_score_rate: null,
      wilson_lower_bound: null,
      sample_size: totalObservations,
      baseline_score_rate: Number(baselineRate.toFixed(4)),
      confidence_assessment: 'Insufficient Per-Zone Coverage',
      explanation: `Although ${totalObservations} ${modeLabel} records exist, no individual goal zone has at least ${MIN_CELL_OBSERVATIONS} observations yet. No token was deducted.`,
      position_stats: cells,
    };
  }

  // Rank eligible cells by conservative Wilson lower bound (tie-break by posterior rate, then sample size)
  const ranked = [...eligible].sort((a, b) => {
    if (b.effectiveScore !== a.effectiveScore) return b.effectiveScore - a.effectiveScore;
    if ((b.posteriorRate || 0) !== (a.posteriorRate || 0)) {
      return (b.posteriorRate || 0) - (a.posteriorRate || 0);
    }
    return b.trials - a.trials;
  });

  const best = ranked[0];
  const edgeOverBaseline = (best.empiricalRate ?? 0) - baselineRate;

  // Gate 2: Check whether historical data actually shows a meaningful positive signal
  if (edgeOverBaseline <= 0.01 && best.zScore < 0.25) {
    return {
      recommendation_status: 'insufficient_evidence',
      recommended_row: null,
      recommended_col: null,
      recommended_position: null,
      estimated_score_rate: null,
      wilson_lower_bound: best.wilsonLower,
      sample_size: totalObservations,
      baseline_score_rate: Number(baselineRate.toFixed(4)),
      confidence_assessment: 'No Statistically Reliable Edge',
      explanation: `Across ${totalObservations} historical ${modeLabel} observations (baseline ${(
        baselineRate * 100
      ).toFixed(1)}%), outcomes across goal zones are statistically uniform with no zone showing a reliable scoring advantage. Rather than issuing an arbitrary pick, no recommendation was made and no token was charged.`,
      position_stats: cells,
    };
  }

  // Honest confidence / uncertainty tiering based on sample size & z-score
  let confidenceAssessment = 'Early Exploratory Signal (Small Sample)';
  if (totalObservations >= 30 && best.trials >= 20 && best.zScore >= 1.65) {
    confidenceAssessment = 'Strong Historical Signal (p < 0.10)';
  } else if (totalObservations >= 30 && best.trials >= 8 && best.zScore >= 1.0) {
    confidenceAssessment = 'Moderate Historical Signal';
  } else if (totalObservations >= 20 && best.trials >= 5) {
    confidenceAssessment = 'Exploratory Signal (Growing Sample)';
  } else {
    confidenceAssessment = 'Early Exploratory Signal (Small Sample — Log More Rounds)';
  }

  const rowNames = { 1: 'Top', 2: 'Middle', 3: 'Bottom' };
  const colNames = { 1: 'Far Left', 2: 'Left', 3: 'Center', 4: 'Right', 5: 'Far Right' };
  const humanLabel = `${rowNames[best.row]} ${colNames[best.col]} (${best.position})`;

  const contextNote =
    best.contextTrials >= 5
      ? ` Includes ${best.contextTrials} contextual ${
          gameMode === 'series' && detectedKick ? `Kick #${detectedKick}` : `keeper-${detectedKeeper}`
        } observations (${Math.round((best.contextScored / best.contextTrials) * 100)}% scored).`
      : detectedKeeper
      ? ` Goalkeeper gloves were detected at ${detectedKeeper}.`
      : '';

  const explanation = `${humanLabel} ranked highest in the ${modeLabel} dataset with ${(
    best.empiricalRate * 100
  ).toFixed(1)}% historical scoring (${best.scored}/${best.trials} shots) vs. ${(
    baselineRate * 100
  ).toFixed(1)}% mode baseline (Wilson 95% lower bound: ${(best.wilsonLower * 100).toFixed(
    1
  )}%, z = ${best.zScore.toFixed(2)}).${contextNote} Statistical estimate only — outcomes remain non-guaranteed.`;

  return {
    recommendation_status: 'recommended',
    recommended_row: best.row,
    recommended_col: best.col,
    recommended_position: best.position,
    estimated_score_rate: best.empiricalRate,
    wilson_lower_bound: best.wilsonLower,
    sample_size: totalObservations,
    baseline_score_rate: Number(baselineRate.toFixed(4)),
    confidence_assessment: confidenceAssessment,
    explanation,
    position_stats: cells,
  };
}
