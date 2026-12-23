import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const code = readFileSync('public/boot-guard.js', 'utf8')
const SCRIPT = 'https://cynclan.com/assets/index-abc.js'

/** Runs the guard against a fake page and returns the handles to poke it with. */
function load(types: string[]) {
  const listeners: Record<string, (e: unknown) => void> = {}
  const stored = new Map<string, string>()
  const reload = vi.fn()
  let call = 0
  const fetch = vi.fn(async () => {
    const type = types[Math.min(call++, types.length - 1)]
    return { ok: true, headers: { get: () => type } }
  })
  new Function('window', 'document', 'sessionStorage', 'location', 'fetch', code)(
    { addEventListener: (name: string, fn: (e: unknown) => void) => (listeners[name] = fn) },
    { querySelectorAll: () => [{ src: SCRIPT }, { href: 'https://fonts.googleapis.com/css2' }] },
    { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v) },
    { reload },
    fetch,
  )
  return { listeners, fetch, reload }
}

describe('boot guard', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-23T12:00:00Z') })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('fetches a broken script past the cache and reloads once', async () => {
    const page = load(['text/javascript'])
    page.listeners.error({ target: { src: SCRIPT } })
    page.listeners.error({ target: { src: SCRIPT } })
    await vi.runAllTimersAsync()
    expect(page.fetch.mock.calls).toEqual([[SCRIPT, { cache: 'reload' }]])
    expect(page.reload).toHaveBeenCalledTimes(1)
  })

  it('waits while the server still answers with the start page', async () => {
    const page = load(['text/html', 'text/html', 'text/javascript'])
    page.listeners.error({ target: { src: SCRIPT } })
    await vi.advanceTimersByTimeAsync(5000)
    expect(page.reload).not.toHaveBeenCalled()
    await vi.runAllTimersAsync()
    expect(page.fetch).toHaveBeenCalledTimes(3)
    expect(page.reload).toHaveBeenCalledTimes(1)
  })

  it('gives up without reloading when the file never comes back', async () => {
    const page = load(['text/html'])
    page.listeners.error({ target: { src: SCRIPT } })
    await vi.runAllTimersAsync()
    expect(page.fetch).toHaveBeenCalledTimes(6)
    expect(page.reload).not.toHaveBeenCalled()
  })

  it('also repairs a page that is loaded on demand, and ignores other files', async () => {
    const page = load(['text/javascript'])
    page.listeners.error({ target: { src: 'https://cdn.discordapp.com/avatars/1.png' } })
    expect(page.fetch).not.toHaveBeenCalled()
    page.listeners['vite:preloadError']({ payload: new Error('Failed to fetch dynamically imported module: https://cynclan.com/assets/Overlay-xyz.js') })
    await vi.runAllTimersAsync()
    expect(page.fetch).toHaveBeenCalledWith('https://cynclan.com/assets/Overlay-xyz.js', { cache: 'reload' })
    expect(page.reload).toHaveBeenCalledTimes(1)
  })
})
