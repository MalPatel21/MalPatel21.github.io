/**
 * Makes far.webp and near.webp, the mountains behind the lilies on the homepage.
 * Each one is a real terrain: ridged noise, worn down by simulated rain, then seen
 * from the front in dim, cool light. Only needed again to change how they look:
 *
 *   node src/assets/mountains/generate.mjs
 */
import { fileURLToPath } from 'node:url'

import sharp from 'sharp'

const { floor, min, max, abs, sqrt, exp, hypot, round, cos, sin, PI } = Math

const WIDTH = 2880 // of the pictures, in px
const GRID = 2 // px per terrain cell
const DEPTH = 460 // of the terrain, in cells
const BACKGROUND = [5, 5, 5] // the page's own colour
const STARLIGHT = [150, 168, 196]

const RANGES = [
  {
    file: 'far.webp',
    seed: 71,
    height: 470,
    peak: 250, // roughly how high it stands, in px
    grain: 300, // size of its mountains, in cells
    light: 0.085, // how much light it catches
    fades: 0.34, // how far down the slopes the light reaches
    haze: 0.02, // mist gathering towards its foot
    texture: 0.12,
    blur: 1.6,
    savedWidth: WIDTH / 2, // it's hazy, so it doesn't need the detail
  },
  {
    file: 'near.webp',
    seed: 23,
    height: 270,
    peak: 165,
    grain: 210,
    light: 0.14,
    fades: 0.4,
    haze: 0,
    texture: 0.3,
    blur: 0.4,
    savedWidth: WIDTH,
  },
]

const smooth = (t) => {
  const c = max(0, min(1, t))
  return c * c * (3 - 2 * c)
}

function randomFrom(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Gradient noise, about -1 to 1. */
function noiseFrom(random) {
  const order = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const j = floor(random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  const slopes = order.map((n) => [
    cos((n / 256) * PI * 2),
    sin((n / 256) * PI * 2),
  ])
  const corner = (ix, iy, dx, dy) => {
    const [gx, gy] = slopes[(order[ix & 255] + iy) & 255]
    return gx * dx + gy * dy
  }
  return (x, y) => {
    const ix = floor(x)
    const iy = floor(y)
    const fx = x - ix
    const fy = y - iy
    const u = fx ** 3 * (fx * (fx * 6 - 15) + 10)
    const v = fy ** 3 * (fy * (fy * 6 - 15) + 10)
    const top =
      corner(ix, iy, fx, fy) * (1 - u) + corner(ix + 1, iy, fx - 1, fy) * u
    const low =
      corner(ix, iy + 1, fx, fy - 1) * (1 - u) +
      corner(ix + 1, iy + 1, fx - 1, fy - 1) * u
    return (top * (1 - v) + low * v) * 1.5
  }
}

function makeTerrain({ seed, grain, peak }, wide) {
  const random = randomFrom(seed)
  const noise = noiseFrom(random)
  const land = new Float32Array(wide * DEPTH)
  for (let z = 0; z < DEPTH; z++)
    for (let x = 0; x < wide; x++) {
      // bent slightly, so ridges wander
      const bx = x + 30 * noise(x / 90, z / 90 + 7)
      const bz = z + 30 * noise(x / 90 + 31, z / 90)
      let ridges = 0
      let size = 1
      let share = 0.56
      let weight = 1
      for (let octave = 0; octave < 7; octave++) {
        const n = 1 - abs(noise((bx / grain) * size, (bz / grain) * size + 9))
        const crest = n * n * weight
        ridges += crest * share
        weight = min(1, crest * 1.6)
        size *= 2.07
        share *= 0.47
      }
      // one long range, rising to a crest that wanders and varies in height
      const crestAt = DEPTH * (0.62 + 0.12 * noise(x / 210, 3.3))
      const away = (z - crestAt) / (z < crestAt ? DEPTH * 0.62 : DEPTH * 0.38)
      const range = smooth((1 - abs(away)) * 1.25)
      // lower in the middle, where the text is
      const middle = exp(-(((x - wide / 2) / (wide * 0.2)) ** 2))
      const tall = (0.78 + 0.45 * noise(x / 260 + 5, 1.7)) * (1 - 0.42 * middle)
      land[z * wide + x] =
        (peak / GRID) * range * tall * (0.02 + 1.45 * ridges ** 1.1)
    }
  erode(land, wide, random)
  return land
}

/** Rain: each drop runs downhill, cutting where it's fast and settling where it's slow. */
function erode(land, wide, random) {
  const sample = (x, z) => {
    const ix = floor(x)
    const iz = floor(z)
    const u = x - ix
    const v = z - iz
    const i = iz * wide + ix
    const a = land[i]
    const b = land[i + 1]
    const c = land[i + wide]
    const d = land[i + wide + 1]
    return {
      i,
      u,
      v,
      height: (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v,
      sx: (b - a) * (1 - v) + (d - c) * v,
      sz: (c - a) * (1 - u) + (d - b) * u,
    }
  }
  // spread over a few cells, so it carves valleys and not scratches
  const brush = []
  for (let bz = -3; bz <= 3; bz++)
    for (let bx = -3; bx <= 3; bx++)
      if (hypot(bx, bz) < 3.2) brush.push([bx, bz, 3.2 - hypot(bx, bz)])
  const total = brush.reduce((sum, [, , w]) => sum + w, 0)
  const change = ({ i }, amount) => {
    for (const [bx, bz, w] of brush)
      land[i + bz * wide + bx] += (amount * w) / total
  }
  for (let drop = 0; drop < wide * DEPTH * 0.16; drop++) {
    let x = 4 + random() * (wide - 9)
    let z = 4 + random() * (DEPTH - 9)
    let dx = 0
    let dz = 0
    let speed = 1
    let water = 1
    let carried = 0
    for (let step = 0; step < 48; step++) {
      const here = sample(x, z)
      dx = dx * 0.08 - here.sx * 0.92
      dz = dz * 0.08 - here.sz * 0.92
      const length = hypot(dx, dz)
      if (length < 1e-4) break
      dx /= length
      dz /= length
      x += dx
      z += dz
      if (x < 4 || z < 4 || x > wide - 5 || z > DEPTH - 5) break
      const fall = sample(x, z).height - here.height
      const room = max(-fall, 0.01) * speed * water * 2.5
      if (fall > 0 || carried > room) {
        const settled = fall > 0 ? min(fall, carried) : (carried - room) * 0.3
        carried -= settled
        change(here, settled)
      } else {
        const cut = min((room - carried) * 0.12, -fall)
        carried += cut
        change(here, -cut)
      }
      speed = sqrt(max(0, speed * speed - fall * 2))
      water *= 0.98
    }
  }
}

/** Softens a picture. Done before it's turned into colours, which are too dark to blur
    cleanly. */
function soften(values, height, blur) {
  const reach = Math.ceil(blur * 2.5)
  const weights = []
  for (let d = -reach; d <= reach; d++)
    weights.push(exp(-(d * d) / (2 * blur * blur)))
  const total = weights.reduce((sum, w) => sum + w, 0)
  const pass = (from, across) => {
    const to = new Float32Array(from.length)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < WIDTH; x++) {
        let sum = 0
        for (let d = -reach; d <= reach; d++) {
          const sx = across ? max(0, min(WIDTH - 1, x + d)) : x
          const sy = across ? y : max(0, min(height - 1, y + d))
          sum += from[sy * WIDTH + sx] * weights[d + reach]
        }
        to[y * WIDTH + x] = sum / total
      }
    return to
  }
  return pass(pass(values, true), false)
}

async function render(range) {
  const { height, light, fades, haze, texture, blur, peak, seed, savedWidth } =
    range
  const wide = WIDTH / GRID + 4
  const land = makeTerrain(range, wide)
  const random = randomFrom(seed + 1)
  const noise = noiseFrom(random)
  const at = (x, z) => {
    const ix = floor(x)
    const iz = min(DEPTH - 2, floor(z))
    const u = x - ix
    const v = z - iz
    const i = iz * wide + ix
    return (
      (land[i] * (1 - u) + land[i + 1] * u) * (1 - v) +
      (land[i + wide] * (1 - u) + land[i + wide + 1] * u) * v
    )
  }
  // light from the upper left, a little in front
  const lamp = [-0.76, 0.52, -0.38]

  let lit = new Float32Array(WIDTH * height)
  let solid = new Float32Array(WIDTH * height)
  for (let px = 0; px < WIDTH; px++) {
    const x = 1 + px / GRID
    const column = new Float32Array(height)
    let top = 0 // how high up the picture this column has been filled
    for (let z = 1; z < DEPTH - 2; z += 0.5) {
      const y = (at(x, z) + z * 0.05) * GRID
      if (y <= top) continue
      const rough = texture * noise(x * 0.9, z * 0.9 + y * 0.35)
      const nx = -(at(x + 1, z) - at(x - 0.99, z)) / 2 + rough
      const nz = -(at(x, z + 1) - at(x, z - 1)) / 2 + rough * 0.6
      const facing = (nx * lamp[0] + lamp[1] + nz * lamp[2]) / hypot(nx, 1, nz)
      const shade = max(0, facing) ** 1.7
      for (let row = floor(top); row < min(height, y); row++)
        column[row] = shade
      top = y
    }
    for (let row = 0; row < min(height, top + 1); row++) {
      const i = (height - 1 - row) * WIDTH + px
      const below = max(0, top - row) / peak
      // strongest at the ridge tops, on the higher ground, gone by the foot
      const reach =
        exp(-((below / fades) ** 1.5)) * smooth((row / peak - 0.12) / 0.75)
      solid[i] = max(0, min(1, top - row))
      lit[i] = column[row] * reach * light
    }
  }

  // divided by how solid it is, so the ridge tops keep their light to the very edge
  const softLit = soften(lit, height, blur)
  const softSolid = soften(solid, height, blur)
  lit = softLit.map((n, i) => n / max(0.02, softSolid[i]))
  solid = softSolid

  const pixels = Buffer.alloc(WIDTH * height * 4)
  for (let i = 0; i < lit.length; i++) {
    const up = 1 - floor(i / WIDTH) / height
    const mist = haze * smooth(1 - abs(up - 0.3) / 0.3)
    // fine grain, which also keeps such dim shades from showing as bands
    const grain = 1 + (random() - 0.5) * texture * 1.6
    for (let c = 0; c < 3; c++)
      pixels[i * 4 + c] = floor(
        BACKGROUND[c] + STARLIGHT[c] * (lit[i] * grain + mist) + random()
      )
    pixels[i * 4 + 3] = round(255 * solid[i])
  }
  const raw = { width: WIDTH, height, channels: 4 }
  const { size } = await sharp(pixels, { raw })
    .resize(savedWidth)
    .webp({ lossless: true, effort: 6 })
    .toFile(fileURLToPath(new URL(range.file, import.meta.url)))
  console.log(range.file, `${round(size / 1024)} KB`)
}

for (const range of RANGES) await render(range)
