// GET /api/overlay?id=<openfront id>&since=<ms>: what the OBS stream overlay (/overlay/<id>) shows for one player -
// ranked place and Elo, the FFA rating with its tier, the games since the stream day began, the newest results and the
// rating changes.
//
// Any OpenFront player can use it (streamers outside the clan too). Members also get our stored game list, their
// picture and the record of past seasons. To stay gentle with OpenFront, answers are kept per player for a short time,
// the router puts an edge cache in front, and the number of new players outside the clan looked up per minute is capped.
import { d1Blob, d1MemberGames } from './hotStore.js'

const PLAYER_ID = /^[A-Za-z0-9_-]{4,40}$/
const UA = 'CynosureClanSite (cynclan.com)'
const MAX_SPAN_MS = 48 * 3600_000 // a stream "day" never reaches further back
const RECENT = 15
const LIVE_PAGES_MEMBER = 2 // the rest of the day is in our stored list
const LIVE_PAGES_OTHER = 6 // about 60 games
export const OUTSIDERS_PER_MINUTE = 60

// per Worker instance
const cache = new Map()
let budget = { minute: 0, count: 0 }
export function resetOverlayCaches() {
  cache.clear()
  budget = { minute: 0, count: 0 }
  seasonsCache = { at: 0, list: [] }
}
function keep(key, value) {
  if (cache.size >= 1000) cache.clear()
  cache.set(key, { at: Date.now(), value })
  return value
}
function kept(key, ttl) {
  const hit = cache.get(key)
  return hit && Date.now() - hit.at < ttl ? hit.value : undefined
}

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** 1v1 / 2v2 / ffa / team - the ranked queues by their type, everything else by its mode. */
export function ladderOf(g) {
  if (g.rankedType === '1v1' || g.rankedType === '2v2') return g.rankedType
  return g.mode === 'Team' ? 'team' : 'ffa'
}

async function liveGames(id, since, maxPages) {
  const known = kept(`games:${id}`, 40_000)
  if (known && known.since <= since) return known.games
  const games = []
  let cursor = null
  for (let page = 0; page < maxPages; page++) {
    const body = await openfront(`/public/player/${id}/games${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`)
    const results = body.results ?? []
    games.push(...results)
    cursor = body.nextCursor ?? null
    if (!cursor || (games.length >= RECENT && results.every((g) => Date.parse(g.start) < since))) break
  }
  return keep(`games:${id}`, { since, games }).games
}

/**
 * The place of a player in a finished free-for-all, counted among the people who really played: everybody still in the
 * game when they were knocked out is ahead of them. Who survived to the end without winning is ranked by land.
 */
export function placeIn(info, id) {
  const played = (info?.players ?? []).filter((p) => p.stats && Object.keys(p.stats).length > 0)
  const me = played.find((p) => p.publicID === id)
  if (!me) return null
  const knockedOut = (p) => p.stats.killedAt != null
  const land = (p) => Number(p.stats.finalTiles) || 0
  const winner = info.winner?.[0] === 'player' ? info.winner[1] : null
  const ahead = knockedOut(me)
    ? (p) => !knockedOut(p) || Number(p.stats.killedAt) > Number(me.stats.killedAt)
    : (p) => !knockedOut(p) && (p.clientID === winner || land(p) > land(me))
  return 1 + played.filter((p) => p !== me && ahead(p)).length
}

// A finished game never changes, so its place is kept for good: per instance and in the edge cache.
const PLACES_PER_REQUEST = 4 // new game records (about 100 KB each) fetched per answer, the rest follows with the next
const placeKey = (gameId, id) => `https://overlay.cache/place/${encodeURIComponent(gameId)}/${encodeURIComponent(id)}`

async function knownPlace(gameId, id) {
  const here = cache.get(`place:${gameId}:${id}`)
  if (here) return here.value
  const hit = await globalThis.caches?.default?.match(placeKey(gameId, id))
  return hit ? keep(`place:${gameId}:${id}`, await hit.json()) : undefined
}

async function placesFor(id, games) {
  const places = new Map()
  const missing = []
  for (const g of games) {
    const known = await knownPlace(g.gameId, id).catch(() => undefined)
    if (known !== undefined) places.set(g.gameId, known)
    else missing.push(g.gameId)
  }
  await Promise.all(
    missing.slice(0, PLACES_PER_REQUEST).map(async (gameId) => {
      try {
        const record = await openfront(`/public/game/${encodeURIComponent(gameId)}?turns=false`)
        const place = keep(`place:${gameId}:${id}`, placeIn(record.info, id))
        places.set(gameId, place)
        await globalThis.caches?.default?.put(placeKey(gameId, id), new Response(JSON.stringify(place), { headers: { 'Cache-Control': 'public, max-age=2592000' } }))
      } catch (err) {
        console.error('overlay: game record unavailable:', err?.message ?? err)
      }
    }),
  )
  return places
}

async function openfront(path) {
  const res = await fetch(`https://api.openfront.io${path}`, { headers: { Accept: 'application/json', 'User-Agent': UA }, signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw Object.assign(new Error(`openfront ${res.status} for ${path}`), { status: res.status })
  return res.json()
}

/**
 * From the player's public profile: the name, the FFA rating (rating and tier, e.g. "Diamond I" ... "Grandmaster"; null
 * without rated games), the all-time ranked record and the places in past seasons. null when there is no such player.
 */
async function profileOf(id) {
  const known = kept(`profile:${id}`, 60_000)
  if (known !== undefined) return known
  let p
  try {
    p = await openfront(`/public/player/${id}`)
  } catch (err) {
    if (err.status === 404) return keep(`profile:${id}`, null)
    throw err
  }
  const f = p.ffaRating
  const career = (ladder) => ({ wins: Number(p.stats?.Ranked?.[ladder]?.wins) || 0, losses: Number(p.stats?.Ranked?.[ladder]?.losses) || 0 })
  return keep(`profile:${id}`, {
    name: typeof p.username === 'string' ? p.username : id,
    ffa: f && Number.isFinite(f.rating) ? { rating: Math.round(f.rating), tier: typeof f.tier === 'string' ? f.tier : null, games: Number(f.games) || 0 } : null,
    career: { '1v1': career('1v1'), '2v2': career('2v2') },
    seasonResults: Array.isArray(p.seasonResults) ? p.seasonResults : [],
  })
}

// The ranked (1v1 / 2v2) seasons change every few weeks: asked once an hour per Worker instance.
let seasonsCache = { at: 0, list: [] }
async function rankedSeasons() {
  if (Date.now() - seasonsCache.at < 3600_000) return seasonsCache.list
  const list = ((await openfront('/public/ranked/seasons')).seasons ?? []).filter((s) => Number.isFinite(s.number) && Number.isFinite(Date.parse(s.startDate)))
  seasonsCache = { at: Date.now(), list }
  return list
}

/** The running season and the last one that ended, with their time windows. */
export function pickSeasons(list, now) {
  const windowed = list.map((s) => ({ number: s.number, from: Date.parse(s.startDate), to: s.endDate ? Date.parse(s.endDate) + 86_400_000 : Infinity }))
  return {
    current: windowed.find((s) => s.from <= now && now < s.to) ?? null,
    last: windowed.filter((s) => s.to <= now).sort((a, b) => b.number - a.number)[0] ?? null,
  }
}

/** Wins and losses of both ranked queues between two moments. */
function rankedRecord(games, season) {
  const out = { '1v1': { wins: 0, losses: 0 }, '2v2': { wins: 0, losses: 0 } }
  for (const g of games) {
    const t = Date.parse(g.start)
    if (!season || t < season.from || t >= season.to || !(g.rankedType in out)) continue
    out[g.rankedType][g.result === 'victory' ? 'wins' : 'losses']++
  }
  return out
}

/** The member's Discord icon (the player-card picture); without one the own upload. */
function avatarOf(id, member) {
  if (/^[a-z0-9_]{6,64}$/.test(member.discord_avatar ?? '')) return `/api/avatars/${id}?v=${member.discord_avatar}`
  return /^\/api\/screenshots\/profiles\/[A-Za-z0-9_.-]+\.(png|jpg|webp|gif)$/.test(member.avatar_url ?? '') ? member.avatar_url : null
}

/** Elo change per ladder over the given games, from the ranked feed (null when none of them has one). */
async function eloChanges(env, id, gameIds) {
  const sum = { '1v1': null, '2v2': null }
  for (let i = 0; i < gameIds.length; i += 90) {
    const ids = gameIds.slice(i, i + 90)
    const { results } = await env.DB.prepare(`SELECT ladder, players FROM cyn_ranked_matches WHERE game_id IN (${ids.map(() => '?').join(',')})`)
      .bind(...ids)
      .all()
    for (const row of results ?? []) {
      if (!(row.ladder in sum)) continue
      let players = []
      try {
        players = JSON.parse(row.players)
      } catch {
        continue
      }
      const me = players.find((p) => p.id === id && typeof p.d === 'number')
      if (me) sum[row.ladder] = (sum[row.ladder] ?? 0) + me.d
    }
  }
  return sum
}

export async function handleOverlay(request, env) {
  if (request.method !== 'GET') return json(405, { error: 'method_not_allowed' })
  const q = new URL(request.url).searchParams
  const id = q.get('id') ?? ''
  if (!PLAYER_ID.test(id)) return json(400, { error: 'bad_id' })
  if (!env.DB || !env.HOT_DB) return json(503, { error: 'not_configured' })
  const now = Date.now()
  const wanted = Number(q.get('since'))
  const since = Number.isFinite(wanted) && wanted > 0 ? Math.max(wanted, now - MAX_SPAN_MS) : now - 24 * 3600_000

  const member = await env.DB.prepare('SELECT in_game_name, discord_avatar, avatar_url FROM cyn_members WHERE openfront_id = ? LIMIT 1').bind(id).first()
  if (!member && kept(`profile:${id}`, 60_000) === undefined) {
    const minute = Math.floor(now / 60_000)
    if (budget.minute !== minute) budget = { minute, count: 0 }
    if (++budget.count > OUTSIDERS_PER_MINUTE) return json(429, { error: 'busy' })
  }
  let player = null
  let playerFailed = false
  try {
    player = await profileOf(id)
  } catch (err) {
    console.error('overlay: player profile unavailable:', err?.message ?? err)
    playerFailed = true
  }
  if (!member && playerFailed) return json(502, { error: 'unavailable' })
  if (!member && !player) return json(404, { error: 'unknown_player' })

  let stale = false
  const byId = new Map()
  if (member) {
    try {
      const stored = (await d1MemberGames(env, [id])).get(id)
      for (const g of stored ? JSON.parse(stored) : []) byId.set(g.gameId, g)
    } catch (err) {
      console.error('overlay: stored games unavailable:', err?.message ?? err)
    }
  }
  try {
    for (const g of await liveGames(id, since, member ? LIVE_PAGES_MEMBER : LIVE_PAGES_OTHER)) byId.set(g.gameId, g)
  } catch (err) {
    console.error('overlay: live games unavailable:', err?.message ?? err)
    stale = true
  }

  // Finished public games only (no solo, no private lobbies), newest first.
  const all = [...byId.values()]
    .filter((g) => g.type === 'Public' && (g.result === 'victory' || g.result === 'defeat'))
    .sort((a, b) => Date.parse(b.start) - Date.parse(a.start))
  const shown = all.filter((g, i) => i < RECENT || Date.parse(g.start) >= since)

  let board = {}
  try {
    board = JSON.parse((await d1Blob(env, 'ranked')) ?? '{}')
  } catch {
    /* no board stored yet */
  }
  const place = (field) => {
    const e = board[field]?.[id]
    return e ? { rank: e.rank, elo: Math.round(e.elo) } : null
  }

  const session = all.filter((g) => Date.parse(g.start) >= since)
  const sessionRanked = session.filter((g) => g.rankedType === '1v1' || g.rankedType === '2v2').map((g) => g.gameId)
  const delta = await eloChanges(env, id, sessionRanked).catch(() => ({ '1v1': null, '2v2': null }))

  // The rated FFA games carry their own change, so it is exact.
  const rated = session.filter((g) => Number.isFinite(g.ffaRating?.before) && Number.isFinite(g.ffaRating?.after))
  delta.ffa = rated.length ? Math.round(rated.reduce((sum, g) => sum + g.ffaRating.after - g.ffaRating.before, 0)) : null
  const ffa = player?.ffa ? { ...player.ffa, rank: board.ranked_ffa?.[id]?.rank ?? null } : null

  const seasons = pickSeasons(
    await rankedSeasons().catch((err) => {
      console.error('overlay: seasons unavailable:', err?.message ?? err)
      return []
    }),
    now,
  )
  // This season's ranked record: the board (top 100) or our stored games, whichever knows more. Outsiders below the top
  // 100 have neither - unless they never played that queue, the page then shows the all-time record instead.
  const record = rankedRecord(all, seasons.current)
  const seasonOf = (ladder) => {
    const e = board[`ranked_${ladder}`]?.[id]
    const official = e && Number.isFinite(e.wins) && Number.isFinite(e.losses) ? { wins: e.wins, losses: e.losses } : null
    const own = member ? record[ladder] : null
    if (official && own) return own.wins + own.losses > official.wins + official.losses ? own : official
    const career = player?.career[ladder]
    return official ?? own ?? (career && career.wins + career.losses === 0 ? career : null)
  }

  let lastSeason = null
  if (seasons.last) {
    const past = member ? rankedRecord(all, seasons.last) : null
    const of = (ladder) => {
      const r = player?.seasonResults.find((x) => x.season === seasons.last.number && x.ladder === ladder)
      const games = past?.[ladder]
      if (!r && !(games && games.wins + games.losses > 0)) return null
      return { rank: r?.rank ?? null, rating: Number.isFinite(r?.rating) ? Math.round(r.rating) : null, wins: games?.wins ?? null, losses: games?.losses ?? null }
    }
    lastSeason = { number: seasons.last.number, ladders: { '1v1': of('1v1'), '2v2': of('2v2') } }
  }

  // lost free-for-alls say which place it was
  const places = await placesFor(id, shown.slice(0, RECENT).filter((g) => ladderOf(g) === 'ffa' && g.result === 'defeat'))

  return json(200, {
    name: member?.in_game_name ?? player.name,
    avatar: member ? avatarOf(id, member) : null,
    season: { '1v1': seasonOf('1v1'), '2v2': seasonOf('2v2') },
    career: player?.career ?? null,
    currentSeason: seasons.current?.number ?? null,
    lastSeason,
    since,
    stale,
    ladders: { '1v1': place('ranked_1v1'), '2v2': place('ranked_2v2') },
    ffa,
    delta,
    games: shown.map((g) => ({ start: g.start, ladder: ladderOf(g), won: g.result === 'victory', map: g.map, place: places.get(g.gameId) ?? null })),
  })
}
