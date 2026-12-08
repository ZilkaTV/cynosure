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
type View = 'map' | 'mine' | 'browse'
type Role = 'leader' | 'officer' | 'member'
/** The viewer in the demo: ONE clan at most (rule for the real system), any number of communities. */
type Membership = { clan: { tag: string; role: Role } | null; communities: string[]; requests: string[] }
const MEMBER_STORE = 'cyn:demo-membership'
const CREATED_STORE = 'cyn:demo-created'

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
const DEFAULT_MEMBERSHIP: Membership = { clan: { tag: 'CYN', role: 'leader' }, communities: ['UN', 'ROYS'], requests: [] }
function readMembership(): Membership {
  try {
    const m = JSON.parse(localStorage.getItem(MEMBER_STORE) ?? 'null') as Membership | null
    if (m && Array.isArray(m.communities) && Array.isArray(m.requests)) return m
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
    <label className="flex items-center gap-3 text-xs text-zinc-300">
      <span className="w-28 shrink-0 font-bold uppercase tracking-wider text-zinc-400">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} className="flex-1" />
    </label>
  )

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-label={what === 'logo' ? 'Logo' : 'Banner'}>
      <div className="w-full max-w-2xl space-y-4 rounded-2xl border border-white/10 bg-[#11141a] p-5 shadow-2xl">
        <h2 className="text-lg font-black uppercase tracking-widest text-white">{what === 'logo' ? (de ? 'Logo anpassen' : 'Adjust logo') : de ? 'Banner anpassen' : 'Adjust banner'}</h2>
        {bad ? (
          <p className="text-sm text-amber-400">{de ? 'Das Bild konnte nicht gelesen werden.' : 'The picture could not be read.'}</p>
        ) : (
          <>
            <canvas
              ref={canvas}
              width={w}
              height={h}
              className={`touch-none cursor-grab rounded-lg border border-white/15 active:cursor-grabbing ${what === 'logo' ? 'mx-auto w-64' : 'w-full'}`}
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
            <div className="space-y-2">
              {slider(de ? 'Zoom' : 'Zoom', zoom, 0.3, 4, 0.01, setZoom)}
              {slider(de ? 'Links / Rechts' : 'Left / right', px, -1, 1, 0.005, setPx)}
              {slider(de ? 'Oben / Unten' : 'Up / down', py, -1, 1, 0.005, setPy)}
            </div>
          </>
        )}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <button type="button" onClick={() => (setZoom(1), setPx(0), setPy(0))} className="mr-auto text-xs font-bold uppercase tracking-wider text-zinc-400 hover:text-white">
            {de ? 'Zurücksetzen' : 'Reset'}
          </button>
          <button type="button" onClick={onCancel} className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/10">
            {de ? 'Abbrechen' : 'Cancel'}
          </button>
          <button type="button" disabled={!img} onClick={() => canvas.current && onSave(canvas.current.toDataURL('image/jpeg', 0.85))} className="rounded-lg px-5 py-2 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-40" style={{ backgroundColor: BLUE }}>
            {de ? 'Übernehmen' : 'Apply'}
          </button>
        </div>
      </div>
    </div>
  )
}

/** "Create a clan": name and tag are checked live against the rules and against every clan and community that exists. */
function CreateClanDialog({ de, taken, onCreate, onCancel }: { de: boolean; taken: DemoClan[]; onCreate: (c: DemoClan) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [tag, setTag] = useState('')
  const [open, setOpen] = useState(true)
  const [description, setDescription] = useState('')
  const [touched, setTouched] = useState(false)

  const cleanName = name.trim().replace(/\s+/g, ' ')
  const nameLenOk = cleanName.length >= NAME_MIN && cleanName.length <= NAME_MAX
  const nameTaken = taken.some((c) => normName(c.name) === normName(name))
  const tagFormatOk = TAG_RE.test(tag)
  const tagTaken = taken.some((c) => c.tag.toUpperCase() === tag.toUpperCase())
  const ok = nameLenOk && !nameTaken && tagFormatOk && !tagTaken

  const rule = (good: boolean, text: string, show = true) => (
    <li className={`flex items-center gap-2 text-xs ${!show ? 'text-zinc-500' : good ? 'text-emerald-400' : 'text-red-400'}`}>
      <span aria-hidden>{!show ? '•' : good ? '✓' : '✕'}</span>
      {text}
    </li>
  )

  const submit = () => {
    setTouched(true)
    if (!ok) return
    const t = tag.toUpperCase()
    onCreate({
      tag: t,
      name: cleanName,
      kind: 'clan',
      members: 1,
      open,
      boosted: false,
      plutonium: 0,
      caps: 0,
      description: { de: description.trim() || 'Ein neuer Clan.', en: description.trim() || 'A new clan.' },
      hue: [...t].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 360, 7),
      roster: [{ name: de ? 'Du' : 'You', role: 'leader', wins: 0 }],
    })
  }

  const input = 'w-full rounded-xl border bg-white/5 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2'
  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-label={de ? 'Clan erstellen' : 'Create a clan'}>
      <form
        className="w-full max-w-lg space-y-4 rounded-2xl border border-white/10 bg-[#11141a] p-6 shadow-2xl"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <h2 className="text-xl font-black uppercase tracking-widest text-white">{de ? 'Clan erstellen' : 'Create a clan'}</h2>

        <div className="space-y-1.5">
          <label htmlFor="clan-name" className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            {de ? 'Clan-Name' : 'Clan name'}
          </label>
          <input id="clan-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX + 10} autoFocus className={`${input} ${touched && (!nameLenOk || nameTaken) ? 'border-red-500/70' : 'border-white/10'}`} />
          <ul className="space-y-0.5">
            {rule(nameLenOk, de ? `${NAME_MIN} bis ${NAME_MAX} Zeichen` : `${NAME_MIN} to ${NAME_MAX} characters`, name.length > 0)}
            {rule(!nameTaken, de ? 'Dieser Name ist schon vergeben' : 'This name is already taken', name.length > 0 && nameTaken)}
          </ul>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="clan-tag" className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            {de ? 'Clan-Kürzel (Tag)' : 'Clan tag'}
          </label>
          <input id="clan-tag" value={tag} onChange={(e) => setTag(e.target.value.toUpperCase())} maxLength={8} className={`${input} uppercase ${touched && (!tagFormatOk || tagTaken) ? 'border-red-500/70' : 'border-white/10'}`} />
          <ul className="space-y-0.5">
            {rule(tagFormatOk, de ? '2 bis 5 Zeichen, nur Buchstaben und Zahlen' : '2 to 5 characters, letters and numbers only', tag.length > 0)}
            {rule(!tagTaken, de ? 'Dieses Kürzel ist schon vergeben' : 'This tag is already taken', tag.length > 0 && tagTaken)}
          </ul>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="clan-desc" className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            {de ? 'Beschreibung (optional)' : 'Description (optional)'}
          </label>
          <textarea id="clan-desc" value={description} onChange={(e) => setDescription(e.target.value.slice(0, 200))} rows={2} className={`${input} border-white/10`} />
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
          <input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} />
          {de ? 'Offen für alle (sonst nur auf Einladung)' : 'Open to everybody (otherwise invite only)'}
        </label>

        <p className="text-xs text-zinc-500">{de ? `Ein Clan hat höchstens ${CLAN_LIMIT} Mitglieder. Du wirst Leader und kannst danach Logo und Banner setzen.` : `A clan has at most ${CLAN_LIMIT} members. You become the leader and can then set a logo and banner.`}</p>

        <div className="flex justify-end gap-3">
          <button type="button" onClick={onCancel} className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/10">
            {de ? 'Abbrechen' : 'Cancel'}
          </button>
          <button type="submit" className="rounded-lg px-5 py-2 text-xs font-bold uppercase tracking-wider text-white" style={{ backgroundColor: BLUE, opacity: ok ? 1 : 0.5 }}>
            {de ? 'Clan erstellen' : 'Create clan'}
          </button>
        </div>
      </form>
    </div>
  )
}

const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`rounded-xl border border-white/10 bg-white/5 ${className}`}>{children}</div>

export default function DevClans() {
  const { language } = useLanguage()
  const de = language === 'de'
  const [params, setParams] = useSearchParams()
  const [customs, setCustoms] = useState<Customs>({})
  const [query, setQuery] = useState('')
  const [member, setMember] = useState<Membership>(readMembership)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<DemoClan[]>(readCreated)
  const [creating, setCreating] = useState(false)
  const [customsLoaded, setCustomsLoaded] = useState(false)
  const [notice, setNotice] = useState(false)
  const [editing, setEditing] = useState<{ what: 'logo' | 'banner'; src: string } | null>(null)
  const logoInput = useRef<HTMLInputElement>(null)
  const bannerInput = useRef<HTMLInputElement>(null)

  const section: ClanKind = params.get('section') === 'community' ? 'community' : 'clan'
  const raw = params.get('view')
  const view: View = raw === 'mine' ? 'mine' : raw === 'map' && section === 'clan' ? 'map' : 'browse'
  const tag = params.get('clan')
  const tab = params.get('tab') ?? 'overview'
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
      localStorage.setItem(MEMBER_STORE, JSON.stringify(member))
    } catch {
      /* the demo just forgets */
    }
  }, [member])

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
    const mine = (c: DemoClan) => (c.kind === 'clan' ? member.clan?.tag === c.tag : member.communities.includes(c.tag))
    return allClans.filter((c) => c.kind === section && (view === 'mine' ? mine(c) : true) && (!q || c.tag.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))).sort((a, b) => b.members - a.members)
  }, [allClans, section, view, query, member])

  const roleOf = (c: DemoClan): Role | null => (c.kind === 'clan' ? (member.clan?.tag === c.tag ? member.clan.role : null) : member.communities.includes(c.tag) ? 'member' : null)
  /** Clans have members; communities have followers (and an owner and moderators). */
  const roleLabel = (r: Role, kind: ClanKind) =>
    kind === 'community' ? (r === 'leader' ? (de ? 'Inhaber' : 'Owner') : r === 'officer' ? 'Moderator' : 'Follower') : r === 'leader' ? 'Leader' : r === 'officer' ? (de ? 'Offizier' : 'Officer') : de ? 'Mitglied' : 'Member'
  const countWord = (kind: ClanKind) => (kind === 'community' ? 'Follower' : de ? 'Mitglieder' : 'members')

  /** Joining. A player can be in ONE clan only; communities can be joined without limit. */
  const join = (c: DemoClan) => {
    setMember((m) => {
      if (c.kind === 'clan' && m.clan) return m
      if (c.kind === 'clan' && c.members >= CLAN_LIMIT) return m
      if (!c.open) return m.requests.includes(c.tag) ? m : { ...m, requests: [...m.requests, c.tag] }
      return c.kind === 'clan' ? { ...m, clan: { tag: c.tag, role: 'member' } } : { ...m, communities: [...m.communities, c.tag] }
    })
  }
  const leave = (c: DemoClan) => setMember((m) => (c.kind === 'clan' ? { ...m, clan: null } : { ...m, communities: m.communities.filter((t) => t !== c.tag) }))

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
  const limit = clan?.kind === 'clan' ? CLAN_LIMIT : null
  const full = clan != null && limit != null && clan.members >= limit
  const myRole = clan ? roleOf(clan) : null
  const isLeader = myRole === 'leader'
  const activeNav = clan ? clan.kind : section

  const navItems: { label: string; id?: 'clan' | 'community' }[] = [{ label: de ? 'Spielen' : 'Play' }, { label: 'Shop' }, { label: de ? 'Inventar' : 'Inventory' }, { label: de ? 'Rangliste' : 'Leaderboard' }, { label: 'Clans', id: 'clan' }, { label: 'Community', id: 'community' }]

  return (
    <div className="fixed inset-0 z-[200] flex flex-col overflow-hidden bg-[#0a0f1a] font-sans text-zinc-100" lang={language}>
      {/* OpenFront's page background */}
      <div className="pointer-events-none absolute inset-0 opacity-30" style={{ backgroundImage: `url(${BG_IMAGE})`, backgroundSize: 'cover', backgroundPosition: 'center' }} aria-hidden />

      {/* strip of the prototype: the only thing that is not OpenFront */}
      <div className="relative z-10 flex items-center gap-3 bg-amber-500/90 px-4 py-1 text-[11px] font-semibold text-black">
        <Link to="/development" className="rounded px-2 py-0.5 hover:bg-black/10">
          ← {de ? 'Zurück zu Cynosure' : 'Back to Cynosure'}
        </Link>
        <span className="flex-1 text-center">{de ? 'Prototyp für OpenFront: Clan- & Community-System · Beispieldaten, nichts wird an OpenFront gesendet' : 'Prototype for OpenFront: clan & community system · sample data, nothing is sent to OpenFront'}</span>
        <button
          type="button"
          onClick={() => {
            setMember(DEFAULT_MEMBERSHIP)
            setCustoms({})
            setCreated([])
          }}
          className="rounded px-2 py-0.5 hover:bg-black/10"
        >
          {de ? 'Demo zurücksetzen (du bist Leader von [CYN])' : 'Reset demo (you are leader of [CYN])'}
        </button>
      </div>

      {/* OpenFront top navigation */}
      <header className="relative z-10 h-20 shrink-0 border-b border-black/60 bg-[#14161b]/95 backdrop-blur">
        <div className="mx-auto flex h-full max-w-6xl items-center gap-10 px-4">
          <span className="flex flex-col leading-none" style={{ fontFamily: "'Silkscreen', 'Press Start 2P', monospace" }}>
            <span className="text-[26px] font-bold tracking-tight" style={{ color: BLUE_LIGHT }}>&gt;OPENFRONT&lt;</span>
            <span className="mt-1 text-[11px] font-bold tracking-wide" style={{ color: BLUE_LIGHT }}>v0.3p.4</span>
          </span>
          <nav className="hidden items-center gap-9 sm:flex">
            {navItems.map((item) => {
              const style = { color: item.id && item.id === activeNav ? BLUE_LIGHT : '#d4d4d8' }
              const cls = 'text-[17px] font-medium uppercase tracking-wide'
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
        <section className="relative isolate mx-auto flex h-full max-h-[56rem] max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#11141a]/95 shadow-2xl">
          {!clan ? (
            <>
              <div className="flex items-center gap-4 border-b border-white/10 px-6 py-5">
                <Link to="/development" aria-label={de ? 'Zurück' : 'Back'} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-lg text-zinc-200 hover:bg-white/10">
                  ←
                </Link>
                <h1 className="text-3xl font-black uppercase tracking-[0.2em] text-white">{section === 'community' ? 'Community' : 'Clans'}</h1>
                {section === 'clan' && (
                  <div className="ml-auto flex flex-col items-end gap-1">
                    <button type="button" onClick={() => (member.clan ? setNotice(true) : setCreating(true))} className="rounded-lg px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-opacity hover:opacity-90" style={{ backgroundColor: BLUE }}>
                      {de ? 'Clan erstellen' : 'Create a clan'}
                    </button>
                  </div>
                )}
              </div>
              <Tabs<View>
                center
                value={view}
                onChange={(v) => go({ view: v === 'browse' ? null : v, clan: null, tab: null })}
                items={[
                  ...(section === 'clan' ? ([['map', de ? 'Karte (Alpha)' : 'Map (alpha)']] as [View, string][]) : []),
                  ['mine', section === 'clan' ? (de ? 'Meine Clans' : 'My clans') : de ? 'Meine Communities' : 'My communities'],
                  ['browse', de ? 'Durchsuchen' : 'Browse'],
                ]}
              />
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
                {view === 'map' && <p className="py-20 text-center text-sm text-zinc-500">{de ? 'Die Clan-Karte ist in OpenFront noch in der Alpha. Hier nicht Teil des Prototyps.' : 'The clan map is still alpha in OpenFront. Not part of this prototype.'}</p>}
                {view === 'browse' && (
                  <>
                    <p className="text-center text-xs text-zinc-400">
                      {section === 'clan' ? (de ? `Clans haben höchstens ${CLAN_LIMIT} Mitglieder. Du kannst nur in einem Clan sein.` : `Clans have at most ${CLAN_LIMIT} members. You can only be in one clan.`) : de ? 'Die großen Communities, zum Beispiel von YouTubern. Kein Follower-Limit.' : 'The big communities, for example of YouTubers. No follower limit.'}
                    </p>
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={section === 'clan' ? (de ? 'Nach Clankürzel suchen …' : 'Search by clan tag …') : de ? 'Community suchen …' : 'Search communities …'}
                      className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2"
                      style={{ ['--tw-ring-color' as string]: BLUE }}
                    />
                  </>
                )}
                {view !== 'map' && list.length === 0 && (
                  <p className="py-12 text-center text-sm text-zinc-500">
                    {view === 'mine' ? (section === 'clan' ? (de ? 'Du bist in keinem Clan. Unter „Durchsuchen" kannst du einem beitreten (nur einer möglich).' : 'You are in no clan. Join one under “Browse” (only one is possible).') : de ? 'Du bist in keiner Community.' : 'You are in no community.') : de ? 'Nichts gefunden.' : 'Nothing found.'}
                  </p>
                )}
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
                              {c.kind === 'clan' ? ` / ${CLAN_LIMIT}` : ''} {countWord(c.kind)}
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
                          {c.boosted && !roleOf(c) && <Pill tone="blue">{de ? 'Geboostet' : 'Boosted'}</Pill>}
                          {roleOf(c) ? <Pill tone={roleOf(c) === 'leader' ? 'gold' : 'blue'}>{roleLabel(roleOf(c)!, c.kind)}</Pill> : member.requests.includes(c.tag) ? <Pill tone="gray">{de ? 'Angefragt' : 'Requested'}</Pill> : isFull ? <Pill tone="red">{de ? 'Voll' : 'Full'}</Pill> : c.open ? <Pill tone="green">{de ? 'Offen' : 'Open'}</Pill> : <Pill tone="red">{de ? 'Nur auf Einladung' : 'Invite only'}</Pill>}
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
              {/* the banner inside the window too (the window itself is nearly opaque), over its whole length, fading out downwards */}
              <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 opacity-70" style={{ ...bannerStyle(clan, custom), backgroundSize: '100% 100%', ...fade('to bottom') }} aria-hidden />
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
                  ['members', clan.kind === 'community' ? 'Follower' : de ? 'Mitglieder' : 'Members'],
                  ['games', de ? 'Spielverlauf' : 'Match history'],
                  ['donations', de ? 'Spenden' : 'Donations'],
                ]}
              />

              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
                {tab === 'overview' && (
                  <>
                    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_280px]">
                      <div className="space-y-4">
                        <Card className="p-4 text-sm text-zinc-200">{de ? clan.description.de : clan.description.en}</Card>
                        <div className="grid grid-cols-2 gap-4">
                          <Card className="p-4 text-center">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">{clan.kind === 'community' ? 'Follower' : de ? 'Mitglieder' : 'Members'}</p>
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
                    {(() => {
                      const inOtherClan = clan.kind === 'clan' && member.clan != null && member.clan.tag !== clan.tag
                      const requested = member.requests.includes(clan.tag)
                      const blocked = !myRole && (inOtherClan || full || requested)
                      const label = myRole
                        ? clan.kind === 'clan'
                          ? de ? 'Clan verlassen' : 'Leave clan'
                          : de ? 'Nicht mehr folgen' : 'Unfollow'
                        : inOtherClan
                          ? de ? `Du bist schon in [${member.clan!.tag}]` : `You are already in [${member.clan!.tag}]`
                          : full
                            ? de ? 'Clan ist voll (100 / 100)' : 'Clan is full (100 / 100)'
                            : requested
                              ? de ? 'Anfrage gesendet' : 'Request sent'
                              : clan.open
                                ? clan.kind === 'clan' ? (de ? 'Clan beitreten' : 'Join clan') : de ? 'Community folgen' : 'Follow community'
                                : clan.kind === 'clan' ? (de ? 'Beitritt anfragen' : 'Request to join') : de ? 'Folgen anfragen' : 'Request to follow'
                      return (
                        <div className="space-y-2">
                          <button
                            type="button"
                            disabled={blocked}
                            onClick={() => (myRole ? leave(clan) : join(clan))}
                            className="w-full rounded-xl py-3 text-sm font-black uppercase tracking-wider text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                            style={{ backgroundColor: myRole ? '#b91c1c' : BLUE }}
                          >
                            {label}
                          </button>
                          {inOtherClan && !myRole && <p className="text-center text-xs text-zinc-400">{de ? 'Ein Spieler kann nur in einem Clan sein. Verlasse zuerst deinen Clan, um diesem beizutreten.' : 'A player can only be in one clan. Leave your clan first to join this one.'}</p>}
                        </div>
                      )
                    })()}

                    {/* leader tools: logo and banner (this is the new part) */}
                    {isLeader && (
                      <Card className="p-4">
                        <p className="text-xs font-bold uppercase tracking-wider text-zinc-200">{de ? 'Clan-Aussehen (nur für Leader)' : 'Clan look (leaders only)'}</p>
                        <p className="mt-2 text-xs text-zinc-400">
                          {de ? 'Logo (quadratisch) und Banner (breit) wählen; direkt danach kannst du das Bild zoomen und verschieben. Das Banner liegt hinter dem Kürzel und dem Namen und, ausgeblendet, im Hintergrund des Clan-Fensters. Gespeichert wird nur in diesem Browser.' : 'Choose a logo (square) and a banner (wide); right after that you can zoom and move the picture. The banner sits behind the tag and the name and, faded out, in the background of the clan window. It is only saved in this browser.'}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <input ref={logoInput} type="file" accept="image/*" hidden onChange={(e) => {
                              pick(e.target.files?.[0], 'logo')
                              e.target.value = ''
                            }} />
                          <input ref={bannerInput} type="file" accept="image/*" hidden onChange={(e) => {
                              pick(e.target.files?.[0], 'banner')
                              e.target.value = ''
                            }} />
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
                        <Pill tone={m.role === 'leader' ? 'blue' : m.role === 'officer' ? 'green' : 'gray'}>{roleLabel(m.role, clan.kind)}</Pill>
                        <span className="w-24 text-right tabular-nums text-zinc-400">{fmtNum(m.wins)} {de ? 'Siege' : 'wins'}</span>
                      </div>
                    ))}
                    <p className="px-4 py-3 text-center text-xs text-zinc-500">{clan.kind === 'community' ? (de ? `Beispiel-Follower, in Wirklichkeit ${fmtNum(clan.members)}.` : `Sample followers, in reality ${fmtNum(clan.members)}.`) : de ? `Beispiel-Mitglieder, in Wirklichkeit ${fmtNum(clan.members)} von ${limit}.` : `Sample members, in reality ${fmtNum(clan.members)} of ${limit}.`}</p>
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

      {notice && member.clan && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-[#11141a] p-6 shadow-2xl">
            <h2 className="text-xl font-black uppercase tracking-widest text-white">{de ? 'Du bist schon in einem Clan' : 'You are already in a clan'}</h2>
            <p className="text-sm text-zinc-300">{de ? `Du bist in [${member.clan.tag}]. Ein Spieler kann nur in einem Clan sein, also auch keinen zweiten gründen. Verlasse zuerst deinen Clan.` : `You are in [${member.clan.tag}]. A player can only be in one clan, so you cannot found a second one either. Leave your clan first.`}</p>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setNotice(false)} className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/10">
                {de ? 'Schließen' : 'Close'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMember((m) => ({ ...m, clan: null }))
                  setNotice(false)
                  setCreating(true)
                }}
                className="rounded-lg bg-red-700 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-red-600"
              >
                {de ? 'Clan verlassen und neuen erstellen' : 'Leave clan and create a new one'}
              </button>
            </div>
          </div>
        </div>
      )}

      {creating && (
        <CreateClanDialog
          de={de}
          taken={allClans}
          onCancel={() => setCreating(false)}
          onCreate={(c) => {
            setCreated((prev) => [...prev, c])
            setMember((m) => ({ ...m, clan: { tag: c.tag, role: 'leader' } }))
            setCreating(false)
            go({ section: null, view: null, clan: c.tag, tab: 'overview' })
          }}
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
