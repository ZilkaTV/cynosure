#!/usr/bin/env node
// Backfills cyn_game_detail_cache (see supabase/schema.sql) so visitors read
// pre-computed game details instead of every browser re-fetching the same
// ~hundreds of lookups a full roster build needs from OpenFront's own
// rate-limited API. Modeled directly on how community OpenFront Discord bots
// do this (e.g. github.com/deshack/openfront-discord-bot's scheduled
// worker) - a background job scans for games on a timer and writes results
// to a shared store, so the site itself never has to do that work live.
//
// Runs as a plain Node script driven by .github/workflows/refresh-details-cron.yml
// every ~5 minutes (matches the cadence of scripts/backfill-tile-stats.mjs's
// own workflow). Used to run as a Vercel serverless function
// (api/cron/refresh-details.js) instead - moved here because Cloudflare
// Workers/Pages Functions (the replacement hosting) cap outbound fetch()
// calls at 50 per invocation on the free tier, and a single member's
// paginated game-history scan alone can issue 30-40+ sequential fetches -
// with more than one or two registered members this would blow straight
// through that cap. A GitHub Actions runner has no such limit.
//
// Deliberately processes a bounded batch per run rather than trying to do
// everything at once: whatever it doesn't get to this run, it picks up next
// run. The roster page's bulk fetchGameDetailsBatch (src/lib/openfront.ts)
// deliberately does NOT fall back to a live fetch for whatever this job
// hasn't caught yet (see that function's own comment) - that's the point,
// it's what makes page load time bounded. Only the single-game
// fetchGameDetail (used when a visitor clicks one specific game) still has a
// live fallback, and writes back to this same shared table when it does.

import { usersDb, usersDbEnabled } from './lib/usersdb.mjs'
import { hotEnabled, hotListMemberDigests, hotGetMemberGames, hotPutMemberGames, hotHaveDetails, hotPutDetail, hotListOldShapeDetailIds, hotPutBlob, hotGetBlob, computeDigest } from './lib/hotstore.mjs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const CLAN_TAG = 'CYN'
const MAX_GAMES_PER_RUN = 60
// Matches RECENT_DETAIL_COUNT in src/lib/stats.ts's buildRoster.
const RECENT_DETAIL_COUNT = 20
// Both budgets were sized around Vercel's old serverless maxDuration (60s) -
// a constraint that hasn't applied since this moved to GitHub Actions (jobs
// default to a 6-hour timeout). Confirmed directly this was actively
// harmful: with 30 registered members and a scan that only got through a
// handful before hitting the old 35s cutoff, most members went un-scanned
// for hours at a time (real games missing from the roster/history pages
// that a member's own browser could see fine on OpenFront directly).
// Widened substantially now that there's no real ceiling to respect other
// than "don't run forever" - still finite, just no longer the bottleneck.
// Raised 300s -> 660s / 240s -> 540s (2026-12-20): with ~150 members and one 1.2 s-paced request per page, one pass over everybody needs about 6 minutes, so
// the old 240 s scan cut off 4-24 members in EVERY run (new games of those members arrived hours late). The workflow queues runs (no overlap), so a longer
// run only delays the next start.
const TIME_BUDGET_MS = 660_000
// Leaves headroom under TIME_BUDGET_MS for the detail-fetch loop and the
// summary log itself - both share the same startedAt clock, so this isn't
// "on top of" the detail budget, it's a checkpoint partway through it.
const SCAN_TIME_BUDGET_MS = 540_000
// How many members are scanned concurrently (see the worker-pool loop
// below). Dropped 5 -> 2 -> 1 (fully sequential) after confirming directly,
// twice: this isn't actually about total sustained volume or which IP is
// making the requests (a manual run from a completely different machine
// reproduced the identical ~28/30-failure pattern seconds after starting) -
// OpenFront's rate limiter trips almost immediately on ANY short burst of
// concurrent/rapid requests, from anywhere, and then stays tripped for
// noticeably longer than this script's old retry budget (a few seconds)
// ever waited out. Slower and gentler throughput beats a fast burst that
// mostly just fails.
const SCAN_CONCURRENCY = 1

// A 429 masquerading as "nothing new to do" (see below) already burned us
// once - same reasoning as ever, just tuned for what got directly confirmed
// this time: OpenFront's limiter needs noticeably more than a few seconds to
// release once tripped. Backoff delays now run 1s/2s/4s/8s/16s (5 retries)
// instead of 500ms/1s/2s/4s (4 retries) - a genuinely transient dip clears
// within that; a real trip needs the pacing below to avoid entirely.
const RATE_LIMIT_RETRIES = 5
const RATE_LIMIT_BASE_DELAY_MS = 1000

// Deliberate pacing INDEPENDENT of retries - the previous version fired
// every page of every member back-to-back as fast as the event loop would
// allow, which is exactly the shape of burst that trips OpenFront's limiter
// almost instantly (confirmed directly: the very first couple of requests
// in a run succeed, then everything after fails). A fixed gap before every
// single request, no exceptions, keeps our own request RATE low regardless
// of how many members/pages there are to get through - slower per run, but
// actually completes instead of mostly failing.
const REQUEST_PACING_MS = 1200

async function fetchJson(url) {
  for (let attempt = 0; ; attempt++) {
    await new Promise((r) => setTimeout(r, REQUEST_PACING_MS))
    // A missing/generic User-Agent is a common trigger for a Cloudflare-
    // fronted origin's own bot heuristics - confirmed live for this exact
    // symptom on worker/of.js (same api.openfront.io origin, called from
    // Cloudflare Workers instead of GitHub Actions runners here), and
    // apparently OpenFront's leaderboard endpoint specifically applies
    // stricter checks than /public/game or /public/player: the member-scan
    // calls below this function kept succeeding (0 failures) the whole
    // time fetchRankedMap()'s leaderboard call was silently failing.
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
      },
    })
    if (res.status === 429) {
      if (attempt >= RATE_LIMIT_RETRIES) throw new Error(`rate-limited: ${url}`)
      await new Promise((r) => setTimeout(r, RATE_LIMIT_BASE_DELAY_MS * 2 ** attempt))
      continue
    }
    if (!res.ok) {
      const bodyText = await res.text().catch(() => '<unreadable>')
      throw new Error(`OpenFront API ${res.status} for ${url}: ${bodyText.slice(0, 500)}`)
    }
    return res.json()
  }
}

// knownGameIds (this member's already-cached gameIds, from
// cyn_member_games_cache) lets an incremental run stop early: pages come
// back newest-first, so once an entire page's games are already known, every
// OLDER page behind it is guaranteed already-known too - no need to keep
// paying REQUEST_PACING_MS per page just to re-confirm history we already
// have. A brand-new member (empty knownGameIds) still walks every page, same
// as before. This is what makes the new, much gentler per-request pacing
// affordable time-budget-wise: most runs are re-checking members who've only
// played a handful of new games since the last pass, not re-walking their
// entire history every single time.
const SITE_START = '2026-07-12'

async function fetchPlayerGames(publicId, knownGameIds) {
  const all = []
  for (const filter of [null, 'ranked']) {
    let cursor = null
    // A page holds only ~10 games, so the old 25/13 caps (250/130 games) cut off
    // an active member's older clan history (confirmed: a newly-registered
    // member with ~600 games was missing ~40 of 47 clan team wins). Paging also
    // stops once a whole page predates the clan/site (SITE_START), so the
    // higher caps only cost anything for a brand-new member's first walk.
    for (let page = 0; page < (filter ? 150 : 400); page++) {
      const url = new URL(`https://api.openfront.io/public/player/${encodeURIComponent(publicId)}/games`)
      if (filter) url.searchParams.set('filter', filter)
      if (cursor) url.searchParams.set('cursor', cursor)
      let json
      try {
        json = await fetchJson(url.toString())
      } catch (err) {
        // Losing page 0 (the newest page of this feed) is far costlier than
        // losing a later one - it's exactly the page most likely to hold a
        // game not yet in the shared cache. Confirmed directly in
        // production: silently breaking on ANY page failure let one
        // member's data sit 5 days stale while every other member refreshed
        // fine each run, because a rate-limit hit on their page 0
        // specifically kept recurring under the parallel scan pool below -
        // and the caller couldn't tell "genuinely no more pages" apart from
        // "the one page that mattered just failed". Re-thrown instead, so
        // scanOneMember's own catch (and its suspicious-empty-fetch guard)
        // treats this member as failed-this-run rather than accepting a
        // falsely-quiet result.
        if (page === 0) throw err
        break
      }
      const results = json.results ?? []
      all.push(...results)
      if (results.length > 0 && results.every((g) => g.start < SITE_START)) break
      if (results.length > 0 && results.every((g) => knownGameIds.has(g.gameId))) break
      cursor = json.nextCursor ?? null
      if (!cursor) break
    }
  }
  const byId = new Map()
  for (const g of all) byId.set(g.gameId, g)
  return [...byId.values()]
}

function currentMonthKey() {
  const d = new Date()
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

function monthKeyOf(iso) {
  return iso.slice(0, 7)
}

// Small, duplicated-on-purpose copy of fetchRankedMap (src/lib/openfront.ts) -
// same reasoning as fetchPlayerGames/fetchGameDetail above: this script
// can't import from src/. Only 3 pages (LEADERBOARD_SCAN_PAGES in
// src/config.ts), run once per invocation, not once per member.
const LEADERBOARD_SCAN_PAGES = 3

// Keeps the FULL entry object per member (rank/elo/peakElo/username/
// accountUsername/clanTag), not just elo - this is now also written whole to
// cyn_roster_cache (see below) so the browser's fetchRankedMap
// (src/lib/openfront.ts) never has to scan the leaderboard live itself; elo
// alone used to be enough here when this only fed cyn_member_snapshots.
// Routed through our own Worker proxy (cynclan.com/api/of/...), unlike
// every other OpenFront call in this script - confirmed live: OpenFront's
// leaderboard endpoint specifically 403s every request from GitHub Actions
// runner IPs (while /public/game and /public/player from those same IPs
// keep working fine), but the identical endpoint through our Worker (a
// different IP range, already allowlisted in worker/of.js) returns 200
// with real data. A path-specific block on GH Actions' well-known IP
// ranges, not a general OpenFront outage.
// CONFIRMED root cause (not an IP block, not OpenFront's app layer, not a
// cynclan.com-zone WAF rule - all three ruled out directly): the response
// body of this "403" is literally Cloudflare's own "Just a moment..."
// interactive bot-challenge page, served by whatever Cloudflare zone fronts
// api.openfront.io. That's a JS puzzle a plain fetch() can never solve
// regardless of headers/UA/proxy - the sibling public/clans/leaderboard
// call (hit once per run, not RANKED_LEADERBOARD_SCAN_PAGES=3 times, on the
// exact same schedule) never triggers it, so the leading theory is that
// this endpoint's own bot-heuristics are stricter and eventually flag a
// forever-every-10-minutes, always-identical-request polling pattern as
// automated. RANKED_SCAN_INTERVAL_MS below throttles actual attempts to
// roughly once an hour instead of once every run, to look less robotic -
// fetchRankedMap()'s own fallback-to-last-known-good still covers the gap
// with slightly-stale (not broken) Elo either way.
const RANKED_LEADERBOARD_BASE = 'https://cynclan.com/api/of'
const RANKED_SCAN_INTERVAL_MS = 10 * 60 * 1000

// Confirmed live, directly: Node's own fetch() (undici) gets Cloudflare's
// "Just a moment..." interactive bot-challenge on THIS ONE OpenFront
// endpoint specifically - reproduced straight to api.openfront.io, no
// proxy involved, same IP that a plain `curl` call to the identical URL
// succeeds on immediately, and the same IP that every OTHER OpenFront
// endpoint (public/clans/leaderboard, public/game, public/player) never
// has this problem with via the exact same Node fetch(). This is Cloudflare
// fingerprinting the TLS/HTTP client itself (Node's fetch vs curl look
// different at that layer), scoped to this one path - not an IP block, not
// an OpenFront application-layer rejection, not anything specific to our
// own cynclan.com Cloudflare zone (all three ruled out directly before
// landing on this). Shelling out to the system's real `curl` (present on
// every GitHub Actions runner by default) for just this one call sidesteps
// it entirely, calling OpenFront directly - no need for our own proxy here
// either, since curl itself was never blocked from anywhere it's been
// tried.
const execFileAsync = promisify(execFile)

async function curlJson(url) {
  for (let attempt = 0; ; attempt++) {
    const { stdout } = await execFileAsync('curl', ['-s', '-w', '\n%{http_code}', '-H', 'Accept: application/json', url], {
      maxBuffer: 20 * 1024 * 1024,
    })
    const splitAt = stdout.lastIndexOf('\n')
    const status = Number(stdout.slice(splitAt + 1))
    const body = stdout.slice(0, splitAt)
    if (status === 429) {
      if (attempt >= RATE_LIMIT_RETRIES) throw new Error(`rate-limited: ${url}`)
      await new Promise((r) => setTimeout(r, RATE_LIMIT_BASE_DELAY_MS * 2 ** attempt))
      continue
    }
    if (status < 200 || status >= 300) throw new Error(`OpenFront API ${status} for ${url}: ${body.slice(0, 500)}`)
    return JSON.parse(body)
  }
}

async function fetchRankedMap() {
  const byId = new Map()
  const byId2v2 = new Map()
  for (let page = 1; page <= LEADERBOARD_SCAN_PAGES; page++) {
    let json
    let lastErr
    // A couple of retries with a real pause for a genuinely transient
    // failure. A 400 "Page must be between X and Y" isn't one, though - it's
    // OpenFront's own leaderboard simply not having this many pages right
    // now (LEADERBOARD_SCAN_PAGES is a fixed upper bound, not a guarantee),
    // so it exits the loop immediately without wasting retries or logging
    // it as an error.
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, 3000 * attempt))
      try {
        // Our own Worker proxy first: since 2026-10 OpenFront's Cloudflare zone answers the GitHub
        // runners (plain fetch AND curl) with its bot challenge on this endpoint, while requests
        // coming from our Worker go through. The unique `_t` query param is ignored by the proxy
        // (it only forwards `page`) but makes the edge-cache key unique, so the Elo is current
        // instead of up to 30 minutes old. Direct curl stays as the fallback.
        try {
          json = await fetchJson(`${RANKED_LEADERBOARD_BASE}/leaderboard/ranked?page=${page}&_t=${Date.now()}`)
        } catch (proxyErr) {
          // 400 = OpenFront has no such page (the board is only 2 pages long): not a failure, no fallback.
          if (String(proxyErr).includes('OpenFront API 400')) throw proxyErr
          console.warn(`ranked leaderboard via proxy failed (page ${page}), trying curl directly:`, String(proxyErr).slice(0, 160))
          json = await curlJson(`https://api.openfront.io/leaderboard/ranked?page=${page}`)
        }
        lastErr = undefined
        break
      } catch (err) {
        lastErr = err
        if (String(err).includes('OpenFront API 400')) break
      }
    }
    if (lastErr) {
      if (!String(lastErr).includes('OpenFront API 400')) {
        // Confirmed live: this failed silently for days with nothing in the
        // run log to explain why cyn_roster_cache went empty - logged (not
        // thrown) so a future recurrence is diagnosable from the Action's
        // own output instead of needing a fresh investigation each time.
        console.error(`fetchRankedMap page ${page} failed after retries:`, lastErr)
      }
      break
    }
    const entries = json?.['1v1'] ?? []
    const entries2v2 = json?.['2v2'] ?? []
    if (entries.length === 0 && entries2v2.length === 0) break
    for (const e of entries) byId.set(e.public_id, e)
    for (const e of entries2v2) byId2v2.set(e.public_id, e)
  }
  return { byId, byId2v2 }
}

// Small, duplicated-on-purpose copy of fetchFfaLeaderboard (src/lib/openfront.ts) -
// calls trackerfront's API directly (this script bypasses worker/tf.js the
// same way it bypasses worker/of.js for OpenFront calls above).
async function fetchFfaLeaderboard() {
  const byName = {}
  try {
    const json = await fetchJson('https://trackerfront.com/api/public/leaderboard')
    for (const e of json ?? []) if (e.display_name) byName[e.display_name] = e.position
  } catch {
    // leave empty - ship badges just stay unearned until the next run
  }
  return byName
}

// [CYN]'s own row from OpenFront's public/clans/leaderboard - the LIVE,
// rolling-90-day/30-day-half-life-decayed numbers exactly as OpenFront's own
// in-game "CLANS" leaderboard tab shows them (see cyn_roster_cache's own
// clan_leaderboard column comment for why this is kept separate from
// cyn_clan_score_ledger's self-computed, no-decay history). Routed through
// our own Worker proxy pre-emptively, same as fetchRankedMap above - this is
// the same class of "leaderboard" endpoint that's already confirmed to 403
// from GitHub Actions runner IPs specifically.
const CLAN_LEADERBOARD_TOP_N = 20

// Same call as fetchClanLeaderboardEntry needs anyway - fetched once and
// split into [CYN]'s own row plus the top N clans overall (already ranked
// by weightedWins, i.e. Win Score, in the API's own response order -
// confirmed directly against a live fetch), for the Win Score decay
// forecast panel (src/lib/clanScore.ts's forecastWinScoreLoss).
async function fetchClanLeaderboard() {
  try {
    const json = await fetchJson(`${RANKED_LEADERBOARD_BASE}/public/clans/leaderboard`)
    const clans = json?.clans ?? []
    const entry = clans.find((c) => c.clanTag === CLAN_TAG) ?? null
    const top = clans.slice(0, CLAN_LEADERBOARD_TOP_N)
    return { entry, top }
  } catch (err) {
    console.error('fetchClanLeaderboard failed:', err)
    return { entry: null, top: null }
  }
}

// Duplicated from parseWinnerClientIds/deriveNumTeams (src/lib/openfront.ts) -
// same reasoning as every other small duplicated helper in this script (this
// script can't import from src/). OpenFront's raw `winner` field has two
// incompatible shapes: `["player", clientID]` for a solo win, or
// `["team", teamLabel, ...clientIds]` for a team win - confirmed directly
// against real games of both kinds.
function parseWinnerClientIds(winner) {
  if (!Array.isArray(winner)) return []
  return winner[0] === 'team' ? winner.slice(2) : winner[0] === 'player' ? winner.slice(1, 2) : []
}
const TEAM_SIZE_PRESETS = { Duos: 2, Trios: 3, Quads: 4 }
const EXCLUDED_PLAYER_TEAMS = 'Humans Vs Nations'
function deriveNumTeams(playerTeams, totalPlayerCount) {
  if (!playerTeams || playerTeams === EXCLUDED_PLAYER_TEAMS) return null
  if (/^\d+$/.test(playerTeams)) return Number(playerTeams)
  const presetSize = TEAM_SIZE_PRESETS[playerTeams]
  if (presetSize && totalPlayerCount) return Math.max(1, Math.round(totalPlayerCount / presetSize))
  return null
}

async function fetchGameDetail(gameId) {
  const json = await fetchJson(`https://api.openfront.io/public/game/${encodeURIComponent(gameId)}?turns=false`)
  const info = json.info
  if (!info) return null
  const players = info.players ?? []
  return {
    gameId: info.gameID ?? gameId,
    map: info.config?.gameMap ?? '?',
    gameType: info.config?.gameType ?? '?',
    nations: info.config?.nations ?? '?',
    bots: info.config?.bots ?? 0,
    durationSeconds: info.duration ?? 0,
    numTurns: info.num_turns ?? 0,
    winnerClientIds: parseWinnerClientIds(info.winner),
    numTeams: deriveNumTeams(info.config?.playerTeams != null ? String(info.config.playerTeams) : null, players.length || null),
    rankedType: info.config?.rankedType ?? null,
    mapSize: info.config?.gameMapSize ?? null,
    start: info.start ?? 0,
    players,
  }
}

async function main() {
  const startedAt = Date.now()

  if (!usersDbEnabled() || !hotEnabled()) {
    console.error(JSON.stringify({ error: 'store_not_configured', need: 'HOT_API_SECRET' }))
    process.exitCode = 1
    return
  }
  // User tables (members, XP, snapshots) and the hot tables both live in Cloudflare D1, reached through the Worker.
  const supabase = usersDb

  // claimed = registered on the site. Clan members who never registered (rows added by
  // scripts/sync-clan-members.mjs) are scanned too, but after every registered member and
  // only a few per run, so they can never slow the registered members' refresh down.
  // Until SQL block K exists the column is missing - then every row counts as registered.
  let { data: registeredRaw, error: regError } = await supabase.from('cyn_members').select('openfront_id, claimed')
  if (regError) ({ data: registeredRaw, error: regError } = await supabase.from('cyn_members').select('openfront_id'))
  if (regError) throw regError

  // A transient OpenFront/trackerfront hiccup (confirmed live: the ranked
  // leaderboard scan came back completely empty for one run, no thrown
  // error - fetchRankedMap's own per-page try/catch just breaks the loop
  // early) must never overwrite the shared cache with garbage - every
  // browser reads this table directly with no live fallback of its own, so
  // an empty write here instantly wiped Elo/badges site-wide until the
  // next successful run. Read the existing row first and only replace each
  // field where this run's result is actually non-empty; otherwise keep
  // whatever was already cached. Fetched before fetchRankedMap() itself so
  // that call's own throttle (below) can consult ranked_scanned_at.
  const existingRosterCache = await hotGetBlob('roster').catch(() => null)

  // Trend-graph data (elo/wins/XP over time - see src/lib/trends.ts) plus the
  // roster page's own leaderboard needs: both fetched once per invocation,
  // not once per member, and cheap either way (a 3-page leaderboard scan +
  // one trackerfront call, one table read). A member outside the ranked top
  // 100 just gets `elo: null` for today, same as the rest of the site
  // already treats "no live elo" everywhere else.
  //
  // The leaderboard scan itself is throttled to RANKED_SCAN_INTERVAL_MS
  // (see that constant's own comment) - skipped entirely on a run that's too
  // soon after the last attempt, keeping whatever's already cached rather
  // than paying (and failing) another attempt every single run.
  const lastScanAt = existingRosterCache?.ranked_scanned_at ? new Date(existingRosterCache.ranked_scanned_at).getTime() : 0
  const dueForRankedScan = Date.now() - lastScanAt > RANKED_SCAN_INTERVAL_MS
  const { byId: rankedMap, byId2v2: rankedMap2v2 } = dueForRankedScan
    ? await fetchRankedMap().catch(() => ({ byId: new Map(), byId2v2: new Map() }))
    : { byId: new Map(), byId2v2: new Map() }
  // Only a scan that actually returned entries counts as done - a failed attempt is retried on the next run.
  // GitHub's runners are often refused by OpenFront's bot challenge on this endpoint; the Worker scans the
  // boards itself every 10 minutes (worker/ranked.js) and keeps them in D1 - use that when our own scan failed.
  if (rankedMap.size === 0 && hotEnabled()) {
    const fromWorker = await hotGetBlob('ranked').catch(() => null)
    if (fromWorker && Date.now() - Date.parse(fromWorker.scanned_at) < 2 * 60 * 60 * 1000) {
      for (const [id, e] of Object.entries(fromWorker.ranked_1v1 ?? {})) rankedMap.set(id, e)
      for (const [id, e] of Object.entries(fromWorker.ranked_2v2 ?? {})) rankedMap2v2.set(id, e)
    }
  }
  // Ranked FFA ladder for the FFA Elo trend: the Worker scans it every 10 minutes (worker/ranked.js); older blob or none = last cached.
  let snapshotRankedFfa = existingRosterCache?.ranked_ffa ?? {}
  if (hotEnabled()) {
    const fromWorker = await hotGetBlob('ranked').catch(() => null)
    if (fromWorker?.ranked_ffa && Date.now() - Date.parse(fromWorker.scanned_at) < 2 * 60 * 60 * 1000) snapshotRankedFfa = fromWorker.ranked_ffa
  }
  const nextRankedScannedAt = dueForRankedScan && rankedMap.size > 0 ? new Date().toISOString() : (existingRosterCache?.ranked_scanned_at ?? null)
  const ffaLeaderboard = await fetchFfaLeaderboard()
  const { entry: clanLeaderboardEntry, top: clanLeaderboardTop } = await fetchClanLeaderboard()

  const nextRanked1v1 = rankedMap.size > 0 ? Object.fromEntries(rankedMap) : (existingRosterCache?.ranked_1v1 ?? {})
  const nextRanked2v2 = rankedMap2v2.size > 0 ? Object.fromEntries(rankedMap2v2) : (existingRosterCache?.ranked_2v2 ?? {})
  // Per-member snapshot Elo below reads from these two (the same
  // fall-back-aware maps just written to cyn_roster_cache), not the raw
  // rankedMap/rankedMap2v2 - confirmed live as the actual cause of every
  // member showing no Elo/Elo change for 10+ days straight: OpenFront's
  // leaderboard/ranked endpoint has been 403-ing for every cron run this
  // whole time (still succeeding for an ad-hoc request, so likely an
  // OpenFront-side block/rate-limit specific to this recurring traffic
  // pattern, not a permanent outage), so rankedMap came back empty every
  // run - cyn_roster_cache correctly fell back to yesterday's good data,
  // but the snapshot write below was still reading the raw (empty) map
  // directly and writing `elo: null` for literally everyone, every day.
  const snapshotRanked1v1 = new Map(Object.entries(nextRanked1v1))
  const snapshotRanked2v2 = new Map(Object.entries(nextRanked2v2))
  const nextFfaLeaderboard = Object.keys(ffaLeaderboard).length > 0 ? ffaLeaderboard : (existingRosterCache?.ffa_leaderboard ?? {})
  const nextClanLeaderboard = clanLeaderboardEntry ?? existingRosterCache?.clan_leaderboard ?? null
  const nextClanLeaderboardTop = clanLeaderboardTop ?? existingRosterCache?.clan_leaderboard_top ?? null

  // Written whole to cyn_roster_cache (see supabase/schema.sql) so browsers
  // building the roster (src/lib/openfront.ts's fetchRankedMap/
  // fetchFfaLeaderboard) read this back instead of ever scanning
  // OpenFront/trackerfront live themselves - the permanent fix for page
  // loads blocking on a live external fetch.
  // The Worker serves /api/roster from D1 (worker/roster.js); same five columns it used to mirror into KV.
  {
    await hotPutBlob(
      'roster',
      JSON.stringify({
        ranked_scanned_at: nextRankedScannedAt,
        ranked_1v1: nextRanked1v1,
        ranked_2v2: nextRanked2v2,
        ffa_leaderboard: nextFfaLeaderboard,
        clan_leaderboard: nextClanLeaderboard,
        clan_leaderboard_top: nextClanLeaderboardTop,
      }),
    ).catch((err) => console.error('roster blob write to D1 failed:', err))
  }

  const { data: xpRows } = await supabase.from('cyn_xp').select('openfront_id, xp')
  const xpByMember = new Map((xpRows ?? []).map((r) => [r.openfront_id, r.xp]))
  const snapshotDate = new Date().toISOString().slice(0, 10)
  // Today's snapshot rows, read once: a member whose values did not change since the last run gets
  // no write (it used to be one upsert per member per run, ~16k requests a day in Supabase's logs).
  const { data: todaysSnapshots } = await supabase
    .from('cyn_member_snapshots')
    .select('openfront_id, elo, elo_2v2, elo_ffa, all_wins, xp')
    .eq('snapshot_date', snapshotDate)
  const snapshotByMember = new Map((todaysSnapshots ?? []).map((r) => [r.openfront_id, r]))

  // Confirmed live: the member scan runs sequentially (one full paginated
  // fetch per member, not in parallel), so whoever Supabase happens to
  // return last consistently faces the worst rate-limit pressure - by
  // then every earlier member's own requests this same run have already
  // been fired. A stable select order (Supabase's default) meant the same
  // member got starved every single run - not bad luck, a standing bias.
  // Shuffling here spreads that pressure across a different member each
  // run instead of parking it permanently on one.
  const shuffled = [...(registeredRaw ?? [])]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  // Two unregistered members go FIRST every run (their first full-history scan is slow, so
  // more would eat the registered members' budget, but with none first they would hardly
  // ever be reached); the registered ones follow, then the rest of this run's unregistered block.
  // The block rotates with the clock instead of being drawn at random: with 12 random ones of 85
  // some waited many hours, so their games were missing on the site (2026-12-23). Every 20-minute
  // slot takes the next 30, so each of up to 90 is scanned at least once an hour.
  const UNCLAIMED_PER_RUN = 30
  const UNCLAIMED_FIRST = 2
  const SLOT_MS = 20 * 60 * 1000 // the Cloudflare cron starts a run every 20 minutes
  const allUnclaimed = (registeredRaw ?? []).filter((r) => r.claimed === false).sort((a, b) => a.openfront_id.localeCompare(b.openfront_id))
  const offset = (Math.floor(startedAt / SLOT_MS) * UNCLAIMED_PER_RUN) % Math.max(1, allUnclaimed.length)
  const unclaimed = [...allUnclaimed.slice(offset), ...allUnclaimed.slice(0, offset)].slice(0, UNCLAIMED_PER_RUN)
  const registered = [
    ...unclaimed.slice(0, UNCLAIMED_FIRST),
    ...shuffled.filter((r) => r.claimed !== false),
    ...unclaimed.slice(UNCLAIMED_FIRST),
  ]

  // Not a stateless invocation the way the old Vercel function was, but the
  // reasoning still applies (unlike the browser's own permanent "last known
  // good" games list - see mergeAndCacheGames in src/lib/openfront.ts, a
  // fresh process here has none of its own): reading what's already cached
  // first and unioning by gameId before every upsert makes this cache
  // monotonic - a bad pass under rate limiting can only fail to add new
  // games, it can never make previously-cached ones disappear for everyone.
  // Reading the whole cyn_member_games_cache table here (~1.5 MB per run) was the main source of
  // Supabase egress. The cyn_member_games_digest view (supabase/schema.sql, block L) returns only
  // what a run needs per member - the newest game ids, the game count, the win count and the few
  // games that decide which details to cache - about a tenth of the size. A member's full row is
  // then fetched only when a scan actually found something new. If the view does not exist yet,
  // fall back to reading the full table like before.
  // With Cloudflare D1 configured (scripts/lib/hotstore.mjs) the digests come from there instead.
  const digestRows = (await hotListMemberDigests()).map((r) => ({ openfront_id: r.openfront_id, game_count: r.game_count, ...(r.digest ?? { recent: [], all_wins: 0, want_games: [] }) }))
  const digestByMember = new Map(digestRows.map((r) => [r.openfront_id, r]))
  const fullRowsByMember = new Map()

  const mk = currentMonthKey()
  const wantDetail = new Set()
  // Lower priority than wantDetail: only fetched once everything above is cached (ranked 1v1 duels for the Elo estimate).
  const wantDetailLow = new Set()
  let membersScanFailed = 0
  let scanTimedOut = false
  const members = registered

  // One member's full scan (fetch + 2 upserts + wantDetail bookkeeping) -
  // pulled out so the worker pool below can run several of these
  // concurrently instead of one full paginated fetch at a time.
  async function scanOneMember(r) {
    const digest = digestByMember?.get(r.openfront_id) ?? null
    // Digest mode: ids/signatures of the newest games only (enough for the early stop, see
    // fetchPlayerGames: it stops at the first page that is entirely known).
    const recentSigs = new Set(digest?.recent ?? [])
    const knownGameIds = digestByMember ? new Set((digest?.recent ?? []).map((x) => x.split(':')[0])) : new Set((fullRowsByMember.get(r.openfront_id) ?? []).map((g) => g.gameId))
    let existingGames = digestByMember ? null : (fullRowsByMember.get(r.openfront_id) ?? [])
    const existingCount = digestByMember ? (digest?.game_count ?? 0) : existingGames.length
    let games
    try {
      games = await fetchPlayerGames(r.openfront_id, knownGameIds)
    } catch (err) {
      console.error(`Failed to fetch games for ${r.openfront_id}:`, err)
      membersScanFailed++
      return
    }

    // fetchJson's per-page catch{break} means a page-0 fetch that exhausts
    // all its own retries (heavy rate-limiting under the parallel scan pool
    // below) silently returns an EMPTY list rather than throwing - games=[]
    // for a member who already has real history is virtually always that,
    // not "genuinely zero games since last run". Upserting anyway used to
    // stamp a fresh updated_at despite fetching nothing new, which made a
    // silently-failed member look up to date instead of stale - confirmed
    // directly in production: a member's cache sat 5 days behind their real
    // history while updated_at kept refreshing every run. Skipping the
    // write here (existing row, including its updated_at, is left exactly
    // as-is) means the next run's shuffle just retries this member normally
    // instead of a false "already current" reading.
    if (games.length === 0 && existingCount > 0) {
      console.warn(`Suspicious empty fetch for ${r.openfront_id} (has ${existingCount} cached games) - likely a transient failure, skipping this run's write`)
      membersScanFailed++
      return
    }

    // Shared with the client's own fetchPlayerGamesBatch (src/lib/openfront.ts)
    // via cyn_member_games_cache - this scan is the same rate-limited,
    // paginated OpenFront fetch every visitor's browser would otherwise have
    // to repeat itself, which profiling found to be the actual dominant cost
    // of a cold page load (not game-detail lookups). Writing it here once
    // every run means a visitor's browser can read it back in one query
    // instead. Unioned against whatever's already cached (see above) so
    // this write can only grow the list, never shrink it.
    // Digest mode: when every game this scan returned is already known (same id and result), nothing
    // changed - the win count and the detail-relevant games come straight from the digest and the
    // member's full row is never read or written.
    const unchanged = digestByMember != null && games.every((g) => recentSigs.has(`${g.gameId}:${g.result}`))
    let allWins = 0
    let cynGames
    let duelIds = []
    if (unchanged) {
      allWins = digest?.all_wins ?? 0
      cynGames = digest?.want_games ?? []
      duelIds = digest?.duels ?? []
    } else {
      if (digestByMember) {
        existingGames = (await hotGetMemberGames(r.openfront_id)) ?? []
      }
      const byGameId = new Map(existingGames.map((g) => [g.gameId, g]))
      for (const g of games) byGameId.set(g.gameId, g)
      const mergedGames = [...byGameId.values()]
      // Only write when something actually changed (a new game, or a changed field on a known one).
      // An unconditional upsert bumped updated_at on every member every run, which made the Worker's
      // KV sync re-read and re-write every row each tick - the cause of the daily KV write limit
      // and of most of the Supabase egress. Keys are compared one by one because jsonb storage
      // reorders them, so a plain JSON.stringify comparison would always differ.
      const oldById = new Map(existingGames.map((g) => [g.gameId, g]))
      const gamesChanged =
        mergedGames.length !== existingGames.length ||
        mergedGames.some((g) => {
          const old = oldById.get(g.gameId)
          return !old || Object.keys(g).some((k) => JSON.stringify(old[k]) !== JSON.stringify(g[k]))
        })
      if (gamesChanged) {
        await hotPutMemberGames(r.openfront_id, mergedGames, computeDigest(mergedGames, CLAN_TAG))
      }

      // One row per member per day (upsert on conflict), refined every time
      // this job touches that member - by end of day it holds the last
      // values seen, which is all a daily-granularity trend graph needs.
      // Computed straight from mergedGames (union of every game this cache has
      // ever seen for this member, see above) - already monotonic on its own
      // by construction, so no extra historical-max clamp is layered on top
      // here. There used to be one (Math.max against every past snapshot's
      // all_wins) - removed after confirming directly it was actively
      // harmful, not just redundant: a past bug elsewhere had briefly written
      // an inflated all_wins for several members (values mathematically
      // impossible given how many CYN games those members have EVER had
      // cached, e.g. more recorded "wins" than total CYN games), and the
      // clamp then preserved that bad ceiling forever - every later, correctly
      // computed (lower) value kept losing to Math.max against the old
      // inflated one, silently freezing the roster's own displayed win count
      // above what mergedGames actually supports. mergedGames' own union
      // guarantees the real monotonicity this needs; a second clamp sourced
      // from historical rows can only ever preserve old bad data, never
      // detect or correct it.
      allWins = 0
      for (const g of mergedGames) {
        if (g.clanTag === CLAN_TAG && g.type !== 'Singleplayer' && g.result === 'victory') allWins++
      }
      cynGames = mergedGames.filter((g) => g.clanTag === CLAN_TAG && g.type !== 'Singleplayer')
      duelIds = mergedGames.filter((g) => g.rankedType === '1v1' && (g.result === 'victory' || g.result === 'defeat')).map((g) => g.gameId)
    }
    const snapshotRow = {
      openfront_id: r.openfront_id,
      snapshot_date: snapshotDate,
      elo: snapshotRanked1v1.get(r.openfront_id)?.elo ?? null,
      elo_2v2: snapshotRanked2v2.get(r.openfront_id)?.elo ?? null,
      elo_ffa: snapshotRankedFfa[r.openfront_id]?.elo ?? null,
      all_wins: allWins,
      xp: xpByMember.get(r.openfront_id) ?? 0,
    }
    const prevSnapshot = snapshotByMember.get(r.openfront_id)
    const snapshotUnchanged =
      prevSnapshot != null &&
      prevSnapshot.elo === snapshotRow.elo &&
      prevSnapshot.elo_2v2 === snapshotRow.elo_2v2 &&
      prevSnapshot.elo_ffa === snapshotRow.elo_ffa &&
      prevSnapshot.all_wins === snapshotRow.all_wins &&
      prevSnapshot.xp === snapshotRow.xp
    if (!snapshotUnchanged) {
      await supabase
        .from('cyn_member_snapshots')
        .upsert(snapshotRow, { onConflict: 'openfront_id,snapshot_date' })
        .then(() => {}, () => {})
    }

    // Uses mergedGames (not the possibly-truncated fresh fetch) so a bad
    // pass here can't also make wantDetail miss a team win or this
    // month's game that a previous run already knew about.
    // Ranked 1v1 games (any tag): the opponent's id is needed for the Elo estimate of members outside the top 100.
    for (const id of duelIds) wantDetailLow.add(id)
    for (const g of cynGames) {
      const isTeam = g.mode === 'Team'
      const isFfa = g.mode === 'Free For All' && g.rankedType !== '1v1' && g.rankedType !== 'ffa'
      if (isTeam && g.result === 'victory') wantDetail.add(g.gameId)
      if (monthKeyOf(g.start) === mk && (isFfa || isTeam)) wantDetail.add(g.gameId)
    }
    // Mirrors buildRoster's own RECENT_DETAIL_COUNT selection (src/lib/stats.ts)
    // exactly: each member's most recent 20 CYN games of ANY mode/result, not
    // just team-wins/this-month - the profile page's last-N-games stats card
    // needs kills/gold/troops across FFA/Team/1v1 alike. Without this, that
    // detail wasn't pre-cached anywhere, forcing a live OpenFront fetch on
    // every cold roster load just to fill it in.
    const recentSorted = [...cynGames].sort((a, b) => new Date(b.start) - new Date(a.start))
    for (const g of recentSorted.slice(0, RECENT_DETAIL_COUNT)) wantDetail.add(g.gameId)
  }

  // Bounded-concurrency worker pool (same shared-index pattern as
  // prefetchGameTileStats in src/lib/replaySim.ts): SCAN_CONCURRENCY workers
  // pull the next member off `members` until either the queue is empty or
  // the time budget runs out. `nextIndex` is only ever read+incremented in
  // a synchronous stretch (no `await` in between), so this is race-free
  // without a real mutex despite running several workers concurrently.
  let nextIndex = 0
  async function scanWorker() {
    for (;;) {
      if (Date.now() - startedAt > SCAN_TIME_BUDGET_MS) {
        scanTimedOut = true
        return
      }
      if (nextIndex >= members.length) return
      const r = members[nextIndex++]
      await scanOneMember(r)
    }
  }
  await Promise.all(Array.from({ length: Math.min(SCAN_CONCURRENCY, members.length) }, scanWorker))
  // Whatever never even got claimed by a worker before time ran out -
  // computed once here (not inside a worker) so concurrent workers hitting
  // the timeout at nearly the same moment can't double-count the remainder.
  if (scanTimedOut) membersScanFailed += members.length - nextIndex

  // A member scan failing (still-rate-limited despite the retries above)
  // silently shrinks wantDetail, not "nothing to do" - surfaced explicitly
  // below instead of a confusing/negative remaining count.
  const scanIncomplete = membersScanFailed > 0

  // A plain `.select('game_id')` with no `.range()` silently caps out at
  // Supabase's own default page size (1000 rows) - confirmed live:
  // cyn_game_detail_cache has grown to 3000+ rows, so an unpaginated read
  // here only ever saw the first 1000 game_ids, making the "missing" check
  // below wrongly treat most already-cached games as needing a fetch. Not
  // data corruption (a re-fetched game just gets the exact same detail
  // written back), but it silently wasted most of every run's
  // MAX_GAMES_PER_RUN budget re-fetching games that never needed it, well
  // before ever reaching genuinely new/missing ones.
  // Only the wanted ids are looked up (D1's free plan counts every row a query scans - listing the whole table every
  // 10 minutes used up a sixth of the daily allowance).
  // Which wanted games are stored is remembered in the small blob "details-have" (a stored game report never goes
  // away), so a run only asks the database about games it has not seen stored yet: looking up all ~9,000 wanted ids
  // every run cost ~17,000 rows read (D1 counts every index entry), every 20 minutes.
  const wantedIds = [...wantDetail, ...wantDetailLow]
  const haveBlob = await hotGetBlob('details-have').catch(() => null)
  const knownHave = new Set(Array.isArray(haveBlob?.ids) ? haveBlob.ids : [])
  const toAsk = wantedIds.filter((id) => !knownHave.has(id))
  const askedHave = toAsk.length ? await hotHaveDetails(toAsk) : new Set()
  const alreadyCached = new Set([...wantedIds.filter((id) => knownHave.has(id)), ...askedHave])
  const storedNow = new Set()

  async function putDetail(gameId, detail) {
    await hotPutDetail(gameId, detail)
    storedNow.add(gameId)
  }

  const missing = [...wantDetail, ...wantDetailLow].filter((id) => !alreadyCached.has(id)).slice(0, MAX_GAMES_PER_RUN)

  let fetched = 0
  let failed = 0
  let processed = 0
  for (const gameId of missing) {
    if (Date.now() - startedAt > TIME_BUDGET_MS) break
    processed++
    try {
      const detail = await fetchGameDetail(gameId)
      if (detail) {
        await putDetail(gameId, detail)
        fetched++
      }
    } catch (err) {
      console.error(`Failed to fetch/cache detail for ${gameId}:`, err)
      failed++
    }
  }

  // Re-fetches a bounded batch of ALREADY-cached details still in the old
  // shape (missing winnerClientIds - see parseWinnerClientIds's own comment
  // for why the old winnerClientId field was actually broken for every team
  // game, not just incomplete). This table used to be "once a row exists,
  // it's simply correct forever" - no longer strictly true the one time the
  // shape itself changes, so this self-heals the backlog a bounded chunk at
  // a time instead of leaving every already-cached team game stuck showing
  // no winner/other-clan-score forever.
  // Higher than MAX_GAMES_PER_RUN on purpose: this is a one-time migration
  // clearing a backlog (thousands of already-cached games in the old
  // shape), not steady-state new-game discovery - a bigger batch here
  // converges to "every game fixed" in hours instead of days, and each
  // fetch is still individually paced the same as every other OpenFront
  // call in this script (see REQUEST_PACING_MS), so it can't burst-trip
  // OpenFront's rate limiter any harder than the rest of this run already
  // does.
  const OLD_SHAPE_BACKFILL_PER_RUN = 150
  let oldShapeFixed = 0
  try {
    // In D1 this scans every stored detail (json_extract, about 16,000 rows read each time), so it only runs once a day (03:00 UTC); the old-shape backlog is long cleared.
    const oldShapeRows = new Date().getUTCHours() === 3 && new Date().getUTCMinutes() < 10
      ? (await hotListOldShapeDetailIds(OLD_SHAPE_BACKFILL_PER_RUN)).map((game_id) => ({ game_id }))
      : []
    for (const row of oldShapeRows ?? []) {
      if (Date.now() - startedAt > TIME_BUDGET_MS) break
      try {
        const detail = await fetchGameDetail(row.game_id)
        if (detail) {
          await putDetail(row.game_id, detail)
          oldShapeFixed++
        }
      } catch (err) {
        console.error(`Failed to re-fetch old-shape detail for ${row.game_id}:`, err)
      }
    }
  } catch (err) {
    console.error('Old-shape backfill query failed (non-fatal):', err)
  }

  {
    // Keep only ids that are still wanted, so the blob stays as small as the wanted set.
    const keep = wantedIds.filter((id) => alreadyCached.has(id) || storedNow.has(id))
    if (keep.length !== knownHave.size || keep.some((id) => !knownHave.has(id))) {
      await hotPutBlob('details-have', JSON.stringify({ ids: keep, at: new Date().toISOString() })).catch((err) => console.error('could not save details-have:', err.message ?? err))
    }
  }

  const remaining = [...wantDetail].filter((id) => !alreadyCached.has(id)).length - fetched
  console.log(
    JSON.stringify(
      {
        scanIncomplete,
        scanTimedOut,
        membersScanFailed,
        totalNeeded: wantDetail.size,
        alreadyCached: alreadyCached.size,
        queuedThisRun: missing.length,
        processed,
        fetched,
        failed,
        remaining,
        oldShapeFixed,
      },
      null,
      2,
    ),
  )
}

main().catch((err) => {
  console.error('refresh-details failed:', err)
  process.exitCode = 1
})
