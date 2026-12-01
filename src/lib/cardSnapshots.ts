import { useEffect, useState } from 'react'
import type { CardSnapshot, CardStat } from './playerCard'

// The monthly update of a card (the Worker side is worker/boosters.js): the values of the card stay as they were until the member updates it,
// once a month; then the green + and red - numbers show what changed.

/** The month in Berlin (YYYY-MM), like the server counts it. */
export function berlinMonth(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(now).slice(0, 7)
}
/** The first day of the next month, for the text under the update button. */
export function nextUpdateDate(now = new Date()): Date {
  const [y, m] = berlinMonth(now).split('-').map(Number)
  return new Date(Date.UTC(y, m, 1, 12))
}

export async function fetchSnapshots(): Promise<Record<string, CardSnapshot>> {
  try {
    const res = await fetch('/api/cards/snapshots', { credentials: 'same-origin' })
    if (!res.ok) return {}
    const j = (await res.json()) as { snapshots: Record<string, { month: string; stats: Record<CardStat, number>; prev: Record<CardStat, number> | null; at: string }> }
    return j.snapshots ?? {}
  } catch {
    return {}
  }
}

/** Has this member updated (trained) the own card this month? For the monthly quest. */
export async function cardTrainedThisMonth(openfrontId: string): Promise<boolean> {
  return (await fetchSnapshots())[openfrontId]?.month === berlinMonth()
}

const overallOf = (stats: Record<CardStat, number>) => Math.round(Object.values(stats).reduce((a, b) => a + b, 0) / Object.values(stats).length)

let overallCache: { at: number; map: Map<string, number> } | null = null
/** The overall rating of every member's trained card (the card as it was at the last monthly update), for the card badge; null while it loads. */
export function useCardOverall(enabled = true): Map<string, number> | null {
  const [map, setMap] = useState<Map<string, number> | null>(overallCache && Date.now() - overallCache.at < 300_000 ? overallCache.map : null)
  useEffect(() => {
    if (!enabled || (overallCache && Date.now() - overallCache.at < 300_000)) return
    let alive = true
    void fetchSnapshots().then((s) => {
      overallCache = { at: Date.now(), map: new Map(Object.entries(s).map(([id, snap]) => [id, overallOf(snap.stats)])) }
      if (alive) setMap(overallCache.map)
    })
    return () => {
      alive = false
    }
  }, [enabled])
  return map
}

/** Updates the own card with the values right now. Null when it worked, otherwise what is wrong. */
export async function updateCardSnapshot(stats: Record<CardStat, number>): Promise<{ error: string | null; clamped: boolean }> {
  try {
    const res = await fetch('/api/cards/update', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stats }) })
    const body = (await res.json().catch(() => null)) as { error?: string; clamped?: boolean } | null
    if (res.ok) return { error: null, clamped: body?.clamped === true }
    return { error: body?.error ?? 'failed', clamped: false }
  } catch {
    return { error: 'failed', clamped: false }
  }
}
