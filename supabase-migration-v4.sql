-- ============================================================
-- Golden Stake  — Migration v4
-- Adds referral_commission_rate to system_settings
-- Run this ONCE in your Supabase SQL Editor
-- ============================================================

ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS referral_commission_rate numeric NOT NULL DEFAULT 10;

-- Verify
SELECT referral_commission_rate FROM public.system_settings LIMIT 1;
