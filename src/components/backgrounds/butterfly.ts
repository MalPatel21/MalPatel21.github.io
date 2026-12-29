/**
 * A butterfly that visits the spider lilies now and then. It flies in, rests on an
 * open flower, and leaves. Its first visit after the opening screen is to the M of
 * the name instead, carrying on from there as one of the butterflies its letters turned
 * into, and it never goes back to it. Touching it, or the flower it's resting on, scares it off.
 *
 * It's worked out in 3D and seen from the same angle as the flowers: from the side
 * and slightly above. It has its own small canvas that moves around, so the scene isn't redrawn for it.
 */

import { screenBottom } from './scene'

/* ON/OFF: a faint red reflection from the flower on its wings while it rests, which
   is blue in light mode. Set to false to turn it off. */
const RED_REFLECTION_ON_WINGS = true

/* ON/OFF: a short trail of tiny sparkles as it flies off the name. Set to false to
   turn it off. To remove it for good, delete everything with `trail` in its name. */
const SPARKLE_TRAIL_FROM_NAME = true
const TRAIL_SPARKLES = 7
const TRAIL_EVERY = 90 // ms between them
const TRAIL_FADES = 950 // ms

/* Look */
export interface Look {
  wing: number[]
  edge: string
  body: string
  reflection: number[] // the flower's colour
  trail: string
}
export const ON_DARK: Look = {
  wing: [150, 143, 138],
  edge: '#504b47',
  body: '#46413e',
  reflection: [190, 38, 42],
  trail: '#c0343a',
}
export const ON_LIGHT: Look = {
  wing: [142, 150, 172],
  edge: '#48526a',
  body: '#2c3345',
  reflection: [52, 82, 190],
  trail: '#4a63b8',
}
let look = ON_DARK
const REFLECTION_STRENGTH = 0.5 // at the petals, fading to nothing by the wing tips
const VIEW_TILT = 0.24 // how far above it we're looking from, in radians
const BOX = 96 // the canvas, in px

/* Timing, in ms */
const FIRST_VISIT = 2500
const GREETS_AFTER = 1000 // once the opening screen starts to lift, if it was skipped
const WAITS_FOR_IT = 4000 // for the one from the opening screen, at the very most
const BETWEEN_VISITS = [18000, 36000]
const RESTS_FOR = [9000, 16000]

/* Catching it, which brings out the fairy (see FairyCursor.astro) */
const CATCH_WITHIN = 48 // px
const CATCH_SOON = 1500 // ms after touching it, as it's quick to fly off

const REFLECTION_APPEARS = 4500
const REFLECTION_GOES = 2500
const REFLECTION_FLEES = 1000 // when startled, as it's soon out of sight

/* Speed, in px a second */
const ARRIVING = 95
const GREETING = 125 // arriving at the name
const LEAVING = 120
const FLEEING = 340

/** A flower, or the corner of a letter, it can land on, in window coordinates. */
export interface Perch {
  x: number // where it lands
  y: number
  size: number // a petal's length
  tilt: number // how far the flower leans, in radians
}

/** A butterfly in mid-air, so one can carry on exactly where another left off. */
export interface Flying {
  x: number // in window coordinates
  y: number
  vx: number // px a second
  vy: number
  wing: number // a wing's length, in px
  flap: number
  facing: Vec
  time: number // ms, for the rhythm it wanders with
}

/** The part of the window it may use, so it stays out of the text. */
export interface Area {
  width: number
  textLeft: number
  textRight: number
  hasMargins: boolean
}

export type Vec = [number, number, number] // x right, y up, z towards the viewer
type State = 'away' | 'arriving' | 'resting' | 'leaving' | 'fleeing'

const { sin, cos, min, max, hypot, abs, PI } = Math
const between = ([low, high]: number[]) => low + Math.random() * (high - low)
export const unit = ([x, y, z]: Vec): Vec => {
  const length = hypot(x, y, z) || 1
  return [x / length, y / length, z / length]
}
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
/** Where a direction points on screen, and how far towards the viewer. */
const project = ([x, y, z]: Vec) => ({
  x,
  y: -(y * cos(VIEW_TILT) - z * sin(VIEW_TILT)),
  depth: z * cos(VIEW_TILT) + y * sin(VIEW_TILT),
})
const LAMP = unit([-0.37, 0.76, 0.53]) // the same light as the flowers

const clamp = (n: number, low: number, high: number) => max(low, min(high, n))

/** In flight it points where it's going, weaving a little towards us and away. */
export const headingOf = (vx: number, vy: number, time: number): Vec => {
  const forward = max(45, hypot(vx, vy))
  return [
    vx / forward,
    clamp(-vy / forward, -0.45, 0.7) + 0.12,
    0.45 * sin(time / 620) + 0.2,
  ]
}
/** How far its wings are raised at a moment of its flapping. */
export const raisedAt = (flap: number) => 0.42 + 0.92 * sin(flap)
/** The body lifts as its wings push down. */
export const bobAt = (flap: number) => 0.12 * sin(flap)
const FLAPS = 7.5 // a second
const wingOn = (perch: Perch | undefined) => max(9, (perch?.size ?? 20) * 0.74)

export class Butterfly {
  private readonly ctx: CanvasRenderingContext2D
  private state: State = 'away'
  private wait = FIRST_VISIT // until its next visit, or until it leaves
  private perch = 0 // which flower it has chosen
  private onLeft = true
  private greeting = false // about to visit the name
  private onName = false // visiting it now
  private joining: Flying | null = null // the one it carries on from
  private startled = false // by the page scrolling
  private x = 0
  private y = 0
  private vx = 0
  private vy = 0
  private exitX = 0
  private exitY = 0
  private facing: Vec = [1, 0, 0]
  private raised = 0.5 // its wings: 0 is level, PI / 2 is folded upright
  private tilt = 0
  private nearness = 0 // how much nearer or further it is than the flowers
  private scale = 1
  private flap = 0
  private reflection = 0 // 0 is none, 1 is all of it
  private time = 0
  private pointer: { x: number; y: number } | null = null
  private touched = { x: 0, y: 0, at: -Infinity } // where it last was when touched
  private seenOn: Perch | undefined // the perch it was last drawn with
  private shrink = 1 // of the whole scene, on other pages
  private trail: HTMLElement[] = []
  private trailLeft = 0 // sparkles still to drop
  private trailWait = 0

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
    canvas.style.width = canvas.style.height = `${BOX}px`
    canvas.style.visibility = 'hidden'
  }

  /** Where the mouse or finger is, or null once it has gone. */
  setPointer(pointer: { x: number; y: number } | null) {
    this.pointer = pointer
  }

  /** Its colours, for the dark page or the pale one. */
  setLight(light: boolean) {
    look = light ? ON_LIGHT : ON_DARK
  }

  /** Sends it to the name first. Only for when the opening screen has just played.
   *  With `joins`, it waits to carry on from one of the butterflies there. */
  greet(joins = false) {
    this.greeting = true
    this.wait = joins ? WAITS_FOR_IT : GREETS_AFTER
  }

  /** Carries on to the name from where the one on the opening screen has got to. */
  join(flying: Flying) {
    if (!this.greeting) return
    this.joining = flying
    this.wait = 0
  }

  /** Scares it off, wherever it is. */
  startle() {
    this.startled = true
  }

  /** Whether a click there has caught it, or where it was a moment ago. */
  isCaughtAt(x: number, y: number) {
    const near = (at: { x: number; y: number }) =>
      hypot(x - at.x, y - at.y) < CATCH_WITHIN
    const justLeft = this.time - this.touched.at < CATCH_SOON
    return (
      (this.state !== 'away' && near({ x: this.x, y: this.y })) ||
      (justLeft && near(this.touched))
    )
  }

  /** Whether it's visiting the name, or about to. */
  get isGreeting() {
    return this.greeting || this.onName
  }

  hide() {
    this.setState('away')
    this.greeting = this.onName = false
    this.joining = null
    this.reflection = 0
    this.wait = between(BETWEEN_VISITS)
    this.canvas.style.visibility = 'hidden'
    this.trailLeft = 0
  }

  /** Draws it again just as it was, for new colours or a smaller scene. */
  redraw(shrink: number) {
    this.shrink = shrink
    // the page has changed
    this.trailLeft = 0
    for (const sparkle of this.trail) sparkle.remove()
    this.trail = []
    if (this.state !== 'away') this.draw(0, this.seenOn)
  }

  /** Moves it on by `ms` and redraws it. `name` is the corner of the M, if in view. */
  update(ms: number, perches: Perch[], area: Area, name?: Perch) {
    this.time += ms
    this.wait -= ms
    const { startled } = this
    this.startled = false
    if (this.state === 'away') {
      if (startled && this.greeting) this.hide()
      if (this.wait > 0) return
      if (this.greeting) {
        this.greeting = false
        // already scrolled past it, so carry on as normal
        if (!name) {
          this.hide()
          return
        }
        this.onName = true
        this.arrive(name, area)
        if (this.joining) this.carryOn(this.joining, name)
        this.joining = null
      } else {
        if (!perches.length) return
        this.perch = Math.floor(Math.random() * perches.length)
        this.arrive(perches[this.perch], area)
      }
    }

    const perch = this.onName ? name : perches[this.perch]
    const span = max(15, (perch?.size ?? 20) * 1.25)
    const isTouched = this.isTouched(perch, span)
    if (isTouched && this.state !== 'fleeing')
      this.touched = { x: this.x, y: this.y, at: this.time }
    if (startled || isTouched) this.flee(area)
    else if (!perch && this.state !== 'fleeing') this.leave(area)

    if (this.state === 'resting' && perch) {
      // held by the flower as it sways
      this.x = perch.x
      this.y = perch.y
      if (this.wait < 0) this.leave(area)
    } else {
      this.fly(ms / 1000, perch, span, area)
      const gone = this.y < -BOX || this.x < -BOX || this.x > area.width + BOX
      if (gone && this.state !== 'arriving') {
        this.hide()
        return
      }
    }
    this.draw(ms / 1000, perch)
    if (this.trailLeft) this.dropTrail(ms)
  }

  /** Leaves a sparkle behind it now and then, which drifts down and fades. */
  private dropTrail(ms: number) {
    this.trailWait -= ms
    if (this.trailWait > 0) return
    this.trailWait = TRAIL_EVERY
    this.trailLeft--
    const sparkle = document.createElement('span')
    const size = between([4, 6.5])
    const x = this.x + between([-5, 5]) - size / 2
    const y = this.y + between([-2, 7]) - size / 2
    sparkle.style.cssText = `position: fixed; top: 0; left: 0; width: ${size}px; height: ${size}px; border-radius: 50%; background: radial-gradient(${look.trail}, transparent 70%)`
    this.canvas.before(sparkle)
    this.trail.push(sparkle)
    const at = (down: number) => `translate(${x + down * 0.2}px, ${y + down}px)`
    sparkle.animate(
      [
        { transform: at(0), opacity: 0 },
        { transform: at(3), opacity: 0.85, offset: 0.2 },
        { transform: at(between([12, 18])), opacity: 0 },
      ],
      { duration: TRAIL_FADES, easing: 'ease-in-out' }
    ).onfinish = () => {
      sparkle.remove()
      this.trail = this.trail.filter((other) => other !== sparkle)
    }
  }

  private startTrail() {
    if (!SPARKLE_TRAIL_FROM_NAME || !this.onName) return
    if (this.state !== 'resting') return
    this.trailLeft = TRAIL_SPARKLES
    this.trailWait = 0
  }

  private setState(state: State) {
    this.state = state
    this.canvas.dataset.state = state
  }

  private arrive({ x, y }: Perch, area: Area) {
    this.onLeft = x < area.width / 2
    this.x = this.onLeft ? -BOX / 2 : area.width + BOX / 2
    this.y = max(40, y - between([60, 220]))
    this.vx = this.onLeft ? ARRIVING : -ARRIVING
    this.vy = 0
    this.nearness = between([-0.28, 0.32])
    this.scale = 1 + this.nearness
    this.facing = [this.onLeft ? 1 : -1, 0, 0]
    this.setState('arriving')
    this.canvas.style.visibility = 'visible'
  }

  private carryOn(from: Flying, perch: Perch) {
    const { x, y, vx, vy, flap, facing, time, wing } = from
    Object.assign(this, { x, y, vx, vy, flap, facing, time })
    this.scale = wing / wingOn(perch)
    this.nearness = 0
  }

  private leave(area: Area) {
    if (this.state === 'leaving') return
    this.startTrail()
    // up and out past the nearer edge of the window
    this.exitX = this.onLeft ? -BOX * 2 : area.width + BOX * 2
    this.exitY = max(-BOX, this.y - between([160, 320]))
    this.vy = -40
    this.nearness = between([-0.3, 0.1])
    this.setState('leaving')
  }

  private flee(area: Area) {
    if (this.state === 'fleeing') return
    this.startTrail()
    let away = this.pointer && this.pointer.x > this.x ? -1 : 1
    // with no margins to fly in, take the shortest way off the text
    if (!area.hasMargins || this.onName) away = this.onLeft ? -1 : 1
    this.exitX = this.x + away * 260
    this.exitY = -BOX * 2
    this.vx = away * FLEEING * 0.6
    this.vy = -FLEEING * 0.7
    this.nearness = 0.35 // towards us
    this.setState('fleeing')
    this.exitX = this.keepClearOfText(this.exitX, BOX / 2, area)
  }

  private isTouched(perch: Perch | undefined, span: number) {
    if (!this.pointer) return false
    const { x, y } = this.pointer
    if (hypot(x - this.x, y - this.y) < span * 0.6 + 6) return true
    if (this.state !== 'resting' || !perch || this.onName) return false
    // the whole flower, stamens included
    const across = (x - perch.x) / (perch.size * 2.5)
    const down = (y - perch.y - perch.size * 0.06) / (perch.size * 1.7)
    return hypot(across, down) < 1
  }

  private keepClearOfText(x: number, span: number, area: Area) {
    if (!area.hasMargins || this.onName) return x
    return this.onLeft
      ? min(x, area.textLeft - span / 2)
      : max(x, area.textRight + span / 2)
  }

  private fly(
    seconds: number,
    perch: Perch | undefined,
    span: number,
    area: Area
  ) {
    const arriving = this.state === 'arriving' && perch
    const toX = (arriving ? perch.x : this.exitX) - this.x
    const toY = (arriving ? perch.y : this.exitY) - this.y
    const distance = hypot(toX, toY) || 1
    if (arriving && distance < 3) {
      this.wait = between(RESTS_FOR)
      this.setState('resting')
      return
    }

    // heads for its goal, slowing to land, and wanders on the way
    const fleeing = this.state === 'fleeing'
    const top = fleeing
      ? FLEEING
      : arriving
        ? this.onName
          ? GREETING
          : ARRIVING
        : LEAVING
    const speed = arriving ? min(top, 14 + distance * 1.3) : top
    const wander = arriving ? min(1, distance / 90) : fleeing ? 1.4 : 1
    const t = this.time / 1000
    const wantX = (toX / distance) * speed + wander * 55 * sin(t * 2.3)
    const wantY =
      (toY / distance) * speed +
      wander * (60 * sin(t * 3.7) + 30 * sin(t * 7.9))
    const turn = min(1, seconds * (fleeing ? 7 : 4))
    this.vx += (wantX - this.vx) * turn
    this.vy += (wantY - this.vy) * turn
    this.x = this.keepClearOfText(this.x + this.vx * seconds, span, area)
    this.y += this.vy * seconds
  }

  private draw(seconds: number, perch: Perch | undefined) {
    this.seenOn = perch
    const resting = this.state === 'resting'
    const fleeing = this.state === 'fleeing'
    const inwards = this.onLeft ? 1 : -1
    const ease = min(1, seconds * (fleeing ? 9 : 5))
    const settle = (from: number, to: number) => from + (to - from) * ease

    let facing: Vec
    if (resting) {
      // turned partly towards us, head up, wings slowly opening and closing
      facing = [inwards * 0.8, 0.34, 0.55]
      this.raised = settle(this.raised, 1.02 + 0.42 * sin(this.time / 800))
      this.scale = settle(this.scale, 1)
    } else {
      facing = headingOf(this.vx, this.vy, this.time)
      this.flap += seconds * PI * 2 * (fleeing ? 11 : FLAPS)
      this.raised = raisedAt(this.flap)
      const toGo = perch ? hypot(perch.x - this.x, perch.y - this.y) : 300
      const far = this.state === 'arriving' ? min(1, toGo / 220) : 1
      this.scale += (1 + this.nearness * far - this.scale) * min(1, seconds * 2)
    }
    this.facing = unit([
      settle(this.facing[0], facing[0]),
      settle(this.facing[1], facing[1]),
      settle(this.facing[2], facing[2]),
    ])
    this.tilt = settle(this.tilt, resting && perch ? perch.tilt : 0)
    if (RED_REFLECTION_ON_WINGS) {
      // there's no flower to reflect when it's on the name
      const change =
        resting && !this.onName
          ? 1 / REFLECTION_APPEARS
          : -1 / (fleeing ? REFLECTION_FLEES : REFLECTION_GOES)
      this.reflection = clamp(this.reflection + change * seconds * 1000, 0, 1)
      this.canvas.dataset.reflection = this.reflection.toFixed(2)
    }

    const dpr = min(window.devicePixelRatio || 1, 2)
    if (this.canvas.width !== BOX * dpr)
      this.canvas.width = this.canvas.height = BOX * dpr
    const { ctx } = this
    const wing = wingOn(perch) * this.scale
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, BOX, BOX)
    ctx.translate(BOX / 2, BOX / 2)
    ctx.rotate(this.tilt)
    if (!resting) ctx.translate(0, wing * bobAt(this.flap))
    ctx.scale(wing, wing)
    ctx.lineJoin = ctx.lineCap = 'round'
    const red = this.reflection ** 2 * (3 - 2 * this.reflection)
    drawButterfly(ctx, look, this.facing, this.raised, resting, red)
    let { x, y } = this
    let size = ''
    if (this.shrink !== 1) {
      // towards the same corner of the window as the flowers
      const corner =
        x < window.innerWidth / 2 ? 0 : document.documentElement.clientWidth
      x = corner + (x - corner) * this.shrink
      const bottom = screenBottom()
      y = bottom + (y - bottom) * this.shrink
      size = ` scale(${this.shrink})`
    }
    this.canvas.style.transform = `translate(${x - BOX / 2}px, ${y - BOX / 2}px)${size}`
  }
}

/** Draws it with its feet at 0,0 and wings 1 long. */
export function drawButterfly(
  ctx: CanvasRenderingContext2D,
  look: Look,
  facing: Vec,
  raised: number,
  standing = false,
  reflection = 0
) {
  const right = unit(cross(facing, [0, 1, 0]))
  const up = cross(right, facing)
  const along = project(facing)
  const above = project(up)
  const point = (forward: number, high: number) =>
    [
      along.x * forward + above.x * high,
      along.y * forward + above.y * high,
    ] as const

  if (standing) {
    ctx.strokeStyle = look.body
    ctx.lineWidth = 0.03
    ctx.beginPath()
    for (const at of [-0.08, 0.06, 0.2]) {
      ctx.moveTo(...point(at, 0.2))
      ctx.lineTo(...point(at * 1.5, 0))
    }
    ctx.stroke()
  }

  const wings = [-1, 1]
    .map((side) => {
      const out: Vec = [
        right[0] * side * cos(raised) + up[0] * sin(raised),
        right[1] * side * cos(raised) + up[1] * sin(raised),
        right[2] * side * cos(raised) + up[2] * sin(raised),
      ]
      return { out, ...project(out) }
    })
    .sort((a, b) => a.depth - b.depth)

  /* Colour that's strongest level with the petals and gone further up. downX and downY
     are how far down the screen a step along each of the wing's own axes goes. */
  const reflect = (downX: number, downY: number) => {
    const steepness = max(0.05, downX ** 2 + downY ** 2)
    const from = point(0.04, 0.22)[1]
    const level = (y: number) =>
      [
        (downX / steepness) * (y - from),
        (downY / steepness) * (y - from),
      ] as const
    const red = ctx.createLinearGradient(...level(0.1), ...level(-0.95))
    for (const [at, share] of [
      [0, 1],
      [0.35, 0.55],
      [0.7, 0.16],
      [1, 0],
    ])
      red.addColorStop(
        at,
        `rgb(${look.reflection.join(' ')} / ${share * REFLECTION_STRENGTH * reflection})`
      )
    return red
  }

  const drawWing = ({ out, x, y, depth }: (typeof wings)[number]) => {
    const normal = unit(cross(out, facing))
    const lit = abs(
      normal[0] * LAMP[0] + normal[1] * LAMP[1] + normal[2] * LAMP[2]
    )
    const light = 0.62 + 0.38 * lit + 0.06 * depth
    ctx.save()
    ctx.translate(...point(0.04, 0.22))
    // a flat wing seen at an angle is just a skewed one
    ctx.transform(x, y, -along.x, -along.y, 0, 0)
    const color = `rgb(${look.wing.map((c) => Math.round(c * light)).join(' ')})`
    drawWings(ctx, look, color, reflection ? reflect(y, -along.y) : undefined)
    ctx.restore()
  }

  drawWing(wings[0])
  drawBody(ctx, look, point)
  drawWing(wings[1])
}

/** One side's two wings, reaching from 0 to 1 across. */
function drawWings(
  ctx: CanvasRenderingContext2D,
  look: Look,
  color: string,
  reflection?: CanvasGradient
) {
  const fill = () => {
    ctx.fillStyle = color
    ctx.fill()
    if (!reflection) return
    ctx.fillStyle = reflection
    ctx.fill()
  }
  ctx.strokeStyle = look.edge
  ctx.lineWidth = 0.06
  // hind wing
  ctx.beginPath()
  ctx.moveTo(0.03, 0.05)
  ctx.bezierCurveTo(0.45, 0.02, 0.82, 0.2, 0.72, 0.52)
  ctx.bezierCurveTo(0.64, 0.82, 0.36, 0.84, 0.24, 0.66)
  ctx.bezierCurveTo(0.14, 0.5, 0.06, 0.3, 0.03, 0.05)
  fill()
  ctx.stroke()
  // fore wing
  ctx.beginPath()
  ctx.moveTo(0.03, -0.08)
  ctx.bezierCurveTo(0.25, -0.5, 0.65, -0.84, 0.97, -0.76)
  ctx.bezierCurveTo(1.04, -0.5, 0.9, -0.08, 0.66, 0.08)
  ctx.bezierCurveTo(0.44, 0.16, 0.18, 0.1, 0.03, 0.04)
  ctx.closePath()
  fill()
  ctx.stroke()
  // veins
  ctx.lineWidth = 0.025
  ctx.beginPath()
  for (const [x, y] of [
    [0.84, -0.62],
    [0.86, -0.34],
    [0.72, -0.06],
    [0.62, 0.36],
    [0.42, 0.66],
  ]) {
    ctx.moveTo(0.05, 0)
    ctx.quadraticCurveTo(x * 0.5, y * 0.35, x, y)
  }
  ctx.stroke()
}

function drawBody(
  ctx: CanvasRenderingContext2D,
  look: Look,
  point: (forward: number, high: number) => readonly [number, number]
) {
  ctx.strokeStyle = ctx.fillStyle = look.body
  // slim tail, thicker middle, round head
  for (const [from, to, width] of [
    [-0.46, 0.1, 0.075],
    [-0.12, 0.2, 0.12],
  ]) {
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(...point(from, from < -0.4 ? 0.15 : 0.2))
    ctx.lineTo(...point(to, 0.21))
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(...point(0.29, 0.23), 0.065, 0, PI * 2)
  ctx.fill()
  // antennae
  ctx.lineWidth = 0.03
  ctx.beginPath()
  for (const lift of [0.5, 0.62]) {
    ctx.moveTo(...point(0.32, 0.26))
    ctx.quadraticCurveTo(...point(0.45, lift - 0.12), ...point(0.72, lift))
  }
  ctx.stroke()
}
