import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import CardCanvas from '../components/CardCanvas'
import { RegistrationGate } from '../components/StatsShell'
import { SectionHeading, Spinner } from '../components/ui'
import { cleanDisplayName } from '../lib/displayName'
import { useLanguage } from '../i18n/LanguageContext'
import {
  RARITIES,
  RARITY_INFO,
  boostersReady,
  fetchBoosterRequests,
  fetchCollection,
  fetchFeatured,
  setFeatured,
  grantBoosters,
  handleBoosterRequest,
  openBooster,
  refreshBoosterState,
  requestBoosters,
  setBoosterState,
  useBoosterState,
  type BoosterRequest,
  type CollectedCard,
  type PulledCard,
  type Rarity,
} from '../lib/boosters'
import { RARITY_LOOK } from '../lib/drawPlayerCard'
import type { PlayerCardData } from '../lib/playerCard'
import { EXTRAS_CHANGED, fetchAvatars, type Fit } from '../lib/profileExtras'
import { QUESTS_CHANGED } from '../lib/notifications'
import { useCardData } from '../lib/useCardData'
import { useProfile } from '../lib/useProfile'
import { useIsAdmin } from '../lib/useSession'
import { DONATE_URL } from '../config'
import { isCalm } from '../lib/calm'

type Avatars = Record<string, { src: string; fit: Fit | null }>
const TILES_SHOWN = 24

const rarityName = (r: Rarity, de: boolean) => RARITY_INFO[r][de ? 'de' : 'en']

/** hh:mm:ss until the given ISO time */
function countdown(iso: string | null, now: number): string {
  if (!iso) return ''
  const s = Math.max(0, Math.floor((Date.parse(iso) - now) / 1000))
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`
}

/** The three cards of an opened booster, turned over one after the other. */
function PackReveal({ pulled, cards, avatars, de, onClose }: { pulled: PulledCard[]; cards: Map<string, PlayerCardData>; avatars: Avatars; de: boolean; onClose: () => void }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (shown >= pulled.length) return
    const timer = window.setTimeout(() => setShown((n) => n + 1), shown === 0 ? 400 : 900)
    return () => window.clearTimeout(timer)
  }, [shown, pulled.length])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  const best = pulled.reduce((b, c) => (RARITIES.indexOf(c.rarity) > RARITIES.indexOf(b) ? c.rarity : b), 'common' as Rarity)
  // the card that was just turned over: an ultra one lights the window up in gold, a legendary one in red
  const justShown = shown > 0 ? pulled[shown - 1]?.rarity : undefined
  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center overflow-y-auto overflow-x-hidden bg-black/85 p-4" role="dialog" aria-modal="true" aria-label={de ? 'Booster geöffnet' : 'Booster opened'}>
      {(justShown === 'ultra' || justShown === 'legendary') && <div key={shown} className={`reveal-flash ${justShown}`} aria-hidden />}
      <div className="w-full max-w-4xl py-6">
        <h2 className="mb-5 text-center font-display text-2xl font-bold text-white">{de ? 'Dein Booster' : 'Your booster'}</h2>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          {pulled.map((c, i) => {
            const card = cards.get(c.card_id)
            const out = i < shown
            return (
              <div key={i} className="mx-auto w-full max-w-[230px]">
                {out && card ? (
                  <div className={`pack-pop relative ${c.rarity === 'ultra' ? 'reveal-ultra' : c.rarity === 'legendary' ? 'reveal-legendary' : ''}`}>
                    {c.rarity === 'legendary' && <span className="reveal-ring" aria-hidden />}
                    <div className="reveal-card relative rounded-2xl">
                      <CardCanvas card={card} look={RARITY_LOOK[c.rarity]} label={rarityName(c.rarity, false).toUpperCase()} scale={0.7} avatar={avatars[c.card_id]} className="w-full rounded-2xl drop-shadow-[0_10px_24px_rgba(0,0,0,0.6)]" />
                      {(c.rarity === 'ultra' || c.rarity === 'legendary') && (
                        <span className="reveal-fx" aria-hidden>
                          <span className="reveal-shine" />
                          <span className="reveal-glint" />
                        </span>
                      )}
                    </div>
                    <p className={`mt-2 text-center text-sm font-bold uppercase tracking-wide ${RARITY_INFO[c.rarity].text}`}>{rarityName(c.rarity, de)}</p>
                  </div>
                ) : (
                  <div className="flex aspect-[570/730] items-center justify-center rounded-2xl border-2 border-accent/50 bg-gradient-to-br from-base-800 to-base-900 shadow-xl">
                    <img src="/logo.png" alt="" className="h-16 w-16 opacity-60" />
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <div className="mt-6 flex flex-col items-center gap-2">
          {shown >= pulled.length && (
            <p className="text-sm text-slate-300">
              {de ? 'Beste Karte:' : 'Best card:'} <span className={`font-bold uppercase ${RARITY_INFO[best].text}`}>{rarityName(best, de)}</span>
            </p>
          )}
          <button type="button" onClick={onClose} className="btn-accent !px-8 text-sm">
            {shown >= pulled.length ? (de ? 'Weiter' : 'Continue') : de ? 'Überspringen' : 'Skip'}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Collector: the boosters of a member and the cards they collected, by rarity. */
export default function Collection() {
  const { profile } = useProfile()
  const { language } = useLanguage()
  const de = language === 'de'
  const params = useParams()
  const id = params.id ?? profile?.openfront_id
  const isOwn = !!id && id === profile?.openfront_id
  const isAdmin = useIsAdmin()
  const { cards, loading } = useCardData()
  const [collection, setCollection] = useState<{ openedTotal: number; cards: CollectedCard[] } | null | undefined>(undefined)
  const state = useBoosterState()
  const [avatars, setAvatars] = useState<Avatars>({})
  const asked = useRef(new Set<string>())
  const [opened, setOpened] = useState<PulledCard[] | null>(null)
  // the cards this member shows on the profile (own collection only): the tick on a card
  const [featured, setFeaturedList] = useState<Set<string>>(new Set())
  // ?preview=ultra or ?preview=legendary shows the booster window with made-up cards (nothing is opened or saved): to look at the animations
  const [query] = useSearchParams()
  const preview = query.get('preview')
  useEffect(() => {
    if (preview !== 'ultra' && preview !== 'legendary') return
    const ids = [...(cards?.keys() ?? [])]
    if (ids.length < 3) return
    setOpened([
      { card_id: ids[0], rarity: 'epic' },
      { card_id: ids[1], rarity: 'ultra' },
      { card_id: ids[2], rarity: preview === 'legendary' ? 'legendary' : 'rare' },
    ])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, cards?.size])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [filter, setFilter] = useState<Rarity | 'all'>('all')
  const [showAll, setShowAll] = useState(false)
  // "Not collected yet": also show the cards of the members this collection is still missing (dimmed), after the collected ones
  const [showMissing, setShowMissing] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [grantTo, setGrantTo] = useState('')
  const [grantCount, setGrantCount] = useState(1)
  const [paidCount, setPaidCount] = useState(1)
  const [requests, setRequests] = useState<BoosterRequest[]>([])

  const reload = useCallback(async () => {
    if (!id) return
    setCollection(await fetchCollection(id))
    if (isOwn) await refreshBoosterState()
  }, [id, isOwn])
  useEffect(() => {
    setCollection(undefined)
    void reload()
  }, [reload])
  useEffect(() => {
    if (!isOwn || !id) return
    let alive = true
    void fetchFeatured(id).then((list) => alive && setFeaturedList(new Set(list.map((f) => `${f.card_id}|${f.rarity}`))))
    return () => {
      alive = false
    }
  }, [isOwn, id])
  async function toggleFeatured(c: CollectedCard) {
    const key = `${c.card_id}|${c.rarity}`
    const on = !featured.has(key)
    setMessage(null)
    const problem = await setFeatured(c.card_id, c.rarity, on)
    if (problem) {
      setMessage(problem === 'too_many' ? (de ? 'Du kannst höchstens 8 Karten im Profil zeigen.' : 'You can show at most 8 cards on your profile.') : de ? 'Das hat nicht geklappt. Versuch es gleich noch einmal.' : 'That did not work. Try again in a moment.')
      return
    }
    setFeaturedList((prev) => {
      const next = new Set(prev)
      if (on) next.add(key)
      else next.delete(key)
      return next
    })
  }
  useEffect(() => {
    const timer = window.setInterval(() => !isCalm() && setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  // admins: the "I paid" requests waiting for them
  const loadRequests = useCallback(async () => {
    if (isOwn && isAdmin) setRequests(await fetchBoosterRequests())
  }, [isOwn, isAdmin])
  useEffect(() => {
    void loadRequests()
  }, [loadRequests])
  // a new profile picture shows on the cards at once
  useEffect(() => {
    const on = () => {
      asked.current.clear()
      setAvatars({})
    }
    window.addEventListener(EXTRAS_CHANGED, on)
    return () => window.removeEventListener(EXTRAS_CHANGED, on)
  }, [])

  // the pictures of the members whose cards are shown (the collection and a booster that was just opened)
  // each member is asked for once: a member without a picture gets no entry in avatars and must not be asked for again and again
  const wanted = useMemo(() => [...new Set([...(collection?.cards ?? []).map((c) => c.card_id), ...(opened ?? []).map((c) => c.card_id), ...(showMissing ? [...(cards?.keys() ?? [])] : [])])].filter((x) => !avatars[x] && !asked.current.has(x)), [collection, opened, avatars, showMissing, cards])
  useEffect(() => {
    if (wanted.length === 0) return
    for (const x of wanted) asked.current.add(x)
    void fetchAvatars(wanted).then((a) => setAvatars((prev) => ({ ...prev, ...a })))
  }, [wanted])

  if (!profile) return <RegistrationGate />
  if (loading || !cards || collection === undefined) return <Spinner label={de ? 'Lade die Sammlung …' : 'Loading the collection …'} />
  const owner = id ? cards.get(id) : undefined

  async function open() {
    setBusy(true)
    setMessage(null)
    const r = await openBooster()
    setBusy(false)
    if (!r.ok) {
      setMessage(r.error === 'no_booster' ? (de ? 'Kein Booster mehr übrig.' : 'No booster left.') : de ? 'Das hat nicht geklappt. Versuch es gleich noch einmal.' : 'That did not work. Try again in a moment.')
      void reload()
      return
    }
    setBoosterState(r.state)
    window.dispatchEvent(new Event(QUESTS_CHANGED)) // the daily quest may be claimable now
    setOpened(r.cards)
  }
  async function paid() {
    setMessage(null)
    const problem = await requestBoosters(paidCount)
    setMessage(problem === 'already_open' ? (de ? 'Du hast schon eine offene Meldung. Ein Admin prüft sie.' : 'You already have an open note. An admin is checking it.') : problem ? (de ? 'Das hat nicht geklappt. Versuch es gleich noch einmal.' : 'That did not work. Try again in a moment.') : de ? 'Danke! Ein Admin prüft deine Zahlung und schreibt dir die Booster gut.' : 'Thanks! An admin checks your payment and credits the boosters.')
    await refreshBoosterState()
  }
  async function settle(r: BoosterRequest, action: 'grant' | 'reject') {
    setMessage(null)
    const problem = await handleBoosterRequest(r.id, action)
    setMessage(problem ? (de ? `Nicht erledigt (${problem}).` : `Not done (${problem}).`) : action === 'grant' ? (de ? `${r.count} Booster für ${r.name ?? r.openfront_id} gutgeschrieben.` : `Credited ${r.count} booster(s) to ${r.name ?? r.openfront_id}.`) : de ? 'Abgelehnt.' : 'Rejected.')
    await loadRequests()
  }
  async function grant() {
    setMessage(null)
    const problem = await grantBoosters(grantTo, grantCount)
    setMessage(problem ? (de ? `Nicht vergeben (${problem}).` : `Not granted (${problem}).`) : de ? `${grantCount} Booster vergeben.` : `${grantCount} booster(s) granted.`)
  }

  const all = collection?.cards ?? []
  const perRarity = Object.fromEntries(RARITIES.map((r) => [r, all.filter((c) => c.rarity === r).reduce((n, c) => n + c.n, 0)])) as Record<Rarity, number>
  const distinct = new Set(all.map((c) => c.card_id)).size
  // per rarity: how many different members' cards are collected (of all members that have a card), e.g. 7/104; the pulls with duplicates stay in `perRarity`
  const distinctPerRarity = Object.fromEntries(RARITIES.map((r) => [r, new Set(all.filter((c) => c.rarity === r && cards.has(c.card_id)).map((c) => c.card_id)).size])) as Record<Rarity, number>
  const list = all
    .filter((c) => filter === 'all' || c.rarity === filter)
    .filter((c) => cards.has(c.card_id))
    .sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity) || (cards.get(b.card_id)?.overall ?? 0) - (cards.get(a.card_id)?.overall ?? 0))
  // the members whose card is not in this collection yet (for the chosen rarity: not collected in that rarity), best card first
  const have = new Set(all.filter((c) => filter === 'all' || c.rarity === filter).map((c) => c.card_id))
  const missing = [...cards.values()].filter((c) => !have.has(c.publicId)).sort((a, b) => b.overall - a.overall)
  const tiles: { card: PlayerCardData; rarity: Rarity; n: number; missing: boolean }[] = [
    ...list.map((c) => ({ card: cards.get(c.card_id)!, rarity: c.rarity, n: c.n, missing: false })),
    ...(showMissing ? missing.map((card) => ({ card, rarity: filter === 'all' ? ('common' as Rarity) : filter, n: 0, missing: true })) : []),
  ]
  const shown = showAll ? tiles : tiles.slice(0, TILES_SHOWN)
  const canOpen = boostersReady(state) > 0

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      {opened && <PackReveal pulled={opened} cards={cards} avatars={avatars} de={de} onClose={() => { setOpened(null); void reload() }} />}
      <Link to={`/member/${id}`} className="text-sm text-slate-400 hover:text-white">
        ← {de ? 'Zum Profil' : 'To the profile'}
      </Link>
      <SectionHeading center eyebrow="Collector" title={isOwn ? (de ? 'Meine Sammlung' : 'My collection') : de ? `Sammlung von ${owner?.name ?? id}` : `${owner?.name ?? id}'s collection`} />

      {isOwn && (
        <div className="panel grid items-center gap-5 p-5 sm:grid-cols-[180px_minmax(0,1fr)]">
          <div className="mx-auto flex aspect-[3/4] w-36 flex-col items-center justify-center rounded-2xl border-2 border-gold/60 bg-gradient-to-br from-accent/60 via-base-800 to-gold/30 p-3 text-center shadow-xl sm:w-full">
            <img src="/logo.png" alt="" className="h-14 w-14" />
            <p className="mt-2 font-display text-lg font-bold tracking-widest text-gold-light">BOOSTER</p>
            <p className="text-[10px] uppercase tracking-wide text-slate-300">{de ? '3 Karten' : '3 cards'}</p>
          </div>
          <div className="space-y-3">
            <div className="space-y-1 text-sm">
              <p className={state?.freeAvailable ? 'font-semibold text-signal-green' : 'text-slate-300'}>
                {de ? 'Gratis-Booster des Tages: ' : 'Free booster of the day: '}
                {state?.freeAvailable ? (de ? 'bereit' : 'ready') : state?.nextFreeAt ? (de ? `wieder in ${countdown(state.nextFreeAt, now)}` : `back in ${countdown(state.nextFreeAt, now)}`) : '…'}
              </p>
              <p className="text-slate-300">
                {de ? 'Weitere Booster: ' : 'More boosters: '}
                <span className="font-bold text-white">{state?.extra ?? 0}</span>
              </p>
              <p className="text-xs text-slate-500">{de ? `Bisher geöffnet: ${collection?.openedTotal ?? 0}.` : `Opened so far: ${collection?.openedTotal ?? 0}.`}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => void open()} disabled={busy || !canOpen} className={`btn-accent !px-7 text-sm disabled:opacity-50 ${canOpen && !busy ? 'glow-ready' : ''}`}>
                {busy ? '…' : de ? 'Booster öffnen' : 'Open a booster'}
              </button>
              <a
                href={`${DONATE_URL}/1EUR`}
                target="_blank"
                rel="noopener noreferrer"
                title={de ? 'Öffnet PayPal: 1 € pro Booster, die Anleitung steht weiter unten' : 'Opens PayPal: 1 € per booster, the steps are below'}
                className="btn-gold !px-7 text-sm"
              >
                {de ? 'Booster kaufen' : 'Buy a booster'} ↗
              </a>
            </div>
            {message && <p className="text-sm text-slate-300">{message}</p>}
            <p className="text-xs text-slate-500">{de ? 'Die tägliche Quest „Booster-Zeit“ gibt XP, wenn du einen Booster öffnest.' : 'The daily quest "Booster Time" gives XP when you open a booster.'}</p>
            <div className="rounded-xl border border-base-600 bg-base-850/60 p-3 text-xs text-slate-400">
              <p className="mb-2 font-semibold text-slate-200">{de ? 'Mehr Booster: 1 € pro Booster' : 'More boosters: 1 € each'}</p>
              <p className="mb-2">
                {de
                  ? `Bezahle mit PayPal (wie bei den Spenden) und schreib in die Nachricht „Booster“ und deinen Namen (${profile.in_game_name}, ${profile.openfront_id}). Ein Admin schreibt dir die Booster gut, sobald die Zahlung da ist. Das kann etwas dauern.`
                  : `Pay with PayPal (like the donations) and write "Booster" and your name (${profile.in_game_name}, ${profile.openfront_id}) in the note. An admin credits the boosters as soon as the payment has arrived. That can take a while.`}
              </p>
              <a href={`${DONATE_URL}/1EUR`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-base-600 bg-base-800 px-3 py-1.5 font-semibold text-slate-200 transition-colors hover:border-accent hover:text-white">
                {de ? 'Über PayPal bezahlen (1 €)' : 'Pay with PayPal (1 €)'} ↗
              </a>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-base-700 pt-3">
                {state?.pendingRequest ? (
                  <p className="text-slate-300">{de ? `Deine Zahlung für ${state.pendingRequest} Booster wird geprüft.` : `Your payment for ${state.pendingRequest} booster(s) is being checked.`}</p>
                ) : (
                  <>
                    <span className="text-slate-300">{de ? 'Schon bezahlt?' : 'Already paid?'}</span>
                    <select value={paidCount} onChange={(e) => setPaidCount(Number(e.target.value))} className="rounded-lg border border-base-600 bg-base-800 px-2 py-1.5 text-white" aria-label={de ? 'Anzahl der Booster' : 'Number of boosters'}>
                      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? 'Booster' : 'Booster'}
                        </option>
                      ))}
                    </select>
                    <button type="button" onClick={() => void paid()} className="rounded-lg border border-base-600 bg-base-800 px-3 py-1.5 font-semibold text-slate-200 transition-colors hover:border-accent hover:text-white">
                      {de ? 'Ich habe bezahlt' : 'I paid'}
                    </button>
                  </>
                )}
              </div>
              <p className="mt-2 text-[11px] text-slate-500">{de ? 'Die Karten sind rein zum Sammeln, sie haben keinen Geldwert und lassen sich nicht verkaufen. Der Inhalt eines Boosters ist Zufall.' : 'The cards are only for collecting, they have no cash value and cannot be sold. What is in a booster is random.'}</p>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-300">
            {de ? `${distinct} von ${cards.size} Mitgliedern gesammelt` : `${distinct} of ${cards.size} members collected`}
            <span className="ml-2 text-xs text-slate-500">· {all.reduce((n, c) => n + c.n, 0)} {de ? 'Karten' : 'cards'}</span>
          </p>
          <Link to={`/card/${id}`} className="text-sm font-semibold text-accent-light hover:text-accent">
            {de ? 'Eigene Karte ansehen →' : 'See the own card →'}
          </Link>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <button type="button" onClick={() => { setFilter('all'); setShowAll(false) }} className={`rounded-full border px-3 py-1 ${filter === 'all' ? 'border-gold bg-gold/15 text-gold-light' : 'border-base-600 text-slate-400 hover:text-white'}`}>
            {de ? 'Alle' : 'All'}
          </button>
          {RARITIES.map((r) => (
            <button key={r} type="button" onClick={() => { setFilter(r); setShowAll(false) }} className={`rounded-full border px-3 py-1 ${filter === r ? `${RARITY_INFO[r].border} bg-base-800 ${RARITY_INFO[r].text}` : 'border-base-600 text-slate-400 hover:text-white'}`}>
              {rarityName(r, de)}{' '}
              <span className="tabular-nums" title={de ? `${distinctPerRarity[r]} verschiedene von ${cards.size} Mitgliedern, ${perRarity[r]} Karten insgesamt (mit Doppelten)` : `${distinctPerRarity[r]} different of ${cards.size} members, ${perRarity[r]} cards in total (with duplicates)`}>
                {distinctPerRarity[r]}/{cards.size}
              </span>
            </button>
          ))}
          <button type="button" onClick={() => { setShowMissing((v) => !v); setShowAll(false) }} aria-pressed={showMissing} className={`ml-auto rounded-full border px-3 py-1 ${showMissing ? 'border-accent bg-accent/15 text-accent-light' : 'border-base-600 text-slate-400 hover:text-white'}`}>
            {showMissing ? (de ? 'Nicht gesammelte ausblenden' : 'Hide not collected') : de ? `Nicht gesammelte zeigen (${missing.length})` : `Show not collected (${missing.length})`}
          </button>
        </div>
        {all.length === 0 && !showMissing ? (
          <p className="panel px-5 py-10 text-center text-sm text-slate-500">{isOwn ? (de ? 'Noch keine Karten. Öffne deinen ersten Booster!' : 'No cards yet. Open your first booster!') : de ? 'Noch keine Karten gesammelt.' : 'No cards collected yet.'}</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {shown.map((c) => {
                const card = c.card
                if (c.missing)
                  return (
                    <div key={`missing-${card.publicId}-${c.rarity}`} className="relative" title={de ? 'Noch nicht gesammelt' : 'Not collected yet'}>
                      <div className="relative rounded-xl opacity-40 grayscale">
                        <CardCanvas card={card} look={RARITY_LOOK[c.rarity]} label={filter === 'all' ? undefined : rarityName(c.rarity, false).toUpperCase()} scale={0.55} avatar={avatars[card.publicId]} className="w-full rounded-xl" />
                      </div>
                      <span className="absolute inset-x-0 bottom-2 text-center text-[10px] font-bold uppercase tracking-wide text-slate-300">{de ? 'Fehlt noch' : 'Missing'}</span>
                    </div>
                  )
                return (
                  <div key={`${card.publicId}-${c.rarity}`} className={`relative ${c.rarity === 'ultra' ? 'reveal-ultra' : c.rarity === 'legendary' ? 'reveal-legendary' : ''}`}>
                    <div className="reveal-card relative rounded-xl">
                      <CardCanvas card={card} look={RARITY_LOOK[c.rarity]} label={rarityName(c.rarity, false).toUpperCase()} scale={0.55} avatar={avatars[card.publicId]} className="w-full rounded-xl drop-shadow-[0_6px_14px_rgba(0,0,0,0.5)]" />
                      {(c.rarity === 'ultra' || c.rarity === 'legendary') && (
                        <span className="reveal-fx" style={{ borderRadius: '0.75rem' }} aria-hidden>
                          <span className="reveal-shine" />
                          <span className="reveal-glint" />
                        </span>
                      )}
                    </div>
                    {c.n > 1 && <span className="absolute right-1.5 top-1.5 rounded-full bg-base-950/85 px-2 py-0.5 text-xs font-bold text-white">×{c.n}</span>}
                    {isOwn && (
                      <button
                        type="button"
                        onClick={() => void toggleFeatured({ card_id: card.publicId, rarity: c.rarity, n: c.n, last: "" })}
                        aria-pressed={featured.has(`${card.publicId}|${c.rarity}`)}
                        title={featured.has(`${card.publicId}|${c.rarity}`) ? (de ? 'Aus dem Profil entfernen' : 'Remove from your profile') : de ? 'Im Profil zeigen' : 'Show on your profile'}
                        className={`absolute bottom-1.5 left-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 text-sm font-bold transition-colors ${featured.has(`${card.publicId}|${c.rarity}`) ? 'border-gold bg-gold text-base-950' : 'border-slate-400 bg-base-950/80 text-transparent hover:border-gold hover:text-gold-light'}`}
                      >
                        ✓
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
            {tiles.length > TILES_SHOWN && (
              <div className="flex justify-center">
                <button type="button" onClick={() => setShowAll((v) => !v)} className="btn-ghost text-sm">
                  {showAll ? (de ? 'Weniger anzeigen' : 'Show less') : de ? `Alle ${tiles.length} anzeigen` : `Show all ${tiles.length}`}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <div className="panel p-4 text-xs text-slate-400 sm:p-5">
        <p className="mb-2 font-semibold uppercase tracking-wide text-slate-300">{de ? 'Wie oft kommt was vor' : 'How common each one is'}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {RARITIES.map((r) => (
            <span key={r}>
              <span className={`font-bold ${RARITY_INFO[r].text}`}>{rarityName(r, de)}</span> {RARITY_INFO[r].chance} %
            </span>
          ))}
        </div>
        <p className="mt-2">{de ? 'Jedes Mitglied hat eine eigene Karte, die sich mit seinen Werten ändert. Neue Mitglieder sind sofort in den Boostern.' : 'Every member has their own card that changes with their stats. New members are in the boosters at once.'}</p>
      </div>

      {isOwn && isAdmin && (
        <div className="panel space-y-3 p-4 sm:p-5">
          <h3 className="font-display text-lg font-bold text-white">{de ? 'Admin: Booster vergeben' : 'Admin: grant boosters'}</h3>
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{de ? 'Gekauft (Zahlung zuerst in PayPal prüfen)' : 'Bought (check the payment in PayPal first)'}</p>
            {requests.length === 0 ? (
              <p className="text-sm text-slate-500">{de ? 'Keine offenen Meldungen.' : 'No open notes.'}</p>
            ) : (
              <ul className="divide-y divide-base-700/60 rounded-lg border border-base-700">
                {requests.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold text-white">{cleanDisplayName(r.name ?? r.openfront_id)}</span>
                      <span className="ml-2 font-mono text-[10px] text-slate-500">{r.openfront_id}</span>
                      <span className="ml-2 text-xs text-slate-500">{new Date(r.created_at).toLocaleString(de ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                    </span>
                    <span className="font-display text-base font-bold text-gold-light">{r.count} Booster</span>
                    <button type="button" onClick={() => void settle(r, 'grant')} className="btn-accent !px-3 !py-1 text-xs">
                      {de ? 'Vergeben' : 'Credit'}
                    </button>
                    <button type="button" onClick={() => void settle(r, 'reject')} className="rounded-lg border border-base-600 px-3 py-1 text-xs font-semibold text-slate-300 hover:border-signal-red hover:text-signal-red">
                      {de ? 'Ablehnen' : 'Reject'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{de ? 'Von Hand vergeben' : 'Grant by hand'}</p>
          <div className="flex flex-wrap items-center gap-2">
            <select value={grantTo} onChange={(e) => setGrantTo(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-base-600 bg-base-800 px-3 py-2 text-sm text-white">
              <option value="">{de ? 'Mitglied wählen …' : 'Choose a member …'}</option>
              {[...cards.values()].sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
                <option key={c.publicId} value={c.publicId}>
                  {c.name}
                </option>
              ))}
            </select>
            <input type="number" min={1} max={50} value={grantCount} onChange={(e) => setGrantCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} className="w-20 rounded-lg border border-base-600 bg-base-800 px-3 py-2 text-sm text-white" aria-label={de ? 'Anzahl' : 'Count'} />
            <button type="button" onClick={() => void grant()} disabled={!grantTo} className="btn-accent !px-5 !py-2 text-sm disabled:opacity-50">
              {de ? 'Vergeben' : 'Grant'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
