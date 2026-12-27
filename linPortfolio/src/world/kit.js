// Shared building blocks for the world: palette, materials, primitives, text
// textures and draw-call merging. Ported from the parked desk scene
// (branch feature/desk-models, src/scene/desk.js).
import {
  BoxGeometry,
  BufferAttribute,
  EdgesGeometry,
  LineSegments,
  CanvasTexture,
  Color,
  CylinderGeometry,
  FrontSide,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  SRGBColorSpace,
  SphereGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// must match the tokens in style.css
export const PAPER = 0xe9e5d6
export const SURFACE = 0xf8f5ec
export const INK = 0x16202b
export const ACCENT = 0x2589d8 // coffee blue
export const POP = 0xff783d // tangerine: small signals only (the hard hats)
export const CSS = {
  paper: '#e9e5d6',
  surface: '#f8f5ec',
  ink: '#16202b',
  muted: '#575a5b',
  accent: '#2589d8',
  accentSoft: '#c3def3',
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

// "Clay": any source colour mapped onto a narrow warm-grey ramp, so the world reads
// as one drawing. Darker source colours give darker clay.
export function clay(color) {
  return material(`clay|${color}`, () => {
    const hsl = {}
    new Color(color).getHSL(hsl)
    return lambert(new Color().setHSL(0.12, 0.14, 0.66 + hsl.l * 0.3))
  })
}

// The vehicles' shared details, so every one reads the same: dark ink-blue
// glass, pale headlamps and muted red tail lamps, all lamps one size (h x w)
export const GLASS = 0x2c3542
export const LAMP = 0xeef0e6
export const TAIL = 0xb8615a
export const LAMP_SIZE = [0.04, 0.06]

// A real colour, for the few signal parts: accents, screens, LEDs.
export function paint(color, extra) {
  return material(`paint|${color}|${JSON.stringify(extra ?? {})}`, () => lambert(color, extra))
}

// A textured surface (belt treads, carpet, boards): one material per texture.
export function textured(map, extra) {
  return lambert(0xffffff, { map, ...extra })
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
// a fine rounding (r 0.02 or less, a pixel or two at the overview) is one bevel, not two
export const rbox = (w, h, d, r, mat, opts) => mesh(new RoundedBoxGeometry(w, h, d, r <= 0.02 ? 1 : 2, r), mat, opts)
// Segments scale with size: small parts need few, but never under 12, or the
// 35 deg edge lines start drawing every facet of a cylinder.
const segs = (r, max) => (max <= 8 ? max : Math.max(12, Math.min(max, Math.round(10 + r * 30)))) // <= 8 is a deliberate polygon
export const cyl = (rt, rb, h, mat, opts, seg = 24) => mesh(new CylinderGeometry(rt, rb, h, segs(Math.max(rt, rb), seg)), mat, opts)
export const sphere = (r, mat, opts, seg = 16) => {
  const n = Math.min(seg, 12)
  return mesh(new SphereGeometry(r, n, Math.max(6, Math.round(n * 0.6))), mat, opts)
}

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

// Bake the static meshes under root into as few draw calls as possible:
//  - every plain-coloured clay/paint mesh becomes one vertex-coloured mesh (one for
//    shadow casters, one for the rest),
//  - textured meshes are merged per material,
//  - their ink edges (EdgesGeometry, 35 deg) become one LineSegments in `ink`.
// Subtrees marked userData.live move on their own: each is merged the same way,
// relative to itself. Meshes marked userData.keep stay as they are (they are
// toggled or animated) but still get their own edges unless noEdges.
const vcMats = new Map()
const vertexMat = (key, extra) => {
  if (!vcMats.has(key)) vcMats.set(key, lambert(0xffffff, { vertexColors: true, ...extra }))
  return vcMats.get(key)
}
const plain = (m) => m.isMeshLambertMaterial && !m.map && !m.transparent && m.side === FrontSide && !m.vertexColors

export function edgeLines(m, ink) {
  const l = new LineSegments(new EdgesGeometry(m.geometry, 35), ink)
  l.raycast = () => {}
  m.add(l)
  return l
}

// a merged part casts a shadow only if it is at least this big (bounding radius)
export const CAST_MIN = 0.12
const ws = new Vector3()
export function mergeStatic(root, ink) {
  root.updateWorldMatrix(true, true)
  const toRoot = root.matrixWorld.clone().invert()
  const m4 = new Matrix4()
  const colour = { cast: [], still: [] }
  const byMat = new Map()
  const edges = []
  const gone = []
  const keepAttrs = (g, names) => {
    for (const n of Object.keys(g.attributes)) if (!names.includes(n)) g.deleteAttribute(n)
    g.clearGroups()
    return g
  }
  const visit = (o) => {
    for (const c of [...o.children]) {
      if (c.userData.live) {
        mergeStatic(c, ink)
        continue
      }
      if (c.isMesh && !c.isInstancedMesh && !c.userData.keep && !c.children.length) {
        // small parts don't cast shadows, inside a merge too (world.js drops
        // casters under 0.3 only after merging, where it sees the whole object)
        if (c.castShadow) {
          if (!c.geometry.boundingSphere) c.geometry.computeBoundingSphere()
          c.getWorldScale(ws)
          if (c.geometry.boundingSphere.radius * Math.max(ws.x, ws.y, ws.z) < CAST_MIN) c.castShadow = false
        }
        m4.multiplyMatrices(toRoot, c.matrixWorld)
        let g = c.geometry.clone().applyMatrix4(m4)
        if (g.index) g = g.toNonIndexed()
        if (plain(c.material)) {
          keepAttrs(g, ['position', 'normal'])
          const n = g.attributes.position.count
          const col = new Float32Array(n * 3)
          const { r, g: gg, b } = c.material.color
          for (let i = 0; i < n; i++) col.set([r, gg, b], i * 3)
          g.setAttribute('color', new BufferAttribute(col, 3))
          ;(c.castShadow ? colour.cast : colour.still).push(g)
        } else {
          keepAttrs(g, ['position', 'normal', 'uv'])
          const key = `${c.material.uuid}|${c.castShadow}`
          if (!byMat.has(key)) byMat.set(key, { material: c.material, cast: c.castShadow, noEdges: c.userData.noEdges, geos: [] })
          byMat.get(key).geos.push(g)
        }
        if (!c.userData.noEdges && c.material.polygonOffset) edges.push(new EdgesGeometry(c.geometry, 35).applyMatrix4(m4))
        gone.push(c)
        continue
      }
      if (c.isMesh && !c.isInstancedMesh && !c.userData.noEdges && c.material.polygonOffset) edgeLines(c, ink)
      visit(c)
    }
  }
  visit(root)
  gone.forEach((o) => o.removeFromParent())
  for (const [key, geos] of Object.entries(colour)) {
    if (!geos.length) continue
    const m = new Mesh(mergeGeometries(geos), vertexMat('vc'))
    m.castShadow = key === 'cast'
    m.receiveShadow = true
    m.userData.noEdges = true
    root.add(m)
  }
  for (const { material, cast, geos } of byMat.values()) {
    const m = new Mesh(mergeGeometries(geos), material)
    m.castShadow = cast
    m.receiveShadow = true
    m.userData.noEdges = true
    root.add(m)
  }
  if (edges.length) {
    const l = new LineSegments(mergeGeometries(edges), ink)
    l.raycast = () => {}
    root.add(l)
  }
}

// Rounded-rectangle path, for canvas drawings.
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}
