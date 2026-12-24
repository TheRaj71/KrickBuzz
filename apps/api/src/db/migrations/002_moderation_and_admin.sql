ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_chat_banned BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS chat_banned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS chat_banned_reason TEXT,
  ADD COLUMN IF NOT EXISTS chat_banned_by UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_banned ON users (is_chat_banned) WHERE is_chat_banned = TRUE;
CREATE INDEX IF NOT EXISTS idx_users_email_name ON users (email, name);

ALTER TABLE chat_messages
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_chat_active
  ON chat_messages (match_id, cycle, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS moderation_logs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id     TEXT REFERENCES matches(id) ON DELETE CASCADE,
  cycle        INT NOT NULL DEFAULT 1,
  user_id      UUID REFERENCES users(id) ON DELETE SET NULL,
  user_name    TEXT,
  user_email   TEXT,
  message_id   UUID,
  message_text TEXT,
  action       TEXT NOT NULL CHECK (action IN ('blocked', 'removed', 'banned', 'unbanned', 'promoted', 'demoted')),
  source       TEXT NOT NULL CHECK (source IN ('prefilter', 'jev', 'gemini_fallback', 'admin')),
  reason       TEXT NOT NULL,
  confidence   DOUBLE PRECISION,
  actor_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  metadata     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mod_logs_match ON moderation_logs (match_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mod_logs_user ON moderation_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mod_logs_action ON moderation_logs (action, created_at DESC);
