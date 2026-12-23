// The "classic" stream overlay: the player's picture in a rank frame, a panel that swipes between the win rate, today's
// ranks and the last season, and under it the last games as map tiles. Colours and fonts are those of the site. Sizes
// are for 1x; it is drawn twice as large so it is readable on a stream. Every part can be switched off.
import { useEffect, useState, type ReactNode } from 'react'
import { MODE_LABEL, crestImage, mapThumbnail, rankedTotals, seasonName, summarize, tierIcon, type Frame, type Ladder, type OverlayData, type OverlayOptions, type Part } from '../lib/overlay'
import { cleanDisplayName } from '../lib/displayName'

const TEXT = {
  de: { daily: 'Tagesbilanz', stream: 'Stream-Bilanz', games: 'Spiele', total: 'gesamt', rank: 'Platz', wins: 'Siege', unranked: 'ohne Platz', unrated: 'ohne Rang', w: 'S', l: 'N' },
  en: { daily: 'Daily Score', stream: 'Stream Score', games: 'Games', total: 'all time', rank: 'Rank', wins: 'Wins', unranked: 'unranked', unrated: 'unrated', w: 'W', l: 'L' },
  fr: { daily: 'Score du jour', stream: 'Score du live', games: 'Parties', total: 'au total', rank: 'Rang', wins: 'Victoires', unranked: 'non classé', unrated: 'sans rang', w: 'V', l: 'D' },
}

/** The picture behind a rank frame (one image per FFA tier, with a see-through hole for the picture). */
function Crest({ picture, initial, tier, frame }: { picture: string | null; initial: string; tier: string | null; frame: Frame }) {
  const [broken, setBroken] = useState(false)
  return (
    <div className="relative h-[116px] w-[116px]">
      <div className="absolute left-[22px] top-[20px] flex h-[72px] w-[72px] items-center justify-center overflow-hidden rounded-full bg-base-800 font-display text-2xl font-bold text-white">
        {picture && !broken ? <img src={picture} alt="" onError={() => setBroken(true)} className="h-full w-full object-cover" /> : initial}
      </div>
      <img src={crestImage(tier, frame)} alt="" className="absolute inset-0 h-full w-full" />
    </div>
  )
}

const percent = (wins: number, losses: number) => (wins + losses ? Math.round((wins / (wins + losses)) * 100) : null)

export default function ClassicOverlay({ data, options: o }: { data: OverlayData; options: OverlayOptions }) {
  const s = summarize(data, o)
  const t = TEXT[o.lang]
  const name = o.name || cleanDisplayName(data.name)
  const on = (part: Part) => !o.hide.includes(part)

  // the ranked queues shown (both when only other modes are chosen)
  const chosen = o.modes.filter((m): m is Ladder => m === '1v1' || m === '2v2')
  const ladders: Ladder[] = chosen.length ? chosen : ['1v1', '2v2']
  const record = rankedTotals(data, ladders)
  const rate = percent(record.wins, record.losses)

  const title = <p className="truncate font-display text-[17px] font-bold leading-none text-white">{name}</p>

  const winRatePage = (
    <>
      {title}
      <div className="h-[7px] w-[170px] overflow-hidden rounded-full bg-base-700">
        <div className="h-full rounded-full bg-gradient-to-r from-accent-dark to-accent-light" style={{ width: `${rate ?? 0}%` }} />
      </div>
      <p className="flex gap-4 whitespace-nowrap text-[13px] font-bold leading-none text-white">
        <span>{rate ?? 0}% Winrate</span>
        <span>
          {record.wins + record.losses} {t.games}
          {record.allTime && <span className="ml-1 font-medium text-slate-500">{t.total}</span>}
        </span>
      </p>
    </>
  )

  const rankColumn = (label: string, value: ReactNode, sub: ReactNode) => (
    <div key={label} className="flex flex-col items-start gap-[3px] leading-none">
      <span className="text-[10px] font-bold text-accent-light">{label}</span>
      <span className="flex h-[17px] items-center gap-0.5 text-[16px] font-extrabold text-white">{value}</span>
      <span className="whitespace-nowrap text-[10px] font-semibold text-gold">{sub}</span>
    </div>
  )

  const ffaIcon = tierIcon(data.ffa?.tier ?? null)
  const rankedModes = o.modes.filter((m) => m !== 'team')
  const ranksPage = (
    <>
      {title}
      <div className="flex gap-3.5">
        {rankedModes.map((m) =>
          m === 'ffa'
            ? rankColumn(
                'FFA',
                data.ffa ? (
                  <>
                    {ffaIcon && <img src={ffaIcon} alt="" className="h-[18px] w-[18px]" />}
                    {data.ffa.rating}
                  </>
                ) : (
                  '–'
                ),
                data.ffa?.tier ?? t.unrated,
              )
            : rankColumn(`${m} ELO`, data.ladders[m]?.elo ?? '–', data.ladders[m] ? `#${data.ladders[m]!.rank}` : t.unranked),
        )}
      </div>
    </>
  )

  const score = on('score') && (
    <div className="flex h-full w-full flex-col items-center justify-center">
      <span className="whitespace-nowrap text-[21px] font-extrabold leading-none text-white">
        {s.wins}
        {t.w}-{s.losses}
        {t.l}
      </span>
      <span className="mt-1.5 whitespace-nowrap text-[11px] font-semibold leading-none text-slate-400">{o.period === 'today' ? t.daily : t.stream}</span>
    </div>
  )

  // the win rate and rank pages share the panel with the score
  const withScore = (content: ReactNode) => (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-[7px] px-3">{content}</div>
      {score && <div className="w-[108px] shrink-0 border-l border-base-600">{score}</div>}
    </div>
  )

  const last = data.lastSeason
  const seasonRows = last ? ladders.filter((l) => last.ladders[l]) : []
  const columns = 'grid grid-cols-[46px_52px_56px_80px_1fr] items-center'
  const seasonPage = last && seasonRows.length > 0 && (
    <div className="flex h-full flex-col justify-center gap-[5px] px-3">
      <div className="flex items-baseline justify-between gap-2 leading-none">
        <span className="font-display text-[14px] font-bold text-gold">{seasonName(last.number, o.lang)}</span>
        <span className="truncate text-[11px] font-semibold text-slate-400">{name}</span>
      </div>
      <div className={`${columns} text-[9px] font-bold uppercase leading-none text-accent-light`}>
        <span />
        <span>{t.rank}</span>
        <span>Elo</span>
        <span>{t.wins}</span>
        <span>Winrate</span>
      </div>
      {seasonRows.map((l) => {
        const r = last.ladders[l]!
        const known = r.wins != null && r.losses != null
        const p = known ? percent(r.wins!, r.losses!) : null
        return (
          <div key={l} className={`${columns} text-[13px] font-bold leading-none text-white`}>
            <span className="text-slate-400">{l}</span>
            <span className={r.rank === 1 ? 'text-gold-light' : ''}>{r.rank != null ? `#${r.rank}` : '–'}</span>
            <span>{r.rating ?? '–'}</span>
            <span>{known ? `${r.wins}${t.w}-${r.losses}${t.l}` : '–'}</span>
            <span>{p != null ? `${p}%` : '–'}</span>
          </div>
        )
      })}
    </div>
  )

  const pages = [on('winrate') && withScore(winRatePage), on('ranks') && rankedModes.length > 0 && withScore(ranksPage), on('season') && seasonPage].filter(Boolean) as ReactNode[]
  // with every page switched off the score still has its place
  if (!pages.length && score) pages.push(score)

  const [page, setPage] = useState(0)
  const count = o.rotate > 0 ? pages.length : 1
  useEffect(() => {
    if (count < 2) return
    const timer = setInterval(() => setPage((p) => p + 1), o.rotate * 1000)
    return () => clearInterval(timer)
  }, [count, o.rotate])
  const current = count < 2 ? 0 : page % count

  const crest = on('picture')
  const tiles = on('games') && s.last.length > 0
  const brand = (
    <span className="whitespace-nowrap text-[14px] font-extrabold italic leading-none text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
      cyn<span className="ml-px rounded-[3px] bg-gold px-[3px] text-base-950 [text-shadow:none]">clan.com</span>
    </span>
  )

  const tileRow = tiles && (
    <div className="flex gap-[3px]">
      {/* ten tiles are as many as fit under the panel */}
      {s.last.slice(-10).map((g, i) => (
        <div key={i} className="flex w-[29px] flex-col items-center gap-[2px]">
          <div className={`relative h-[29px] w-[29px] overflow-hidden rounded-[6px] border-2 bg-base-800 ${g.won ? 'border-signal-green' : 'border-signal-red'}`}>
            {g.place != null && (
              <span className="absolute inset-0 z-10 flex items-center justify-center bg-base-950/65 text-[11px] font-extrabold leading-none text-white">#{g.place}</span>
            )}
            {g.map && <img src={mapThumbnail(g.map)} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} className="h-full w-full object-cover" />}
          </div>
          <span className={`w-full rounded-[3px] py-[2px] text-center text-[9px] font-bold leading-none text-white ${g.won ? 'bg-base-700' : 'bg-[#6b2233]'}`}>{MODE_LABEL[g.ladder]}</span>
        </div>
      ))}
    </div>
  )

  const panel = pages.length > 0 && (
    <div
      className="relative h-[82px] w-[326px] overflow-hidden rounded-[10px] border border-base-600"
      style={{ backgroundColor: `rgba(12, 10, 23, ${o.opacity / 100})` }}
    >
      <div className="flex h-full transition-transform duration-700 ease-in-out" style={{ transform: `translateX(-${current * 100}%)` }}>
        {pages.map((content, i) => (
          <div key={i} className="h-full w-full shrink-0">
            {content}
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <div className="inline-flex items-start font-body tabular-nums" style={{ zoom: o.zoom * 2 }}>
      {crest && (
        <div className="relative z-10 -mr-[10px] flex w-[116px] flex-col items-center gap-[2px]">
          <Crest picture={o.pic || data.avatar} initial={name.slice(0, 1).toUpperCase()} tier={data.ffa?.tier ?? null} frame={o.frame} />
          {brand}
        </div>
      )}
      <div className={`flex flex-col gap-[8px] pt-[16px] ${crest ? '' : 'items-center'}`}>
        {panel}
        {tileRow && <div className={crest ? 'pl-[8px]' : ''}>{tileRow}</div>}
        {!crest && brand}
      </div>
    </div>
  )
}
