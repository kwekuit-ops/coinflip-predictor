import crypto from 'node:crypto';
import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';

export const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024; // 5 MB
const MIN_DIMENSION = 240;

const ALL_15_POSITIONS = [];
for (let r = 1; r <= 3; r++) {
  for (let c = 1; c <= 5; c++) {
    ALL_15_POSITIONS.push(`R${r}C${c}`);
  }
}

/**
 * Validate magic bytes, size, and decode PNG/JPEG into raw RGBA pixel data.
 * Rejects corrupted, truncated, or unsupported files before any billing occurs.
 */
export function validateAndDecodeScreenshot(base64Data, declaredMime = '') {
  if (!base64Data || typeof base64Data !== 'string') {
    return { ok: false, code: 'MISSING_IMAGE', reason: 'No screenshot image was provided.' };
  }

  const stripped = base64Data.includes(',') ? base64Data.split(',', 2)[1] : base64Data;
  let buffer;
  try {
    buffer = Buffer.from(stripped, 'base64');
  } catch {
    return { ok: false, code: 'INVALID_BASE64', reason: 'Uploaded image data could not be decoded.' };
  }

  if (!buffer || buffer.length < 32) {
    return { ok: false, code: 'EMPTY_FILE', reason: 'Uploaded file is empty or truncated.' };
  }

  if (buffer.length > MAX_SCREENSHOT_BYTES) {
    return {
      ok: false,
      code: 'FILE_TOO_LARGE',
      reason: 'Screenshot exceeds the 5 MB maximum size limit.',
    };
  }

  // Verify magic bytes (never trust client MIME alone)
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

  if (!isPng && !isJpeg) {
    return {
      ok: false,
      code: 'UNSUPPORTED_FORMAT',
      reason: 'Unsupported file format. Please upload a valid PNG, JPG, or JPEG screenshot.',
    };
  }

  const mime = isPng ? 'image/png' : 'image/jpeg';
  const ext = isPng ? 'png' : 'jpg';

  let decoded;
  try {
    if (isPng) {
      decoded = PNG.sync.read(buffer);
    } else {
      decoded = jpeg.decode(buffer, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 256 });
    }
  } catch {
    return {
      ok: false,
      code: 'CORRUPTED_IMAGE',
      reason: 'The uploaded image appears corrupted or unreadable. Please take a fresh screenshot.',
    };
  }

  const { width, height, data } = decoded || {};
  if (!width || !height || !data || data.length < width * height * 4) {
    return {
      ok: false,
      code: 'CORRUPTED_IMAGE',
      reason: 'Image pixel data is incomplete. Please upload an uncorrupted screenshot.',
    };
  }

  if (width < MIN_DIMENSION || height < MIN_DIMENSION) {
    return {
      ok: false,
      code: 'LOW_RESOLUTION',
      reason: `Screenshot resolution (${width}×${height}) is too small to inspect the 3×5 goal grid clearly.`,
    };
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  return {
    ok: true,
    buffer,
    mime,
    ext,
    sizeBytes: buffer.length,
    width,
    height,
    data,
    sha256,
    declaredMime,
  };
}

/**
 * Pure server-side Computer Vision analyzer calibrated for 1win × PENALTY screenshots.
 * Zero external API keys required. Never invents fields that cannot be observed in pixels.
 */
export function analyzePenaltyScreenshotPixels({ width, height, data }) {
  // Sample stride keeps processing under ~25ms even for 1290×2796 iPhone Retina screenshots
  const stepX = Math.max(1, Math.floor(width / 220));
  const stepY = Math.max(1, Math.floor(height / 360));

  const getPixel = (x, y) => {
    const idx = (y * width + x) * 4;
    return [data[idx], data[idx + 1], data[idx + 2]];
  };

  let totalSamples = 0;
  let darkSamples = 0;
  let lumSum = 0;
  let lumSqSum = 0;

  // 1. Global dark stadium UI & contrast check
  for (let y = 0; y < height; y += stepY * 2) {
    for (let x = 0; x < width; x += stepX * 2) {
      const [r, g, b] = getPixel(x, y);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      totalSamples++;
      if (lum < 75) darkSamples++;
      lumSum += lum;
      lumSqSum += lum * lum;
    }
  }

  const darkRatio = totalSamples > 0 ? darkSamples / totalSamples : 0;
  const meanLum = totalSamples > 0 ? lumSum / totalSamples : 0;
  const variance = totalSamples > 0 ? Math.max(0, lumSqSum / totalSamples - meanLum * meanLum) : 0;
  const stdDev = Math.sqrt(variance);

  // Reject blank/solid-color images or bright unrelated daytime photos
  if (stdDev < 12) {
    return {
      is_valid_penalty_screenshot: false,
      grid_detected: false,
      detected_mode: null,
      available_positions: [],
      goalkeeper_position: null,
      kick_number: null,
      extraction_confidence: 0,
      analyzer_engine: 'cv_local_v1',
      rejection_reason: 'The image appears blank or lacks visible game detail. Please upload a clear Penalty game screenshot.',
      other_signals: { darkRatio: Number(darkRatio.toFixed(3)), stdDev: Number(stdDev.toFixed(1)) },
    };
  }

  if (darkRatio < 0.42) {
    return {
      is_valid_penalty_screenshot: false,
      grid_detected: false,
      detected_mode: null,
      available_positions: [],
      goalkeeper_position: null,
      kick_number: null,
      extraction_confidence: 0.1,
      analyzer_engine: 'cv_local_v1',
      rejection_reason:
        'This does not appear to be a 1win Penalty game screen (dark stadium goal interface not detected). Please upload a full screenshot of the Penalty game.',
      other_signals: { darkRatio: Number(darkRatio.toFixed(3)), stdDev: Number(stdDev.toFixed(1)) },
    };
  }

  // 2. Locate the signature cobalt-blue 1win mid-net horizontal band (Row 2 of the 3x5 goal grid)
  const scanStartY = Math.floor(height * 0.16);
  const scanEndY = Math.floor(height * 0.65);
  const rowBlueRatios = [];

  for (let y = scanStartY; y < scanEndY; y += stepY) {
    let blueCount = 0;
    let rowCount = 0;
    for (let x = Math.floor(width * 0.06); x < Math.floor(width * 0.94); x += stepX) {
      const [r, g, b] = getPixel(x, y);
      rowCount++;
      // 1win blue banner signature: strong blue dominance, medium-dark saturation
      if (b > 85 && b > r + 28 && b >= g * 1.05 && r < 140) {
        blueCount++;
      }
    }
    rowBlueRatios.push({ y, ratio: rowCount > 0 ? blueCount / rowCount : 0 });
  }

  // Find contiguous band of high-blue rows
  let bestBandStart = -1;
  let bestBandEnd = -1;
  let bestBandScore = 0;
  let curStart = -1;
  let curScore = 0;

  for (let i = 0; i < rowBlueRatios.length; i++) {
    if (rowBlueRatios[i].ratio >= 0.22) {
      if (curStart === -1) curStart = i;
      curScore += rowBlueRatios[i].ratio;
    } else if (curStart !== -1) {
      if (curScore > bestBandScore) {
        bestBandScore = curScore;
        bestBandStart = curStart;
        bestBandEnd = i - 1;
      }
      curStart = -1;
      curScore = 0;
    }
  }
  if (curStart !== -1 && curScore > bestBandScore) {
    bestBandScore = curScore;
    bestBandStart = curStart;
    bestBandEnd = rowBlueRatios.length - 1;
  }

  const hasBlueGoalBand = bestBandStart !== -1 && bestBandScore >= 0.65;
  const bandTopY = hasBlueGoalBand ? rowBlueRatios[bestBandStart].y : Math.floor(height * 0.38);
  const bandBottomY = hasBlueGoalBand ? rowBlueRatios[bestBandEnd].y : Math.floor(height * 0.44);
  const bandCenterY = Math.floor((bandTopY + bandBottomY) / 2);
  const bandHeight = Math.max(stepY * 2, bandBottomY - bandTopY);

  // 3. Check for white goal frame / crossbar above the blue band & goalposts on left/right
  const goalTopY = Math.max(0, bandTopY - Math.floor(bandHeight * 2.4));
  const goalBottomY = Math.min(height - 1, bandBottomY + Math.floor(bandHeight * 2.2));
  const goalLeftX = Math.floor(width * 0.12);
  const goalRightX = Math.floor(width * 0.88);

  let whiteFramePixels = 0;
  let goalRegionSamples = 0;
  let crossbarBestRatio = 0;

  for (let y = goalTopY; y <= goalBottomY; y += stepY) {
    let rowWhite = 0;
    let rowTotal = 0;
    for (let x = goalLeftX; x <= goalRightX; x += stepX) {
      const [r, g, b] = getPixel(x, y);
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      rowTotal++;
      goalRegionSamples++;
      if (minC > 155 && maxC - minC < 38) {
        rowWhite++;
        whiteFramePixels++;
      }
    }
    if (y < bandTopY && rowTotal > 0) {
      const ratio = rowWhite / rowTotal;
      if (ratio > crossbarBestRatio) crossbarBestRatio = ratio;
    }
  }

  const whiteFrameRatio = goalRegionSamples > 0 ? whiteFramePixels / goalRegionSamples : 0;
  const hasGoalStructure = crossbarBestRatio >= 0.16 || whiteFrameRatio >= 0.018;

  if (!hasBlueGoalBand || !hasGoalStructure) {
    return {
      is_valid_penalty_screenshot: false,
      grid_detected: false,
      detected_mode: null,
      available_positions: [],
      goalkeeper_position: null,
      kick_number: null,
      extraction_confidence: Number((hasBlueGoalBand ? 0.35 : 0.15).toFixed(4)),
      analyzer_engine: 'cv_local_v1',
      rejection_reason:
        'Could not clearly identify the 1win Penalty 3×5 goal grid in this screenshot. Please capture the full goal area without heavy cropping or overlays.',
      other_signals: {
        darkRatio: Number(darkRatio.toFixed(3)),
        hasBlueGoalBand,
        crossbarBestRatio: Number(crossbarBestRatio.toFixed(3)),
        whiteFrameRatio: Number(whiteFrameRatio.toFixed(4)),
      },
    };
  }

  // 4. Goalkeeper gloves detection across the 5 columns of Row 2 (within the blue mid-net band)
  const innerLeftX = Math.floor(width * 0.2);
  const innerRightX = Math.floor(width * 0.8);
  const colWidth = (innerRightX - innerLeftX) / 5;
  const colGloveDensities = [0, 0, 0, 0, 0];

  for (let col = 0; col < 5; col++) {
    const cxStart = Math.floor(innerLeftX + col * colWidth);
    const cxEnd = Math.floor(innerLeftX + (col + 1) * colWidth);
    let brightNeutral = 0;
    let total = 0;
    for (let y = Math.max(0, bandTopY - stepY); y <= Math.min(height - 1, bandBottomY + stepY); y += stepY) {
      for (let x = cxStart; x < cxEnd; x += stepX) {
        const [r, g, b] = getPixel(x, y);
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        total++;
        if (minC > 155 && maxC - minC < 42) {
          brightNeutral++;
        }
      }
    }
    colGloveDensities[col] = total > 0 ? brightNeutral / total : 0;
  }

  const maxGloveDensity = Math.max(...colGloveDensities);
  const avgGloveDensity = colGloveDensities.reduce((a, b) => a + b, 0) / 5;
  const maxGloveColIdx = colGloveDensities.indexOf(maxGloveDensity);
  const goalkeeper_position =
    maxGloveDensity >= 0.045 && maxGloveDensity > avgGloveDensity * 1.45
      ? `R2C${maxGloveColIdx + 1}`
      : null;

  // 5. Series toggle detection (right side below the ball) & active kick multiplier step (left side)
  // Positioned right below the soccer ball and strictly above the Bet button
  const controlsTopY = Math.min(height - 1, bandBottomY + Math.floor(height * 0.14));
  const controlsBottomY = Math.min(height - 1, bandBottomY + Math.floor(height * 0.21));

  let seriesToggleBlue = 0;
  let seriesToggleTotal = 0;
  if (controlsBottomY > controlsTopY) {
    for (let y = controlsTopY; y < controlsBottomY; y += stepY) {
      for (let x = Math.floor(width * 0.78); x < Math.floor(width * 0.96); x += stepX) {
        const [r, g, b] = getPixel(x, y);
        seriesToggleTotal++;
        if (b > 175 && b > r + 70 && g > 70 && g < 185) {
          seriesToggleBlue++;
        }
      }
    }
  }
  const seriesBlueRatio = seriesToggleTotal > 0 ? seriesToggleBlue / seriesToggleTotal : 0;
  const detected_mode = seriesBlueRatio >= 0.015 ? 'series' : null;

  // Check 4 multiplier cards (1.76x, 3.30x, 7.08x, 15.17x) for active blue highlight border
  let kick_number = null;
  if (detected_mode === 'series' && controlsBottomY > controlsTopY) {
    const multLeft = Math.floor(width * 0.04);
    const multRight = Math.floor(width * 0.68);
    const slotW = (multRight - multLeft) / 4;
    const slotBlue = [0, 0, 0, 0];

    for (let s = 0; s < 4; s++) {
      const sx0 = Math.floor(multLeft + s * slotW);
      const sx1 = Math.floor(multLeft + (s + 1) * slotW);
      let bHits = 0;
      let total = 0;
      for (let y = controlsTopY; y < controlsBottomY; y += stepY) {
        for (let x = sx0; x < sx1; x += stepX) {
          const [r, g, b] = getPixel(x, y);
          total++;
          if (b > 165 && b > r + 65 && g > 65 && g < 185) bHits++;
        }
      }
      slotBlue[s] = total > 0 ? bHits / total : 0;
    }

    const bestSlotVal = Math.max(...slotBlue);
    const avgSlotVal = slotBlue.reduce((a, b) => a + b, 0) / 4;
    if (bestSlotVal >= 0.008 && bestSlotVal > avgSlotVal * 1.4) {
      kick_number = slotBlue.indexOf(bestSlotVal) + 1;
    }
  }

  // Composite extraction confidence
  const confidence = Math.min(
    0.96,
    0.58 +
      Math.min(0.18, bestBandScore * 0.08) +
      Math.min(0.12, crossbarBestRatio * 0.25) +
      (goalkeeper_position ? 0.08 : 0)
  );

  return {
    is_valid_penalty_screenshot: true,
    grid_detected: true,
    detected_mode,
    available_positions: ALL_15_POSITIONS,
    goalkeeper_position,
    kick_number,
    extraction_confidence: Number(confidence.toFixed(4)),
    analyzer_engine: 'cv_local_v1',
    raw_notes: `Goal grid verified (${width}×${height}). Blue mid-net band at y=${bandCenterY}px.${
      goalkeeper_position ? ` Goalkeeper gloves detected at ${goalkeeper_position}.` : ' Goalkeeper position not distinctly isolated.'
    }${detected_mode ? ` Series toggle detected (${kick_number ? `Kick #${kick_number}` : 'kick step not isolated'}).` : ''}`,
    other_signals: {
      resolution: `${width}x${height}`,
      darkRatio: Number(darkRatio.toFixed(3)),
      bandCenterY,
      crossbarBestRatio: Number(crossbarBestRatio.toFixed(3)),
      goalkeeperDetected: Boolean(goalkeeper_position),
      seriesToggleDetected: detected_mode === 'series',
    },
  };
}
