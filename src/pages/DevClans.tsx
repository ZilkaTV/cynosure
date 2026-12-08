import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CLAN_LIMIT, DEMO_CLANS, type ClanKind, type DemoClan } from '../data/demoClans'
import { useLanguage } from '../i18n/LanguageContext'

// Prototype for OpenFront's clan system (profile menu > Development > Clan & Community). The whole page imitates the OpenFront web client 1:1 (its
// background, top navigation and the clan modal with its tabs, list and detail view) so that the OpenFront developers see the idea in their own look.
// It covers the whole window, so none of the cynclan.com navigation is visible. Added on top of what OpenFront has: a Community section (big YouTuber
// communities, no member limit), clans capped at 100 members, and a logo + banner a leader can set (the banner sits behind the tag and the name and,
// faded out, behind the whole page - like on the new player cards). Sample data only (src/data/demoClans.ts); logos and banners set here stay in this browser.

const STORE = 'cyn:demo-clans'
const BLUE = '#0084d1' // OpenFront "malibu blue"
const BLUE_LIGHT = '#3b8bf0' // active tab / nav colour of the real client
const BG_IMAGE = 'https://cdn.ofedge.io/game_assets/_assets/images/background.e795d7faa9e4.webp'

type Custom = { logo?: string; banner?: string }
type Customs = Record<string, Custom>
type View = 'map' | 'mine' | ClanKind

function readCustoms(): Customs {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '{}') as Customs
  } catch {
    return {}
  }
}

/** Reads an image file and scales it down so it fits in localStorage (logo: square, banner: wide). */
async function shrink(file: File, w: number, h: number): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = () => bad(new Error('image'))
      i.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!
    // "cover": fill the frame, cut what sticks out
    const scale = Math.max(w / img.width, h / img.height)
    const dw = img.width * scale
    const dh = img.height * scale
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
    return canvas.toDataURL('image/jpeg', 0.82)
  } finally {
    URL.revokeObjectURL(url)
  }
}

const fmtNum = (n: number) => n.toLocaleString('de-DE')
const gradient = (hue: number): CSSProperties => ({ backgroundImage: `linear-gradient(120deg, hsl(${hue} 55% 22%), hsl(${(hue + 40) % 360} 60% 32%) 55%, hsl(${(hue + 80) % 360} 50% 18%))` })
const bannerStyle = (c: DemoClan, custom?: Custom): CSSProperties => (custom?.banner ? { backgroundImage: `url(${custom.banner})`, backgroundSize: 'cover', backgroundPosition: 'center' } : gradient(c.hue))
const fade = (dir: string): CSSProperties => ({ maskImage: `linear-gradient(${dir}, black 30%, transparent)`, WebkitMaskImage: `linear-gradient(${dir}, black 30%, transparent)` })
/** The banner of a row: stretched over its whole length, getting stronger towards the right. */
const rowFade: CSSProperties = { maskImage: 'linear-gradient(to right, transparent 5%, black 75%)', WebkitMaskImage: 'linear-gradient(to right, transparent 5%, black 75%)' }

/** The clan logo; without one OpenFront shows the tag on a square. */
function Logo({ c, custom, size }: { c: DemoClan; custom?: Custom; size: number }) {
  const src = custom?.logo ?? c.logo
  const box: CSSProperties = { width: size, height: size }
  return src ? (
    <img src={src} alt="" style={box} className="shrink-0 rounded-lg border border-white/10 bg-zinc-900 object-cover" />
  ) : (
    <span style={{ ...box, background: '#4a3322', fontSize: Math.max(9, size / 3.4) }} className="flex shrink-0 items-center justify-center rounded-lg border border-white/10 font-bold tracking-tight text-white">
      {c.tag}
    </span>
  )
}

/** [TAG] with the banner behind it. */
function TagChip({ c, custom, big }: { c: DemoClan; custom?: Custom; big?: boolean }) {
  return (
    <span className={`shrink-0 rounded-md border border-white/25 font-bold tracking-wide text-white shadow-md ${big ? 'px-2.5 py-1 text-sm' : 'px-1.5 py-0.5 text-[11px]'}`} style={bannerStyle(c, custom)}>
      <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">[{c.tag}]</span>
    </span>
  )
}

function Pill({ children, tone }: { children: ReactNode; tone: 'blue' | 'green' | 'red' | 'gray' | 'gold' }) {
  const cls =
    tone === 'blue' ? 'border-sky-500/60 bg-sky-500/10 text-sky-300' : tone === 'green' ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-300' : tone === 'red' ? 'border-red-500/60 bg-red-500/10 text-red-300' : tone === 'gold' ? 'border-amber-500/70 bg-amber-500/10 text-amber-300' : 'border-white/20 bg-white/5 text-zinc-300'
  return <span className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${cls}`}>{children}</span>
}

/** OpenFront's own tab strip: capital letters, the active one underlined in blue. */
function Tabs<T extends string>({ items, value, onChange, center }: { items: [T, string][]; value: T; onChange: (v: T) => void; center?: boolean }) {
  return (
    <div className={`flex gap-1 border-b border-white/10 ${center ? 'justify-center' : ''}`} role="tablist">
      {items.map(([k, label]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={value === k}
          onClick={() => onChange(k)}
          className={`-mb-px border-b-2 px-5 py-3.5 text-sm font-bold uppercase tracking-wider transition-colors ${value === k ? 'text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}
          style={value === k ? { borderColor: BLUE_LIGHT, color: BLUE_LIGHT } : undefined}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

const Atom = () => (
  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
    <ellipse cx="8" cy="8" rx="6.5" ry="2.6" />
    <ellipse cx="8" cy="8" rx="6.5" ry="2.6" transform="rotate(60 8 8)" />
    <ellipse cx="8" cy="8" rx="6.5" ry="2.6" transform="rotate(120 8 8)" />
    <circle cx="8" cy="8" r="1.3" fill="currentColor" />
  </svg>
)
const Cap = () => (
  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
    <ellipse cx="8" cy="9" rx="7" ry="4" />
    <ellipse cx="8" cy="6.5" rx="6" ry="3" opacity=".7" />
  </svg>
)

const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`rounded-xl border border-white/10 bg-white/5 ${className}`}>{children}</div>

export default function DevClans() {
  const { language } = useLanguage()
  const de = language === 'de'
  const [params, setParams] = useSearchParams()
  const [customs, setCustoms] = useState<Customs>(readCustoms)
  const [query, setQuery] = useState('')
  const [asLeader, setAsLeader] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const logoInput = useRef<HTMLInputElement>(null)
  const bannerInput = useRef<HTMLInputElement>(null)

  const raw = params.get('view')
  const view: View = raw === 'community' ? 'community' : raw === 'mine' ? 'mine' : raw === 'map' ? 'map' : 'clan'
  const tag = params.get('clan')
  const tab = params.get('tab') ?? 'overview'
  const clan = tag ? DEMO_CLANS.find((c) => c.tag === tag) : undefined
  const MY_TAG = 'CYN' // in the demo the viewer is the leader of Cynosure
  const MY_ROLES: Record<string, 'leader' | 'officer' | 'member'> = { CYN: 'leader', UN: 'member', ROYS: 'member', FSC: 'officer' }

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(customs))
    } catch {
      setError(de ? 'Der Speicher des Browsers ist voll.' : 'The browser storage is full.')
    }
  }, [customs, de])

  // OpenFront's logo is set in a pixel font
  useEffect(() => {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = 'https://fonts.googleapis.com/css2?family=Silkscreen:wght@700&display=swap'
    document.head.appendChild(link)
    return () => link.remove()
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
    return DEMO_CLANS.filter((c) => (view === 'mine' ? c.tag in MY_ROLES : c.kind === view) && (!q || c.tag.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))).sort((a, b) => b.members - a.members)
  }, [view, query])

  const setCustom = (t: string, patch: Custom | null) =>
    setCustoms((prev) => {
      const next = { ...prev }
      if (!patch) delete next[t]
      else next[t] = { ...next[t], ...patch }
      return next
    })

  async function pick(file: File | undefined, what: 'logo' | 'banner') {
    if (!file || !clan) return
    setError(null)
    if (!file.type.startsWith('image/')) return setError(de ? 'Das ist kein Bild.' : 'That is not an image.')
    try {
      setCustom(clan.tag, what === 'logo' ? { logo: await shrink(file, 256, 256) } : { banner: await shrink(file, 1600, 240) })
    } catch {
      setError(de ? 'Das Bild konnte nicht gelesen werden.' : 'The picture could not be read.')
    }
  }

  const custom = clan ? customs[clan.tag] : undefined
  const limit = clan?.kind === 'clan' ? CLAN_LIMIT : null
  const full = clan != null && limit != null && clan.members >= limit
  const isLeader = clan?.tag === MY_TAG && asLeader

  const navItems = [de ? 'Spielen' : 'Play', 'Shop', de ? 'Inventar' : 'Inventory', de ? 'Rangliste' : 'Leaderboard', 'Clans']

  return (
    <div className="fixed inset-0 z-[200] flex flex-col overflow-hidden bg-[#0a0f1a] font-sans text-zinc-100" lang={language}>
      {/* OpenFront's page background */}
      <div className="pointer-events-none absolute inset-0 opacity-30" style={{ backgroundImage: `url(${BG_IMAGE})`, backgroundSize: 'cover', backgroundPosition: 'center' }} aria-hidden />
      {/* the banner of the opened clan behind the whole page, fading out downwards */}
      {clan && <div className="pointer-events-none absolute inset-x-0 top-0 h-[30rem] opacity-60" style={{ ...bannerStyle(clan, custom), backgroundSize: '100% 100%', ...fade('to bottom') }} aria-hidden />}

      {/* strip of the prototype: the only thing that is not OpenFront */}
      <div className="relative z-10 flex items-center gap-3 bg-amber-500/90 px-4 py-1 text-[11px] font-semibold text-black">
        <Link to="/development" className="rounded px-2 py-0.5 hover:bg-black/10">
          ← {de ? 'Zurück zu Cynosure' : 'Back to Cynosure'}
        </Link>
        <span className="flex-1 text-center">{de ? 'Prototyp für OpenFront: Clan- & Community-System · Beispieldaten, nichts wird gespeichert' : 'Prototype for OpenFront: clan & community system · sample data, nothing is saved'}</span>
        <label className="flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={asLeader} onChange={(e) => setAsLeader(e.target.checked)} />
          {de ? 'Als Leader von [CYN] ansehen' : 'View as leader of [CYN]'}
        </label>
      </div>

      {/* OpenFront top navigation */}
      <header className="relative z-10 h-20 shrink-0 border-b border-black/60 bg-[#14161b]/95 backdrop-blur">
        <div className="mx-auto flex h-full max-w-6xl items-center gap-10 px-4">
          <span className="flex flex-col leading-none" style={{ fontFamily: "'Silkscreen', 'Press Start 2P', monospace" }}>
            <span className="text-[26px] font-bold tracking-tight" style={{ color: BLUE_LIGHT }}>&gt;OPENFRONT&lt;</span>
            <span className="mt-1 text-[11px] font-bold tracking-wide" style={{ color: BLUE_LIGHT }}>v0.3p.4</span>
          </span>
          <nav className="hidden items-center gap-9 sm:flex">
            {navItems.map((item) => (
              <span key={item} className="text-[17px] font-medium uppercase tracking-wide" style={{ color: item === 'Clans' ? BLUE_LIGHT : '#d4d4d8' }}>
                {item}
              </span>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-5 border-l border-white/10 pl-6 text-zinc-300">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7" />
              <path d="M10 20a2 2 0 0 0 4 0" />
            </svg>
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <circle cx="12" cy="12" r="9" />
              <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01" />
            </svg>
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
            </svg>
            <span className="flex items-center gap-1">
              <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-pink-400 to-purple-600 text-xs font-bold text-white">ZK</span>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="m6 9 6 6 6-6" />
              </svg>
            </span>
          </div>
        </div>
      </header>

      {/* the clan modal */}
      <main className="relative z-10 min-h-0 flex-1 px-3 py-6 sm:px-6">
        <section className="mx-auto flex h-full max-h-[56rem] max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#11141a]/95 shadow-2xl">
          {!clan ? (
            <>
              <div className="flex items-center gap-4 border-b border-white/10 px-6 py-5">
                <Link to="/development" aria-label={de ? 'Zurück' : 'Back'} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-lg text-zinc-200 hover:bg-white/10">
                  ←
                </Link>
                <h1 className="text-3xl font-black uppercase tracking-[0.2em] text-white">Clans</h1>
              </div>
              <Tabs<View>
                center
                value={view}
                onChange={(v) => go({ view: v, clan: null, tab: null })}
                items={[
                  ['map', de ? 'Karte (Alpha)' : 'Map (alpha)'],
                  ['mine', de ? 'Meine Clans' : 'My clans'],
                  ['clan', de ? 'Durchsuchen' : 'Browse'],
                  ['community', 'Community'],
                ]}
              />
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
                {view === 'map' && <p className="py-20 text-center text-sm text-zinc-500">{de ? 'Die Clan-Karte ist in OpenFront noch in der Alpha. Hier nicht Teil des Prototyps.' : 'The clan map is still alpha in OpenFront. Not part of this prototype.'}</p>}
                {(view === 'clan' || view === 'community') && (
                  <>
                    <p className="text-center text-xs text-zinc-400">
                      {view === 'clan' ? (de ? `Clans haben höchstens ${CLAN_LIMIT} Mitglieder.` : `Clans have at most ${CLAN_LIMIT} members.`) : de ? 'Die großen Communities, zum Beispiel von YouTubern. Kein Mitglieder-Limit.' : 'The big communities, for example of YouTubers. No member limit.'}
                    </p>
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={view === 'clan' ? (de ? 'Nach Clankürzel suchen …' : 'Search by clan tag …') : de ? 'Community suchen …' : 'Search communities …'}
                      className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2"
                      style={{ ['--tw-ring-color' as string]: BLUE }}
                    />
                  </>
                )}
                {view !== 'map' && list.length === 0 && <p className="py-12 text-center text-sm text-zinc-500">{de ? 'Nichts gefunden.' : 'Nothing found.'}</p>}
                <div className="space-y-3">
                  {(view === 'map' ? [] : list).map((c) => {
                    const cu = customs[c.tag]
                    const isFull = c.kind === 'clan' && c.members >= CLAN_LIMIT
                    return (
                      <button
                        key={c.tag}
                        type="button"
                        onClick={() => go({ clan: c.tag, tab: 'overview' })}
                        className="group relative flex w-full items-center gap-4 overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] px-5 py-4 text-left transition-colors hover:border-white/25 hover:bg-white/[0.08]"
                      >
                        {/* the banner as a soft background of the row */}
                        <span className="pointer-events-none absolute inset-0" style={{ ...bannerStyle(c, cu), ...rowFade, opacity: cu?.banner ? 0.75 : 0.3 }} aria-hidden />
                        <span className="relative">
                          <Logo c={c} custom={cu} size={54} />
                        </span>
                        <span className="relative min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-lg font-semibold text-white">{c.name}</span>
                            <TagChip c={c} custom={cu} />
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-x-4 text-xs text-zinc-400">
                            <span>
                              {fmtNum(c.members)}
                              {c.kind === 'clan' ? ` / ${CLAN_LIMIT}` : ''} {de ? 'Mitglieder' : 'members'}
                            </span>
                            <span className="flex items-center gap-1 text-emerald-400">
                              <Atom />
                              {fmtNum(c.plutonium)}
                            </span>
                            <span className="flex items-center gap-1 text-orange-400">
                              <Cap />
                              {fmtNum(c.caps)}
                            </span>
                          </span>
                        </span>
                        <span className="relative flex shrink-0 items-center gap-2">
                          {c.boosted && view !== 'mine' && <Pill tone="blue">{de ? 'Geboostet' : 'Boosted'}</Pill>}
                          {view === 'mine' ? <Pill tone={MY_ROLES[c.tag] === 'leader' ? 'gold' : 'blue'}>{MY_ROLES[c.tag] === 'leader' ? 'Leader' : MY_ROLES[c.tag] === 'officer' ? (de ? 'Offizier' : 'Officer') : de ? 'Mitglied' : 'Member'}</Pill> : isFull ? <Pill tone="red">{de ? 'Voll' : 'Full'}</Pill> : c.open ? <Pill tone="green">{de ? 'Offen' : 'Open'}</Pill> : <Pill tone="red">{de ? 'Nur auf Einladung' : 'Invite only'}</Pill>}
                          <span className="text-xl text-zinc-400 group-hover:text-white">›</span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* detail header: back, logo, name, [TAG] on the banner */}
              <div className="flex items-center gap-3 px-4 pb-3 pt-5 sm:px-6">
                <button type="button" onClick={() => go({ clan: null, tab: null })} aria-label={de ? 'Zurück' : 'Back'} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10">
                  ←
                </button>
                <Logo c={clan} custom={custom} size={48} />
                <div className="min-w-0 flex-1">
                  <h1 className="truncate text-2xl font-black uppercase tracking-wide text-white">{clan.name}</h1>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold">
                    <span className="text-emerald-400">{fmtNum(clan.plutonium)} <span className="font-normal text-zinc-400">Plutonium</span></span>
                    <span className="text-orange-400">{fmtNum(clan.caps)} <span className="font-normal text-zinc-400">{de ? 'Flaschendeckel' : 'Caps'}</span></span>
                    {clan.kind === 'community' && <Pill tone="blue">Community</Pill>}
                  </div>
                </div>
                <TagChip c={clan} custom={custom} big />
              </div>

              <Tabs
                value={tab}
                onChange={(v) => go({ tab: v })}
                items={[
                  ['overview', de ? 'Übersicht' : 'Overview'],
                  ['members', de ? 'Mitglieder' : 'Members'],
                  ['games', de ? 'Spielverlauf' : 'Match history'],
                  ['donations', de ? 'Spenden' : 'Donations'],
                ]}
              />

              <div className="space-y-4 p-4 sm:p-6">
                {tab === 'overview' && (
                  <>
                    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_280px]">
                      <div className="space-y-4">
                        <Card className="p-4 text-sm text-zinc-200">{de ? clan.description.de : clan.description.en}</Card>
                        <div className="grid grid-cols-2 gap-4">
                          <Card className="p-4 text-center">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">{de ? 'Mitglieder' : 'Members'}</p>
                            <p className="mt-1 text-xl font-black text-white">
                              {fmtNum(clan.members)}
                              {limit != null && <span className="text-sm font-semibold text-zinc-400"> / {limit}</span>}
                            </p>
                            {limit == null && <p className="text-[10px] text-zinc-500">{de ? 'kein Limit' : 'no limit'}</p>}
                          </Card>
                          <Card className="p-4 text-center">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Status</p>
                            <p className="mt-1 text-xl font-black text-white">{full ? (de ? 'Voll' : 'Full') : clan.open ? (de ? 'Offen' : 'Open') : de ? 'Nur auf Einladung' : 'Invite only'}</p>
                          </Card>
                        </div>
                      </div>
                      <div className="rounded-xl border border-indigo-400/25 bg-indigo-950/40 p-4">
                        <p className="text-xs font-bold uppercase tracking-wider text-zinc-200">Discord</p>
                        <div className="mt-3 flex items-center gap-3">
                          <Logo c={clan} custom={custom} size={40} />
                          <p className="text-sm font-semibold text-white">[{clan.tag}] {clan.name}</p>
                        </div>
                        <button type="button" disabled className="mt-4 w-full rounded-lg bg-indigo-500 px-3 py-2 text-xs font-bold uppercase tracking-wide text-white opacity-70">
                          {de ? 'Discord öffnen' : 'Open Discord'}
                        </button>
                      </div>
                    </div>
                    {clan.boosted && <Pill tone="blue">{de ? 'Geboostet' : 'Boosted'}</Pill>}
                    <button type="button" disabled className="w-full rounded-xl py-3 text-sm font-black uppercase tracking-wider text-white opacity-80" style={{ backgroundColor: BLUE }}>
                      {clan.tag === MY_TAG ? (de ? 'Clan verlassen' : 'Leave clan') : full ? (de ? 'Clan ist voll (100 / 100)' : 'Clan is full (100 / 100)') : clan.open ? (de ? 'Clan beitreten' : 'Join clan') : de ? 'Beitritt anfragen' : 'Request to join'}
                    </button>

                    {/* leader tools: logo and banner (this is the new part) */}
                    {isLeader && (
                      <Card className="p-4">
                        <p className="text-xs font-bold uppercase tracking-wider text-zinc-200">{de ? 'Clan-Aussehen (nur für Leader)' : 'Clan look (leaders only)'}</p>
                        <p className="mt-2 text-xs text-zinc-400">
                          {de ? 'Logo (quadratisch) und Banner (breit) hochladen. Das Banner liegt hinter dem Kürzel und dem Namen und, ausgeblendet, hinter der ganzen Seite. Gespeichert wird nur in diesem Browser.' : 'Upload a logo (square) and a banner (wide). The banner sits behind the tag and the name and, faded out, behind the whole page. It is only saved in this browser.'}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <input ref={logoInput} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0], 'logo')} />
                          <input ref={bannerInput} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0], 'banner')} />
                          <button type="button" onClick={() => logoInput.current?.click()} className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/10">
                            {de ? 'Logo wählen' : 'Choose logo'}
                          </button>
                          <button type="button" onClick={() => bannerInput.current?.click()} className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/10">
                            {de ? 'Banner wählen' : 'Choose banner'}
                          </button>
                          {custom && (
                            <button type="button" onClick={() => setCustom(clan.tag, null)} className="text-xs font-bold uppercase tracking-wider text-red-400 hover:underline">
                              {de ? 'Zurücksetzen' : 'Reset'}
                            </button>
                          )}
                        </div>
                        {error && <p className="mt-2 text-xs text-amber-400">{error}</p>}
                      </Card>
                    )}
                  </>
                )}

                {tab === 'members' && (
                  <Card className="divide-y divide-white/10 overflow-hidden">
                    {clan.roster.map((m) => (
                      <div key={m.name} className="flex items-center gap-3 px-4 py-3 text-sm">
                        <span className="flex-1 font-semibold text-white">{m.name}</span>
                        <Pill tone={m.role === 'leader' ? 'blue' : m.role === 'officer' ? 'green' : 'gray'}>{m.role === 'leader' ? 'Leader' : m.role === 'officer' ? (de ? 'Offizier' : 'Officer') : de ? 'Mitglied' : 'Member'}</Pill>
                        <span className="w-24 text-right tabular-nums text-zinc-400">{fmtNum(m.wins)} {de ? 'Siege' : 'wins'}</span>
                      </div>
                    ))}
                    <p className="px-4 py-3 text-center text-xs text-zinc-500">{de ? `Beispiel-Mitglieder, in Wirklichkeit ${fmtNum(clan.members)}${limit != null ? ` von ${limit}` : ''}.` : `Sample members, in reality ${fmtNum(clan.members)}${limit != null ? ` of ${limit}` : ''}.`}</p>
                  </Card>
                )}

                {tab === 'games' && (
                  <Card className="divide-y divide-white/10 overflow-hidden text-sm">
                    {[['Australia', 'Free for All', true], ['World', 'Team (2 teams)', true], ['Europe', 'Free for All', false], ['Iceland', 'Team (Trios)', true]].map(([map, mode, won], i) => (
                      <div key={i} className="flex items-center gap-3 px-4 py-3">
                        <span className="flex-1 text-white">{map as string}</span>
                        <span className="text-zinc-400">{mode as string}</span>
                        <Pill tone={won ? 'green' : 'red'}>{won ? (de ? 'Sieg' : 'Win') : de ? 'Niederlage' : 'Loss'}</Pill>
                      </div>
                    ))}
                  </Card>
                )}

                {tab === 'donations' && (
                  <Card className="p-5 text-sm text-zinc-300">
                    <p>
                      {de ? 'Gespendet an den Clan: ' : 'Donated to the clan: '}
                      <span className="font-bold text-orange-400">{fmtNum(clan.caps)}</span> {de ? 'Flaschendeckel' : 'caps'}
                    </p>
                    <p className="mt-2 text-xs text-zinc-500">{de ? 'Beispieldaten.' : 'Sample data.'}</p>
                  </Card>
                )}
              </div>
            </>
          )}
        </section>
      </main>

      {/* OpenFront footer */}
      <footer className="relative z-10 flex h-20 shrink-0 items-center gap-6 border-t border-black/60 bg-[#14161b]/95 px-4 text-xs text-zinc-400">
        <div className="mx-auto flex w-full max-w-6xl items-center">
          <div className="flex-1 text-center">
            <div className="mb-1 flex justify-center gap-5 text-zinc-300" aria-hidden>
              {['M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.5-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.4 1.1 3 .8.1-.7.4-1.1.6-1.4-2.2-.3-4.6-1.1-4.6-5 0-1.100.4-2 1-2.700-.1-.3-.4-1.300.1-2.700 0 0 .8-.3 2.700 1a9.300 9.300 0 0 1 5 0c1.900-1.300 2.700-1 2.700-1 .5 1.400.2 2.400.1 2.700.6.7 1 1.600 1 2.700 0 3.900-2.400 4.700-4.600 5 .4.3.7.9.7 1.900v2.800c0 .3.2.6.7.5A10 10 0 0 0 12 2z', 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M5 5c2-1 4-1.400 7-1.400S17 4 19 5c1.500 2.500 2.300 5.200 2.500 8-1.500 1.300-3 2-4.500 2.500l-1-1.800c.6-.2 1.100-.5 1.600-.8-1.800.8-3.500 1.200-5.600 1.200s-3.800-.4-5.600-1.200c.5.300 1 .6 1.600.8L7 15.500C5.500 15 4 14.300 2.500 13c.2-2.800 1-5.500 2.500-8z'].map((d, i) => (
                <svg key={i} viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor">
                  <path d={d} />
                </svg>
              ))}
            </div>
            Terms of Service · © OpenFront™ and Contributors · Privacy Policy
          </div>
          <div className="hidden items-center gap-4 rounded-md border border-white/10 bg-[#1c2230] px-4 py-2 md:flex">
            <span className="text-sm font-black" style={{ color: BLUE_LIGHT, fontFamily: "'Silkscreen', monospace" }}>&gt;OPENFRONT&lt;</span>
            <span className="text-sm text-zinc-200">Buy OpenFront on Steam</span>
            <span className="rounded bg-green-600 px-3 py-1.5 text-xs font-bold text-white">Buy on Steam</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
