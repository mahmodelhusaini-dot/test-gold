-- ============================================================
-- Migration v6: Deposit proof image + instruction image URL
-- Run once in Supabase SQL Editor
-- ============================================================

-- 1. Add proof_image_url column to transactions table
--    Stores the Supabase Storage public URL of the uploaded screenshot.
ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS proof_image_url TEXT;

-- 2. Add deposit_instruction_image column to system_settings
--    Admin sets a URL for the image shown above the USDT address in
--    the Manual Deposit screen.
ALTER TABLE system_settings
  ADD COLUMN IF NOT EXISTS deposit_instruction_image TEXT;

-- 3. Create Supabase Storage bucket for deposit proof images (run manually):
--    In Supabase dashboard → Storage → New bucket:
--      Name: deposit-proofs
--      Public: YES
--    Then add the following RLS policy on the bucket objects:
--      Policy name: "Allow authenticated uploads"
--      FOR INSERT TO authenticated USING (true)
--    And another policy:
--      Policy name: "Allow public reads"
--      FOR SELECT TO public USING (true)
