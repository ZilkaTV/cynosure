import { describe, expect, it } from 'vitest'
// @ts-expect-error the Worker modules are plain JavaScript without type declarations
import { stepLimited } from '../../worker/boosters.js'

const stats = (o: Partial<Record<string, number>> = {}) => ({ COM: 60, INT: 60, ECO: 60, SPE: 60, DEF: 60, ATK: 60, ...o })

describe('card update steps', () => {
  it('stores the values as they are for a first card', () => {
    expect(stepLimited(null, stats({ SPE: 99 }))).toEqual({ stats: stats({ SPE: 99 }), clamped: false })
  })

  it('keeps small changes', () => {
    const r = stepLimited(stats(), stats({ SPE: 85, DEF: 40 }))
    expect(r.clamped).toBe(false)
    expect(r.stats).toEqual(stats({ SPE: 85, DEF: 40 }))
  })

  it('takes a big jump in steps of 30 instead of refusing it (a first speedrun lifts SPE from 46 to 99)', () => {
    const r = stepLimited(stats({ SPE: 46 }), stats({ SPE: 99 }))
    expect(r.clamped).toBe(true)
    expect(r.stats.SPE).toBe(76)
    expect(stepLimited(r.stats, stats({ SPE: 99 })).stats.SPE).toBe(99)
  })

  it('limits a fall in the same way and leaves the other values alone', () => {
    const r = stepLimited(stats({ INT: 95 }), stats({ INT: 50, COM: 61 }))
    expect(r.stats.INT).toBe(65)
    expect(r.stats.COM).toBe(61)
    expect(r.clamped).toBe(true)
  })
})
