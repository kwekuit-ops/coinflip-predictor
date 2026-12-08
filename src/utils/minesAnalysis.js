/**
 * Mines Predictor Statistical Engine
 * Calculates tile probabilities and selects the safest predicted boxes on a 5x5 matrix.
 */

export const calculateProbabilities = (history = [], currentRevealed = [], minesCount = 3) => {
  const totalTiles = 25;
  const probabilities = Array(totalTiles).fill(0);

  const unrevealedCount = Math.max(1, totalTiles - currentRevealed.length);
  const revealedMines = currentRevealed.filter((t) => t.isMine).length;
  const remainingMines = Math.max(0, minesCount - revealedMines);
  const baseProb = remainingMines / unrevealedCount;

  for (let i = 0; i < totalTiles; i++) {
    if (currentRevealed.find((t) => t.index === i)) {
      probabilities[i] = -1;
    } else {
      probabilities[i] = baseProb + (Math.random() * 0.04 - 0.02);
    }
  }

  if (Array.isArray(history) && history.length > 0) {
    const frequencyMap = Array(totalTiles).fill(0);
    let validRounds = 0;

    history.forEach((round) => {
      try {
        const grid = typeof round.grid_data === 'string' ? JSON.parse(round.grid_data) : round.grid_data;
        if (Array.isArray(grid) && grid.length === totalTiles) {
          validRounds += 1;
          grid.forEach((isMine, idx) => {
            if (isMine) frequencyMap[idx] += 1;
          });
        }
      } catch {
        // Ignore malformed history rows
      }
    });

    if (validRounds > 0) {
      probabilities.forEach((prob, i) => {
        if (prob !== -1) {
          const historicalWeight = frequencyMap[i] / validRounds;
          probabilities[i] = prob * 0.6 + historicalWeight * 0.3 + Math.random() * 0.1;
        }
      });
    }
  }

  return probabilities;
};

export const getRecommendedClicks = (probabilities, count = 3) => {
  return probabilities
    .map((p, i) => ({ index: i, probability: p }))
    .filter((c) => c.probability !== -1)
    .sort((a, b) => a.probability - b.probability)
    .slice(0, count)
    .map((c) => c.index);
};

export const getPredictedSafeBoxes = (minesCount = 3, boxesCount = 3, history = []) => {
  const safeLimit = Math.max(1, Math.min(boxesCount, 25 - minesCount));
  const probabilities = calculateProbabilities(history, [], minesCount);
  return getRecommendedClicks(probabilities, safeLimit);
};
