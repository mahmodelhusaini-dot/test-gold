-- ============================================================
-- Golden Stake  — Migration v3
-- Adds 'completed' to transaction status + 'reward' to type
-- Run this ONCE in your Supabase SQL Editor
-- ============================================================

-- 1. Drop the old status check constraint
ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS transactions_status_check;

-- 2. Re-add it with 'completed' included
ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_status_check
  CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'completed'));

-- 3. Drop the old type check constraint
ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS transactions_type_check;

-- 4. Re-add it with 'reward' included
ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_type_check
  CHECK (type IN ('deposit', 'withdrawal', 'stake', 'profit', 'commission', 'reward'));

-- Verify
SELECT conname, pg_get_constraintdef(oid)
FROM   pg_constraint
WHERE  conrelid = 'public.transactions'::regclass
  AND  contype  = 'c';
