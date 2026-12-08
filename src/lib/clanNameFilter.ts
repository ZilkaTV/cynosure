// Filter for clan / community names and tags (Development > Clan & Community prototype).
// Blocks hate symbols and extremist words, slurs and insults, in German and English. Spelling tricks are normalised first:
// capital letters, accents, spaces and punctuation, leetspeak (n4z1) and repeated letters (nazzzi).

function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[0]/g, 'o')
    .replace(/[@4]/g, 'a')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/[5$]/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z0-9]/g, '')
}
const collapse = (s: string) => s.replace(/(.)\1+/g, '$1')

/** Long, distinctive words: blocked anywhere inside the text (compared with repeated letters collapsed). */
const CONTAINS = [
  'nazi', 'hitler', 'goebbels', 'himmler', 'siegheil', 'hakenkreuz', 'swastika', 'whitepower', 'whitepride', 'nsdap', 'thirdreich', 'drittesreich', 'judenhass', 'holohoax',
  'nigger', 'nigga', 'faggot', 'retard', 'tranny', 'schwuchtel', 'neger', 'kanake', 'zigeuner',
  'fuck', 'bitch', 'asshole', 'dickhead', 'bastard', 'whore',
  'wichser', 'arschloch', 'hurensohn', 'fotze', 'schlampe', 'scheisse', 'drecksau', 'missgeburt', 'behindert', 'vollidiot',
  'vergewalt', 'rapist', 'paedo', 'kinderficker',
].map((w) => collapse(norm(w)))

/** Strings where the number of letters matters, so they are searched without collapsing. */
const CONTAINS_EXACT = ['kkk']

/** Short or ambiguous words: blocked only as a whole word (or as the whole tag), so names like "Crisis" or "Torpedo" stay fine. */
const WHOLE = ['ss', '88', 'sex', 'porn', 'rape', 'ass', 'dick', 'cock', 'cum', 'tits', 'piss', 'fag', 'kike', 'hure', 'spast', 'spasti', 'nutte', 'anal', 'anus', 'penis', 'vagina', 'slut', 'cunt', 'isis', 'pedo']

/** True when the text contains a word that is not allowed in a clan name or tag. */
export function hasForbiddenWord(text: string): boolean {
  const flat = norm(text)
  if (CONTAINS_EXACT.some((w) => flat.includes(w)) || text.replace(/\D/g, '').includes('1488')) return true
  const collapsed = collapse(flat)
  if (CONTAINS.some((w) => collapsed.includes(w))) return true
  const words = text.split(/[^\p{L}\p{N}@$!|]+/u).filter(Boolean)
  return words.some((w) => {
    const n = norm(w)
    const c = collapse(n)
    return WHOLE.some((t) => n === t || (collapse(t) === t && c === t))
  })
}
