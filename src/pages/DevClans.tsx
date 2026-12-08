import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CLAN_LIMIT, DEMO_CLANS, type ClanKind, type DemoClan } from '../data/demoClans'
import { useLanguage } from '../i18n/LanguageContext'

// Prototype for OpenFront's clan system (menu: profile > Development > Clan & Community). It copies the look of OpenFront's clan screen (list, detail with
// Overview / Members / Match history / Donations) and adds two things: a Community section next to the clans (big YouTuber communities, no member limit;
// clans are capped at 100 members) and a logo + banner a leader can set (the banner sits behind the clan's name and behind the page, like on the new player
// cards). Sample data only (src/data/demoClans.ts); logos and banners set here stay in this browser.

const STORE = 'cyn:demo-clans'
type Custom = { logo?: string; banner?: string }
type Customs = Record<string, Custom>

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

function bannerStyle(c: DemoClan, custom?: Custom): CSSProperties {
  return custom?.banner ? { backgroundImage: `url(${custom.banner})`, backgroundSize: 'cover', backgroundPosition: 'center' } : gradient(c.hue)
}

function Logo({ c, custom, size }: { c: DemoClan; custom?: Custom; size: number }) {
  const src = custom?.logo ?? c.logo
  const box: CSSProperties = { width: size, height: size }
  return src ? (
    <img src={src} alt="" style={box} className="shrink-0 rounded-lg border border-white/10 bg-base-900 object-cover" />
  ) : (
    <span style={{ ...box, background: `hsl(${c.hue} 45% 24%)` }} className="flex shrink-0 items-center justify-center rounded-lg border border-white/10 text-[11px] font-bold tracking-wide text-white">
      {c.tag}
    </span>
  )
}

function Chip({ children, tone }: { children: string; tone: 'blue' | 'green' | 'red' }) {
  const cls = tone === 'blue' ? 'border-sky-500/60 bg-sky-500/10 text-sky-300' : tone === 'green' ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-300' : 'border-red-500/60 bg-red-500/10 text-red-300'
  return <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${cls}`}>{children}</span>
}

export default function DevClans() {
  const { language } = useLanguage()
  const de = language === 'de'
  const [params, setParams] = useSearchParams()
  const [customs, setCustoms] = useState<Customs>(readCustoms)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<'members' | 'caps' | 'name'>('members')
  const [filter, setFilter] = useState<'all' | 'open' | 'invite'>('all')
  const [asLeader, setAsLeader] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const logoInput = useRef<HTMLInputElement>(null)
  const bannerInput = useRef<HTMLInputElement>(null)

  const kind: ClanKind = params.get('view') === 'community' ? 'community' : 'clan'
  const tag = params.get('clan')
  const tab = params.get('tab') ?? 'overview'
  const clan = tag ? DEMO_CLANS.find((c) => c.tag === tag) : undefined

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(customs))
    } catch {
      setError(de ? 'Der Speicher des Browsers ist voll.' : 'The browser storage is full.')
    }
  }, [customs, de])

  const go = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) v == null ? p.delete(k) : p.set(k, v)
    setParams(p, { replace: false })
  }

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return DEMO_CLANS.filter((c) => c.kind === kind && (!q || c.tag.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)) && (filter === 'all' || (filter === 'open') === c.open)).sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'caps' ? b.caps - a.caps : b.members - a.members))
  }, [kind, query, filter, sort])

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

  const tabs: [string, string][] = [
    ['overview', de ? 'Übersicht' : 'Overview'],
    ['members', de ? 'Mitglieder' : 'Members'],
    ['games', de ? 'Spielverlauf' : 'Match history'],
    ['donations', de ? 'Spenden' : 'Donations'],
  ]
  const tabCls = (on: boolean) => `border-b-2 px-4 py-3 text-xs font-bold uppercase tracking-wider transition-colors ${on ? 'border-sky-400 text-sky-400' : 'border-transparent text-slate-400 hover:text-white'}`

  // ── detail ──
  if (clan) {
    const custom = customs[clan.tag]
    const limit = clan.kind === 'clan' ? CLAN_LIMIT : null
    const full = limit != null && clan.members >= limit
    return (
      <div className="relative -mx-4 -mt-4 min-h-[70vh] sm:-mx-6">
        {/* the banner behind the whole page, fading out downwards (like the new player cards) */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-80 opacity-60" style={{ ...bannerStyle(clan, custom), maskImage: 'linear-gradient(to bottom, black 30%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, black 30%, transparent)' }} aria-hidden />
        <div className="relative mx-auto max-w-4xl space-y-4 px-4 pb-10 pt-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => go({ clan: null, tab: null })} aria-label={de ? 'Zurück' : 'Back'} className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-base-900/70 text-slate-200 hover:bg-base-800">
              ←
            </button>
            <Logo c={clan} custom={custom} size={44} />
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-2xl font-bold uppercase tracking-wide text-white">{clan.name}</h1>
              {clan.kind === 'community' && <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">{de ? 'Community' : 'Community'}</p>}
            </div>
            {/* the tag chip has the banner as its background */}
            <span className="shrink-0 rounded-md border border-white/25 px-2.5 py-1 text-xs font-bold tracking-wide text-white shadow-md" style={bannerStyle(clan, custom)}>
              <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">[{clan.tag}]</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 pl-14 text-sm font-semibold">
            <span className="text-emerald-400">{fmtNum(clan.plutonium)} <span className="text-[11px] font-normal text-slate-400">Plutonium</span></span>
            <span className="text-orange-400">{fmtNum(clan.caps)} <span className="text-[11px] font-normal text-slate-400">{de ? 'Flaschendeckel' : 'Caps'}</span></span>
          </div>

          <div className="flex gap-1 border-b border-white/10">
            {tabs.map(([k, label]) => (
              <button key={k} type="button" onClick={() => go({ tab: k })} className={tabCls(tab === k)}>
                {label}
              </button>
            ))}
          </div>

          {tab === 'overview' && (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_280px]">
                <div className="space-y-4">
                  <p className="rounded-xl border border-white/10 bg-base-900/70 p-4 text-sm text-slate-200">{de ? clan.description.de : clan.description.en}</p>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="rounded-xl border border-white/10 bg-base-900/70 p-4 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{de ? 'Mitglieder' : 'Members'}</p>
                      <p className="mt-1 text-lg font-bold text-white">
                        {fmtNum(clan.members)}
                        {limit != null && <span className="text-sm font-semibold text-slate-400"> / {limit}</span>}
                      </p>
                      {limit == null && <p className="text-[10px] text-slate-500">{de ? 'kein Limit' : 'no limit'}</p>}
                    </div>
                    <div className="rounded-xl border border-white/10 bg-base-900/70 p-4 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Status</p>
                      <p className="mt-1 text-lg font-bold text-white">{full ? (de ? 'Voll' : 'Full') : clan.open ? (de ? 'Offen' : 'Open') : de ? 'Nur auf Einladung' : 'Invite only'}</p>
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-indigo-400/20 bg-indigo-950/40 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-200">Discord</p>
                  <div className="mt-3 flex items-center gap-3">
                    <Logo c={clan} custom={custom} size={40} />
                    <p className="text-sm font-semibold text-white">[{clan.tag}] {clan.name}</p>
                  </div>
                  <button type="button" disabled className="mt-4 w-full rounded-lg bg-indigo-500 px-3 py-2 text-xs font-bold uppercase tracking-wide text-white opacity-60">
                    {de ? 'Discord öffnen (Demo)' : 'Open Discord (demo)'}
                  </button>
                </div>
              </div>
              {clan.boosted && <Chip tone="blue">{de ? 'Geboostet' : 'Boosted'}</Chip>}
              <button type="button" disabled className="w-full rounded-xl bg-sky-600 py-3 text-sm font-bold uppercase tracking-wide text-white opacity-70">
                {full ? (de ? 'Clan ist voll (100 / 100)' : 'Clan is full (100 / 100)') : de ? 'Beitreten (Demo, nichts wird gespeichert)' : 'Join (demo, nothing is saved)'}
              </button>

              {/* leader tools: logo and banner */}
              <div className="rounded-xl border border-white/10 bg-base-900/70 p-4">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
                  <input type="checkbox" checked={asLeader} onChange={(e) => setAsLeader(e.target.checked)} />
                  {de ? 'Als Leader ansehen (Demo)' : 'View as leader (demo)'}
                </label>
                {asLeader && (
                  <div className="mt-4 space-y-3">
                    <p className="text-xs text-slate-400">{de ? 'Logo (quadratisch) und Banner (breit) hochladen. Das Banner liegt hinter dem Namen und hinter der Seite. Gespeichert wird nur in diesem Browser.' : 'Upload a logo (square) and a banner (wide). The banner sits behind the name and behind the page. It is only saved in this browser.'}</p>
                    <div className="flex flex-wrap items-center gap-3">
                      <input ref={logoInput} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0], 'logo')} />
                      <input ref={bannerInput} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0], 'banner')} />
                      <button type="button" onClick={() => logoInput.current?.click()} className="btn-ghost text-sm">
                        {de ? 'Logo wählen' : 'Choose logo'}
                      </button>
                      <button type="button" onClick={() => bannerInput.current?.click()} className="btn-ghost text-sm">
                        {de ? 'Banner wählen' : 'Choose banner'}
                      </button>
                      {custom && (
                        <button type="button" onClick={() => setCustom(clan.tag, null)} className="text-sm text-signal-red hover:underline">
                          {de ? 'Zurücksetzen' : 'Reset'}
                        </button>
                      )}
                    </div>
                    {error && <p className="text-xs text-warn">{error}</p>}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'members' && (
            <ul className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-base-900/70">
              {clan.roster.map((m) => (
                <li key={m.name} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <span className="flex-1 font-semibold text-white">{m.name}</span>
                  <Chip tone={m.role === 'leader' ? 'blue' : m.role === 'officer' ? 'green' : 'blue'}>{m.role === 'leader' ? 'Leader' : m.role === 'officer' ? (de ? 'Offizier' : 'Officer') : de ? 'Mitglied' : 'Member'}</Chip>
                  <span className="w-20 text-right tabular-nums text-slate-400">{fmtNum(m.wins)} {de ? 'Siege' : 'wins'}</span>
                </li>
              ))}
              <li className="px-4 py-3 text-center text-xs text-slate-500">{de ? `Beispiel-Mitglieder, in Wirklichkeit ${fmtNum(clan.members)}.` : `Sample members, in reality ${fmtNum(clan.members)}.`}</li>
            </ul>
          )}

          {tab === 'games' && (
            <ul className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-base-900/70 text-sm">
              {[['Australia', 'Free for All', true], ['World', 'Team (2 teams)', true], ['Europe', 'Free for All', false], ['Iceland', 'Team (Trios)', true]].map(([map, mode, won], i) => (
                <li key={i} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex-1 text-white">{map as string}</span>
                  <span className="text-slate-400">{mode as string}</span>
                  <Chip tone={won ? 'green' : 'red'}>{won ? (de ? 'Sieg' : 'Win') : de ? 'Niederlage' : 'Loss'}</Chip>
                </li>
              ))}
            </ul>
          )}

          {tab === 'donations' && (
            <div className="rounded-xl border border-white/10 bg-base-900/70 p-5 text-sm text-slate-300">
              <p>
                {de ? 'Gespendet an den Clan: ' : 'Donated to the clan: '}
                <span className="font-bold text-orange-400">{fmtNum(clan.caps)}</span> {de ? 'Flaschendeckel' : 'caps'}
              </p>
              <p className="mt-2 text-xs text-slate-500">{de ? 'Beispieldaten.' : 'Sample data.'}</p>
            </div>
          )}
        </div>
      </div>
    )
  }

  // ── list ──
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center gap-3">
        <Link to="/development" aria-label={de ? 'Zurück' : 'Back'} className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-base-900/70 text-slate-200 hover:bg-base-800">
          ←
        </Link>
        <h1 className="font-display text-2xl font-bold uppercase tracking-widest text-white">{de ? 'Clans' : 'Clans'}</h1>
        <span className="ml-auto rounded-full border border-gold/50 bg-gold/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gold-light">{de ? 'Prototyp · Beispieldaten' : 'Prototype · sample data'}</span>
      </div>

      <div className="flex justify-center gap-1 border-b border-white/10">
        <button type="button" onClick={() => go({ view: 'clan' })} className={tabCls(kind === 'clan')}>
          Clan
        </button>
        <button type="button" onClick={() => go({ view: 'community' })} className={tabCls(kind === 'community')}>
          Community
        </button>
      </div>

      <p className="text-center text-xs text-slate-400">
        {kind === 'clan' ? (de ? `Clans haben höchstens ${CLAN_LIMIT} Mitglieder.` : `Clans have at most ${CLAN_LIMIT} members.`) : de ? 'Die großen Communities, zum Beispiel von YouTubern. Kein Mitglieder-Limit.' : 'The big communities, for example of YouTubers. No member limit.'}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={de ? 'Suche nach Clankürzel …' : 'Search by clan tag …'} className="min-w-0 flex-1 rounded-xl border border-white/10 bg-base-900/70 px-4 py-2.5 text-sm text-white placeholder:text-slate-500" />
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="rounded-xl border border-white/10 bg-base-900/70 px-3 py-2.5 text-sm text-white" aria-label={de ? 'Sortieren nach' : 'Sort by'}>
          <option value="members">{de ? 'Mitglieder' : 'Members'}</option>
          <option value="caps">{de ? 'Flaschendeckel' : 'Caps'}</option>
          <option value="name">{de ? 'Name' : 'Name'}</option>
        </select>
        <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="rounded-xl border border-white/10 bg-base-900/70 px-3 py-2.5 text-sm text-white" aria-label="Status">
          <option value="all">{de ? 'Alle' : 'All'}</option>
          <option value="open">{de ? 'Offen' : 'Open'}</option>
          <option value="invite">{de ? 'Nur auf Einladung' : 'Invite only'}</option>
        </select>
      </div>

      <div className="space-y-3">
        {list.length === 0 && <p className="panel px-5 py-10 text-center text-sm text-slate-500">{de ? 'Nichts gefunden.' : 'Nothing found.'}</p>}
        {list.map((c) => {
          const custom = customs[c.tag]
          const full = c.kind === 'clan' && c.members >= CLAN_LIMIT
          return (
            <button key={c.tag} type="button" onClick={() => go({ clan: c.tag, tab: 'overview' })} className="group relative flex w-full items-center gap-4 overflow-hidden rounded-xl border border-white/10 bg-base-900/70 px-4 py-3.5 text-left transition-colors hover:border-sky-500/50">
              {/* the banner as a soft background of the row */}
              <span className="pointer-events-none absolute inset-y-0 right-0 w-2/3 opacity-30" style={{ ...bannerStyle(c, custom), maskImage: 'linear-gradient(to left, black, transparent)', WebkitMaskImage: 'linear-gradient(to left, black, transparent)' }} aria-hidden />
              <Logo c={c} custom={custom} size={40} />
              <span className="relative min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate font-bold text-white">{c.name}</span>
                  <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold text-white" style={bannerStyle(c, custom)}>
                    <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">[{c.tag}]</span>
                  </span>
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[11px] text-slate-400">
                  <span>
                    {fmtNum(c.members)}
                    {c.kind === 'clan' ? ` / ${CLAN_LIMIT}` : ''} {de ? 'Mitglieder' : 'members'}
                  </span>
                  <span className="text-emerald-400">{fmtNum(c.plutonium)}</span>
                  <span className="text-orange-400">{fmtNum(c.caps)}</span>
                </span>
              </span>
              <span className="relative flex shrink-0 items-center gap-2">
                {c.boosted && <Chip tone="blue">{de ? 'Geboostet' : 'Boosted'}</Chip>}
                {full ? <Chip tone="red">{de ? 'Voll' : 'Full'}</Chip> : c.open ? <Chip tone="green">{de ? 'Offen' : 'Open'}</Chip> : <Chip tone="red">{de ? 'Nur auf Einladung' : 'Invite only'}</Chip>}
                <span className="text-slate-500 group-hover:text-white">›</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
