import { describe, expect, it } from 'vitest'
import { hasForbiddenWord } from './clanNameFilter'

describe('clan name filter', () => {
  it('blocks hate words, also with spelling tricks', () => {
    for (const t of ['Nazi', 'N4Z1', 'n a z i', 'Naaazzzi Clan', 'Hitler Youth', 'H!tler', 'Sieg Heil', 'KKK', 'SS', 'Team 1488', 'White Power']) {
      expect(hasForbiddenWord(t), t).toBe(true)
    }
  })
  it('blocks insults in German and English', () => {
    for (const t of ['Fuck Clan', 'f u c k', 'Arschloch', 'Wichser United', 'Hurensohn', 'Scheiße', 'Bitch Squad', 'Missgeburt']) {
      expect(hasForbiddenWord(t), t).toBe(true)
    }
  })
  it('lets normal names through', () => {
    for (const t of ['Cynosure', 'CYN', 'Crisis Team', 'Torpedo', 'Assassins', 'Scunthorpe United', 'Dutch Community', 'GER', 'AXIS Vanguard', 'Full Send Clan', 'Class', 'Passage']) {
      expect(hasForbiddenWord(t), t).toBe(false)
    }
  })
  it('blocks short words only as a whole', () => {
    expect(hasForbiddenWord('ASS')).toBe(true)
    expect(hasForbiddenWord('Pass Club')).toBe(false)
    expect(hasForbiddenWord('ISIS')).toBe(true)
    expect(hasForbiddenWord('Crisis')).toBe(false)
  })
})
