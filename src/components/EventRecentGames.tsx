import { useState } from 'react'
import { Link } from 'react-router-dom'
import { WIN_SCORE_MULTIPLIER, type CountedGame } from '../lib/raffle'
import { cleanDisplayName } from '../lib/displayName'
import { useLanguage } from '../i18n/LanguageContext'
import GameDetailModal from './GameDetailModal'
import { RoleName, useWinsIndex } from './RoleName'

// The latest team games that counted for the event, under the Factor Wheel list.

const signed = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(2)}`
const teamsLabel = (t: string | null) => (!t ? 'Team' : /^\d+$/.test(t) ? `${t} Teams` : t)

export default function EventRecentGames({ games }: { games: CountedGame[] }) {
  const { language } = useLanguage()
  const de = language === 'de'
  const wins = useWinsIndex()
  const [openGame, setOpenGame] = useState<string | null>(null)
  if (games.length === 0) return null

  return (
    <div className="pt-2">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{de ? 'Letzte 10 gewertete Team-Spiele' : 'Last 10 counted team games'}</p>
      <div className="overflow-hidden rounded-xl border border-base-700">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-base-700 text-xs uppercase tracking-wide text-slate-400">
                <th className="px-3 py-2.5 text-left font-semibold">{de ? 'Zeit' : 'Time'}</th>
                <th className="px-3 py-2.5 text-left font-semibold">{de ? 'Karte' : 'Map'}</th>
                <th className="px-3 py-2.5 text-left font-semibold">{de ? 'CYN-Spieler' : 'CYN players'}</th>
                <th className="px-3 py-2.5 text-left font-semibold">{de ? 'Ergebnis' : 'Result'}</th>
                <th className="px-3 py-2.5 text-right font-semibold" title={de ? 'Win Score je Spieler aus diesem Spiel' : 'Win Score each player got from this game'}>
                  {de ? 'Win Score je Spieler' : 'Win Score each'}
                </th>
              </tr>
            </thead>
            <tbody>
              {games.map((g) => (
                <tr key={g.gameId} className="border-b border-base-700/50 last:border-0">
                  <td className="whitespace-nowrap px-3 py-2 text-slate-400">
                    {new Date(g.start).toLocaleString(de ? 'de-DE' : 'en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  </td>
                  <td className="px-3 py-2">
                    <button type="button" onClick={() => setOpenGame(g.gameId)} className="text-left font-medium text-white hover:text-accent-light" title={de ? 'Spieldetails öffnen' : 'Open the game details'}>
                      {g.map}
                    </button>
                    <span className="block text-xs text-slate-500">{teamsLabel(g.playerTeams)}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="flex max-w-[16rem] flex-wrap gap-x-2">
                      {g.players.map((p) => (
                        <Link key={p.id} to={`/member/${p.id}`} className="text-slate-200 hover:text-accent-light">
                          <RoleName wins={wins.byId.get(p.id)}>{cleanDisplayName(p.name)}</RoleName>
                        </Link>
                      ))}
                    </span>
                  </td>
                  <td className={`px-3 py-2 font-semibold ${g.won ? 'text-signal-green' : 'text-signal-red'}`}>{g.won ? (de ? 'Sieg' : 'Win') : de ? 'Niederlage' : 'Defeat'}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    {g.share == null ? (
                      <span className="text-slate-600">-</span>
                    ) : (
                      <>
                        <span className={`font-medium ${g.share >= 0 ? 'text-signal-green' : 'text-signal-red'}`}>{signed(g.share)}</span>
                        {g.triple && (
                          <span className="ml-1.5 text-[11px] text-slate-500" title={de ? 'Zählt dreifach' : 'Counts triple'}>
                            ×{WIN_SCORE_MULTIPLIER} = {signed(g.share * WIN_SCORE_MULTIPLIER)}
                          </span>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <GameDetailModal gameId={openGame} onClose={() => setOpenGame(null)} />
    </div>
  )
}
