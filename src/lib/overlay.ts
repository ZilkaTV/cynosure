// The OBS stream overlay: its settings (all in the address, so the OBS browser source needs nothing else) and the
// numbers it shows. Data: GET /api/overlay (worker/overlay.js).

export type Ladder = '1v1' | '2v2'
export type OverlayStyle = 'card' | 'compact' | 'banner' | 'session'

export interface OverlayData {
  name: string
  since: number
  stale: boolean
  ladders: Record<Ladder, { rank: number; elo: number } | null>
  delta: Record<Ladder, number | null>
  /** finished public games, newest first */
  games: { start: string; ladder: Ladder | 'ffa' | 'team'; won: boolean }[]
}

export interface OverlayOptions {
  style: OverlayStyle
  ladders: Ladder[]
  /** which games count in the win/loss record and the result squares */
  count: 'ranked' | 'all'
  /** since midnight (the streamer's clock) or since the source was loaded */
  period: 'today' | 'stream'
  last: number
  goal: Partial<Record<Ladder, number>>
  lang: 'de' | 'en'
  /** background opacity in percent */
  opacity: number
  zoom: number
  name: string
}

export const DEFAULT_OPTIONS: OverlayOptions = { style: 'card', ladders: ['1v1', '2v2'], count: 'ranked', period: 'today', last: 10, goal: {}, lang: 'de', opacity: 85, zoom: 1, name: '' }

const num = (v: string | null, min: number, max: number, fallback: number) => {
  const n = v == null || v === '' ? NaN : Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

export function parseOptions(q: URLSearchParams): OverlayOptions {
  const d = DEFAULT_OPTIONS
  const style = q.get('style') as OverlayStyle
  const ladders = (q.get('ladders') ?? '').split(',').filter((l): l is Ladder => l === '1v1' || l === '2v2')
  const goal: OverlayOptions['goal'] = {}
  for (const [ladder, key] of [['1v1', 'goal1'], ['2v2', 'goal2']] as const) {
    const g = num(q.get(key), 0, 9999, 0)
    if (g > 0) goal[ladder] = g
  }
  return {
    style: ['card', 'compact', 'banner', 'session'].includes(style) ? style : d.style,
    ladders: ladders.length ? ladders : d.ladders,
    count: q.get('count') === 'all' ? 'all' : d.count,
    period: q.get('period') === 'stream' ? 'stream' : d.period,
    last: num(q.get('last'), 0, 15, d.last),
    goal,
    lang: q.get('lang') === 'en' ? 'en' : d.lang,
    opacity: num(q.get('opacity'), 0, 100, d.opacity),
    zoom: num(q.get('zoom'), 0.5, 4, d.zoom),
    name: (q.get('name') ?? '').slice(0, 30),
  }
}

/** Only what differs from the defaults ends up in the address. */
export function overlayQuery(o: OverlayOptions): string {
  const d = DEFAULT_OPTIONS
  const q = new URLSearchParams()
  if (o.style !== d.style) q.set('style', o.style)
  if (o.ladders.join() !== d.ladders.join()) q.set('ladders', o.ladders.join(','))
  if (o.count !== d.count) q.set('count', o.count)
  if (o.period !== d.period) q.set('period', o.period)
  if (o.last !== d.last) q.set('last', String(o.last))
  if (o.goal['1v1']) q.set('goal1', String(o.goal['1v1']))
  if (o.goal['2v2']) q.set('goal2', String(o.goal['2v2']))
  if (o.lang !== d.lang) q.set('lang', o.lang)
  if (o.opacity !== d.opacity) q.set('opacity', String(o.opacity))
  if (o.zoom !== d.zoom) q.set('zoom', String(o.zoom))
  if (o.name) q.set('name', o.name)
  const s = q.toString().replace(/%2C/g, ',')
  return s ? `?${s}` : ''
}

export function summarize(data: OverlayData, o: OverlayOptions) {
  const counted = data.games.filter((g) => o.count === 'all' || (o.ladders as string[]).includes(g.ladder))
  const session = counted.filter((g) => Date.parse(g.start) >= data.since)
  const wins = session.filter((g) => g.won).length
  const losses = session.length - wins
  return {
    wins,
    losses,
    winRate: session.length ? Math.round((wins / session.length) * 100) : null,
    /** newest results, oldest first (left to right) */
    last: counted.slice(0, o.last).reverse(),
  }
}

export function startOfToday(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
}
