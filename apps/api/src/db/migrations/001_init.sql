CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT UNIQUE NOT NULL,
  name          TEXT NOT NULL,
  password_hash TEXT,
  avatar_url    TEXT,
  role          TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS oauth_accounts (
  provider         TEXT NOT NULL CHECK (provider IN ('google', 'github')),
  provider_user_id TEXT NOT NULL,
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (provider, provider_user_id)
);

CREATE TABLE IF NOT EXISTS matches (
  id                   TEXT PRIMARY KEY,
  title                TEXT NOT NULL,
  team_a               TEXT NOT NULL,
  team_b               TEXT NOT NULL,
  overs_limit          INT NOT NULL DEFAULT 10 CHECK (overs_limit BETWEEN 1 AND 50),
  status               TEXT NOT NULL DEFAULT 'live'
                       CHECK (status IN ('live', 'innings_break', 'completed')),
  cycle                INT NOT NULL DEFAULT 1,
  last_seq             INT NOT NULL DEFAULT 0,
  current_innings      INT NOT NULL DEFAULT 1 CHECK (current_innings IN (1, 2)),
  batting_team         TEXT NOT NULL,
  bowling_team         TEXT NOT NULL,
  innings1_runs        INT,
  innings1_wickets     INT,
  innings1_legal_balls INT,
  innings1_summary     JSONB,
  innings2_summary     JSONB,
  state_json           JSONB NOT NULL DEFAULT '{}'::jsonb,
  winner_text          TEXT,
  is_paused            BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS balls (
  id               BIGSERIAL PRIMARY KEY,
  match_id         TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  cycle            INT NOT NULL DEFAULT 1,
  seq              INT NOT NULL,
  innings          INT NOT NULL CHECK (innings IN (1, 2)),
  over_num         INT NOT NULL CHECK (over_num >= 1),
  ball_in_over     INT NOT NULL CHECK (ball_in_over >= 0),
  over_label       TEXT NOT NULL,
  is_legal         BOOLEAN NOT NULL,
  runs_batter      INT NOT NULL DEFAULT 0,
  runs_extras      INT NOT NULL DEFAULT 0,
  extra_type       TEXT CHECK (extra_type IN ('wide', 'no_ball', 'bye', 'leg_bye')),
  total_runs       INT NOT NULL DEFAULT 0,
  is_wicket        BOOLEAN NOT NULL DEFAULT FALSE,
  wicket_kind      TEXT CHECK (wicket_kind IN ('bowled', 'caught', 'lbw', 'run_out', 'stumped')),
  dismissed_batter TEXT,
  striker          TEXT NOT NULL,
  non_striker      TEXT NOT NULL,
  bowler           TEXT NOT NULL,
  commentary       TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, cycle, seq)
);

CREATE INDEX IF NOT EXISTS idx_balls_lookup
  ON balls (match_id, cycle, innings, over_num, seq);

CREATE INDEX IF NOT EXISTS idx_balls_replay
  ON balls (match_id, cycle, seq ASC);

CREATE TABLE IF NOT EXISTS predictions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id       TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  cycle          INT NOT NULL DEFAULT 1,
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  innings        INT NOT NULL CHECK (innings IN (1, 2)),
  over_num       INT NOT NULL CHECK (over_num >= 1),
  bucket         TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  actual_runs    INT,
  actual_bucket  TEXT,
  points_awarded INT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, cycle, user_id, innings, over_num)
);

CREATE INDEX IF NOT EXISTS idx_predictions_unscored
  ON predictions (match_id, cycle, innings, over_num)
  WHERE points_awarded IS NULL;

CREATE INDEX IF NOT EXISTS idx_predictions_board
  ON predictions (match_id, cycle, user_id);

CREATE TABLE IF NOT EXISTS chat_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id   TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  cycle      INT NOT NULL DEFAULT 1,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name  TEXT NOT NULL,
  text       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_recent
  ON chat_messages (match_id, cycle, created_at DESC);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  endpoint   TEXT UNIQUE NOT NULL,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
