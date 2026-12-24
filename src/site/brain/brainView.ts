import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { gsap } from '../lib/gsap'
import { createBrain } from './brainGeometry'
import { BINARY_START, GLYPHS, SNAP_TO_GRID, createAsciiPoints, gridUniforms } from './ascii'
import type { Engine } from './engine'
import { REGIONS } from './regions'

/*
 * The brain itself (the hub of /brain): ~33k points printed as ASCII characters on a screen grid.
 * Each point picks its character from its lighting (" .:-=+*#%@"); on top, thought waves leave each region,
 * sparks pop, the cursor heats what it points at, and the hovered / focused region turns into 0s and 1s.
 * It can dive into a region (the camera goes through the surface) and emerge from it,
 * and draws itself small in a corner as the minimap while you are inside a world.
 */

const VERTEX = /* glsl */ `
attribute vec3 aStart;
attribute vec4 aData; // rand, ridge, region, region weight

uniform float uTime;
uniform float uAssemble;
uniform float uHover;
uniform float uFocus;
uniform vec2 uMouse;
uniform float uMouseStrength;
uniform float uAspect;
uniform vec3 uLight;
uniform vec3 uAnchors[4];
uniform vec3 uColor;
uniform vec3 uAccents[4];

varying float vGlyph;
varying float vAlpha;
varying float vHot;
varying vec3 vColor;

${SNAP_TO_GRID}

float hash(float n) { return fract(sin(n) * 43758.5453); }

void main() {
  float rand = aData.x;

  // assembly: from a wide cloud to the brain, the points arriving one after the other
  float t = clamp(uAssemble * 1.8 - rand * 0.8, 0.0, 1.0);
  t = 1.0 - pow(1.0 - t, 3.0);
  vec3 drift = vec3(sin(uTime * 0.3 + rand * 40.0), cos(uTime * 0.25 + rand * 30.0), sin(uTime * 0.2 + rand * 20.0)) * 0.25;
  vec3 pos = mix(aStart + drift, position * (1.0 + sin(uTime * 0.8) * 0.006), t);

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;

  vec3 n = normalize(normalMatrix * normal);
  float facing = dot(n, normalize(-mv.xyz));
  float light = max(dot(n, normalize(uLight)), 0.0);
  // folds: tops of the ridges catch the light, the bottom of the sulci stay dark
  float shade = (0.12 + light * 0.88) * mix(0.2, 1.0, aData.y);
  shade *= mix(1.0, smoothstep(-0.05, 0.3, facing), t);

  // regions
  float inRegion = step(-0.5, aData.z) * smoothstep(0.0, 0.45, aData.w);
  float hover = inRegion * (1.0 - step(0.5, abs(aData.z - uHover)));
  float focus = inRegion * (1.0 - step(0.5, abs(aData.z - uFocus)));

  // thought waves leaving each region, one after the other
  float wave = 0.0;
  for (int i = 0; i < 4; i++) {
    float phase = fract(uTime * 0.16 + float(i) * 0.25);
    float d = distance(position, uAnchors[i]);
    wave += exp(-pow((d - phase * 2.4) * 10.0, 2.0)) * (1.0 - phase);
  }

  // random sparks
  float spark = step(0.9975, hash(rand * 4378.5 + floor(uTime * 7.0) * 12.9898));

  // the cursor heats what it points at
  vec2 ndc = gl_Position.xy / gl_Position.w;
  float mouse = smoothstep(0.22, 0.0, length((ndc - uMouse) * vec2(uAspect, 1.0))) * uMouseStrength;

  float hot = max(max(hover, focus), mouse * 0.7) * t;
  float intensity = clamp(shade + (wave * 0.35 + spark * 0.9) * t + hot * 0.4, 0.0, 0.999);

  // character: from the ramp (curved: more empty cells, so the folds read as lines), or 0 / 1 in the active region
  float glyph = floor(pow(intensity, 1.35) * 10.0);
  float binary = step(hash(rand * 91.7 + floor(uTime * 9.0) * 3.1), hot * 0.75);
  glyph = mix(glyph, ${BINARY_START.toFixed(1)} + step(0.5, hash(rand * 17.3 + floor(uTime * 6.0))), binary);

  // when a region is focused, the rest of the brain steps back
  float dim = uFocus > -0.5 ? mix(0.3, 1.0, focus) : 1.0;

  vGlyph = glyph;
  vHot = hot;
  // each region keeps a faint trace of its colour, and lights up in it when hovered / focused
  vec3 accent = uColor;
  for (int i = 0; i < 4; i++) {
    if (abs(aData.z - float(i)) < 0.5) accent = uAccents[i];
  }
  vColor = mix(uColor, accent, max(inRegion * 0.35, max(hover, focus) * 0.95) * t);
  vAlpha = (0.6 + 0.4 * intensity) * dim * mix(0.5, 1.0, t);
  snapToGrid();

  // back side of the surface: no character, no depth (once assembled)
  if (facing < -0.1 && t > 0.98) vGlyph = -1.0;
}
`

export type LabelFrame = { x: number; y: number; visible: boolean }

type Options = {
  atlas: THREE.Texture
  reducedMotion: boolean
  /** called every frame with the screen position of each region anchor */
  onFrame: (labels: LabelFrame[]) => void
  /** a click on the brain itself, near a region */
  onPick: (index: number) => void
}

const HOME_DISTANCE = 3.9

export const createBrainView = (engine: Engine, options: Options) => {
  const cloud = createBrain(REGIONS.map((region) => region.target))
  const { size, canvas } = engine

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 60)
  const target = new THREE.Vector3(0, -0.12, 0)
  camera.position.set(0.4, 0.6, 14)
  camera.lookAt(target)

  const controls = new OrbitControls(camera, canvas)
  controls.target.copy(target)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.enablePan = false
  controls.rotateSpeed = 0.6
  controls.zoomSpeed = 0.6
  controls.minDistance = 1.7
  controls.maxDistance = 6.5
  controls.autoRotate = !options.reducedMotion
  controls.autoRotateSpeed = 0.55
  controls.enabled = false

  // ---------- the brain
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(cloud.positions, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(cloud.normals, 3))
  geometry.setAttribute('aStart', new THREE.BufferAttribute(cloud.starts, 3))
  geometry.setAttribute('aData', new THREE.BufferAttribute(cloud.data, 4))

  const anchors = cloud.anchors.map((anchor) => new THREE.Vector3(...anchor.position))
  const anchorNormals = cloud.anchors.map((anchor) => new THREE.Vector3(...anchor.normal))

  const shared = {
    uTime: { value: 0 },
    uAssemble: { value: options.reducedMotion ? 1 : 0 },
    uLight: { value: new THREE.Vector3(-0.5, 0.75, 0.6) },
    uAnchors: { value: anchors },
    uAtlas: { value: options.atlas },
    uGlyphs: { value: GLYPHS.length },
    uColor: { value: new THREE.Color('#f3f2ee') },
    uAccents: { value: REGIONS.map((region) => new THREE.Color(region.color)) }
  }
  const uniforms = {
    ...shared,
    ...gridUniforms(),
    uHover: { value: -1 },
    uFocus: { value: -1 },
    uMouse: { value: new THREE.Vector2(9, 9) },
    uMouseStrength: { value: 0 },
    uAspect: { value: 1 }
  }
  const brain = createAsciiPoints(geometry, VERTEX, uniforms)
  scene.add(brain.group)

  // ---------- dust around, for depth
  const dustCount = 900
  const dust = new Float32Array(dustCount * 3)
  for (let i = 0; i < dustCount; i++) {
    const radius = 4 + Math.random() * 18
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(Math.random() * 2 - 1)
    dust.set(
      [radius * Math.sin(phi) * Math.cos(theta), radius * Math.cos(phi), radius * Math.sin(phi) * Math.sin(theta)],
      i * 3
    )
  }
  const dustGeometry = new THREE.BufferGeometry()
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dust, 3))
  const dustMaterial = new THREE.PointsMaterial({
    color: 0x8b8a86,
    size: 1.4 * size.dpr,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.45,
    depthWrite: false
  })
  const dustPoints = new THREE.Points(dustGeometry, dustMaterial)
  scene.add(dustPoints)

  // ---------- the minimap: the same brain, small, in its own scene and camera
  const miniScene = new THREE.Scene()
  const miniCamera = new THREE.PerspectiveCamera(30, 1, 0.1, 20)
  const miniUniforms = {
    ...shared,
    ...gridUniforms(),
    uHover: { value: -1 },
    uFocus: { value: -1 },
    uMouse: { value: new THREE.Vector2(9, 9) },
    uMouseStrength: { value: 0 },
    uAspect: { value: 1 }
  }
  const mini = createAsciiPoints(geometry, VERTEX, miniUniforms)
  miniScene.add(mini.group)
  let miniAngle = 0.6

  // ---------- size
  const offResize = engine.onResize(() => {
    camera.aspect = size.width / size.height
    // a bit further on narrow screens, so the whole brain fits
    camera.fov = size.width < 700 ? 46 : 35
    camera.updateProjectionMatrix()
    uniforms.uResolution.value.set(size.width * size.dpr, size.height * size.dpr)
    uniforms.uCell.value = (size.width < 700 ? 8.5 : 10.5) * size.dpr
    uniforms.uAspect.value = size.width / size.height
  })

  // ---------- pointer: heat under the cursor, click near a region to open it
  let active = true
  let mouseTarget = 0
  let downAt: { x: number; y: number } | null = null
  const labels: LabelFrame[] = REGIONS.map(() => ({ x: 0, y: 0, visible: false }))

  const onPointerMove = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    uniforms.uMouse.value.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2
    )
    mouseTarget = 1
  }
  const onPointerLeave = () => {
    mouseTarget = 0
  }
  const onPointerDown = (event: PointerEvent) => {
    downAt = { x: event.clientX, y: event.clientY }
  }
  const onPointerUp = (event: PointerEvent) => {
    if (!downAt || !controls.enabled || !active) return
    const moved = Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y)
    downAt = null
    if (moved > 6) return // that was a drag
    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    let best = -1
    let bestDistance = 90
    labels.forEach((label, index) => {
      const d = Math.hypot(label.x - x, label.y - y)
      if (label.visible && d < bestDistance) {
        bestDistance = d
        best = index
      }
    })
    if (best >= 0) options.onPick(best)
  }
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerleave', onPointerLeave)
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointerup', onPointerUp)

  // ---------- camera moves
  let flying = false
  let tween: gsap.core.Tween | null = null
  const direction = new THREE.Vector3()

  const flyTo = (to: THREE.Vector3, distance: number, duration: number, ease = 'expo.inOut') =>
    new Promise<void>((resolve) => {
      tween?.kill()
      const fromDirection = camera.position.clone().sub(target).normalize()
      const fromDistance = camera.position.distanceTo(target)
      const state = { progress: 0 }
      controls.enabled = false
      flying = true
      tween = gsap.to(state, {
        progress: 1,
        duration: options.reducedMotion ? 0 : duration,
        ease,
        onUpdate: () => {
          direction.copy(fromDirection).lerp(to, state.progress).normalize()
          const d = fromDistance + (distance - fromDistance) * state.progress
          camera.position.copy(target).addScaledVector(direction, d)
          // keep looking at the brain during the move (the controls, which usually do it, are paused)
          camera.lookAt(target)
        },
        onComplete: () => {
          flying = false
          controls.enabled = active
          resolve()
        }
      })
    })

  /** where to look at a region from: its side, slightly from above */
  const regionDirection = (index: number) =>
    anchors[index]
      .clone()
      .sub(target)
      .normalize()
      .add(anchorNormals[index])
      .add(new THREE.Vector3(0, 0.2, 0))
      .normalize()

  // ---------- frame
  const projected = new THREE.Vector3()
  const toCamera = new THREE.Vector3()

  const renderMain = (delta: number) => {
    uniforms.uMouseStrength.value += (mouseTarget - uniforms.uMouseStrength.value) * 0.08
    dustPoints.rotation.y += delta * 0.01
    // while a camera move runs, it owns the camera
    if (!flying) controls.update()

    anchors.forEach((anchor, index) => {
      projected.copy(anchor).project(camera)
      toCamera.copy(camera.position).sub(anchor).normalize()
      labels[index].x = (projected.x * 0.5 + 0.5) * size.width
      labels[index].y = (0.5 - projected.y * 0.5) * size.height
      labels[index].visible =
        active && !flying && uniforms.uAssemble.value > 0.85 && anchorNormals[index].dot(toCamera) > 0.15
    })
    options.onFrame(labels)
    engine.renderer.render(scene, camera)
  }

  /** the minimap, in a rectangle of the screen (css px, from the top-left) */
  const renderMini = (delta: number, rect: { x: number; y: number; width: number; height: number }) => {
    const { renderer } = engine
    miniAngle += delta * 0.25
    miniCamera.position.set(Math.sin(miniAngle) * 4.2, 0.9, Math.cos(miniAngle) * 4.2)
    miniCamera.lookAt(target)
    miniCamera.aspect = rect.width / rect.height
    miniCamera.updateProjectionMatrix()
    miniUniforms.uResolution.value.set(rect.width * size.dpr, rect.height * size.dpr)
    miniUniforms.uCell.value = 5 * size.dpr
    const y = size.height - rect.y - rect.height
    renderer.setViewport(rect.x, y, rect.width, rect.height)
    renderer.setScissor(rect.x, y, rect.width, rect.height)
    renderer.setScissorTest(true)
    renderer.clearDepth()
    renderer.render(miniScene, miniCamera)
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, size.width, size.height)
  }

  return {
    count: cloud.count,
    renderMain,
    renderMini,
    tick: (delta: number) => {
      shared.uTime.value += options.reducedMotion ? delta * 0.3 : delta
    },

    /** the points gather into a brain while the camera dives in */
    enter: () => {
      gsap.to(shared.uAssemble, { value: 1, duration: options.reducedMotion ? 0 : 3.2, ease: 'power2.inOut' })
      return flyTo(new THREE.Vector3(0.45, 0.25, 1).normalize(), HOME_DISTANCE, 3.4)
    },

    setHover: (index: number | null) => {
      uniforms.uHover.value = index ?? -1
    },

    /** whether the brain is the current view (labels, clicks, rotation) */
    setActive: (value: boolean) => {
      active = value
      controls.enabled = value && !flying
      controls.autoRotate = value && !options.reducedMotion
      if (!value) mouseTarget = 0
    },

    /** highlight a region in the minimap */
    setMiniFocus: (index: number | null) => {
      miniUniforms.uFocus.value = index ?? -1
    },

    /** turn towards the region, then go through its surface */
    dive: async (index: number) => {
      uniforms.uFocus.value = index
      await flyTo(regionDirection(index), 2.4, 1.1)
      const inside = anchors[index].distanceTo(target) * 0.86
      await flyTo(anchors[index].clone().sub(target).normalize(), inside, 1.1, 'power3.in')
    },

    /** come back out of a region, to the overview */
    emerge: async (index: number) => {
      uniforms.uFocus.value = index
      gsap.set(shared.uAssemble, { value: 1 })
      camera.position
        .copy(target)
        .addScaledVector(anchors[index].clone().sub(target).normalize(), anchors[index].distanceTo(target) * 0.86)
      camera.lookAt(target)
      await flyTo(regionDirection(index), HOME_DISTANCE, 1.8, 'expo.out')
      uniforms.uFocus.value = -1
    },

    dispose: () => {
      tween?.kill()
      gsap.killTweensOf(shared.uAssemble)
      offResize()
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointerup', onPointerUp)
      controls.dispose()
      geometry.dispose()
      brain.dispose()
      mini.dispose()
      dustGeometry.dispose()
      dustMaterial.dispose()
    }
  }
}

export type BrainView = ReturnType<typeof createBrainView>
