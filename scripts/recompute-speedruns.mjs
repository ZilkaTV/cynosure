#!/usr/bin/env node
// Measures every speedrun again with the CURRENT metric (SPEEDRUN_METRIC_VERSION in src/lib/replaySimCore.ts) and rebuilds the board from the runs:
//   - the game on every board row, and every run in cyn_speedrun_runs measured with an older metric, is replayed (one fresh process per game);
//   - time = the engine's own win check, "Tiles @ 3:00" = land share 180 s of MATCH clock after the player's spawn (not a fixed tick);
//   - each run is stored (cyn_speedrun_runs, one row per game) and the member's board row is derived from all their runs
//     (fastest time, highest share), see scripts/lib/speedrunBoard.mjs.
// Safe to re-run: runs that are already measured the current way are skipped. `--dry` only prints what would change. `--all` measures every run again.
// Run via the manual workflow .github/workflows/recompute-speedruns.yml (needs HOT_API_SECRET: members can only change their own row through the site).
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { usersDb, usersDbEnabled } from './lib/usersdb.mjs'
import { MIN_METRIC_VERSION, boardFromRuns, memberRuns, saveRun } from './lib/speedrunBoard.mjs'

const execFileAsync = promisify(execFile)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DRY = process.argv.includes('--dry')
const ALL = process.argv.includes('--all')
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36'
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
const pct = (v) => (v == null ? '-' : `${v.toFixed(1)}%`)

async function fetchRecord(gameId) {
  for (const base of ['https://api.openfront.io', 'https://cynclan.com/api/of']) {
    const res = await fetch(`${base}/public/game/${gameId}?turns=false`, { headers: { Accept: 'application/json', 'User-Agent': UA } }).catch(() => null)
    if (res?.ok) return (await res.json()).info ?? null
  }
  return null
}

async function replay(gameId) {
  try {
    const { stdout } = await execFileAsync(process.execPath, [path.join(__dirname, 'speedrun-replay-one.mjs'), gameId], { maxBuffer: 200 * 1024 * 1024, timeout: 10 * 60_000, env: process.env })
    const line = stdout.split(/\r?\n/).reverse().find((l) => l.startsWith('RESULT:'))
    return line ? JSON.parse(line.slice('RESULT:'.length)) : null
  } catch (err) {
    console.error(`  ${gameId}: replay process failed: ${String(err.message ?? err).split(/\r?\n/)[0].slice(0, 160)}`)
    return null
  }
}

async function main() {
  if (!usersDbEnabled()) throw new Error('HOT_API_SECRET missing')
  const { data: board, error } = await usersDb.from('cyn_speedruns').select('openfront_id, game_id, seconds, tiles3min_percent')
  if (error) throw error
  const { data: runRows, error: runsErr } = await usersDb.from('cyn_speedrun_runs').select('game_id, openfront_id, seconds, tiles3min_percent, metric_version')
  const haveRunsTable = !runsErr
  if (!haveRunsTable) console.log('NOTE: table cyn_speedrun_runs does not exist yet (worker/d1/003-speedrun-runs.sql) - only the board rows are re-measured.')

  // the games to measure: every board game plus every stored run of an older metric
  const todo = new Map() // game_id -> member
  for (const r of board) if (ALL || !(runRows ?? []).some((x) => x.game_id === r.game_id && (x.metric_version ?? 1) >= MIN_METRIC_VERSION)) todo.set(r.game_id, r.openfront_id)
  for (const r of runRows ?? []) if (ALL || (r.metric_version ?? 1) < MIN_METRIC_VERSION) todo.set(r.game_id, r.openfront_id)
  console.log(`${board.length} board rows, ${runRows?.length ?? 0} stored runs, ${todo.size} game(s) to measure${DRY ? ' (dry run)' : ''}`)

  let measured = 0
  let failed = 0
  const touched = new Set()
  for (const [gameId, memberId] of todo) {
    const info = await fetchRecord(gameId)
    const winner = info?.players?.find((p) => p.clientID === info.winner?.[1])
    if (!winner || winner.publicID !== memberId) {
      console.log(`${memberId} ${gameId}: record unreadable or the winner is not the member - kept as it is`)
      failed++
      continue
    }
    const out = await replay(gameId)
    if (!out || out.error || out.winSeconds == null) {
      console.log(`${memberId} ${gameId}: not replayable (${out?.error ?? 'no winner found'}) - kept as it is`)
      failed++
      continue
    }
    const seconds = Math.floor(out.winSeconds)
    const tiles = out.tilePercentByClientId?.[winner.clientID] ?? null
    const old = (runRows ?? []).find((x) => x.game_id === gameId) ?? board.find((x) => x.game_id === gameId)
    console.log(`${memberId} ${gameId}: ${old ? `${fmt(old.seconds)} ${pct(old.tiles3min_percent)}` : 'new'} -> ${fmt(seconds)} ${pct(tiles)} (spawned after ${out.spawnTick != null ? (out.spawnTick / 10).toFixed(1) : '?'} s)`)
    measured++
    touched.add(memberId)
    if (DRY) continue
    if (!haveRunsTable) {
      // no runs table yet: correct the board row itself (its game is the only one that can be measured)
      const { error: upErr } = await usersDb.from('cyn_speedruns').update({ seconds, tiles3min_percent: tiles }).eq('openfront_id', memberId).eq('game_id', gameId)
      if (upErr) throw upErr
      continue
    }
    await saveRun(usersDb, { game_id: gameId, openfront_id: memberId, seconds, tiles3min_percent: tiles, spawn_seconds: out.spawnTick != null ? out.spawnTick / 10 : null, metric_version: out.metricVersion ?? 2 })
  }

  // rebuild the board row of every touched member from their runs
  let changed = 0
  if (!DRY && haveRunsTable) {
    for (const memberId of touched) {
      const row = board.find((b) => b.openfront_id === memberId)
      const next = boardFromRuns(await memberRuns(usersDb, memberId), null)
      if (!next) continue
      if (row && row.game_id === next.game_id && row.seconds === next.seconds && row.tiles3min_percent === next.tiles3min_percent) continue
      const { error: upErr } = await usersDb.from('cyn_speedruns').update({ game_id: next.game_id, seconds: next.seconds, tiles3min_percent: next.tiles3min_percent }).eq('openfront_id', memberId)
      if (upErr) throw upErr
      console.log(`board ${memberId}: ${row ? `${fmt(row.seconds)} ${pct(row.tiles3min_percent)}` : 'new'} -> ${fmt(next.seconds)} ${pct(next.tiles3min_percent)}`)
      changed++
    }
  }
  console.log(JSON.stringify({ games: todo.size, measured, failed, boardChanged: changed }))
}

main().catch((e) => {
  console.error('recompute-speedruns failed:', e)
  process.exitCode = 1
})
