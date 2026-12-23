// A small animated GIF writer for the overlay download (no library): one shared palette of 255 colours, and each
// picture only stores what changed since the one before (the rest is see-through), which keeps the file small.

const SEE_THROUGH = 255

/** Up to 255 colours that fit the sample pictures (RGBA), by median cut. */
export function buildPalette(samples: Uint8ClampedArray[]): number[][] {
  const buckets = new Map<number, [number, number, number, number]>() // key -> sum r, g, b and count
  for (const data of samples) {
    for (let i = 0; i < data.length; i += 4) {
      const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3)
      const b = buckets.get(key)
      if (b) {
        b[0] += data[i]
        b[1] += data[i + 1]
        b[2] += data[i + 2]
        b[3]++
      } else buckets.set(key, [data[i], data[i + 1], data[i + 2], 1])
    }
  }
  const colours = [...buckets.values()].map(([r, g, b, n]) => [r / n, g / n, b / n, n])
  const boxes = [colours]
  const spread = (box: number[][]) => {
    let best = { range: 0, channel: 0 }
    for (let c = 0; c < 3; c++) {
      let min = 255
      let max = 0
      for (const colour of box) {
        if (colour[c] < min) min = colour[c]
        if (colour[c] > max) max = colour[c]
      }
      if (max - min > best.range) best = { range: max - min, channel: c }
    }
    return best
  }
  while (boxes.length < SEE_THROUGH) {
    // split the box where splitting helps most: wide in colour, and many pixels
    let pick = -1
    let score = 0
    let channel = 0
    boxes.forEach((box, i) => {
      if (box.length < 2) return
      const s = spread(box)
      const value = s.range * Math.sqrt(box.reduce((n, c) => n + c[3], 0))
      if (value > score) [pick, score, channel] = [i, value, s.channel]
    })
    if (pick < 0) break
    const box = boxes[pick].sort((a, b) => a[channel] - b[channel])
    const half = box.reduce((n, c) => n + c[3], 0) / 2
    let cut = 0
    for (let seen = 0; cut < box.length - 1 && seen < half; cut++) seen += box[cut][3]
    cut = Math.max(1, Math.min(box.length - 1, cut))
    boxes.splice(pick, 1, box.slice(0, cut), box.slice(cut))
  }
  return boxes.map((box) => {
    const n = box.reduce((sum, c) => sum + c[3], 0)
    return [0, 1, 2].map((c) => Math.round(box.reduce((sum, colour) => sum + colour[c] * colour[3], 0) / n))
  })
}

/** LZW as GIF wants it (8 bit), already cut into sub-blocks. */
function compress(pixels: Uint8Array): number[] {
  const CLEAR = 256
  const END = 257
  const out: number[] = []
  let bits = 0
  let held = 0
  let size = 9
  const emit = (code: number) => {
    held |= code << bits
    bits += size
    while (bits >= 8) {
      out.push(held & 255)
      held >>= 8
      bits -= 8
    }
  }
  let table = new Map<number, number>()
  let next = END + 1
  emit(CLEAR)
  let prefix = pixels[0]
  for (let i = 1; i < pixels.length; i++) {
    const key = (prefix << 8) | pixels[i]
    const known = table.get(key)
    if (known !== undefined) {
      prefix = known
      continue
    }
    emit(prefix)
    if (next === 4096) {
      emit(CLEAR)
      table = new Map()
      next = END + 1
      size = 9
    } else {
      if (next >= 1 << size) size++
      table.set(key, next++)
    }
    prefix = pixels[i]
  }
  emit(prefix)
  emit(END)
  if (bits > 0) out.push(held & 255)
  const blocks: number[] = []
  for (let i = 0; i < out.length; i += 255) {
    const part = out.slice(i, i + 255)
    blocks.push(part.length, ...part)
  }
  blocks.push(0)
  return blocks
}

export function gifWriter(width: number, height: number, palette: number[][], delayMs: number) {
  const parts: Uint8Array[] = []
  const word = (n: number) => [n & 255, (n >> 8) & 255]
  const text = (s: string) => [...s].map((c) => c.charCodeAt(0))
  const table = Array.from({ length: 256 }, (_, i) => palette[i] ?? [0, 0, 0]).flat()
  // header, screen with a 256 colour table, and "repeat forever"
  parts.push(new Uint8Array([...text('GIF89a'), ...word(width), ...word(height), 0xf7, 0, 0, ...table, 0x21, 0xff, 11, ...text('NETSCAPE2.0'), 3, 1, 0, 0, 0]))

  const nearest = new Int16Array(1 << 18).fill(-1)
  const index = (r: number, g: number, b: number) => {
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2)
    if (nearest[key] < 0) {
      let best = 0
      let distance = Infinity
      for (let i = 0; i < palette.length; i++) {
        const d = 2 * (palette[i][0] - r) ** 2 + 4 * (palette[i][1] - g) ** 2 + 3 * (palette[i][2] - b) ** 2
        if (d < distance) [best, distance] = [i, d]
      }
      nearest[key] = best
    }
    return nearest[key]
  }

  let before: Uint8Array | null = null
  return {
    /** Adds one picture (RGBA, width x height). */
    add(data: Uint8ClampedArray) {
      const now = new Uint8Array(width * height)
      for (let i = 0; i < now.length; i++) now[i] = index(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])
      // the smallest rectangle around everything that changed
      let left = width
      let top = height
      let right = -1
      let bottom = -1
      for (let y = 0, i = 0; y < height; y++) {
        for (let x = 0; x < width; x++, i++) {
          if (before && before[i] === now[i]) continue
          if (x < left) left = x
          if (x > right) right = x
          if (y < top) top = y
          if (y > bottom) bottom = y
        }
      }
      if (right < 0) left = top = right = bottom = 0 // nothing changed: one pixel carries the pause
      const w = right - left + 1
      const h = bottom - top + 1
      const pixels = new Uint8Array(w * h)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y + top) * width + x + left
          pixels[y * w + x] = before && before[i] === now[i] ? SEE_THROUGH : now[i]
        }
      }
      before = now
      parts.push(
        new Uint8Array([0x21, 0xf9, 4, 0x05, ...word(Math.round(delayMs / 10)), SEE_THROUGH, 0, 0x2c, ...word(left), ...word(top), ...word(w), ...word(h), 0, 8]),
        new Uint8Array(compress(pixels)),
      )
    },
    finish(): Uint8Array {
      const all = [...parts, new Uint8Array([0x3b])]
      const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0))
      let at = 0
      for (const p of all) {
        out.set(p, at)
        at += p.length
      }
      return out
    },
  }
}
