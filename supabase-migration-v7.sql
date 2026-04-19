-- v7: direct_messages table for user-to-admin contact feature

CREATE TABLE IF NOT EXISTS direct_messages (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  message     TEXT        NOT NULL,
  is_read     BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_direct_messages_user_id    ON direct_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_direct_messages_created_at ON direct_messages(created_at DESC);

ALTER TABLE direct_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can insert own messages"
  ON direct_messages FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can read own messages"
  ON direct_messages FOR SELECT
  USING (auth.uid() = user_id);
