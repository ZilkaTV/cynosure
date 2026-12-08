// ── Clan & Community prototype (Development > Clan & Community) ──────────────
// SAMPLE DATA ONLY. The prototype (src/pages/DevClans.tsx) copies the look of OpenFront's clan screen and adds a Community section; nothing here is read from
// or written to OpenFront. Logos and banners a "leader" sets in the demo stay in this browser (localStorage).

export type ClanKind = 'clan' | 'community'
/** Communities are either a country / language (nation) or belong to a YouTuber / streamer (creator). */
export type CommunityType = 'nation' | 'creator'

export interface DemoMember {
  name: string
  role: 'leader' | 'officer' | 'member'
  wins: number
}

export interface DemoClan {
  tag: string
  name: string
  kind: ClanKind
  type?: CommunityType
  /** Clans are capped at 100 members, communities have no limit. */
  members: number
  open: boolean
  boosted: boolean
  plutonium: number
  caps: number
  /** Elo of a clan (clans only): the clan list is sorted by it, highest first. */
  elo?: number
  description: { de: string; en: string }
  /** Preset colours of the banner (a picture is used instead once a leader sets one). */
  hue: number
  /** A real picture that ships with the site (otherwise the tag is shown on a square, like OpenFront does). */
  logo?: string
  /** Channel banner of a community (clans get theirs from their leader). */
  banner?: string
  /** Communities belong to a YouTuber / streamer. */
  channels?: { youtube: string; twitch?: string }
  /** Member slots of a clan: starts at 10, the leader buys +10 for 100 Plutonium up to 100. */
  slots?: number
  /** The clan's own rules (free text, one per entry) and what it asks of applicants. */
  rules?: ClanRule[]
  reqs?: ClanReqs
  /** Cap tax of a clan (none set = 0%). */
  tax?: CapTax
  discord?: string
  roster: DemoMember[]
}

export const CLAN_LIMIT = 100
/** A new clan starts with this Elo. */
export const START_ELO = 1000
export const SLOT_START = 10
export const SLOT_STEP = 10
export const UPGRADE_COST = 100
/** Logo and banner are unlocked once each, for 100 Plutonium from the clan / community balance. */
export const LOOK_COST = 100
/** One rule of a clan: a title and an optional explanation. */
export interface ClanRule {
  title: string
  text?: string
}
/** What a clan asks of applicants (the leader sets it in Manage). */
export interface ClanReqs {
  minWins?: number
  minLevel?: number
  /** Applicants have to write a short message to the leaders. */
  message?: boolean
}
/** The player the demo shows the page to: used to check the requirements of a clan. */
export const VIEWER = { wins: 124, level: 70 }
/** The leader sets a cap tax between 0 and 10 percent, collected per day, week or month. */
export const TAX_MAX = 10
export type TaxPeriod = 'day' | 'week' | 'month'
export interface CapTax {
  percent: number
  period: TaxPeriod
}
export const NO_TAX: CapTax = { percent: 0, period: 'week' }
/** Creating a clan costs the player 500 Plutonium. */
export const CREATE_COST = 500

const roster = (leader: string, others: [string, number][]): DemoMember[] => [
  { name: leader, role: 'leader', wins: 900 },
  ...others.map(([name, wins], i): DemoMember => ({ name, role: i < 2 ? 'officer' : 'member', wins })),
]

export const DEMO_CLANS: DemoClan[] = [
  {
    tag: 'UN',
    name: 'The Ultimus Rex Community',
    kind: 'community',
    type: 'creator',
    members: 1850,
    open: true,
    boosted: true,
    plutonium: 410,
    caps: 612_300,
    description: { de: 'Die Community rund um den Kanal von The Ultimus Rex. Offen für alle, die mitspielen und zuschauen wollen.', en: 'The community around the channel of The Ultimus Rex. Open to everybody who wants to play along and watch.' },
    hue: 8,
    logo: '/community/un-logo.jpg',
    banner: '/community/un-banner.jpg',
    channels: { youtube: 'https://www.youtube.com/@ultimus_rex40', twitch: 'https://www.twitch.tv/ultimus_rex' },
    roster: roster('The Ultimus Rex', [['Mod One', 640], ['Mod Two', 590], ['Viewer A', 310], ['Viewer B', 280]]),
  },
  {
    tag: 'ROYS',
    name: 'The Lonely Millenial Community',
    kind: 'community',
    type: 'creator',
    members: 1240,
    open: true,
    boosted: true,
    plutonium: 260,
    caps: 287_900,
    description: { de: 'Die Community von The Lonely Millenial: Streams, Turniere und gemeinsame Spiele.', en: 'The community of The Lonely Millenial: streams, tournaments and games together.' },
    hue: 265,
    logo: '/community/roys-logo.jpg',
    banner: '/community/roys-banner.jpg',
    channels: { youtube: 'https://www.youtube.com/@Lonely_Millennial', twitch: 'https://www.twitch.tv/lonely_millennial' },
    roster: roster('The Lonely Millenial', [['Mod One', 610], ['Mod Two', 480], ['Viewer A', 270], ['Viewer B', 240]]),
  },
  {
    tag: 'JR',
    name: 'The DougyJR Community',
    kind: 'community',
    type: 'creator',
    members: 980,
    open: true,
    boosted: false,
    plutonium: 120,
    caps: 141_500,
    description: { de: 'Die Community von DougyJR.', en: 'The community of DougyJR.' },
    hue: 140,
    logo: '/community/jr-logo.jpg',
    banner: '/community/jr-banner.jpg',
    channels: { youtube: 'https://www.youtube.com/@Dougy-Jr', twitch: 'https://www.twitch.tv/dougyjr' },
    roster: roster('The DougyJR', [['Mod One', 520], ['Mod Two', 430], ['Viewer A', 260], ['Viewer B', 210]]),
  },
  {
    tag: 'NVR',
    name: 'The NVR Kn Community',
    kind: 'community',
    type: 'creator',
    members: 730,
    open: true,
    boosted: false,
    plutonium: 80,
    caps: 96_800,
    description: { de: 'Die Community von NVR Kn.', en: 'The community of NVR Kn.' },
    hue: 28,
    logo: '/community/nvr-logo.jpg',
    banner: '/community/nvr-banner.jpg',
    channels: { youtube: 'https://www.youtube.com/@nvr_kn', twitch: 'https://www.twitch.tv/nvr_kn' },
    roster: roster('The NVR Kn', [['Mod One', 470], ['Mod Two', 390], ['Viewer A', 220], ['Viewer B', 190]]),
  },
  {
    tag: 'GER',
    name: 'German Community',
    kind: 'community',
    type: 'nation',
    members: 5200,
    open: true,
    boosted: false,
    plutonium: 250,
    caps: 402600,
    description: { de: 'Die Community für alle deutschsprachigen OpenFront-Spieler.', en: 'The community for all German-speaking OpenFront players.' },
    hue: 45,
    logo: '/community/ger-logo.svg',
    banner: '/community/ger-banner.svg',
    roster: roster('Community Lead', [['Mod One', 300], ['Mod Two', 260], ['Follower A', 120], ['Follower B', 90]]),
  },
  {
    tag: 'FR',
    name: 'French Community',
    kind: 'community',
    type: 'nation',
    members: 3100,
    open: true,
    boosted: false,
    plutonium: 180,
    caps: 233400,
    description: { de: 'La communauté des joueurs francophones d’OpenFront.', en: 'The community of French-speaking OpenFront players.' },
    hue: 225,
    logo: '/community/fr-logo.svg',
    banner: '/community/fr-banner.svg',
    roster: roster('Chef FR', [['Mod One', 300], ['Mod Two', 260], ['Follower A', 120], ['Follower B', 90]]),
  },
  {
    tag: 'ES',
    name: 'Spanish Community',
    kind: 'community',
    type: 'nation',
    members: 2400,
    open: true,
    boosted: false,
    plutonium: 140,
    caps: 171900,
    description: { de: 'La comunidad de los jugadores hispanohablantes de OpenFront.', en: 'The community of Spanish-speaking OpenFront players.' },
    hue: 50,
    logo: '/community/es-logo.svg',
    banner: '/community/es-banner.svg',
    roster: roster('Jefe ES', [['Mod One', 300], ['Mod Two', 260], ['Follower A', 120], ['Follower B', 90]]),
  },
  {
    tag: 'IT',
    name: 'Italian Community',
    kind: 'community',
    type: 'nation',
    members: 1800,
    open: true,
    boosted: false,
    plutonium: 95,
    caps: 118200,
    description: { de: 'La community dei giocatori italiani di OpenFront.', en: 'The community of Italian OpenFront players.' },
    hue: 140,
    logo: '/community/it-logo.svg',
    banner: '/community/it-banner.svg',
    roster: roster('Capo IT', [['Mod One', 300], ['Mod Two', 260], ['Follower A', 120], ['Follower B', 90]]),
  },
  {
    tag: 'PL',
    name: 'Polish Community',
    kind: 'community',
    type: 'nation',
    members: 1500,
    open: true,
    boosted: false,
    plutonium: 70,
    caps: 88700,
    description: { de: 'Społeczność polskich graczy OpenFront.', en: 'The community of Polish OpenFront players.' },
    hue: 350,
    logo: '/community/pl-logo.svg',
    banner: '/community/pl-banner.svg',
    roster: roster('Szef PL', [['Mod One', 300], ['Mod Two', 260], ['Follower A', 120], ['Follower B', 90]]),
  },
  {
    tag: 'NL',
    name: 'Dutch Community',
    kind: 'community',
    type: 'nation',
    members: 2100,
    open: true,
    boosted: false,
    plutonium: 1732,
    caps: 217_074,
    description: { de: 'Die Community der niederländischen OpenFront-Spieler.', en: 'The community of Dutch OpenFront players.' },
    hue: 22,
    logo: '/community/nl-logo.svg',
    banner: '/community/nl-banner.svg',
    roster: roster('Dutch Lead', [['Mod One', 300], ['Mod Two', 260], ['Follower A', 120], ['Follower B', 90]]),
  },
  {
    tag: 'JRC',
    name: 'The Juniors Clan',
    kind: 'clan',
    members: 58,
    slots: 70,
    rules: [{ title: 'JR Team Games', text: "Don't play Team Games solo while wearing the JR tag. Remove the tag if playing alone." }, { title: 'No Pre-Arranged Teaming', text: 'Zero tolerance for teaming in any match. No pre-arranged teaming in any game mode, including FFA and Team Games.' }, { title: 'Consistent Identity', text: 'Your OpenFront username and Discord server nickname must match exactly.' }, { title: 'Activity Requirement', text: 'New members must reach JR Bronze (25 JR-tagged games) within 30 days of joining or risk removal for inactivity.' }, { title: 'Represent JR in the JR Server', text: 'JR Core members must not use or promote another clan tag in their nickname within the JR server. You are free to represent other clans outside of the JR server.' }, { title: 'Play to Win', text: 'Always make a genuine effort to win and compete at your best.' }, { title: 'Grow the Community', text: 'Respect others, play fair, and help grow the OpenFront community.' }],
    reqs: { minLevel: 10 },
    tax: { percent: 2, period: 'month' },
    open: false,
    boosted: true,
    plutonium: 320,
    caps: 41_800,
    elo: 1688,
    description: { de: 'Der Clan rund um DougyJR. Bewerbung über das Ticket-System.', en: 'The clan around DougyJR. Apply through the ticket system.' },
    hue: 200,
    logo: '/community/jr-logo.jpg',
    banner: '/community/jr-banner.jpg',
    roster: roster('Dougy', [['Officer A', 410], ['Officer B', 380], ['Member A', 170], ['Member B', 150]]),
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
    elo: 1840,
    description: { de: 'Cynosure [CYN]: der deutschsprachige OpenFront-Clan mit eigener Seite, Events und Statistiken.', en: 'Cynosure [CYN]: the OpenFront clan with its own site, events and statistics.' },
    hue: 215,
    slots: 50,
    rules: [{ title: 'Respekt', text: 'Kein Beleidigen, kein Spam.' }, { title: 'Kein Teaming gegen Clan-Mitglieder' }, { title: 'Aktiv bleiben', text: 'Mindestens einmal pro Woche spielen.' }],
    reqs: { minWins: 50, minLevel: 10 },
    tax: { percent: 2, period: 'week' },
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
    elo: 1755,
    description: { de: 'Fast voll: nur noch 3 Plätze frei.', en: 'Almost full: only 3 spots left.' },
    hue: 190,
    slots: 100,
    rules: [{ title: 'No cheating or botting' }, { title: 'Follow the leaders in clan wars' }],
    reqs: { minWins: 100, minLevel: 20 },
    tax: { percent: 5, period: 'day' },
    roster: roster('Vanguard Lead', [['Officer A', 480], ['Officer B', 450], ['Member A', 200], ['Member B', 180]]),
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
    elo: 1602,
    description: { de: 'Ein lockerer Clan für alle Modi.', en: 'A relaxed clan for every mode.' },
    hue: 335,
    slots: 70,
    reqs: { minLevel: 30 },
    tax: { percent: 0, period: 'week' },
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
    elo: 1320,
    description: { de: 'Wir senden voll. Open für alle, die Spaß haben wollen.', en: 'We full send. Open to everybody who wants to have fun.' },
    hue: 100,
    slots: 90,
    rules: [{ title: 'Have fun, no toxicity' }],
    tax: { percent: 10, period: 'month' },
    roster: roster('Full Sender', [['Officer A', 440], ['Officer B', 410], ['Member A', 210], ['Member B', 190]]),
  },
  {
    tag: 'PIXL',
    name: 'Pixel Raiders',
    kind: 'clan',
    members: 3,
    slots: 10,
    open: true,
    boosted: false,
    plutonium: 0,
    caps: 120,
    elo: 1390,
    description: { de: 'Ganz neuer Clan, 3 von 10 Plätzen belegt.', en: 'Brand new clan, 3 of 10 slots taken.' },
    hue: 300,
    roster: roster('Pixel Boss', [['Officer A', 90], ['Officer B', 70], ['Member A', 40], ['Member B', 30]]),
  },
  {
    tag: 'NOVA',
    name: 'Nova Squad',
    kind: 'clan',
    members: 9,
    slots: 10,
    open: true,
    boosted: false,
    plutonium: 40,
    caps: 2300,
    elo: 1250,
    description: { de: 'Kleiner Clan, fast voll (9 / 10).', en: 'Small clan, almost full (9 / 10).' },
    hue: 185,
    roster: roster('Nova Lead', [['Officer A', 90], ['Officer B', 70], ['Member A', 40], ['Member B', 30]]),
  },
  {
    tag: 'WOLF',
    name: 'Wolfpack',
    kind: 'clan',
    members: 17,
    slots: 20,
    rules: [{ title: 'Pack first', text: 'Play together, win together.' }],
    reqs: { minLevel: 15 },
    tax: { percent: 4, period: 'week' },
    open: true,
    boosted: true,
    plutonium: 150,
    caps: 9800,
    elo: 1540,
    description: { de: 'Rudel mit 20 Plätzen.', en: 'A pack with 20 slots.' },
    hue: 240,
    roster: roster('Alpha Wolf', [['Officer A', 90], ['Officer B', 70], ['Member A', 40], ['Member B', 30]]),
  },
  {
    tag: 'TKO',
    name: 'Tokyo Drift',
    kind: 'clan',
    members: 30,
    slots: 30,
    rules: [{ title: 'Be on time for scrims' }],
    reqs: { minWins: 150 },
    tax: { percent: 3, period: 'week' },
    open: false,
    boosted: false,
    plutonium: 310,
    caps: 18450,
    elo: 1540,
    description: { de: 'Voll (30 / 30). Beitritt nur auf Einladung.', en: 'Full (30 / 30). Invite only.' },
    hue: 350,
    roster: roster('Drift King', [['Officer A', 90], ['Officer B', 70], ['Member A', 40], ['Member B', 30]]),
  },
  {
    tag: 'BRIT',
    name: 'Britannia',
    kind: 'clan',
    members: 34,
    slots: 40,
    tax: { percent: 1, period: 'month' },
    open: true,
    boosted: true,
    plutonium: 420,
    caps: 31200,
    elo: 1100,
    description: { de: 'Mittelgroßer Clan mit 40 Plätzen.', en: 'A mid-sized clan with 40 slots.' },
    hue: 55,
    roster: roster('Brit Lead', [['Officer A', 90], ['Officer B', 70], ['Member A', 40], ['Member B', 30]]),
  },
  {
    tag: 'SHDW',
    name: 'Shadow Order',
    kind: 'clan',
    members: 22,
    slots: 40,
    rules: [{ title: 'We recruit after a short trial' }, { title: 'No clan hopping' }],
    reqs: { minWins: 100, message: true },
    tax: { percent: 7, period: 'month' },
    open: false,
    boosted: false,
    plutonium: 210,
    caps: 14700,
    elo: 1475,
    description: { de: 'Nur auf Einladung, wir suchen gezielt Leute.', en: 'Invite only, we pick our people.' },
    hue: 275,
    roster: roster('Shadow Lead', [['Officer A', 120], ['Officer B', 90], ['Member A', 50], ['Member B', 40]]),
  },
  {
    tag: 'IRON',
    name: 'Iron Circle',
    kind: 'clan',
    members: 55,
    slots: 60,
    rules: [{ title: 'Be active', text: 'At least 5 days a week.' }, { title: 'Voice chat', text: 'Required in clan games.' }, { title: 'No alt accounts' }],
    reqs: { minWins: 500, minLevel: 40, message: true },
    tax: { percent: 6, period: 'day' },
    open: false,
    boosted: false,
    plutonium: 380,
    caps: 48900,
    elo: 1688,
    description: { de: 'Eingeschworener Clan, Beitritt nur auf Anfrage.', en: 'A tight clan, join by request only.' },
    hue: 200,
    roster: roster('Iron Lead', [['Officer A', 120], ['Officer B', 90], ['Member A', 50], ['Member B', 40]]),
  },
  {
    tag: 'ELITE',
    name: 'Elite Few',
    kind: 'clan',
    members: 8,
    slots: 10,
    rules: [{ title: 'Top players only' }],
    reqs: { minWins: 2000, minLevel: 80, message: true },
    open: false,
    boosted: false,
    plutonium: 60,
    caps: 5200,
    elo: 1912,
    description: { de: 'Klein und exklusiv: 10 Plätze, nur auf Einladung.', en: 'Small and exclusive: 10 slots, invite only.' },
    hue: 45,
    roster: roster('Elite One', [['Officer A', 120], ['Officer B', 90], ['Member A', 50], ['Member B', 40]]),
  },
]
