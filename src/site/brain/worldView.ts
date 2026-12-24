import * as THREE from 'three'
import { gsap } from '../lib/gsap'
import { GLYPHS, GLYPH_SETS, RAMP_SIZE, SNAP_TO_GRID, createAsciiPoints, gridUniforms } from './ascii'
import type { Engine } from './engine'
import type { GlyphSet } from './regions'

/*
 * Inside a region: an endless tunnel of characters (letters in the language area, steam in the taste one…)
 * that you travel through on a rail. Scroll / swipe / arrows move you forward, the mouse looks around.
 * The world's content (HTML cards) sits along the rail: this view projects their positions every frame.
 * Warps (arriving, leaving, jumping to another region) are the same tunnel at full speed.
 */

const TUNNEL_LENGTH = 46
const TUNNEL_POINTS = 11000

const VERTEX = /* glsl */ `
attribute vec4 aTunnel; // angle, depth, radius jitter, rand

uniform float uTime;
uniform float uTravel;
uniform float uWarp;
uniform float uFade;
uniform float uLength;
uniform float uGlyphStart;
uniform float uGlyphCount;
uniform vec3 uColor;
uniform vec3 uAccent;

varying float vGlyph;
varying float vAlpha;
varying float vHot;
varying vec3 vColor;

${SNAP_TO_GRID}

float hash(float n) { return fract(sin(n) * 43758.5453); }

void main() {
  float angle = aTunnel.x;
  float rand = aTunnel.w;
  float depth = mod(aTunnel.y - uTravel, uLength);  // 0 = at the camera, uLength = far away
  float z = -depth;

  // a slowly breathing, winding tube
  float radius = 3.1 + 0.55 * sin(angle * 3.0 + aTunnel.y * 0.35 + uTime * 0.3) + aTunnel.z;
  vec3 pos = vec3(cos(angle) * radius, sin(angle) * radius * 0.8, z);
  pos.x += sin((aTunnel.y - uTravel) * 0.12) * 0.9;
  pos.y += cos((aTunnel.y - uTravel) * 0.09) * 0.5;

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;

  // rings of light running along the walls
  float ring = exp(-pow((depth - mod(uTime * 6.0 + rand * 0.5, uLength)) * 0.9, 2.0));
  // the far end stays dim, so the cards in the middle of the tube stay readable
  float fog = smoothstep(uLength * 0.55, uLength * 0.12, depth) * smoothstep(0.6, 3.0, depth);
  float intensity = fog * (0.35 + 0.45 * rand) + ring * 0.5 + uWarp * 0.35;

  // the region's own characters, changing now and then; plain ramp characters in the distance
  float swap = floor(uTime * (0.4 + rand) + rand * 10.0);
  float own = uGlyphStart + floor(hash(rand * 31.7 + swap) * uGlyphCount);
  float ramp = 1.0 + floor(clamp(intensity, 0.0, 0.99) * ${(RAMP_SIZE - 1).toFixed(1)});
  float glyph = mix(ramp, own, step(0.35, fog + uWarp));

  vGlyph = intensity < 0.06 ? 0.0 : glyph;
  vHot = ring + uWarp;
  // walls in the region's colour, the rings of light running along them closer to white
  vColor = mix(uAccent, uColor, clamp(ring * 0.6, 0.0, 1.0));
  vAlpha = clamp(intensity, 0.0, 1.0) * uFade;
  snapToGrid();
}
`

export type ItemFrame = { x: number; y: number; scale: number; opacity: number }
export type RailItem = { depth: number; x: number; y: number }

type Options = {
  atlas: THREE.Texture
  reducedMotion: boolean
  /** every frame: where each item of the rail is on screen, and the progress along the rail (0 → 1) */
  onFrame: (items: ItemFrame[], progress: number) => void
}

export const createWorldView = (engine: Engine, options: Options) => {
  const { size } = engine
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 80)

  const data = new Float32Array(TUNNEL_POINTS * 4)
  for (let i = 0; i < TUNNEL_POINTS; i++) {
    data.set(
      [Math.random() * Math.PI * 2, Math.random() * TUNNEL_LENGTH, (Math.random() - 0.5) * 0.5, Math.random()],
      i * 4
    )
  }
  const geometry = new THREE.BufferGeometry()
  // positions are computed in the shader; three needs a position attribute anyway
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TUNNEL_POINTS * 3), 3))
  geometry.setAttribute('aTunnel', new THREE.BufferAttribute(data, 4))

  const uniforms = {
    ...gridUniforms(),
    uTime: { value: 0 },
    uTravel: { value: 0 },
    uWarp: { value: 0 },
    uFade: { value: 0 },
    uLength: { value: TUNNEL_LENGTH },
    uGlyphStart: { value: GLYPH_SETS.letters.start },
    uGlyphCount: { value: GLYPH_SETS.letters.count },
    uAtlas: { value: options.atlas },
    uGlyphs: { value: GLYPHS.length },
    uColor: { value: new THREE.Color('#f3f2ee') },
    uAccent: { value: new THREE.Color('#f3f2ee') }
  }
  const tunnel = createAsciiPoints(geometry, VERTEX, uniforms)
  scene.add(tunnel.group)

  const offResize = engine.onResize(() => {
    camera.aspect = size.width / size.height
    camera.fov = size.width < 700 ? 70 : 60
    camera.updateProjectionMatrix()
    uniforms.uResolution.value.set(size.width * size.dpr, size.height * size.dpr)
    uniforms.uCell.value = (size.width < 700 ? 9 : 11) * size.dpr
  })

  // ---------- the rail
  let items: RailItem[] = []
  let railLength = 1
  let progress = 0 // world units along the rail
  let targetProgress = 0
  let warpTravel = 0 // extra distance covered by warps
  let active = false

  const moveBy = (amount: number) => {
    if (!active) return
    targetProgress = THREE.MathUtils.clamp(targetProgress + amount, 0, railLength)
  }

  const onWheel = (event: WheelEvent) => {
    if (!active) return
    event.preventDefault()
    const pixels = event.deltaMode === 1 ? event.deltaY * 32 : event.deltaY
    moveBy(pixels * 0.012)
  }
  let touchY: number | null = null
  const onTouchStart = (event: TouchEvent) => {
    touchY = event.touches[0]?.clientY ?? null
  }
  const onTouchMove = (event: TouchEvent) => {
    const y = event.touches[0]?.clientY
    if (touchY === null || y === undefined) return
    moveBy((touchY - y) * 0.03)
    touchY = y
  }
  const onKey = (event: KeyboardEvent) => {
    if (!active || (event.target as HTMLElement | null)?.closest?.('input, textarea')) return
    if (['ArrowDown', 'PageDown', ' '].includes(event.key)) moveBy(3.2)
    else if (['ArrowUp', 'PageUp'].includes(event.key)) moveBy(-3.2)
    else return
    event.preventDefault()
  }

  // look around with the mouse
  const look = { x: 0, y: 0, targetX: 0, targetY: 0 }
  const onPointerMove = (event: PointerEvent) => {
    look.targetX = (event.clientX / size.width - 0.5) * 2
    look.targetY = (event.clientY / size.height - 0.5) * 2
  }

  window.addEventListener('wheel', onWheel, { passive: false })
  window.addEventListener('touchstart', onTouchStart, { passive: true })
  window.addEventListener('touchmove', onTouchMove, { passive: true })
  window.addEventListener('keydown', onKey)
  window.addEventListener('pointermove', onPointerMove)

  // ---------- frame
  const frames: ItemFrame[] = []
  const point = new THREE.Vector3()

  const render = (delta: number) => {
    uniforms.uTime.value += options.reducedMotion ? delta * 0.3 : delta
    progress += (targetProgress - progress) * Math.min(1, delta * 4)
    uniforms.uTravel.value = progress * 1.6 + warpTravel

    look.x += (look.targetX - look.x) * Math.min(1, delta * 3)
    look.y += (look.targetY - look.y) * Math.min(1, delta * 3)
    camera.rotation.set(-look.y * 0.12, -look.x * 0.18, 0)
    camera.updateMatrixWorld()

    items.forEach((item, index) => {
      const distance = item.depth - progress
      point.set(item.x, item.y, -distance).project(camera)
      const frame = (frames[index] ??= { x: 0, y: 0, scale: 0, opacity: 0 })
      frame.x = (point.x * 0.5 + 0.5) * size.width
      frame.y = (0.5 - point.y * 0.5) * size.height
      frame.scale = Math.min(2, 4 / Math.max(distance, 0.4))
      // only the next few cards: the rest is still in the dark
      const fadeIn = 1 - THREE.MathUtils.smoothstep(distance, 5.5, 9.5)
      const fadeOut = THREE.MathUtils.smoothstep(distance, 0.6, 2.2)
      frame.opacity = distance <= 0.4 || point.z > 1 ? 0 : fadeIn * fadeOut * uniforms.uFade.value
    })
    frames.length = items.length
    options.onFrame(frames, railLength > 0 ? progress / railLength : 0)

    engine.renderer.render(scene, camera)
  }

  /** run the tunnel at full speed for a while (arrival: fast then slowing down; departure: the opposite) */
  const warp = (direction: 'in' | 'out', duration: number) =>
    new Promise<void>((resolve) => {
      if (options.reducedMotion) {
        uniforms.uFade.value = direction === 'in' ? 1 : 0
        uniforms.uWarp.value = 0
        resolve()
        return
      }
      const state = { speed: direction === 'in' ? 1 : 0 }
      gsap.to(state, {
        speed: direction === 'in' ? 0 : 1,
        duration,
        ease: direction === 'in' ? 'power3.out' : 'power3.in',
        onUpdate: () => {
          warpTravel += state.speed * 1.4
          uniforms.uWarp.value = state.speed
        },
        onComplete: resolve
      })
      gsap.to(uniforms.uFade, { value: direction === 'in' ? 1 : 0, duration: direction === 'in' ? 0.6 : duration })
    })

  return {
    render,

    /** load a region's world: its characters and what sits along the rail */
    load: (glyphs: GlyphSet, accent: string, railItems: RailItem[], length: number) => {
      uniforms.uAccent.value.set(accent)
      uniforms.uGlyphStart.value = GLYPH_SETS[glyphs].start
      uniforms.uGlyphCount.value = GLYPH_SETS[glyphs].count
      items = railItems
      railLength = length
      progress = 0
      targetProgress = 0
    },

    arrive: () => warp('in', 2.2),

    /** a flash of the walls (the reflex test's signal) */
    pulse: () => {
      if (options.reducedMotion) return
      gsap.fromTo(uniforms.uWarp, { value: 0.8 }, { value: 0, duration: 0.7, ease: 'power2.out', overwrite: true })
    },
    leave: () => warp('out', 1.1),

    setActive: (value: boolean) => {
      active = value
    },

    /** jump along the rail (keyboard focus on an item, progress bar…) */
    goTo: (depth: number) => {
      targetProgress = THREE.MathUtils.clamp(depth, 0, railLength)
    },

    dispose: () => {
      offResize()
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointermove', onPointerMove)
      geometry.dispose()
      tunnel.dispose()
    }
  }
}

export type WorldView = ReturnType<typeof createWorldView>
