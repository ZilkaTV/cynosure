// ── Development page ─────────────────────────────────────────────────────────
// The projects the clan builds for OpenFront besides this site (menu: profile > Development). Edit this list to add one, change a status or
// drop a finished one; the page (src/pages/Development.tsx) renders it as it is.

export type DevStatus = 'active' | 'research' | 'idea' | 'done'

export interface DevProject {
  id: string
  name: { de: string; en: string }
  status: DevStatus
  description: { de: string; en: string }
  /** Optional external link (repo, demo, tool); opened in a new tab. */
  url?: string
  /** Optional page of this site (a prototype); opened in the same tab. */
  route?: string
  /** Who works on it (names as shown on the site). */
  people?: string[]
}

export const DEV_PROJECTS: DevProject[] = [
  {
    id: 'clan-community',
    name: { de: 'Clan & Community (Prototyp)', en: 'Clan & community (prototype)' },
    status: 'idea',
    description: {
      de: 'Ein Vorschlag für das Clan-System von OpenFront, im Look des Spiels: neben Clan gibt es Community (große YouTuber-Communities ohne Limit), Clans haben höchstens 100 Mitglieder, Leader setzen Logo und Banner. Nur zur Veranschaulichung, mit Beispieldaten.',
      en: 'A proposal for OpenFront\'s clan system in the look of the game: next to Clan there is Community (big YouTuber communities without a limit), clans have at most 100 members, leaders set a logo and a banner. For illustration only, with sample data.',
    },
    route: '/development/clans',
  },
  {
    id: 'mqc-overlay',
    name: { de: "MQC Overlay (Millennial's Quad Cup)", en: "MQC overlay (Millennial's Quad Cup)" },
    status: 'active',
    description: {
      de: 'Stream-Overlay für OBS: Spielplan, Scorebug (Best of 5 im Finale), Rahmen für die neue OpenFront-Oberfläche und ein Steuer-Dock. Läuft komplett lokal.',
      en: 'Stream overlay for OBS: schedule, scorebug (best of 5 in the final), frames for the new OpenFront interface and a control dock. Runs entirely locally.',
    },
  },
  {
    id: 'ranked-elo',
    name: { de: 'Ranked-Elo-Schätzung', en: 'Ranked Elo estimate' },
    status: 'research',
    description: {
      de: 'Aus den Ranked-Ergebnissen und der Bestenliste die Elo der Spieler genauer schätzen. Die Recherche ist gemacht, ein Ausbau auf der Seite ist offen.',
      en: 'Estimate players\' Elo more precisely from ranked results and the leaderboard. The research is done, building it into the site is still open.',
    },
  },
]
