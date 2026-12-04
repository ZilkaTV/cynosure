import { describe, expect, it } from 'vitest'
import type { MemberStats } from './stats'
import { BOOST_BONUS, buildRaffleEntries, gamesFactor, recentCountedGames, winScoreFactor } from './raffle'

describe('Factor Wheel weights', () => {
  it('gives 1 point per game', () => {
    expect(gamesFactor(0)).toBe(0)
    expect(gamesFactor(7)).toBe(7)
  })
  it('gives 1 point per full Win Score, nothing for a negative one', () => {
    expect(winScoreFactor(95.1)).toBe(95)
    expect(winScoreFactor(0.9)).toBe(0)
    expect(winScoreFactor(-12)).toBe(0)
  })
  it('gives 10 points per boost', () => {
    expect(BOOST_BONUS).toBe(10)
  })
})

describe('Factor Wheel entries (triple Win Score from December, caps points, month bonus)', () => {
  const from = Date.parse('2026-10-31T23:00:00Z')
  const to = Date.parse('2026-12-31T22:59:59Z')
  const game = (gameId: string, start: string) => ({ gameId, start, type: 'Public', result: 'victory', mode: 'Team', rankedType: 'unranked', playerTeams: 'Quads', durationSeconds: 600, map: 'World', totalPlayers: 40, username: 'x', clanTag: 'CYN', ffaRating: null })
  const member = (publicId: string, games: ReturnType<typeof game>[]) => ({ publicId, name: publicId, isSupporter: false, cynGames: games }) as unknown as MemberStats
  const row = (score: number) => ({ won: true, score, ratioBefore: null, ratioAfter: null })

  // A and B play together on 10 Nov (before December) and 5 Dec; C only plays with A on 6 Dec
  const A = member('A', [game('g1', '2026-11-10T18:00:00Z'), game('g2', '2026-12-05T18:00:00Z'), game('g3', '2026-12-06T18:00:00Z')])
  const B = member('B', [game('g1', '2026-11-10T18:00:00Z'), game('g2', '2026-12-05T18:00:00Z')])
  const C = member('C', [game('g3', '2026-12-06T18:00:00Z')])
  const ledger = new Map([['g1', row(10)], ['g2', row(10)], ['g3', row(6)]])
  const entries = (opts = {}, members = [A, B, C]) => buildRaffleEntries(members, new Map(), ledger, from, to, opts)
  const of = (list: ReturnType<typeof entries>, id: string) => list.find((e) => e.id === id)!

  it('counts a Win Score triple from 1 December on and single before', () => {
    const e = of(entries(), 'A')
    // g1 (Nov): 10 / 2 = 5 x1, g2 (Dec): 10 / 2 = 5 x3, g3 (Dec): 6 / 2 = 3 x3
    expect(e.winScore).toBe(13)
    expect(e.winScoreFactor).toBe(5 + 15 + 9)
    expect(e.winScoreMonth).toBe(8)
    expect(of(entries(), 'B').winScoreFactor).toBe(5 + 15)
  })

  it('gives 1 point per 1,000 caps donated and puts a donor without games on the wheel', () => {
    const D = member('D', [])
    const list = entries({ caps: new Map([['A', 2500], ['D', 4200]]) }, [A, B, C, D])
    expect(of(list, 'A').capsFactor).toBe(2)
    expect(of(list, 'D').capsFactor).toBe(4)
    expect(of(list, 'D').weight).toBe(4)
    expect(list.some((e) => e.id === 'D')).toBe(true)
    expect(entries({ caps: new Map([['D', 999]]) }, [A, B, C, D]).some((e) => e.id === 'D')).toBe(false)
  })

  it('marks the December leader and adds +200 only after the event', () => {
    const during = entries({ now: Date.parse('2026-12-10T12:00:00Z') })
    expect(of(during, 'A').monthLeader).toBe(true)
    expect(of(during, 'B').monthLeader).toBe(false)
    expect(of(during, 'A').monthBonus).toBe(0)
    const after = entries({ now: to + 1000 })
    expect(of(after, 'A').monthBonus).toBe(200)
    expect(of(after, 'A').weight).toBe(of(during, 'A').weight + 200)
    expect(of(after, 'B').monthBonus).toBe(0)
  })

  it('has no month leader without a December Win Score', () => {
    const only = new Map([['g1', row(10)]])
    const list = buildRaffleEntries([A, B], new Map(), only, from, to, { now: to + 1000 })
    expect(list.some((e) => e.monthLeader || e.monthBonus > 0)).toBe(false)
  })

  it('adds up the weight: base + games + Win Score + caps', () => {
    const e = of(entries({ caps: new Map([['A', 3000]]) }), 'A')
    expect(e.weight).toBe(e.base + e.gamesFactor + e.winScoreFactor + e.capsFactor)
    expect(e.gamesFactor).toBe(3)
    expect(e.capsFactor).toBe(3)
  })
})

describe('latest counted team games', () => {
  const from = Date.parse('2026-10-31T23:00:00Z')
  const to = Date.parse('2026-12-31T22:59:59Z')
  const game = (gameId: string, start: string, result = 'victory') => ({ gameId, start, type: 'Public', result, mode: 'Team', rankedType: 'unranked', playerTeams: 'Quads', map: 'World' })
  const member = (publicId: string, games: ReturnType<typeof game>[]) => ({ publicId, name: publicId, cynGames: games }) as unknown as MemberStats

  it('lists only games with two or more members, newest first, with the share per player', () => {
    const A = member('A', [game('old', '2026-11-10T18:00:00Z'), game('new', '2026-12-05T18:00:00Z', 'defeat'), game('solo', '2026-12-06T18:00:00Z')])
    const B = member('B', [game('old', '2026-11-10T18:00:00Z'), game('new', '2026-12-05T18:00:00Z', 'defeat')])
    const ledger = new Map([['new', { won: false, score: 3, ratioBefore: null, ratioAfter: null }]])
    const list = recentCountedGames([A, B], ledger, from, to)
    expect(list.map((g) => g.gameId)).toEqual(['new', 'old'])
    expect(list[0]).toMatchObject({ won: false, share: -1.5, triple: true })
    expect(list[0].players.map((p) => p.id)).toEqual(['A', 'B'])
    expect(list[1]).toMatchObject({ won: true, share: null, triple: false })
    expect(recentCountedGames([A, B], ledger, from, to, 1)).toHaveLength(1)
  })
})
