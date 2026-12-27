/**
 * The end of the opening screen: the letters of the name dissolve into soft particles,
 * which gather into a few small butterflies that flutter up and outwards and fade.
 * One doesn't fade. It's passed on to the homepage, to land on the name.
 */
import {
  ON_DARK,
  ON_LIGHT,
  bobAt,
  drawButterfly,
  headingOf,
  raisedAt,
  unit,
} from '~/components/backgrounds/butterfly'

import type { Flying, Look, Vec } from '~/components/backgrounds/butterfly'

/* The letters that make each butterfly, by their place in "MALIKA PATEL" */
const GROUPS = [[0], [1, 2], [3, 4], [5], [7], [8, 9], [10, 11]]
const CARRIES_ON = 4 // the P: it's the same colour as the usual butterfly

/* Timing, in ms from when the letters start to dissolve */
const STARTS_WITHIN = 110 // the particles don't all go at once
const GATHERS = 430
const APPEARS = [330, 560] // the butterflies, as their particles go
const FADES = [760, 1260]
const ENDS = 1280

/* Look */
const PARTICLES = 46 // a letter
const HINT = 0.5 // of the lily colour in the wings of the ones from MALIKA
const FLAPS = 8.5 // a second
const RISES = 165 // px a second
const SPREADS = 190 // px a second, for the ones at either end
const BOX = 80 // px around a butterfly
const EDGE = 22 // px they keep from the sides of the window

const { sin, cos, min, max, random, PI } = Math
const between = (low: number, high: number) => low + random() * (high - low)
const clamp = (n: number) => max(0, min(1, n))
const smooth = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n))
const through = (time: number, [from, to]: number[]) =>
  smooth((time - from) / (to - from))

interface Butterfly extends Flying {
  look: Look
  towards: { vx: number; vy: number }
  carriesOn: boolean
}

interface Particle {
  x: number
  y: number
  driftX: number
  driftY: number
  spotX: number // on the butterfly, in wing lengths from its middle
  spotY: number
  starts: number
  size: number
  dot: HTMLCanvasElement
  into: Butterfly
}

const makeCanvas = (width: number, height = width) =>
  Object.assign(document.createElement('canvas'), { width, height })

const channels = (color: string) => color.match(/[\d.]+/g)!.map(Number)

const mix = (from: number[], to: number[], share: number) =>
  from.map((c, i) => c + (to[i] - c) * share)

const tinted = (look: Look): Look => {
  const color = look.reflection // the lilies' own
  const hex = channels(
    look.edge.replace(/[\da-f]{2}/gi, (c) => ` ${parseInt(c, 16)} `)
  )
  return {
    ...look,
    wing: mix(look.wing, color, HINT),
    edge: `rgb(${mix(hex, color, HINT).join(' ')})`,
  }
}

const makeDot = (color: number[]) => {
  const dot = makeCanvas(16)
  const ctx = dot.getContext('2d')!
  const rgb = color.slice(0, 3).join(' ')
  const fill = ctx.createRadialGradient(8, 8, 0, 8, 8, 8)
  fill.addColorStop(0, `rgb(${rgb})`)
  fill.addColorStop(0.35, `rgb(${rgb} / 0.7)`)
  fill.addColorStop(1, `rgb(${rgb} / 0)`)
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, 16, 16)
  return dot
}

/** Points spread evenly along a letter's strokes, in window coordinates. */
function pointsOn(letter: HTMLElement) {
  const text = letter.textContent!.toUpperCase()
  const range = document.createRange()
  range.selectNodeContents(letter)
  const { left, top, width, height } = range.getBoundingClientRect()
  const detail = 2
  const canvas = makeCanvas(
    Math.ceil(width * detail) + 8,
    Math.ceil(height * detail)
  )
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.scale(detail, detail)
  ctx.font = getComputedStyle(letter).font
  ctx.fillText(text, 0, ctx.measureText(text).fontBoundingBoxAscent)
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const inked: [number, number][] = []
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 90) continue
    const at = (i - 3) / 4
    inked.push([
      left + (at % canvas.width) / detail,
      top + Math.floor(at / canvas.width) / detail,
    ])
  }
  return Array.from(
    { length: inked.length ? PARTICLES : 0 },
    () => inked[Math.floor(random() * inked.length)]
  )
}

export class Flock {
  static readonly LASTS = ENDS

  private readonly butterflies: Butterfly[]
  private readonly particles: Particle[] = []
  private readonly one = makeCanvas(0) // a butterfly, before it's faded
  private readonly dpr = min(window.devicePixelRatio || 1, 2)
  private startedAt = 0
  private last = 0
  private frame = 0

  /** Measures the letters, so call it while they're in place.
   *  `carriedOpacity` is how strongly the homepage shows its butterfly. */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    letters: HTMLElement[],
    private readonly carriedOpacity: number
  ) {
    const light = !document.documentElement.classList.contains('dark')
    const usual = light ? ON_LIGHT : ON_DARK
    const colorOf = (letter: HTMLElement) =>
      channels(getComputedStyle(letter).color)
    const hinted = tinted(usual)
    const dots = new Map<string, HTMLCanvasElement>()
    this.one.width = this.one.height = BOX * this.dpr
    const middle = window.innerWidth / 2
    const nameWidth =
      letters[letters.length - 1].getBoundingClientRect().right -
      letters[0].getBoundingClientRect().left

    this.butterflies = GROUPS.map((group, index) => {
      const points = group.map((i) => pointsOn(letters[i]))
      const all = points.flat()
      const x = all.reduce((sum, [px]) => sum + px, 0) / all.length
      const y = all.reduce((sum, [, py]) => sum + py, 0) / all.length
      const outwards = (x - middle) / (nameWidth / 2) // -1 to 1
      const carriesOn = index === CARRIES_ON
      const vx = carriesOn
        ? -60 // back towards the M
        : outwards * SPREADS * min(1, window.innerWidth / 900) +
          between(-25, 25)
      const vy = -RISES * between(0.8, 1.15)
      const butterfly: Butterfly = {
        x,
        y,
        vx: vx * 0.2,
        vy: vy * 0.2,
        towards: { vx, vy },
        wing: max(10, min(14, window.innerWidth / 105)) * between(0.85, 1.1),
        flap: between(0, PI * 2),
        facing: unit([Math.sign(vx) || 1, 0.5, between(0.1, 0.5)] as Vec),
        time: between(0, 6000),
        look: group[0] < 6 ? hinted : usual,
        carriesOn,
      }
      group.forEach((i, at) => {
        const color = colorOf(letters[i])
        const key = color.join()
        if (!dots.has(key)) dots.set(key, makeDot(color))
        for (const [px, py] of points[at]) {
          const angle = random() * PI * 2
          const out = Math.sqrt(random())
          this.particles.push({
            x: px,
            y: py,
            driftX: between(-12, 12),
            driftY: between(-22, 4),
            // two soft ovals, one for each side's wings
            spotX: (random() < 0.5 ? -1 : 1) * 0.45 + cos(angle) * out * 0.42,
            spotY: -0.3 + sin(angle) * out * 0.6,
            starts: random() * STARTS_WITHIN,
            size: between(2.2, 4),
            dot: dots.get(key)!,
            into: butterfly,
          })
        }
      })
      return butterfly
    })
  }

  /** Gets the canvas ready ahead of time, so there's no hitch as they start. */
  prepare() {
    const { canvas, dpr } = this
    canvas.width = window.innerWidth * dpr
    canvas.height = window.innerHeight * dpr
    this.draw(APPEARS[0] + 1, 0)
    this.draw(0, 0) // which is nothing yet
  }

  start() {
    this.startedAt = this.last = performance.now()
    const tick = (now: number) => {
      this.draw(max(0, now - this.startedAt), max(0, now - this.last) / 1000)
      this.last = now
      this.frame = requestAnimationFrame(tick)
    }
    this.frame = requestAnimationFrame(tick)
  }

  stop() {
    cancelAnimationFrame(this.frame)
  }

  /** The one that doesn't fade, as it is now. */
  get carried(): Flying {
    const one = this.butterflies[CARRIES_ON]
    const { x, y, vx, vy, wing, flap, facing, time } = one
    return { x, y, vx, vy, wing, flap, facing, time }
  }

  private draw(time: number, seconds: number) {
    const { canvas, dpr, one } = this
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    // a long pause shouldn't fling them off the screen
    const step = min(seconds, 0.05)
    const appeared = through(time, APPEARS)
    const faded = through(time, FADES)
    for (const butterfly of this.butterflies) {
      this.fly(butterfly, step)
      const opacity = butterfly.carriesOn
        ? appeared * (1 - faded * (1 - this.carriedOpacity))
        : appeared * (1 - faded)
      if (opacity < 0.01) continue
      const { x, y, wing, flap, look, facing } = butterfly
      const pen = one.getContext('2d')!
      pen.setTransform(dpr, 0, 0, dpr, 0, 0)
      pen.clearRect(0, 0, BOX, BOX)
      pen.translate(BOX / 2, BOX / 2 + wing * bobAt(flap))
      pen.scale(wing, wing)
      pen.lineJoin = pen.lineCap = 'round'
      drawButterfly(pen, look, facing, raisedAt(flap))
      ctx.globalAlpha = opacity
      ctx.drawImage(one, x - BOX / 2, y - BOX / 2, BOX, BOX)
    }

    for (const particle of this.particles) {
      const { starts, into, size } = particle
      const along = clamp((time - starts) / GATHERS)
      // there from the start, as the letters fade, and gone into the butterfly
      const opacity = (1 - through(time, APPEARS)) * through(time, [0, 120])
      if (opacity < 0.01) continue
      const pull = along ** 3 * (along * (along * 6 - 15) + 10)
      const drift = sin(along * PI) // out and back
      const x =
        particle.x * (1 - pull) +
        (into.x + particle.spotX * into.wing) * pull +
        particle.driftX * drift
      const y =
        particle.y * (1 - pull) +
        (into.y + particle.spotY * into.wing) * pull +
        particle.driftY * drift
      ctx.globalAlpha = opacity * 0.9
      ctx.drawImage(particle.dot, x - size / 2, y - size / 2, size, size)
    }
    ctx.globalAlpha = 1
  }

  /* Gathers speed, and wanders on the way like the usual butterfly */
  private fly(butterfly: Butterfly, seconds: number) {
    const { towards } = butterfly
    butterfly.time += seconds * 1000
    const t = butterfly.time / 1000
    const wantX = towards.vx + 45 * sin(t * 2.3)
    const wantY = towards.vy + 50 * sin(t * 3.7) + 28 * sin(t * 7.9)
    const turn = min(1, seconds * 4)
    butterfly.vx += (wantX - butterfly.vx) * turn
    butterfly.vy += (wantY - butterfly.vy) * turn
    butterfly.x = max(
      EDGE,
      min(window.innerWidth - EDGE, butterfly.x + butterfly.vx * seconds)
    )
    butterfly.y += butterfly.vy * seconds
    butterfly.flap += seconds * PI * 2 * FLAPS
    const to = headingOf(butterfly.vx, butterfly.vy, butterfly.time)
    const ease = min(1, seconds * 5)
    butterfly.facing = unit(
      butterfly.facing.map((from, i) => from + (to[i] - from) * ease) as Vec
    )
  }
}
