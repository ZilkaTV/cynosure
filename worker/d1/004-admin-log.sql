-- The admin log (worker/adminLog.js, page /admin-log): who changed, created or deleted what. Only the Worker writes it; admins read it.
-- Run once:  npx.cmd wrangler d1 execute cynosure --remote --file worker/d1/004-admin-log.sql
CREATE TABLE IF NOT EXISTS cyn_admin_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor_user_id TEXT NOT NULL,
  actor_openfront_id TEXT,
  actor_name TEXT,
  action TEXT NOT NULL,
  area TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  details TEXT
);
CREATE INDEX IF NOT EXISTS cyn_admin_log_at ON cyn_admin_log (at);
