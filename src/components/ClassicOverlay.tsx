// The "classic" stream overlay: rank crest with the member's Discord picture, a panel that swipes between the win rate,
// today's ranks and the last season, and under it the last games as map tiles. Sizes are for 1x; it is drawn twice as
// large so it is readable on a stream.
import { useEffect, useState, type ReactNode } from 'react'
import { MODE_LABEL, mapThumbnail, summarize, tierIcon, type Ladder, type OverlayData, type OverlayOptions } from '../lib/overlay'
import { cleanDisplayName } from '../lib/displayName'

const TIER_COLORS: Record<string, [string, string]> = {
  iron: ['#c3c7cf', '#5b5f68'],
  bronze: ['#f0b074', '#8a5326'],
  silver: ['#f4f7fb', '#8e99a8'],
  gold: ['#ffe58a', '#b07d12'],
  platinum: ['#c9fff4', '#2f9d8d'],
  diamond: ['#e2f4ff', '#3f8fe0'],
  master: ['#e8d0ff', '#8a45d6'],
  grandmaster: ['#ffc2c9', '#d3304a'],
  none: ['#d9ccff', '#6d4bd1'],
}

const BG = '28, 29, 33'

/** Round picture in an ornate frame in the colours of the FFA tier, with the tier's gem at the bottom. */
function Crest({ picture, initial, tier }: { picture: string | null; initial: string; tier: string | null }) {
  const [broken, setBroken] = useState(false)
  const base = tier?.split(' ')[0].toLowerCase() ?? 'none'
  const [light, dark] = TIER_COLORS[base] ?? TIER_COLORS.none
  const icon = tierIcon(tier)
  // one side of the frame; the other one is its mirror image
  const wing = (
    <>
      <path d="M30 24 L6 14 L14 34 L2 36 L14 50 L4 58 L20 66 L14 78 L34 82 C22 68 18 46 30 24 Z" fill="url(#crest)" stroke={dark} strokeWidth="1.2" />
      <path d="M28 34 L14 34 L22 46 L12 52 L24 60 L20 70 L32 74 C24 62 22 48 28 34 Z" fill={dark} opacity="0.75" />
    </>
  )
  return (
    <div className="relative h-[116px] w-[116px]">
      <svg viewBox="0 0 116 116" className="absolute inset-0 h-full w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)]">
        <defs>
          <linearGradient id="crest" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={light} />
            <stop offset="1" stopColor={dark} />
          </linearGradient>
        </defs>
        {wing}
        <g transform="translate(116 0) scale(-1 1)">{wing}</g>
        <path d="M58 2 L68 18 L58 26 L48 18 Z" fill="url(#crest)" stroke={dark} strokeWidth="1.2" />
        <circle cx="58" cy="56" r="39" fill="#14151a" stroke="url(#crest)" strokeWidth="6" />
        <circle cx="58" cy="56" r="43" fill="none" stroke={dark} strokeWidth="1.2" />
      </svg>
      <div className="absolute left-[23px] top-[21px] flex h-[70px] w-[70px] items-center justify-center overflow-hidden rounded-full bg-[#2a2c33] text-2xl font-bold text-white">
        {picture && !broken ? <img src={picture} alt="" onError={() => setBroken(true)} className="h-full w-full object-cover" /> : initial}
      </div>
      {icon ? (
        <img src={icon} alt="" className="absolute bottom-0 left-[38px] h-10 w-10 drop-shadow-[0_1px_3px_rgba(0,0,0,0.7)]" />
      ) : (
        <span className="absolute bottom-[10px] left-[49px] h-[18px] w-[18px] rotate-45 rounded-[3px] border-2 border-[#14151a]" style={{ background: light }} />
      )}
    </div>
  )
}

const percent = (wins: number, losses: number) => (wins + losses ? Math.round((wins / (wins + losses)) * 100) : null)

export default function ClassicOverlay({ data, options: o }: { data: OverlayData; options: OverlayOptions }) {
  const s = summarize(data, o)
  const de = o.lang === 'de'
  const name = o.name || cleanDisplayName(data.name)

  // the ranked queues shown (both when only other modes are chosen)
  const chosen = o.modes.filter((m): m is Ladder => m === '1v1' || m === '2v2')
  const ladders: Ladder[] = chosen.length ? chosen : ['1v1', '2v2']
  // (a cached answer from before an update has no season yet: count it as empty instead of failing)
  const wins = ladders.reduce((n, l) => n + (data.season?.[l]?.wins ?? 0), 0)
  const losses = ladders.reduce((n, l) => n + (data.season?.[l]?.losses ?? 0), 0)
  const rate = percent(wins, losses)

  const title = (
    <p className="truncate leading-none">
      <span className="text-[18px] font-bold text-white">{name}</span>
      <span className="ml-1.5 text-[14px] font-semibold text-[#9a9ca4]">#CYN</span>
    </p>
  )

  const daily = (
    <div className="flex w-[112px] shrink-0 flex-col items-center justify-center border-l border-[#3a3c42]">
      <span className="text-[22px] font-bold leading-none text-white">{s.wins}W-{s.losses}L</span>
      <span className="mt-1.5 text-[13px] font-semibold leading-none text-[#b4b6bd]">{o.period === 'today' ? 'Daily Score' : 'Stream Score'}</span>
    </div>
  )

  const withScore = (content: ReactNode) => (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-[7px] px-3">{content}</div>
      {daily}
    </div>
  )

  const winRatePage = withScore(
    <>
      {title}
      <div className="relative h-[7px] w-[160px] overflow-hidden rounded-[2px] bg-[#55575e]">
        <div className="h-full bg-[#1fa33a]" style={{ width: `${rate ?? 0}%` }} />
        {rate != null && <span className="absolute top-0 h-full w-[3px] bg-white" style={{ left: `calc(${rate}% - 1.5px)` }} />}
      </div>
      <p className="flex gap-4 text-[13px] font-bold leading-none text-white">
        <span>{rate ?? 0}% Winrate</span>
        <span>{wins + losses} Games</span>
      </p>
    </>,
  )

  const rankColumn = (label: string, value: ReactNode, sub: ReactNode) => (
    <div key={label} className="flex flex-col items-start gap-[3px] leading-none">
      <span className="text-[10px] font-bold text-[#9a9ca4]">{label}</span>
      <span className="flex h-[17px] items-center gap-0.5 text-[17px] font-bold text-white">{value}</span>
      <span className="whitespace-nowrap text-[10px] font-semibold text-[#f5c451]">{sub}</span>
    </div>
  )

  const ffaIcon = tierIcon(data.ffa?.tier ?? null)
  const ranked = o.modes.some((m) => m !== 'team')
  const ranksPage = withScore(
    <>
      {title}
      <div className="flex gap-3.5">
        {o.modes.filter((m): m is Ladder => m === '1v1' || m === '2v2').map((l) => rankColumn(`${l} ELO`, data.ladders[l]?.elo ?? '–', data.ladders[l] ? `#${data.ladders[l]!.rank}` : 'unranked'))}
        {o.modes.includes('ffa') &&
          rankColumn(
            'FFA',
            data.ffa ? (
              <>
                {ffaIcon && <img src={ffaIcon} alt="" className="h-[18px] w-[18px]" />}
                {data.ffa.rating}
              </>
            ) : (
              '–'
            ),
            data.ffa?.tier ?? 'unrated',
          )}
      </div>
    </>,
  )

  const last = data.lastSeason
  const seasonRows = last ? ladders.filter((l) => last.ladders[l]) : []
  const columns = 'grid grid-cols-[46px_52px_56px_80px_1fr] items-center'
  const seasonPage = last && seasonRows.length > 0 && (
    <div className="flex h-full flex-col justify-center gap-[5px] px-3">
      <div className="flex items-baseline justify-between leading-none">
        <span className="text-[14px] font-bold text-[#f5c451]">{last.name}</span>
        <span className="text-[12px] font-semibold text-[#9a9ca4]">{name} #CYN</span>
      </div>
      <div className={`${columns} text-[9px] font-bold uppercase leading-none text-[#9a9ca4]`}>
        <span />
        <span>{de ? 'Platz' : 'Rank'}</span>
        <span>Elo</span>
        <span>{de ? 'Siege' : 'Wins'}</span>
        <span>Winrate</span>
      </div>
      {seasonRows.map((l) => {
        const r = last.ladders[l]!
        const p = percent(r.wins, r.losses)
        return (
          <div key={l} className={`${columns} text-[14px] font-bold leading-none text-white`}>
            <span className="text-[#b4b6bd]">{l}</span>
            <span className={r.rank === 1 ? 'text-[#f5c451]' : ''}>{r.rank != null ? `#${r.rank}` : '–'}</span>
            <span>{r.rating ?? '–'}</span>
            <span>
              {r.wins}W-{r.losses}L
            </span>
            <span>{p != null ? `${p}%` : '–'}</span>
          </div>
        )
      })}
    </div>
  )

  const pages = [winRatePage, ranked ? ranksPage : null, seasonPage || null].filter(Boolean) as ReactNode[]
  const [page, setPage] = useState(0)
  const count = o.rotate > 0 ? pages.length : 1
  useEffect(() => {
    if (count < 2) return
    const timer = setInterval(() => setPage((p) => p + 1), o.rotate * 1000)
    return () => clearInterval(timer)
  }, [count, o.rotate])
  const current = count < 2 ? 0 : page % count

  const background = `rgba(${BG}, ${o.opacity / 100})`
  return (
    <div className="relative inline-block h-[158px] w-[440px] font-['Barlow',sans-serif] tabular-nums" style={{ zoom: o.zoom * 2 }}>
      <div className="absolute left-[106px] top-[16px] h-[82px] w-[326px] overflow-hidden rounded-[10px] border border-[#3a3c42]" style={{ backgroundColor: background }}>
        <div className="flex h-full transition-transform duration-700 ease-in-out" style={{ transform: `translateX(-${current * 100}%)` }}>
          {pages.map((content, i) => (
            <div key={i} className="h-full w-full shrink-0">
              {content}
            </div>
          ))}
        </div>
      </div>
      <div className="absolute left-0 top-0">
        <Crest picture={data.avatar} initial={name.slice(0, 1).toUpperCase()} tier={data.ffa?.tier ?? null} />
      </div>
      <span className="absolute left-0 top-[117px] w-[110px] text-center text-[16px] font-bold italic leading-none text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
        cyn<span className="rounded-[3px] bg-white px-[3px] text-[#14151a] [text-shadow:none]">clan.com</span>
      </span>
      <div className="absolute left-[114px] top-[106px] flex gap-[3px]">
        {s.last.map((g, i) => (
          <div key={i} className="flex w-[29px] flex-col items-center gap-[2px]">
            <div className={`h-[29px] w-[29px] overflow-hidden rounded-[6px] border-2 bg-[#2a2c33] ${g.won ? 'border-[#2f9bff]' : 'border-[#ff3b5c]'}`}>
              {g.map && <img src={mapThumbnail(g.map)} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} className="h-full w-full object-cover" />}
            </div>
            <span className={`w-full rounded-[3px] py-[2px] text-center text-[9px] font-bold leading-none text-white ${g.won ? 'bg-[#55575e]' : 'bg-[#8f1d33]'}`}>{MODE_LABEL[g.ladder]}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
