// The speedrun board is DERIVED from every run the engine check has looked at (table cyn_speedrun_runs, one row per game):
//   time          = the fastest run of the member
//   Tiles @ 3:00  = the highest land share at 3:00 of match clock over all runs measured with the current metric
// Shared by scripts/verify-speedruns.mjs (a new submission) and scripts/recompute-speedruns.mjs (measure everything again).
// Until worker/d1/003-speedrun-runs.sql has been run on the database the runs table does not exist: saveRun() then returns
// false and the callers fall back to the old single-row behaviour (nothing breaks, nothing is lost).

/** Current way of measuring (src/lib/replaySimCore.ts SPEEDRUN_METRIC_VERSION). Runs below it are measured again by the recompute job. */
export const MIN_METRIC_VERSION = 2

/** Stores/updates one run. Returns false when the runs table does not exist (yet). */
export async function saveRun(db, run) {
  const { error } = await db.from('cyn_speedrun_runs').upsert(
    {
      game_id: run.game_id,
      openfront_id: run.openfront_id,
      seconds: run.seconds,
      tiles3min_percent: run.tiles3min_percent,
      spawn_seconds: run.spawn_seconds,
      metric_version: run.metric_version,
      checked_at: new Date().toISOString(),
    },
    { onConflict: 'game_id' },
  )
  if (error) {
    if (/no such table|cyn_speedrun_runs/i.test(String(error.message ?? error))) return false
    throw error
  }
  return true
}

/** All runs of a member (empty when there is no table or no run). */
export async function memberRuns(db, openfrontId) {
  const { data, error } = await db.from('cyn_speedrun_runs').select('game_id, seconds, tiles3min_percent, metric_version').eq('openfront_id', openfrontId)
  return error ? [] : (data ?? [])
}

/**
 * The board row of a member from their runs. `current` = the row on the board now (its game may not be in the runs table yet, so it
 * competes for the fastest time as well, but its stored land share is NOT used: it may have been measured with an old metric).
 */
export function boardFromRuns(runs, current) {
  const candidates = [...runs.map((r) => ({ game_id: r.game_id, seconds: r.seconds }))]
  if (current && !candidates.some((c) => c.game_id === current.game_id)) candidates.push({ game_id: current.game_id, seconds: current.seconds })
  if (candidates.length === 0) return null
  const fastest = candidates.reduce((b, c) => (c.seconds < b.seconds ? c : b))
  const tiles = runs.filter((r) => r.tiles3min_percent != null && (r.metric_version ?? 1) >= MIN_METRIC_VERSION).map((r) => r.tiles3min_percent)
  return { game_id: fastest.game_id, seconds: fastest.seconds, tiles3min_percent: tiles.length ? Math.max(...tiles) : null }
}
