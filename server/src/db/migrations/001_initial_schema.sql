-- Milestone 9: Initial PostgreSQL Schema for Player Accounts, Progression, Reward History & Refresh Sessions
-- Non-destructive, idempotent initialization.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  email_normalized TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  username_normalized TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_players_email_norm ON players (email_normalized);
CREATE INDEX IF NOT EXISTS idx_players_username_norm ON players (username_normalized);

CREATE TABLE IF NOT EXISTS player_progression (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
  races_completed INTEGER NOT NULL DEFAULT 0 CHECK (races_completed >= 0),
  wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  losses INTEGER NOT NULL DEFAULT 0 CHECK (losses >= 0),
  best_race_time_ms INTEGER NOT NULL DEFAULT 0 CHECK (best_race_time_ms >= 0),
  total_distance BIGINT NOT NULL DEFAULT 0 CHECK (total_distance >= 0),
  unlocked_ships TEXT[] NOT NULL DEFAULT ARRAY['interceptor'],
  selected_ship_id TEXT NOT NULL DEFAULT 'interceptor',
  daily_mission_date TEXT NOT NULL,
  last_mission_reset_ts BIGINT NOT NULL,
  missions JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reward_transactions (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  race_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_reward_tx_player_race_reason UNIQUE (player_id, race_id, reason)
);

CREATE INDEX IF NOT EXISTS idx_reward_tx_player ON reward_transactions (player_id, created_at DESC);

CREATE TABLE IF NOT EXISTS refresh_sessions (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refresh_sessions_player ON refresh_sessions (player_id);
CREATE INDEX IF NOT EXISTS idx_refresh_sessions_hash ON refresh_sessions (token_hash);
