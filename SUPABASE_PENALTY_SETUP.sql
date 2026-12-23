-- =========================================================================
-- PredictaCord Penalty Screenshot Predictor — Supabase Setup SQL
-- Run once in Supabase SQL Editor (Project: deeulynxejecrdbkbcjs)
-- Safe to re-run (uses IF NOT EXISTS / CREATE OR REPLACE / DROP POLICY IF EXISTS)
-- Does NOT modify or break existing profiles, momo_transactions, rounds,
-- site_settings, or support_tickets tables.
-- =========================================================================

-- 1. UNIFIED TOKEN DEDUCTION LEDGER
CREATE TABLE IF NOT EXISTS public.token_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount <> 0),
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  feature_name TEXT NOT NULL,
  description TEXT NOT NULL,
  reference_id UUID,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_token_transactions_user_created
  ON public.token_transactions (user_id, created_at DESC);

ALTER TABLE public.token_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own token transactions" ON public.token_transactions;
CREATE POLICY "Users can view own token transactions"
  ON public.token_transactions FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (select auth.uid()) AND p.is_admin = true)
  );

-- 2. HISTORICAL PENALTY DATASET (Separate pathways for single_shot & series)
CREATE TABLE IF NOT EXISTS public.penalty_historical_records (
  id BIGSERIAL PRIMARY KEY,
  game_mode TEXT NOT NULL CHECK (game_mode IN ('single_shot', 'series')),
  grid_row SMALLINT NOT NULL CHECK (grid_row BETWEEN 1 AND 3),
  grid_col SMALLINT NOT NULL CHECK (grid_col BETWEEN 1 AND 5),
  position_code TEXT NOT NULL,
  kick_number SMALLINT CHECK (kick_number IS NULL OR kick_number BETWEEN 1 AND 10),
  goalkeeper_zone TEXT,
  scored BOOLEAN NOT NULL,
  source TEXT NOT NULL DEFAULT 'admin_dataset',
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_penalty_hist_mode_pos
  ON public.penalty_historical_records (game_mode, grid_row, grid_col);

CREATE INDEX IF NOT EXISTS idx_penalty_hist_mode_created
  ON public.penalty_historical_records (game_mode, created_at DESC);

ALTER TABLE public.penalty_historical_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage penalty historical records" ON public.penalty_historical_records;
CREATE POLICY "Admins can manage penalty historical records"
  ON public.penalty_historical_records FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (select auth.uid()) AND p.is_admin = true)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (select auth.uid()) AND p.is_admin = true)
  );

-- 3. SCREENSHOT UPLOADS
CREATE TABLE IF NOT EXISTS public.penalty_screenshot_uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_mode TEXT NOT NULL CHECK (game_mode IN ('single_shot', 'series')),
  storage_path TEXT,
  file_mime TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0),
  image_width INTEGER,
  image_height INTEGER,
  sha256_hash TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'valid', 'rejected', 'failed')),
  rejection_reason TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_penalty_uploads_user_created
  ON public.penalty_screenshot_uploads (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_penalty_uploads_status_created
  ON public.penalty_screenshot_uploads (status, created_at DESC);

ALTER TABLE public.penalty_screenshot_uploads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users and admins can view penalty uploads" ON public.penalty_screenshot_uploads;
CREATE POLICY "Users and admins can view penalty uploads"
  ON public.penalty_screenshot_uploads FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (select auth.uid()) AND p.is_admin = true)
  );

-- 4. EXTRACTED SCREENSHOT DATA
CREATE TABLE IF NOT EXISTS public.penalty_extracted_data (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  upload_id UUID NOT NULL UNIQUE REFERENCES public.penalty_screenshot_uploads(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_valid_penalty_screenshot BOOLEAN NOT NULL DEFAULT false,
  detected_mode TEXT CHECK (detected_mode IS NULL OR detected_mode IN ('single_shot', 'series')),
  grid_detected BOOLEAN NOT NULL DEFAULT false,
  available_positions JSONB NOT NULL DEFAULT '[]'::jsonb,
  goalkeeper_position TEXT,
  kick_number SMALLINT,
  other_signals JSONB NOT NULL DEFAULT '{}'::jsonb,
  extraction_confidence NUMERIC(5, 4) NOT NULL DEFAULT 0,
  analyzer_engine TEXT NOT NULL DEFAULT 'cv_local_v1',
  raw_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_penalty_extracted_user_created
  ON public.penalty_extracted_data (user_id, created_at DESC);

ALTER TABLE public.penalty_extracted_data ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users and admins can view penalty extracted data" ON public.penalty_extracted_data;
CREATE POLICY "Users and admins can view penalty extracted data"
  ON public.penalty_extracted_data FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (select auth.uid()) AND p.is_admin = true)
  );

-- 5. PENALTY PREDICTIONS & HISTORY
CREATE TABLE IF NOT EXISTS public.penalty_predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  upload_id UUID NOT NULL UNIQUE REFERENCES public.penalty_screenshot_uploads(id) ON DELETE CASCADE,
  extracted_id UUID NOT NULL REFERENCES public.penalty_extracted_data(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_mode TEXT NOT NULL CHECK (game_mode IN ('single_shot', 'series')),
  recommendation_status TEXT NOT NULL CHECK (recommendation_status IN ('recommended', 'insufficient_evidence')),
  recommended_row SMALLINT CHECK (recommended_row IS NULL OR recommended_row BETWEEN 1 AND 3),
  recommended_col SMALLINT CHECK (recommended_col IS NULL OR recommended_col BETWEEN 1 AND 5),
  recommended_position TEXT,
  estimated_score_rate NUMERIC(6, 4),
  wilson_lower_bound NUMERIC(6, 4),
  sample_size INTEGER NOT NULL DEFAULT 0,
  confidence_assessment TEXT NOT NULL,
  explanation TEXT NOT NULL,
  position_stats JSONB NOT NULL DEFAULT '[]'::jsonb,
  tokens_charged INTEGER NOT NULL DEFAULT 0 CHECK (tokens_charged IN (0, 1)),
  token_tx_id UUID REFERENCES public.token_transactions(id) ON DELETE SET NULL,
  actual_outcome TEXT CHECK (actual_outcome IS NULL OR actual_outcome IN ('scored', 'saved', 'missed')),
  outcome_recorded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_penalty_predictions_user_created
  ON public.penalty_predictions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_penalty_predictions_mode_created
  ON public.penalty_predictions (game_mode, created_at DESC);

ALTER TABLE public.penalty_predictions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users and admins can view penalty predictions" ON public.penalty_predictions;
CREATE POLICY "Users and admins can view penalty predictions"
  ON public.penalty_predictions FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (select auth.uid()) AND p.is_admin = true)
  );

-- 6. ANALYSIS LOGS (Validation, CV, Engine, Billing monitoring)
CREATE TABLE IF NOT EXISTS public.penalty_analysis_logs (
  id BIGSERIAL PRIMARY KEY,
  upload_id UUID REFERENCES public.penalty_screenshot_uploads(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  stage TEXT NOT NULL CHECK (stage IN ('validation', 'vision_cv', 'prediction_engine', 'billing')),
  status TEXT NOT NULL CHECK (status IN ('ok', 'rejected', 'error')),
  latency_ms INTEGER,
  error_code TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_penalty_logs_created
  ON public.penalty_analysis_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_penalty_logs_status_created
  ON public.penalty_analysis_logs (status, created_at DESC);

ALTER TABLE public.penalty_analysis_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view penalty analysis logs" ON public.penalty_analysis_logs;
CREATE POLICY "Admins can view penalty analysis logs"
  ON public.penalty_analysis_logs FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (select auth.uid()) AND p.is_admin = true)
  );

-- 7. PRIVATE STORAGE BUCKET FOR SCREENSHOTS
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'penalty-screenshots',
  'penalty-screenshots',
  false,
  5242880,
  ARRAY['image/png', 'image/jpeg']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/png', 'image/jpeg'];

DROP POLICY IF EXISTS "Users can read own penalty screenshots" ON storage.objects;
CREATE POLICY "Users can read own penalty screenshots"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'penalty-screenshots'
    AND (
      (storage.foldername(name))[1] = (select auth.uid())::text
      OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (select auth.uid()) AND p.is_admin = true)
    )
  );

-- 8. SERVER-ONLY ATOMIC IDEMPOTENT CHARGE + PREDICTION COMMIT RPC
CREATE OR REPLACE FUNCTION public.charge_and_store_penalty_prediction(
  p_user_id UUID,
  p_upload_id UUID,
  p_extracted_id UUID,
  p_idempotency_key TEXT,
  p_game_mode TEXT,
  p_recommended_row SMALLINT,
  p_recommended_col SMALLINT,
  p_recommended_position TEXT,
  p_estimated_score_rate NUMERIC,
  p_wilson_lower_bound NUMERIC,
  p_sample_size INTEGER,
  p_confidence_assessment TEXT,
  p_explanation TEXT,
  p_position_stats JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_tx public.token_transactions%ROWTYPE;
  v_existing_pred public.penalty_predictions%ROWTYPE;
  v_current_credits INTEGER;
  v_new_credits INTEGER;
  v_tx_id UUID;
  v_pred_id UUID;
BEGIN
  IF p_user_id IS NULL OR p_upload_id IS NULL OR p_extracted_id IS NULL OR p_idempotency_key IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_PARAMS', 'error', 'Missing required parameters');
  END IF;

  -- Idempotency check: if already billed, return existing result with zero duplicate charge
  SELECT * INTO v_existing_tx
  FROM public.token_transactions
  WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    SELECT * INTO v_existing_pred
    FROM public.penalty_predictions
    WHERE token_tx_id = v_existing_tx.id
    LIMIT 1;

    RETURN jsonb_build_object(
      'ok', true,
      'idempotent_replay', true,
      'credits', v_existing_tx.balance_after,
      'token_tx_id', v_existing_tx.id,
      'prediction_id', v_existing_pred.id
    );
  END IF;

  -- Lock user profile row to prevent concurrent double deductions
  SELECT credits INTO v_current_credits
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'PROFILE_NOT_FOUND', 'error', 'User profile not found');
  END IF;

  IF v_current_credits < 1 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error_code', 'INSUFFICIENT_TOKENS',
      'error', 'Insufficient tokens',
      'credits', v_current_credits
    );
  END IF;

  v_new_credits := v_current_credits - 1;

  UPDATE public.profiles
  SET credits = v_new_credits,
      updated_at = now()
  WHERE id = p_user_id;

  INSERT INTO public.token_transactions (
    user_id,
    amount,
    balance_after,
    feature_name,
    description,
    reference_id,
    idempotency_key
  )
  VALUES (
    p_user_id,
    -1,
    v_new_credits,
    'Penalty Screenshot Predictor',
    'Penalty Screenshot Predictor (' || CASE WHEN p_game_mode = 'series' THEN 'Series' ELSE 'Single Shot' END || ' · ' || COALESCE(p_recommended_position, 'Analysis') || ')',
    p_upload_id,
    p_idempotency_key
  )
  RETURNING id INTO v_tx_id;

  INSERT INTO public.penalty_predictions (
    upload_id,
    extracted_id,
    user_id,
    game_mode,
    recommendation_status,
    recommended_row,
    recommended_col,
    recommended_position,
    estimated_score_rate,
    wilson_lower_bound,
    sample_size,
    confidence_assessment,
    explanation,
    position_stats,
    tokens_charged,
    token_tx_id
  )
  VALUES (
    p_upload_id,
    p_extracted_id,
    p_user_id,
    p_game_mode,
    'recommended',
    p_recommended_row,
    p_recommended_col,
    p_recommended_position,
    p_estimated_score_rate,
    p_wilson_lower_bound,
    p_sample_size,
    p_confidence_assessment,
    p_explanation,
    COALESCE(p_position_stats, '[]'::jsonb),
    1,
    v_tx_id
  )
  RETURNING id INTO v_pred_id;

  RETURN jsonb_build_object(
    'ok', true,
    'idempotent_replay', false,
    'credits', v_new_credits,
    'token_tx_id', v_tx_id,
    'prediction_id', v_pred_id
  );
END;
$$;

-- Strictly server-side only: revoke from PUBLIC, anon, and authenticated
REVOKE ALL ON FUNCTION public.charge_and_store_penalty_prediction(
  UUID, UUID, UUID, TEXT, TEXT, SMALLINT, SMALLINT, TEXT, NUMERIC, NUMERIC, INTEGER, TEXT, TEXT, JSONB
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.charge_and_store_penalty_prediction(
  UUID, UUID, UUID, TEXT, TEXT, SMALLINT, SMALLINT, TEXT, NUMERIC, NUMERIC, INTEGER, TEXT, TEXT, JSONB
) TO service_role;
