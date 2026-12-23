// The OBS stream overlay: its settings (all in the address, so the OBS browser source needs nothing else) and the
// numbers it shows. Data: GET /api/overlay (worker/overlay.js).

export type Ladder = '1v1' | '2v2'
/** what a game was: ranked 1v1, ranked 2v2, free for all, or a public team game ("TFFA") */
export type Mode = Ladder | 'ffa' | 'team'
export const MODES: Mode[] = ['1v1', '2v2', 'ffa', 'team']
export const MODE_LABEL: Record<Mode, string> = { '1v1': '1v1', '2v2': '2v2', ffa: 'FFA', team: 'TFFA' }
/** the modes with a rating of their own (and so with an Elo goal) */
export type Rated = Ladder | 'ffa'
export type OverlayStyle = 'classic' | 'card' | 'compact' | 'banner' | 'session'
export const STYLES: OverlayStyle[] = ['classic', 'card', 'compact', 'banner', 'session']

export interface OverlayData {
  name: string
  /** address of the member's picture on this site */
  avatar: string | null
  /** ranked wins and losses of the running season */
  season: Record<Ladder, { wins: number; losses: number }>
  /** the last finished ranked season; rank and rating only for its top 250 */
  lastSeason: { name: string; ladders: Record<Ladder, { rank: number | null; rating: number | null; wins: number; losses: number } | null> } | null
  since: number
  stale: boolean
  ladders: Record<Ladder, { rank: number; elo: number } | null>
  /** OpenFront's FFA rating; rank only for the top 100 */
  ffa: { rating: number; tier: string | null; games: number; rank: number | null } | null
  delta: Record<Rated, number | null>
  /** finished public games, newest first */
  games: { start: string; ladder: Mode; won: boolean; map: string }[]
}

export interface OverlayOptions {
  style: OverlayStyle
  /** the modes shown; only their games count in the record and the result squares */
  modes: Mode[]
  /** since midnight (the streamer's clock) or since the source was loaded */
  period: 'today' | 'stream'
  last: number
  goal: Partial<Record<Rated, number>>
  lang: 'de' | 'en'
  /** background opacity in percent */
  opacity: number
  zoom: number
  name: string
  /** seconds until the "classic" panel swipes to the next page (0 = stays on the first) */
  rotate: number
}

export const DEFAULT_OPTIONS: OverlayOptions = { style: 'classic', modes: MODES, period: 'today', last: 10, goal: {}, lang: 'en', opacity: 92, zoom: 1, name: '', rotate: 8 }

const GOAL_KEYS: [Rated, string][] = [['1v1', 'goal1'], ['2v2', 'goal2'], ['ffa', 'goalffa']]

const num = (v: string | null, min: number, max: number, fallback: number) => {
  const n = v == null || v === '' ? NaN : Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

export function parseOptions(q: URLSearchParams): OverlayOptions {
  const d = DEFAULT_OPTIONS
  const style = q.get('style') as OverlayStyle
  const asked = (q.get('modes') ?? '').split(',')
  const modes = MODES.filter((m) => asked.includes(m))
  const goal: OverlayOptions['goal'] = {}
  for (const [mode, key] of GOAL_KEYS) {
    const g = num(q.get(key), 0, 9999, 0)
    if (g > 0) goal[mode] = g
  }
  return {
    style: STYLES.includes(style) ? style : d.style,
    modes: modes.length ? modes : d.modes,
    period: q.get('period') === 'stream' ? 'stream' : d.period,
    last: num(q.get('last'), 0, 15, d.last),
    goal,
    lang: q.get('lang') === 'de' ? 'de' : d.lang,
    opacity: num(q.get('opacity'), 0, 100, d.opacity),
    zoom: num(q.get('zoom'), 0.5, 4, d.zoom),
    name: (q.get('name') ?? '').slice(0, 30),
    rotate: num(q.get('rotate'), 0, 60, d.rotate),
  }
}

/** Only what differs from the defaults ends up in the address. */
export function overlayQuery(o: OverlayOptions): string {
  const d = DEFAULT_OPTIONS
  const q = new URLSearchParams()
  if (o.style !== d.style) q.set('style', o.style)
  if (o.modes.join() !== d.modes.join()) q.set('modes', o.modes.join(','))
  if (o.period !== d.period) q.set('period', o.period)
  if (o.last !== d.last) q.set('last', String(o.last))
  for (const [mode, key] of GOAL_KEYS) if (o.goal[mode]) q.set(key, String(o.goal[mode]))
  if (o.lang !== d.lang) q.set('lang', o.lang)
  if (o.opacity !== d.opacity) q.set('opacity', String(o.opacity))
  if (o.zoom !== d.zoom) q.set('zoom', String(o.zoom))
  if (o.name) q.set('name', o.name)
  if (o.rotate !== d.rotate) q.set('rotate', String(o.rotate))
  const s = q.toString().replace(/%2C/g, ',')
  return s ? `?${s}` : ''
}

export function summarize(data: OverlayData, o: OverlayOptions) {
  const counted = data.games.filter((g) => o.modes.includes(g.ladder))
  const session = counted.filter((g) => Date.parse(g.start) >= data.since)
  const wins = session.filter((g) => g.won).length
  const losses = session.length - wins
  const byMode = Object.fromEntries(
    MODES.map((m) => {
      const games = session.filter((g) => g.ladder === m)
      const won = games.filter((g) => g.won).length
      return [m, { wins: won, losses: games.length - won }]
    }),
  ) as Record<Mode, { wins: number; losses: number }>
  return {
    byMode,
    wins,
    losses,
    winRate: session.length ? Math.round((wins / session.length) * 100) : null,
    /** newest results, oldest first (left to right) */
    last: counted.slice(0, o.last).reverse(),
  }
}

/** Picture of an FFA tier ("Diamond I" ... "Grandmaster", from OpenFront), or null for one this page does not know. */
export function tierIcon(tier: string | null): string | null {
  const m = /^(Iron|Bronze|Silver|Gold|Platinum|Diamond|Master) (I{1,3})$/.exec(tier ?? '')
  if (m) return `/ffa-tiers/${m[1].toLowerCase()}-${m[2].toLowerCase()}.svg`
  return tier === 'Grandmaster' ? '/ffa-tiers/grandmaster.svg' : null
}

/** OpenFront's map thumbnail for a game's map name ("Europe Classic" -> europeclassic), from the public repository. */
export function mapThumbnail(map: string): string {
  return `https://cdn.jsdelivr.net/gh/openfrontio/OpenFrontIO@main/resources/maps/${map.toLowerCase().replace(/[^a-z0-9]/g, '')}/thumbnail.webp`
}

export function startOfToday(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
}
