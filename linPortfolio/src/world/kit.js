// Shared building blocks for the world: palette, materials, primitives, text
// textures and draw-call merging. Ported from the parked desk scene
// (branch feature/desk-models, src/scene/desk.js).
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  FrontSide,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  SRGBColorSpace,
  SphereGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// must match the tokens in style.css
export const PAPER = 0xeef1f4
export const SURFACE = 0xf8f9fb
export const INK = 0x16202b
export const ACCENT = 0x1f4fd1
export const CSS = {
  paper: '#eef1f4',
  surface: '#f8f9fb',
  ink: '#16202b',
  muted: '#5b6673',
  accent: '#1f4fd1',
  accentSoft: '#c9d5f6',
  line: 'rgba(22,32,43,',
}
export const FONT = '"IBM Plex Sans Variable", system-ui, sans-serif'
export const MONO = '"JetBrains Mono Variable", ui-monospace, Consolas, monospace'

const cache = new Map()
const material = (key, make) => {
  let m = cache.get(key)
  if (!m) cache.set(key, (m = make()))
  return m
}
const lambert = (color, extra = {}) =>
  new MeshLambertMaterial({
    color,
    side: FrontSide,
    // faces sit a hair behind their ink edges so the lines never z-fight
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    ...extra,
  })

// "Clay": any source colour mapped onto a narrow cool-grey ramp, so the world reads
// as one drawing. Darker source colours give darker clay.
export function clay(color) {
  return material(`clay|${color}`, () => {
    const hsl = {}
    new Color(color).getHSL(hsl)
    return lambert(new Color().setHSL(0.59, 0.1, 0.66 + hsl.l * 0.3))
  })
}

// A real colour, for the few signal parts: accents, screens, LEDs.
export function paint(color, extra) {
  return material(`paint|${color}|${JSON.stringify(extra ?? {})}`, () => lambert(color, extra))
}

export function mesh(geometry, mat, { pos = [0, 0, 0], rot = [0, 0, 0], scale, shadow = true } = {}) {
  const m = new Mesh(geometry, mat)
  m.position.set(...pos)
  m.rotation.set(...rot)
  if (scale) m.scale.set(...scale)
  m.castShadow = shadow
  m.receiveShadow = true
  return m
}
export const box = (w, h, d, mat, opts) => mesh(new BoxGeometry(w, h, d), mat, opts)
export const rbox = (w, h, d, r, mat, opts) => mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat, opts)
export const cyl = (rt, rb, h, mat, opts, seg = 24) => mesh(new CylinderGeometry(rt, rb, h, seg), mat, opts)
export const sphere = (r, mat, opts, seg = 16) => mesh(new SphereGeometry(r, seg, Math.max(8, seg * 0.66)), mat, opts)

// Draw onto a canvas and use it as a texture (screens, boards, cards).
export function textTexture(width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d'), width, height)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

// Bake every plain mesh under root into one mesh per material: a handful of draw
// calls per item instead of one per primitive. Subtrees marked userData.live (they
// move) and meshes marked userData.keep are left alone.
export function mergeByMaterial(root) {
  root.updateWorldMatrix(true, true)
  const toRoot = root.matrixWorld.clone().invert()
  const buckets = new Map()
  const merged = []
  const visit = (o) => {
    if (o !== root && o.userData.live) return
    if (o.isMesh && !o.isInstancedMesh && !o.userData.keep) {
      let g = o.geometry.clone().applyMatrix4(new Matrix4().multiplyMatrices(toRoot, o.matrixWorld))
      if (g.index) g = g.toNonIndexed()
      for (const name of Object.keys(g.attributes)) {
        if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name)
      }
      g.clearGroups()
      const key = `${o.material.uuid}|${o.castShadow}|${!!o.userData.noEdges}`
      if (!buckets.has(key)) buckets.set(key, { material: o.material, cast: o.castShadow, noEdges: o.userData.noEdges, geos: [] })
      buckets.get(key).geos.push(g)
      merged.push(o)
    }
    for (const c of [...o.children]) visit(c)
  }
  visit(root)
  merged.forEach((o) => o.removeFromParent())
  for (const { material: mat, cast, noEdges, geos } of buckets.values()) {
    const m = new Mesh(mergeGeometries(geos), mat)
    m.castShadow = cast
    m.receiveShadow = true
    m.userData.noEdges = noEdges
    root.add(m)
  }
}

// Rounded-rectangle path, for canvas drawings.
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}
