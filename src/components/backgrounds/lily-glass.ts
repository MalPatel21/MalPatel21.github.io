/**
 * Colours the spider lilies like blue ice, for light mode. It paints each pixel itself
 * rather than filling shapes, so colour and transparency can vary smoothly across a
 * petal, and overlapping petals build up into deeper blue without showing any joins.
 */
const { min, max, floor, ceil, round, hypot, abs } = Math
const clamp = (n: number) => max(0, min(1, n))
const smooth = (from: number, to: number, n: number) => {
  const t = clamp((n - from) / (to - from))
  return t * t * (3 - 2 * t)
}

/* From the base and centre line to the edges and tips: how far along, then the colour */
const ICE = [
  [0, 0x21, 0x41, 0x6e],
  [0.2, 0x3e, 0x5f, 0x9f],
  [0.42, 0x55, 0x76, 0xbc],
  [0.62, 0x68, 0x92, 0xde],
  [0.84, 0x86, 0xc0, 0xf5],
  [1, 0xa2, 0xe4, 0xff],
]
const VIOLET = [0x8c, 0x86, 0xc8]
const GLINT = [0xf2, 0xfc, 0xff] // light caught on the edges
const GLOW = [208, 226, 255]
const GLOW_STRENGTH = 0.15

/* The same colours as a table, which is quicker to look up for each pixel */
const RAMP = new Float32Array(257 * 3)
for (let i = 0; i <= 256; i++) {
  const t = i / 256
  const k = max(
    1,
    ICE.findIndex(([at]) => at >= t)
  )
  const [from, to] = [ICE[k - 1], ICE[k]]
  const part = (t - from[0]) / (to[0] - from[0])
  for (let c = 0; c < 3; c++)
    RAMP[i * 3 + c] = from[c + 1] + (to[c + 1] - from[c + 1]) * part
}

/** A line of points across a petal, from one edge to the other. */
export interface PetalRow {
  along: number // 0 at the base, 1 at the tip
  points: { x: number; y: number }[]
  light: number[]
  sheen: number[] // how directly each point reflects the light
}
/** What makes one petal differ from the next. */
export interface PetalLook {
  tone: number // lighter or darker, around 0
  violet: number
  litSide: number // which edge catches more light, -1 to 1
  behind: number // 0 at the front of the flower, 1 at the back
}

type Corner = [x: number, y: number, a: number, b: number, c: number, d: number]

let shared = new Uint8ClampedArray(0) // reused, as it's large

export class Glass {
  private width: number
  private height: number
  private fine: number // painted this many times larger, then smoothed down
  private scale: number
  private originX: number
  private originY: number
  private paint: Uint8ClampedArray

  /** `quick` skips the smoothing, for flowers that are still opening. */
  constructor(
    private ctx: CanvasRenderingContext2D,
    quick: boolean
  ) {
    const { a, e, f } = ctx.getTransform()
    this.fine = quick ? 1 : 2
    this.scale = a * this.fine
    this.originX = e * this.fine
    this.originY = f * this.fine
    this.width = ctx.canvas.width * this.fine
    this.height = ctx.canvas.height * this.fine
    const length = this.width * this.height * 4
    if (shared.length < length) shared = new Uint8ClampedArray(length)
    else shared.fill(0, 0, length)
    this.paint = shared
  }

  /* Whole sixteenths of a pixel, so neighbouring shapes meet exactly */
  private place(x: number, y: number): [number, number] {
    return [
      round((x * this.scale + this.originX) * 16) / 16,
      round((y * this.scale + this.originY) * 16) / 16,
    ]
  }

  /* Fills a triangle, blending four values between its corners for each pixel */
  private triangle(
    p: Corner,
    q: Corner,
    r: Corner,
    dye: (a: number, b: number, c: number, d: number) => void
  ) {
    let area = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    if (!area) return
    if (area < 0) {
      ;[q, r] = [r, q]
      area = -area
    }
    const left = max(0, ceil(min(p[0], q[0], r[0]) - 0.5))
    const right = min(this.width - 1, floor(max(p[0], q[0], r[0]) - 0.5))
    const top = max(0, ceil(min(p[1], q[1], r[1]) - 0.5))
    const bottom = min(this.height - 1, floor(max(p[1], q[1], r[1]) - 0.5))
    // a pixel exactly on a shared side belongs to only one of the two triangles
    const owns = (a: Corner, b: Corner) =>
      b[1] < a[1] || (b[1] === a[1] && b[0] > a[0])
    const ownP = owns(q, r)
    const ownQ = owns(r, p)
    const ownR = owns(p, q)
    for (let y = top; y <= bottom; y++) {
      const cy = y + 0.5
      for (let x = left; x <= right; x++) {
        const cx = x + 0.5
        const wp = (r[0] - q[0]) * (cy - q[1]) - (r[1] - q[1]) * (cx - q[0])
        if (wp < 0 || (wp === 0 && !ownP)) continue
        const wq = (p[0] - r[0]) * (cy - r[1]) - (p[1] - r[1]) * (cx - r[0])
        if (wq < 0 || (wq === 0 && !ownQ)) continue
        const wr = (q[0] - p[0]) * (cy - p[1]) - (q[1] - p[1]) * (cx - p[0])
        if (wr < 0 || (wr === 0 && !ownR)) continue
        const i = wp / area
        const j = wq / area
        const k = wr / area
        this.at = (y * this.width + x) * 4
        dye(
          p[2] * i + q[2] * j + r[2] * k,
          p[3] * i + q[3] * j + r[3] * k,
          p[4] * i + q[4] * j + r[4] * k,
          p[5] * i + q[5] * j + r[5] * k
        )
      }
    }
  }

  private at = 0
  private lay(r: number, g: number, b: number, alpha: number) {
    const { paint, at } = this
    const under = 1 - alpha
    paint[at] = r * alpha + paint[at] * under
    paint[at + 1] = g * alpha + paint[at + 1] * under
    paint[at + 2] = b * alpha + paint[at + 2] * under
    paint[at + 3] = 255 * alpha + paint[at + 3] * under
  }

  /** The part of a petal between two rows. */
  petal(from: PetalRow, to: PetalRow, look: PetalLook) {
    const dye = (s: number, v: number, light: number, sheen: number) => {
      const e = min(1, abs(v))
      const tip = smooth(0.62, 1, s)
      // deep at the base and centre line, icy at the edges and tip
      const t = clamp(
        0.08 +
          0.46 * smooth(0, 0.6, s) +
          0.34 * tip +
          (0.14 + 0.42 * smooth(0.05, 0.5, s)) * e * e -
          0.1 * (1 - e) ** 3 +
          0.34 * (light - 0.5) +
          look.tone -
          0.2 * look.behind
      )
      const i = round(t * 256) * 3
      let r = RAMP[i]
      let g = RAMP[i + 1]
      let b = RAMP[i + 2]
      const violet =
        look.violet *
        smooth(0, 0.1, s) *
        (1 - smooth(0.16, 0.46, s)) *
        (1 - 0.4 * e)
      r += (VIOLET[0] - r) * violet
      g += (VIOLET[1] - g) * violet
      b += (VIOLET[2] - b) * violet
      // a fine bright line just inside the edge, strongest where the petal curls
      const rim =
        smooth(0.66, 0.86, e) *
        smooth(0.2, 0.55, s) *
        (0.55 + 0.45 * v * look.litSide) *
        (1 - 0.55 * look.behind)
      const glint = clamp(0.9 * rim + 0.6 * sheen * smooth(0.2, 0.5, s))
      r += (GLINT[0] - r) * glint
      g += (GLINT[1] - g) * glint
      b += (GLINT[2] - b) * glint
      // thinner, so more see-through, away from the base and centre line
      const alpha = 0.93 - 0.24 * smooth(0.05, 0.6, s) - 0.17 * e * e
      this.lay(r, g, b, max(alpha, glint * 0.95))
    }
    const last = from.points.length - 1
    const corner = (row: PetalRow, lane: number): Corner => [
      ...this.place(row.points[lane].x, row.points[lane].y),
      row.along,
      (lane / last) * 2 - 1,
      row.light[lane],
      row.sheen[lane],
    ]
    for (let lane = 0; lane < last; lane++) {
      const a = corner(from, lane)
      const b = corner(to, lane)
      const c = corner(to, lane + 1)
      const d = corner(from, lane + 1)
      this.triangle(a, b, c, dye)
      this.triangle(a, c, d, dye)
    }
  }

  /** Part of a stamen or stalk. `shade` runs from 0 (deep blue) to 1 (icy). */
  thread(sides: { x: number; y: number }[], from: number, to: number) {
    const [a, b, c, d] = sides.map(({ x, y }, k): Corner => [
      ...this.place(x, y),
      k === 0 || k === 3 ? from : to,
      k < 2 ? -1 : 1,
      0,
      0,
    ])
    const dye = (shade: number, v: number) => {
      const i = round(clamp(shade + 0.1 * v) * 256) * 3
      this.lay(RAMP[i], RAMP[i + 1], RAMP[i + 2], 0.92)
    }
    this.triangle(a, b, c, dye)
    this.triangle(a, c, d, dye)
  }

  /** Rounds off the end of a stalk, or a bend in it. */
  joint(x: number, y: number, radius: number, shade: number) {
    this.disc(x, y, radius, radius, 0, () => {
      const i = round(shade * 256) * 3
      this.lay(RAMP[i], RAMP[i + 1], RAMP[i + 2], 0.92)
    })
  }

  /** The bright tip of a stamen. */
  bead(x: number, y: number, long: number, wide: number, angle: number) {
    this.disc(x, y, long, wide, angle, (out) => {
      const edge = 0.9 * smooth(0, 1, out)
      this.lay(
        GLINT[0] + (0x86 - GLINT[0]) * edge,
        GLINT[1] + (0xc0 - GLINT[1]) * edge,
        GLINT[2] + (0xf5 - GLINT[2]) * edge,
        0.95
      )
    })
  }

  /* An oval. `out` is 0 in its middle and 1 at its edge */
  private disc(
    x: number,
    y: number,
    long: number,
    wide: number,
    angle: number,
    dye: (out: number) => void
  ) {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    const around = Array.from({ length: 13 }, (_, k): Corner => {
      const turn = (k / 12) * Math.PI * 2
      const [u, v] = [long * Math.cos(turn), wide * Math.sin(turn)]
      return [
        ...this.place(x + u * cos - v * sin, y + u * sin + v * cos),
        1,
        0,
        0,
        0,
      ]
    })
    const middle: Corner = [...this.place(x, y), 0, 0, 0, 0]
    for (let k = 0; k < 12; k++)
      this.triangle(middle, around[k], around[k + 1], dye)
  }

  /** Puts the finished flower on the canvas. */
  finish() {
    const { ctx, fine, paint } = this
    const { width, height } = ctx.canvas
    const image = ctx.createImageData(width, height)
    const out = image.data
    const row = this.width * 4
    const area = fine * fine
    // where each finished pixel's painted ones are
    const parts = fine === 1 ? [0] : [0, 4, row, row + 4]
    // most of the canvas is empty, so check whole pixels at a time
    const pixels = new Uint32Array(paint.buffer, 0, this.width * this.height)
    for (let y = 0, to = 0; y < height; y++) {
      let k = y * fine * this.width
      for (let x = 0; x < width; x++, to += 4, k += fine) {
        if (fine === 1) {
          if (!pixels[k]) continue
        } else if (
          !(
            pixels[k] |
            pixels[k + 1] |
            pixels[k + this.width] |
            pixels[k + this.width + 1]
          )
        )
          continue
        let [r, g, b, a] = [0, 0, 0, 0]
        for (const part of parts) {
          const at = k * 4 + part
          r += paint[at]
          g += paint[at + 1]
          b += paint[at + 2]
          a += paint[at + 3]
        }
        if (!a) continue
        out[to] = (r / a) * 255
        out[to + 1] = (g / a) * 255
        out[to + 2] = (b / a) * 255
        out[to + 3] = a / area
      }
    }
    ctx.putImageData(image, 0, 0)
  }
}

/** The faint light around a flower: a soft round patch to draw behind it. */
export function makeGlow() {
  const canvas = document.createElement('canvas')
  const across = (canvas.width = canvas.height = 256)
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(across, across)
  for (let i = 0; i < across * across; i++) {
    const x = ((i % across) + 0.5) / (across / 2) - 1
    const y = (floor(i / across) + 0.5) / (across / 2) - 1
    const strength = GLOW_STRENGTH * (1 - min(1, hypot(x, y)) ** 2) ** 2.5
    // a little noise, so it fades without faint rings
    const noise = abs(Math.sin(i * 12.9898) * 43758.5453) % 1
    image.data.set([...GLOW, floor(255 * strength + noise)], i * 4)
    if (!strength) image.data[i * 4 + 3] = 0
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

/** The four corners of each piece of a line that narrows as it goes. */
export function outline(
  points: { x: number; y: number }[],
  widthAt: (t: number) => number
) {
  const last = points.length - 1
  const sides = points.map((p, i) => {
    const before = points[max(0, i - 1)]
    const after = points[min(last, i + 1)]
    const long = hypot(after.x - before.x, after.y - before.y) || 1
    const half = widthAt(i / last) / 2
    const x = (-(after.y - before.y) / long) * half
    const y = ((after.x - before.x) / long) * half
    return [
      { x: p.x + x, y: p.y + y },
      { x: p.x - x, y: p.y - y },
    ]
  })
  return sides
    .slice(1)
    .map((side, i) => [sides[i][0], side[0], side[1], sides[i][1]])
}
