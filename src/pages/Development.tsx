import { Link } from 'react-router-dom'
import { SectionHeading } from '../components/ui'
import { DEV_PROJECTS, type DevStatus } from '../data/devProjects'
import { useLanguage } from '../i18n/LanguageContext'

const STATUS: Record<DevStatus, { de: string; en: string; cls: string }> = {
  active: { de: 'In Arbeit', en: 'In progress', cls: 'bg-signal-green/15 text-signal-green' },
  research: { de: 'Recherche', en: 'Research', cls: 'bg-accent/15 text-accent-light' },
  idea: { de: 'Idee', en: 'Idea', cls: 'bg-gold/15 text-gold-light' },
  done: { de: 'Fertig', en: 'Done', cls: 'bg-base-700 text-slate-300' },
}

/** The other projects the clan builds for OpenFront (list: src/data/devProjects.ts). */
export default function Development() {
  const { language } = useLanguage()
  const de = language === 'de'
  const l = (v: { de: string; en: string }) => (de ? v.de : v.en)
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SectionHeading center eyebrow="Development" title={de ? 'Woran wir arbeiten' : 'What we are building'} />
      <p className="text-center text-sm text-slate-400">{de ? 'Die anderen Projekte rund um OpenFront, an denen das Clan-Team neben dieser Seite arbeitet.' : 'The other OpenFront projects the clan team works on besides this site.'}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {DEV_PROJECTS.map((p) => {
          const st = STATUS[p.status]
          const body = (
            <>
              <div className="flex items-start justify-between gap-3">
                <p className="font-display text-lg font-bold text-white">{l(p.name)}</p>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${st.cls}`}>{st[de ? 'de' : 'en']}</span>
              </div>
              <p className="mt-2 text-sm text-slate-300">{l(p.description)}</p>
              {p.people && p.people.length > 0 && <p className="mt-3 text-xs text-slate-500">{p.people.join(' · ')}</p>}
              {p.url && <p className="mt-3 text-xs font-semibold text-accent-light">{de ? 'Öffnen ↗' : 'Open ↗'}</p>}
              {p.route && <p className="mt-3 text-xs font-semibold text-accent-light">{de ? 'Ansehen →' : 'View →'}</p>}
            </>
          )
          if (p.route)
            return (
              <Link key={p.id} to={p.route} className="panel block p-5 transition-colors hover:border-accent hover:bg-base-800/60">
                {body}
              </Link>
            )
          return p.url ? (
            <a key={p.id} href={p.url} target="_blank" rel="noopener noreferrer" className="panel block p-5 transition-colors hover:border-accent hover:bg-base-800/60">
              {body}
            </a>
          ) : (
            <div key={p.id} className="panel p-5">
              {body}
            </div>
          )
        })}
      </div>
    </div>
  )
}
