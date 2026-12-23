import { describe, expect, it, vi, afterEach } from 'vitest'
import { DEFAULT_OPTIONS, overlayQuery, parseOptions, summarize, type OverlayData } from './overlay'
// @ts-expect-error -- plain JS Worker module
import { handleOverlay } from '../../worker/overlay.js'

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

afterEach(() => vi.unstubAllGlobals())

describe('overlay settings', () => {
  it('keeps the defaults out of the address and reads them back', () => {
    expect(overlayQuery(DEFAULT_OPTIONS)).toBe('')
    const o = { ...DEFAULT_OPTIONS, style: 'banner' as const, ladders: ['2v2' as const], goal: { '2v2': 2000 }, opacity: 0 }
    expect(parseOptions(new URLSearchParams(overlayQuery(o)))).toEqual(o)
  })

  it('counts only the chosen ladders since the start', () => {
    const data: OverlayData = {
      name: 'Zilka',
      since: Date.parse('2026-12-23T00:00:00Z'),
      stale: false,
      ladders: { '1v1': null, '2v2': null },
      delta: { '1v1': null, '2v2': null },
      games: [
        { start: '2026-12-23T11:00:00Z', ladder: '1v1', won: true },
        { start: '2026-12-23T10:00:00Z', ladder: 'ffa', won: true },
        { start: '2026-12-23T09:00:00Z', ladder: '2v2', won: false },
        { start: '2026-12-22T09:00:00Z', ladder: '1v1', won: false },
      ],
    }
    expect(summarize(data, DEFAULT_OPTIONS)).toMatchObject({ wins: 1, losses: 1, winRate: 50 })
    expect(summarize(data, DEFAULT_OPTIONS).last.map((g) => g.won)).toEqual([false, false, true])
    expect(summarize(data, { ...DEFAULT_OPTIONS, count: 'all' })).toMatchObject({ wins: 2, losses: 1 })
  })
})

describe('GET /api/overlay', () => {
  it('merges the stored games with the newest ones and leaves out solo and private games', async () => {
    const stored = [game('old', 90, false), game('private', 80, true, { type: 'Private' })]
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ results: [game('new', 5, true), game('solo', 3, true, { type: 'Singleplayer' })], nextCursor: null })))
    const res = await handleOverlay(request(Date.now() - 3600_000 * 3), env(true, stored))
    const body = await res.json()
    expect(body.games.map((g: { won: boolean }) => g.won)).toEqual([true, false])
    expect(body.ladders['1v1']).toEqual({ rank: 17, elo: 1815 })
    expect(body.delta['1v1']).toBe(12)
    expect(body.stale).toBe(false)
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
