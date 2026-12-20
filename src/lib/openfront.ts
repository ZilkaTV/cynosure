// ── OpenFront public API client ─────────────────────────────────────────────
// All data comes straight from OpenFront's public API, fetched in the browser
// through a same-origin proxy (see vite.config.ts / api/of.js) and cached in
// localStorage. The proxy also shares one CDN cache across visitors, which
// keeps us under OpenFront's strict rate limits.

import { CACHE_TTL_MS, CLAN_TAG } from '../config'
import { cleanDisplayName } from './displayName'
import { idbGet, idbPut } from './rosterCache'

const API_BASE = '/api/of'

// ── Types ───────────────────────────────────────────────────────────────────

export interface RankedEntry {
  rank: number
  elo: number
  peakElo: number | null
  wins: number
  losses: number
  total: number
  public_id: string
  username: string
  // OpenFront's newer account-username system: `base.dddd` where the 4-digit
  // suffix marks an unverified/unclaimed account (verified accounts render
  // bare, no suffix). `null` on older/never-set accounts. See
  // splitAccountUsername below for parsing it into base + discriminator.
  accountUsername: string | null
  clanTag: string | null
}

// Mirrors OpenFront's own src/client/components/ui/UsernameText.ts: the
// suffix is always exactly 4 digits and a base can never itself contain a
// dot, so a trailing ".dddd" is unambiguous.
const ACCOUNT_USERNAME_DISCRIMINATOR = /^(.+)\.(\d{4})$/

/** Splits an OpenFront account username into its base name and 4-digit unverified-account suffix, if any. */
export function splitAccountUsername(accountUsername: string): { base: string; discriminator: string | null } {
  const match = ACCOUNT_USERNAME_DISCRIMINATOR.exec(accountUsername)
  if (!match) return { base: accountUsername, discriminator: null }
  return { base: match[1], discriminator: match[2] }
}

export interface PlayerGame {
  gameId: string
  start: string
  durationSeconds: number
  map: string
  mode: 'Free For All' | 'Team' | string
  type: 'Public' | 'Private' | 'Singleplayer' | string
  playerTeams: string | null
  rankedType: 'unranked' | '1v1' | '2v2' | 'ffa' | 'clanwars' | string
  result: 'victory' | 'defeat' | 'incomplete'
  totalPlayers: number | null
  username: string
  clanTag: string | null
  /** the rating change of a rated FFA game (only in OpenFront's list when the game was rated) */
  ffaRating?: { before: number; after: number; expected?: number; deltaResult?: number; deltaPlace?: number } | null
}

// ── Cache ─────────────────────────────────────────────────────────────────

// Bumped v3 -> v4: a since-fixed bug (clearOpenFrontCache wiping the
// permanent :lastgood:/:detail: caches it should never have touched) could
// have poisoned any browser's locally-cached game counts during the window
// it was live. Every key here is namespaced under CACHE_NS, so bumping this
// orphans every old entry at once - a plain reload self-heals for everyone,
// no manual cache-clearing or Refresh-button click needed. Safe to bump
// again in the same situation in the future.
const CACHE_NS = 'of:v4'
const LAST_FETCH_KEY = `${CACHE_NS}:lastFetch`

interface CacheEnvelope<T> {
  ts: number
  data: T
}

function cacheGet<T>(key: string, ttlMs: number = CACHE_TTL_MS): T | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const env = JSON.parse(raw) as CacheEnvelope<T>
    if (Date.now() - env.ts > ttlMs) return null
    return env.data
  } catch {
    return null
  }
}

function cacheSet<T>(key: string, data: T) {
  try {
    localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data } satisfies CacheEnvelope<T>))
  } catch {
    /* quota / private mode */
  }
}

// A completed game's own data (its player list, per-player stats, last real
// action) never changes - re-fetching it every CACHE_TTL_MS like the rest of
// this cache (built for genuinely time-varying data: rankings, in-progress
// game lists) is needless repeat load on OpenFront's API for an answer that
// was already known. Cached with no expiry via `cachePermGet`/`cachePermSet`
// below, used by fetchGameDetail/fetchLastActionSeconds/fetchGameClanTags -
// each of those still only *writes* here on a genuinely successful fetch, so
// a rate-limited/failed attempt is retried on the next visit rather than
// getting stuck (there's nothing stable to cache from a failure).
//
// Distinguishing "never fetched" from "fetched and the real answer is null"
// (fetchLastActionSeconds legitimately returns null for some games) needs an
// explicit wrapper - `data !== null` can't tell those apart, since null is
// itself a valid permanent answer here.
interface PermCacheEnvelope<T> {
  data: T
}

function cachePermGet<T>(key: string): { hit: true; data: T } | { hit: false } {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return { hit: false }
    const env = JSON.parse(raw) as PermCacheEnvelope<T>
    return { hit: true, data: env.data }
  } catch {
    return { hit: false }
  }
}

function cachePermSet<T>(key: string, data: T) {
  try {
    localStorage.setItem(key, JSON.stringify({ data } satisfies PermCacheEnvelope<T>))
  } catch {
    /* quota / private mode */
  }
}

function markFetched() {
  try {
    localStorage.setItem(LAST_FETCH_KEY, String(Date.now()))
  } catch {
    /* ignore */
  }
}

/** Timestamp (ms) of the most recent successful network fetch, if any. */
export function getLastUpdated(): number | null {
  try {
    const v = localStorage.getItem(LAST_FETCH_KEY)
    return v ? Number(v) : null
  } catch {
    return null
  }
}

// Clears only the short-TTL freshness caches (games/rankedmap/ffalb/roster-
// cache-row), never the PERMANENT per-browser safety nets (`:lastgood:` -
// mergeAndCacheGames's own union of every game this browser has ever seen
// for a member, and `:detail:` - cached game details). Those two are
// designed to only ever grow, never shrink; wiping them here (as this used
// to do unconditionally) combined with fetchPlayerGamesBatch/
// fetchGameDetailsBatch no longer live-fetching to refill them was a real
// bug - confirmed directly against production data that a member's own
// browser-local history (accumulated from past live fetches, sometimes
// ahead of the shared cyn_member_games_cache row) got permanently discarded
// on every automatic background refresh, visibly undercounting wins that
// were never actually lost anywhere else.
/**
 * `includePermanent` also wipes the `:lastgood:`/`:detail:` caches described
 * above - normally never done (see that comment for why), but this is the
 * one legitimate exception: a last-resort recovery from `QuotaExceededError`
 * (see profiles.ts's saveLocalProfile) where the browser's per-origin
 * storage is genuinely full and something has to give. Safe specifically
 * now (unlike when that comment was written) because buildRoster no longer
 * depends on this browser's own local history catching OpenFront up live -
 * it reads cyn_roster_cache/cyn_member_games_cache/cyn_game_detail_cache
 * instead, so wiping this local copy just means re-fetching from those
 * shared caches, not losing data.
 */
export function clearOpenFrontCache(includePermanent = false) {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(CACHE_NS) && (includePermanent || (!k.includes(':lastgood:') && !k.includes(':detail:'))))
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    /* ignore */
  }
}

// Bulk callers (buildRoster's game-detail lookups in particular - up to ~140
// of them from one roster build, confirmed directly) fire many requests
// concurrently via Promise.all with no throttling of their own. A burst that
// size reliably trips OpenFront's rate limit, and a single 429 anywhere in
// it used to just silently produce a permanent-for-that-load `null` (a
// member's kills/gold quietly showing "-" with no error, no indication it
// was ever attempted, and no retry).
//
// Fixed structurally at this one shared layer rather than by throttling each
// current bulk caller individually (which a future one could just as easily
// forget to do): every call to getJson passes through a small global
// concurrency gate first, so no matter how many logical requests any part of
// the app fires at once, at most MAX_CONCURRENT_REQUESTS ever reach the
// network simultaneously - the rate limit that caused this can't be
// retriggered by request *volume* again. A 429 that still gets through
// (OpenFront tightening its limit further, multiple browser tabs contending,
// etc.) is retried with backoff on top of that.
const MAX_CONCURRENT_REQUESTS = 6
const RATE_LIMIT_RETRIES = 4
const RATE_LIMIT_BASE_DELAY_MS = 500

let activeRequests = 0
const requestQueue: (() => void)[] = []

function acquireRequestSlot(): Promise<void> {
  if (activeRequests < MAX_CONCURRENT_REQUESTS) {
    activeRequests++
    return Promise.resolve()
  }
  return new Promise((resolve) => requestQueue.push(resolve))
}

function releaseRequestSlot() {
  const next = requestQueue.shift()
  if (next) next() // slot passes straight to the next waiter - activeRequests stays the same
  else activeRequests--
}

async function getJson(url: string): Promise<unknown> {
  await acquireRequestSlot()
  try {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, { headers: { Accept: 'application/json' } })
      if (res.status === 429) {
        if (attempt >= RATE_LIMIT_RETRIES) throw new Error('rate-limited')
        await new Promise((r) => setTimeout(r, RATE_LIMIT_BASE_DELAY_MS * 2 ** attempt))
        continue
      }
      if (!res.ok) throw new Error(`OpenFront API ${res.status}`)
      const json = await res.json()
      markFetched()
      return json
    }
  } finally {
    releaseRequestSlot()
  }
}

// ── Ranked leaderboard (the only source of elo - top 100 players) ───────────

interface RosterCacheRow {
  ranked_1v1: Record<string, RankedEntry>
  ranked_2v2: Record<string, RankedEntry>
  ranked_ffa?: Record<string, RankedEntry>
  ffa_leaderboard: Record<string, number>
  clan_leaderboard: unknown
  clan_leaderboard_top: unknown
}

// Both leaderboard maps below now come from ONE shared row (see
// cyn_roster_cache in supabase/schema.sql) instead of scanning
// OpenFront/trackerfront live on a cache miss - the 5-minute cron
// (scripts/refresh-details.mjs) already does that scan every run anyway (for
// elo snapshots) and writes the result here, so the browser never needs to.
// Fetched once and reused by fetchRankedMap/fetchFfaLeaderboard here AND by
// fetchClanLeaderboardEntry/fetchTopClanLeaderboard in clanScore.ts, via
// GET /api/roster (worker/roster.js) rather than querying Supabase
// directly: that route serves from a Cloudflare KV mirror of this exact
// row (refreshed every ~10 min by the Worker's own scheduled() handler),
// so a page load doesn't pay a Supabase round-trip for data that only
// changes once per cron cycle. Falls back to Supabase itself if the Worker
// route is ever unreachable, so a KV/Worker hiccup degrades to the old
// behavior rather than breaking the page.
let rosterCacheRow: Promise<RosterCacheRow | null> | null = null

export async function fetchRosterCacheRow(): Promise<RosterCacheRow | null> {
  if (!rosterCacheRow) {
    rosterCacheRow = (async () => {
      try {
        const res = await fetch('/api/roster')
        if (res.ok) return (await res.json()) as RosterCacheRow
      } catch {
        // the Worker route is unreachable - no roster this time
      }
      return null
    })()
  }
  return rosterCacheRow
}

/** Map of public_id → ranked entry for everyone on each ladder (top 100). */
export async function fetchRankedMap(): Promise<{ oneVOne: Record<string, RankedEntry>; twoVTwo: Record<string, RankedEntry>; ffa: Record<string, RankedEntry> }> {
  const key = `${CACHE_NS}:rankedmap3`
  const cached = cacheGet<{ oneVOne: Record<string, RankedEntry>; twoVTwo: Record<string, RankedEntry>; ffa: Record<string, RankedEntry> }>(key)
  if (cached) return cached

  const row = await fetchRosterCacheRow()
  const result = { oneVOne: row?.ranked_1v1 ?? {}, twoVTwo: row?.ranked_2v2 ?? {}, ffa: row?.ranked_ffa ?? {} }
  cacheSet(key, result)
  return result
}

// ── trackerfront FFA leaderboard (for FFA ship badges) ──────────────────────

/** Map of display_name → FFA leaderboard position (global top 100). Cached. */
export async function fetchFfaLeaderboard(): Promise<Record<string, number>> {
  const key = `${CACHE_NS}:ffalb`
  const cached = cacheGet<Record<string, number>>(key)
  if (cached) return cached

  const row = await fetchRosterCacheRow()
  const byName = row?.ffa_leaderboard ?? {}
  cacheSet(key, byName)
  return byName
}

// ── Per-player game history ─────────────────────────────────────────────────

async function fetchGamesPaged(publicId: string, filter: string | null, maxPages: number): Promise<PlayerGame[]> {
  const all: PlayerGame[] = []
  let cursor: string | null = null
  for (let page = 0; page < maxPages; page++) {
    const url = new URL(`${API_BASE}/public/player/${encodeURIComponent(publicId)}/games`, window.location.origin)
    if (filter) url.searchParams.set('filter', filter)
    if (cursor) url.searchParams.set('cursor', cursor)
    let json: { results?: PlayerGame[]; nextCursor?: string | null }
    try {
      json = (await getJson(url.toString())) as typeof json
    } catch {
      // A page request failing here (rate limit surviving all of getJson's
      // retries, a network blip) used to just silently stop pagination and
      // hand back whatever had been collected so far - a plausible-looking
      // but truncated list, indistinguishable from "that's really all of
      // them". fetchPlayerGames unions this against every previously-seen
      // game, so an early break here only ever risks missing brand-new
      // games for this one refresh, never erasing ones already known.
      break
    }
    all.push(...(json.results ?? []))
    cursor = json.nextCursor ?? null
    if (!cursor) break
  }
  return all
}

// A finished game can take a while to even appear here in the first place -
// OpenFront's own duration for a game reflects how long the connection
// stayed open (see fetchLastActionSeconds below), which suggests a game's
// record isn't necessarily finalized/listable until every player has
// actually left, not the moment the match is decided. That part is outside
// this site's control. What IS controllable is not stacking a long local
// cache on top of that: the general CACHE_TTL_MS (1 hour) was originally
// sized around elo updating hourly, not around how often a player's own
// list of played games changes, which is far more frequent. A shorter TTL
// here is safe now that bulk fetches are rate-limit-protected (see getJson's
// concurrency gate + retry in this file) - it was never the bottleneck.
const GAMES_CACHE_TTL_MS = 10 * 60 * 1000 // 10 minutes

// Shared per-member game-list cache (see supabase/schema.sql). Profiling a
// fully cold roster build (empty localStorage, 8 members) found this - not
// game-detail lookups - is the actual dominant cost of a first/cold page
// load: about half of OpenFront's own paginated `/games` responses came back
// 429 under that load, each one paying getJson's retry backoff before
// eventually succeeding, for a combined ~25-35s just to list everyone's
// games. scripts/refresh-details.mjs (a GitHub Actions cron, "every ~5
// minutes" but only guaranteed to run "at least this often" - real gaps of
// 50-90+ minutes have been observed) fetches every member's game list anyway
// (to know which games need detail caching) and writes that list here, so a
// visitor's browser can read it back in one query instead of repeating the
// same rate-limited pagination itself. Trusted regardless of how old the row
// is - see fetchSharedPlayerGamesBatch's own comment for why an age check
// here caused more harm than it prevented.
// No staleness check on this row (there used to be one, 1 hour): this used
// to make sense when a "too old" row fell back to a live fetch, getting
// fresher data as a consequence - but fetchPlayerGamesBatch/fetchPlayerGames
// no longer live-fetch at all (see their own comments), so discarding a
// stale-but-real row just replaced it with NOTHING instead of something
// fresher. Confirmed directly to cause exactly that in production: the
// 5-minute cron (refresh-details-cron.yml) is only GUARANTEED to run "at
// least this often" by GitHub Actions, and real gaps of 50-90+ minutes
// between runs were observed - past the old 1-hour cutoff, every member's
// row was being discarded at once, showing 0 wins clan-wide. Since this
// table only ever grows (see saveSharedPlayerGames/refresh-details.mjs's own
// union-before-upsert), trusting it regardless of age is always at least as
// correct as the alternative, and the cron still keeps it fresh whenever it
// does manage to run.
// Goes through GET /api/member-games (worker/memberGames.js, KV-cached per
// member) rather than querying Supabase directly - see that file's own
// comment for why it's shaped as per-member keys instead of one blob like
// cyn_roster_cache. Falls back to a direct Supabase read if the Worker
// route is ever unreachable.
async function fetchSharedPlayerGamesBatch(publicIds: string[]): Promise<Map<string, PlayerGame[]>> {
  const result = new Map<string, PlayerGame[]>()
  if (publicIds.length === 0) return result

  // A failed read is an error, not "nobody has games": the roster built from an empty answer showed 0 games for everybody (and locked everybody out
  // by the 7-day rule) and was saved as the last good copy. The callers decide what to do (the roster keeps its previous copy, a single member falls
  // back to live OpenFront data).
  // Asked in chunks: the Worker refuses more than 150 ids per request (413), and with 151 registered members one single request made every roster build
  // fail - the game lists, History and Events then showed nothing new.
  const CHUNK = 100
  const chunks: string[][] = []
  for (let i = 0; i < publicIds.length; i += CHUNK) chunks.push(publicIds.slice(i, i + CHUNK))
  const responses = await Promise.all(
    chunks.map(async (chunk) => {
      let res: Response
      try {
        res = await fetch(`/api/member-games?ids=${encodeURIComponent(chunk.join(','))}`)
      } catch {
        throw new Error('member_games_unreachable')
      }
      if (!res.ok) throw new Error(`member_games_${res.status}`)
      return (await res.json()) as Record<string, PlayerGame[]>
    }),
  )
  for (const data of responses) for (const [id, games] of Object.entries(data)) result.set(id, games)
  return result
}

// Unions with whatever's currently in the shared row before overwriting -
// without this, a browser whose own view of a player's history is narrower
// than what's already shared (its local cache is stale, or this pass's own
// live-fetch pagination cap came up short) would silently shrink the shared
// cache on write, making previously-counted wins disappear clan-wide.
// Confirmed directly against real data: cyn_member_snapshots' clan-wide
// all_wins total dropped on multiple real days, including one with the
// exact same member count both days - not a missing-coverage artifact, an
// actual shrink. mergeAndCacheGames's own local "lastGood" merge (see
// above) only protects THIS browser's local cache from this; the shared
// Supabase row needs its own read-before-write for the same guarantee.
async function saveSharedPlayerGames(_publicId: string, _games: PlayerGame[]): Promise<void> {
  // The shared per-member game lists are written by the scheduled scripts into D1 (see scripts/refresh-details.mjs);
  // browsers no longer upload them.
}

// Layers in every game this player has ever had successfully fetched before
// (no-expiry local cache) on top of whatever this pass found - a fetch that
// breaks off early after a failed page (see fetchGamesPaged) or a stale
// shared-cache miss only ever adds what it managed to get this time, it
// never removes anything a past successful fetch already found. This is
// what actually stops a member's win/loss counts from randomly dropping on
// one refresh and reappearing on the next: the visible list can only grow,
// never shrink, across refreshes.
function mergeAndCacheGames(publicId: string, freshGames: PlayerGame[]): PlayerGame[] {
  const lastGoodKey = `${CACHE_NS}:games:lastgood:${publicId}`
  const lastGood = cachePermGet<PlayerGame[]>(lastGoodKey)
  const byGame = new Map(freshGames.map((g) => [g.gameId, g] as const))
  if (lastGood.hit) {
    for (const g of lastGood.data) if (!byGame.has(g.gameId)) byGame.set(g.gameId, g)
  }
  const merged = [...byGame.values()]
  cacheSet(`${CACHE_NS}:games:${publicId}`, merged)
  cachePermSet(lastGoodKey, merged)
  return merged
}

async function fetchPlayerGamesLive(publicId: string, maxPages: number): Promise<PlayerGame[]> {
  const [main, ranked] = await Promise.all([
    fetchGamesPaged(publicId, null, maxPages),
    fetchGamesPaged(publicId, 'ranked', Math.ceil(maxPages / 2)),
  ])
  const byGame = new Map<string, PlayerGame>()
  for (const g of [...main, ...ranked]) byGame.set(g.gameId, g)
  const merged = mergeAndCacheGames(publicId, [...byGame.values()])
  // A short scan (Register's 3-page "is this really a CYN player" check) is
  // deliberately NOT written to the shared cache: scripts/refresh-details.mjs
  // stops paging as soon as a whole page is already known, so a truncated
  // row there made the cron treat the member as up to date and never
  // backfill their older history (confirmed: a member who registered this
  // way was missing ~40 of 47 clan team wins on the site).
  if (maxPages >= 25) saveSharedPlayerGames(publicId, merged)
  return merged
}

/**
 * The newest games of ONE player straight from OpenFront (two pages of each feed), for the access check of a member the scheduled jobs have not
 * loaded yet (a member who registered a minute ago). Not stored anywhere: the shared lists stay the job's.
 */
export async function fetchRecentPlayerGames(publicId: string): Promise<PlayerGame[]> {
  const [main, ranked] = await Promise.all([fetchGamesPaged(publicId, null, 2), fetchGamesPaged(publicId, 'ranked', 2)])
  const byGame = new Map<string, PlayerGame>()
  for (const g of [...main, ...ranked]) byGame.set(g.gameId, g)
  return [...byGame.values()]
}

/**
 * A player's full game history: the default feed (FFA/Team) merged with the
 * ranked feed (1v1), de-duplicated by gameId. Cached per player.
 */
export async function fetchPlayerGames(publicId: string, maxPages = 25): Promise<PlayerGame[]> {
  const key = `${CACHE_NS}:games:${publicId}`
  const cached = cacheGet<PlayerGame[]>(key, GAMES_CACHE_TTL_MS)
  if (cached) return cached

  const shared = await fetchSharedPlayerGamesBatch([publicId]).catch(() => new Map<string, PlayerGame[]>())
  const sharedGames = shared.get(publicId)
  if (sharedGames) return mergeAndCacheGames(publicId, sharedGames)

  return fetchPlayerGamesLive(publicId, maxPages)
}

/**
 * Bulk variant of fetchPlayerGames for buildRoster's up-front pass: resolves
 * every member still missing from their own local cache in ONE shared-cache
 * query instead of one live, rate-limited OpenFront pagination per member.
 *
 * Deliberately never falls back to a live fetch (unlike fetchPlayerGames,
 * used only for the single-member registration check) - this is the roster
 * page's hot path, hit by every visitor on every load. A member still
 * missing from the shared cache (brand new, or the 5-minute cron just
 * hasn't reached them yet) simply contributes no games THIS load; the cron
 * fills them in shortly after and the next load picks it up. That trade
 * (occasionally slightly stale over never live-fetching) is what actually
 * bounds page load time - see supabase/schema.sql's cyn_roster_cache notes
 * for the matching fix on the leaderboard side.
 */
export async function fetchPlayerGamesBatch(publicIds: string[]): Promise<Record<string, PlayerGame[]>> {
  const result: Record<string, PlayerGame[]> = {}
  const stillNeeded: string[] = []
  for (const id of publicIds) {
    const cached = cacheGet<PlayerGame[]>(`${CACHE_NS}:games:${id}`, GAMES_CACHE_TTL_MS)
    if (cached) result[id] = cached
    else stillNeeded.push(id)
  }
  if (stillNeeded.length === 0) return result

  const shared = await fetchSharedPlayerGamesBatch(stillNeeded)
  for (const id of stillNeeded) {
    const games = shared.get(id)
    if (games) result[id] = mergeAndCacheGames(id, games)
  }
  return result
}

// ── Game detail (players + their clan tags, for team co-op detection) ───────

export interface GamePlayerStat {
  clientID: string
  username: string
  clanTag: string | null
  // Which team this player was placed on - present on ranked 2v2 games,
  // confirmed absent (undefined) on many unranked "auto-teams" lobbies
  // (Trios/Quads/etc), so callers can't assume it's always there.
  teamIndex?: number
  stats?: {
    attacks?: string[]
    gold?: string[]
    kills?: { victim: string; tick: string }[]
    killedAt?: string | null
    finalTiles?: string | null
    conquests?: string[]
  }
}

export interface GameDetail {
  gameId: string
  map: string
  gameType: string // "Public" | "Singleplayer" | "Private"
  nations: string // "enabled" | "disabled"
  bots: number
  durationSeconds: number
  numTurns: number
  // Every winning player's clientID - one for a solo win (1v1/FFA), several
  // for a team win. OpenFront's own raw `winner` field has two incompatible
  // shapes depending on mode: `["player", clientID]` for a solo win, or
  // `["team", teamLabel, ...clientIds]` for a team win (confirmed directly
  // against real games of both kinds) - parsed into this one uniform shape
  // once, here, so nothing downstream has to know about that difference.
  winnerClientIds: string[]
  // How many teams this game had, or null if undeterminable/not a scorable
  // Team game (see deriveNumTeams above) - needed to compute any clan's
  // (not just [CYN]'s) own Win Score/Loss Score for this specific game,
  // straight from this cached detail with no extra fetch.
  numTeams: number | null
  /** Ranked ladder of the game ('1v1', '2v2', 'ffa', 'clanwars' or 'unranked'); missing in reports cached before it was kept. */
  rankedType?: string | null
  /** 'Compact' or 'Normal'; missing in reports cached before it was kept. */
  mapSize?: string | null
  start: number
  players: GamePlayerStat[]
}

/**
 * Bulk variant of fetchSharedGameDetail - one request for many games instead
 * of one round-trip per game. Goes through GET /api/game-detail
 * (worker/gameDetail.js, KV-cached) rather than querying Supabase directly -
 * built after confirming this table (large: ~60KB/row, see buildRoster's own
 * "292 lookups" comment in stats.ts) was the dominant cause of a real
 * Supabase egress-quota overage. Falls back to a direct Supabase read if the
 * Worker route is ever unreachable, same pattern as fetchClanScoreLedger/
 * fetchSharedPlayerGamesBatch.
 */
async function fetchSharedGameDetailsBatch(gameIds: string[]): Promise<Map<string, GameDetail>> {
  const result = new Map<string, GameDetail>()
  if (gameIds.length === 0) return result

  // Chunked under the Worker's per-request id cap (worker/gameDetail.js's
  // MAX_IDS_PER_REQUEST = 200) - a roster build can need ~300 games at once.
  try {
    const CHUNK = 150
    const chunks: string[][] = []
    for (let i = 0; i < gameIds.length; i += CHUNK) chunks.push(gameIds.slice(i, i + CHUNK))
    const responses = await Promise.all(chunks.map((c) => fetch(`/api/game-detail?ids=${encodeURIComponent(c.join(','))}`)))
    if (responses.every((r) => r.ok)) {
      for (const res of responses) {
        const data = (await res.json()) as Record<string, GameDetail>
        for (const [gameId, detail] of Object.entries(data)) result.set(gameId, detail)
      }
      return result
    }
  } catch {
    // the Worker route is unreachable - the caller falls back to a live OpenFront fetch
  }
  return result
}

/** Single-game variant of fetchSharedGameDetailsBatch, for the one-off "visitor clicked a specific game" path. */
async function fetchSharedGameDetail(gameId: string): Promise<GameDetail | null> {
  const result = await fetchSharedGameDetailsBatch([gameId])
  return result.get(gameId) ?? null
}

function saveSharedGameDetail(_gameId: string, _detail: GameDetail): void {
  // Written by the scheduled scripts into D1; browsers no longer upload game details.
}

/**
 * Full post-game report for one game (players + per-player stats). A
 * finished game's own record never changes, so this is cached forever, not
 * on the usual TTL - see the note above cachePermGet. Checked in order:
 * this browser's own permanent cache, then the cyn_game_detail_cache table
 * shared across every visitor (and kept warm by a daily Cron backfill - see
 * api/cron/refresh-details.js), and only as a last resort a live fetch from
 * OpenFront's own rate-limited API. A genuinely-absent game (no `info` in an
 * otherwise successful response) is a stable "no" worth caching too; a
 * network/rate-limit failure is not, so it's retried on the next call
 * instead of getting stuck.
 */
// Fixed team-size presets OpenFront's own "auto-teams" lobby types use -
// confirmed against real cached games: numTeams for these isn't given
// directly (unlike a ranked 2v2 game, where playerTeams is already the
// literal team count "2"), so it has to be derived from how many humans
// were in the lobby divided into groups of this size. Lives here (not
// clanScore.ts, which needs it too) since it's fundamentally about parsing
// OpenFront's own game shape - clanScore.ts imports it from here instead of
// its own copy, avoiding a circular import (clanScore.ts already imports
// PlayerGame from this file).
const TEAM_SIZE_PRESETS: Record<string, number> = { Duos: 2, Trios: 3, Quads: 4 }

// A game's own playerTeams field (not real player-vs-player teams) puts
// every human on one side against AI "nations" - the whole lobby is
// effectively a single giant stack, which the clan-scoring formula was
// never meant to score (confirmed live: this string shows up as a real
// playerTeams value in cached Team-mode games).
const EXCLUDED_PLAYER_TEAMS = 'Humans Vs Nations'

/**
 * How many teams a game had, or null if it can't be determined (missing
 * data) or the game is explicitly excluded from clan scoring. playerTeams is
 * a string that's EITHER the literal team count as digits (e.g. "2", "63" -
 * confirmed on both ranked 2v2 games and large unranked lobbies) OR one of
 * the fixed size-preset names above, never both in the same game.
 */
export function deriveNumTeams(playerTeams: string | null, totalPlayerCount: number | null): number | null {
  if (!playerTeams || playerTeams === EXCLUDED_PLAYER_TEAMS) return null
  if (/^\d+$/.test(playerTeams)) return Number(playerTeams)
  const presetSize = TEAM_SIZE_PRESETS[playerTeams]
  if (presetSize && totalPlayerCount) return Math.max(1, Math.round(totalPlayerCount / presetSize))
  return null
}

/**
 * OpenFront's raw `winner` field has two incompatible shapes: a solo win
 * (1v1/FFA) is `["player", clientID]`, a team win is
 * `["team", teamLabel, ...clientIds]` - confirmed directly against real
 * games of both kinds. Using `winner[1]` unconditionally (the old code here)
 * grabbed a human-readable team NAME string like "Red" for a team win, not a
 * clientID - it could never match any real player, silently making every
 * team game's "Winner" show "-" and every row's isWinner flag false.
 */
function parseWinnerClientIds(winner: [string, ...string[]] | null | undefined): string[] {
  if (!Array.isArray(winner)) return []
  return winner[0] === 'team' ? winner.slice(2) : winner[0] === 'player' ? winner.slice(1, 2) : []
}

// The actual "go ask OpenFront" path, shared by fetchGameDetail and
// fetchGameDetailsBatch below - assumes the caller already checked both the
// local permanent cache and the shared cyn_game_detail_cache table (or its
// batch equivalent) and found nothing, so it only ever does the expensive
// live fetch, never a redundant re-check of either cache.
async function fetchGameDetailLive(gameId: string): Promise<GameDetail | null> {
  const key = `${CACHE_NS}:detail:${gameId}`
  const json = (await getJson(`${API_BASE}/public/game/${encodeURIComponent(gameId)}?turns=false`).catch(() => null)) as {
    info?: {
      gameID?: string
      duration?: number
      num_turns?: number
      start?: number
      winner?: [string, ...string[]] | null
      // Either the literal team count (a ranked 2v2 game) or a size-preset
      // name like "Trios" (an unranked auto-teams lobby) - see
      // deriveNumTeams's own comment. Can come through as either a number or
      // a string depending on which, so normalized to a string below before
      // parsing either way.
      config?: { gameMap?: string; gameMapSize?: string; gameType?: string; nations?: string; bots?: number; playerTeams?: string | number; rankedType?: string }
      players?: GamePlayerStat[]
    }
  } | null
  if (json === null) return null // fetch failed - not cached, try again next time

  const info = json.info
  const detail: GameDetail | null = info
    ? {
        gameId: info.gameID ?? gameId,
        map: info.config?.gameMap ?? '?',
        gameType: info.config?.gameType ?? '?',
        nations: info.config?.nations ?? '?',
        bots: info.config?.bots ?? 0,
        durationSeconds: info.duration ?? 0,
        numTurns: info.num_turns ?? 0,
        winnerClientIds: parseWinnerClientIds(info.winner),
        numTeams: deriveNumTeams(info.config?.playerTeams != null ? String(info.config.playerTeams) : null, info.players?.length ?? null),
        rankedType: info.config?.rankedType ?? null,
        mapSize: info.config?.gameMapSize ?? null,
        start: info.start ?? 0,
        players: info.players ?? [],
      }
    : null
  cachePermSet(key, detail)
  if (detail) saveSharedGameDetail(gameId, detail)
  return detail
}

/**
 * The map size ('Compact' / 'Normal') of one game, for the game tables. Reports cached before the size was kept do not
 * have it, so it is read from OpenFront once per game and kept in this browser for good; null when it cannot be read.
 */
export async function fetchGameMapSize(gameId: string): Promise<string | null> {
  const key = `${CACHE_NS}:mapsize:${gameId}`
  const cached = cachePermGet<string | null>(key)
  if (cached.hit) return cached.data
  const json = (await getJson(`${API_BASE}/public/game/${encodeURIComponent(gameId)}?turns=false`).catch(() => null)) as { info?: { config?: { gameMapSize?: string } } } | null
  if (json === null) return null // failed: try again next time
  const size = json.info?.config?.gameMapSize ?? null
  cachePermSet(key, size)
  return size
}

export async function fetchGameDetail(gameId: string): Promise<GameDetail | null> {
  const key = `${CACHE_NS}:detail:${gameId}`
  const cached = cachePermGet<GameDetail | null>(key)
  if (cached.hit) return cached.data

  const shared = await fetchSharedGameDetail(gameId)
  if (shared) {
    cachePermSet(key, shared)
    return shared
  }

  return fetchGameDetailLive(gameId)
}

/**
 * Bulk variant of fetchGameDetail for buildRoster's up-front pass: resolves
 * every game still missing from the browser's own permanent cache with ONE
 * shared-cache query instead of one Supabase round-trip per game (this used
 * to be a plain Promise.all of individual fetchGameDetail calls, which meant
 * a roster with e.g. 150 games needing detail fired 150 separate Supabase
 * requests just to find out most of them were already sitting in the shared
 * cache).
 *
 * Deliberately never falls back to a live fetch (unlike single-item
 * fetchGameDetail, used only when a visitor clicks one specific game) - same
 * reasoning as fetchPlayerGamesBatch above: this is the roster hot path, and
 * every caller already treats a missing entry in the returned map as "no
 * detail available" (renders "-" for kills/gold) rather than an error, so
 * this degrades gracefully. scripts/refresh-details.mjs's wantDetail
 * selection mirrors buildRoster's own (see RECENT_DETAIL_COUNT in
 * src/lib/stats.ts) so a game missing here should only ever be a brief,
 * self-healing gap until the next cron tick.
 */
export async function fetchGameDetailsBatch(gameIds: string[]): Promise<Map<string, GameDetail | null>> {
  const result = new Map<string, GameDetail | null>()
  const needsLookup: string[] = []
  for (const id of gameIds) {
    const cached = cachePermGet<GameDetail | null>(`${CACHE_NS}:detail:${id}`)
    if (cached.hit) result.set(id, cached.data)
    else needsLookup.push(id)
  }
  if (needsLookup.length === 0) return result

  const shared = await fetchSharedGameDetailsBatch(needsLookup)
  for (const id of needsLookup) {
    const detail = shared.get(id)
    if (detail) {
      cachePermSet(`${CACHE_NS}:detail:${id}`, detail)
      result.set(id, detail)
    }
  }
  return result
}

/** What the roster needs of one game report: the length and, per player of the clan (or asked for by name), the few numbers behind kills/gold/troops. */
export interface RosterGameDetail {
  durationSeconds: number
  /** Whether anybody in the full report has stats (a player without any never spawned); missing in reports kept before it was added. */
  anyStats?: boolean
  players: { clientID: string; username: string; clanTag: string | null; hasStats: boolean; kills: number; gold: number; out: number; inc: number }[]
}

const ROSTER_DETAIL_KEY = `roster-detail-v1`

function slimRosterDetail(d: GameDetail, clanTag: string, names: Set<string>): RosterGameDetail {
  const players: RosterGameDetail['players'] = []
  for (const p of d.players) {
    if (p.clanTag !== clanTag && !names.has(p.username)) continue
    const s = p.stats
    players.push({
      clientID: p.clientID,
      username: p.username,
      clanTag: p.clanTag,
      hasStats: !!s,
      kills: s?.kills?.length ?? 0,
      gold: (s?.gold ?? []).reduce((sum, x) => sum + Number(x || 0), 0),
      out: Number(s?.attacks?.[0] ?? 0),
      inc: Number(s?.attacks?.[1] ?? 0),
    })
  }
  return { durationSeconds: d.durationSeconds, anyStats: d.players.some((p) => !!p.stats), players }
}

// The full reports that older versions kept in localStorage (a few MB the page holds in memory all the time); nothing needs them kept any more.
function dropOldFullReports() {
  const FLAG = `${CACHE_NS}:full-reports-dropped`
  try {
    if (localStorage.getItem(FLAG)) return
    const prefix = `${CACHE_NS}:detail:`
    for (const k of Object.keys(localStorage)) if (k.startsWith(prefix)) localStorage.removeItem(k)
    localStorage.setItem(FLAG, '1')
  } catch {
    /* blocked storage */
  }
}

/**
 * The game reports for the roster build, boiled down to RosterGameDetail. A full report is ~30 KB and a roster build wants a few hundred of
 * them, which used to be ~60 MB of JSON downloaded, parsed and thrown away on every load and every background reload (the full reports do not
 * fit into the browser's storage, so they were never kept). The small versions are kept, so after the first visit only new games are fetched,
 * and the reports are handled one batch at a time so the memory peak stays small.
 * wanted: game id -> the names the roster looks for in that game (besides everybody with the clan tag).
 */
export async function fetchRosterDetailsBatch(wanted: Map<string, Set<string>>, clanTag: string): Promise<Map<string, RosterGameDetail>> {
  const result = new Map<string, RosterGameDetail>()
  dropOldFullReports()
  const kept = (await idbGet<Record<string, RosterGameDetail>>(ROSTER_DETAIL_KEY)) ?? {}
  const missing: string[] = []
  for (const id of wanted.keys()) {
    if (kept[id]) result.set(id, kept[id])
    else missing.push(id)
  }
  if (missing.length === 0) return result

  const CHUNK = 100
  let added = false
  for (let i = 0; i < missing.length; i += CHUNK) {
    const ids = missing.slice(i, i + CHUNK)
    try {
      const res = await fetch(`/api/game-detail?ids=${encodeURIComponent(ids.join(','))}`)
      if (!res.ok) continue
      const data = (await res.json()) as Record<string, GameDetail>
      for (const [id, detail] of Object.entries(data)) {
        const slim = slimRosterDetail(detail, clanTag, wanted.get(id) ?? new Set())
        result.set(id, slim)
        kept[id] = slim
        added = true
      }
    } catch {
      // the Worker route is unreachable: those games simply show "-" until the next build
    }
  }
  if (added) {
    // only games the roster still asks for stay (games that dropped out of its window are forgotten)
    const keep: Record<string, RosterGameDetail> = {}
    for (const id of wanted.keys()) if (kept[id]) keep[id] = kept[id]
    await idbPut(ROSTER_DETAIL_KEY, keep)
  }
  return result
}

// OpenFront's server ticks the simulation on a fixed 100ms interval
// (ServerEnv.turnIntervalMs() in their source - always 10 turns/second),
// it's not something to derive per-game. Deriving it from num_turns/duration
// instead is wrong whenever `duration` includes anything beyond pure
// ticking, which is exactly what happened on a real submitted run: that game
// computed to only 8.78 turns/sec that way, turning turn 3771 into 7:09
// instead of the correct 6:17.
const SERVER_TICKS_PER_SECOND = 10

// Every game starts with a spawn-phase countdown (picking where to land)
// before the match clock a player actually experiences starts moving - the
// engine's own config (Config.numSpawnPhaseTurns()) returns 100 turns (10s)
// for a Singleplayer game specifically, which every speedrun submission is
// (verifySpeedrun requires it). That countdown is included in a turn's raw
// turnNumber, so converting turnNumber straight to seconds over-counts every
// run by exactly this much - confirmed against two real submitted runs
// (previously stored as 6:17/5:45, real in-game times 6:07/5:35 - both off
// by precisely 10s, i.e. 100 ticks).
export const SINGLEPLAYER_SPAWN_PHASE_TURNS = 100

/**
 * The `duration` OpenFront reports is how long the connection stayed open,
 * NOT how long it took to win - a player can win, then leave the game/replay
 * running (watching, idle, disconnect delay), inflating `duration` well past
 * the actual result. Confirmed on a real submitted run: last real action at
 * turn 3771 (~6:17 before the spawn-phase correction, 6:07 after) but
 * reported duration was 18:18.
 *
 * This walks the turn log backwards for the last turn with a real action
 * (anything besides "mark_disconnected", which fires continuously even while
 * idle), converts its turn number to seconds using the server's fixed tick
 * rate, and subtracts the spawn-phase countdown - giving the actual
 * time-to-decide a player would see on their own in-game clock, not
 * time-to-disconnect and not time-including-the-pre-match-countdown.
 */
export async function fetchLastActionSeconds(gameId: string): Promise<number | null> {
  const key = `${CACHE_NS}:lastaction:${gameId}`
  const cached = cachePermGet<number | null>(key)
  if (cached.hit) return cached.data

  const json = (await getJson(`${API_BASE}/public/game/${encodeURIComponent(gameId)}?turns=true`).catch(() => null)) as {
    turns?: { turnNumber: number; intents?: { type: string }[] }[]
  } | null
  if (json === null) return null // fetch failed - not cached, try again next time

  const turns = json.turns ?? []
  let seconds: number | null = null
  for (let i = turns.length - 1; i >= 0; i--) {
    const real = (turns[i].intents ?? []).some((x) => x.type !== 'mark_disconnected')
    if (real) {
      seconds = Math.max(0, turns[i].turnNumber - SINGLEPLAYER_SPAWN_PHASE_TURNS) / SERVER_TICKS_PER_SECOND
      break
    }
  }
  cachePermSet(key, seconds)
  return seconds
}

export async function fetchGameClanTags(gameId: string): Promise<string[]> {
  const key = `${CACHE_NS}:game:${gameId}`
  const cached = cachePermGet<string[]>(key)
  if (cached.hit) return cached.data

  const json = (await getJson(`${API_BASE}/public/game/${encodeURIComponent(gameId)}?turns=false`).catch(() => null)) as {
    info?: { players?: Array<{ clanTag?: string | null }> }
  } | null
  if (json === null) return [] // fetch failed - not cached, try again next time

  const tags = (json.info?.players ?? []).map((p) => p.clanTag ?? '').filter(Boolean)
  cachePermSet(key, tags)
  return tags
}

/**
 * Every player who shared a specific game's registered members' own team -
 * not just the ones who registered on this site, for a "who was actually in
 * this with us" display (see History.tsx/MemberProfile.tsx/Home.tsx's
 * recent-games tables). A win reconstructs the team exactly, straight from
 * winnerClientIds (every winner IS the winning team, full stop). A loss
 * doesn't need a per-game teamIndex at all: every player carrying the same
 * [CYN] tag is guaranteed to be on the same team as every other (confirmed
 * explicitly - the clan tag itself IS the team assignment for these
 * players), so the full clan-tagged roster in the game IS the losing team.
 */
export function teamRosterNames(detail: GameDetail, won: boolean, ourMemberNames: string[]): string[] | null {
  const winnerSet = new Set(detail.winnerClientIds)
  const team = won ? detail.players.filter((p) => winnerSet.has(p.clientID)) : detail.players
  // An empty result here means winnerClientIds itself is missing/broken
  // (e.g. a cached detail written before that field existed, not yet
  // reached by the backfill) rather than a real "nobody won" case - null
  // signals the caller to fall back to the registered-member names instead
  // of rendering a blank Player cell.
  const names = ourPlayerNames(team, ourMemberNames)
  return names.length > 0 ? names : null
}

/** Only our own players (registered, or tagged [CYN] but not on the site) - randoms and other clans' players aren't listed. */
function ourPlayerNames(team: GamePlayerStat[], ourMemberNames: string[]): string[] {
  const ours = new Set(ourMemberNames.map((n) => n.toLowerCase()))
  return team.filter((p) => p.clanTag === CLAN_TAG || ours.has(p.username.toLowerCase())).map((p) => p.username)
}

/** "Zilka, Sweeper, deshack" up to `maxNames`, else "Zilka, Sweeper, deshack +4" for a bigger team. */
export function fmtTeamRoster(names: string[], maxNames = 6): string {
  names = names.map(cleanDisplayName)
  if (names.length <= maxNames) return names.join(', ')
  return `${names.slice(0, maxNames - 1).join(', ')} +${names.length - (maxNames - 1)}`
}

/**
 * Team games that OpenFront does not count as clan sessions: ranked 2v2 and clan wars. For reports cached before the
 * ranked type was kept, a 4-player game with two teams is taken for a 2v2.
 */
export function isUnscoredTeamGame(d: Pick<GameDetail, 'rankedType' | 'numTeams' | 'players'>): boolean {
  if (d.rankedType) return d.rankedType === '2v2' || d.rankedType === 'clanwars'
  return d.numTeams === 2 && d.players.length === 4
}
