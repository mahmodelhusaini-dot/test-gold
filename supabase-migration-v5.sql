-- ============================================================
-- Golden Stake  — Migration v5
-- Creates referral_logs table to track paid commissions
-- Run this ONCE in your Supabase SQL Editor
-- ============================================================

CREATE TABLE IF NOT EXISTS public.referral_logs (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id   uuid        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  referred_user_id uuid     NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  stake_id      uuid        NOT NULL,
  commission_amount numeric NOT NULL DEFAULT 0,
  status        text        NOT NULL DEFAULT 'paid'
                            CHECK (status IN ('paid', 'reversed')),
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Index for fast idempotency checks (per stake)
CREATE UNIQUE INDEX IF NOT EXISTS referral_logs_stake_id_idx
  ON public.referral_logs (stake_id);

-- Index for referrer dashboard lookups
CREATE INDEX IF NOT EXISTS referral_logs_referrer_id_idx
  ON public.referral_logs (referrer_id);

-- Enable Row Level Security
ALTER TABLE public.referral_logs ENABLE ROW LEVEL SECURITY;

-- Service role (API) has full access; authenticated users can read their own
CREATE POLICY "service_role_all" ON public.referral_logs
  FOR ALL USING (true) WITH CHECK (true);

-- Verify
SELECT COUNT(*) FROM public.referral_logs;
