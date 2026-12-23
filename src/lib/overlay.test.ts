import { describe, expect, it, vi, afterEach } from 'vitest'
import { DEFAULT_OPTIONS, overlayQuery, parseOptions, summarize, tierIcon, type OverlayData } from './overlay'
// @ts-expect-error -- plain JS Worker module
import { handleOverlay, pickSeasons, resetSeasonsCache } from '../../worker/overlay.js'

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
  resetSeasonsCache()
})

describe('overlay settings', () => {
  it('keeps the defaults out of the address and reads them back', () => {
    expect(overlayQuery(DEFAULT_OPTIONS)).toBe('')
    const o = { ...DEFAULT_OPTIONS, style: 'banner' as const, modes: ['2v2' as const, 'ffa' as const], goal: { '2v2': 2000, ffa: 2400 }, opacity: 0 }
    expect(parseOptions(new URLSearchParams(overlayQuery(o)))).toEqual(o)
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
    expect(body.lastSeason).toEqual({ name: 'Beta Season', ladders: { '1v1': { rank: 13, rating: 2405, wins: 1, losses: 1 }, '2v2': null } })
    expect(body.season['1v1']).toEqual({ wins: 1, losses: 0 })
  })

  it('refuses players who are not members', async () => {
    const res = await handleOverlay(request(Date.now()), env(false, []))
    expect(res.status).toBe(404)
  })

  it('still answers from the stored games when OpenFront is down', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 503 })))
    const res = await handleOverlay(request(Date.now() - 3600_000 * 3), env(true, [game('old', 30, true)]))
    const body = await res.json()
    expect(body.stale).toBe(true)
    expect(body.games).toHaveLength(1)
  })
})
