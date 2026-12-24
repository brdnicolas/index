import * as THREE from 'three'
import type { GlyphSet } from './regions'

/*
 * The ASCII toolkit shared by the brain and the worlds inside it:
 * - one texture atlas with every character, drawn in the site's mono font
 * - the GLSL that snaps points onto a character grid (the "terminal" look)
 * - the two fragment shaders: depth first (one character per cell), then the character itself
 */

const RAMP = ' .:-=+*#%@'
const BINARY = '01'
const LETTERS = 'abcdefghijklmnopqrstuvwxyz'
const STEAM = '~~.,°*o'
const LENS = '[]()o0O.'
const GLITCH = '<>/\\|_#=-'

export const GLYPHS = `${RAMP}${BINARY}${LETTERS}${STEAM}${LENS}${GLITCH}`
export const RAMP_SIZE = RAMP.length
export const BINARY_START = RAMP.length

const range = (set: string) => ({ start: GLYPHS.indexOf(set), count: set.length })

export const GLYPH_SETS: Record<GlyphSet, { start: number; count: number }> = {
  letters: range(LETTERS),
  steam: range(STEAM),
  lens: range(LENS),
  glitch: range(GLITCH)
}

export const createAtlas = (fontFamily: string) => {
  const cell = 48
  const canvas = document.createElement('canvas')
  canvas.width = cell * GLYPHS.length
  canvas.height = cell
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `500 ${cell * 0.9}px ${fontFamily}`
  ;[...GLYPHS].forEach((glyph, index) => ctx.fillText(glyph, index * cell + cell / 2, cell / 2 + cell * 0.04))
  const texture = new THREE.CanvasTexture(canvas)
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = 4
  return texture
}

/** GLSL: snap gl_Position to the character grid and size the point to one cell. */
export const SNAP_TO_GRID = /* glsl */ `
uniform float uCell;       // character height, in drawing-buffer px
uniform float uCellRatio;  // character width / height
uniform vec2 uResolution;  // drawing buffer size
uniform vec2 uOrigin;      // bottom-left of the viewport we draw in (minimap), in px

void snapToGrid() {
  vec2 ndc = gl_Position.xy / gl_Position.w;
  vec2 cell = vec2(uCell * uCellRatio, uCell);
  vec2 screen = (ndc * 0.5 + 0.5) * uResolution;
  screen = (floor((screen + uOrigin) / cell) + 0.5) * cell - uOrigin;
  gl_Position.xy = ((screen / uResolution) * 2.0 - 1.0) * gl_Position.w;
  gl_PointSize = uCell;
}
`

export const DEPTH_FRAGMENT = /* glsl */ `
uniform float uCellRatio;
varying float vGlyph;
void main() {
  if (vGlyph < -0.5 || abs(gl_PointCoord.x - 0.5) > uCellRatio * 0.5) discard;
}
`

export const GLYPH_FRAGMENT = /* glsl */ `
uniform sampler2D uAtlas;
uniform float uGlyphs;
uniform float uCellRatio;
varying vec3 vColor;
varying float vGlyph;
varying float vAlpha;
varying float vHot;

void main() {
  if (vGlyph < 0.5 || abs(gl_PointCoord.x - 0.5) > uCellRatio * 0.5) discard;
  vec2 uv = vec2((vGlyph + gl_PointCoord.x) / uGlyphs, 1.0 - gl_PointCoord.y);
  float alpha = texture2D(uAtlas, uv).a;
  if (alpha < 0.05) discard;
  gl_FragColor = vec4(vColor * (0.8 + vHot * 0.35), alpha * vAlpha);
}
`

export const gridUniforms = () => ({
  uCell: { value: 10 },
  uCellRatio: { value: 0.62 },
  uResolution: { value: new THREE.Vector2(1, 1) },
  uOrigin: { value: new THREE.Vector2(0, 0) }
})

/** The two passes (depth, then characters) as two Points objects sharing one geometry. */
export const createAsciiPoints = (
  geometry: THREE.BufferGeometry,
  vertexShader: string,
  uniforms: Record<string, THREE.IUniform>
) => {
  const depthMaterial = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: DEPTH_FRAGMENT,
    uniforms,
    colorWrite: false,
    depthWrite: true
  })
  const glyphMaterial = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: GLYPH_FRAGMENT,
    uniforms,
    transparent: true,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth
  })
  const depth = new THREE.Points(geometry, depthMaterial)
  const glyphs = new THREE.Points(geometry, glyphMaterial)
  depth.renderOrder = 0
  glyphs.renderOrder = 1
  depth.frustumCulled = false
  glyphs.frustumCulled = false
  const group = new THREE.Group()
  group.add(depth, glyphs)
  return {
    group,
    dispose: () => {
      depthMaterial.dispose()
      glyphMaterial.dispose()
    }
  }
}
