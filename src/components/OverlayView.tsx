// What the stream overlay draws (also the live preview of /overlay). Plain fixed sizes: OBS scales it with `zoom`.
import type { ReactNode } from 'react'
import ClassicOverlay from './ClassicOverlay'
import { MODE_LABEL, summarize, tierIcon, type Mode, type OverlayData, type OverlayOptions } from '../lib/overlay'
import { cleanDisplayName } from '../lib/displayName'

const fmtDelta = (d: number) => `${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)}`
const deltaColor = (d: number) => (d > 0 ? 'text-emerald-400' : d < 0 ? 'text-rose-400' : 'text-slate-400')

const TEXT = {
  de: { today: 'Heute', stream: 'Stream', wr: 'Siegquote', goal: 'Ziel', left: 'noch', done: 'erreicht', unranked: 'nicht in Top 100', norating: 'noch ohne Rang', w: 'S', l: 'N' },
  en: { today: 'Today', stream: 'Stream', wr: 'Win rate', goal: 'Goal', left: 'to go', done: 'reached', unranked: 'not in top 100', norating: 'unrated', w: 'W', l: 'L' },
  fr: { today: 'Aujourd’hui', stream: 'Live', wr: 'Victoires', goal: 'Objectif', left: 'restants', done: 'atteint', unranked: 'hors top 100', norating: 'sans rang', w: 'V', l: 'D' },
}

export default function OverlayView({ data, options: o }: { data: OverlayData; options: OverlayOptions }) {
  return o.style === 'classic' ? <ClassicOverlay data={data} options={o} /> : <PanelOverlay data={data} options={o} />
}

function PanelOverlay({ data, options: o }: { data: OverlayData; options: OverlayOptions }) {
  const t = TEXT[o.lang]
  const s = summarize(data, o)
  const name = o.name || cleanDisplayName(data.name)
  const period = o.period === 'today' ? t.today : t.stream
  const panel = { backgroundColor: `rgba(14, 11, 24, ${o.opacity / 100})`, borderColor: `rgba(139, 92, 246, ${Math.min(1, o.opacity / 100) * 0.55})`, zoom: o.zoom }

  const record = (wins: number, losses: number, size: string) => (
    <span className={`whitespace-nowrap font-body font-extrabold tabular-nums ${size}`}>
      <span className={wins ? 'text-emerald-400' : 'text-slate-500'}>{wins}{t.w}</span>
      <span className="text-slate-500"> – </span>
      <span className={losses ? 'text-rose-400' : 'text-slate-500'}>{losses}{t.l}</span>
    </span>
  )

  // Every result says which mode it was: green = won, red = lost.
  const results = s.last.length > 0 && (
    <div className="flex justify-center gap-[3px]">
      {s.last.map((g, i) => (
        <span key={i} className={`flex h-[18px] w-[30px] items-center justify-center rounded-[4px] text-[9px] font-extrabold leading-none text-white ${g.won ? 'bg-emerald-600' : 'bg-rose-600'}`}>
          {/* a lost free-for-all shows the place instead */}
          {g.place != null ? `#${g.place}` : MODE_LABEL[g.ladder]}
        </span>
      ))}
    </div>
  )

  const delta = (m: Mode) => m !== 'team' && data.delta[m] != null && <span className={`text-sm font-semibold tabular-nums ${deltaColor(data.delta[m]!)}`}>{fmtDelta(data.delta[m]!)}</span>

  /** Rating, place and change of a mode (team games have no rating of their own). */
  const rating = (m: Mode, size: string) => {
    if (m === 'team') return null
    if (m === 'ffa') {
      const f = data.ffa
      const icon = f && tierIcon(f.tier)
      return f ? (
        <>
          {icon && <img src={icon} alt="" className="h-7 w-7 self-center" />}
          <span className={`font-display font-bold tabular-nums text-white ${size}`}>{f.rating}</span>
          {f.tier && <span className="text-xs font-semibold text-slate-300">{f.tier}</span>}
          {f.rank != null && <span className="text-sm tabular-nums text-amber-300">#{f.rank}</span>}
          {delta(m)}
        </>
      ) : (
        <span className="text-sm text-slate-400">{t.norating}</span>
      )
    }
    const p = data.ladders[m]
    return p ? (
      <>
        <span className={`font-display font-bold tabular-nums text-white ${size}`}>{p.elo}</span>
        <span className="text-sm tabular-nums text-amber-300">#{p.rank}</span>
        {delta(m)}
      </>
    ) : (
      <span className="text-sm text-slate-400">{t.unranked}</span>
    )
  }

  const goal = (m: Mode) => {
    if (m === 'team') return null
    const target = o.goal[m]
    const now = m === 'ffa' ? data.ffa?.rating : data.ladders[m]?.elo
    if (!target || !now) return null
    return (
      <div className="mb-1">
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-violet-400" style={{ width: `${Math.min(100, Math.round((now / target) * 100))}%` }} />
        </div>
        <p className="mt-0.5 text-[11px] text-slate-400">
          {t.goal} {target} · {now >= target ? t.done : `${t.left} ${target - now}`}
        </p>
      </div>
    )
  }

  /** One line per mode: what it is, the rating, and today's wins and losses in it. */
  const modeRows = o.modes.map((m) => (
    <div key={m}>
      <div className="flex min-h-[28px] items-center justify-between gap-5 whitespace-nowrap">
        <div className="flex items-baseline gap-2">
          <span className="w-10 text-xs font-bold text-violet-300">{MODE_LABEL[m]}</span>
          {rating(m, 'text-xl')}
        </div>
        {record(s.byMode[m].wins, s.byMode[m].losses, 'text-sm')}
      </div>
      {goal(m)}
    </div>
  ))

  const total = (
    <div className="flex items-baseline justify-center gap-3 whitespace-nowrap">
      <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">{period}</span>
      {record(s.wins, s.losses, 'text-2xl')}
      {s.winRate != null && <span className="text-[11px] text-slate-400">{t.wr} {s.winRate}%</span>}
    </div>
  )

  // the site's address sits under every style, inside the panel so it stays readable over the game
  const panelWith = (className: string, children: ReactNode) => (
    <div className={`inline-block border text-slate-100 ${className}`} style={panel}>
      {children}
      <p className="mt-1 text-center text-[11px] font-semibold tracking-[0.18em] text-violet-300/90">cynclan.com</p>
    </div>
  )

  if (o.style === 'banner') {
    return panelWith(
      'rounded-xl px-4 py-2',
      <div className="flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-4 whitespace-nowrap">
          <span className="font-display text-lg font-bold text-white">{name}</span>
          {o.modes.map((m) => (
            <span key={m} className="flex items-baseline gap-1.5">
              <span className="text-xs font-bold text-violet-300">{MODE_LABEL[m]}</span>
              {rating(m, 'text-lg')}
              {record(s.byMode[m].wins, s.byMode[m].losses, 'text-xs')}
            </span>
          ))}
          {record(s.wins, s.losses, 'text-lg')}
        </div>
        {results}
      </div>,
    )
  }

  if (o.style === 'session') {
    return panelWith(
      'rounded-xl px-5 py-3',
      <div className="flex flex-col items-center gap-1.5">
        {total}
        <div className="flex gap-4">
          {o.modes.map((m) => (
            <span key={m} className="flex flex-col items-center">
              <span className="text-xs font-bold text-violet-300">{MODE_LABEL[m]}</span>
              {record(s.byMode[m].wins, s.byMode[m].losses, 'text-sm')}
              {delta(m)}
            </span>
          ))}
        </div>
        {results}
      </div>,
    )
  }

  const compact = o.style === 'compact'
  return panelWith(
    compact ? 'rounded-xl px-3 py-2' : 'rounded-2xl px-5 py-3',
    <div className="flex flex-col gap-1.5">
      <p className={`font-display font-bold leading-tight text-white ${compact ? 'text-base' : 'text-lg'}`}>
        {name}
      </p>
      <div className="flex flex-col">{modeRows}</div>
      {!compact && <div className="border-t border-white/10 pt-1.5">{total}</div>}
      {results}
    </div>,
  )
}
