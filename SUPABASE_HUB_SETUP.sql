-- FlipCord Hub Unified Database Setup
-- Run once in Supabase SQL Editor (Project: deeulynxejecrdbkbcjs)
-- Adds:
--   1. Atomic `consume_credits(p_amount)` RPC for safe multi-token deductions (CoinFlip 1 tk, Mines 1..7 tk)
--   2. `rounds` table for Mines Predictor Bayesian historical frequency weighting
--   3. `site_settings` table for global multi-device Maintenance Mode
--   4. `support_tickets` table for HelpDesk Support Tickets

-- =========================================================================
-- 1. ATOMIC MULTI-CREDIT DEDUCTION RPC
-- =========================================================================
CREATE OR REPLACE FUNCTION public.consume_credits(p_amount INTEGER DEFAULT 1)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_new_credits INTEGER;
  v_current_credits INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Not authenticated');
  END IF;

  IF p_amount IS NULL OR p_amount < 1 OR p_amount > 25 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid token amount');
  END IF;

  UPDATE public.profiles
  SET credits = credits - p_amount,
      updated_at = now()
  WHERE id = v_uid
    AND credits >= p_amount
  RETURNING credits INTO v_new_credits;

  IF FOUND THEN
    RETURN jsonb_build_object('ok', true, 'credits', v_new_credits);
  END IF;

  SELECT credits INTO v_current_credits
  FROM public.profiles
  WHERE id = v_uid;

  RETURN jsonb_build_object('ok', false, 'credits', COALESCE(v_current_credits, 0));
END;
$$;

REVOKE ALL ON FUNCTION public.consume_credits(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_credits(INTEGER) TO authenticated;

-- =========================================================================
-- 2. MINES PREDICTOR HISTORICAL ROUNDS TABLE
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.rounds (
  id BIGSERIAL PRIMARY KEY,
  mines_count INTEGER NOT NULL DEFAULT 3,
  grid_data TEXT NOT NULL,
  outcome TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rounds_timestamp_desc ON public.rounds (timestamp DESC);

ALTER TABLE public.rounds ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read mines rounds" ON public.rounds;
CREATE POLICY "Authenticated users can read mines rounds"
  ON public.rounds FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can manage mines rounds" ON public.rounds;
CREATE POLICY "Admins can manage mines rounds"
  ON public.rounds FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );

-- =========================================================================
-- 3. GLOBAL MAINTENANCE MODE SETTINGS
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.site_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read site settings" ON public.site_settings;
CREATE POLICY "Anyone can read site settings"
  ON public.site_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can write site settings" ON public.site_settings;
CREATE POLICY "Admins can write site settings"
  ON public.site_settings FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );

-- =========================================================================
-- 4. HELPDESK SUPPORT TICKETS
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email TEXT,
  category TEXT NOT NULL DEFAULT 'General',
  message TEXT NOT NULL,
  reference_id TEXT,
  phone_number TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can submit support tickets" ON public.support_tickets;
CREATE POLICY "Anyone can submit support tickets"
  ON public.support_tickets FOR INSERT
  TO anon, authenticated
  WITH CHECK (char_length(trim(message)) > 0);

DROP POLICY IF EXISTS "Admins can view and update support tickets" ON public.support_tickets;
CREATE POLICY "Admins can view and update support tickets"
  ON public.support_tickets FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );

-- =========================================================================
-- 5. PROMOTE PRIMARY ADMIN ACCOUNT (0204104033)
-- =========================================================================
UPDATE public.profiles
SET is_admin = true
WHERE email = 'p_0204104033@coinflip.app';
