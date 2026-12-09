import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BOOST_MAX, CLAN_LIMIT, CREATE_COST, DEMO_CLANS, LOOK_COST, NO_TAX, START_ELO, TAX_MAX, VIEWER, type CapTax, type ClanReqs, type ClanRule, type TaxPeriod, SLOT_START, SLOT_STEP, UPGRADE_COST, type ClanKind, type DemoClan, type DemoMember } from '../data/demoClans'
import { useLanguage } from '../i18n/LanguageContext'
import { hasForbiddenWord } from '../lib/clanNameFilter'

// Prototype for OpenFront's clan system (profile menu > Development > Clan & Community). The whole page imitates the OpenFront web client 1:1 (background,
// top navigation, the clan window with its tabs, list, Overview / Members / Game history / Donations, and the dialogs) so that the OpenFront developers
// see the idea in their own look. It covers the whole window, so none of the cynclan.com navigation is visible. Added on top of what OpenFront has: a
// Community section (big YouTuber communities with followers instead of members), clans capped at 100 members and only ONE clan per player, creating a
// clan, and a logo + banner a leader can set (the banner sits behind the tag and, faded out, in the background of the clan window - like on the new player
// cards). Sample data only (src/data/demoClans.ts); logos and banners set here stay in this browser. Pictures, icons and map thumbnails are loaded from
// OpenFront's own CDN (they are allowed by the site's CSP) and simply stay empty if OpenFront renames them.

const STORE = 'cyn:demo-clans'
const BLUE = '#0084d1' // OpenFront "malibu blue"
const BLUE_LIGHT = '#3b8bf0' // active tab / nav colour of the real client
const CDN = 'https://cdn.ofedge.io/game_assets/_assets/'
const IMG = (file: string) => `${CDN}images/${file}`
const BG_IMAGE = IMG('background.e795d7faa9e4.webp')
const LOGO = IMG('OpenFrontLogo.032dff0bb225.svg')
const PLUTONIUM = IMG('PlutoniumIcon.5c2cc208b37a.svg')
const BOTTLE_CAP = IMG('BottleCapIcon.8f4a3b6ab697.svg')
const MAPS: Record<string, string> = {
  PASSAGE: 'maps/passage/thumbnail.b9909506612e.webp',
  PLUTO: 'maps/pluto/thumbnail.6603fce9f2a9.webp',
  'VANCOUVER ISLAND': 'maps/vancouverisland/thumbnail.242633bb7ed6.webp',
  MADAGASCAR: 'maps/madagascar/thumbnail.13ad674b4a13.webp',
  LEVANT: 'maps/levant/thumbnail.ba1c2e8073d9.webp',
}

type Custom = { logo?: string; banner?: string }
type Customs = Record<string, Custom>
type View = 'map' | 'mine' | 'browse'
type Role = 'leader' | 'officer' | 'member'
/** The viewer in the demo: ONE clan at most (rule for the real system), any number of communities. */
type Membership = { clan: { tag: string; role: Role } | null; communities: string[]; requests: string[]; /** communities the viewer owns */ leads: string[]; /** when the viewer left a clan (starts the cooldown) */ leftAt?: number }
/** After leaving a clan nobody can join or create a clan for this many days (stops constant clan hopping for Elo / Hall of Fame places). */
const COOLDOWN_DAYS = 7
const DAY_MS = 86_400_000
const MEMBER_STORE = 'cyn:demo-membership'
const APPLICATION_STORE = 'cyn:demo-applications'
/** An application to a clan: in-game name, player ID, how active, preferred mode and a message. */
type Application = { name: string; playerId: string; daily: number; mode: string; message: string; at: string }
function readApplications(): Record<string, Application> {
  try {
    const v = JSON.parse(localStorage.getItem(APPLICATION_STORE) ?? '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Application>) : {}
  } catch {
    return {}
  }
}
const MODES = ['FFA', 'Teams', 'HvN', 'Ranked']
const nowText = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}
const CHAT_STORE = 'cyn:demo-chat'
/** A message in the chat of a clan or community. */
type ChatMsg = { name: string; text: string; at: string }
function readChats(): Record<string, ChatMsg[]> {
  try {
    const v = JSON.parse(localStorage.getItem(CHAT_STORE) ?? '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, ChatMsg[]>) : {}
  } catch {
    return {}
  }
}
const LOG_STORE = 'cyn:demo-logs'
/** The clan log: who joined, who left and every rank change inside the clan. */
type LogKind = 'created' | 'join' | 'leave' | 'promote' | 'demote'
type LogEntry = { kind: LogKind; name: string; by?: string; from?: Role; to?: Role; at: number }
function readLogs(): Record<string, LogEntry[]> {
  try {
    const v = JSON.parse(localStorage.getItem(LOG_STORE) ?? '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, LogEntry[]>) : {}
  } catch {
    return {}
  }
}
const logDate = (ts: number) => {
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}
/** Sample history of a clan (made up from its roster): joins, a few who left, and the officers who were promoted. */
function seedLog(c: DemoClan): LogEntry[] {
  if (c.members <= 1 && c.roster.every((m) => m.wins === 0)) return [] // a new clan has no history
  const base = new Date(2026, 11, 8, 20, 0).getTime()
  const leader = c.roster.find((m) => m.role === 'leader')?.name ?? 'Leader'
  const out: LogEntry[] = []
  c.roster.forEach((m, i) => {
    if (m.role === 'leader') return
    const at = base - (3 + i * 5 + (hash(m.name) % 4)) * 86_400_000 - (hash(m.name + 'h') % 12) * 3_600_000
    out.push({ kind: 'join', name: m.name, at })
    if (m.role === 'officer') out.push({ kind: 'promote', name: m.name, by: leader, from: 'member', to: 'officer', at: at + 2 * 86_400_000 })
  })
  const gone = ['Rex', 'Tilda', 'Orion']
  gone.slice(0, Math.min(3, Math.max(1, Math.floor(c.roster.length / 3)))).forEach((n, i) => {
    const at = base - (6 + i * 9) * 86_400_000
    out.push({ kind: 'join', name: n, at: at - 4 * 86_400_000 })
    out.push({ kind: 'leave', name: n, at })
  })
  return out
}
/** The emojis OpenFront players use in a game (the in-game emoji wheel), without the rude gesture. */
const GAME_EMOJIS = ['😀', '😊', '🥰', '😇', '😎', '😞', '🥺', '😭', '😱', '😡', '😈', '🤡', '🥱', '🫡', '👋', '👏', '✋', '🙏', '💪', '👍', '👎', '🫴', '🤌', '🤦‍♂️', '🤝', '🆘', '🕊️', '🏳️', '⏳', '🔥', '💥', '💀', '☢️', '⚠️', '↖️', '⬆️', '↗️', '👑', '🥇', '⬅️', '🎯', '➡️', '🥈', '🥉', '↙️', '⬇️', '↘️', '❤️', '💔', '💰', '⚓', '⛵', '🏡', '🛡️', '🏭', '🚂', '❓', '🐔', '🐀']
const CHAT_SEED = {
  de: ['gg alle zusammen', 'Hat jemand Lust auf eine Teams-Runde heute Abend?', 'Scrim um 20 Uhr, wer ist dabei?', 'Willkommen an die Neuen!', 'Bin dabei', 'Ich bringe noch zwei Leute mit'],
  en: ['gg everyone', 'Anyone up for a Teams game tonight?', 'Scrim at 8pm, who is in?', 'Welcome to the new members!', "I'm in", "I'll bring two more people"],
}
const REPORTED_STORE = 'cyn:demo-reported'
function readReported(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(REPORTED_STORE) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
const CREATED_STORE = 'cyn:demo-created'
const STATE_STORE = 'cyn:demo-clanstate'
/** The viewer's own Plutonium (pays for creating a clan and for donations). */
const WALLET_STORE = 'cyn:demo-wallet'
const DEFAULT_WALLET = 650
function readWallet(): number {
  const raw = localStorage.getItem(WALLET_STORE)
  const v = Number(raw)
  return raw != null && Number.isFinite(v) ? v : DEFAULT_WALLET
}
/** What a leader changed on a clan in the demo: bought member slots and the Plutonium spent / donated. */
type ClanState = Record<string, ClanPatch>
type ClanPatch = { roles?: Record<string, Role>; rules?: ClanRule[]; reqs?: ClanReqs; tax?: CapTax; slots?: number; plutonium?: number; logoUnlocked?: boolean; bannerUnlocked?: boolean; channels?: { youtube?: string; twitch?: string } }
function readState(): ClanState {
  try {
    const v = JSON.parse(localStorage.getItem(STATE_STORE) ?? '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as ClanState) : {}
  } catch {
    return {}
  }
}

/** Rules for a new clan (the same ones a real system would check on the server). */
const TAG_RE = /^[A-Za-z0-9]{2,5}$/
const NAME_MIN = 3
const NAME_MAX = 30
const normName = (n: string) => n.trim().replace(/\s+/g, ' ').toLowerCase()
function readCreated(): DemoClan[] {
  try {
    const v = JSON.parse(localStorage.getItem(CREATED_STORE) ?? '[]')
    return Array.isArray(v) ? (v as DemoClan[]) : []
  } catch {
    return []
  }
}
/** The requirements of a clan, checked against the viewer. */
function reqChecks(r: ClanReqs, de: boolean) {
  const out: { id: string; text: string; ok: boolean }[] = []
  if (r.minWins) out.push({ id: 'wins', ok: VIEWER.wins >= r.minWins, text: de ? `Mindestens ${fmtNum(r.minWins)} Siege (du hast ${fmtNum(VIEWER.wins)})` : `At least ${fmtNum(r.minWins)} wins (you have ${fmtNum(VIEWER.wins)})` })
  if (r.minPrestige || r.minLevel) {
    // prestige counts first: the level starts over with every prestige
    const needP = r.minPrestige ?? 0
    const needL = r.minLevel ?? 0
    const ok = VIEWER.prestige > needP || (VIEWER.prestige === needP && VIEWER.level >= needL)
    const show = (p: number, l: number) => (p > 0 ? `Prestige ${p}${l > 0 || p === 0 ? `, Level ${l}` : ''}` : `Level ${l}`)
    out.push({ id: 'level', ok, text: de ? `Mindestens ${show(needP, needL)} (du hast ${show(VIEWER.prestige, VIEWER.level)})` : `At least ${show(needP, needL)} (you have ${show(VIEWER.prestige, VIEWER.level)})` })
  }
  return out
}
const DEFAULT_MEMBERSHIP: Membership = { clan: { tag: 'CYN', role: 'leader' }, communities: ['UN', 'ROYS', 'GER'], requests: [], leads: ['GER'] }
function readMembership(): Membership {
  try {
    const m = JSON.parse(localStorage.getItem(MEMBER_STORE) ?? 'null') as Membership | null
    if (m && Array.isArray(m.communities) && Array.isArray(m.requests)) return { ...m, leads: Array.isArray(m.leads) ? m.leads : DEFAULT_MEMBERSHIP.leads }
  } catch {
    /* fall through */
  }
  return DEFAULT_MEMBERSHIP
}

// Logos and banners are pictures: they go to IndexedDB (localStorage is only ~5 MB for the whole site and ran full).
function openDb(): Promise<IDBDatabase> {
  return new Promise((ok, bad) => {
    const req = indexedDB.open('cyn-demo-clans', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('kv')
    req.onsuccess = () => ok(req.result)
    req.onerror = () => bad(req.error)
  })
}
async function dbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb()
  return new Promise((ok, bad) => {
    const r = db.transaction('kv').objectStore('kv').get(key)
    r.onsuccess = () => ok(r.result as T | undefined)
    r.onerror = () => bad(r.error)
  })
}
async function dbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb()
  return new Promise((ok, bad) => {
    const tx = db.transaction('kv', 'readwrite')
    tx.objectStore('kv').put(value, key)
    tx.oncomplete = () => ok()
    tx.onerror = () => bad(tx.error)
  })
}
/** Pictures saved by an earlier version of the prototype lived in localStorage. */
function legacyCustoms(): Customs {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '{}') as Customs
  } catch {
    return {}
  }
}

/** Draws the picture into a w x h frame: "cover" times the zoom, moved by (px, py) = a share of the frame. */
function drawAdjusted(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number, zoom: number, px: number, py: number) {
  ctx.fillStyle = '#0b0f1a'
  ctx.fillRect(0, 0, w, h)
  const scale = Math.max(w / img.width, h / img.height) * zoom
  const dw = img.width * scale
  const dh = img.height * scale
  ctx.drawImage(img, w / 2 + px * w - dw / 2, h / 2 + py * h - dh / 2, dw, dh)
}

const fmtNum = (n: number) => n.toLocaleString('en-US')
const PERIOD_LABEL: Record<TaxPeriod, { de: string; en: string }> = { day: { de: 'pro Tag', en: 'per day' }, week: { de: 'pro Woche', en: 'per week' }, month: { de: 'pro Monat', en: 'per month' } }
const taxLabel = (t: CapTax, de: boolean) => (t.percent === 0 ? (de ? 'Keine Steuer' : 'No tax') : `${t.percent}% ${de ? 'Caps' : 'caps'} ${PERIOD_LABEL[t.period][de ? 'de' : 'en']}`)
const hash = (s: string) => [...s].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7)
const gradient = (hue: number): CSSProperties => ({ backgroundImage: `linear-gradient(120deg, hsl(${hue} 55% 22%), hsl(${(hue + 40) % 360} 60% 32%) 55%, hsl(${(hue + 80) % 360} 50% 18%))` })
const bannerStyle = (c: DemoClan, custom?: Custom): CSSProperties => (custom?.banner ?? c.banner ? { backgroundImage: `url("${custom?.banner ?? c.banner}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : gradient(c.hue))
const fadeDown: CSSProperties = { maskImage: 'linear-gradient(to bottom, black 30%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, black 30%, transparent)' }
/** The banner of a row: stretched over its whole length, getting stronger towards the right. */
const rowFade: CSSProperties = { maskImage: 'linear-gradient(to right, transparent 5%, black 75%)', WebkitMaskImage: 'linear-gradient(to right, transparent 5%, black 75%)' }

// ── small OpenFront-style building blocks ───────────────────────────────────────────────────────────────────────────────────────────────────────

const Icon = ({ d, className = 'h-5 w-5' }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
)
const ICON = {
  back: 'M19 12H5m6-6-6 6 6 6',
  bell: 'M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  chevronDown: 'm6 9 6 6 6-6',
  chevronRight: 'm9 6 6 6-6 6',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  external: 'M7 17 17 7M8 7h9v9',
  userPlus: 'M15 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M8.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19 8v6M22 11h-6',
  sort: 'M4 6h16M4 12h10M4 18h5',
  stats: 'M5 21V11m7 10V4m7 17v-7',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  replay: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  crown: 'M3 8l4 4 5-7 5 7 4-4-2 11H5z',
  shield: 'M12 3l8 3v6c0 4.5-3.2 7.6-8 9-4.8-1.4-8-4.5-8-9V6z',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  siren: 'M7 18v-6a5 5 0 0 1 10 0v6M5 21h14M12 3v2M4.2 7.2l1.4 1.4M19.8 7.2l-1.4 1.4',
}

const Cap = ({ className = 'h-4 w-4' }: { className?: string }) => <img src={BOTTLE_CAP} alt="" className={className} />
const Plutonium = ({ className = 'h-4 w-4' }: { className?: string }) => <img src={PLUTONIUM} alt="" className={className} />

/** The clan logo; without one OpenFront shows the tag on a square. */
function Logo({ c, custom, size }: { c: DemoClan; custom?: Custom; size: number }) {
  const src = custom?.logo ?? c.logo
  const box: CSSProperties = { width: size, height: size }
  return src ? (
    <img src={src} alt="" style={box} className="shrink-0 rounded-xl border border-white/10 bg-zinc-900 object-cover" />
  ) : (
    <span style={{ ...box, background: '#4a3322', fontSize: Math.max(10, size / 3.2) }} className="flex shrink-0 items-center justify-center rounded-xl border border-white/10 font-bold tracking-tight text-white">
      {c.tag}
    </span>
  )
}

/** The tag on a coloured square (as OpenFront shows a team without a logo). */
function TagSquare({ c, size }: { c: DemoClan; size: number }) {
  const long = c.tag.length > 3
  return (
    <span
      style={{ width: size, height: size, fontSize: size / (long ? 3.4 : 2.5), background: `hsl(${c.hue} 38% 22%)`, borderColor: `hsl(${c.hue} 38% 38%)` }}
      className="flex shrink-0 items-center justify-center rounded-xl border-2 font-bold tracking-tight text-white"
      aria-label={`Tag ${c.tag}`}
    >
      {c.tag}
    </span>
  )
}

/** Logo (when the team has one) on the left, then the tag on its square. Without a logo only the tag square shows. */
function Emblem({ c, custom, size }: { c: DemoClan; custom?: Custom; size: number }) {
  const src = custom?.logo ?? c.logo
  return (
    <span className="flex shrink-0 items-center gap-2.5">
      {src && <Logo c={c} custom={custom} size={size} />}
      <TagSquare c={c} size={size} />
    </span>
  )
}

type FameMode = 'ffa' | 'duel' | 'duo' | 'team' | 'clan'
type FamePeriod = 'week' | 'month' | 'all'
/** Sample numbers: a week / month of play brings in only a part of the all-time Elo and Winscore. */
const PERIOD_SHARE: Record<FamePeriod, number> = { week: 0.12, month: 0.4, all: 1 }
const FAME_MODES: [FameMode, string][] = [
  ['ffa', 'FFA Rating'],
  ['duel', '1v1'],
  ['duo', '2v2'],
  ['team', 'Team Winscore'],
  ['clan', 'Clan Elo'],
]
/** Your own player name in the demo: it is highlighted in the lists. */
const OWN_NAME = 'Zilka'
/** Sample leaderboard rank of a player in one mode (the more wins the better, with some variation per mode). */
const fameRank = (name: string, wins: number, mode: FameMode, period: FamePeriod = 'all') => Math.max(1, Math.round((40000 / (wins + 20)) * (0.6 + (hash(name + mode + (period === 'all' ? '' : period)) % 80) / 100)))
/** Sample rating shown next to the rank (Team Winscore is a score, the others are Elo-like ratings). */
const fameValue = (rank: number, mode: FameMode, period: FamePeriod = 'all') => (mode === 'team' ? Math.round((60000 * PERIOD_SHARE[period]) / (rank + 5)) : Math.round(2600 - (mode === 'ffa' ? 0 : mode === 'duel' ? 40 : 90) - 250 * Math.log10(rank)))
const FAME_OWN = 'border-sky-400/40 bg-sky-500/10'

/** Chat of a clan or community: members and followers write, everyone can read. Messages go through the same word filter as clan names. */
function ClanChat({ de, clan, fresh, canWrite, sent, onSend }: { de: boolean; clan: DemoClan; fresh: boolean; canWrite: boolean; sent: ChatMsg[]; onSend: (text: string) => void }) {
  const [text, setText] = useState('')
  const [emojis, setEmojis] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const names = clan.roster.map((m) => m.name)
  const seed: ChatMsg[] = fresh ? [] : (de ? CHAT_SEED.de : CHAT_SEED.en).map((t, i) => ({ name: names[i % Math.max(1, names.length)] ?? 'Player', text: t, at: `18:${String(5 + i * 7).padStart(2, '0')}` }))
  const all = [...seed, ...sent]
  const clean = text.trim()
  const blocked = clean !== '' && hasForbiddenWord(clean)
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [sent.length])
  const send = () => {
    if (!clean || blocked) return
    onSend(clean)
    setText('')
    setEmojis(false)
  }
  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="max-h-[26rem] min-h-[16rem] space-y-3 overflow-y-auto p-5" aria-label="Chat">
        {all.length === 0 && <p className="py-10 text-center text-sm text-zinc-500">{de ? 'Noch keine Nachrichten. Schreib die erste!' : 'No messages yet. Write the first one!'}</p>}
        {all.map((m, i) => (
          <div key={i}>
            <p className="text-sm">
              <span className={`font-bold ${m.name === 'Zilka' ? 'text-emerald-400' : 'text-sky-300'}`}>{m.name}</span>
              <span className="ml-2 text-[11px] text-zinc-500">{m.at}</span>
            </p>
            <p className="text-sm text-zinc-200">{m.text}</p>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      {emojis && canWrite && (
        <div className="grid grid-cols-10 gap-1 border-t border-white/10 p-3 sm:grid-cols-12" aria-label="Emojis">
          {GAME_EMOJIS.map((e) => (
            <button key={e} type="button" onClick={() => setText((t) => (t + e).slice(0, 200))} className="flex h-9 items-center justify-center rounded-lg text-xl hover:bg-white/10">
              {e}
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-3 border-t border-white/10 p-4">
        <button type="button" disabled={!canWrite} onClick={() => setEmojis((v) => !v)} aria-label="Emoji" aria-pressed={emojis} className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border text-2xl disabled:opacity-40 ${emojis ? 'border-sky-400/60 bg-sky-500/10' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}>
          😀
        </button>
        <input
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 200))}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          disabled={!canWrite}
          placeholder={canWrite ? (de ? 'Nachricht schreiben …' : 'Write a message …') : clan.kind === 'clan' ? (de ? 'Tritt dem Clan bei, um zu schreiben' : 'Join the clan to chat') : de ? 'Folge der Community, um zu schreiben' : 'Follow the community to chat'}
          className={`${inputCls} ${blocked ? 'border-red-500/70' : 'border-white/10'}`}
        />
        <button type="button" disabled={!canWrite || !clean || blocked} onClick={send} className={`${btnPrimary} shrink-0 px-6`} style={{ backgroundColor: BLUE }}>
          {de ? 'Senden' : 'Send'}
        </button>
      </div>
    </Card>
  )
}

function Pill({ children, tone }: { children: ReactNode; tone: 'blue' | 'green' | 'red' | 'gray' | 'gold' }) {
  const cls =
    tone === 'blue'
      ? 'border-sky-500/50 bg-sky-500/10 text-sky-300'
      : tone === 'green'
        ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
        : tone === 'red'
          ? 'border-red-500/50 bg-red-500/10 text-red-300'
          : tone === 'gold'
            ? 'border-amber-500/60 bg-amber-500/10 text-amber-300'
            : 'border-white/20 bg-white/5 text-zinc-300'
  return <span className={`whitespace-nowrap rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wider ${cls}`}>{children}</span>
}

const BackButton = ({ onClick, to, label }: { onClick?: () => void; to?: string; label: string }) => {
  const cls = 'flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
  return to ? (
    <Link to={to} aria-label={label} className={cls}>
      <Icon d={ICON.back} />
    </Link>
  ) : (
    <button type="button" onClick={onClick} aria-label={label} className={cls}>
      <Icon d={ICON.back} />
    </button>
  )
}

/** OpenFront's tab strip: capital letters, the active one blue with a blue underline. */
function Tabs<T extends string>({ items, value, onChange }: { items: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex shrink-0 justify-center gap-1 border-b border-white/10 bg-black/20" role="tablist">
      {items.map(([k, label]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={value === k}
          onClick={() => onChange(k)}
          className={`-mb-px border-b-2 px-5 py-4 text-[15px] font-bold uppercase tracking-wider transition-colors ${value === k ? '' : 'border-transparent text-zinc-400 hover:text-white'}`}
          style={value === k ? { borderColor: BLUE_LIGHT, color: BLUE_LIGHT } : undefined}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/** The rounded segmented switch (ALL / FFA / TEAM ..., RECENT / TOP DONORS ...). */
function Segmented<T extends string>({ items, value, onChange, small }: { items: [T, ReactNode][]; value: T; onChange: (v: T) => void; small?: boolean }) {
  return (
    <div className={`flex gap-1 rounded-xl border border-white/10 bg-black/30 p-1 ${small ? 'w-fit' : ''}`} role="tablist">
      {items.map(([k, label]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={value === k}
          onClick={() => onChange(k)}
          className={`flex items-center justify-center gap-1.5 rounded-lg border text-xs font-bold uppercase tracking-wider transition-colors ${small ? 'px-4 py-2' : 'flex-1 py-3'} ${value === k ? 'border-sky-700/70 bg-sky-900/40 text-sky-400' : 'border-transparent text-zinc-400 hover:text-white'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`rounded-xl border border-white/10 bg-white/[0.04] ${className}`}>{children}</div>
const Label = ({ children }: { children: ReactNode }) => <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">{children}</p>
const btnPrimary = 'rounded-xl px-6 py-3.5 text-sm font-black uppercase tracking-wider text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40'
const btnGhost = 'rounded-xl border border-white/10 bg-zinc-800/70 px-6 py-3.5 text-sm font-black uppercase tracking-wider text-white transition-colors hover:bg-zinc-700/70'
const selectCls = 'rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3.5 text-sm font-semibold text-white focus:outline-none [&_option]:bg-[#14161b]'
const inputCls = 'w-full rounded-xl border bg-white/[0.04] px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2'

/** The shell of a dialog: the same look as the clan window (back arrow, wide title, divider). */
function Dialog({ title, onClose, children, label }: { title: string; onClose: () => void; children: ReactNode; label: string }) {
  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-label={label}>
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0e1218] shadow-2xl">
        <div className="flex items-center gap-4 border-b border-white/10 px-6 py-5">
          <BackButton onClick={onClose} label={label} />
          <h2 className="text-2xl font-bold uppercase tracking-[0.15em] text-white">{title}</h2>
        </div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  )
}

/** Zoom in/out and move (drag, wheel or sliders) a logo or banner before it is saved. */
function ImageEditor({ what, src, de, onSave, onCancel }: { what: 'logo' | 'banner'; src: string; de: boolean; onSave: (dataUrl: string) => void; onCancel: () => void }) {
  const w = what === 'logo' ? 256 : 1600
  const h = what === 'logo' ? 256 : 240
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [bad, setBad] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [px, setPx] = useState(0)
  const [py, setPy] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null)
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

  useEffect(() => {
    const i = new Image()
    i.onload = () => setImg(i)
    i.onerror = () => setBad(true)
    i.src = src
  }, [src])

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (ctx && img) drawAdjusted(ctx, img, w, h, zoom, px, py)
  }, [img, w, h, zoom, px, py])

  const slider = (label: string, value: number, min: number, max: number, step: number, set: (v: number) => void) => (
    <label className="flex items-center gap-3">
      <span className="w-32 shrink-0">
        <Label>{label}</Label>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} className="flex-1" />
    </label>
  )

  return (
    <Dialog title={what === 'logo' ? (de ? 'Logo anpassen' : 'Adjust logo') : de ? 'Banner anpassen' : 'Adjust banner'} onClose={onCancel} label={what === 'logo' ? 'Logo' : 'Banner'}>
      {bad ? (
        <p className="text-sm text-amber-400">{de ? 'Das Bild konnte nicht gelesen werden.' : 'The picture could not be read.'}</p>
      ) : (
        <>
          <canvas
            ref={canvas}
            width={w}
            height={h}
            className={`touch-none cursor-grab rounded-xl border border-white/15 active:cursor-grabbing ${what === 'logo' ? 'mx-auto w-64' : 'w-full'}`}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = { x: e.clientX, y: e.clientY, px, py }
            }}
            onPointerMove={(e) => {
              const d = drag.current
              if (!d) return
              const r = e.currentTarget.getBoundingClientRect()
              setPx(clamp(d.px + (e.clientX - d.x) / r.width, -1, 1))
              setPy(clamp(d.py + (e.clientY - d.y) / r.height, -1, 1))
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            onWheel={(e) => setZoom((z) => clamp(z * (e.deltaY < 0 ? 1.08 : 1 / 1.08), 0.3, 4))}
          />
          <p className="text-center text-xs text-zinc-500">{de ? 'Mit der Maus verschieben, mit dem Mausrad oder dem Regler zoomen.' : 'Drag to move, use the mouse wheel or the slider to zoom.'}</p>
          <div className="space-y-3">
            {slider('Zoom', zoom, 0.3, 4, 0.01, setZoom)}
            {slider(de ? 'Links / Rechts' : 'Left / right', px, -1, 1, 0.005, setPx)}
            {slider(de ? 'Oben / Unten' : 'Up / down', py, -1, 1, 0.005, setPy)}
          </div>
        </>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <button type="button" onClick={() => (setZoom(1), setPx(0), setPy(0))} className="mr-auto text-xs font-bold uppercase tracking-wider text-zinc-400 hover:text-white">
          {de ? 'Zurücksetzen' : 'Reset'}
        </button>
        <button type="button" onClick={onCancel} className={btnGhost}>
          {de ? 'Abbrechen' : 'Cancel'}
        </button>
        <button type="button" disabled={!img} onClick={() => canvas.current && onSave(canvas.current.toDataURL('image/jpeg', 0.85))} className={btnPrimary} style={{ backgroundColor: BLUE }}>
          {de ? 'Übernehmen' : 'Apply'}
        </button>
      </div>
    </Dialog>
  )
}

/** "Create a clan": every requirement is shown up front and checked live (also against every clan and community that exists). */
function CreateClanDialog({ de, taken, currentClan, cooldown, wallet, onCreate, onCancel }: { de: boolean; taken: DemoClan[]; currentClan: string | null; cooldown: number; wallet: number; onCreate: (c: DemoClan) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [tag, setTag] = useState('')
  const [open, setOpen] = useState(true)
  const [description, setDescription] = useState('')

  const cleanName = name.trim().replace(/\s+/g, ' ')
  const nameLenOk = cleanName.length >= NAME_MIN && cleanName.length <= NAME_MAX
  const nameTaken = taken.some((c) => normName(c.name) === normName(name))
  const tagFormatOk = TAG_RE.test(tag)
  const tagTaken = taken.some((c) => c.tag.toUpperCase() === tag.toUpperCase())
  const nameClean = !hasForbiddenWord(name)
  const tagClean = !hasForbiddenWord(tag)
  const notInClan = currentClan == null
  const canPay = wallet >= CREATE_COST
  const ok = notInClan && cooldown === 0 && canPay && nameLenOk && !nameTaken && nameClean && tagFormatOk && !tagTaken && tagClean

  /** One line of the checklist: grey until the field is touched, then green or red. */
  const rule = (good: boolean, text: string, touched: boolean) => (
    <li className={`flex items-center gap-2 text-sm ${!touched ? 'text-zinc-500' : good ? 'text-emerald-400' : 'text-red-400'}`}>
      <span aria-hidden className="w-4 text-center">
        {!touched ? '•' : good ? '✓' : '✕'}
      </span>
      {text}
    </li>
  )

  const submit = () => {
    if (!ok) return
    const t = tag.toUpperCase()
    onCreate({
      tag: t,
      name: cleanName,
      kind: 'clan',
      members: 1,
      slots: SLOT_START,
      tax: NO_TAX,
      open,
      boosted: false,
      plutonium: 0,
      caps: 0,
      elo: START_ELO,
      description: { de: description.trim() || 'Ein neuer Clan.', en: description.trim() || 'A new clan.' },
      hue: hash(t) % 360,
      roster: [{ name: de ? 'Du' : 'You', role: 'leader', wins: 0 }],
    })
  }

  return (
    <Dialog title={de ? 'Clan erstellen' : 'Create a clan'} onClose={onCancel} label={de ? 'Clan erstellen' : 'Create a clan'}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <Card className="space-y-2 p-4">
          <Label>{de ? 'Voraussetzungen' : 'Requirements'}</Label>
          <ul className="space-y-1">
            {rule(notInClan, de ? 'Du bist in keinem Clan (ein Spieler kann nur in einem Clan sein)' : 'You are in no clan (a player can only be in one clan)', true)}
            {cooldown > 0 && rule(false, de ? `Keine Clan-Wartezeit (noch ${cooldown} ${cooldown === 1 ? 'Tag' : 'Tage'})` : `No clan cooldown (${cooldown} ${cooldown === 1 ? 'day' : 'days'} left)`, true)}
            {rule(canPay, de ? `${CREATE_COST} Plutonium (du hast ${fmtNum(wallet)})` : `${CREATE_COST} Plutonium (you have ${fmtNum(wallet)})`, true)}
            {rule(nameLenOk, de ? `Name: ${NAME_MIN} bis ${NAME_MAX} Zeichen` : `Name: ${NAME_MIN} to ${NAME_MAX} characters`, name.length > 0)}
            {rule(tagFormatOk, de ? 'Kürzel: 2 bis 5 Zeichen, nur Buchstaben und Zahlen' : 'Tag: 2 to 5 characters, letters and numbers only', tag.length > 0)}
          </ul>
          <p className="pt-1 text-sm text-amber-300">{de ? 'Name und Kürzel können nach dem Erstellen nicht mehr geändert werden.' : 'Name and tag cannot be changed after creating the clan.'}</p>
        </Card>

        <div className="space-y-2">
          <label htmlFor="clan-name">
            <Label>{de ? 'Clan-Name' : 'Clan name'}</Label>
          </label>
          <input id="clan-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX + 10} autoFocus className={`${inputCls} ${name.length > 0 && (!nameLenOk || nameTaken || !nameClean) ? 'border-red-500/70' : 'border-white/10'}`} />
          {name.length > 0 && nameTaken && <p className="text-sm text-red-400">{de ? 'Name ist schon vergeben' : 'Name is already taken'}</p>}
          {name.length > 0 && !nameTaken && !nameClean && <p className="text-sm text-red-400">{de ? 'Name enthält unerlaubte Wörter' : 'Name contains forbidden words'}</p>}
        </div>

        <div className="space-y-2">
          <label htmlFor="clan-tag">
            <Label>{de ? 'Clan-Kürzel (Tag)' : 'Clan tag'}</Label>
          </label>
          <input id="clan-tag" value={tag} onChange={(e) => setTag(e.target.value.toUpperCase())} maxLength={8} className={`${inputCls} uppercase ${tag.length > 0 && (!tagFormatOk || tagTaken || !tagClean) ? 'border-red-500/70' : 'border-white/10'}`} />
          {tag.length > 0 && tagTaken && <p className="text-sm text-red-400">{de ? 'Kürzel ist schon vergeben' : 'Tag is already taken'}</p>}
          {tag.length > 0 && !tagTaken && !tagClean && <p className="text-sm text-red-400">{de ? 'Kürzel enthält unerlaubte Wörter' : 'Tag contains forbidden words'}</p>}
        </div>

        <div className="space-y-2">
          <label htmlFor="clan-desc">
            <Label>{de ? 'Beschreibung (optional)' : 'Description (optional)'}</Label>
          </label>
          <textarea id="clan-desc" value={description} onChange={(e) => setDescription(e.target.value.slice(0, 200))} rows={2} className={`${inputCls} border-white/10`} />
        </div>

        <Segmented
          value={open ? 'open' : 'invite'}
          onChange={(v) => setOpen(v === 'open')}
          items={[
            ['open', de ? 'Offen für alle' : 'Open to everybody'],
            ['invite', de ? 'Nur auf Einladung' : 'Invite only'],
          ]}
        />

        <div className="flex justify-end gap-3">
          <button type="button" onClick={onCancel} className={btnGhost}>
            {de ? 'Abbrechen' : 'Cancel'}
          </button>
          <button type="submit" disabled={!ok} title={ok ? undefined : de ? 'Erst alle Voraussetzungen erfüllen' : 'Meet all requirements first'} className={`${btnPrimary} flex items-center justify-center gap-2`} style={{ backgroundColor: BLUE }}>
            {de ? 'Clan erstellen für' : 'Create clan for'} {CREATE_COST}
            <Plutonium className="h-5 w-5" />
          </button>
        </div>
      </form>
    </Dialog>
  )
}

/** The rules of a clan, numbered, each with a title and an explanation. */
function RulesList({ rules }: { rules: ClanRule[] }) {
  return (
    <ol className="space-y-3">
      {rules.map((r, i) => (
        <li key={i}>
          <p className="text-sm font-bold text-white">
            {i + 1}. {r.title}
          </p>
          {r.text && <p className="mt-0.5 text-sm text-zinc-300">{r.text}</p>}
        </li>
      ))}
    </ol>
  )
}

/** Application to an invite-only clan: in-game name, player ID, how active, preferred mode, message. */
function ApplyDialog({ de, clan, rules, checks, needMessage, initial, onSubmit, onClose }: { de: boolean; clan: DemoClan; rules: ClanRule[]; checks: { id: string; text: string; ok: boolean }[]; needMessage: boolean; initial?: Application; onSubmit: (a: Application) => void; onClose: () => void }) {
  const [name, setName] = useState(initial?.name ?? 'Zilka')
  const [playerId, setPlayerId] = useState(initial?.playerId ?? '')
  const [daily, setDaily] = useState(initial?.daily ?? 7)
  const [mode, setMode] = useState(initial?.mode ?? 'Teams')
  const [message, setMessage] = useState(initial?.message ?? '')
  const [accepted, setAccepted] = useState(rules.length === 0 || !!initial)
  const msgOk = !needMessage || message.trim().length >= 10
  const idOk = /^[A-Za-z0-9]{6,12}$/.test(playerId.trim())
  const nameOk = name.trim().length >= 2 && name.trim().length <= 30
  const reqOk = checks.every((c) => c.ok)
  const ok = nameOk && idOk && msgOk && reqOk && accepted
  const title = initial ? (de ? 'Bewerbung bearbeiten' : 'Edit application') : de ? 'Bewerben' : 'Apply'
  return (
    <Dialog title={`${title} [${clan.tag}]`} onClose={onClose} label={title}>
      {rules.length > 0 && (
        <Card className="space-y-3 p-4">
          <Label>{de ? 'Regeln' : 'Rules'}</Label>
          <RulesList rules={rules} />
        </Card>
      )}
      {(checks.length > 0 || needMessage) && (
        <Card className="space-y-1 p-4">
          <Label>{de ? 'Voraussetzungen' : 'Requirements'}</Label>
          <ul className="space-y-1 text-sm">
            {checks.map((c) => (
              <li key={c.id} className={c.ok ? 'text-emerald-400' : 'text-red-400'}>
                {c.ok ? '✓' : '✕'} {c.text}
              </li>
            ))}
            {needMessage && <li className={msgOk ? 'text-emerald-400' : 'text-zinc-400'}>{msgOk ? '✓' : '•'} {de ? 'Nachricht an die Leader (mindestens 10 Zeichen)' : 'Message to the leaders (at least 10 characters)'}</li>}
          </ul>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-4">
        <label className="space-y-2">
          <Label>{de ? 'Name im Spiel' : 'In-game name'}</Label>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} className={`${inputCls} ${nameOk ? 'border-white/10' : 'border-red-500/70'}`} />
        </label>
        <label className="space-y-2">
          <Label>{de ? 'Spieler-ID' : 'Player ID'}</Label>
          <input value={playerId} onChange={(e) => setPlayerId(e.target.value)} maxLength={12} placeholder="VwrhdELE" className={`${inputCls} ${playerId === '' || idOk ? 'border-white/10' : 'border-red-500/70'}`} />
        </label>
        <label className="space-y-2">
          <Label>{de ? 'Aktive Tage pro Woche' : 'Active days per week'}</Label>
          <select value={daily} onChange={(e) => setDaily(Number(e.target.value))} className={`${inputCls} border-white/10`}>
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-2">
          <Label>{de ? 'Bevorzugter Modus' : 'Preferred mode'}</Label>
          <select value={mode} onChange={(e) => setMode(e.target.value)} className={`${inputCls} border-white/10`}>
            {MODES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="space-y-2">
        <label htmlFor="apply-msg">
          <Label>{needMessage ? (de ? 'Nachricht' : 'Message') : de ? 'Nachricht (optional)' : 'Message (optional)'}</Label>
        </label>
        <textarea id="apply-msg" value={message} onChange={(e) => setMessage(e.target.value.slice(0, 300))} rows={3} className={`${inputCls} border-white/10`} />
      </div>
      {rules.length > 0 && (
        <label className="flex items-center gap-2 text-sm text-zinc-200">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
          {de ? 'Ich habe die Regeln gelesen und akzeptiere sie' : 'I have read and accept the rules'}
        </label>
      )}
      <button type="button" disabled={!ok} onClick={() => onSubmit({ name: name.trim(), playerId: playerId.trim(), daily, mode, message: message.trim(), at: nowText() })} className={`${btnPrimary} w-full`} style={{ backgroundColor: BLUE }}>
        {initial ? (de ? 'Änderungen speichern' : 'Save changes') : de ? 'Bewerbung senden' : 'Send application'}
      </button>
    </Dialog>
  )
}

/** Your own application to an invite-only clan, shown on the clan page until the leaders decide: details, status, edit / withdraw. */
function ApplicationTicket({ de, clan, app, onEdit, onWithdraw }: { de: boolean; clan: DemoClan; app: Application; onEdit: () => void; onWithdraw: () => void }) {
  const field = (label: string, value: ReactNode) => (
    <div>
      <Label>{label}</Label>
      <p className="mt-1 text-sm font-semibold text-white">{value}</p>
    </div>
  )
  return (
    <section aria-label="Clan application">
      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <Label>{de ? 'Deine Bewerbung' : 'Your application'}</Label>
          <Pill tone="gold">{de ? 'Ausstehend' : 'Pending'}</Pill>
        </div>
        <p className="text-sm text-zinc-300">{de ? `Die Leader von ${clan.name} prüfen deine Bewerbung.` : `The leaders of ${clan.name} are reviewing your application.`}</p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
          {field(de ? 'Spielername' : 'In-game name', app.name)}
          {field('Player ID', app.playerId)}
          {field(de ? 'Aktive Tage pro Woche' : 'Active days per week', `${app.daily} / 7`)}
          {field(de ? 'Bevorzugter Modus' : 'Preferred mode', app.mode)}
        </div>
        {app.message && (
          <div className="space-y-1">
            <Label>{de ? 'Nachricht' : 'Message'}</Label>
            <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-zinc-200">{app.message}</p>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-zinc-500">
            {de ? 'Gesendet' : 'Sent'} {app.at}
          </span>
          <div className="flex gap-3">
            <button type="button" onClick={onEdit} className={`${btnGhost} !py-2.5`}>
              {de ? 'Bearbeiten' : 'Edit'}
            </button>
            <button type="button" onClick={onWithdraw} className={`${btnGhost} !py-2.5 !text-red-300`}>
              {de ? 'Zurückziehen' : 'Withdraw'}
            </button>
          </div>
        </div>
      </Card>
    </section>
  )
}

/** The reasons of OpenFront's player report (botting, griefing, inappropriate username, teaming) plus two for what is new here: a clan's logo and banner. */
const REPORT_REASONS = [
  { id: 'inappropriate_name', de: 'Unangemessener Name oder Kürzel', en: 'Inappropriate name or tag' },
  { id: 'inappropriate_image', de: 'Unangemessenes Logo oder Banner', en: 'Inappropriate logo or banner' },
  { id: 'botting', de: 'Botting', en: 'Botting' },
  { id: 'griefing', de: 'Griefing', en: 'Griefing' },
  { id: 'teaming', de: 'Teaming', en: 'Teaming' },
] as const

/** Same flow as OpenFront's "Report player": pick one reason, submit, nothing comes back to the reporter. */
function ReportDialog({ de, clan, onSubmit, onClose }: { de: boolean; clan: DemoClan; onSubmit: () => void; onClose: () => void }) {
  const [reason, setReason] = useState<string | null>(null)
  const title = clan.kind === 'clan' ? (de ? 'Clan melden' : 'Report clan') : de ? 'Community melden' : 'Report community'
  return (
    <Dialog title={title} onClose={onClose} label={title}>
      <Card className="flex items-center gap-3 px-4 py-3">
        <Logo c={clan} size={36} />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-100">{clan.name}</span>
        <span className="text-xs font-bold text-zinc-400">[{clan.tag}]</span>
      </Card>
      <div className="flex flex-col gap-1" role="radiogroup">
        {REPORT_REASONS.map((r) => {
          const selected = reason === r.id
          return (
            <button
              key={r.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setReason(r.id)}
              className={`w-full rounded-lg border px-3 py-2 text-left text-sm font-semibold transition-colors ${selected ? 'border-red-400/60 bg-red-500/15 text-red-300' : 'border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/10'}`}
            >
              {de ? r.de : r.en}
            </button>
          )
        })}
      </div>
      <button type="button" disabled={reason === null} onClick={onSubmit} className="w-full rounded-lg border border-red-400/40 bg-red-500/15 py-2.5 text-sm font-semibold text-red-300 transition-colors hover:bg-red-500/25 disabled:cursor-not-allowed disabled:opacity-40">
        {de ? 'Meldung senden' : 'Submit report'}
      </button>
    </Dialog>
  )
}

/** "Manage": member slots (clans), logo and banner (unlocked once for 100 Plutonium each), channel links (communities). */
function ManageDialog({ de, clan, slots, plutonium, isLeader, rules, reqs, onRules, tax, onTax, logoUnlocked, bannerUnlocked, hasCustom, channels, error, onClose, onUpgrade, onUnlock, onPick, onResetLook, onSaveChannels }: {
  de: boolean
  clan: DemoClan
  slots: number | null
  plutonium: number
  isLeader: boolean
  rules: ClanRule[]
  reqs: ClanReqs
  onRules: (rules: ClanRule[], reqs: ClanReqs) => void
  tax: CapTax
  onTax: (t: CapTax) => void
  logoUnlocked: boolean
  bannerUnlocked: boolean
  hasCustom: boolean
  channels?: { youtube?: string; twitch?: string }
  error: string | null
  onClose: () => void
  onUpgrade: () => void
  onUnlock: (what: 'logo' | 'banner') => void
  onPick: (what: 'logo' | 'banner') => void
  onResetLook: () => void
  onSaveChannels: (c: { youtube?: string; twitch?: string }) => void
}) {
  const isClan = clan.kind === 'clan'
  const atMax = (slots ?? 0) >= CLAN_LIMIT
  const canBuy = (cost: number) => isLeader && plutonium >= cost
  const [yt, setYt] = useState(channels?.youtube ?? '')
  const [tw, setTw] = useState(channels?.twitch ?? '')
  const urlOk = (v: string) => v.trim() === '' || /^https:\/\/\S+$/.test(v.trim())
  const linksOk = urlOk(yt) && urlOk(tw)
  const [rulesText, setRulesText] = useState(rules.map((r) => (r.text ? `${r.title} | ${r.text}` : r.title)).join('\n'))
  const [minWins, setMinWins] = useState(String(reqs.minWins ?? 0))
  const [minPrestige, setMinPrestige] = useState(String(reqs.minPrestige ?? 0))
  const [minLevel, setMinLevel] = useState(String(reqs.minLevel ?? 0))
  const [needMsg, setNeedMsg] = useState(!!reqs.message)
  const ruleLines = rulesText.split('\n').map((l) => l.trim()).filter(Boolean)
  const parsedRules: ClanRule[] = ruleLines.map((l) => {
    const i = l.indexOf('|')
    const title = (i < 0 ? l : l.slice(0, i)).trim()
    const text = i < 0 ? '' : l.slice(i + 1).trim()
    return text ? { title, text } : { title }
  })
  const rulesOk = parsedRules.length <= 10 && parsedRules.every((r) => r.title.length > 0 && r.title.length <= 60 && (r.text?.length ?? 0) <= 300 && !hasForbiddenWord(`${r.title} ${r.text ?? ''}`))
  const num = (v: string, max: number) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)))
  const buyLabel = (cost: number) => (
    <>
      {de ? 'Freischalten für' : 'Unlock for'} {cost}
      <Plutonium className="h-5 w-5" />
    </>
  )
  const lookRow = (what: 'logo' | 'banner', unlocked: boolean) => (
    <div className="flex items-center justify-between gap-3">
      <Label>{what === 'logo' ? 'Logo' : 'Banner'}</Label>
      {unlocked ? (
        <button type="button" onClick={() => onPick(what)} className={`${btnGhost} !py-2.5`}>
          {what === 'logo' ? (de ? 'Logo wählen' : 'Choose logo') : de ? 'Banner wählen' : 'Choose banner'}
        </button>
      ) : (
        <button type="button" disabled={!canBuy(LOOK_COST)} onClick={() => onUnlock(what)} className={`${btnPrimary} flex items-center gap-2 !py-2.5`} style={{ backgroundColor: BLUE }}>
          {buyLabel(LOOK_COST)}
        </button>
      )}
    </div>
  )
  return (
    <Dialog title={isClan ? (de ? 'Clan verwalten' : 'Manage clan') : de ? 'Community verwalten' : 'Manage community'} onClose={onClose} label="Manage">
      <div className="space-y-5">
        {isClan && slots != null && (
          <Card className="space-y-3 p-5">
            <Label>{de ? 'Mitglieder-Plätze' : 'Member slots'}</Label>
            <p className="text-2xl font-bold text-white">
              {fmtNum(clan.members)} <span className="text-base font-semibold text-zinc-400">/ {slots}</span>
            </p>
            <div className="h-3 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={CLAN_LIMIT} aria-valuenow={slots}>
              <div className="h-full rounded-full" style={{ width: `${(slots / CLAN_LIMIT) * 100}%`, backgroundColor: BLUE }} />
            </div>
            <button type="button" disabled={atMax || !canBuy(UPGRADE_COST)} onClick={onUpgrade} className={`${btnPrimary} flex w-full items-center justify-center gap-2`} style={{ backgroundColor: BLUE }}>
              {atMax ? (de ? `Maximum erreicht (${CLAN_LIMIT} Plätze)` : `Maximum reached (${CLAN_LIMIT} slots)`) : (
                <>
                  {de ? `+${SLOT_STEP} Plätze für ${UPGRADE_COST}` : `+${SLOT_STEP} slots for ${UPGRADE_COST}`}
                  <Plutonium className="h-5 w-5" />
                </>
              )}
            </button>
          </Card>
        )}

        <Card className="flex items-center justify-between gap-4 p-5">
          <div>
            <Label>{isClan ? (de ? 'Plutonium des Clans' : 'Clan Plutonium') : de ? 'Plutonium der Community' : 'Community Plutonium'}</Label>
            <p className="mt-1 flex items-center gap-2 text-xl font-bold text-emerald-400">
              <Plutonium className="h-5 w-5" />
              {fmtNum(plutonium)}
            </p>
          </div>
        </Card>

        {isLeader && (
          <Card className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <Label>{de ? 'Cap-Steuer' : 'Cap tax'}</Label>
              <span className="text-lg font-bold text-amber-300">
                {tax.percent}% {de ? 'Caps' : 'caps'}
              </span>
            </div>
            <input type="range" min={0} max={TAX_MAX} step={1} value={tax.percent} onChange={(e) => onTax({ ...tax, percent: Number(e.target.value) })} className="w-full" aria-label={de ? 'Cap-Steuer in Prozent' : 'Cap tax in percent'} />
            <Segmented<TaxPeriod>
              value={tax.period}
              onChange={(period) => onTax({ ...tax, period })}
              items={[
                ['day', de ? 'Pro Tag' : 'Per day'],
                ['week', de ? 'Pro Woche' : 'Per week'],
                ['month', de ? 'Pro Monat' : 'Per month'],
              ]}
            />
          </Card>
        )}

        {isLeader && isClan && (
          <Card className="space-y-3 p-5">
            <Label>{de ? 'Regeln (eine pro Zeile: Titel | Erklärung)' : 'Rules (one per line: title | explanation)'}</Label>
            <textarea value={rulesText} onChange={(e) => setRulesText(e.target.value)} rows={4} className={`${inputCls} ${rulesOk ? 'border-white/10' : 'border-red-500/70'}`} />
            <Label>{de ? 'Voraussetzungen für Bewerber' : 'Requirements for applicants'}</Label>
            <div className="grid grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-xs text-zinc-400">{de ? 'Siege (mindestens)' : 'Wins (minimum)'}</span>
                <input type="number" min={0} max={100000} value={minWins} onChange={(e) => setMinWins(e.target.value)} className={`${inputCls} border-white/10`} />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-zinc-400">{de ? 'Prestige (mindestens)' : 'Prestige (minimum)'}</span>
                <input type="number" min={0} max={10} value={minPrestige} onChange={(e) => setMinPrestige(e.target.value)} className={`${inputCls} border-white/10`} />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-zinc-400">{de ? 'Level (mindestens)' : 'Level (minimum)'}</span>
                <input type="number" min={0} max={100} value={minLevel} onChange={(e) => setMinLevel(e.target.value)} className={`${inputCls} border-white/10`} />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm text-zinc-200">
              <input type="checkbox" checked={needMsg} onChange={(e) => setNeedMsg(e.target.checked)} />
              {de ? 'Bewerber müssen eine Nachricht schreiben' : 'Applicants must write a message'}
            </label>
            <button type="button" disabled={!rulesOk} onClick={() => onRules(parsedRules, { minWins: num(minWins, 100000) || undefined, minPrestige: num(minPrestige, 10) || undefined, minLevel: num(minLevel, 100) || undefined, message: needMsg || undefined })} className={`${btnPrimary} w-full`} style={{ backgroundColor: BLUE }}>
              {de ? 'Speichern' : 'Save'}
            </button>
          </Card>
        )}

        {isLeader && (
          <Card className="space-y-4 p-5">
            {lookRow('logo', logoUnlocked)}
            {lookRow('banner', bannerUnlocked)}
            {hasCustom && (
              <button type="button" onClick={onResetLook} className="text-xs font-bold uppercase tracking-wider text-red-400 hover:underline">
                {de ? 'Zurücksetzen' : 'Reset'}
              </button>
            )}
            {error && <p className="text-xs text-amber-400">{error}</p>}
          </Card>
        )}

        {(() => {
          const rows: [string, boolean[]][] = isClan
            ? [
                [de ? 'Chat schreiben und spenden' : 'Write in chat and donate', [true, true, true]],
                [de ? 'Beitrittsanfragen bearbeiten' : 'Handle join requests', [true, true, false]],
                [de ? 'Mitglieder-Plätze kaufen' : 'Buy member slots', [true, true, false]],
                [de ? 'Regeln und Voraussetzungen ändern' : 'Change rules and requirements', [true, false, false]],
                [de ? 'Cap-Steuer ändern' : 'Change cap tax', [true, false, false]],
                [de ? 'Logo und Banner ändern' : 'Change logo and banner', [true, false, false]],
              ]
            : [
                [de ? 'Chat schreiben' : 'Write in chat', [true, true]],
                [de ? 'Cap-Steuer ändern' : 'Change cap tax', [true, false]],
                [de ? 'Logo und Banner ändern' : 'Change logo and banner', [true, false]],
                [de ? 'YouTube- und Twitch-Link ändern' : 'Change YouTube and Twitch links', [true, false]],
              ]
          const heads = isClan ? ['Leader', 'Officer', de ? 'Mitglied' : 'Member'] : ['Leader', 'Follower']
          return (
            <Card className="space-y-3 p-5">
              <Label>{de ? 'Rollen und Rechte' : 'Roles and permissions'}</Label>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    <th className="pb-2 text-left font-bold" />
                    {heads.map((h) => (
                      <th key={h} className="pb-2 text-center font-bold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([what, perms]) => (
                    <tr key={what} className="border-t border-white/10">
                      <td className="py-2 pr-3 text-zinc-200">{what}</td>
                      {perms.map((ok, i) => (
                        <td key={i} className={`py-2 text-center font-bold ${ok ? 'text-emerald-400' : 'text-zinc-600'}`} aria-label={ok ? (de ? 'erlaubt' : 'allowed') : de ? 'nicht erlaubt' : 'not allowed'}>
                          {ok ? '✓' : '–'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )
        })()}

        {isLeader && !isClan && (
          <Card className="space-y-3 p-5">
            <label className="block space-y-2">
              <Label>YouTube</Label>
              <input value={yt} onChange={(e) => setYt(e.target.value)} placeholder="https://www.youtube.com/@…" className={`${inputCls} ${urlOk(yt) ? 'border-white/10' : 'border-red-500/70'}`} />
            </label>
            <label className="block space-y-2">
              <Label>Twitch</Label>
              <input value={tw} onChange={(e) => setTw(e.target.value)} placeholder="https://www.twitch.tv/…" className={`${inputCls} ${urlOk(tw) ? 'border-white/10' : 'border-red-500/70'}`} />
            </label>
            <button type="button" disabled={!linksOk} onClick={() => onSaveChannels({ youtube: yt.trim() || undefined, twitch: tw.trim() || undefined })} className={`${btnPrimary} w-full`} style={{ backgroundColor: BLUE }}>
              {de ? 'Speichern' : 'Save'}
            </button>
          </Card>
        )}
      </div>
    </Dialog>
  )
}

// ── sample data for the detail tabs ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

const SINCE = ['25.6.2026.', '3.7.2026.', '19.8.2026.', '2.10.2026.', '14.11.2026.']
const lossesOf = (m: DemoMember) => Math.max(1, Math.round(m.wins * (0.12 + (hash(m.name) % 40) / 100)))

interface Game {
  map: string
  result: 'win' | 'loss'
  mode: 'FFA' | 'TEAM' | 'HVN' | 'RANKED'
  type: string
  players: string
  duration: string
  time: string
}
const GAMES: Game[] = [
  { map: 'PASSAGE', result: 'win', mode: 'FFA', type: 'FFA', players: '1 / 12 total', duration: '15min 45s', time: 'Today at 09:13' },
  { map: 'PLUTO', result: 'loss', mode: 'TEAM', type: '7 Teams', players: '3 / 14 total', duration: '6min 42s', time: 'Today at 09:07' },
  { map: 'VANCOUVER ISLAND', result: 'loss', mode: 'FFA', type: 'FFA', players: '1 / 50 total', duration: '12min 03s', time: 'Today at 08:40' },
  { map: 'MADAGASCAR', result: 'win', mode: 'RANKED', type: '1v1', players: '1 / 2 total', duration: '9min 18s', time: 'Today at 08:12' },
  { map: 'LEVANT', result: 'win', mode: 'TEAM', type: 'Duos', players: '4 / 24 total', duration: '21min 30s', time: 'Yesterday at 22:31' },
  { map: 'PLUTO', result: 'loss', mode: 'HVN', type: 'Humans vs Nations', players: '5 / 5 total', duration: '18min 02s', time: 'Yesterday at 21:05' },
]

function GameCard({ g, names, de }: { g: Game; names: string[]; de: boolean }) {
  const win = g.result === 'win'
  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.04]">
      <div className="relative h-40 bg-gradient-to-b from-[#16324d] to-[#0b1624]">
        <img src={CDN + MAPS[g.map]} alt="" className="absolute inset-0 h-full w-full object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
        <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-black uppercase tracking-wide text-white ${win ? 'bg-green-600' : 'bg-red-600'}`}>{win ? (de ? 'Sieg!' : 'Victory!') : de ? 'Niederlage' : 'Defeat'}</span>
        <span className="absolute right-3 top-3 flex gap-2">
          {[ICON.stats, ICON.link, ICON.replay].map((d) => (
            <span key={d} className="flex h-9 w-9 items-center justify-center rounded-lg text-white" style={{ backgroundColor: BLUE }}>
              <Icon d={d} className="h-4 w-4" />
            </span>
          ))}
        </span>
        <span className="absolute bottom-3 left-3 text-sm font-black uppercase tracking-wide text-white">{g.map}</span>
        <span className="absolute bottom-3 right-3 rounded-md bg-black/70 px-2.5 py-1 text-[11px] font-bold text-white">{g.time}</span>
      </div>
      <div className="grid grid-cols-3 gap-2 border-t border-white/10 px-4 py-3 text-center">
        {[
          [de ? 'Spielart' : 'Game type', g.type],
          [de ? 'Clan-Spieler' : 'Clan players', g.players],
          [de ? 'Dauer' : 'Duration', g.duration],
        ].map(([k, v]) => (
          <div key={k}>
            <Label>{k}</Label>
            <p className="mt-1 text-sm font-semibold text-white">{v}</p>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider">
        <span className={win ? 'text-green-400' : 'text-zinc-500'}>{win ? (de ? 'Siegreiche Clan-Mitglieder: ' : 'Clan member winners: ') : de ? 'Clan-Mitglieder: ' : 'Clan members: '}</span>
        <span className="font-bold normal-case text-sky-300">{names.join(', ')}</span>
      </div>
    </div>
  )
}

/** A player's name in OpenFront's light blue: a verified account gets the blue check, everybody else the #id. */
function PlayerName({ name, verified, id }: { name: string; verified: boolean; id: number }) {
  return (
    <span className="flex items-center gap-1.5 text-[15px] font-bold text-sky-300">
      {name}
      {verified ? (
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-sky-400" fill="none" aria-hidden>
          <circle cx="12" cy="12" r="10" fill="currentColor" />
          <path d="m7.500 12.500 3 3 6-6.500" stroke="#0e1218" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <span className="font-normal text-zinc-500">#{id}</span>
      )}
    </span>
  )
}

export default function DevClans() {
  const { language, setLanguage } = useLanguage()
  const de = language === 'de'
  const [copied, setCopied] = useState(false)
  const [params, setParams] = useSearchParams()
  const [customs, setCustoms] = useState<Customs>({})
  const [query, setQuery] = useState('')
  const [member, setMember] = useState<Membership>(readMembership)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<DemoClan[]>(readCreated)
  const [clanState, setClanState] = useState<ClanState>(readState)
  const [managing, setManaging] = useState(false)
  const [wallet, setWallet] = useState(readWallet)
  const [reported, setReported] = useState<string[]>(readReported)
  const [reporting, setReporting] = useState(false)
  const [applying, setApplying] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [fameMode, setFameMode] = useState<FameMode>('ffa')
  const [famePeriod, setFamePeriod] = useState<FamePeriod>('all')
  const [chats, setChats] = useState<Record<string, ChatMsg[]>>(readChats)
  const [logs, setLogs] = useState<Record<string, LogEntry[]>>(readLogs)
  const [logFilter, setLogFilter] = useState<'all' | 'join' | 'leave' | 'rank'>('all')
  const addLog = (tag: string, e: Omit<LogEntry, 'at'>) => setLogs((l) => ({ ...l, [tag]: [...(l[tag] ?? []), { ...e, at: Date.now() }].slice(-100) }))
  const [applications, setApplications] = useState<Record<string, Application>>(readApplications)
  const [toast, setToast] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [customsLoaded, setCustomsLoaded] = useState(false)
  const [editing, setEditing] = useState<{ what: 'logo' | 'banner'; src: string } | null>(null)
  const [gameFilter, setGameFilter] = useState<'ALL' | Game['mode']>('ALL')
  const [gameQuery, setGameQuery] = useState('')
  const [donTab, setDonTab] = useState<'recent' | 'top' | 'payouts'>('recent')
  const [donFilter, setDonFilter] = useState<'all' | 'caps' | 'plutonium'>('all')
  const [commFilter, setCommFilter] = useState<'all' | 'nation' | 'creator' | 'other'>('all')
  const [clanFilter, setClanFilter] = useState<'all' | 'eligible' | 'open' | 'invite'>('all')
  /** Sort order of the lists: Elo (clans) / name (communities) unless changed. */
  const [listSort, setListSort] = useState<'default' | 'members' | 'plutonium' | 'caps' | 'name'>('default')
  const [sortBy, setSortBy] = useState<'role' | 'name' | 'wins'>('role')
  const [sortDesc, setSortDesc] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [memberQuery, setMemberQuery] = useState('')
  const logoInput = useRef<HTMLInputElement>(null)
  const bannerInput = useRef<HTMLInputElement>(null)

  const section: ClanKind = params.get('section') === 'community' ? 'community' : 'clan'
  const raw = params.get('view')
  const view: View = raw === 'mine' ? 'mine' : raw === 'map' ? 'map' : 'browse'
  const tag = params.get('clan')
  const rawTab = params.get('tab') ?? 'overview'
  const allClans = useMemo(() => [...DEMO_CLANS, ...created], [created])
  const clan = tag ? allClans.find((c) => c.tag === tag) : undefined

  useEffect(() => {
    let alive = true
    dbGet<Customs>('customs')
      .then((c) => alive && setCustoms(c ?? legacyCustoms()))
      .catch(() => alive && setCustoms(legacyCustoms()))
      .finally(() => alive && setCustomsLoaded(true))
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => {
    if (!customsLoaded) return
    try {
      localStorage.removeItem(STORE)
    } catch {
      /* nothing to clean */
    }
    dbSet('customs', customs).catch(() => setError(de ? 'Das Bild konnte nicht gespeichert werden (Speicher des Browsers voll).' : 'The picture could not be saved (browser storage full).'))
  }, [customs, customsLoaded, de])
  useEffect(() => {
    try {
      localStorage.setItem(CREATED_STORE, JSON.stringify(created))
    } catch {
      /* the demo just forgets */
    }
  }, [created])
  useEffect(() => {
    try {
      localStorage.setItem(REPORTED_STORE, JSON.stringify(reported))
    } catch {
      /* the demo just forgets */
    }
  }, [reported])
  useEffect(() => {
    try {
      localStorage.setItem(LOG_STORE, JSON.stringify(logs))
    } catch {
      /* the demo just forgets */
    }
  }, [logs])
  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORE, JSON.stringify(chats))
    } catch {
      /* the demo just forgets */
    }
  }, [chats])
  useEffect(() => {
    try {
      localStorage.setItem(APPLICATION_STORE, JSON.stringify(applications))
    } catch {
      /* the demo just forgets */
    }
  }, [applications])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2500)
    return () => clearTimeout(t)
  }, [toast])
  useEffect(() => {
    try {
      localStorage.setItem(WALLET_STORE, String(wallet))
    } catch {
      /* the demo just forgets */
    }
  }, [wallet])
  useEffect(() => {
    try {
      localStorage.setItem(STATE_STORE, JSON.stringify(clanState))
    } catch {
      /* the demo just forgets */
    }
  }, [clanState])
  useEffect(() => {
    try {
      localStorage.setItem(MEMBER_STORE, JSON.stringify(member))
    } catch {
      /* the demo just forgets */
    }
  }, [member])

  // a public link to share, but not something for search engines
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex'
    document.head.appendChild(meta)
    const title = document.title
    document.title = 'Clans & Community - OpenFront prototype'
    return () => {
      meta.remove()
      document.title = title
    }
  }, [])

  // the page covers the window: no scrolling of the site behind it
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const go = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) v == null ? p.delete(k) : p.set(k, v)
    setParams(p)
  }

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    const mine = (c: DemoClan) => (c.kind === 'clan' ? member.clan?.tag === c.tag : member.communities.includes(c.tag))
    const plu = (c: DemoClan) => c.plutonium + (clanState[c.tag]?.plutonium ?? 0)
    const by = (a: DemoClan, b: DemoClan) => {
      if (listSort === 'members') return b.members - a.members
      if (listSort === 'plutonium') return plu(b) - plu(a)
      if (listSort === 'caps') return b.caps - a.caps
      if (listSort === 'name') return 0
      return section === 'clan' ? (b.elo ?? START_ELO) - (a.elo ?? START_ELO) : 0 // default: Elo for clans, A-Z for communities (they have no Elo)
    }
    return allClans
      .filter((c) => c.kind === section && (view === 'mine' ? mine(c) : true) && (section !== 'community' || commFilter === 'all' || c.type === commFilter) && (section !== 'clan' || clanFilter === 'all' || (clanFilter === 'eligible' ? reqChecks(clanState[c.tag]?.reqs ?? c.reqs ?? {}, false).every((x) => x.ok) : clanFilter === 'open' ? c.open : !c.open)) && (!q || c.tag.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)))
      .sort((a, b) => by(a, b) || a.name.localeCompare(b.name))
  }, [allClans, section, view, query, member, commFilter, clanFilter, listSort, clanState])

  const roleOf = (c: DemoClan): Role | null => (c.kind === 'clan' ? (member.clan?.tag === c.tag ? member.clan.role : null) : member.leads.includes(c.tag) ? 'leader' : member.communities.includes(c.tag) ? 'member' : null)
  /** Clans have members; communities have followers (and an owner and moderators). */
  const roleLabel = (r: Role, kind: ClanKind) =>
    kind === 'community' ? (r === 'leader' ? (de ? 'Inhaber' : 'Owner') : r === 'officer' ? 'Moderator' : 'Follower') : r === 'leader' ? 'Leader' : r === 'officer' ? (de ? 'Offizier' : 'Officer') : de ? 'Mitglied' : 'Member'
  /** Member slots of a clan (communities have none) and the current Plutonium balance (sample value + what was donated / spent in the demo). */
  const slotsOf = (c: DemoClan) => (c.kind === 'clan' ? clanState[c.tag]?.slots ?? c.slots ?? CLAN_LIMIT : null)
  const rulesOf = (c: DemoClan) => clanState[c.tag]?.rules ?? c.rules ?? []
  const reqsOf = (c: DemoClan): ClanReqs => clanState[c.tag]?.reqs ?? c.reqs ?? {}
  /** The requirements of a clan, checked against the viewer. */
  const checksOf = (c: DemoClan) => reqChecks(reqsOf(c), de)
  const taxOf = (c: DemoClan): CapTax => clanState[c.tag]?.tax ?? c.tax ?? NO_TAX
  const channelsOf = (c: DemoClan) => clanState[c.tag]?.channels ?? c.channels
  const plutoniumOf = (c: DemoClan) => c.plutonium + (clanState[c.tag]?.plutonium ?? 0)
  const patchState = (t: string, f: (cur: ClanPatch) => ClanPatch) => setClanState((p) => ({ ...p, [t]: f(p[t] ?? {}) }))
  const countWord = (kind: ClanKind) => (kind === 'community' ? 'followers' : 'members')

  /** Joining. A player can be in ONE clan only; communities can be followed without limit. */
  const cooldownDays = member.leftAt ? Math.max(0, Math.ceil((member.leftAt + COOLDOWN_DAYS * DAY_MS - Date.now()) / DAY_MS)) : 0
  const join = (c: DemoClan) => {
    if (c.kind === 'clan' && c.open && !member.clan && cooldownDays === 0 && c.members < (slotsOf(c) ?? CLAN_LIMIT)) addLog(c.tag, { kind: 'join', name: OWN_NAME })
    setMember((m) => {
      if (c.kind === 'clan' && m.clan) return m
      if (c.kind === 'clan' && cooldownDays > 0) return m
      if (c.kind === 'clan' && c.members >= (slotsOf(c) ?? CLAN_LIMIT)) return m
      if (!c.open) return m.requests.includes(c.tag) ? m : { ...m, requests: [...m.requests, c.tag] }
      return c.kind === 'clan' ? { ...m, clan: { tag: c.tag, role: 'member' } } : { ...m, communities: [...m.communities, c.tag] }
    })
  }
  const leave = (c: DemoClan) => {
    if (c.kind === 'clan') addLog(c.tag, { kind: 'leave', name: OWN_NAME })
    setMember((m) => (c.kind === 'clan' ? { ...m, clan: null, leftAt: Date.now() } : { ...m, communities: m.communities.filter((t) => t !== c.tag), leads: m.leads.filter((t) => t !== c.tag) }))
  }

  const setCustom = (t: string, patch: Custom | null) =>
    setCustoms((prev) => {
      const next = { ...prev }
      if (!patch) delete next[t]
      else next[t] = { ...next[t], ...patch }
      return next
    })

  function pick(file: File | undefined, what: 'logo' | 'banner') {
    if (!file || !clan) return
    setError(null)
    if (!file.type.startsWith('image/')) return setError(de ? 'Das ist kein Bild.' : 'That is not an image.')
    setEditing({ what, src: URL.createObjectURL(file) })
  }
  const closeEditor = () => {
    if (editing?.src.startsWith('blob:')) URL.revokeObjectURL(editing.src)
    setEditing(null)
  }

  const custom = clan ? customs[clan.tag] : undefined
  const limit = clan ? slotsOf(clan) : null
  const full = clan != null && limit != null && clan.members >= limit
  const myRole = clan ? roleOf(clan) : null
  const isLeader = myRole === 'leader'
  // communities have no Elo, so no Clan Elo category
  const shownFame: FameMode = clan?.kind === 'community' && fameMode === 'clan' ? 'ffa' : fameMode
  // chat and Hall of Fame are internal: only members (followers of a community) see them
  const tab = (!myRole && (rawTab === 'chat' || rawTab === 'fame' || rawTab === 'log')) || (rawTab === 'log' && clan?.kind !== 'clan') ? 'overview' : rawTab
  const activeNav = clan ? clan.kind : section

  const navItems: { label: string; id?: 'clan' | 'community' }[] = [{ label: de ? 'Spielen' : 'Play' }, { label: de ? 'Shop' : 'Store' }, { label: de ? 'Inventar' : 'Inventory' }, { label: de ? 'Rangliste' : 'Leaderboard' }, { label: 'Clans', id: 'clan' }, { label: 'Community', id: 'community' }]

  // ── members tab ──
  const roster = useMemo(() => {
    if (!clan) return []
    const q = memberQuery.trim().toLowerCase()
    const order = { leader: 0, officer: 1, member: 2 } as const
    const rows = clan.roster.map((m) => ({ ...m, role: clanState[clan.tag]?.roles?.[m.name] ?? m.role })).filter((m) => !q || m.name.toLowerCase().includes(q) || m.role.includes(q))
    rows.sort((a, b) => (sortBy === 'name' ? a.name.localeCompare(b.name) : sortBy === 'wins' ? b.wins - a.wins : order[a.role] - order[b.role] || b.wins - a.wins))
    return sortDesc ? rows.reverse() : rows
  }, [clan, memberQuery, sortBy, sortDesc, clanState])

  // ── donations tab ──
  type Donation = { name: string; id: number; verified: boolean; date: string; amount: number; kind: 'caps' | 'plutonium' }
  const fresh = clan?.kind === 'clan' && clan.members <= 1 && clan.roster.every((m) => m.wins === 0)
  const donations = useMemo<Donation[]>(() => {
    if (!clan || fresh) return []
    return clan.roster.flatMap((m, i) => {
      const base = { name: m.name, id: (hash(m.name) % 9000) + 1000, verified: i % 2 === 0 }
      const rows: Donation[] = [{ ...base, date: `7.12.2026 ${String(16 - i).padStart(2, '0')}:0${i % 6}`, amount: 400 + (hash(m.name) % 14) * 450, kind: 'caps' }]
      if (i % 3 === 0) rows.push({ ...base, date: `6.12.2026 2${i % 4}:1${i % 6}`, amount: 5 + (hash(m.name) % 9) * 5, kind: 'plutonium' })
      return rows
    })
  }, [clan, fresh])
  const donationRows = useMemo<Donation[]>(() => {
    const rows =
      donTab === 'recent'
        ? donations
        : donTab === 'top'
          ? Object.values(
              donations.reduce<Record<string, Donation>>((acc, d) => {
                const key = d.name + d.kind
                acc[key] = { ...d, amount: (acc[key]?.amount ?? 0) + d.amount }
                return acc
              }, {}),
            ).sort((a, b) => b.amount - a.amount)
          : donations
              .filter((d) => d.kind === 'caps')
              .slice(0, 4)
              .map((d) => ({ ...d, name: de ? 'Wöchentliche Auszahlung' : 'Weekly payout', verified: false, id: 0, amount: Math.round(d.amount / 3) }))
    return rows.filter((d) => donFilter === 'all' || d.kind === donFilter)
  }, [donations, donTab, donFilter, de])

  return (
    <div className="fixed inset-0 z-[200] flex flex-col overflow-hidden bg-[#0a0f1a] font-sans text-zinc-100" lang={language}>
      {/* OpenFront's page background (stays the same on every page) */}
      <div className="pointer-events-none absolute inset-0 opacity-30" style={{ backgroundImage: `url(${BG_IMAGE})`, backgroundSize: 'cover', backgroundPosition: 'center' }} aria-hidden />

      {/* strip of the prototype: the only thing that is not OpenFront */}
      <div className="relative z-10 flex items-center gap-3 border-b border-white/10 bg-[#14161b] px-4 py-1 text-[11px] font-medium text-zinc-400">
        <Link to="/development" className="rounded px-2 py-0.5 hover:bg-white/10 hover:text-white">
          ← {de ? 'Zurück zu Cynosure' : 'Back to Cynosure'}
        </Link>
        <span className="flex-1 text-center">{de ? 'Prototyp für OpenFront: Clan- & Community-System · Beispieldaten, nichts wird an OpenFront gesendet' : 'Prototype for OpenFront: clan & community system · sample data, nothing is sent to OpenFront'}</span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(`${window.location.origin}/development/clans`).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            })
          }}
          className="rounded px-2 py-0.5 hover:bg-white/10 hover:text-white"
        >
          {copied ? (de ? 'Link kopiert ✓' : 'Link copied ✓') : de ? 'Link kopieren' : 'Copy link'}
        </button>
        <button type="button" onClick={() => setLanguage(de ? 'en' : 'de')} className="rounded px-2 py-0.5 hover:bg-white/10 hover:text-white" aria-label="Language">
          {de ? 'EN' : 'DE'}
        </button>
        <button
          type="button"
          onClick={() => {
            setMember(DEFAULT_MEMBERSHIP)
            setCustoms({})
            setCreated([])
            setClanState({})
            setWallet(DEFAULT_WALLET)
            setReported([])
            setApplications({})
            setChats({})
            setLogs({})
          }}
          className="rounded px-2 py-0.5 hover:bg-white/10 hover:text-white"
        >
          {de ? 'Demo zurücksetzen (du bist Leader von [CYN])' : 'Reset demo (you are leader of [CYN])'}
        </button>
      </div>

      {/* OpenFront top navigation */}
      <header className="relative z-10 h-24 shrink-0 border-b border-black/60 bg-[#14161b]/95 backdrop-blur">
        <div className="mx-auto flex h-full max-w-6xl items-center gap-10 px-4">
          <span className="flex flex-col items-center gap-1">
            <img src={LOGO} alt="OpenFront" className="h-8" />
            <span className="text-[11px] font-bold tracking-wide" style={{ color: BLUE_LIGHT, fontFamily: "'Silkscreen', monospace" }}>
              v0.37.4
            </span>
          </span>
          <nav className="hidden items-center gap-9 sm:flex">
            {navItems.map((item) => {
              const style = { color: item.id && item.id === activeNav ? BLUE_LIGHT : '#d4d4d8' }
              const cls = 'text-[18px] font-medium uppercase tracking-wide'
              return item.id ? (
                <button key={item.label} type="button" className={cls} style={style} onClick={() => go({ section: item.id === 'community' ? 'community' : null, view: null, clan: null, tab: null })}>
                  {item.label}
                </button>
              ) : (
                <span key={item.label} className={cls} style={style}>
                  {item.label}
                </span>
              )
            })}
          </nav>
          <div className="ml-auto flex items-center gap-5 border-l border-white/10 pl-6 text-zinc-300">
            <Icon d={ICON.bell} className="h-6 w-6" />
            <Icon d={ICON.help} className="h-6 w-6" />
            <Icon d={ICON.gear} className="h-6 w-6" />
            <span className="flex items-center gap-2.5">
              <span className="flex h-9 items-center gap-1.5 rounded-lg bg-white/5 px-3 text-sm font-bold text-emerald-400">
                <Plutonium className="h-4 w-4" />
                {fmtNum(wallet)}
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-700/70 bg-amber-950/80 text-xs font-black text-amber-300">70</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-pink-400 to-purple-600 text-xs font-bold text-white">ZK</span>
              <Icon d={ICON.chevronDown} className="h-4 w-4 text-zinc-400" />
            </span>
          </div>
        </div>
      </header>

      {/* the clan window */}
      <main className="relative z-10 min-h-0 flex-1 px-3 py-6 sm:px-6">
        <section className="relative isolate mx-auto flex h-full max-h-[56rem] max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0e1218]/95 shadow-2xl">
          {!clan ? (
            <>
              <div className="flex shrink-0 items-center gap-4 border-b border-white/10 px-6 py-5">
                <BackButton to="/development" label={de ? 'Zurück' : 'Back'} />
                <h1 className="text-3xl font-bold uppercase tracking-[0.2em] text-white">{section === 'community' ? 'Community' : 'Clans'}</h1>
                {section === 'clan' && (
                  <button type="button" onClick={() => setCreating(true)} className={`${btnPrimary} ml-auto !py-2.5`} style={{ backgroundColor: BLUE }}>
                    {de ? 'Clan erstellen' : 'Create a clan'}
                  </button>
                )}
              </div>
              <Tabs<View>
                value={view}
                onChange={(v) => (v === 'mine' && section === 'clan' && member.clan ? go({ view: 'mine', clan: member.clan.tag, tab: 'overview' }) : go({ view: v === 'browse' ? null : v, clan: null, tab: null }))}
                items={[
                  ['map', section === 'clan' ? (de ? 'Karte (Alpha)' : 'Map (alpha)') : de ? 'Community-Karte' : 'Community map'],
                  ['mine', section === 'clan' ? (de ? 'Mein Clan' : 'My clan') : de ? 'Meine Communities' : 'My communities'],
                  ['browse', de ? 'Durchsuchen' : 'Browse'],
                ]}
              />
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
                {view === 'map' && (
                  <p className="py-20 text-center text-sm text-zinc-500">
                    {section === 'clan'
                      ? de ? 'Die Clan-Karte ist in OpenFront noch in der Alpha. Hier nicht Teil des Prototyps.' : 'The clan map is still alpha in OpenFront. Not part of this prototype.'
                      : de ? 'Communities sind für Clan Wars und die Clan-Karte gesperrt. Dafür gibt es die Community-Karte. Hier nicht Teil des Prototyps.' : 'Communities are locked out of clan wars and the clan map. They have the community map instead. Not part of this prototype.'}
                  </p>
                )}
                {view === 'browse' && (
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative min-w-[14rem] flex-1">
                      <Icon d={ICON.search} className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-500" />
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={section === 'clan' ? (de ? 'Nach Clankürzel suchen …' : 'Search by clan tag …') : de ? 'Community suchen …' : 'Search communities …'}
                        className={`${inputCls} border-white/10 !py-3.5 pl-12`}
                        style={{ ['--tw-ring-color' as string]: BLUE }}
                      />
                    </div>
                    <label className="flex items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-widest text-zinc-500">{de ? 'Sortieren' : 'Sort by'}</span>
                      <select value={listSort} onChange={(e) => setListSort(e.target.value as typeof listSort)} className={selectCls}>
                        <option value="default">{section === 'clan' ? 'Elo' : de ? 'Name (A–Z)' : 'Name (A–Z)'}</option>
                        <option value="members">{section === 'clan' ? (de ? 'Mitglieder' : 'Members') : 'Followers'}</option>
                        <option value="plutonium">Plutonium</option>
                        <option value="caps">Caps</option>
                        {section === 'clan' && <option value="name">Name (A–Z)</option>}
                      </select>
                    </label>
                    {section === 'clan' ? (
                      <select value={clanFilter} onChange={(e) => setClanFilter(e.target.value as typeof clanFilter)} className={selectCls} aria-label={de ? 'Filter' : 'Filter'}>
                        <option value="all">{de ? 'Alle Clans' : 'All clans'}</option>
                        <option value="eligible">{de ? 'Ich erfülle die Voraussetzungen' : 'I meet the requirements'}</option>
                        <option value="open">{de ? 'Offen' : 'Open'}</option>
                        <option value="invite">{de ? 'Nur auf Einladung' : 'Invite only'}</option>
                      </select>
                    ) : (
                      <select value={commFilter} onChange={(e) => setCommFilter(e.target.value as typeof commFilter)} className={selectCls} aria-label="Filter">
                        <option value="all">{de ? 'Alle Communities' : 'All communities'}</option>
                        <option value="nation">{de ? 'Nationen' : 'Nations'}</option>
                        <option value="creator">Creator</option>
                        <option value="other">{de ? 'Andere' : 'Others'}</option>
                      </select>
                    )}
                  </div>
                )}
                {view !== 'map' && list.length === 0 && (
                  <p className="py-12 text-center text-sm text-zinc-500">
                    {view === 'mine' ? (section === 'clan' ? (de ? 'Du bist in keinem Clan.' : 'You are in no clan.') : de ? 'Du folgst keiner Community.' : 'You follow no community.') : de ? 'Nichts gefunden.' : 'Nothing found.'}
                  </p>
                )}
                {view !== 'map' && (() => {
                  const renderRow = (c: DemoClan) => {
                    const cu = customs[c.tag]
                    const isFull = c.kind === 'clan' && c.members >= (slotsOf(c) ?? CLAN_LIMIT)
                    const role = roleOf(c)
                    return (
                      <button
                        key={c.tag}
                        type="button"
                        onClick={() => go({ clan: c.tag, tab: 'overview' })}
                        className="group relative flex w-full items-center gap-4 overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] px-5 py-4 text-left transition-colors hover:border-white/25 hover:bg-white/[0.08]"
                      >
                        {/* the banner as a soft background of the row, over its whole length */}
                        <span className="pointer-events-none absolute inset-0" style={{ ...bannerStyle(c, cu), ...rowFade, opacity: cu?.banner ?? c.banner ? 0.4 : 0.3 }} aria-hidden />
                        <span className="relative">
                          <Emblem c={c} custom={cu} size={54} />
                        </span>
                        <span className="relative min-w-0 flex-1">
                          <span className="block truncate text-lg font-semibold text-white">{c.name}</span>
                          <span className="mt-1 flex flex-wrap items-center gap-x-4 text-xs text-zinc-400">
                            <span>
                              {fmtNum(c.members)}
                              {c.kind === 'clan' ? ` / ${slotsOf(c)}` : ''} {countWord(c.kind)}
                            </span>
                            {c.kind === 'clan' && <span className="font-semibold text-sky-300">Elo {fmtNum(c.elo ?? START_ELO)}</span>}
                            <span className="flex items-center gap-1 text-emerald-400">
                              <Plutonium className="h-3.5 w-3.5" />
                              {fmtNum(plutoniumOf(c))}
                            </span>
                            <span className="flex items-center gap-1 text-orange-400">
                              <Cap className="h-3.5 w-3.5" />
                              {fmtNum(c.caps)}
                            </span>
                            <span className="text-amber-300/90">
                              {taxOf(c).percent === 0 ? '' : `${de ? 'Steuer' : 'Tax'}: `}
                              {taxLabel(taxOf(c), de)}
                            </span>
                          </span>
                        </span>
                        <span className="relative flex shrink-0 items-center gap-2">
                          {c.boosted && !role && <Pill tone="blue">{de ? 'Geboostet' : 'Boosted'}</Pill>}
                          {c.kind === 'community' ? <Pill tone={role === 'leader' ? 'gold' : role ? 'blue' : 'gray'}>{role === 'leader' ? roleLabel(role, c.kind) : role ? 'Follower' : de ? 'Nicht gefolgt' : 'Not following'}</Pill> : role ? <Pill tone={role === 'leader' ? 'gold' : 'blue'}>{roleLabel(role, c.kind)}</Pill> : member.requests.includes(c.tag) ? <Pill tone="gray">{de ? 'Angefragt' : 'Requested'}</Pill> : isFull ? <Pill tone="red">{de ? 'Voll' : 'Full'}</Pill> : c.open ? <Pill tone="green">{de ? 'Offen' : 'Open'}</Pill> : <Pill tone="red">{de ? 'Nur auf Einladung' : 'Invite only'}</Pill>}
                          <Icon d={ICON.chevronRight} className="h-5 w-5 text-zinc-400 group-hover:text-white" />
                        </span>
                      </button>
                    )
                  }
                  const featured = view === 'browse' ? list.filter((c) => c.boosted).slice(0, BOOST_MAX) : []
                  const rest = view === 'browse' ? list.filter((c) => !featured.includes(c)) : list
                  return (
                    <>
                      {featured.length > 0 && (
                        <div className="space-y-3 rounded-2xl border border-sky-500/40 bg-sky-500/[0.04] p-4 shadow-[0_0_24px_rgba(56,140,240,0.12)]">
                          <Label>
                            <span className="text-sky-400">{section === 'clan' ? (de ? 'Geboostete Clans' : 'Boosted clans') : de ? 'Geboostete Communities' : 'Boosted communities'}</span>
                          </Label>
                          {featured.map(renderRow)}
                        </div>
                      )}
                      {rest.length > 0 && <div className="space-y-3">{rest.map(renderRow)}</div>}
                    </>
                  )
                })()}
              </div>
            </>
          ) : (
            <>
              {/* the banner inside the window (the window itself is nearly opaque), over its whole length, fading out downwards */}
              <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72" style={{ ...bannerStyle(clan, custom), backgroundSize: '100% 100%', opacity: custom?.banner ?? clan.banner ? 0.3 : 0.6, ...fadeDown }} aria-hidden />

              <div className="flex shrink-0 items-center gap-4 px-6 py-5">
                <BackButton onClick={() => go({ clan: null, tab: null })} label={de ? 'Zurück' : 'Back'} />
                <Emblem c={clan} custom={custom} size={48} />
                <h1 className="min-w-0 flex-1 truncate text-3xl font-bold uppercase tracking-[0.12em] text-white">{clan.name}</h1>
                <span className="hidden items-center gap-5 text-base font-bold sm:flex">
                  <span className="flex items-center gap-2 text-emerald-400">
                    <Plutonium className="h-5 w-5" />
                    {fmtNum(plutoniumOf(clan))}
                  </span>
                  <span className="flex items-center gap-2 text-orange-400">
                    <Cap className="h-5 w-5" />
                    {fmtNum(clan.caps)}
                  </span>
                </span>
              </div>

              <Tabs
                value={tab}
                onChange={(v) => go({ tab: v })}
                items={[
                  ['overview', de ? 'Übersicht' : 'Overview'],
                  ['members', clan.kind === 'community' ? 'Follower' : de ? 'Mitglieder' : 'Members'],
                  ...(myRole ? ([['chat', 'Chat'], ['fame', 'Hall of Fame'], ...(clan.kind === 'clan' ? [['log', de ? 'Clan-Log' : 'Clan log']] : [])] as [string, string][]) : []),
                  ['games', de ? 'Spielverlauf' : 'Game history'],
                  ['donations', de ? 'Spenden' : 'Donations'],
                ]}
              />

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
                {/* ── overview ── */}
                {tab === 'overview' && (
                  <>
                    {/* YouTuber / streamer of a community  */}
                    {(channelsOf(clan)?.youtube || channelsOf(clan)?.twitch) && (
                      <div className="grid gap-4 sm:grid-cols-2">
                        {channelsOf(clan)?.youtube && (
                        <a href={channelsOf(clan)!.youtube} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} flex items-center justify-center gap-2.5`} style={{ backgroundColor: '#e62117' }}>
                          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
                            <path fill="currentColor" d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2C.5 9.1.5 12 .5 12s0 2.9.5 4.8a3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1c.5-1.9.5-4.8.5-4.8s0-2.9-.5-4.8zM9.8 15.2V8.8l5.8 3.2z" />
                          </svg>
                          YouTube
                        </a>
                        )}
                        {channelsOf(clan)?.twitch && (
                        <a href={channelsOf(clan)!.twitch} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} flex items-center justify-center gap-2.5`} style={{ backgroundColor: '#9146ff' }}>
                          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
                            <path fill="currentColor" d="M4 2 2.5 6.5v13.7h5V23h2.8l2.8-2.8h4.2L21.5 15V2zm15.6 11.5-3 3h-4.8l-2.5 2.5v-2.5H6.4V3.9h13.2zM16.5 7.2h-1.8v5h1.8zm-4.8 0H9.9v5h1.8z" />
                          </svg>
                          Twitch
                        </a>
                        )}
                      </div>
                    )}

                    <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_360px]">
                      <div className="space-y-5">
                        <Card className="p-5 text-[15px] text-zinc-200">{de ? clan.description.de : clan.description.en}</Card>
                        <div className={`grid gap-5 ${clan.kind === 'clan' ? 'grid-cols-4' : 'grid-cols-3'}`}>
                          <Card className="p-5 text-center">
                            <Label>{clan.kind === 'community' ? 'Followers' : de ? 'Mitglieder' : 'Members'}</Label>
                            <p className="mt-2 text-xl font-bold text-white">
                              {fmtNum(clan.members)}
                              {limit != null && <span className="text-sm font-semibold text-zinc-400"> / {limit}</span>}
                            </p>
                          </Card>
                          <Card className="p-5 text-center">
                            <Label>Status</Label>
                            <p className="mt-2 text-xl font-bold text-white">{clan.kind === 'community' ? (myRole === 'leader' ? roleLabel(myRole, clan.kind) : myRole ? 'Follower' : de ? 'Nicht gefolgt' : 'Not following') : full ? (de ? 'Voll' : 'Full') : clan.open ? (de ? 'Offen' : 'Open') : de ? 'Nur auf Einladung' : 'Invite Only'}</p>
                          </Card>
                          {clan.kind === 'clan' && (
                            <Card className="p-5 text-center">
                              <Label>Elo</Label>
                              <p className="mt-2 text-xl font-bold text-sky-300">{fmtNum(clan.elo ?? START_ELO)}</p>
                            </Card>
                          )}
                          <Card className="p-5 text-center">
                            <Label>{de ? 'Cap-Steuer' : 'Cap tax'}</Label>
                            <p className="mt-2 text-base font-bold leading-snug text-amber-300">{taxLabel(taxOf(clan), de)}</p>
                          </Card>
                        </div>
                        {clan.kind === 'clan' && rulesOf(clan).length > 0 && (
                          <Card className="space-y-3 p-5">
                            <Label>{de ? 'Regeln' : 'Rules'}</Label>
                            <RulesList rules={rulesOf(clan)} />
                          </Card>
                        )}
                        {clan.kind === 'clan' && (checksOf(clan).length > 0 || reqsOf(clan).message) && (
                          <Card className="space-y-2 p-5">
                            <Label>{de ? 'Voraussetzungen' : 'Requirements'}</Label>
                            <ul className="space-y-1 text-sm">
                              {checksOf(clan).map((c) => (
                                <li key={c.id} className={myRole ? 'text-zinc-200' : c.ok ? 'text-emerald-400' : 'text-red-400'}>
                                  {myRole ? '•' : c.ok ? '✓' : '✕'} {c.text}
                                </li>
                              ))}
                              {reqsOf(clan).message && <li className="text-zinc-200">• {de ? 'Kurze Nachricht an die Leader' : 'A short message to the leaders'}</li>}
                            </ul>
                          </Card>
                        )}
                      </div>
                      {/* Discord card: the banner is the splash picture */}
                      <div className="overflow-hidden rounded-xl border border-indigo-400/25 bg-indigo-950/40">
                        <div className="h-40 w-full" style={bannerStyle(clan, custom)} aria-hidden />
                        <div className="space-y-3 p-4">
                          <div className="flex items-center gap-3">
                            <Logo c={clan} custom={custom} size={52} />
                            <div className="min-w-0">
                              <p className="truncate text-[15px] font-bold text-white">
                                [{clan.tag}] {clan.name.toUpperCase()} - OpenFront.io
                              </p>
                              <p className="flex items-center gap-1.5 text-xs text-zinc-400">
                                <span className="h-2 w-2 rounded-full bg-green-500" />
                                {Math.round(clan.members * 0.22) + 3} online · {fmtNum(Math.round(clan.members * 3.8))} members
                              </p>
                            </div>
                          </div>
                          <p className="text-xs text-zinc-300">{de ? clan.description.de : clan.description.en}</p>
                          <button type="button" className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#5865f2] py-3 text-sm font-black uppercase tracking-wider text-white shadow-lg shadow-indigo-950/60 hover:opacity-90">
                            {de ? 'Discord öffnen' : 'Open Discord'}
                            <Icon d={ICON.external} className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <button
                        type="button"
                        disabled={wallet < 100}
                        onClick={() => {
                          setWallet((w) => w - 100)
                          patchState(clan.tag, (cur) => ({ ...cur, plutonium: (cur.plutonium ?? 0) + 100 }))
                        }}
                        title={de ? 'Spendet 100 Plutonium von dir an den Clan' : 'Donates 100 of your Plutonium to the clan'}
                        className={`${btnPrimary} bg-gradient-to-r from-orange-500 to-orange-700`}
                      >
                        {de ? 'Spenden' : 'Donate'}
                      </button>
                      <button type="button" className={btnPrimary} style={{ backgroundColor: BLUE }}>
                        Boost
                      </button>
                      {(isLeader || myRole === 'officer') && (
                        <button type="button" onClick={() => setManaging(true)} className={btnGhost}>
                          {de ? 'Verwalten' : 'Manage'}
                        </button>
                      )}
                      <button type="button" className={btnGhost}>
                        {clan.kind === 'community' ? (de ? 'Community-Shop' : 'Community shop') : de ? 'Clan-Shop' : 'Clan shop'}
                      </button>
                    </div>

                    {/* the ticket of your application */}
                    {clan.kind === 'clan' && !myRole && member.requests.includes(clan.tag) && applications[clan.tag] && (
                      <ApplicationTicket
                        de={de}
                        clan={clan}
                        app={applications[clan.tag]}
                        onEdit={() => setApplying(true)}
                        onWithdraw={() => {
                          setMember((m) => ({ ...m, requests: m.requests.filter((t) => t !== clan.tag) }))
                          setApplications((a) => {
                            const n = { ...a }
                            delete n[clan.tag]
                            return n
                          })
                        }}
                      />
                    )}

                    {/* join / leave: ONE clan per player, communities have no such limit */}
                    {(() => {
                      const inOtherClan = clan.kind === 'clan' && member.clan != null && member.clan.tag !== clan.tag
                      const requested = member.requests.includes(clan.tag)
                      const unmet = clan.kind === 'clan' && !myRole && checksOf(clan).some((c) => !c.ok)
      const onCooldown = clan.kind === 'clan' && !myRole && !inOtherClan && cooldownDays > 0
      const blocked = !myRole && (inOtherClan || full || requested || unmet || onCooldown)
                      const label = myRole
                        ? clan.kind === 'clan'
                          ? de ? 'Clan verlassen' : 'Leave clan'
                          : de ? 'Nicht mehr folgen' : 'Unfollow'
                        : inOtherClan
                          ? de ? `Du bist schon in [${member.clan!.tag}]` : `You are already in [${member.clan!.tag}]`
                          : onCooldown
                            ? de ? `Wartezeit: noch ${cooldownDays} ${cooldownDays === 1 ? 'Tag' : 'Tage'}` : `Cooldown: ${cooldownDays} ${cooldownDays === 1 ? 'day' : 'days'} left`
                            : full
                            ? de ? `Clan ist voll (${limit} / ${limit})` : `Clan is full (${limit} / ${limit})`
                            : requested
                              ? de ? 'Bewerbung gesendet' : 'Application sent'
                              : unmet
                                ? de ? 'Voraussetzungen nicht erfüllt' : 'Requirements not met'
                                : clan.open
                                ? clan.kind === 'clan' ? (de ? 'Clan beitreten' : 'Join clan') : de ? 'Community folgen' : 'Follow community'
                                : clan.kind === 'clan' ? (de ? 'Bewerben' : 'Apply') : de ? 'Folgen anfragen' : 'Request to follow'
                      return (
                        <div className="space-y-2">
                          <button
                            type="button"
                            disabled={blocked}
                            onClick={() => (myRole ? (clan.kind === 'clan' ? setLeaving(true) : leave(clan)) : clan.kind === 'clan' && !clan.open ? setApplying(true) : join(clan))}
                            className={`${myRole ? btnGhost : btnPrimary} w-full ${myRole ? '!text-red-300' : ''}`}
                            style={myRole ? undefined : { backgroundColor: BLUE }}
                          >
                            {label}
                          </button>
                        </div>
                      )
                    })()}

                    {/* report (same flow as OpenFront's "Report player"); not for your own clan */}
                    {!myRole && (
                      <button type="button" disabled={reported.includes(clan.tag)} onClick={() => setReporting(true)} className={`${btnGhost} flex w-full items-center justify-center gap-2 !text-red-300 disabled:opacity-50`}>
                        <Icon d={ICON.siren} className="h-4 w-4" />
                        {reported.includes(clan.tag) ? (de ? 'Gemeldet' : 'Reported') : de ? 'Melden' : 'Report'}
                      </button>
                    )}
                  </>
                )}

                {/* ── members / followers ── */}
                {tab === 'members' && (
                  <>
                    {(isLeader || myRole === 'officer') && clan.kind === 'clan' && !fresh && (
                      <button type="button" className="flex w-full items-center gap-4 rounded-xl border border-amber-600/40 bg-amber-950/30 p-4 text-left hover:bg-amber-950/50">
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-900/50 text-amber-400">
                          <Icon d={ICON.userPlus} />
                        </span>
                        <span className="flex-1">
                          <span className="block text-[15px] font-bold text-amber-400">{de ? 'Beitrittsanfragen' : 'Join Requests'}</span>
                          <span className="block text-xs text-amber-200/70">{de ? '3 offene Anfragen' : '3 pending requests'}</span>
                        </span>
                        <span className="rounded-full border border-amber-600/60 bg-amber-900/40 px-3 py-1 text-xs font-bold text-amber-300">3</span>
                        <Icon d={ICON.chevronRight} className="h-5 w-5 text-amber-400" />
                      </button>
                    )}
                    <Card className="space-y-4 p-5">
                      <div className="flex items-center justify-between">
                        <Label>{clan.kind === 'community' ? 'Followers' : de ? 'Mitglieder' : 'Members'}</Label>
                        <button type="button" onClick={() => setExpanded((v) => !v)} className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-300 hover:bg-white/10">
                          {expanded ? (de ? 'Alle einklappen' : 'Collapse all') : de ? 'Alle ausklappen' : 'Expand all'}
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="relative min-w-[12rem] flex-1">
                          <Icon d={ICON.search} className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                          <input value={memberQuery} onChange={(e) => setMemberQuery(e.target.value)} placeholder={de ? 'Nach genauer ID, Benutzername oder Rolle suchen …' : 'Search by exact ID, username, or role...'} className={`${inputCls} border-white/10 pl-10`} />
                        </div>
                        <Label>{de ? 'Sortieren nach' : 'Sort by'}</Label>
                        <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white">
                          <option value="role">{de ? 'Rolle' : 'Role'}</option>
                          <option value="name">Name</option>
                          <option value="wins">{de ? 'Siege' : 'Wins'}</option>
                        </select>
                        <button type="button" onClick={() => setSortDesc((v) => !v)} aria-label={de ? 'Reihenfolge umkehren' : 'Reverse order'} className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10">
                          <Icon d={ICON.sort} />
                        </button>
                      </div>
                      <div className="space-y-3">
                        {roster.map((m, i) => {
                          const l = m.wins === 0 ? 0 : lossesOf(m)
                          const pct = m.wins + l === 0 ? 0 : Math.round((m.wins / (m.wins + l)) * 100)
                          return (
                            <div key={m.name} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                              <div className="flex items-center gap-3">
                                <span className={`flex h-9 w-9 items-center justify-center rounded-full border ${m.role === 'leader' ? 'border-amber-600/50 bg-amber-900/30 text-amber-400' : m.role === 'officer' ? 'border-purple-500/40 bg-purple-900/30 text-purple-300' : 'border-white/10 bg-white/5 text-zinc-500'}`} title={roleLabel(m.role, clan.kind)}>
                                  <Icon d={m.role === 'leader' ? ICON.crown : m.role === 'officer' ? ICON.shield : ICON.person} className="h-4 w-4" />
                                </span>
                                <PlayerName name={m.name} verified={i % 2 === 0} id={(hash(m.name) % 9000) + 1000} />
                                <span className="ml-auto text-xs text-zinc-500">
                                  {clan.kind === 'community' ? (de ? 'Follower seit ' : 'Follower since ') : de ? 'Mitglied seit ' : 'Member since '}
                                  {SINCE[i % SINCE.length]}
                                </span>
                                {isLeader && clan.kind === 'clan' && m.role !== 'leader' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const to: Role = m.role === 'officer' ? 'member' : 'officer'
                                      patchState(clan.tag, (cur) => ({ ...cur, roles: { ...cur.roles, [m.name]: to } }))
                                      addLog(clan.tag, { kind: to === 'officer' ? 'promote' : 'demote', name: m.name, by: OWN_NAME, from: m.role, to })
                                    }}
                                    className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-zinc-300 hover:bg-white/10"
                                  >
                                    {m.role === 'officer' ? (de ? 'Degradieren' : 'Demote') : de ? 'Befördern' : 'Promote'}
                                  </button>
                                )}
                              </div>
                              <div className="mt-2 flex items-center gap-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                                <Icon d={expanded ? ICON.chevronDown : ICON.chevronRight} className="h-3.5 w-3.5" />
                                Total
                                <span className="flex h-6 flex-1 overflow-hidden rounded-md text-xs font-bold text-white">
                                  <span className="flex items-center px-2" style={{ width: `${pct}%`, backgroundColor: BLUE }}>
                                    {m.wins}W
                                  </span>
                                  <span className="flex flex-1 items-center justify-end bg-red-500 px-2">{l}L</span>
                                </span>
                                <span className="w-10 text-right text-sm text-green-400">{pct}%</span>
                              </div>
                              {expanded &&
                                (['FFA', 'Team', 'Ranked'] as const).map((mode, k) => {
                                  const w = Math.round(m.wins * [0.5, 0.3, 0.2][k])
                                  const lo = l === 0 ? 0 : Math.max(1, Math.round(l * [0.5, 0.3, 0.2][k]))
                                  const p = w + lo === 0 ? 0 : Math.round((w / (w + lo)) * 100)
                                  return (
                                    <div key={mode} className="mt-1.5 flex items-center gap-3 pl-6 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                                      <span className="w-12">{mode}</span>
                                      <span className="flex h-5 flex-1 overflow-hidden rounded text-[11px] font-bold text-white">
                                        <span className="flex items-center px-2" style={{ width: `${p}%`, backgroundColor: BLUE }}>
                                          {w}W
                                        </span>
                                        <span className="flex flex-1 items-center justify-end bg-red-500 px-2">{lo}L</span>
                                      </span>
                                      <span className="w-10 text-right text-green-400">{p}%</span>
                                    </div>
                                  )
                                })}
                            </div>
                          )
                        })}
                        {roster.length === 0 && <p className="py-6 text-center text-sm text-zinc-500">{de ? 'Niemand gefunden.' : 'Nobody found.'}</p>}
                      </div>
                    </Card>
                  </>
                )}

                {/* ── game history ── */}
                {tab === 'games' && fresh && <p className="py-16 text-center text-sm text-zinc-500">{de ? 'Noch keine Spiele. Sobald dein Clan zusammen spielt, erscheinen sie hier.' : 'No games yet. Once your clan plays together, they show up here.'}</p>}
                {tab === 'games' && !fresh && (
                  <>
                    <Segmented
                      value={gameFilter}
                      onChange={setGameFilter}
                      items={[
                        ['ALL', de ? 'Alle' : 'All'],
                        ['FFA', 'FFA'],
                        ['TEAM', 'Team'],
                        ['HVN', 'HvN'],
                        ['RANKED', 'Ranked'],
                      ]}
                    />
                    <div className="relative">
                      <Icon d={ICON.search} className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-500" />
                      <input
                        value={gameQuery}
                        onChange={(e) => setGameQuery(e.target.value)}
                        placeholder={de ? 'Nach Spieler oder Map suchen …' : 'Search by player or map …'}
                        className={`${inputCls} border-white/10 !py-3.5 pl-12`}
                        style={{ ['--tw-ring-color' as string]: BLUE }}
                      />
                    </div>
                    <div className="flex items-center gap-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400">
                      <span className="h-px flex-1 bg-white/10" />
                      {de ? 'Heute' : 'Today'}
                      <span className="h-px flex-1 bg-white/10" />
                    </div>
                    {(() => {
                      const q = gameQuery.trim().toLowerCase()
                      const shown = GAMES.map((g, i) => ({ g, i, names: Array.from({ length: Math.min(clan.roster.length, 1 + (g.result === 'win' ? 1 : 0) + (i % 2)) }, (_, k) => clan.roster[(i + k) % clan.roster.length].name) })).filter(({ g, names }) => (gameFilter === 'ALL' || g.mode === gameFilter) && (!q || g.map.toLowerCase().includes(q) || names.some((n) => n.toLowerCase().includes(q))))
                      return shown.length === 0 ? (
                        <p className="py-10 text-center text-sm text-zinc-500">{de ? 'Nichts gefunden.' : 'Nothing found.'}</p>
                      ) : (
                        <div className="grid gap-5 md:grid-cols-2">
                          {shown.map(({ g, i, names }) => (
                            <GameCard key={i} g={g} de={de} names={names} />
                          ))}
                        </div>
                      )
                    })()}
                  </>
                )}

                {/* ── hall of fame ── */}
                {tab === 'fame' && (
                  <Card className="space-y-4 p-5">
                    <Label>Hall of Fame</Label>
                    <div className="flex justify-center">
                      <Segmented<FameMode> small value={shownFame} onChange={setFameMode} items={clan.kind === 'clan' ? FAME_MODES : FAME_MODES.filter(([k]) => k !== 'clan')} />
                    </div>
                    <div className="flex justify-center">
                      <Segmented<FamePeriod>
                        small
                        value={famePeriod}
                        onChange={setFamePeriod}
                        items={[
                          ['week', de ? 'Woche' : 'Week'],
                          ['month', de ? 'Monat' : 'Month'],
                          ['all', de ? 'Gesamt' : 'All time'],
                        ]}
                      />
                    </div>
                    {(() => {
                      type FameItem = { name: string; id: number; num: number; own: boolean; value: ReactNode }
                      const isOwn = (n: string) => n === OWN_NAME || n === 'Du' || n === 'You'
                      let items: FameItem[]
                      if (shownFame === 'clan') {
                        // the Elo the clan earned above the start value, split between the players by their wins (sample numbers, the parts add up to the clan's Elo)
                        // (a clan below the start Elo lost Elo: the parts are negative, split the other way round so the weaker players lose less)
                        const raw = Math.round(((clan.elo ?? START_ELO) - START_ELO) * PERIOD_SHARE[famePeriod])
                        const sign = raw < 0 ? -1 : 1
                        const total = Math.abs(raw)
                        const maxWins = Math.max(...clan.roster.map((m) => m.wins))
                        const weight = clan.roster.map((m) => (sign < 0 ? maxWins - m.wins + 1 : m.wins + 1))
                        const sum = weight.reduce((x, y) => x + y, 0)
                        const parts = weight.map((w) => Math.floor((total * w) / sum))
                        let left = total - parts.reduce((x, y) => x + y, 0)
                        for (const i of weight.map((w, i) => [w, i]).sort((x, y) => y[0] - x[0]).map((x) => x[1])) {
                          if (left <= 0) break
                          parts[i] += 1
                          left -= 1
                        }
                        if (sign < 0) parts.forEach((p, i) => (parts[i] = -p))
                        items = clan.roster
                          .map((m, i) => ({ name: m.name, id: (hash(m.name) % 9000) + 1000, own: isOwn(m.name), elo: parts[i] }))
                          .sort((x, y) => y.elo - x.elo || x.name.localeCompare(y.name))
                          .map((r, i) => ({ name: r.name, id: r.id, num: i + 1, own: r.own, value: <span className={r.elo < 0 ? 'text-red-400' : 'text-sky-300'}>{r.elo < 0 ? '−' : '+'}{fmtNum(Math.abs(r.elo))} Elo</span> }))
                      } else {
                        // OpenFront leaderboard rank of every player (only players on the leaderboard count, you are always shown)
                        items = clan.roster
                          .map((m) => {
                            const rank = fameRank(m.name, m.wins, shownFame, famePeriod)
                            return { name: m.name, id: (hash(m.name) % 9000) + 1000, num: rank, own: isOwn(m.name), value: <span className="text-zinc-200">{fmtNum(fameValue(rank, shownFame, famePeriod))}</span> }
                          })
                          .filter((r) => r.num <= 1000 || r.own)
                          .sort((a, b) => a.num - b.num)
                      }
                      if (items.length === 0) return <p className="py-6 text-center text-sm text-zinc-500">{de ? 'Noch niemand auf dieser Rangliste.' : 'Nobody on this leaderboard yet.'}</p>
                      // top 10, and below it you with your own number if you are not among them
                      const top = items.slice(0, 10)
                      const mine = items.find((r) => r.own)
                      const below = mine && !top.includes(mine) ? mine : null
                      const row = (r: FameItem) => (
                        <li key={r.name} className={`flex items-center justify-between gap-3 rounded-xl border px-5 py-3 ${r.own ? FAME_OWN : 'border-white/10 bg-white/[0.04]'}`}>
                          <span className="flex items-center gap-3">
                            <span className="min-w-9 text-sm font-bold text-zinc-400">#{fmtNum(r.num)}</span>
                            <Icon d={ICON.crown} className={`h-4 w-4 ${top.indexOf(r) >= 0 && top.indexOf(r) < 3 ? 'text-amber-400' : 'text-zinc-500'}`} />
                            <PlayerName name={r.name} verified={false} id={r.id} />
                          </span>
                          <span className="text-sm font-bold">{r.value}</span>
                        </li>
                      )
                      return (
                        <ul className="space-y-2">
                          {top.map(row)}
                          {below && (
                            <>
                              <li aria-hidden className="text-center leading-none text-zinc-600">
                                ⋮
                              </li>
                              {row(below)}
                            </>
                          )}
                        </ul>
                      )
                    })()}
                  </Card>
                )}

                {/* ── clan log ── */}
                {tab === 'log' && clan.kind === 'clan' && (
                  <Card className="space-y-4 p-5">
                    <Label>{de ? 'Clan-Log' : 'Clan log'}</Label>
                    <div className="flex justify-center">
                      <Segmented
                        small
                        value={logFilter}
                        onChange={setLogFilter}
                        items={[
                          ['all', de ? 'Alle' : 'All'],
                          ['join', de ? 'Beigetreten' : 'Joined'],
                          ['leave', de ? 'Verlassen' : 'Left'],
                          ['rank', de ? 'Rang' : 'Rank'],
                        ]}
                      />
                    </div>
                    {(() => {
                      const rankName = (r?: Role) => (r ? roleLabel(r, 'clan') : '')
                      const entries = [...seedLog(clan), ...(logs[clan.tag] ?? [])]
                        .filter((e) => logFilter === 'all' || (logFilter === 'rank' ? e.kind === 'promote' || e.kind === 'demote' : logFilter === 'join' ? e.kind === 'join' || e.kind === 'created' : e.kind === 'leave'))
                        .sort((a, b) => b.at - a.at)
                      if (entries.length === 0) return <p className="py-8 text-center text-sm text-zinc-500">{de ? 'Noch keine Einträge.' : 'No entries yet.'}</p>
                      const glyph: Record<LogKind, [string, string]> = { created: ['★', 'text-amber-400'], join: ['+', 'text-emerald-400'], leave: ['−', 'text-red-400'], promote: ['↑', 'text-purple-300'], demote: ['↓', 'text-orange-400'] }
                      return (
                        <ul className="space-y-2">
                          {entries.map((e, i) => (
                            <li key={i} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-5 py-3">
                              <span className={`w-5 text-center text-lg font-bold ${glyph[e.kind][1]}`} aria-hidden>
                                {glyph[e.kind][0]}
                              </span>
                              <span className="min-w-0 flex-1 text-sm text-zinc-200">
                                <span className={`font-bold ${e.name === OWN_NAME ? 'text-emerald-400' : 'text-sky-300'}`}>{e.name}</span>{' '}
                                {e.kind === 'created'
                                  ? de ? 'hat den Clan erstellt' : 'created the clan'
                                  : e.kind === 'join'
                                    ? de ? 'ist dem Clan beigetreten' : 'joined the clan'
                                    : e.kind === 'leave'
                                      ? de ? 'hat den Clan verlassen' : 'left the clan'
                                      : <>
                                          {e.kind === 'promote' ? (de ? 'wurde befördert' : 'was promoted') : de ? 'wurde degradiert' : 'was demoted'}: <span className="font-semibold">{rankName(e.from)} → {rankName(e.to)}</span>
                                          {e.by ? <span className="text-zinc-500"> {de ? 'von' : 'by'} {e.by}</span> : null}
                                        </>}
                              </span>
                              <span className="shrink-0 text-[11px] text-zinc-500">{logDate(e.at)}</span>
                            </li>
                          ))}
                        </ul>
                      )
                    })()}
                  </Card>
                )}

                {/* ── chat ── */}
                {tab === 'chat' && (
                  <ClanChat
                    de={de}
                    clan={clan}
                    fresh={fresh}
                    canWrite={!!myRole}
                    sent={chats[clan.tag] ?? []}
                    onSend={(text) => {
                      const d = new Date()
                      const at = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
                      setChats((c) => ({ ...c, [clan.tag]: [...(c[clan.tag] ?? []), { name: 'Zilka', text, at }].slice(-100) }))
                    }}
                  />
                )}

                {/* ── donations ── */}
                {tab === 'donations' && (
                  <>
                    <Segmented
                      value={donTab}
                      onChange={setDonTab}
                      items={[
                        ['recent', de ? 'Neueste' : 'Recent'],
                        ['top', de ? 'Top-Spender' : 'Top donors'],
                        ['payouts', de ? 'Auszahlungen' : 'Payouts'],
                      ]}
                    />
                    <Segmented
                      small
                      value={donFilter}
                      onChange={setDonFilter}
                      items={[
                        ['all', de ? 'Alle' : 'All'],
                        [
                          'caps',
                          <>
                            <Cap className="h-4 w-4" />
                            Caps
                          </>,
                        ],
                        [
                          'plutonium',
                          <>
                            <Plutonium className="h-4 w-4" />
                            Plutonium
                          </>,
                        ],
                      ]}
                    />
                    <div className="space-y-3">
                      {donationRows.length === 0 && <p className="py-10 text-center text-sm text-zinc-500">{de ? 'Noch keine Spenden. Die erste Spende erscheint hier.' : 'No donations yet. The first donation shows up here.'}</p>}
                      {donationRows.map((d, i) => (
                        <div key={i} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-5 py-3.5">
                          <div>
                            {donTab === 'payouts' ? <span className="text-[15px] font-bold text-zinc-200">{d.name}</span> : <PlayerName name={d.name} verified={d.verified} id={d.id} />}
                            <p className="mt-0.5 text-[11px] text-zinc-500">{donTab === 'top' ? (de ? 'Gesamt' : 'Total') : d.date}</p>
                          </div>
                          <span className={`flex items-center gap-2 text-[15px] font-bold ${d.kind === 'caps' ? 'text-orange-400' : 'text-emerald-400'}`}>
                            {d.kind === 'caps' ? <Cap className="h-4 w-4" /> : <Plutonium className="h-4 w-4" />}
                            {fmtNum(d.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </section>
      </main>

      {/* OpenFront footer */}
      <footer className="relative z-10 flex h-24 shrink-0 items-center border-t border-black/60 bg-[#14161b]/95 px-4 text-xs text-zinc-400">
        <div className="mx-auto flex w-full max-w-6xl items-center">
          <div className="flex-1 text-center">
            <div className="mb-2 flex justify-center gap-5" aria-hidden>
              {[`${CDN}icons/github-mark-white.16da1100d39f.svg`, IMG('DiscordLogo.c45c2e686605.svg'), `${CDN}icons/wiki-logo.855712999035.svg`].map((src) => (
                <img key={src} src={src} alt="" className="h-7 w-7 object-contain" />
              ))}
            </div>
            Terms of Service · © OpenFront™ and Contributors · Privacy Policy
          </div>
          <div className="hidden items-center gap-4 rounded-md border border-white/10 bg-[#1c2230] px-4 py-2.5 md:flex">
            <img src={LOGO} alt="" className="h-5" />
            <span className="text-sm text-zinc-200">Buy OpenFront on Steam</span>
            <span className="rounded bg-green-600 px-3 py-1.5 text-xs font-bold text-white">Buy on Steam</span>
          </div>
          <img src={`${CDN}flags/de.bb27a8d89ae6.svg`} alt="" className="ml-4 hidden h-7 w-10 rounded object-cover md:block" />
        </div>
      </footer>

      {creating && (
        <CreateClanDialog
          de={de}
          taken={allClans}
          currentClan={member.clan?.tag ?? null}
          cooldown={cooldownDays}
          wallet={wallet}
          onCancel={() => setCreating(false)}
          onCreate={(c) => {
            setCreated((prev) => [...prev, c])
            addLog(c.tag, { kind: 'created', name: OWN_NAME })
            setWallet((w) => w - CREATE_COST)
            setMember((m) => ({ ...m, clan: { tag: c.tag, role: 'leader' } }))
            setCreating(false)
            go({ section: null, view: null, clan: c.tag, tab: 'overview' })
          }}
        />
      )}

      {leaving && clan && (
        <Dialog title={de ? 'Clan verlassen?' : 'Leave clan?'} onClose={() => setLeaving(false)} label={de ? 'Clan verlassen' : 'Leave clan'}>
          <p className="text-[15px] text-zinc-200">
            {de ? `Du verlässt ${clan.name} [${clan.tag}].` : `You are about to leave ${clan.name} [${clan.tag}].`}
          </p>
          <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
            {de ? `Danach kannst du ${COOLDOWN_DAYS} Tage lang keinem Clan beitreten und keinen Clan erstellen.` : `After leaving you cannot join or create a clan for ${COOLDOWN_DAYS} days.`}
          </p>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setLeaving(false)} className={btnGhost}>
              {de ? 'Abbrechen' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => {
                leave(clan)
                setLeaving(false)
              }}
              className={`${btnPrimary} bg-red-600`}
            >
              {de ? 'Clan verlassen' : 'Leave clan'}
            </button>
          </div>
        </Dialog>
      )}

      {applying && clan && (
        <ApplyDialog
          de={de}
          clan={clan}
          rules={rulesOf(clan)}
          checks={checksOf(clan)}
          needMessage={!!reqsOf(clan).message}
          initial={applications[clan.tag]}
          onClose={() => setApplying(false)}
          onSubmit={(app) => {
            const again = !!applications[clan.tag]
            if (!member.requests.includes(clan.tag)) join(clan)
            setApplications((a) => ({ ...a, [clan.tag]: app }))
            setApplying(false)
            setToast(again ? (de ? 'Bewerbung aktualisiert!' : 'Application updated!') : de ? 'Bewerbung gesendet!' : 'Application sent!')
          }}
        />
      )}
      {reporting && clan && (
        <ReportDialog
          de={de}
          clan={clan}
          onClose={() => setReporting(false)}
          onSubmit={() => {
            setReported((r) => (r.includes(clan.tag) ? r : [...r, clan.tag]))
            setReporting(false)
            setToast(de ? 'Meldung gesendet!' : 'Report sent!')
          }}
        />
      )}
      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[400] -translate-x-1/2 rounded-lg border border-white/10 bg-[#0e1218] px-5 py-3 text-sm font-semibold text-white shadow-2xl">
          {toast}
        </div>
      )}
      <input
        ref={logoInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          pick(e.target.files?.[0], 'logo')
          e.target.value = ''
        }}
      />
      <input
        ref={bannerInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          pick(e.target.files?.[0], 'banner')
          e.target.value = ''
        }}
      />
      {managing && clan && (
        <ManageDialog
          de={de}
          clan={clan}
          slots={slotsOf(clan)}
          plutonium={plutoniumOf(clan)}
          isLeader={isLeader}
          rules={rulesOf(clan)}
          reqs={reqsOf(clan)}
          onRules={(rules, reqs) => patchState(clan.tag, (cur) => ({ ...cur, rules, reqs }))}
          tax={taxOf(clan)}
          onTax={(t) => patchState(clan.tag, (cur) => ({ ...cur, tax: t }))}
          logoUnlocked={!!clanState[clan.tag]?.logoUnlocked}
          bannerUnlocked={!!clanState[clan.tag]?.bannerUnlocked}
          hasCustom={!!custom}
          channels={channelsOf(clan)}
          error={error}
          onClose={() => setManaging(false)}
          onUpgrade={() => patchState(clan.tag, (cur) => ({ ...cur, slots: Math.min(CLAN_LIMIT, (slotsOf(clan) ?? CLAN_LIMIT) + SLOT_STEP), plutonium: (cur.plutonium ?? 0) - UPGRADE_COST }))}
          onUnlock={(what) => patchState(clan.tag, (cur) => ({ ...cur, [what === 'logo' ? 'logoUnlocked' : 'bannerUnlocked']: true, plutonium: (cur.plutonium ?? 0) - LOOK_COST }))}
          onPick={(what) => (what === 'logo' ? logoInput : bannerInput).current?.click()}
          onResetLook={() => setCustom(clan.tag, null)}
          onSaveChannels={(ch) => patchState(clan.tag, (cur) => ({ ...cur, channels: ch }))}
        />
      )}

      {editing && clan && (
        <ImageEditor
          what={editing.what}
          src={editing.src}
          de={de}
          onCancel={closeEditor}
          onSave={(url) => {
            setCustom(clan.tag, editing.what === 'logo' ? { logo: url } : { banner: url })
            closeEditor()
          }}
        />
      )}
    </div>
  )
}
