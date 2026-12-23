// /overlay - put together the stream overlay, see it with your own numbers and copy the address for OBS.
import { useEffect, useState } from 'react'
import OverlayView from '../components/OverlayView'
import { SectionHeading, Spinner } from '../components/ui'
import { useProfile } from '../lib/useProfile'
import { useLanguage } from '../i18n/LanguageContext'
import { DEFAULT_OPTIONS, MODES, MODE_LABEL, overlayQuery, startOfToday, type Mode, type OverlayData, type OverlayOptions, type OverlayStyle, type Rated } from '../lib/overlay'

const STYLES: [OverlayStyle, string][] = [['classic', 'Classic'], ['card', 'Card'], ['compact', 'Compact'], ['banner', 'Banner'], ['session', 'Session']]
const field = 'rounded-lg border border-base-600 bg-base-800 px-3 py-2 text-sm text-slate-200'

export default function OverlaySetup() {
  const { profile } = useProfile()
  const { language } = useLanguage()
  const de = language === 'de'
  const [o, setO] = useState<OverlayOptions>(DEFAULT_OPTIONS)
  const [typedId, setTypedId] = useState('')
  const [data, setData] = useState<OverlayData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const id = typedId.trim() || profile?.openfront_id || ''
  const set = (patch: Partial<OverlayOptions>) => {
    setO((prev) => ({ ...prev, ...patch }))
    setCopied(false)
  }
  const url = `${window.location.origin}/overlay/${id}${overlayQuery(o)}`

  useEffect(() => {
    setData(null)
    setError(null)
    if (!/^[A-Za-z0-9_-]{4,40}$/.test(id)) return
    let alive = true
    fetch(`/api/overlay?id=${encodeURIComponent(id)}&since=${startOfToday()}`)
      .then(async (res) => {
        if (!alive) return
        if (res.ok) setData((await res.json()) as OverlayData)
        else setError(res.status === 404 ? (de ? 'Diese ID gehört zu keinem Mitglied.' : 'This ID is not a member.') : de ? 'Die Daten sind gerade nicht erreichbar.' : 'The data is not available right now.')
      })
      .catch(() => alive && setError(de ? 'Die Daten sind gerade nicht erreichbar.' : 'The data is not available right now.'))
    return () => {
      alive = false
    }
  }, [id, de])

  const toggleMode = (m: Mode) => {
    const next = MODES.filter((x) => (x === m ? !o.modes.includes(m) : o.modes.includes(x)))
    if (next.length) set({ modes: next })
  }
  const pick = (active: boolean) => `rounded-lg px-4 py-2 text-sm font-semibold ${active ? 'bg-accent text-white' : 'bg-base-800 text-slate-400 hover:bg-base-700 hover:text-slate-200'}`

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SectionHeading center eyebrow="OBS" title="Stream Overlay" />

      <div className="panel space-y-4 p-4">
        <label className="block text-sm text-slate-400">
          {de ? 'OpenFront-ID' : 'OpenFront ID'}
          <input value={typedId} onChange={(e) => setTypedId(e.target.value)} placeholder={profile?.openfront_id ?? 'z. B. qNZMiEyR'} className={`${field} mt-1 block w-full`} />
        </label>
        <div className="flex flex-wrap gap-2">
          {STYLES.map(([value, label]) => (
            <button key={value} type="button" onClick={() => set({ style: value })} className={pick(o.style === value)}>{label}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {MODES.map((m) => (
            <button key={m} type="button" onClick={() => toggleMode(m)} className={pick(o.modes.includes(m))}>{MODE_LABEL[m]}</button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-slate-400">
            {de ? 'Zeitraum' : 'Period'}
            <select value={o.period} onChange={(e) => set({ period: e.target.value as OverlayOptions['period'] })} className={`${field} mt-1 block w-full`}>
              <option value="today">{de ? 'Heute (ab 0 Uhr)' : 'Today (from midnight)'}</option>
              <option value="stream">{de ? 'Seit dem Start der Quelle in OBS' : 'Since the OBS source started'}</option>
            </select>
          </label>
          {o.modes.filter((m): m is Rated => m !== 'team').map((m) => (
            <label key={m} className="text-sm text-slate-400">
              {de ? `Elo-Ziel ${MODE_LABEL[m]} (leer = keins)` : `Rating goal ${MODE_LABEL[m]} (empty = none)`}
              <input type="number" min={0} max={9999} value={o.goal[m] ?? ''} onChange={(e) => set({ goal: { ...o.goal, [m]: Number(e.target.value) || undefined } })} className={`${field} mt-1 block w-full`} />
            </label>
          ))}
          <label className="text-sm text-slate-400">
            {de ? 'Anzeigename (leer = dein Name)' : 'Display name (empty = yours)'}
            <input value={o.name} maxLength={30} onChange={(e) => set({ name: e.target.value })} className={`${field} mt-1 block w-full`} />
          </label>
          <label className="text-sm text-slate-400">
            {de ? 'Sprache im Overlay' : 'Overlay language'}
            <select value={o.lang} onChange={(e) => set({ lang: e.target.value as OverlayOptions['lang'] })} className={`${field} mt-1 block w-full`}>
              <option value="de">Deutsch</option>
              <option value="en">English</option>
            </select>
          </label>
          {o.style === 'classic' && (
            <label className="text-sm text-slate-400">
              {o.rotate ? (de ? `Seitenwechsel alle ${o.rotate} Sekunden` : `Swipe every ${o.rotate} seconds`) : de ? 'Seitenwechsel aus' : 'Swiping off'}
              <input type="range" min={0} max={30} value={o.rotate} onChange={(e) => set({ rotate: Number(e.target.value) })} className="mt-2 block w-full accent-[#8b5cf6]" />
            </label>
          )}
          <label className="text-sm text-slate-400">
            {de ? `Letzte Ergebnisse: ${o.last}` : `Last results: ${o.last}`}
            <input type="range" min={0} max={15} value={o.last} onChange={(e) => set({ last: Number(e.target.value) })} className="mt-2 block w-full accent-[#8b5cf6]" />
          </label>
          <label className="text-sm text-slate-400">
            {de ? `Hintergrund: ${o.opacity}%` : `Background: ${o.opacity}%`}
            <input type="range" min={0} max={100} step={5} value={o.opacity} onChange={(e) => set({ opacity: Number(e.target.value) })} className="mt-2 block w-full accent-[#8b5cf6]" />
          </label>
          <label className="text-sm text-slate-400">
            {de ? `Größe: ${o.zoom}x` : `Size: ${o.zoom}x`}
            <input type="range" min={1} max={3} step={0.25} value={o.zoom} onChange={(e) => set({ zoom: Number(e.target.value) })} className="mt-2 block w-full accent-[#8b5cf6]" />
          </label>
        </div>
      </div>

      <div className="panel p-4">
        <p className="mb-3 text-sm text-slate-400">{de ? 'Vorschau mit echten Zahlen' : 'Preview with real numbers'}</p>
        {/* the checked backdrop shows which parts stay see-through in OBS */}
        <div className="flex min-h-[180px] items-center justify-[safe_center] overflow-auto rounded-lg bg-[repeating-conic-gradient(#2a2f3a_0%_25%,#1c2029_0%_50%)] bg-[length:24px_24px] p-4">
          {data ? <OverlayView data={data} options={o.style === 'classic' ? { ...o, zoom: 0.7 } : o} /> : error ? <p className="text-sm text-slate-300">{error}</p> : id ? <Spinner /> : <p className="text-sm text-slate-300">{de ? 'Gib deine OpenFront-ID ein.' : 'Enter your OpenFront ID.'}</p>}
        </div>
      </div>

      <div className="panel space-y-3 p-4">
        <div className="flex flex-wrap gap-2">
          <input readOnly value={id ? url : ''} onFocus={(e) => e.target.select()} className={`${field} min-w-0 flex-1 font-mono text-xs`} />
          <button type="button" disabled={!id} onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false))} className="btn-accent disabled:opacity-40">
            {copied ? (de ? 'Kopiert' : 'Copied') : de ? 'Adresse kopieren' : 'Copy address'}
          </button>
        </div>
        <ol className="list-inside list-decimal space-y-1 text-sm text-slate-400">
          <li>{de ? 'In OBS unter Quellen auf + und „Browser“ wählen.' : 'In OBS press + under Sources and pick “Browser”.'}</li>
          <li>{de ? 'Die Adresse bei URL einfügen, Breite 900 und Höhe 450 (bei größerem Overlay mehr).' : 'Paste the address as URL, width 900 and height 450 (more for a bigger overlay).'}</li>
          <li>{de ? 'Fertig. Siege und Niederlagen kommen etwa 1 Minute nach dem Spiel; Elo und Platz aktualisiert OpenFront nur etwa stündlich.' : 'Done. Wins and losses arrive about a minute after a game; OpenFront updates Elo and place only about once an hour.'}</li>
        </ol>
        <p className="text-xs text-slate-500">{de ? 'TFFA = öffentliche Team-Spiele. FFA-Rang-Symbole und Kartenbilder: OpenFront, CC BY-SA 4.0.' : 'TFFA = public team games. FFA rank icons and map pictures: OpenFront, CC BY-SA 4.0.'}</p>
      </div>
    </div>
  )
}
