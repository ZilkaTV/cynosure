import { isTeam, type MemberStats } from './stats'
import { fetchClanScoreLedger, type ClanScoreRow } from './clanScore'

// The numbers of the Factor Wheel (CYN Hero Skin event), taken from the site's own stats so nobody types them in:
//   weight = base weight + games factor + win score factor + caps factor + month bonus
//   base weight   = +10 per Discord server boost (cyn_boosters.boosts), +3 for a donation of 5 EUR or more (supporter); nobody starts with a base weight
//   games factor  = +1 per game, win or loss alike
//   win score     = +1 per full 1 Win Score (95.1 Win Score = 95); from 1 December 00:00 German time on a Win Score counts TRIPLE (1 Win Score = 3 points)
//   caps factor   = +1 per 1,000 caps donated to the clan; everything already donated counts (the donor ranking of the clan), not only new donations
//   month bonus   = whoever has the most Win Score in December gets +200 when the event ends
// Games and Win Score only count team games inside the event window in which at least one other registered CYN member played.
// Discord server boosters and caps donors stand on the wheel from the start, with their base weight / caps points, even before their first game.

export interface RaffleEntry {
  id: string
  name: string
  games: number
  /** the plain Win Score of the window */
  winScore: number
  /** the Win Score of December (the month race) */
  winScoreMonth: number
  base: number
  gamesFactor: number
  /** points from Win Score, with the triple count from December on */
  winScoreFactor: number
  /** caps donated to the clan (everything stored) */
  caps: number
  capsFactor: number
  /** true for the member with the most Win Score in December so far */
  monthLeader: boolean
  /** the +200 for the month winner, only added once the event is over */
  monthBonus: number
  weight: number
}

const decided = (r: string) => r === 'victory' || r === 'defeat'

export const BASE_WEIGHT = 0
export const BOOST_BONUS = 10
export const DONATION_BONUS = 3
/** From here on (1 Dec 00:00 German time) a Win Score counts triple. */
export const TRIPLE_FROM_MS = Date.parse('2026-11-30T23:00:00Z')
export const WIN_SCORE_MULTIPLIER = 3
export const CAPS_PER_POINT = 1000
export const MONTH_WINNER_BONUS = 200

export function gamesFactor(games: number): number {
  return games
}
export function winScoreFactor(winScore: number): number {
  return Math.floor(Math.max(0, winScore))
}
export function capsFactor(caps: number): number {
  return Math.floor(Math.max(0, caps) / CAPS_PER_POINT)
}

export interface RaffleOptions {
  /** caps donated to the clan per member (the donor ranking); missing = nobody has donated */
  caps?: ReadonlyMap<string, number>
  /** the clock, for the month bonus (only added after `toMs`) */
  now?: number
}

/** The wheel entries plus the latest counted team games (both from the same ledger read). */
export async function computeRaffle(members: MemberStats[], boosts: Map<string, number>, fromMs: number, toMs: number, opts: RaffleOptions = {}): Promise<{ entries: RaffleEntry[]; recent: CountedGame[] }> {
  const ids = qualifyingGameIds(members, fromMs, toMs)
  const ledger: Map<string, ClanScoreRow> = ids.length ? await fetchClanScoreLedger(ids) : new Map()
  return { entries: buildRaffleEntries(members, boosts, ledger, fromMs, toMs, opts), recent: recentCountedGames(members, ledger, fromMs, toMs) }
}

/** One team game that counted for the event. */
export interface CountedGame {
  gameId: string
  start: number
  map: string
  playerTeams: string | null
  won: boolean
  /** the registered CYN members in the game */
  players: { id: string; name: string }[]
  /** the signed Win Score each of them got from it; null when the game has none (not worked out yet) */
  share: number | null
  /** true when it counts triple */
  triple: boolean
}

/** The latest team games that counted for the event (two or more registered members), newest first. */
export function recentCountedGames(members: MemberStats[], ledger: ReadonlyMap<string, ClanScoreRow>, fromMs: number, toMs: number, limit = 10): CountedGame[] {
  const { players, startById, byMember } = countGames(members, fromMs, toMs)
  const latest = [...players.entries()]
    .filter(([, n]) => n >= 2)
    .map(([id]) => id)
    .sort((a, b) => (startById.get(b) ?? 0) - (startById.get(a) ?? 0))
    .slice(0, limit)
  return latest.map((gameId) => {
    const inGame = members.filter((m) => byMember.get(m.publicId)?.has(gameId))
    const game = inGame[0].cynGames.find((g) => g.gameId === gameId)!
    const row = ledger.get(gameId)
    const start = startById.get(gameId) ?? 0
    return {
      gameId,
      start,
      map: game.map,
      playerTeams: game.playerTeams,
      won: row ? row.won : game.result === 'victory',
      players: inGame.map((m) => ({ id: m.publicId, name: m.name })),
      share: row ? Math.round(((row.won ? row.score : -row.score) / inGame.length) * 100) / 100 : null,
      triple: start >= TRIPLE_FROM_MS,
    }
  })
}

interface Counted {
  players: Map<string, number>
  startById: Map<string, number>
  byMember: Map<string, Set<string>>
}

function countGames(members: MemberStats[], fromMs: number, toMs: number): Counted {
  // how many registered members played each team game of the window
  const players = new Map<string, number>()
  const startById = new Map<string, number>()
  const byMember = new Map<string, Set<string>>()
  for (const m of members) {
    const ids = new Set<string>()
    for (const g of m.cynGames) {
      const t = Date.parse(g.start)
      if (!isTeam(g) || g.type === 'Private' || !decided(g.result) || !(t >= fromMs && t <= toMs) || ids.has(g.gameId)) continue
      ids.add(g.gameId)
      startById.set(g.gameId, t)
      players.set(g.gameId, (players.get(g.gameId) ?? 0) + 1)
    }
    byMember.set(m.publicId, ids)
  }
  return { players, startById, byMember }
}

/** The ids of the team games of the window that two or more registered members played (their Win Score is read from the ledger). */
export function qualifyingGameIds(members: MemberStats[], fromMs: number, toMs: number): string[] {
  return [...countGames(members, fromMs, toMs).players.entries()].filter(([, n]) => n >= 2).map(([id]) => id)
}

/** The wheel entries from the members, the ledger rows of the qualifying games and the donor caps. Pure: no reads. */
export function buildRaffleEntries(members: MemberStats[], boosts: Map<string, number>, ledger: ReadonlyMap<string, ClanScoreRow>, fromMs: number, toMs: number, opts: RaffleOptions = {}): RaffleEntry[] {
  const { players, startById, byMember } = countGames(members, fromMs, toMs)
  const caps = opts.caps ?? new Map<string, number>()
  const over = (opts.now ?? Date.now()) > toMs

  const out: RaffleEntry[] = []
  const entry = (m: MemberStats, games: number, winScore: number, weighted: number, month: number): RaffleEntry => {
    const base = BASE_WEIGHT + BOOST_BONUS * (boosts.get(m.publicId) ?? 0) + (m.isSupporter ? DONATION_BONUS : 0)
    const c = caps.get(m.publicId) ?? 0
    const gf = gamesFactor(games)
    const wf = winScoreFactor(weighted)
    const cf = capsFactor(c)
    return { id: m.publicId, name: m.name, games, winScore, winScoreMonth: month, base, gamesFactor: gf, winScoreFactor: wf, caps: c, capsFactor: cf, monthLeader: false, monthBonus: 0, weight: base + gf + wf + cf }
  }
  for (const m of members) {
    const mine = [...(byMember.get(m.publicId) ?? [])].filter((id) => (players.get(id) ?? 0) >= 2)
    if (mine.length === 0) continue
    // a game's Win Score is shared between the registered members of the clan in it (same rule as the monthly Team table)
    let winScore = 0
    let weighted = 0
    let month = 0
    for (const id of mine) {
      const row = ledger.get(id)
      if (!row) continue
      const share = (row.won ? row.score : -row.score) / (players.get(id) ?? 1)
      const triple = (startById.get(id) ?? 0) >= TRIPLE_FROM_MS
      winScore += share
      weighted += share * (triple ? WIN_SCORE_MULTIPLIER : 1)
      if (triple) month += share
    }
    const r = (v: number) => Math.round(v * 100) / 100
    out.push(entry(m, mine.length, r(winScore), r(weighted), r(month)))
  }
  // Discord server boosters and caps donors are on the wheel from the start, even before the first team game.
  const have = new Set(out.map((e) => e.id))
  for (const m of members) {
    if (have.has(m.publicId) || !(boosts.has(m.publicId) || capsFactor(caps.get(m.publicId) ?? 0) > 0)) continue
    out.push(entry(m, 0, 0, 0, 0))
  }

  // The month race: the most Win Score of December (ties: more games). The +200 is only added when the event is over.
  const leader = out.filter((e) => e.winScoreMonth > 0).sort((a, b) => b.winScoreMonth - a.winScoreMonth || b.games - a.games)[0]
  if (leader) {
    leader.monthLeader = true
    if (over) {
      leader.monthBonus = MONTH_WINNER_BONUS
      leader.weight += MONTH_WINNER_BONUS
    }
  }
  return out.sort((a, b) => b.weight - a.weight || b.games - a.games)
}
