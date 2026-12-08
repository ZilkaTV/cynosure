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
const BLUE_LIGHT = '#3fa9f5' // OpenFront "aquarius"
const BG_IMAGE = 'https://cdn.ofedge.io/game_assets/_assets/images/background.e795d7faa9e4.webp'

type Custom = { logo?: string; banner?: string }
type Customs = Record<string, Custom>
type View = 'mine' | ClanKind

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

/** The clan logo; without one OpenFront shows the tag on a square. */
function Logo({ c, custom, size }: { c: DemoClan; custom?: Custom; size: number }) {
  const src = custom?.logo ?? c.logo
  const box: CSSProperties = { width: size, height: size }
  return src ? (
    <img src={src} alt="" style={box} className="shrink-0 rounded-lg border border-white/10 bg-zinc-900 object-cover" />
  ) : (
    <span style={{ ...box, background: `hsl(${c.hue} 45% 24%)`, fontSize: Math.max(9, size / 4.2) }} className="flex shrink-0 items-center justify-center rounded-lg border border-white/10 font-bold tracking-wide text-white">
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

function Pill({ children, tone }: { children: ReactNode; tone: 'blue' | 'green' | 'red' | 'gray' }) {
  const cls =
    tone === 'blue' ? 'border-sky-500/60 bg-sky-500/10 text-sky-300' : tone === 'green' ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-300' : tone === 'red' ? 'border-red-500/60 bg-red-500/10 text-red-300' : 'border-white/20 bg-white/5 text-zinc-300'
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
          className={`-mb-px border-b-2 px-4 py-3 text-xs font-bold uppercase tracking-wider transition-colors ${value === k ? 'text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}
          style={value === k ? { borderColor: BLUE_LIGHT, color: BLUE_LIGHT } : undefined}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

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
  const view: View = raw === 'community' ? 'community' : raw === 'mine' ? 'mine' : 'clan'
  const tag = params.get('clan')
  const tab = params.get('tab') ?? 'overview'
  const clan = tag ? DEMO_CLANS.find((c) => c.tag === tag) : undefined
  const MY_TAG = 'CYN' // in the demo the viewer is the leader of Cynosure

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(customs))
    } catch {
      setError(de ? 'Der Speicher des Browsers ist voll.' : 'The browser storage is full.')
    }
  }, [customs, de])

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
    return DEMO_CLANS.filter((c) => (view === 'mine' ? c.tag === MY_TAG : c.kind === view) && (!q || c.tag.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))).sort((a, b) => b.members - a.members)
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
      setCustom(clan.tag, what === 'logo' ? { logo: await shrink(file, 256, 256) } : { banner: await shrink(file, 1400, 420) })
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
      {clan && <div className="pointer-events-none absolute inset-x-0 top-0 h-[26rem] opacity-50" style={{ ...bannerStyle(clan, custom), ...fade('to bottom') }} aria-hidden />}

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
      <header className="relative z-10 flex h-14 shrink-0 items-center gap-6 border-b border-white/10 bg-zinc-900/90 px-4 backdrop-blur sm:px-6">
        <span className="flex items-center gap-2 text-lg font-black tracking-tight text-white">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke={BLUE_LIGHT} strokeWidth="2" aria-hidden>
            <path d="M12 2 3 7v6c0 5 3.8 8.4 9 9 5.2-.6 9-4 9-9V7z" />
            <path d="m8.5 12 2.5 2.5 4.5-5" />
          </svg>
          OPENFRONT
        </span>
        <nav className="hidden items-center gap-1 sm:flex">
          {navItems.map((item) => {
            const on = item === 'Clans'
            return (
              <span key={item} className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase tracking-wider ${on ? 'bg-white/10' : 'text-zinc-400'}`} style={on ? { color: BLUE_LIGHT } : undefined}>
                {item}
              </span>
            )
          })}
        </nav>
        <span className="ml-auto rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-zinc-200">{de ? 'Konto' : 'Account'}</span>
      </header>

      {/* the clan modal */}
      <main className="relative z-10 flex-1 overflow-y-auto px-3 py-5 sm:px-6">
        <section className="mx-auto flex min-h-[28rem] max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-black/70 backdrop-blur-xl">
          {!clan ? (
            <>
              <div className="px-6 pt-5">
                <h1 className="text-2xl font-black uppercase tracking-widest text-white">Clans</h1>
              </div>
              <Tabs<View>
                center
                value={view}
                onChange={(v) => go({ view: v, clan: null, tab: null })}
                items={[
                  ['mine', de ? 'Meine Clans' : 'My clans'],
                  ['clan', de ? 'Clans suchen' : 'Find clans'],
                  ['community', 'Community'],
                ]}
              />
              <div className="space-y-4 p-4 sm:p-6">
                {view !== 'mine' && (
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
                {list.length === 0 && <p className="py-12 text-center text-sm text-zinc-500">{de ? 'Nichts gefunden.' : 'Nothing found.'}</p>}
                <div className="space-y-3">
                  {list.map((c) => {
                    const cu = customs[c.tag]
                    const isFull = c.kind === 'clan' && c.members >= CLAN_LIMIT
                    return (
                      <button
                        key={c.tag}
                        type="button"
                        onClick={() => go({ clan: c.tag, tab: 'overview' })}
                        className="group relative flex w-full items-center gap-4 overflow-hidden rounded-xl border border-white/10 bg-white/5 px-4 py-3.5 text-left transition-colors hover:border-sky-400/60 hover:bg-white/10"
                      >
                        {/* the banner as a soft background of the row */}
                        <span className="pointer-events-none absolute inset-y-0 right-0 w-3/5 opacity-30" style={{ ...bannerStyle(c, cu), ...fade('to left') }} aria-hidden />
                        <span className="relative">
                          <Logo c={c} custom={cu} size={48} />
                        </span>
                        <span className="relative min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate font-bold text-white">{c.name}</span>
                            <TagChip c={c} custom={cu} />
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-x-4 text-[11px] text-zinc-400">
                            <span>
                              {fmtNum(c.members)}
                              {c.kind === 'clan' ? ` / ${CLAN_LIMIT}` : ''} {de ? 'Mitglieder' : 'members'}
                            </span>
                            <span className="text-emerald-400">{fmtNum(c.plutonium)} Plutonium</span>
                            <span className="text-orange-400">{fmtNum(c.caps)} {de ? 'Deckel' : 'caps'}</span>
                          </span>
                        </span>
                        <span className="relative flex shrink-0 items-center gap-2">
                          {c.boosted && <Pill tone="blue">{de ? 'Geboostet' : 'Boosted'}</Pill>}
                          {c.tag === MY_TAG && view === 'mine' ? <Pill tone="gray">Leader</Pill> : isFull ? <Pill tone="red">{de ? 'Voll' : 'Full'}</Pill> : c.open ? <Pill tone="green">{de ? 'Offen' : 'Open'}</Pill> : <Pill tone="red">{de ? 'Nur auf Einladung' : 'Invite only'}</Pill>}
                          <span className="text-zinc-500 group-hover:text-white">›</span>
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
    </div>
  )
}
