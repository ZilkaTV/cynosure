#!/usr/bin/env node
// The ONLY writer of cyn_speedruns. Takes the submissions the Worker accepted (blob "speedrun-pending", see
// worker/speedrun.js), replays every game with the vendored engine and puts a run on the board only with the time the
// engine's own win check gives - a run on the board is therefore always verified.
//
// Per submission: the record is read from OpenFront again (the winner has to be the member's own account), the game is
// replayed in a fresh process (scripts/speedrun-replay-one.mjs), the time is floor(winSeconds), the land share at 3:00 is
// the winner's. A replay that cannot be run (engine version, fetch problems) is tried three times and then refused with a
// reason the member can read on the Speedrun page.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { hotEnabled, hotGetBlob, hotPutBlob } from './lib/hotstore.mjs'
import { usersDb } from './lib/usersdb.mjs'
import { checkGameSpeed } from '../worker/speedCheck.mjs'
import { boardFromRuns, memberRuns, saveRun } from './lib/speedrunBoard.mjs'

const execFileAsync = promisify(execFile)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const QUEUE_KEY = 'speedrun-pending'
const MAX_PER_RUN = 6
const BUDGET_MS = 30 * 60_000
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36'

if (!hotEnabled()) {
  console.error('Missing HOT_API_SECRET')
  process.exit(1)
}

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

async function handle(item) {
  const refuse = (message) => Object.assign(item, { status: 'refused', message, done_at: new Date().toISOString() })
  const info = await fetchRecord(item.game_id)
  if (!info) {
    item.tries = (item.tries ?? 0) + 1
    if (item.tries >= 3) refuse('The game record could not be read from OpenFront.')
    return
  }
  const winner = info.players?.find((p) => p.clientID === info.winner?.[1])
  if (!winner || winner.publicID !== item.openfront_id) return void refuse('The winner of this game is not your OpenFront account.')

  const out = await replay(item.game_id)
  if (!out || out.error || out.winSeconds == null) {
    item.tries = (item.tries ?? 0) + 1
    if (item.tries >= 3) refuse(out?.error === 'no_commit' ? 'This game was played on an engine version we cannot replay yet.' : 'The replay could not be checked (no winner found in the game log).')
    return
  }
  // The engine's exact win time against the real time of the record: a run played in fast-forward is refused, and so is one whose real time
  // is far above the game time when the game was never paused (a pause stops the game clock and is allowed).
  const speedProblem = checkGameSpeed(info, out.winSeconds, typeof out.pauses === 'number' ? out.pauses : null)
  if (speedProblem) return void refuse(speedProblem)
  const seconds = Math.floor(out.winSeconds)
  // "Tiles @ 3:00" is read 180 s of MATCH clock after the player's spawn (not at a fixed tick), see SPEEDRUN_METRIC_VERSION.
  const tiles = out.tilePercentByClientId?.[winner.clientID] ?? null
  const now = new Date().toISOString()

  // Every checked run is kept (one row per game); the board row is derived from all of them.
  const run = { game_id: item.game_id, openfront_id: item.openfront_id, seconds, tiles3min_percent: tiles, spawn_seconds: out.spawnTick != null ? out.spawnTick / 10 : null, metric_version: out.metricVersion ?? 2 }
  const stored = await saveRun(usersDb, run)

  const { data: existing } = await usersDb.from('cyn_speedruns').select('game_id, seconds, attempts, tiles3min_percent').eq('openfront_id', item.openfront_id).maybeSingle()
  const attempts = (existing?.attempts ?? 0) + 1
  const newBest = !existing || seconds < existing.seconds
  // The board row: the fastest run and the best land share. Without the runs table (not created yet) the old rule applies: the faster time
  // wins and the higher of the stored and the new share is kept.
  const fromRuns = stored ? boardFromRuns(await memberRuns(usersDb, item.openfront_id), existing) : null
  const best = fromRuns ?? (newBest ? { game_id: item.game_id, seconds } : { game_id: existing.game_id, seconds: existing.seconds })
  const bestTiles = fromRuns ? fromRuns.tiles3min_percent : tiles != null && (existing?.tiles3min_percent == null || tiles > existing.tiles3min_percent) ? tiles : (existing?.tiles3min_percent ?? null)
  const { error } = await usersDb.from('cyn_speedruns').upsert(
    { openfront_id: item.openfront_id, game_id: best.game_id, seconds: best.seconds, attempts, submitted_at: now, tiles3min_percent: bestTiles, verified: true },
    { onConflict: 'openfront_id' },
  )
  if (error) {
    console.error(`  ${item.game_id}: saving failed:`, error.message)
    return // stays pending, tried again next run
  }
  if (!newBest) {
    Object.assign(item, { status: 'done', seconds, message: `Verified (${seconds} s), but your current best (${existing.seconds} s) is faster.${tiles != null ? ` Tiles @ 3:00: ${tiles.toFixed(1)} %.` : ''}`, done_at: now })
    return
  }
  Object.assign(item, { status: 'done', seconds, message: `New best time: ${seconds} s - verified by the engine.${tiles != null ? ` Tiles @ 3:00: ${tiles.toFixed(1)} %.` : ''}`, done_at: now })
}

const startedAt = Date.now()
const doc = (await hotGetBlob(QUEUE_KEY).catch(() => null)) ?? {}
const items = Array.isArray(doc.items) ? doc.items : []
const todo = items.filter((i) => i.status === 'pending').slice(0, MAX_PER_RUN)
console.log(`${todo.length} speedrun submission(s) to check (${items.length} in the list)`)
for (const item of todo) {
  if (Date.now() - startedAt > BUDGET_MS) break
  console.log(`checking ${item.game_id} (${item.openfront_id})...`)
  await handle(item)
  console.log(`  -> ${item.status}${item.message ? ': ' + item.message : ''}`)
}
// Re-read before writing: submissions that arrived meanwhile must not be lost.
const fresh = (await hotGetBlob(QUEUE_KEY).catch(() => null)) ?? {}
const byKey = new Map((Array.isArray(fresh.items) ? fresh.items : []).map((i) => [`${i.openfront_id}|${i.game_id}`, i]))
for (const i of todo) byKey.set(`${i.openfront_id}|${i.game_id}`, i)
await hotPutBlob(QUEUE_KEY, JSON.stringify({ items: [...byKey.values()] }))
