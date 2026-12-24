/*
 * A brain made of points, generated (no 3D model to download):
 * two hemispheres folded by ridged noise (gyri / sulci), a cerebellum with thin folds, a brainstem.
 * Every point gets its surface normal (for the ASCII shading), a random seed, how deep it sits in a fold,
 * and the region it belongs to (see regions.ts).
 * Deterministic: same brain on every visit.
 */

type Vec3 = [number, number, number]

const mulberry32 = (seed: number) => () => {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// ---------- classic 3D Perlin noise (seeded)

const createNoise = (random: () => number) => {
  const p = Array.from({ length: 256 }, (_, index) => index)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[p[i], p[j]] = [p[j], p[i]]
  }
  const perm = new Uint8Array(512)
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]

  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
  const lerp = (a: number, b: number, t: number) => a + t * (b - a)
  const grad = (hash: number, x: number, y: number, z: number) => {
    const h = hash & 15
    const u = h < 8 ? x : y
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v)
  }

  return (x: number, y: number, z: number) => {
    const X = Math.floor(x) & 255
    const Y = Math.floor(y) & 255
    const Z = Math.floor(z) & 255
    x -= Math.floor(x)
    y -= Math.floor(y)
    z -= Math.floor(z)
    const u = fade(x)
    const v = fade(y)
    const w = fade(z)
    const A = perm[X] + Y
    const AA = perm[A] + Z
    const AB = perm[A + 1] + Z
    const B = perm[X + 1] + Y
    const BA = perm[B] + Z
    const BB = perm[B + 1] + Z
    return lerp(
      lerp(
        lerp(grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z), u),
        lerp(grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z), u),
        v
      ),
      lerp(
        lerp(grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1), u),
        lerp(grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1), u),
        v
      ),
      w
    )
  }
}

// ---------- small vector helpers

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
]
const normalize = (a: Vec3): Vec3 => scale(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1))
const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

const randomDirection = (random: () => number): Vec3 => {
  const z = random() * 2 - 1
  const angle = random() * Math.PI * 2
  const r = Math.sqrt(1 - z * z)
  return [r * Math.cos(angle), z, r * Math.sin(angle)]
}

/** Point on a surface S(direction) + its normal, by finite differences. */
const sampleSurface = (surface: (dir: Vec3) => { point: Vec3; ridge: number }, dir: Vec3, center: Vec3) => {
  const { point, ridge } = surface(dir)
  const helper: Vec3 = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
  const t1 = normalize(cross(dir, helper))
  const t2 = cross(dir, t1)
  const eps = 0.004
  const a = surface(normalize(add(dir, scale(t1, eps)))).point
  const b = surface(normalize(add(dir, scale(t2, eps)))).point
  let normal = normalize(cross(sub(a, point), sub(b, point)))
  if (dot(normal, sub(point, center)) < 0) normal = scale(normal, -1)
  return { point, normal, ridge }
}

export type BrainCloud = {
  count: number
  positions: Float32Array
  normals: Float32Array
  starts: Float32Array
  /** rand, ridge (0 = bottom of a fold, 1 = top), region index (-1 = none), region weight */
  data: Float32Array
  anchors: { position: Vec3; normal: Vec3 }[]
}

const CORTEX_PER_SIDE = 14000
const CEREBELLUM = 4200
const STEM = 1100
const REGION_RADIUS = 0.3

export const createBrain = (targets: Vec3[], seed = 7): BrainCloud => {
  const random = mulberry32(seed)
  const noise = createNoise(random)

  const points: { point: Vec3; normal: Vec3; ridge: number }[] = []

  // ---------- cortex: two folded half-ellipsoids, flat where they face each other
  for (const side of [-1, 1]) {
    const center: Vec3 = [side * 0.3, 0.02, 0]

    const cortex = (dir: Vec3) => {
      const front = dir[2] > 0
      const rx = 0.42 + (dir[1] < 0 && dir[1] > -0.7 && Math.abs(dir[2]) < 0.55 ? 0.05 : 0) // temporal lobes
      const ry = (dir[1] < 0 ? 0.44 : 0.6) * (front ? 0.96 : 1) // flatter underneath
      const rz = front ? 0.9 : 0.86
      const base: Vec3 = add(center, [dir[0] * rx, dir[1] * ry, dir[2] * rz])
      const outward = normalize([dir[0] / rx, dir[1] / ry, dir[2] / rz])

      // domain-warped ridged noise: winding folds instead of blobs
      const q: Vec3 = scale(base, 2.4)
      const warp: Vec3 = [
        noise(q[0] + 11, q[1], q[2]) * 0.55,
        noise(q[0], q[1] + 23, q[2]) * 0.55,
        noise(q[0], q[1], q[2] + 37) * 0.55
      ]
      const n = noise(q[0] * 2.1 + warp[0] * 2, q[1] * 2.1 + warp[1] * 2, q[2] * 2.1 + warp[2] * 2)
      const ridge = Math.pow(1 - Math.min(1, Math.abs(n) * 2.2), 1.6)
      const point = add(base, scale(outward, (ridge - 0.5) * 0.06))

      // medial wall: the two hemispheres meet along a flat face (the longitudinal fissure)
      if (side * point[0] < 0.022) point[0] = side * 0.022
      return { point, ridge }
    }

    for (let i = 0; i < CORTEX_PER_SIDE; i++) {
      const sample = sampleSurface(cortex, randomDirection(random), center)
      if (side * sample.point[0] <= 0.0221) sample.normal = [-side, 0, 0]
      points.push(sample)
    }
  }

  // ---------- cerebellum: tucked under the back, with thin horizontal folds
  {
    const center: Vec3 = [0, -0.4, -0.66]
    const cerebellum = (dir: Vec3) => {
      const rx = 0.44
      const ry = 0.2
      const rz = 0.27
      const base: Vec3 = add(center, [dir[0] * rx, dir[1] * ry, dir[2] * rz])
      const outward = normalize([dir[0] / rx, dir[1] / ry, dir[2] / rz])
      const folds =
        0.5 + 0.5 * Math.sin((base[1] * 1.0 - base[2] * 0.35) * 82 + noise(base[0] * 4, base[1] * 4, base[2] * 4) * 2.5)
      // a notch in the middle (the vermis)
      const notch = Math.exp(-Math.pow(base[0] / 0.05, 2)) * 0.03
      return { point: add(base, scale(outward, folds * 0.014 - notch)), ridge: folds }
    }
    for (let i = 0; i < CEREBELLUM; i++) points.push(sampleSurface(cerebellum, randomDirection(random), center))
  }

  // ---------- brainstem: a slightly bent column under the middle
  for (let i = 0; i < STEM; i++) {
    const t = random()
    const angle = random() * Math.PI * 2
    const y = -0.28 - t * 0.72
    const radius = 0.12 - t * 0.03
    const axis: Vec3 = [0, y, -0.14 - t * 0.14]
    const normal: Vec3 = [Math.cos(angle), 0, Math.sin(angle)]
    points.push({ point: add(axis, scale(normal, radius)), normal, ridge: 0.5 + 0.5 * Math.sin(y * 40) })
  }

  // ---------- regions: snap each target onto the surface, tag the points around it
  const anchors = targets.map((target) => {
    let best = points[0]
    let bestDistance = Infinity
    for (const sample of points) {
      const d = distance(sample.point, target)
      if (d < bestDistance) {
        bestDistance = d
        best = sample
      }
    }
    return { position: best.point, normal: best.normal }
  })

  const count = points.length
  const positions = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)
  const starts = new Float32Array(count * 3)
  const data = new Float32Array(count * 4)

  points.forEach((sample, i) => {
    positions.set(sample.point, i * 3)
    normals.set(sample.normal, i * 3)
    // where the point comes from when the brain assembles: a wide, flat cloud
    const from = scale(randomDirection(random), 3 + random() * 5)
    starts.set([from[0] * 1.6, from[1] * 0.7, from[2]], i * 3)

    let region = -1
    let weight = 0
    anchors.forEach((anchor, index) => {
      const w = 1 - distance(sample.point, anchor.position) / REGION_RADIUS
      if (w > weight) {
        weight = w
        region = index
      }
    })
    data.set([random(), sample.ridge, region, weight], i * 4)
  })

  return { count, positions, normals, starts, data, anchors }
}
