// The OBS stream overlay: its settings (all in the address, so the OBS browser source needs nothing else) and the
// numbers it shows. Data: GET /api/overlay (worker/overlay.js).

export type Ladder = '1v1' | '2v2'
/** what a game was: ranked 1v1, ranked 2v2, free for all, or a public team game ("TFFA") */
export type Mode = Ladder | 'ffa' | 'team'
/** also the order they are shown in: FFA first */
export const MODES: Mode[] = ['ffa', '1v1', '2v2', 'team']
export const MODE_LABEL: Record<Mode, string> = { '1v1': '1v1', '2v2': '2v2', ffa: 'FFA', team: 'TFFA' }
/** the modes with a rating of their own (and so with an Elo goal) */
export type Rated = Ladder | 'ffa'
export type OverlayStyle = 'classic' | 'card' | 'compact' | 'banner' | 'session'
export const STYLES: OverlayStyle[] = ['classic', 'card', 'compact', 'banner', 'session']
export type OverlayLang = 'de' | 'en' | 'fr'
export const LANGS: OverlayLang[] = ['de', 'en', 'fr']
/** the parts of the "classic" style a streamer can switch off */
export type Part = 'picture' | 'winrate' | 'ranks' | 'season' | 'score' | 'games'
export const PARTS: Part[] = ['picture', 'winrate', 'ranks', 'season', 'score', 'games']

/** the picture frames of the "classic" style */
export type Frame = 'rank' | 'laurel' | 'ring' | 'wings'
export const FRAMES: Frame[] = ['rank', 'laurel', 'ring', 'wings']

export interface Record_ {
  wins: number
  losses: number
}

export interface OverlayData {
  name: string
  /** address of the member's picture on this site */
  avatar: string | null
  /** ranked wins and losses of the running season; null when not known (outside the clan and the top 100) */
  season: Record<Ladder, Record_ | null>
  /** OpenFront's number of the running ranked season */
  currentSeason?: number | null
  /** all-time ranked record */
  career: Record<Ladder, Record_> | null
  /** the last finished ranked season (OpenFront's number); rank and rating only for its top 250, wins only for members */
  lastSeason: { number: number; ladders: Record<Ladder, { rank: number | null; rating: number | null; wins: number | null; losses: number | null } | null> } | null
  since: number
  stale: boolean
  ladders: Record<Ladder, { rank: number; elo: number } | null>
  /** OpenFront's FFA rating; rank only for the top 100 */
  ffa: { rating: number; tier: string | null; games: number; rank: number | null } | null
  delta: Record<Rated, number | null>
  /** finished public games, newest first */
  games: { start: string; ladder: Mode; won: boolean; map: string; /** place in a lost free-for-all */ place?: number | null }[]
}

export interface OverlayOptions {
  style: OverlayStyle
  /** the modes shown; only their games count in the record and the result squares */
  modes: Mode[]
  /** since midnight (the streamer's clock) or since the source was loaded */
  period: 'today' | 'stream'
  last: number
  goal: Partial<Record<Rated, number>>
  lang: OverlayLang
  /** background opacity in percent */
  opacity: number
  zoom: number
  name: string
  /** seconds until the "classic" panel swipes to the next page (0 = stays on the first) */
  rotate: number
  /** parts of the "classic" style that are switched off */
  hide: Part[]
  /** a Discord picture to show (for players without one on this site) */
  pic: string
  frame: Frame
}

export const DEFAULT_OPTIONS: OverlayOptions = { style: 'classic', modes: MODES, period: 'today', last: 10, goal: {}, lang: 'en', opacity: 92, zoom: 1, name: '', rotate: 5, hide: [], pic: '', frame: 'rank' }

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
    lang: LANGS.includes(q.get('lang') as OverlayLang) ? (q.get('lang') as OverlayLang) : d.lang,
    opacity: num(q.get('opacity'), 0, 100, d.opacity),
    zoom: num(q.get('zoom'), 0.5, 4, d.zoom),
    name: (q.get('name') ?? '').slice(0, 30),
    rotate: num(q.get('rotate'), 0, 60, d.rotate),
    hide: PARTS.filter((p) => (q.get('hide') ?? '').split(',').includes(p)),
    pic: discordPicture(q.get('pic')),
    frame: FRAMES.includes(q.get('frame') as Frame) ? (q.get('frame') as Frame) : d.frame,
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
  if (o.hide.length) q.set('hide', o.hide.join(','))
  if (discordPicture(o.pic)) q.set('pic', o.pic)
  if (o.frame !== d.frame) q.set('frame', o.frame)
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

/** Only pictures from Discord's image server: the page may not load others, and nothing else should end up on a stream. */
export function discordPicture(url: string | null): string {
  return /^https:\/\/cdn\.discordapp\.com\/(avatars|guilds)\/[A-Za-z0-9_/]+\.(png|jpg|jpeg|webp|gif)(\?size=\d+)?$/.test(url ?? '') ? url! : ''
}

/** OpenFront calls its first 1v1/2v2 season the beta, and the second one "Season 1". */
export function seasonName(number: number, lang: OverlayLang): string {
  if (number <= 1) return { de: 'Beta-Season', en: 'Beta Season', fr: 'Saison bêta' }[lang]
  return `${lang === 'fr' ? 'Saison' : 'Season'} ${number - 1}`
}

/** The ranked record of the chosen queues: this season's if known for all of them, otherwise the all-time one. */
export function rankedTotals(data: OverlayData, ladders: Ladder[]): { wins: number; losses: number; allTime: boolean } {
  const allTime = ladders.some((l) => !data.season?.[l]) && !!data.career
  const source = allTime ? data.career : data.season
  return {
    wins: ladders.reduce((n, l) => n + (source?.[l]?.wins ?? 0), 0),
    losses: ladders.reduce((n, l) => n + (source?.[l]?.losses ?? 0), 0),
    allTime,
  }
}

/** The frame around the picture, one image per FFA tier ("none" without a rating). */
export function crestImage(tier: string | null, frame: Frame = 'rank'): string {
  const base = /^(Iron|Bronze|Silver|Gold|Platinum|Diamond|Master|Grandmaster)\b/.exec(tier ?? '')?.[1].toLowerCase() ?? 'none'
  return `/overlay-crests/${frame}/${base}.webp`
}

/** "I", "II" or "III" of an FFA tier ("Diamond I"), or null for tiers without divisions. */
export function tierDivision(tier: string | null): string | null {
  return /^(Iron|Bronze|Silver|Gold|Platinum|Diamond|Master) (I{1,3})$/.exec(tier ?? '')?.[2] ?? null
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
