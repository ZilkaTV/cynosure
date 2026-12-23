// What the stream overlay draws (also the live preview of /overlay). Plain fixed sizes: OBS scales it with `zoom`.
import type { ReactNode } from 'react'
import { summarize, type Ladder, type OverlayData, type OverlayOptions } from '../lib/overlay'
import { cleanDisplayName } from '../lib/displayName'

const fmtDelta = (d: number) => `${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)}`
const deltaColor = (d: number) => (d > 0 ? 'text-emerald-400' : d < 0 ? 'text-rose-400' : 'text-slate-400')

const TEXT = {
  de: { today: 'Heute', stream: 'Stream', wr: 'Siegquote', goal: 'Ziel', left: 'noch', done: 'erreicht', unranked: 'nicht in Top 100' },
  en: { today: 'Today', stream: 'Stream', wr: 'Win rate', goal: 'Goal', left: 'to go', done: 'reached', unranked: 'not in top 100' },
}

export default function OverlayView({ data, options: o }: { data: OverlayData; options: OverlayOptions }) {
  const t = TEXT[o.lang]
  const s = summarize(data, o)
  const name = o.name || cleanDisplayName(data.name)
  const period = o.period === 'today' ? t.today : t.stream
  const panel = { backgroundColor: `rgba(14, 11, 24, ${o.opacity / 100})`, borderColor: `rgba(139, 92, 246, ${Math.min(1, o.opacity / 100) * 0.55})`, zoom: o.zoom }

  const record = (size: string) => (
    <span className={`font-display font-bold tabular-nums ${size}`}>
      <span className="text-emerald-400">{s.wins}{o.lang === 'de' ? 'S' : 'W'}</span>
      <span className="text-slate-500"> – </span>
      <span className="text-rose-400">{s.losses}{o.lang === 'de' ? 'N' : 'L'}</span>
    </span>
  )

  const squares = s.last.length > 0 && (
    <div className="flex gap-1">
      {s.last.map((g, i) => (
        <span key={i} className={`h-3.5 w-3.5 rounded-[3px] ${g.won ? 'bg-emerald-500' : 'bg-rose-500'}`} />
      ))}
    </div>
  )

  const delta = (l: Ladder) => data.delta[l] != null && <span className={`text-sm font-semibold tabular-nums ${deltaColor(data.delta[l]!)}`}>{fmtDelta(data.delta[l]!)}</span>

  const goal = (l: Ladder) => {
    const target = o.goal[l]
    const elo = data.ladders[l]?.elo
    if (!target || !elo) return null
    return (
      <div className="mt-1">
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-violet-400" style={{ width: `${Math.min(100, Math.round((elo / target) * 100))}%` }} />
        </div>
        <p className="mt-0.5 text-[11px] text-slate-400">
          {t.goal} {target} · {elo >= target ? t.done : `${t.left} ${target - elo}`}
        </p>
      </div>
    )
  }

  const ladder = (l: Ladder) => {
    const p = data.ladders[l]
    return (
      <div key={l}>
        <div className="flex items-baseline gap-2 whitespace-nowrap">
          <span className="w-8 text-xs font-bold text-violet-300">{l}</span>
          {p ? (
            <>
              <span className="font-display text-xl font-bold tabular-nums text-white">{p.elo}</span>
              <span className="text-sm tabular-nums text-amber-300">#{p.rank}</span>
              {delta(l)}
            </>
          ) : (
            <span className="text-sm text-slate-400">{t.unranked}</span>
          )}
        </div>
        {goal(l)}
      </div>
    )
  }

  // the site's address sits under every style, inside the panel so it stays readable over the game
  const panelWith = (className: string, children: ReactNode) => (
    <div className={`border text-slate-100 ${className}`} style={panel}>
      {children}
      <p className="mt-1 text-center text-[11px] font-semibold tracking-[0.18em] text-violet-300/90">cynclan.com</p>
    </div>
  )

  if (o.style === 'banner') {
    return panelWith(
      'inline-block rounded-xl px-4 py-2',
      <div className="flex items-center gap-4 whitespace-nowrap">
        <span className="font-display text-lg font-bold text-white">{name}</span>
        {o.ladders.map((l) => (
          <span key={l} className="flex items-baseline gap-1.5">
            <span className="text-xs font-bold text-violet-300">{l}</span>
            <span className="font-display text-lg font-bold tabular-nums">{data.ladders[l]?.elo ?? '–'}</span>
            {data.ladders[l] && <span className="text-xs tabular-nums text-amber-300">#{data.ladders[l]!.rank}</span>}
            {delta(l)}
          </span>
        ))}
        {record('text-lg')}
        {squares}
      </div>,
    )
  }

  if (o.style === 'session') {
    return panelWith(
      'inline-block rounded-xl px-5 py-3',
      <div className="flex flex-col items-center gap-1">
        <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">{period}</span>
        {record('text-3xl')}
        {s.winRate != null && <span className="text-xs text-slate-400">{t.wr} {s.winRate}%</span>}
        <div className="flex gap-3">
          {o.ladders.map((l) => data.delta[l] != null && (
            <span key={l} className="flex items-baseline gap-1">
              <span className="text-xs font-bold text-violet-300">{l}</span>
              {delta(l)}
            </span>
          ))}
        </div>
        {squares}
      </div>,
    )
  }

  if (o.style === 'compact') {
    return panelWith(
      'inline-block min-w-[190px] rounded-xl px-4 py-3',
      <div className="flex flex-col gap-1.5">
        <span className="font-display text-base font-bold text-white">{name}</span>
        {o.ladders.map(ladder)}
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-xs text-slate-400">{period}</span>
          {record('text-base')}
        </div>
        {squares}
      </div>,
    )
  }

  return panelWith(
    'inline-block rounded-2xl px-5 py-3',
    <>
      <div className="flex items-stretch gap-5">
        <div className="flex flex-col justify-center gap-1">
          <p className="font-display text-lg font-bold leading-tight text-white">
            <span className="mr-1.5 text-violet-300">[CYN]</span>
            {name}
          </p>
          {o.ladders.map(ladder)}
        </div>
        <div className="flex flex-col items-center justify-center border-l border-white/10 pl-5">
          <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">{period}</span>
          {record('text-2xl')}
          {s.winRate != null && <span className="text-[11px] text-slate-400">{t.wr} {s.winRate}%</span>}
        </div>
      </div>
      {squares && <div className="mt-2 flex justify-center">{squares}</div>}
    </>,
  )
}
