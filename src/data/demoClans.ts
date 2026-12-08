// ── Clan & Community prototype (Development > Clan & Community) ──────────────
// SAMPLE DATA ONLY. The prototype (src/pages/DevClans.tsx) copies the look of OpenFront's clan screen and adds a Community section; nothing here is read from
// or written to OpenFront. Logos and banners a "leader" sets in the demo stay in this browser (localStorage).

export type ClanKind = 'clan' | 'community'

export interface DemoMember {
  name: string
  role: 'leader' | 'officer' | 'member'
  wins: number
}

export interface DemoClan {
  tag: string
  name: string
  kind: ClanKind
  /** Clans are capped at 100 members, communities have no limit. */
  members: number
  open: boolean
  boosted: boolean
  plutonium: number
  caps: number
  description: { de: string; en: string }
  /** Preset colours of the banner (a picture is used instead once a leader sets one). */
  hue: number
  /** A real picture that ships with the site (otherwise the tag is shown on a square, like OpenFront does). */
  logo?: string
  discord?: string
  roster: DemoMember[]
}

export const CLAN_LIMIT = 100

const roster = (leader: string, others: [string, number][]): DemoMember[] => [
  { name: leader, role: 'leader', wins: 900 },
  ...others.map(([name, wins], i): DemoMember => ({ name, role: i < 2 ? 'officer' : 'member', wins })),
]

export const DEMO_CLANS: DemoClan[] = [
  {
    tag: 'UN',
    name: 'The Ultimus Rex Community',
    kind: 'community',
    members: 1850,
    open: true,
    boosted: true,
    plutonium: 410,
    caps: 612_300,
    description: { de: 'Die Community rund um den Kanal von The Ultimus Rex. Offen für alle, die mitspielen und zuschauen wollen.', en: 'The community around the channel of The Ultimus Rex. Open to everybody who wants to play along and watch.' },
    hue: 8,
    roster: roster('The Ultimus Rex', [['Mod One', 640], ['Mod Two', 590], ['Viewer A', 310], ['Viewer B', 280]]),
  },
  {
    tag: 'ROYS',
    name: 'The Lonely Millenial Community',
    kind: 'community',
    members: 1240,
    open: true,
    boosted: true,
    plutonium: 260,
    caps: 287_900,
    description: { de: 'Die Community von The Lonely Millenial: Streams, Turniere und gemeinsame Spiele.', en: 'The community of The Lonely Millenial: streams, tournaments and games together.' },
    hue: 265,
    roster: roster('The Lonely Millenial', [['Mod One', 610], ['Mod Two', 480], ['Viewer A', 270], ['Viewer B', 240]]),
  },
  {
    tag: 'JR',
    name: 'The DougyJR Community',
    kind: 'community',
    members: 980,
    open: true,
    boosted: false,
    plutonium: 120,
    caps: 141_500,
    description: { de: 'Die Community von DougyJR.', en: 'The community of DougyJR.' },
    hue: 140,
    roster: roster('The DougyJR', [['Mod One', 520], ['Mod Two', 430], ['Viewer A', 260], ['Viewer B', 210]]),
  },
  {
    tag: 'NVR',
    name: 'The NVR Kn Community',
    kind: 'community',
    members: 730,
    open: false,
    boosted: false,
    plutonium: 80,
    caps: 96_800,
    description: { de: 'Die Community von NVR Kn, nur auf Einladung.', en: 'The community of NVR Kn, invite only.' },
    hue: 28,
    roster: roster('The NVR Kn', [['Mod One', 470], ['Mod Two', 390], ['Viewer A', 220], ['Viewer B', 190]]),
  },
  {
    tag: 'CYN',
    name: 'Cynosure',
    kind: 'clan',
    members: 47,
    open: true,
    boosted: true,
    plutonium: 530,
    caps: 128_450,
    description: { de: 'Cynosure [CYN]: der deutschsprachige OpenFront-Clan mit eigener Seite, Events und Statistiken.', en: 'Cynosure [CYN]: the OpenFront clan with its own site, events and statistics.' },
    hue: 215,
    logo: '/logo.png',
    discord: 'https://discord.gg/',
    roster: roster('Zilka', [['Calos', 700], ['Chuma', 650], ['Icey', 610], ['Sonnet', 560], ['Kris', 410], ['Feed', 330]]),
  },
  {
    tag: 'AV',
    name: 'AXIS Vanguard',
    kind: 'clan',
    members: 97,
    open: true,
    boosted: true,
    plutonium: 0,
    caps: 182,
    description: { de: 'Fast voll: nur noch 3 Plätze frei.', en: 'Almost full: only 3 spots left.' },
    hue: 190,
    roster: roster('Vanguard Lead', [['Officer A', 480], ['Officer B', 450], ['Member A', 200], ['Member B', 180]]),
  },
  {
    tag: 'NL',
    name: 'Netherlands',
    kind: 'clan',
    members: 100,
    open: false,
    boosted: false,
    plutonium: 1732,
    caps: 217_074,
    description: { de: 'Voll (100 / 100). Beitritt nur auf Einladung, sobald ein Platz frei wird.', en: 'Full (100 / 100). Invite only as soon as a spot is free.' },
    hue: 22,
    roster: roster('Dutch Lead', [['Officer A', 500], ['Officer B', 470], ['Member A', 250], ['Member B', 230]]),
  },
  {
    tag: 'KLPD',
    name: 'A KLPD clan',
    kind: 'clan',
    members: 64,
    open: true,
    boosted: true,
    plutonium: 250,
    caps: 50_419,
    description: { de: 'Ein lockerer Clan für alle Modi.', en: 'A relaxed clan for every mode.' },
    hue: 335,
    roster: roster('KLPD Lead', [['Officer A', 420], ['Officer B', 400], ['Member A', 190], ['Member B', 170]]),
  },
  {
    tag: 'FSC',
    name: 'Full Send Clan',
    kind: 'clan',
    members: 88,
    open: true,
    boosted: true,
    plutonium: 50,
    caps: 66_449,
    description: { de: 'Wir senden voll. Open für alle, die Spaß haben wollen.', en: 'We full send. Open to everybody who wants to have fun.' },
    hue: 100,
    roster: roster('Full Sender', [['Officer A', 440], ['Officer B', 410], ['Member A', 210], ['Member B', 190]]),
  },
]
