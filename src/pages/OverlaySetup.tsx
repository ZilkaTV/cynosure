// /overlay - every streamer puts together their own stream overlay, sees it with their own numbers and copies the
// address for OBS. In German, French and English (following the site's language switcher).
import { useEffect, useRef, useState } from 'react'
import OverlayView from '../components/OverlayView'
import { SectionHeading, Spinner } from '../components/ui'
import { useProfile } from '../lib/useProfile'
import { useLanguage } from '../i18n/LanguageContext'
import { overlayGif } from '../lib/overlayGif'
import { DEFAULT_OPTIONS, FRAMES, MODES, MODE_LABEL, PARTS, crestImage, discordPicture, overlayQuery, startOfToday, type Mode, type OverlayData, type OverlayLang, type OverlayOptions, type OverlayStyle, type Part, type Rated } from '../lib/overlay'

const STYLES: [OverlayStyle, string][] = [['classic', 'Classic'], ['card', 'Card'], ['compact', 'Compact'], ['banner', 'Banner'], ['session', 'Session']]
const field = 'rounded-lg border border-base-600 bg-base-800 px-3 py-2 text-sm text-slate-200'

const TEXT = {
  de: {
    intro: 'Für jeden OpenFront-Streamer: eigene ID eingeben, zusammenstellen, Adresse in OBS einfügen.',
    id: 'Deine öffentliche OpenFront-ID',
    idHelp: 'Steht in OpenFront in deinem Profil (der Code in deiner Spieler-URL).',
    idPlaceholder: 'z. B. qNZMiEyR',
    enterId: 'Gib oben deine OpenFront-ID ein.',
    unknown: 'Zu dieser ID gibt es keinen OpenFront-Spieler.',
    busy: 'Gerade ist viel los, versuch es in einer Minute noch einmal.',
    unavailable: 'Die Daten sind gerade nicht erreichbar.',
    style: 'Aussehen',
    modes: 'Modi',
    parts: 'Was soll angezeigt werden?',
    frame: 'Rahmen (Farbe und Stein folgen deinem FFA-Rang)',
    frameNames: { rank: 'Rang', laurel: 'Lorbeer', ring: 'Ring', wings: 'Schwingen' },
    partNames: { picture: 'Bild mit Rahmen', winrate: 'Winrate', ranks: 'Ränge & Elo', season: 'Letzte Season', score: 'Tagesbilanz', games: 'Letzte Spiele' },
    period: 'Zeitraum',
    today: 'Heute (ab 0 Uhr)',
    sinceStream: 'Seit dem Start der Quelle in OBS',
    goal: (m: string) => `Elo-Ziel ${m} (leer = keins)`,
    name: 'Anzeigename (leer = dein Name)',
    pic: 'Eigenes Bild: Discord-Bildadresse (optional)',
    picBad: 'Nur Adressen, die mit https://cdn.discordapp.com/avatars/ beginnen.',
    language: 'Sprache im Overlay',
    rotate: (n: number) => (n ? `Seitenwechsel alle ${n} Sekunden` : 'Seitenwechsel aus'),
    last: (n: number) => `Letzte Ergebnisse: ${n}`,
    background: (n: number) => `Hintergrund: ${n}%`,
    size: (n: number) => `Größe: ${n}x`,
    preview: 'Vorschau mit echten Zahlen',
    copy: 'Adresse kopieren',
    copied: 'Kopiert',
    gif: 'Als GIF speichern',
    gifBusy: (n: number) => `GIF wird erstellt … ${n}%`,
    gifFailed: 'Das GIF konnte nicht erstellt werden. Lade die Seite neu und versuch es noch einmal.',
    step1: 'In OBS unter Quellen auf + und „Browser“ wählen.',
    step2: 'Die Adresse bei URL einfügen, Breite 900 und Höhe 450 (bei größerem Overlay mehr).',
    step3: 'Fertig. Siege und Niederlagen kommen etwa 1 Minute nach dem Spiel; Elo und Platz aktualisiert OpenFront nur etwa stündlich.',
    note: 'TFFA = öffentliche Team-Spiele. FFA-Rang-Symbole und Kartenbilder: OpenFront, CC BY-SA 4.0.',
  },
  en: {
    intro: 'For every OpenFront streamer: enter your ID, put it together, paste the address into OBS.',
    id: 'Your public OpenFront ID',
    idHelp: 'You find it in your OpenFront profile (the code in your player URL).',
    idPlaceholder: 'e.g. qNZMiEyR',
    enterId: 'Enter your OpenFront ID above.',
    unknown: 'There is no OpenFront player with this ID.',
    busy: 'Busy right now, try again in a minute.',
    unavailable: 'The data is not available right now.',
    style: 'Look',
    modes: 'Modes',
    parts: 'What should it show?',
    frame: 'Frame (colour and stone follow your FFA rank)',
    frameNames: { rank: 'Rank', laurel: 'Laurel', ring: 'Ring', wings: 'Wings' },
    partNames: { picture: 'Picture with frame', winrate: 'Win rate', ranks: 'Ranks & Elo', season: 'Last season', score: 'Daily score', games: 'Last games' },
    period: 'Period',
    today: 'Today (from midnight)',
    sinceStream: 'Since the OBS source started',
    goal: (m: string) => `Rating goal ${m} (empty = none)`,
    name: 'Display name (empty = yours)',
    pic: 'Own picture: Discord image address (optional)',
    picBad: 'Only addresses starting with https://cdn.discordapp.com/avatars/.',
    language: 'Overlay language',
    rotate: (n: number) => (n ? `Swipe every ${n} seconds` : 'Swiping off'),
    last: (n: number) => `Last results: ${n}`,
    background: (n: number) => `Background: ${n}%`,
    size: (n: number) => `Size: ${n}x`,
    preview: 'Preview with real numbers',
    copy: 'Copy address',
    copied: 'Copied',
    gif: 'Save as GIF',
    gifBusy: (n: number) => `Creating the GIF … ${n}%`,
    gifFailed: 'The GIF could not be created. Reload the page and try again.',
    step1: 'In OBS press + under Sources and pick “Browser”.',
    step2: 'Paste the address as URL, width 900 and height 450 (more for a bigger overlay).',
    step3: 'Done. Wins and losses arrive about a minute after a game; OpenFront updates Elo and place only about once an hour.',
    note: 'TFFA = public team games. FFA rank icons and map pictures: OpenFront, CC BY-SA 4.0.',
  },
  fr: {
    intro: 'Pour tous les streamers OpenFront : saisis ton ID, compose ton overlay, colle l’adresse dans OBS.',
    id: 'Ton ID public OpenFront',
    idHelp: 'Tu le trouves dans ton profil OpenFront (le code dans l’URL de joueur).',
    idPlaceholder: 'p. ex. qNZMiEyR',
    enterId: 'Saisis ton ID OpenFront ci-dessus.',
    unknown: 'Aucun joueur OpenFront avec cet ID.',
    busy: 'Trop de demandes, réessaie dans une minute.',
    unavailable: 'Les données sont momentanément indisponibles.',
    style: 'Style',
    modes: 'Modes',
    parts: 'Que veux-tu afficher ?',
    frame: 'Cadre (la couleur et la pierre suivent ton rang FFA)',
    frameNames: { rank: 'Rang', laurel: 'Laurier', ring: 'Anneau', wings: 'Ailes' },
    partNames: { picture: 'Photo avec cadre', winrate: 'Taux de victoire', ranks: 'Rangs et Elo', season: 'Saison précédente', score: 'Score du jour', games: 'Dernières parties' },
    period: 'Période',
    today: 'Aujourd’hui (depuis minuit)',
    sinceStream: 'Depuis le lancement de la source dans OBS',
    goal: (m: string) => `Objectif Elo ${m} (vide = aucun)`,
    name: 'Nom affiché (vide = le tien)',
    pic: 'Ta photo : adresse d’image Discord (facultatif)',
    picBad: 'Seulement des adresses commençant par https://cdn.discordapp.com/avatars/.',
    language: 'Langue de l’overlay',
    rotate: (n: number) => (n ? `Changement de page toutes les ${n} secondes` : 'Changement de page désactivé'),
    last: (n: number) => `Derniers résultats : ${n}`,
    background: (n: number) => `Fond : ${n} %`,
    size: (n: number) => `Taille : ${n}x`,
    preview: 'Aperçu avec de vrais chiffres',
    copy: 'Copier l’adresse',
    copied: 'Copié',
    gif: 'Enregistrer en GIF',
    gifBusy: (n: number) => `Création du GIF … ${n} %`,
    gifFailed: 'Impossible de créer le GIF. Recharge la page et réessaie.',
    step1: 'Dans OBS, clique sur + sous Sources et choisis « Navigateur ».',
    step2: 'Colle l’adresse dans URL, largeur 900 et hauteur 450 (plus pour un overlay agrandi).',
    step3: 'C’est prêt. Les victoires et défaites arrivent environ 1 minute après la partie ; OpenFront n’actualise l’Elo et la place qu’environ toutes les heures.',
    note: 'TFFA = parties publiques en équipe. Icônes de rang FFA et images des cartes : OpenFront, CC BY-SA 4.0.',
  },
}

export default function OverlaySetup() {
  const { profile } = useProfile()
  const { language } = useLanguage()
  const ui: OverlayLang = language === 'de' || language === 'fr' ? language : 'en'
  const t = TEXT[ui]
  const [options, setOptions] = useState<OverlayOptions>(DEFAULT_OPTIONS)
  // the overlay speaks the site's language until one is picked for it
  const [chosenLang, setChosenLang] = useState<OverlayLang | null>(null)
  const o: OverlayOptions = { ...options, lang: chosenLang ?? ui }
  const [typedId, setTypedId] = useState('')
  const [data, setData] = useState<OverlayData | null>(null)
  const [error, setError] = useState<number | null>(null)
  const [copied, setCopied] = useState(false)
  const id = typedId.trim() || profile?.openfront_id || ''
  const valid = /^[A-Za-z0-9_-]{4,40}$/.test(id)
  const set = (patch: Partial<OverlayOptions>) => {
    setOptions((prev) => ({ ...prev, ...patch }))
    setCopied(false)
  }
  const url = `${window.location.origin}/overlay/${id}${overlayQuery(o)}`

  useEffect(() => {
    setData(null)
    setError(null)
    if (!valid) return
    let alive = true
    // a moment's pause, so typing an ID does not ask for every half of it
    const timer = setTimeout(() => {
      fetch(`/api/overlay?id=${encodeURIComponent(id)}&since=${startOfToday()}`)
        .then(async (res) => {
          if (!alive) return
          if (res.ok) setData((await res.json()) as OverlayData)
          else setError(res.status)
        })
        .catch(() => alive && setError(0))
    }, 600)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [id, valid])

  // the GIF is recorded from a second, hidden copy of the overlay at 1x
  const stage = useRef<HTMLDivElement>(null)
  const [recorded, setRecorded] = useState<number | null>(null)
  const [gifFailed, setGifFailed] = useState(false)
  const saveGif = async () => {
    setGifFailed(false)
    setRecorded(0)
    try {
      await new Promise((r) => setTimeout(r, 100)) // until the hidden copy is on the page
      const file = await overlayGif(stage.current!, setRecorded)
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = `cynclan-overlay-${(o.name || data?.name || id).replace(/[^A-Za-z0-9_-]+/g, '') || id}.gif`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
    } catch (err) {
      console.error('overlay gif:', err)
      setGifFailed(true)
    } finally {
      setRecorded(null)
    }
  }

  const toggleMode = (m: Mode) => {
    const next = MODES.filter((x) => (x === m ? !o.modes.includes(m) : o.modes.includes(x)))
    if (next.length) set({ modes: next })
  }
  const togglePart = (p: Part) => set({ hide: PARTS.filter((x) => (x === p ? !o.hide.includes(p) : o.hide.includes(x))) })
  const pick = (active: boolean) => `rounded-lg px-4 py-2 text-sm font-semibold ${active ? 'bg-accent text-white' : 'bg-base-800 text-slate-400 hover:bg-base-700 hover:text-slate-200'}`
  const message = error === 404 ? t.unknown : error === 429 ? t.busy : t.unavailable
  const classic = o.style === 'classic'

  const slider = (label: string, value: number, min: number, max: number, step: number, change: (n: number) => void) => (
    <label className="text-sm text-slate-400">
      {label}
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => change(Number(e.target.value))} className="mt-2 block w-full accent-[#8b5cf6]" />
    </label>
  )

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SectionHeading center eyebrow="OBS" title="Stream Overlay" />
      <p className="text-center text-sm text-slate-400">{t.intro}</p>

      <div className="panel space-y-4 p-4">
        <label className="block text-sm text-slate-400">
          {t.id}
          <input value={typedId} onChange={(e) => setTypedId(e.target.value)} placeholder={profile?.openfront_id ?? t.idPlaceholder} className={`${field} mt-1 block w-full`} />
          <span className="mt-1 block text-xs text-slate-500">{t.idHelp}</span>
        </label>
        <div>
          <p className="mb-2 text-sm text-slate-400">{t.style}</p>
          <div className="flex flex-wrap gap-2">
            {STYLES.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={o.style === value} onClick={() => set({ style: value })} className={pick(o.style === value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm text-slate-400">{t.modes}</p>
          <div className="flex flex-wrap gap-2">
            {MODES.map((m) => (
              <button key={m} type="button" aria-pressed={o.modes.includes(m)} onClick={() => toggleMode(m)} className={pick(o.modes.includes(m))}>
                {MODE_LABEL[m]}
              </button>
            ))}
          </div>
        </div>
        {classic && (
          <div>
            <p className="mb-2 text-sm text-slate-400">{t.parts}</p>
            <div className="flex flex-wrap gap-2">
              {PARTS.map((p) => (
                <button key={p} type="button" aria-pressed={!o.hide.includes(p)} onClick={() => togglePart(p)} className={pick(!o.hide.includes(p))}>
                  {t.partNames[p]}
                </button>
              ))}
            </div>
          </div>
        )}
        {classic && !o.hide.includes('picture') && (
          <div>
            <p className="mb-2 text-sm text-slate-400">{t.frame}</p>
            <div className="flex flex-wrap gap-2">
              {FRAMES.map((f) => (
                <button key={f} type="button" aria-pressed={o.frame === f} onClick={() => set({ frame: f })} className={`${pick(o.frame === f)} flex flex-col items-center gap-1`}>
                  <img src={crestImage(data?.ffa?.tier ?? 'Diamond I', f)} alt="" loading="lazy" className="h-16 w-16" />
                  {t.frameNames[f]}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-slate-400">
            {t.period}
            <select value={o.period} onChange={(e) => set({ period: e.target.value as OverlayOptions['period'] })} className={`${field} mt-1 block w-full`}>
              <option value="today">{t.today}</option>
              <option value="stream">{t.sinceStream}</option>
            </select>
          </label>
          <label className="text-sm text-slate-400">
            {t.language}
            <select
              value={o.lang}
              onChange={(e) => {
                setChosenLang(e.target.value as OverlayLang)
                setCopied(false)
              }}
              className={`${field} mt-1 block w-full`}
            >
              <option value="de">Deutsch</option>
              <option value="en">English</option>
              <option value="fr">Français</option>
            </select>
          </label>
          <label className="text-sm text-slate-400">
            {t.name}
            <input value={o.name} maxLength={30} onChange={(e) => set({ name: e.target.value })} className={`${field} mt-1 block w-full`} />
          </label>
          {classic && !o.hide.includes('picture') && (
            <label className="text-sm text-slate-400">
              {t.pic}
              <input value={o.pic} onChange={(e) => set({ pic: e.target.value.trim() })} placeholder="https://cdn.discordapp.com/avatars/…" className={`${field} mt-1 block w-full`} />
              {o.pic && !discordPicture(o.pic) && <span className="mt-1 block text-xs text-signal-red">{t.picBad}</span>}
            </label>
          )}
          {!classic &&
            o.modes
              .filter((m): m is Rated => m !== 'team')
              .map((m) => (
                <label key={m} className="text-sm text-slate-400">
                  {t.goal(MODE_LABEL[m])}
                  <input type="number" min={0} max={9999} value={o.goal[m] ?? ''} onChange={(e) => set({ goal: { ...o.goal, [m]: Number(e.target.value) || undefined } })} className={`${field} mt-1 block w-full`} />
                </label>
              ))}
          {classic && slider(t.rotate(o.rotate), o.rotate, 0, 30, 1, (rotate) => set({ rotate }))}
          {slider(t.last(o.last), o.last, 0, classic ? 10 : 15, 1, (last) => set({ last }))}
          {slider(t.background(o.opacity), o.opacity, 0, 100, 5, (opacity) => set({ opacity }))}
          {slider(t.size(o.zoom), o.zoom, 1, 3, 0.25, (zoom) => set({ zoom }))}
        </div>
      </div>

      <div className="panel p-4">
        <p className="mb-3 text-sm text-slate-400">{t.preview}</p>
        {/* the checked backdrop shows which parts stay see-through in OBS */}
        <div className="flex min-h-[180px] items-center justify-[safe_center] overflow-auto rounded-lg bg-[repeating-conic-gradient(#2a2f3a_0%_25%,#1c2029_0%_50%)] bg-[length:24px_24px] p-4">
          {data ? <OverlayView data={data} options={classic ? { ...o, zoom: 0.7 } : o} /> : error != null ? <p className="text-sm text-slate-300">{message}</p> : valid ? <Spinner /> : <p className="text-sm text-slate-300">{t.enterId}</p>}
        </div>
        {classic && data && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" disabled={recorded != null} onClick={saveGif} className="btn-accent disabled:opacity-60">
              {recorded != null ? t.gifBusy(Math.round(recorded * 100)) : t.gif}
            </button>
            {gifFailed && <p className="text-sm text-signal-red">{t.gifFailed}</p>}
          </div>
        )}
        {recorded != null && data && (
          <div ref={stage} aria-hidden className="pointer-events-none fixed left-[-10000px] top-0 w-[900px]">
            <OverlayView data={data} options={{ ...o, zoom: 0.5, rotate: o.rotate ? 60 : 0 }} />
          </div>
        )}
      </div>

      <div className="panel space-y-3 p-4">
        <div className="flex flex-wrap gap-2">
          <input readOnly value={valid ? url : ''} onFocus={(e) => e.target.select()} className={`${field} min-w-0 flex-1 font-mono text-xs`} />
          <button type="button" disabled={!valid} onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false))} className="btn-accent disabled:opacity-40">
            {copied ? t.copied : t.copy}
          </button>
        </div>
        <ol className="list-inside list-decimal space-y-1 text-sm text-slate-400">
          <li>{t.step1}</li>
          <li>{t.step2}</li>
          <li>{t.step3}</li>
        </ol>
        <p className="text-xs text-slate-500">{t.note}</p>
      </div>
    </div>
  )
}
