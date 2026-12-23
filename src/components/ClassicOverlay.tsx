// The "classic" stream overlay: the player's picture in a rank frame, a panel that swipes like a slide show between the
// running season and the last one (two dots show which), today's score beside it, and under it the last games as map
// tiles. Colours and fonts are those of the site. Sizes
// are for 1x; it is drawn twice as large so it is readable on a stream. Every part can be switched off.
import { useEffect, useState, type ReactNode } from 'react'
import { MODE_LABEL, crestImage, mapThumbnail, rankedTotals, seasonName, summarize, tierDivision, tierIcon, type Frame, type Ladder, type OverlayData, type OverlayOptions, type Part } from '../lib/overlay'
import { cleanDisplayName } from '../lib/displayName'

const TEXT = {
  de: { daily: 'Tagesbilanz', stream: 'Stream-Bilanz', games: 'Spiele', total: 'gesamt', now: 'Aktuell', unranked: 'ohne Platz', unrated: 'ohne Rang', w: 'S', l: 'N' },
  en: { daily: 'Daily Score', stream: 'Stream Score', games: 'Games', total: 'all time', now: 'Current', unranked: 'unranked', unrated: 'unrated', w: 'W', l: 'L' },
  fr: { daily: 'Score du jour', stream: 'Score du live', games: 'Parties', total: 'au total', now: 'En cours', unranked: 'non classé', unrated: 'sans rang', w: 'V', l: 'D' },
}

/** The colour the stone of each tier glows in. */
const GLOW: Record<string, string> = {
  iron: '150, 156, 170',
  bronze: '255, 150, 80',
  silver: '200, 220, 255',
  gold: '255, 200, 60',
  platinum: '70, 235, 215',
  diamond: '70, 165, 255',
  master: '190, 110, 255',
  grandmaster: '255, 80, 90',
  none: '150, 100, 255',
}

/** Where the three glints flash (in the 116px box) and how late in the loop. */
const GLINTS = [
  { left: 55.5, top: 100, size: 11, delay: 1.7 },
  { left: 58, top: 6, size: 8, delay: 2.3 },
  { left: 11, top: 24, size: 7, delay: 2.8 },
]

/**
 * The picture behind a rank frame (one image per FFA tier, with a see-through hole for the picture). The frame glows, a
 * light travels across its metal and the stone pulses; the "rank" frame also carries the division under its stone.
 */
function Crest({ picture, initial, tier, frame }: { picture: string | null; initial: string; tier: string | null; frame: Frame }) {
  const [broken, setBroken] = useState(false)
  const image = crestImage(tier, frame)
  const glow = GLOW[image.split('/').pop()!.replace('.webp', '')]
  const division = frame === 'rank' ? tierDivision(tier) : null
  return (
    <div className="relative h-[116px] w-[116px]">
      <img src={image} alt="" className="crest-halo absolute inset-0 h-full w-full" />
      <div className="absolute left-[22px] top-[20px] flex h-[72px] w-[72px] items-center justify-center overflow-hidden rounded-full bg-base-800 font-display text-2xl font-bold text-white shadow-[inset_0_0_10px_rgba(0,0,0,0.6)]">
        {picture && !broken ? <img src={picture} alt="" onError={() => setBroken(true)} className="h-full w-full object-cover" /> : initial}
      </div>
      <img src={image} alt="" className="absolute inset-0 h-full w-full" />
      {/* the travelling light only falls on the frame: the frame's own shape masks it */}
      <div className="crest-shine absolute inset-0" style={{ maskImage: `url(${image})`, WebkitMaskImage: `url(${image})` }} />
      {frame === 'rank' && (
        <>
          <div className="crest-gem absolute left-[44px] top-[89.5px] h-[28px] w-[28px]" style={{ background: `radial-gradient(circle, rgba(${glow}, 0.95) 0%, rgba(${glow}, 0) 68%)` }} />
          {GLINTS.map((g) => (
            <span key={g.delay} className="crest-glint absolute" style={{ left: g.left - g.size / 2, top: g.top - g.size / 2, width: g.size, height: g.size, animationDelay: `${g.delay}s` }} />
          ))}
        </>
      )}
      {division && (
        <svg viewBox="0 0 464 464" className="absolute inset-0 h-full w-full">
          <path d="M200 447 L214 432 H250 L264 447 L250 462 H214 Z" fill="#cddefa" />
          <path d="M203 447 L215 435 H249 L261 447 L249 459 H215 Z" fill="#0a143e" />
          <text x="232" y="455.5" textAnchor="middle" fontSize="24" fontWeight="700" fontFamily="Cinzel, serif" fill="#f0f7ff">
            {division}
          </text>
        </svg>
      )}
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

  const rankColumn = (label: string, value: ReactNode, sub: ReactNode) => (
    <div key={label} className="flex flex-col items-start gap-[3px] leading-none">
      <span className="text-[10px] font-bold text-accent-light">{label}</span>
      <span className="flex h-[17px] items-center gap-0.5 text-[16px] font-extrabold text-white">{value}</span>
      <span className="whitespace-nowrap text-[10px] font-semibold text-gold">{sub}</span>
    </div>
  )

  /** Both pages look alike and say in their badge which season the numbers belong to. */
  const seasonPage = (badge: string, badgeColor: string, columns: ReactNode, wins: number | null, losses: number | null, note?: string) => {
    const rate = wins != null && losses != null ? percent(wins, losses) : null
    return (
      <div className="flex h-full flex-col justify-center gap-[7px] px-3">
        <div className="flex items-center justify-between gap-2 leading-none">
          <p className="truncate font-display text-[16px] font-bold text-white">{name}</p>
          <span className={`shrink-0 rounded-[4px] px-[5px] py-[3px] text-[9px] font-extrabold uppercase leading-none ${badgeColor}`}>{badge}</span>
        </div>
        {columns && <div className="flex gap-3.5">{columns}</div>}
        {on('winrate') && wins != null && losses != null && (
          <div className="flex items-center gap-2 whitespace-nowrap text-[11px] font-bold leading-none text-white">
            <span className="h-[6px] w-[44px] shrink-0 overflow-hidden rounded-full bg-base-700">
              <span className="block h-full rounded-full bg-gradient-to-r from-accent-dark to-accent-light" style={{ width: `${rate ?? 0}%` }} />
            </span>
            <span>{rate ?? 0}% Winrate</span>
            <span>
              {wins + losses} {t.games}
              {note && <span className="ml-1 font-medium text-slate-500">{note}</span>}
            </span>
          </div>
        )}
      </div>
    )
  }

  const ffaIcon = tierIcon(data.ffa?.tier ?? null)
  const rankedModes = o.modes.filter((m) => m !== 'team')
  const currentColumns =
    on('ranks') && rankedModes.length > 0
      ? rankedModes.map((m) =>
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
        )
      : null
  const current_ = (on('winrate') || currentColumns) && seasonPage(data.currentSeason ? seasonName(data.currentSeason, o.lang) : t.now, 'bg-accent text-white', currentColumns, record.wins, record.losses, record.allTime ? t.total : undefined)

  const last = data.lastSeason
  const past = last ? ladders.filter((l) => last.ladders[l]) : []
  // wins and losses of a past season are only known for members
  const pastRecord = past.map((l) => last!.ladders[l]!).filter((r) => r.wins != null && r.losses != null)
  const pastPage =
    on('season') &&
    last &&
    past.length > 0 &&
    seasonPage(
      seasonName(last.number, o.lang),
      'bg-gold text-base-950',
      past.map((l) => {
        const r = last.ladders[l]!
        return rankColumn(`${l} ELO`, r.rating ?? '–', r.rank != null ? `#${r.rank}` : t.unranked)
      }),
      pastRecord.length ? pastRecord.reduce((n, r) => n + r.wins!, 0) : null,
      pastRecord.length ? pastRecord.reduce((n, r) => n + r.losses!, 0) : null,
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

  const pages = [current_, pastPage].filter(Boolean) as ReactNode[]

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

  // the slide show on the left, today's score stays put on the right
  const panel = (pages.length > 0 || score) && (
    <div className="flex h-[104px] w-[326px] overflow-hidden rounded-[10px] border border-base-600" style={{ backgroundColor: `rgba(12, 10, 23, ${o.opacity / 100})` }}>
      {pages.length > 0 && (
        <div className="relative min-w-0 flex-1 overflow-hidden">
          <div className={`flex h-full transition-transform duration-700 ease-in-out ${count > 1 ? 'pb-[8px]' : ''}`} style={{ transform: `translateX(-${current * 100}%)` }}>
            {pages.map((content, i) => (
              <div key={i} className="h-full w-full shrink-0">
                {content}
              </div>
            ))}
          </div>
          {count > 1 && (
            <div className="absolute bottom-[5px] left-0 flex w-full justify-center gap-[5px]">
              {pages.map((_, i) => (
                <span key={i} className={`h-[5px] w-[5px] rounded-full ${i === current ? 'bg-white' : 'bg-base-500'}`} />
              ))}
            </div>
          )}
        </div>
      )}
      {score && <div className={pages.length ? 'w-[108px] shrink-0 border-l border-base-600' : 'w-full'}>{score}</div>}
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
