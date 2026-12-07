import { describe, expect, it } from 'vitest'
// @ts-expect-error plain .mjs module shared with the GitHub Actions scripts
import { boardFromRuns } from '../../scripts/lib/speedrunBoard.mjs'
import { matchSeconds } from './replaySimCore'

describe('match clock', () => {
  it('starts at the player\'s spawn, not at a fixed tick', () => {
    expect(matchSeconds(50, null)).toBe(0) // still picking the spawn
    expect(matchSeconds(108, 108)).toBe(0)
    // spawned after 10.8 s: 3:00 of match clock is tick 108 + 1800, not tick 1900
    expect(matchSeconds(108 + 1800, 108)).toBe(180)
    expect(matchSeconds(1900, 108)).toBeLessThan(180)
    // spawned at once: 3:00 is tick 1800, well before the old tick 1900
    expect(matchSeconds(1800, 0)).toBe(180)
  })
})

describe('speedrun board from the runs', () => {
  const runs = [
    { game_id: 'a', seconds: 320, tiles3min_percent: 12.1, metric_version: 2 },
    { game_id: 'b', seconds: 296, tiles3min_percent: 16.3, metric_version: 2 },
    { game_id: 'c', seconds: 340, tiles3min_percent: 18.9, metric_version: 1 }, // old metric: its share is not trusted
  ]
  it('fastest time and best land share can come from different games', () => {
    const board = boardFromRuns(runs, null)
    expect(board).toEqual({ game_id: 'b', seconds: 296, tiles3min_percent: 16.3 })
    expect(boardFromRuns([{ game_id: 'a', seconds: 320, tiles3min_percent: 12.1, metric_version: 2 }, { game_id: 'd', seconds: 330, tiles3min_percent: 17.2, metric_version: 2 }], null)).toEqual({ game_id: 'a', seconds: 320, tiles3min_percent: 17.2 })
  })
  it('a board game that is not stored as a run yet still competes for the time, but its old share is dropped', () => {
    expect(boardFromRuns([{ game_id: 'a', seconds: 320, tiles3min_percent: 12.1, metric_version: 2 }], { game_id: 'z', seconds: 300 })).toEqual({ game_id: 'z', seconds: 300, tiles3min_percent: 12.1 })
    expect(boardFromRuns([], { game_id: 'z', seconds: 300 })).toEqual({ game_id: 'z', seconds: 300, tiles3min_percent: null })
  })
  it('nothing at all gives no row', () => {
    expect(boardFromRuns([], null)).toBeNull()
  })
})
