import { describe, expect, it } from 'vitest'
import { buildPalette, gifWriter } from './gif'

/** A minimal reader for the files gifWriter makes: replays the pictures onto a screen of palette colours. */
function read(file: Uint8Array) {
  const word = (at: number) => file[at] | (file[at + 1] << 8)
  const width = word(6)
  const height = word(8)
  const palette = Array.from({ length: 256 }, (_, i) => [...file.slice(13 + i * 3, 16 + i * 3)])
  let at = 13 + 768
  const screen = new Uint8Array(width * height)
  const frames: number[][][] = []
  let delay = 0
  const skipBlocks = () => {
    while (file[at]) at += file[at] + 1
    at++
  }
  while (file[at] !== 0x3b) {
    if (file[at] === 0x21) {
      if (file[at + 1] === 0xf9) delay = word(at + 4)
      at += 2
      skipBlocks()
      continue
    }
    const [left, top, w, h] = [word(at + 1), word(at + 3), word(at + 5), word(at + 7)]
    at += 11
    const data: number[] = []
    while (file[at]) {
      data.push(...file.slice(at + 1, at + 1 + file[at]))
      at += file[at] + 1
    }
    at++
    const pixels: number[] = []
    let table: number[][] = []
    let size = 9
    let bit = 0
    let before: number[] | null = null
    for (;;) {
      let code = 0
      for (let i = 0; i < size; i++, bit++) code |= ((data[bit >> 3] >> (bit & 7)) & 1) << i
      if (code === 256) {
        table = Array.from({ length: 258 }, (_, i) => [i])
        size = 9
        before = null
        continue
      }
      if (code === 257) break
      const entry: number[] = code < table.length ? table[code] : [...before!, before![0]]
      pixels.push(...entry)
      if (before && table.length < 4096) {
        table.push([...before, entry[0]])
        if (table.length === 1 << size && size < 12) size++
      }
      before = entry
    }
    expect(pixels.length).toBe(w * h)
    pixels.forEach((p, i) => {
      if (p !== 255) screen[(top + Math.floor(i / w)) * width + left + (i % w)] = p
    })
    frames.push([...screen].map((p) => palette[p]))
  }
  return { width, height, frames, delay }
}

const picture = (width: number, height: number, colour: (i: number) => number[]) => {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) data.set([...colour(i), 255], i * 4)
  return data
}

describe('gif writer', () => {
  // 40 well separated colours, so every one of them survives the palette exactly
  const colour = (n: number) => [(n % 4) * 64, (Math.floor(n / 4) % 5) * 48, Math.floor(n / 20) * 96]

  it('gives back the pictures, also with more codes than one table holds', () => {
    let seed = 7
    const noise = Array.from({ length: 300 * 100 }, () => (seed = (seed * 48271) % 2147483647) % 40)
    const first = picture(300, 100, (i) => colour(noise[i]))
    const second = picture(300, 100, (i) => colour(i % 300 < 20 ? (noise[i] + 1) % 40 : noise[i]))
    const writer = gifWriter(300, 100, buildPalette([first, second]), 100)
    writer.add(first)
    writer.add(second)
    writer.add(second)
    const gif = read(writer.finish())
    expect([gif.width, gif.height, gif.delay, gif.frames.length]).toEqual([300, 100, 10, 3])
    const rgb = (data: Uint8ClampedArray) => Array.from({ length: 300 * 100 }, (_, i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]])
    expect(gif.frames[0]).toEqual(rgb(first))
    expect(gif.frames[1]).toEqual(rgb(second))
    expect(gif.frames[2]).toEqual(rgb(second))
  })

  it('never uses more than 255 colours, the last one stays see-through', () => {
    const many = picture(256, 64, (i) => [i % 256, (i >> 8) * 4, (i * 7) % 256])
    expect(buildPalette([many]).length).toBe(255)
  })
})
