/**
 * Draws the head of a spider lily (Lycoris radiata), in red or blue.
 *
 * A head is a ring of separate florets on short stalks. Each floret has six narrow
 * petals that curl backwards, and six stamens and a style that arch out and up.
 * It's worked out in 3D, so petals overlap and turn edge-on as real ones do.
 */
import { Glass, outline } from './lily-glass'
import type { PetalRow } from './lily-glass'

type Vec = [number, number, number] // x right, y up, z towards the viewer

const { PI, sin, cos, min, max, hypot } = Math
const rad = (deg: number) => (deg * PI) / 180

/** The flower's colours, from shadow to light. */
export interface Tones {
  shadow: Vec
  mid: Vec
  light: Vec
  edges: number // how much lighter the petals are along their edges
  glass?: boolean // drawn like blue ice instead (see lily-glass.ts)
}

/* Deep, slightly muted reds */
export const RED: Tones = {
  shadow: [66, 12, 18],
  mid: [150, 28, 34],
  light: [196, 58, 56],
  edges: 0,
}

/* Deep, dusty blues, for the pale page */
export const BLUE: Tones = {
  shadow: [40, 54, 114],
  mid: [63, 86, 166],
  light: [138, 156, 212],
  edges: 0.55,
}

/* Blue ice */
export const ICE: Tones = { ...BLUE, glass: true }

const LAMP: Vec = [-0.37, 0.76, 0.53] // light from the upper left

const add = (a: Vec, b: Vec, k = 1): Vec => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (a: Vec): Vec => {
  const length = hypot(...a) || 1
  return [a[0] / length, a[1] / length, a[2] / length]
}
const mix = (a: Vec, b: Vec, t: number): Vec => add(a, add(b, a, -1), t)

/** The same seed always gives the same numbers. */
export function randomFrom(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The colour of a surface: `light` 0 to 1, darker further from the viewer. */
function shadeOf(tones: Tones, light: number, depth: number) {
  const t = max(0, min(1, light * (0.8 + 0.2 * max(-1.6, min(1, depth)))))
  const c =
    t < 0.55
      ? mix(tones.shadow, tones.mid, t / 0.55)
      : mix(tones.mid, tones.light, (t - 0.55) / 0.45)
  return `rgb(${c.map(Math.round).join(' ')})`
}

/**
 * Draws a flower head with its stem joining at 0,0.
 * `size` is a petal's length in px. The whole head is about 5 times as wide.
 * `seed` decides its character: the number of florets, how far it tilts and has
 * opened, how tightly its petals curl, and how long its stamens are.
 * `open` runs from 0 (closed buds) to 1 (fully open).
 */
export function drawLilyHead(
  ctx: CanvasRenderingContext2D,
  size: number,
  seed: number,
  open = 1,
  tones = RED
) {
  const color = (light: number, depth: number) => shadeOf(tones, light, depth)
  const glass = tones.glass ? new Glass(ctx, open < 1) : null
  const random = randomFrom(seed)
  const between = (a: number, b: number) => a + random() * (b - a)
  const pieces: { depth: number; draw: () => void }[] = []

  const count = 5 + Math.floor(random() * 3)
  const nod = rad(between(3, 20)) // towards the viewer
  const roll = rad(between(-13, 13)) // to one side
  const spread = between(8, 26) // how high the florets point, in degrees
  const curliness = between(-28, 30)
  const petalLength = between(1.08, 1.32)
  const stamenLength = between(1.65, 2.15)
  const stamenLift = between(0.8, 1.7)
  const lateFloret = random() < 0.45 ? Math.floor(random() * count) : -1

  // where the light would glance off towards the viewer
  const glance = unit(add(LAMP, [0, sin(nod), cos(nod)]))

  const project = ([x, y, z]: Vec) => {
    const up = y * cos(nod) - z * sin(nod)
    return {
      x: (x * cos(roll) + up * sin(roll)) * size,
      y: (x * sin(roll) - up * cos(roll)) * size,
      depth: z * cos(nod) + y * sin(nod),
    }
  }

  /** A thin round stalk, tapering from one width to another (in petal lengths). */
  const addThread = (
    points: Vec[],
    from: number,
    to: number,
    light: number
  ) => {
    if (glass) {
      const flat = points.map(project)
      const thin = (t: number) => max(0.5, (from + (to - from) * t) * size)
      const isStalk = light < 0.5
      const shade = (t: number) =>
        isStalk ? 0.08 + 0.14 * t : 0.24 + 0.68 * t ** 1.7
      outline(flat, thin).forEach((sides, i, { length }) => {
        pieces.push({
          depth: (flat[i].depth + flat[i + 1].depth) / 2,
          draw: () =>
            glass.thread(sides, shade(i / length), shade((i + 1) / length)),
        })
      })
      if (isStalk)
        for (const [i, t] of [0, 0.5].entries())
          pieces.push({
            depth: flat[i].depth - 0.01,
            draw: () =>
              glass.joint(flat[i].x, flat[i].y, thin(t) / 2, shade(t)),
          })
      return
    }
    for (let i = 1; i < points.length; i++) {
      const a = project(points[i - 1])
      const b = project(points[i])
      const t = i / (points.length - 1)
      pieces.push({
        depth: (a.depth + b.depth) / 2,
        draw: () => {
          ctx.strokeStyle = color(light + t * 0.15, b.depth)
          ctx.lineWidth = max(0.45, (from + (to - from) * t) * size)
          ctx.beginPath()
          ctx.moveTo(a.x, a.y)
          ctx.lineTo(b.x, b.y)
          ctx.stroke()
        },
      })
    }
  }

  // more detail when drawn large, so the shading stays smooth
  const steps = size > 60 || (glass && open === 1) ? 44 : 26
  const lanes = size > 60 || glass ? 6 : tones.edges ? 4 : 2 // 4 leaves room for edges

  const addPetal = (
    base: Vec,
    axis: Vec,
    out: Vec,
    length: number,
    open: number
  ) => {
    const across = unit(cross(axis, out))
    const curl = rad(between(195, 255) + curliness) * open
    const start = rad(6 + 28 * open)
    const twist = between(-0.55, 0.55)
    const bow = between(-0.16, 0.16) // petals aren't perfectly straight
    const tone = between(0.86, 1.08)
    const width = between(0.04, 0.049)
    const ripples = between(17, 25)
    const phase = [between(0, PI * 2), between(0, PI * 2)]

    let at = base
    let last: { edge: Vec[]; light: number[] } | null = null
    let lastRow: PetalRow | null = null
    for (let i = 0; i <= steps; i++) {
      const s = i / steps
      // flares out of the throat, runs almost straight, then curls back at the tip
      const closing = 2 * start * s * (1 - open) // a bud's petals meet at the tip
      const angle =
        start + (curl - start) * (0.35 * s + 0.65 * s ** 2.6) - closing
      const heading = unit(
        add(
          add(add([0, 0, 0], axis, cos(angle)), out, sin(angle)),
          across,
          bow * cos(s * PI)
        )
      )
      if (i) at = add(at, heading, length / steps)
      const face = unit(cross(across, heading))
      const turn = twist * s
      const side = add(add([0, 0, 0], across, cos(turn)), face, sin(turn))
      const front = unit(cross(side, heading))

      // slender at the base, then narrowing gradually to a fine point
      const swell = min(1, 0.4 + s * 2)
      const half =
        width * swell * (s < 0.5 ? 1 : max(0, 1 - ((s - 0.5) / 0.5) ** 1.7))
      const wavy = open * min(1, s * 5)

      const edge: Vec[] = []
      const light: number[] = []
      const sheen: number[] = []
      const exposed = min(1, hypot(...at) / 1.15) ** 1.5
      for (let lane = 0; lane <= lanes; lane++) {
        const v = (lane / lanes) * 2 - 1 // -1 at one edge, 1 at the other
        const wave = sin(s * ripples + phase[v < 0 ? 0 : 1])
        const lift =
          half * (0.35 * v * v + 0.62 * wavy * wave * Math.abs(v) ** 1.5)
        const reach = half * v * (1 + 0.16 * wavy * wave)
        edge.push(add(add(at, side, reach), front, lift))
        // the surface is a shallow channel, so its lighting turns gradually
        const normal = unit(
          add(front, side, -0.55 * v - 0.22 * wavy * wave * v)
        )
        if (glass) {
          light.push(Math.abs(dot(normal, LAMP)))
          sheen.push(Math.abs(dot(normal, glance)) ** 40)
          continue
        }
        const lit = 0.5 + 0.5 * Math.abs(dot(normal, LAMP)) ** 1.2
        const midrib = 1 - 0.14 * (1 - Math.abs(v)) ** 3
        light.push(
          tone * midrib * (1.55 * lit - 0.62) * (0.34 + 0.66 * exposed) +
            tones.edges * v ** 4 * exposed
        )
      }

      if (glass) {
        const flat = edge.map(project)
        const row = { along: s, points: flat, light, sheen }
        const before = lastRow
        const depth = flat[lanes / 2].depth
        if (before)
          pieces.push({
            depth,
            draw: () =>
              glass.petal(before, row, {
                tone: (tone - 0.97) * 0.9,
                violet: 0.3 + 0.16 * sin(phase[0]),
                litSide: sin(phase[1]) < 0 ? -0.9 : 0.9,
                behind: max(0, min(1, 0.45 - depth * 0.55)),
              }),
          })
        lastRow = row
        continue
      }

      if (last) {
        const before = last
        for (let lane = 0; lane < lanes; lane++) {
          const quad = [
            before.edge[lane],
            edge[lane],
            edge[lane + 1],
            before.edge[lane + 1],
          ].map(project)
          const depth = (quad[0].depth + quad[2].depth) / 2
          const from = (before.light[lane] + before.light[lane + 1]) / 2
          const to = (light[lane] + light[lane + 1]) / 2
          const shade = (from + to) / 2
          pieces.push({
            depth,
            draw: () => {
              ctx.fillStyle = ctx.strokeStyle = color(shade, depth)
              ctx.lineWidth = 0.4 // hides the seams between pieces
              ctx.beginPath()
              quad.forEach((p, k) =>
                k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)
              )
              ctx.closePath()
              ctx.fill()
              ctx.stroke()
            },
          })
        }
      }
      last = { edge, light }
    }
  }

  /**
   * A stamen, or the style, which is a little longer and has no anther.
   * `wanted` is the direction its tip should lie in, seen from the flower's centre.
   */
  const addStamen = (
    base: Vec,
    axis: Vec,
    wanted: number,
    towards: number,
    isStyle: boolean,
    open: number
  ) => {
    const length =
      stamenLength *
      (isStyle ? between(1.1, 1.2) : between(0.86, 1.06)) *
      (0.25 + 0.75 * open)
    const lift = stamenLift * between(0.8, 1.2)
    const STEPS = 22
    const trace = (aim: number) => {
      const target = unit([cos(aim), sin(aim), towards])
      let at = base
      const points = [at]
      for (let i = 1; i <= STEPS; i++) {
        const s = i / STEPS
        // leaves with the floret, fans out to its own direction, then arches up
        const heading = unit(
          add(
            mix(axis, target, min(1, s * 2.2) * open),
            [0, 1, 0],
            lift * s ** 2 * open
          )
        )
        at = add(at, heading, length / STEPS)
        points.push(at)
      }
      return points
    }
    // the arch and the floret's position shift the tip, so correct the aim
    let aim = wanted
    let points = trace(aim)
    for (let i = 0; i < 6; i++) {
      const [x, y] = points[STEPS]
      const landed = Math.atan2(y, x)
      aim += max(-0.5, min(0.5, (wanted - landed) * 0.8))
      aim = max(rad(-60), min(rad(240), aim))
      points = trace(aim)
    }
    const at = points[STEPS]
    addThread(points, 0.019, 0.011, 0.6)
    if (isStyle) return
    const tip = project(at)
    const before = project(points[STEPS - 1])
    const angle =
      Math.atan2(tip.y - before.y, tip.x - before.x) + between(0.9, 2.2)
    pieces.push({
      depth: tip.depth + 0.01,
      draw: () => {
        if (glass) {
          const long = max(1, size * 0.044)
          glass.bead(tip.x, tip.y, long, max(0.6, size * 0.017), angle)
          return
        }
        ctx.fillStyle = color(0.85, tip.depth)
        ctx.beginPath()
        ctx.ellipse(
          tip.x,
          tip.y,
          max(0.9, size * 0.045),
          max(0.5, size * 0.017),
          angle,
          0,
          PI * 2
        )
        ctx.fill()
      },
    })
  }

  const turn = random() * PI * 2
  const florets = Array.from({ length: count }, (_, i) => {
    const isBud = i === lateFloret
    const opened = isBud ? 0 : open * between(0.88, 1)
    const around = turn + ((i + between(-0.16, 0.16)) / count) * PI * 2
    // buds point up, then lean outwards as they open
    const lean = 0.35 + 0.65 * (isBud ? 0.55 * open : opened)
    const rise = rad(78 + (spread + between(-9, 9) - 78) * lean)
    const axis: Vec = [
      cos(rise) * cos(around),
      sin(rise),
      cos(rise) * sin(around),
    ]
    const stalk = between(0.48, 0.68)
    return {
      isBud,
      opened,
      around,
      axis,
      stalk,
      base: add([0, 0, 0], axis, stalk),
    }
  })

  for (const { isBud, opened, axis, stalk, base } of florets) {
    const up = unit(add([0, 1, 0], axis, -axis[1]))
    const side = cross(axis, up)
    const bend = add(add([0, 0, 0], axis, stalk * 0.5), [0, 1, 0], 0.05)
    addThread([[0, 0, 0], bend, base], 0.045, 0.06, 0.2)

    const offset = between(0, PI / 3)
    for (let k = 0; k < 6; k++) {
      const a = offset + (k * PI) / 3 + between(-0.16, 0.16)
      const out = add(add([0, 0, 0], up, cos(a)), side, sin(a))
      const length = petalLength * between(0.88, 1.08) * (isBud ? 0.62 : 1)
      addPetal(base, axis, out, length, opened)
    }
  }

  // Seven to a floret: six stamens and the style. Left to themselves they'd make
  // a bundle per floret, so they're put in order from left to right, then
  // given evenly spaced directions to make one fan.
  const stamens = florets
    .filter(({ isBud }) => !isBud)
    .flatMap((floret) =>
      Array.from({ length: 7 }, (_, k) => ({
        floret,
        isStyle: k === 3,
        facing:
          floret.around +
          ((k - 3) / 7 + between(-0.05, 0.05)) * ((PI * 2) / count),
      }))
    )
    .sort((a, b) => cos(a.facing) - cos(b.facing))
  stamens.forEach(({ floret, isStyle, facing }, i) => {
    const across = (i + 0.5 + between(-0.4, 0.4)) / stamens.length
    const wanted = rad(162 - 144 * across)
    const { base, axis, opened } = floret
    addStamen(
      add(base, axis, 0.06),
      axis,
      wanted,
      sin(facing) * 0.6,
      isStyle,
      opened
    )
  })

  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  pieces.sort((a, b) => a.depth - b.depth).forEach((piece) => piece.draw())
  glass?.finish()
  ctx.restore()
}
