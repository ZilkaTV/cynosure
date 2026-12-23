// "Save as GIF" for the classic stream overlay: redraws what is on the page onto a canvas, picture by picture, and
// writes them as an animated GIF. Positions, colours and texts are read from the rendered overlay, so the GIF follows
// every setting; only the moving things (glow, light, stone, glints, the page swipe) are worked out here from the time,
// matching the animations in index.css.
import { buildPalette, gifWriter } from './gif'

const SCALE = 2 // drawn at twice the 1x size, like the overlay in OBS
const PAD = 10
const BACKGROUND = '#111216'
const LOOP = 3.2 // seconds, the frame's animation
const DELAY = 100

const colours = (css: string) => css.match(/rgba?\([^)]*\)/g) ?? []
const ease = (p: number) => (p <= 0 ? 0 : p >= 1 ? 1 : p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2)
const pulse = (t: number) => 0.45 + 0.45 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / LOOP))

interface Scene {
  ctx: CanvasRenderingContext2D
  origin: { x: number; y: number }
  images: Map<string, HTMLImageElement>
  time: number
}

/** Own copies of the pictures, asked for in a way that leaves the canvas readable. */
async function loadImages(root: HTMLElement): Promise<Map<string, HTMLImageElement>> {
  const images = new Map<string, HTMLImageElement>()
  await Promise.all(
    [...new Set([...root.querySelectorAll('img')].map((i) => i.src))].map(
      (src) =>
        new Promise<void>((done) => {
          const image = new Image()
          image.crossOrigin = 'anonymous'
          image.onload = () => {
            images.set(src, image)
            done()
          }
          image.onerror = () => done()
          image.src = src
        }),
    ),
  )
  return images
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(radius, w / 2, h / 2)))
}

function drawText(scene: Scene, node: Text, css: CSSStyleDeclaration) {
  const raw = (node.textContent ?? '').replace(/\s+/g, ' ')
  if (!raw.trim()) return
  const range = document.createRange()
  range.selectNodeContents(node)
  const r = range.getBoundingClientRect()
  const { ctx, origin } = scene
  const text = css.textTransform === 'uppercase' ? raw.toUpperCase() : raw
  ctx.save()
  ctx.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`
  ctx.fillStyle = css.color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const m = ctx.measureText(text)
  const shadow = css.textShadow !== 'none' ? colours(css.textShadow)[0] : undefined
  if (shadow) {
    ctx.shadowColor = shadow
    ctx.shadowOffsetY = SCALE
    ctx.shadowBlur = 3 * SCALE
  }
  // the page sets digits to equal widths, a canvas cannot: spread the difference so the text fills the same room
  const missing = r.width - m.width
  if (/\d/.test(text) && missing > 0 && missing < r.width * 0.3) ctx.letterSpacing = `${missing / text.length}px`
  const baseline = r.top - origin.y + (r.height + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2
  ctx.fillText(text, r.left - origin.x + r.width / 2, baseline)
  ctx.restore()
}

/** The division plate under the stone. */
function drawSvg({ ctx }: Scene, svg: Element, x: number, y: number, width: number) {
  ctx.save()
  ctx.translate(x, y)
  const scale = width / 464
  ctx.scale(scale, scale)
  for (const part of svg.children) {
    ctx.fillStyle = part.getAttribute('fill') ?? '#fff'
    if (part.tagName === 'path') ctx.fill(new Path2D(part.getAttribute('d') ?? ''))
    if (part.tagName === 'text') {
      ctx.font = `700 ${part.getAttribute('font-size')}px Cinzel, serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      ctx.fillText(part.textContent?.trim() ?? '', Number(part.getAttribute('x')), Number(part.getAttribute('y')))
    }
  }
  ctx.restore()
}

/** The moving parts of the frame. Returns false for everything else. */
function drawEffect(scene: Scene, el: HTMLElement, x: number, y: number, w: number, h: number): boolean {
  const { ctx, images, time } = scene
  if (el.classList.contains('crest-halo')) {
    const image = images.get((el as HTMLImageElement).src)
    if (image && 'filter' in ctx) {
      ctx.save()
      ctx.globalAlpha = pulse(time)
      ctx.filter = `blur(${5 * SCALE}px) brightness(1.25)`
      ctx.drawImage(image, x, y, w, h)
      ctx.restore()
    }
    return true
  }
  if (el.classList.contains('crest-shine')) {
    const url = /url\("?([^")]+)"?\)/.exec(el.style.maskImage || el.style.webkitMaskImage)?.[1]
    const mask = url ? images.get(new URL(url, window.location.href).href) : undefined
    const phase = (time % LOOP) / LOOP
    if (mask && phase < 0.45) {
      const layer = document.createElement('canvas')
      layer.width = Math.ceil(w * SCALE)
      layer.height = Math.ceil(h * SCALE)
      const g = layer.getContext('2d')!
      g.scale(SCALE, SCALE)
      // a band of light in a picture three times as wide, pushed through from left to right
      const wide = w * 3
      const centre = -2 * w * (1 - phase / 0.45) + wide / 2
      const dx = Math.sin((118 * Math.PI) / 180)
      const dy = -Math.cos((118 * Math.PI) / 180)
      const half = (Math.abs(wide * dx) + Math.abs(h * dy)) / 2
      const light = g.createLinearGradient(centre - dx * half, h / 2 - dy * half, centre + dx * half, h / 2 + dy * half)
      const stops: [number, string][] = [[0.38, 'rgba(200,225,255,0)'], [0.43, 'rgba(200,225,255,0.4)'], [0.46, 'rgba(220,235,255,0)'], [0.5, 'rgba(235,244,255,0.85)'], [0.58, 'rgba(235,244,255,0)']]
      for (const [at, colour] of stops) light.addColorStop(at, colour)
      g.fillStyle = light
      g.fillRect(0, 0, w, h)
      g.globalCompositeOperation = 'destination-in'
      g.drawImage(mask, 0, 0, w, h)
      ctx.save()
      ctx.globalCompositeOperation = 'screen'
      ctx.drawImage(layer, x, y, w, h)
      ctx.restore()
    }
    return true
  }
  if (el.classList.contains('crest-gem')) {
    const rgb = /rgba?\((\d+), (\d+), (\d+)/.exec(el.style.background)
    if (rgb) {
      const colour = `${rgb[1]}, ${rgb[2]}, ${rgb[3]}`
      const radius = (w / Math.SQRT2) * 0.68
      const glow = ctx.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, radius)
      glow.addColorStop(0, `rgba(${colour}, 0.95)`)
      glow.addColorStop(1, `rgba(${colour}, 0)`)
      ctx.save()
      ctx.globalCompositeOperation = 'screen'
      ctx.globalAlpha = pulse(time)
      ctx.fillStyle = glow
      box(ctx, x, y, w, h, w)
      ctx.fill()
      ctx.restore()
    }
    return true
  }
  if (el.classList.contains('crest-glint')) {
    const phase = (((time - parseFloat(el.style.animationDelay || '0')) % LOOP) + LOOP) % LOOP / LOOP
    if (phase < 0.18) {
      const strength = ease(1 - Math.abs(phase - 0.09) / 0.09)
      // its own place and size from the style: the running animation would shrink the measured box
      const parent = el.parentElement!.getBoundingClientRect()
      const size = parseFloat(el.style.width)
      const cx = parent.left - scene.origin.x + parseFloat(el.style.left) + size / 2
      const cy = parent.top - scene.origin.y + parseFloat(el.style.top) + size / 2
      const reach = (size / 2) * (0.4 + 0.6 * strength)
      ctx.save()
      ctx.globalAlpha = strength
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.moveTo(cx - reach, cy)
      ctx.quadraticCurveTo(cx, cy, cx, cy - reach)
      ctx.quadraticCurveTo(cx, cy, cx + reach, cy)
      ctx.quadraticCurveTo(cx, cy, cx, cy + reach)
      ctx.quadraticCurveTo(cx, cy, cx - reach, cy)
      ctx.fill()
      box(ctx, cx - 1, cy - 1, 2, 2, 1)
      ctx.fill()
      ctx.restore()
    }
    return true
  }
  return false
}

function draw(scene: Scene, el: Element) {
  const { ctx, origin, images } = scene
  const css = getComputedStyle(el)
  if (css.display === 'none' || css.visibility === 'hidden') return
  const r = el.getBoundingClientRect()
  const x = r.left - origin.x
  const y = r.top - origin.y
  const w = r.width
  const h = r.height
  if (drawEffect(scene, el as HTMLElement, x, y, w, h)) return
  if (el.tagName.toLowerCase() === 'svg') return drawSvg(scene, el, x, y, w)

  const radius = parseFloat(css.borderTopLeftRadius) || 0
  ctx.save()
  ctx.globalAlpha *= Number(css.opacity)

  box(ctx, x, y, w, h, radius)
  if (css.backgroundColor !== 'rgba(0, 0, 0, 0)') {
    ctx.fillStyle = css.backgroundColor
    ctx.fill()
  }
  if (css.backgroundImage.startsWith('linear-gradient')) {
    const list = colours(css.backgroundImage)
    const fill = ctx.createLinearGradient(x, y, x + w, y)
    list.forEach((colour, i) => fill.addColorStop(list.length > 1 ? i / (list.length - 1) : 0, colour))
    ctx.fillStyle = fill
    ctx.fill()
  }

  if (css.overflow === 'hidden') ctx.clip()
  if (el instanceof HTMLImageElement) {
    const image = images.get(el.src)
    if (image) {
      ctx.save()
      box(ctx, x, y, w, h, radius)
      ctx.clip()
      if (css.objectFit === 'cover') {
        const zoom = Math.max(w / image.naturalWidth, h / image.naturalHeight)
        const sw = w / zoom
        const sh = h / zoom
        ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, x, y, w, h)
      } else ctx.drawImage(image, x, y, w, h)
      ctx.restore()
    }
  }

  // children in the order the page paints them (a higher z-index last)
  const layer = (node: ChildNode) => (node instanceof Element ? Number(getComputedStyle(node).zIndex) || 0 : 0)
  for (const child of [...el.childNodes].sort((a, b) => layer(a) - layer(b))) {
    if (child instanceof Element) draw(scene, child)
    else if (child instanceof Text) drawText(scene, child, css)
  }

  // the soft shadow inside the picture's circle
  if (css.boxShadow.includes('inset')) {
    const shade = ctx.createRadialGradient(x + w / 2, y + h / 2, w / 2 - 10, x + w / 2, y + h / 2, w / 2)
    shade.addColorStop(0, 'rgba(0,0,0,0)')
    shade.addColorStop(1, 'rgba(0,0,0,0.5)')
    ctx.fillStyle = shade
    box(ctx, x, y, w, h, radius)
    ctx.fill()
  }

  const widths = [css.borderTopWidth, css.borderRightWidth, css.borderBottomWidth, css.borderLeftWidth].map((v) => parseFloat(v) || 0)
  if (widths.every((v) => v === widths[0])) {
    if (widths[0] > 0) {
      ctx.strokeStyle = css.borderTopColor
      ctx.lineWidth = widths[0]
      box(ctx, x + widths[0] / 2, y + widths[0] / 2, w - widths[0], h - widths[0], radius - widths[0] / 2)
      ctx.stroke()
    }
  } else if (widths[3] > 0) {
    ctx.fillStyle = css.borderLeftColor
    ctx.fillRect(x, y, widths[3], h)
  }
  ctx.restore()
}

/**
 * Records the classic overlay rendered inside `stage` (at 1x, with swiping set to a long interval so its own timer stays
 * out of the way) as a looping GIF.
 */
export async function overlayGif(stage: HTMLElement, onProgress: (done: number) => void): Promise<Blob> {
  const root = stage.firstElementChild as HTMLElement | null
  if (!root) throw new Error('nothing to record')
  await document.fonts.ready
  const images = await loadImages(root)

  const track = root.querySelector<HTMLElement>('.transition-transform')
  const dots = track?.nextElementSibling
  const pages = dots ? 2 : 1
  const frames = Math.round((pages === 2 ? 3 * LOOP : LOOP) * 10)
  if (track) track.style.transition = 'none'

  const bounds = root.getBoundingClientRect()
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(bounds.width + 2 * PAD) * SCALE
  canvas.height = Math.ceil(bounds.height + 2 * PAD) * SCALE
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!

  const render = (time: number) => {
    if (track && dots) {
      // page 1, swipe at 4.1s to page 2, swipe back at 8.9s: the loop ends where it starts
      const shift = ease((time - 4.1) / 0.7) - ease((time - 8.9) / 0.7)
      track.style.transform = `translateX(-${shift * 100}%)`
      ;[...dots.children].forEach((dot, i) => {
        const on = i === (shift > 0.5 ? 1 : 0)
        dot.classList.toggle('bg-white', on)
        dot.classList.toggle('bg-base-500', !on)
      })
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = BACKGROUND
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0)
    const at = root.getBoundingClientRect()
    draw({ ctx, origin: { x: at.left - PAD, y: at.top - PAD }, images, time }, root)
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data
  }

  const palette = buildPalette([0.5, 2, 6, 7].map((time) => render(time)))
  const gif = gifWriter(canvas.width, canvas.height, palette, DELAY)
  for (let i = 0; i < frames; i++) {
    gif.add(render((i * DELAY) / 1000))
    onProgress((i + 1) / frames)
    await new Promise((r) => setTimeout(r)) // let the page breathe (and show the progress)
  }
  return new Blob([gif.finish() as BlobPart], { type: 'image/gif' })
}
