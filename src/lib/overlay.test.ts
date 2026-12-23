import { describe, expect, it, vi, afterEach } from 'vitest'
import { DEFAULT_OPTIONS, crestImage, discordPicture, overlayQuery, parseOptions, rankedTotals, seasonName, summarize, tierDivision, tierIcon, type OverlayData } from './overlay'
// @ts-expect-error -- plain JS Worker module
import { OUTSIDERS_PER_MINUTE, handleOverlay, pickSeasons, placeIn, resetOverlayCaches } from '../../worker/overlay.js'

const game = (gameId: string, minutesAgo: number, won: boolean, extra: Record<string, unknown> = {}) => ({
  gameId,
  start: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  type: 'Public',
  mode: 'Free For All',
  rankedType: '1v1',
  result: won ? 'victory' : 'defeat',
  ...extra,
})

const env = (member: boolean, stored: unknown[]) => ({
  DB: {
    prepare: (sql: string) => ({
      bind: () => ({
        first: async () => (member ? { in_game_name: 'Zilka' } : null),
        all: async () => ({ results: sql.includes('cyn_ranked_matches') ? [{ ladder: '1v1', players: JSON.stringify([{ id: 'qNZMiEyR', d: 12 }, { id: 'other', d: -12 }]) }] : [] }),
      }),
    }),
  },
  HOT_DB: {
    prepare: (sql: string) => ({
      bind: () => ({
        first: async () => ({ value: JSON.stringify({ ranked_1v1: { qNZMiEyR: { rank: 17, elo: 1815 } } }) }),
        all: async () => ({ results: sql.includes('member_games') ? [{ id: 'qNZMiEyR', len: 1000, value: JSON.stringify(stored) }] : [] }),
      }),
    }),
  },
})

const request = (since: number) => new Request(`https://cynclan.com/api/overlay?id=qNZMiEyR&since=${since}`)

afterEach(() => {
  vi.unstubAllGlobals()
  resetOverlayCaches()
})

describe('overlay settings', () => {
  it('keeps the defaults out of the address and reads them back', () => {
    expect(overlayQuery(DEFAULT_OPTIONS)).toBe('')
    const o = { ...DEFAULT_OPTIONS, style: 'banner' as const, modes: ['ffa' as const, '2v2' as const], goal: { '2v2': 2000, ffa: 2400 }, opacity: 0, lang: 'fr' as const, hide: ['season' as const, 'games' as const], pic: 'https://cdn.discordapp.com/avatars/123456789/abc_123.png?size=256', frame: 'wings' as const }
    expect(parseOptions(new URLSearchParams(overlayQuery(o)))).toEqual(o)
  })

  it('takes pictures from Discord only', () => {
    expect(discordPicture('https://cdn.discordapp.com/avatars/1/a.webp')).toBe('https://cdn.discordapp.com/avatars/1/a.webp')
    for (const bad of ['https://example.com/a.png', 'http://cdn.discordapp.com/avatars/1/a.png', 'https://cdn.discordapp.com/attachments/1/a.png', 'javascript:alert(1)', null]) expect(discordPicture(bad)).toBe('')
  })

  it('names the seasons and picks the frame of a tier', () => {
    expect([seasonName(1, 'de'), seasonName(1, 'fr'), seasonName(2, 'en'), seasonName(3, 'fr')]).toEqual(['Beta-Season', 'Saison bêta', 'Season 1', 'Saison 2'])
    expect([crestImage('Diamond I'), crestImage('Grandmaster', 'ring'), crestImage(null, 'wings')]).toEqual(['/overlay-crests/rank/diamond.webp', '/overlay-crests/ring/grandmaster.webp', '/overlay-crests/wings/none.webp'])
  })

  it('reads the division of a tier', () => {
    expect([tierDivision('Diamond I'), tierDivision('Gold III'), tierDivision('Grandmaster'), tierDivision(null)]).toEqual(['I', 'III', null, null])
  })

  it('knows the pictures of the FFA tiers', () => {
    expect(tierIcon('Diamond I')).toBe('/ffa-tiers/diamond-i.svg')
    expect(tierIcon('Grandmaster')).toBe('/ffa-tiers/grandmaster.svg')
    expect(tierIcon('Wood IV')).toBeNull()
    expect(tierIcon(null)).toBeNull()
  })

  it('counts only the chosen modes since the start', () => {
    const data: OverlayData = {
      name: 'Zilka',
      avatar: null,
      season: { '1v1': { wins: 0, losses: 0 }, '2v2': { wins: 0, losses: 0 } },
      career: null,
      lastSeason: null,
      since: Date.parse('2026-12-23T00:00:00Z'),
      stale: false,
      ladders: { '1v1': null, '2v2': null },
      ffa: null,
      delta: { '1v1': null, '2v2': null, ffa: null },
      games: [
        { start: '2026-12-23T11:00:00Z', ladder: '1v1', won: true, map: 'Asia' },
        { start: '2026-12-23T10:00:00Z', ladder: 'ffa', won: true, map: 'Asia' },
        { start: '2026-12-23T09:00:00Z', ladder: '2v2', won: false, map: 'Asia' },
        { start: '2026-12-22T09:00:00Z', ladder: '1v1', won: false, map: 'Asia' },
      ],
    }
    expect(summarize(data, DEFAULT_OPTIONS)).toMatchObject({ wins: 2, losses: 1, byMode: { '1v1': { wins: 1, losses: 0 }, '2v2': { wins: 0, losses: 1 }, ffa: { wins: 1, losses: 0 } } })
    expect(summarize(data, DEFAULT_OPTIONS).last.map((g) => g.ladder)).toEqual(['1v1', '2v2', 'ffa', '1v1'])
    expect(summarize(data, { ...DEFAULT_OPTIONS, modes: ['1v1', '2v2'] })).toMatchObject({ wins: 1, losses: 1 })
    // without this season's record for one queue the all-time numbers are shown, and said so
    const career = { '1v1': { wins: 30, losses: 10 }, '2v2': { wins: 3, losses: 1 } }
    expect(rankedTotals({ ...data, career }, ['1v1', '2v2'])).toEqual({ wins: 0, losses: 0, allTime: false })
    expect(rankedTotals({ ...data, career, season: { '1v1': null, '2v2': { wins: 2, losses: 0 } } }, ['1v1', '2v2'])).toEqual({ wins: 33, losses: 11, allTime: true })
  })
})

describe('GET /api/overlay', () => {
  it('merges the stored games with the newest ones and leaves out solo and private games', async () => {
    const stored = [game('old', 90, false), game('private', 80, true, { type: 'Private' })]
    const list = { results: [game('new', 5, true, { rankedType: 'unranked', ffaRating: { before: 2200, after: 2216.4 } }), game('solo', 3, true, { type: 'Singleplayer' })], nextCursor: null }
    vi.stubGlobal('fetch', vi.fn(async (url: URL | string) => Response.json(String(url).includes('/games') ? list : { ffaRating: { rating: 2276.2, tier: 'Diamond I', games: 410 } })))
    const res = await handleOverlay(request(Date.now() - 3600_000 * 3), env(true, stored))
    const body = await res.json()
    expect(body.games.map((g: { won: boolean }) => g.won)).toEqual([true, false])
    expect(body.ladders['1v1']).toEqual({ rank: 17, elo: 1815 })
    expect(body.delta['1v1']).toBe(12)
    expect(body.delta.ffa).toBe(16)
    expect(body.ffa).toEqual({ rating: 2276, tier: 'Diamond I', games: 410, rank: null })
    expect(body.stale).toBe(false)
  })

  it('tells the running season from the last one and counts its games', async () => {
    const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
    const seasons = [{ number: 1, startDate: day(-40), endDate: day(-10) }, { number: 2, startDate: day(-9), endDate: day(30) }]
    expect(pickSeasons(seasons, Date.now()).last?.number).toBe(1)
    expect(pickSeasons(seasons, Date.now()).current?.number).toBe(2)
    const stored = [game('beta1', 20 * 1440, true), game('beta2', 21 * 1440, false), game('now', 60, true)]
    vi.stubGlobal('fetch', vi.fn(async (url: URL | string) => Response.json(String(url).includes('/games') ? { results: [], nextCursor: null } : String(url).includes('seasons') ? { seasons } : { seasonResults: [{ season: 1, ladder: '1v1', rank: 13, rating: 2405 }] })))
    const body = await (await handleOverlay(request(Date.now() - 3600_000 * 3), env(true, stored))).json()
    expect(body.lastSeason).toEqual({ number: 1, ladders: { '1v1': { rank: 13, rating: 2405, wins: 1, losses: 1 }, '2v2': null } })
    expect(body.season['1v1']).toEqual({ wins: 1, losses: 0 })
    expect(body.currentSeason).toBe(2)
  })

  it('counts the place in a lost free-for-all', async () => {
    const player = (publicID: string, stats: Record<string, string>) => ({ publicID, clientID: publicID, stats })
    const info = {
      winner: ['player', 'w'],
      players: [player('w', { finalTiles: '900' }), player('alive', { finalTiles: '500' }), player('late', { killedAt: '800' }), player('qNZMiEyR', { killedAt: '500' }), player('early', { killedAt: '100' }), player('neverSpawned', {})],
    }
    expect(placeIn(info, 'qNZMiEyR')).toBe(4)
    expect(placeIn(info, 'alive')).toBe(2)
    expect(placeIn(info, 'early')).toBe(5)
    expect(placeIn(info, 'stranger')).toBeNull()

    const list = { results: [game('lost', 5, false, { rankedType: 'unranked' }), game('duel', 6, false)], nextCursor: null }
    const fetched = vi.fn(async (url: URL | string) => Response.json(String(url).includes('/games') ? list : String(url).includes('/public/game/') ? { info } : {}))
    vi.stubGlobal('fetch', fetched)
    const body = await (await handleOverlay(request(Date.now() - 3600_000), env(true, []))).json()
    expect(body.games.map((g: { place: number | null }) => g.place)).toEqual([4, null])
    await handleOverlay(request(Date.now() - 3600_000), env(true, []))
    expect(fetched.mock.calls.filter(([url]) => String(url).includes('/public/game/'))).toHaveLength(1)
  })

  it('works for players outside the clan, from OpenFront alone', async () => {
    const list = { results: [game('new', 5, true)], nextCursor: null }
    const profile = { username: 'Streamer.1234', stats: { Ranked: { '1v1': { wins: '12', losses: '8' } } }, seasonResults: [] }
    vi.stubGlobal('fetch', vi.fn(async (url: URL | string) => Response.json(String(url).includes('/games') ? list : String(url).includes('seasons') ? { seasons: [] } : profile)))
    // the stored list belongs to members and must not be read for anyone else
    const body = await (await handleOverlay(request(Date.now() - 3600_000 * 3), env(false, [game('stored', 30, false)]))).json()
    expect(body.name).toBe('Streamer.1234')
    expect(body.avatar).toBeNull()
    expect(body.games).toHaveLength(1)
    expect(body.career['1v1']).toEqual({ wins: 12, losses: 8 })
    // 1v1: on the board without a record there, so unknown; 2v2: never played, so zero
    expect(body.season).toEqual({ '1v1': null, '2v2': { wins: 0, losses: 0 } })
  })

  it('says so when there is no such player', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 404 })))
    const res = await handleOverlay(request(Date.now()), env(false, []))
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('unknown_player')
  })

  it('caps how many new players outside the clan it looks up per minute', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 404 })))
    const ask = (i: number) => handleOverlay(new Request(`https://cynclan.com/api/overlay?id=player${i}&since=0`), env(false, []))
    for (let i = 0; i < OUTSIDERS_PER_MINUTE; i++) expect((await ask(i)).status).toBe(404)
    expect((await ask(OUTSIDERS_PER_MINUTE)).status).toBe(429)
    // one already looked up costs nothing
    expect((await ask(0)).status).toBe(404)
  })

  it('still answers from the stored games when OpenFront is down', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 503 })))
    const res = await handleOverlay(request(Date.now() - 3600_000 * 3), env(true, [game('old', 30, true)]))
    const body = await res.json()
    expect(body.stale).toBe(true)
    expect(body.games).toHaveLength(1)
  })
})
