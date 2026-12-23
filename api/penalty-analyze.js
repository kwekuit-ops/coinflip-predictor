import crypto from 'node:crypto';
import { getAuthenticatedSupabase, getSupabaseAdmin, setCors } from './_moolre.js';
import { validateAndDecodeScreenshot, analyzePenaltyScreenshotPixels } from './_penaltyVision.js';
import { evaluatePenaltyPrediction } from './_penaltyEngine.js';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '8mb',
    },
  },
};

async function logAnalysis(admin, { uploadId = null, userId = null, stage, status, latencyMs = 0, errorCode = null, details = {} }) {
  try {
    await admin.from('penalty_analysis_logs').insert({
      upload_id: uploadId,
      user_id: userId,
      stage,
      status,
      latency_ms: latencyMs,
      error_code: errorCode,
      details,
    });
  } catch {
    // Non-fatal logging failure
  }
}

async function createSignedScreenshotUrl(admin, storagePath) {
  if (!storagePath) return null;
  try {
    const { data, error } = await admin.storage
      .from('penalty-screenshots')
      .createSignedUrl(storagePath, 3600);
    return error ? null : data?.signedUrl || null;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  setCors(req, res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const startedAt = Date.now();

  try {
    const { user } = await getAuthenticatedSupabase(req);
    if (!user) {
      return res.status(401).json({ ok: false, error_code: 'UNAUTHORIZED', error: 'Please sign in to use Penalty Predictor.' });
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return res.status(500).json({
        ok: false,
        error_code: 'SERVER_CONFIG_ERROR',
        error: 'Server database credentials (SUPABASE_SERVICE_ROLE_KEY) are not configured.',
      });
    }

    const {
      imageBase64,
      mimeType,
      gameMode,
      idempotencyKey: rawIdemKey,
      parentUploadId,
      seriesKick,
    } = req.body || {};

    if (gameMode !== 'single_shot' && gameMode !== 'series') {
      return res.status(400).json({
        ok: false,
        error_code: 'INVALID_GAME_MODE',
        error: 'Please select a valid game mode: Single Shot or Series.',
      });
    }

    const idempotencyKey =
      typeof rawIdemKey === 'string' && rawIdemKey.trim().length >= 8
        ? rawIdemKey.trim().slice(0, 128)
        : `pen_${user.id}_${crypto.randomUUID()}`;

    // 1. Idempotency replay check (prevents duplicate processing & concurrent double billing)
    const { data: existingUpload } = await admin
      .from('penalty_screenshot_uploads')
      .select('id, status, storage_path, rejection_reason')
      .eq('idempotency_key', idempotencyKey)
      .eq('user_id', user.id)
      .maybeSingle();

    if (existingUpload) {
      const { data: existingPred } = await admin
        .from('penalty_predictions')
        .select('*')
        .eq('upload_id', existingUpload.id)
        .maybeSingle();

      if (existingPred) {
        const [{ data: existingExtracted }, { data: prof }, signedUrl] = await Promise.all([
          admin.from('penalty_extracted_data').select('*').eq('upload_id', existingUpload.id).maybeSingle(),
          admin.from('profiles').select('credits').eq('id', user.id).single(),
          createSignedScreenshotUrl(admin, existingUpload.storage_path),
        ]);

        return res.status(200).json({
          ok: true,
          idempotentReplay: true,
          charged: existingPred.tokens_charged === 1,
          credits: prof?.credits ?? 0,
          prediction: existingPred,
          extracted: existingExtracted,
          screenshotUrl: signedUrl,
        });
      }
    }

    // 2. Pre-check shared token balance (never deduct before validation & analysis)
    const { data: profile, error: profErr } = await admin
      .from('profiles')
      .select('credits')
      .eq('id', user.id)
      .single();

    if (profErr || !profile) {
      return res.status(404).json({ ok: false, error_code: 'PROFILE_NOT_FOUND', error: 'User profile not found.' });
    }

    if (profile.credits < 1) {
      return res.status(402).json({
        ok: false,
        error_code: 'INSUFFICIENT_TOKENS',
        error: 'Insufficient tokens. You need at least 1 PredictaCord token to analyze a screenshot.',
        credits: profile.credits,
        charged: false,
      });
    }

    // 3 & 4. Either validate a newly uploaded screenshot OR continue an already-verified Series session (Kicks 2–4)
    let uploadId = crypto.randomUUID();
    let finalStoragePath = null;
    let extractedRow = null;
    let extracted = null;

    if (gameMode === 'series' && parentUploadId && !imageBase64) {
      // Verify the parent upload belongs to this user and was already validated as a genuine Penalty screenshot
      const { data: parentUpload, error: parentErr } = await admin
        .from('penalty_screenshot_uploads')
        .select('id, storage_path, file_mime, file_size_bytes, image_width, image_height, sha256_hash, status')
        .eq('id', parentUploadId)
        .eq('user_id', user.id)
        .eq('status', 'valid')
        .maybeSingle();

      if (parentErr || !parentUpload) {
        return res.status(400).json({
          ok: false,
          error_code: 'INVALID_SERIES_SESSION',
          error: 'Active Series screenshot session expired. Please upload a fresh screenshot.',
          charged: false,
          credits: profile.credits,
        });
      }

      const { data: parentExtracted } = await admin
        .from('penalty_extracted_data')
        .select('goalkeeper_position, available_positions, extraction_confidence, other_signals')
        .eq('upload_id', parentUpload.id)
        .maybeSingle();

      const parsedKick = Math.min(5, Math.max(2, Number(seriesKick) || 2));
      finalStoragePath = parentUpload.storage_path;

      const { error: contUploadErr } = await admin.from('penalty_screenshot_uploads').insert({
        id: uploadId,
        user_id: user.id,
        game_mode: 'series',
        storage_path: finalStoragePath,
        file_mime: parentUpload.file_mime,
        file_size_bytes: parentUpload.file_size_bytes,
        image_width: parentUpload.image_width,
        image_height: parentUpload.image_height,
        sha256_hash: parentUpload.sha256_hash,
        status: 'valid',
        idempotency_key: idempotencyKey,
      });

      if (contUploadErr) {
        throw new Error(`Failed to record Series continuation: ${contUploadErr.message}`);
      }

      extracted = {
        is_valid_penalty_screenshot: true,
        detected_mode: 'series',
        grid_detected: true,
        available_positions: parentExtracted?.available_positions || [],
        goalkeeper_position: parentExtracted?.goalkeeper_position || 'R2C3',
        kick_number: parsedKick,
        other_signals: {
          ...(parentExtracted?.other_signals || {}),
          continuedFromUploadId: parentUpload.id,
          seriesKick: parsedKick,
        },
        extraction_confidence: parentExtracted?.extraction_confidence || 0.9,
        analyzer_engine: 'cv_series_continuation_v1',
        raw_notes: `Series Kick #${parsedKick} continued from verified upload ${parentUpload.id}.`,
      };

      const { data: contExtRow, error: contExtErr } = await admin
        .from('penalty_extracted_data')
        .insert({
          upload_id: uploadId,
          user_id: user.id,
          ...extracted,
        })
        .select('*')
        .single();

      if (contExtErr) {
        throw new Error(`Failed to persist Series extracted data: ${contExtErr.message}`);
      }
      extractedRow = contExtRow;
    } else {
      // Standard path: Validate image format, size, magic bytes, and pixel integrity
      const valStart = Date.now();
      const decoded = validateAndDecodeScreenshot(imageBase64, mimeType);
      if (!decoded.ok) {
        await logAnalysis(admin, {
          userId: user.id,
          stage: 'validation',
          status: 'rejected',
          latencyMs: Date.now() - valStart,
          errorCode: decoded.code,
          details: { reason: decoded.reason, declaredMime: mimeType || null },
        });
        return res.status(400).json({
          ok: false,
          error_code: decoded.code,
          error: decoded.reason,
          charged: false,
          credits: profile.credits,
        });
      }

      // Run separated server-side Computer Vision screenshot extractor
      const cvStart = Date.now();
      extracted = analyzePenaltyScreenshotPixels(decoded);
      const cvLatency = Date.now() - cvStart;

      const storagePath = `${user.id}/${uploadId}.${decoded.ext}`;

      // Store screenshot in private bucket for user history & admin review
      const { error: storageErr } = await admin.storage
        .from('penalty-screenshots')
        .upload(storagePath, decoded.buffer, {
          contentType: decoded.mime,
          upsert: false,
        });

      finalStoragePath = storageErr ? null : storagePath;

      // Record upload row
      const { error: uploadInsertErr } = await admin.from('penalty_screenshot_uploads').insert({
        id: uploadId,
        user_id: user.id,
        game_mode: gameMode,
        storage_path: finalStoragePath,
        file_mime: decoded.mime,
        file_size_bytes: decoded.sizeBytes,
        image_width: decoded.width,
        image_height: decoded.height,
        sha256_hash: decoded.sha256,
        status: extracted.is_valid_penalty_screenshot ? 'valid' : 'rejected',
        rejection_reason: extracted.is_valid_penalty_screenshot ? null : extracted.rejection_reason,
        idempotency_key: idempotencyKey,
      });

      if (uploadInsertErr) {
        await logAnalysis(admin, {
          userId: user.id,
          stage: 'validation',
          status: 'error',
          latencyMs: Date.now() - startedAt,
          errorCode: 'UPLOAD_RECORD_FAILED',
          details: { message: uploadInsertErr.message },
        });
        return res.status(500).json({
          ok: false,
          error_code: 'DATABASE_ERROR',
          error: 'Database schema for Penalty Predictor may not be initialized yet. Run SUPABASE_PENALTY_SETUP.sql in Supabase.',
          charged: false,
          credits: profile.credits,
        });
      }

      // Record extracted data row
      const { data: extRow, error: extErr } = await admin
        .from('penalty_extracted_data')
        .insert({
          upload_id: uploadId,
          user_id: user.id,
          is_valid_penalty_screenshot: extracted.is_valid_penalty_screenshot,
          detected_mode: extracted.detected_mode,
          grid_detected: extracted.grid_detected,
          available_positions: extracted.available_positions,
          goalkeeper_position: extracted.goalkeeper_position,
          kick_number: gameMode === 'series' && seriesKick ? Number(seriesKick) : extracted.kick_number,
          other_signals: extracted.other_signals,
          extraction_confidence: extracted.extraction_confidence,
          analyzer_engine: extracted.analyzer_engine,
          raw_notes: extracted.raw_notes || extracted.rejection_reason || null,
        })
        .select('*')
        .single();

      if (extErr) {
        throw new Error(`Failed to persist extracted data: ${extErr.message}`);
      }
      extractedRow = extRow;

      // Reject invalid / non-Penalty screenshots with ZERO token deduction
      if (!extracted.is_valid_penalty_screenshot) {
        await logAnalysis(admin, {
          uploadId,
          userId: user.id,
          stage: 'vision_cv',
          status: 'rejected',
          latencyMs: cvLatency,
          errorCode: 'INVALID_SCREENSHOT',
          details: { reason: extracted.rejection_reason, signals: extracted.other_signals },
        });

        return res.status(422).json({
          ok: false,
          error_code: 'INVALID_SCREENSHOT',
          error:
            extracted.rejection_reason ||
            'Screenshot could not be verified as a clear 1win Penalty game screen. Please upload another screenshot.',
          charged: false,
          credits: profile.credits,
          extracted: extractedRow,
        });
      }

      await logAnalysis(admin, {
        uploadId,
        userId: user.id,
        stage: 'vision_cv',
        status: 'ok',
        latencyMs: cvLatency,
        details: {
          detected_mode: extracted.detected_mode,
          goalkeeper_position: extracted.goalkeeper_position,
          kick_number: extracted.kick_number,
          confidence: extracted.extraction_confidence,
        },
      });
    }

    // 5. Run separated Statistical Prediction Engine on the mode-specific historical dataset
    const engineStart = Date.now();
    const { data: historicalRecords, error: histErr } = await admin
      .from('penalty_historical_records')
      .select('game_mode, grid_row, grid_col, position_code, kick_number, goalkeeper_zone, scored')
      .eq('game_mode', gameMode)
      .order('created_at', { ascending: false })
      .limit(2000);

    if (histErr) {
      throw new Error(`Failed to load historical dataset: ${histErr.message}`);
    }

    const evaluation = evaluatePenaltyPrediction({
      gameMode,
      historicalRecords: historicalRecords || [],
      extractedData: extracted,
    });

    const engineLatency = Date.now() - engineStart;

    // Case A: Insufficient historical evidence -> store transparent record, charge 0 tokens
    if (evaluation.recommendation_status !== 'recommended') {
      const { data: savedPred } = await admin
        .from('penalty_predictions')
        .insert({
          upload_id: uploadId,
          extracted_id: extractedRow.id,
          user_id: user.id,
          game_mode: gameMode,
          recommendation_status: 'insufficient_evidence',
          recommended_row: null,
          recommended_col: null,
          recommended_position: null,
          estimated_score_rate: null,
          wilson_lower_bound: evaluation.wilson_lower_bound,
          sample_size: evaluation.sample_size,
          confidence_assessment: evaluation.confidence_assessment,
          explanation: evaluation.explanation,
          position_stats: evaluation.position_stats,
          tokens_charged: 0,
        })
        .select('*')
        .single();

      await logAnalysis(admin, {
        uploadId,
        userId: user.id,
        stage: 'prediction_engine',
        status: 'rejected',
        latencyMs: engineLatency,
        errorCode: 'INSUFFICIENT_EVIDENCE',
        details: { sampleSize: evaluation.sample_size, assessment: evaluation.confidence_assessment },
      });

      const signedUrl = await createSignedScreenshotUrl(admin, finalStoragePath);

      return res.status(200).json({
        ok: true,
        charged: false,
        credits: profile.credits,
        prediction: savedPred,
        extracted: extractedRow,
        screenshotUrl: signedUrl,
      });
    }

    // Case B: Valid evidence-based recommendation -> atomic server-side 1-token deduction + commit
    const billingStart = Date.now();
    const { data: rpcResult, error: rpcErr } = await admin.rpc('charge_and_store_penalty_prediction', {
      p_user_id: user.id,
      p_upload_id: uploadId,
      p_extracted_id: extractedRow.id,
      p_idempotency_key: idempotencyKey,
      p_game_mode: gameMode,
      p_recommended_row: evaluation.recommended_row,
      p_recommended_col: evaluation.recommended_col,
      p_recommended_position: evaluation.recommended_position,
      p_estimated_score_rate: evaluation.estimated_score_rate,
      p_wilson_lower_bound: evaluation.wilson_lower_bound,
      p_sample_size: evaluation.sample_size,
      p_confidence_assessment: evaluation.confidence_assessment,
      p_explanation: evaluation.explanation,
      p_position_stats: evaluation.position_stats,
    });

    if (rpcErr || !rpcResult?.ok) {
      const errCode = rpcResult?.error_code || 'BILLING_FAILED';
      await logAnalysis(admin, {
        uploadId,
        userId: user.id,
        stage: 'billing',
        status: 'error',
        latencyMs: Date.now() - billingStart,
        errorCode: errCode,
        details: { rpcError: rpcErr?.message || rpcResult?.error },
      });

      if (errCode === 'INSUFFICIENT_TOKENS') {
        return res.status(402).json({
          ok: false,
          error_code: 'INSUFFICIENT_TOKENS',
          error: 'Insufficient tokens. Please top up your PredictaCord wallet to continue.',
          credits: rpcResult?.credits ?? 0,
          charged: false,
        });
      }

      return res.status(500).json({
        ok: false,
        error_code: errCode,
        error: rpcResult?.error || rpcErr?.message || 'Could not complete token deduction.',
        charged: false,
      });
    }

    await logAnalysis(admin, {
      uploadId,
      userId: user.id,
      stage: 'billing',
      status: 'ok',
      latencyMs: Date.now() - billingStart,
      details: {
        tokenTxId: rpcResult.token_tx_id,
        predictionId: rpcResult.prediction_id,
        recommendedPosition: evaluation.recommended_position,
        idempotentReplay: Boolean(rpcResult.idempotent_replay),
      },
    });

    const [{ data: savedPrediction }, signedUrl] = await Promise.all([
      admin.from('penalty_predictions').select('*').eq('id', rpcResult.prediction_id).single(),
      createSignedScreenshotUrl(admin, finalStoragePath),
    ]);

    return res.status(200).json({
      ok: true,
      idempotentReplay: Boolean(rpcResult.idempotent_replay),
      charged: true,
      credits: rpcResult.credits,
      prediction: savedPrediction,
      extracted: extractedRow,
      screenshotUrl: signedUrl,
    });
  } catch (err) {
    console.error('[penalty-analyze] error:', err);
    return res.status(500).json({
      ok: false,
      error_code: 'INTERNAL_ERROR',
      error: err.message || 'An unexpected error occurred during screenshot analysis. No token was charged.',
      charged: false,
    });
  }
}
