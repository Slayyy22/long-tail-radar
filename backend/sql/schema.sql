-- Tokens a phone asked Guard to watch.
CREATE TABLE IF NOT EXISTS watches (
  id TEXT PRIMARY KEY,
  push_token TEXT NOT NULL,
  owner TEXT,                 -- the wallet that bought (optional, shown in the app)
  mint TEXT NOT NULL,
  symbol TEXT NOT NULL,
  pool TEXT,                  -- most liquid pool, refreshed by the watcher
  dev TEXT,                   -- creator wallet from CoinGecko token info
  baseline_reserve REAL,      -- pool liquidity (USD) at the depth high-water mark
  baseline_depth REAL,        -- pool depth (liquidity with price moves taken out) high-water mark
  start_reserve REAL,         -- pool liquidity (USD) when Guard was turned on
  last_trade_ts INTEGER NOT NULL DEFAULT 0,
  cooldowns TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  last_check INTEGER,
  info_at INTEGER,            -- when token info (creator wallet) was last read
  active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS watches_active ON watches (active, last_check);
CREATE UNIQUE INDEX IF NOT EXISTS watches_token_mint ON watches (push_token, mint);

-- Every alert raised, whether or not the push arrived.
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  watch_id TEXT NOT NULL,
  mint TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  data TEXT NOT NULL,
  ts INTEGER NOT NULL,
  push_status TEXT
);
CREATE INDEX IF NOT EXISTS alerts_watch ON alerts (watch_id, ts);
