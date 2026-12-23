// GET /api/overlay?id=<openfront id>&since=<ms>: what the OBS stream overlay (/overlay/<id>) shows for one member -
// ranked place and Elo, the FFA rating with its tier, the games since the stream day began, the newest results and the
// rating changes.
//
// Only members of the site (cyn_members), so this cannot be used to poll arbitrary players. The newest games come
// straight from OpenFront (at most two pages), older ones of the same day from our stored game list; the router puts a
// short edge cache in front, so a running overlay costs OpenFront at most three requests a minute.
import { d1Blob, d1MemberGames } from './hotStore.js'

const PLAYER_ID = /^[A-Za-z0-9_-]{4,40}$/
const UA = 'CynosureClanSite (cynclan.com)'
const MAX_SPAN_MS = 48 * 3600_000 // a stream "day" never reaches further back
const RECENT = 15
const LIVE_PAGES = 2

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** 1v1 / 2v2 / ffa / team - the ranked queues by their type, everything else by its mode. */
export function ladderOf(g) {
  if (g.rankedType === '1v1' || g.rankedType === '2v2') return g.rankedType
  return g.mode === 'Team' ? 'team' : 'ffa'
}

async function liveGames(id, since) {
  const out = []
  let cursor = null
  for (let page = 0; page < LIVE_PAGES; page++) {
    const url = new URL(`https://api.openfront.io/public/player/${id}/games`)
    if (cursor) url.searchParams.set('cursor', cursor)
    const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': UA }, signal: AbortSignal.timeout(8000) })
    if (!res.ok) throw new Error(`openfront ${res.status}`)
    const body = await res.json()
    const results = body.results ?? []
    out.push(...results)
    cursor = body.nextCursor ?? null
    if (!cursor || (out.length >= RECENT && results.every((g) => Date.parse(g.start) < since))) break
  }
  return out
}

/** OpenFront's FFA rating of a player (rating and tier, e.g. "Diamond I" ... "Grandmaster"); null without rated games. */
async function ffaRatingOf(id) {
  const res = await fetch(`https://api.openfront.io/public/player/${id}`, { headers: { Accept: 'application/json', 'User-Agent': UA }, signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`openfront ${res.status}`)
  const f = (await res.json()).ffaRating
  if (!f || !Number.isFinite(f.rating)) return null
  return { rating: Math.round(f.rating), tier: typeof f.tier === 'string' ? f.tier : null, games: Number(f.games) || 0 }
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

  const member = await env.DB.prepare('SELECT in_game_name FROM cyn_members WHERE openfront_id = ? LIMIT 1').bind(id).first()
  if (!member) return json(404, { error: 'not_member' })

  let stale = false
  const byId = new Map()
  try {
    const stored = (await d1MemberGames(env, [id])).get(id)
    for (const g of stored ? JSON.parse(stored) : []) byId.set(g.gameId, g)
  } catch (err) {
    console.error('overlay: stored games unavailable:', err?.message ?? err)
  }
  try {
    for (const g of await liveGames(id, since)) byId.set(g.gameId, g)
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
  let ffa = await ffaRatingOf(id).catch((err) => {
    console.error('overlay: FFA rating unavailable:', err?.message ?? err)
    return null
  })
  if (ffa) ffa = { ...ffa, rank: board.ranked_ffa?.[id]?.rank ?? null }

  return json(200, {
    name: member.in_game_name,
    since,
    stale,
    ladders: { '1v1': place('ranked_1v1'), '2v2': place('ranked_2v2') },
    ffa,
    delta,
    games: shown.map((g) => ({ start: g.start, ladder: ladderOf(g), won: g.result === 'victory' })),
  })
}
