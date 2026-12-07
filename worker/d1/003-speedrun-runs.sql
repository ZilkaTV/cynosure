-- Every speedrun game the engine check looked at, one row per game (not only the best one of a member).
-- cyn_speedruns (the board) is derived from this table: fastest run = the time, highest land share at 3:00 = "Tiles @ 3:00".
-- metric_version says how the numbers were measured (see SPEEDRUN_METRIC_VERSION in src/lib/replaySimCore.ts), so a run measured an
-- older way can be found and measured again by scripts/recompute-speedruns.mjs.
-- Run once:  npx wrangler d1 execute cynosure --remote --file worker/d1/003-speedrun-runs.sql
CREATE TABLE IF NOT EXISTS cyn_speedrun_runs (
  game_id TEXT PRIMARY KEY,
  openfront_id TEXT NOT NULL,
  seconds INTEGER NOT NULL,
  tiles3min_percent REAL,
  spawn_seconds REAL,
  metric_version INTEGER NOT NULL DEFAULT 2,
  checked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS cyn_speedrun_runs_member ON cyn_speedrun_runs (openfront_id);
