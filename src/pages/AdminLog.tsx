import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { SectionHeading, Spinner } from '../components/ui'
import { cleanDisplayName } from '../lib/displayName'
import { supabase } from '../lib/supabase'
import { useIsAdmin } from '../lib/useSession'
import { useLanguage } from '../i18n/LanguageContext'

interface LogRow {
  id: number
  at: string
  actor_openfront_id: string | null
  actor_name: string | null
  action: string
  area: string
  target: string
  details: string | null
}

const PAGE = 200

const AREAS: Record<string, { de: string; en: string }> = {
  admins: { de: 'Admins', en: 'Admins' },
  moderators: { de: 'Chat-Moderatoren', en: 'Chat moderators' },
  supporters: { de: 'Unterstützer', en: 'Supporters' },
  'event-teams': { de: 'Event-Teams', en: 'Event teams' },
  'event-submissions': { de: 'Event-Einreichungen', en: 'Event submissions' },
  reports: { de: 'Meldungen', en: 'Reports' },
  'boost-wheel': { de: 'Glücksrad (Boosts)', en: 'Factor Wheel (boosts)' },
  boosters: { de: 'Booster', en: 'Boosters' },
  help: { de: 'Hilfe-Chat', en: 'Help chat' },
  chat: { de: 'Clan-Chat', en: 'Clan chat' },
  comments: { de: 'Kommentare', en: 'Comments' },
  profiles: { de: 'Profile', en: 'Profiles' },
  survey: { de: 'Umfrage', en: 'Survey' },
  donors: { de: 'Spender-Ranking', en: 'Donor ranking' },
}
const ACTIONS: Record<string, { de: string; en: string; cls: string }> = {
  create: { de: 'Erstellt', en: 'Created', cls: 'bg-signal-green/15 text-signal-green' },
  change: { de: 'Geändert', en: 'Changed', cls: 'bg-accent/15 text-accent-light' },
  delete: { de: 'Gelöscht', en: 'Deleted', cls: 'bg-signal-red/15 text-signal-red' },
  grant: { de: 'Vergeben', en: 'Granted', cls: 'bg-gold/15 text-gold-light' },
  reject: { de: 'Abgelehnt', en: 'Rejected', cls: 'bg-signal-red/15 text-signal-red' },
  other: { de: 'Aktion', en: 'Action', cls: 'bg-base-700 text-slate-300' },
}

/** Admin log: who changed, created, deleted or granted what (written by the Worker, see worker/adminLog.js). Admins only. */
export default function AdminLog() {
  const { language } = useLanguage()
  const de = language === 'de'
  const isAdmin = useIsAdmin()
  const [rows, setRows] = useState<LogRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [area, setArea] = useState('')
  const [action, setAction] = useState('')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(PAGE)

  useEffect(() => {
    if (!isAdmin || !supabase) return
    let alive = true
    void (async () => {
      const { data, error } = await supabase.from('cyn_admin_log').select('*').order('id', { ascending: false }).limit(limit)
      if (!alive) return
      setFailed(!!error)
      setRows(error ? [] : ((data as LogRow[]) ?? []))
    })()
    return () => {
      alive = false
    }
  }, [isAdmin, limit])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (rows ?? []).filter((r) => (!area || r.area === area) && (!action || r.action === action) && (!q || `${r.actor_name ?? ''} ${r.target} ${r.details ?? ''}`.toLowerCase().includes(q)))
  }, [rows, area, action, search])

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <p className="text-slate-400">{de ? 'Nur für Admins.' : 'Admins only.'}</p>
      </div>
    )
  }
  if (rows === null) return <Spinner label={de ? 'Lade das Protokoll …' : 'Loading the log …'} />

  const areaName = (a: string) => AREAS[a]?.[de ? 'de' : 'en'] ?? a
  const fmt = (iso: string) => new Date(iso).toLocaleString(de ? 'de-DE' : 'en-GB', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
  const areasSeen = [...new Set(rows.map((r) => r.area))].sort()

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <SectionHeading center eyebrow="Admin" title={de ? 'Admin-Protokoll' : 'Admin log'} />
      <p className="text-center text-sm text-slate-400">
        {de ? 'Wer etwas geändert, gelöscht, vergeben oder erstellt hat. Neueste zuerst. Einträge werden etwa ein Jahr aufbewahrt.' : 'Who changed, deleted, granted or created what. Newest first. Entries are kept for about a year.'}
      </p>
      {failed && (
        <p className="panel px-4 py-3 text-sm text-warn">
          {de ? 'Das Protokoll konnte nicht gelesen werden. Fehlt die Tabelle noch? (worker/d1/004-admin-log.sql)' : 'The log could not be read. Does the table exist yet? (worker/d1/004-admin-log.sql)'}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select value={area} onChange={(e) => setArea(e.target.value)} className="rounded-lg border border-base-600 bg-base-800 px-3 py-2 text-white" aria-label={de ? 'Bereich' : 'Area'}>
          <option value="">{de ? 'Alle Bereiche' : 'All areas'}</option>
          {areasSeen.map((a) => (
            <option key={a} value={a}>
              {areaName(a)}
            </option>
          ))}
        </select>
        <select value={action} onChange={(e) => setAction(e.target.value)} className="rounded-lg border border-base-600 bg-base-800 px-3 py-2 text-white" aria-label={de ? 'Aktion' : 'Action'}>
          <option value="">{de ? 'Alle Aktionen' : 'All actions'}</option>
          {Object.entries(ACTIONS).map(([k, v]) => (
            <option key={k} value={k}>
              {v[de ? 'de' : 'en']}
            </option>
          ))}
        </select>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={de ? 'Suchen (Admin, Ziel, Text) …' : 'Search (admin, target, text) …'} className="min-w-0 flex-1 rounded-lg border border-base-600 bg-base-800 px-3 py-2 text-white placeholder:text-slate-500" />
      </div>

      {shown.length === 0 ? (
        <p className="panel px-5 py-10 text-center text-sm text-slate-500">{rows.length === 0 ? (de ? 'Noch nichts protokolliert.' : 'Nothing logged yet.') : de ? 'Nichts passt zu den Filtern.' : 'Nothing matches the filters.'}</p>
      ) : (
        <ul className="panel divide-y divide-base-700/60 overflow-hidden">
          {shown.map((r) => {
            const a = ACTIONS[r.action] ?? ACTIONS.other
            return (
              <li key={r.id} className="px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="w-28 shrink-0 text-xs tabular-nums text-slate-500">{fmt(r.at)}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${a.cls}`}>{a[de ? 'de' : 'en']}</span>
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{areaName(r.area)}</span>
                  <span className="ml-auto text-xs text-slate-300">
                    {r.actor_openfront_id ? (
                      <Link to={`/member/${r.actor_openfront_id}`} className="font-semibold text-white hover:text-accent-light">
                        {cleanDisplayName(r.actor_name ?? r.actor_openfront_id)}
                      </Link>
                    ) : (
                      <span className="font-semibold text-white">{r.actor_name ?? '?'}</span>
                    )}
                  </span>
                </div>
                <p className="mt-1 break-words text-slate-200">{r.target || '-'}</p>
                {r.details && (
                  <details className="mt-1 text-xs text-slate-500">
                    <summary className="cursor-pointer select-none hover:text-slate-300">{de ? 'Details' : 'Details'}</summary>
                    <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-base-900 p-2 text-[11px] text-slate-400">{prettyDetails(r.details)}</pre>
                  </details>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {rows.length >= limit && (
        <div className="flex justify-center">
          <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="btn-ghost text-sm">
            {de ? 'Ältere laden' : 'Load older'}
          </button>
        </div>
      )}
    </div>
  )
}

function prettyDetails(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}
