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
  /** Channel banner of a community (clans get theirs from their leader). */
  banner?: string
  /** Communities belong to a YouTuber / streamer. */
  channels?: { youtube: string; twitch?: string }
  /** Member slots of a clan: starts at 10, the leader buys +10 for 100 Plutonium up to 100. */
  slots?: number
  discord?: string
  roster: DemoMember[]
}

export const CLAN_LIMIT = 100
export const SLOT_START = 10
export const SLOT_STEP = 10
export const UPGRADE_COST = 100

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
    logo: '/community/un-logo.jpg',
    banner: '/community/un-banner.jpg',
    channels: { youtube: 'https://www.youtube.com/@ultimus_rex40', twitch: 'https://www.twitch.tv/ultimus_rex' },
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
    logo: '/community/roys-logo.jpg',
    banner: '/community/roys-banner.jpg',
    channels: { youtube: 'https://www.youtube.com/@Lonely_Millennial', twitch: 'https://www.twitch.tv/lonely_millennial' },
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
    logo: '/community/jr-logo.jpg',
    banner: '/community/jr-banner.jpg',
    channels: { youtube: 'https://www.youtube.com/@Dougy-Jr' },
    roster: roster('The DougyJR', [['Mod One', 520], ['Mod Two', 430], ['Viewer A', 260], ['Viewer B', 210]]),
  },
  {
    tag: 'NVR',
    name: 'The NVR Kn Community',
    kind: 'community',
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
    slots: 50,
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
    slots: 100,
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
    slots: 100,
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
    slots: 70,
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
    slots: 90,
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
    open: true,
    boosted: true,
    plutonium: 150,
    caps: 9800,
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
    open: false,
    boosted: false,
    plutonium: 310,
    caps: 18450,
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
    open: true,
    boosted: true,
    plutonium: 420,
    caps: 31200,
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
    open: false,
    boosted: false,
    plutonium: 210,
    caps: 14700,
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
    open: false,
    boosted: false,
    plutonium: 380,
    caps: 48900,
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
    open: false,
    boosted: false,
    plutonium: 60,
    caps: 5200,
    description: { de: 'Klein und exklusiv: 10 Plätze, nur auf Einladung.', en: 'Small and exclusive: 10 slots, invite only.' },
    hue: 45,
    roster: roster('Elite One', [['Officer A', 120], ['Officer B', 90], ['Member A', 50], ['Member B', 40]]),
  },
]
