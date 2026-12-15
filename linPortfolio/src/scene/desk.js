import {
  Box3,
  BoxGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  Fog,
  FrontSide,
  Group,
  HemisphereLight,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  Timer,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The studio is two scenes in one world: the desk at x = 0 and the work wall
// at x = WORK_X. The camera glides between them. Every object is built from
// primitives, so there are no model files to load. To swap one for a Blender
// model later, load a GLB into the matching group in buildDesk().

const WORK_X = 8

// Technical-drawing palette: every solid is drawn as pale "clay" with ink edges.
// Source colours below only set how light or dark a part's clay tone is.
const COLORS = {
  wall: 0xdde2de,
  floor: 0xb9bfb8,
  wood: 0xc4ab8e,
  woodDark: 0x7d6248,
  ink: 0x1c2630,
  cream: 0xf3f2ee,
  accent: 0x1f4fd1,
  slate: 0x3c5a73,
}
const PAPER = 0xeef1f4 // matches --bg in style.css
const INK = 0x16202b
const ACCENT = 0x1f4fd1 // matches --accent in style.css
const CSS = { paper: '#eef1f4', surface: '#f8f9fb', ink: '#16202b', muted: '#5b6673', accent: '#1f4fd1', grid: 'rgba(22,32,43,' }

const VIEWS = {
  desk: { pos: [0.1, 1.85, 3.25], target: [0.1, 0.32, -0.1] },
  work: { pos: [WORK_X + 0.55, 1.25, 3.3], target: [WORK_X + 0.55, 0.95, -0.4] },
  // phones: desk pushed into the lower half, below the intro text
  deskNarrow: { pos: [0.1, 2.3, 3.25], target: [0.1, 0.95, -0.1] },
  // phones: board centred and pushed to the top half, above the bottom-sheet panel
  workNarrow: { pos: [WORK_X, 1.15, 3.3], target: [WORK_X, 0.45, -0.4] },
}

const matCache = new Map()
function mat(color, opts = {}) {
  const key = `${color}|${JSON.stringify(opts)}`
  let m = matCache.get(key)
  if (!m) {
    // map the source colour's lightness onto a narrow cool-grey ramp, so dark parts
    // read as mid-grey clay and the ink edge lines stay visible on everything
    const hsl = {}
    new Color(color).getHSL(hsl)
    const tone = new Color().setHSL(0.59, 0.1, 0.7 + hsl.l * 0.28)
    m = new MeshLambertMaterial({
      color: tone,
      emissive: opts.emissive ?? 0x000000,
      side: opts.side ?? FrontSide,
      // push faces back a little so edge lines drawn on them never z-fight
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    })
    matCache.set(key, m)
  }
  return m
}

// Bake every plain mesh under root into one mesh per material, so the GPU gets a
// handful of draw calls instead of one per primitive. Subtrees marked
// userData.interactive (other than root) and meshes marked userData.keep are left alone.
function mergeByMaterial(root) {
  root.updateWorldMatrix(true, true)
  const toRoot = root.matrixWorld.clone().invert()
  const buckets = new Map()
  const merged = []
  const visit = (o) => {
    if (o !== root && o.userData.interactive) return
    if (o.isMesh && !o.isInstancedMesh && !o.userData.keep) {
      let g = o.geometry.clone().applyMatrix4(new Matrix4().multiplyMatrices(toRoot, o.matrixWorld))
      if (g.index) g = g.toNonIndexed()
      for (const name of Object.keys(g.attributes)) {
        if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name)
      }
      g.clearGroups()
      const key = `${o.material.uuid}|${o.castShadow}`
      if (!buckets.has(key)) buckets.set(key, { material: o.material, cast: o.castShadow, geos: [] })
      buckets.get(key).geos.push(g)
      merged.push(o)
    }
    for (const c of [...o.children]) visit(c)
  }
  visit(root)
  merged.forEach((o) => o.removeFromParent())
  for (const { material, cast, geos } of buckets.values()) {
    const m = new Mesh(mergeGeometries(geos), material)
    m.castShadow = cast
    m.receiveShadow = true
    root.add(m)
  }
}

function mesh(geometry, material, { pos = [0, 0, 0], rot = [0, 0, 0], shadow = true } = {}) {
  const m = new Mesh(geometry, material)
  m.position.set(...pos)
  m.rotation.set(...rot)
  m.castShadow = shadow
  m.receiveShadow = true
  return m
}

const box = (w, h, d, material, opts) => mesh(new BoxGeometry(w, h, d), material, opts)
const rbox = (w, h, d, r, material, opts) =>
  mesh(new RoundedBoxGeometry(w, h, d, 3, r), material, opts)
const cyl = (rt, rb, h, material, opts, seg = 24) =>
  mesh(new CylinderGeometry(rt, rb, h, seg), material, opts)
const sphere = (r, material, opts) => mesh(new SphereGeometry(r, 24, 16), material, opts)

// Draw text onto a canvas and use it as a texture (monitor, pinboard cards).
function textTexture(width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  draw(ctx, width, height)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

const FONT = '"IBM Plex Sans Variable", system-ui, sans-serif'
const MONO = '"JetBrains Mono Variable", ui-monospace, Consolas, monospace'

// Soft pools of light on the wall behind each desk, baked into a texture (no extra lights).
// Grid paper: minor lines every 0.25 world units, major every 1.25. 128 px = 1 unit.
function gridTexture(w, h) {
  return textTexture(w, h, (ctx) => {
    ctx.fillStyle = CSS.paper
    ctx.fillRect(0, 0, w, h)
    for (let x = 0; x <= w; x += 32) {
      ctx.fillStyle = CSS.grid + (x % 160 === 0 ? '0.12)' : '0.05)')
      ctx.fillRect(x, 0, 1, h)
    }
    for (let y = 0; y <= h; y += 32) {
      ctx.fillStyle = CSS.grid + (y % 160 === 0 ? '0.12)' : '0.05)')
      ctx.fillRect(0, y, w, 1)
    }
  })
}

/* ------------------------------------------------------------------ room */

function buildRoom(scene) {
  // unlit, so the wall is exactly the page's paper colour and the canvas edge disappears
  const wallMat = new MeshBasicMaterial({ map: gridTexture(2048, 768), toneMapped: false })
  const wall = box(16, 6, 0.1, wallMat, {
    pos: [WORK_X / 2, 1.5, -1.0],
    shadow: false,
  })
  const floorMat = new MeshBasicMaterial({ map: gridTexture(2048, 1024), toneMapped: false })
  const floor = mesh(new PlaneGeometry(16, 8), floorMat, {
    pos: [WORK_X / 2, -1.5, 2],
    rot: [-Math.PI / 2, 0, 0],
    shadow: false,
  })
  wall.userData.noEdges = floor.userData.noEdges = true
  wall.userData.keep = floor.userData.keep = true
  scene.add(wall, floor)

  // A doorway-like arch on the wall between the two scenes hints there is more to see.
  const arch = new Group()
  const frame = mat(COLORS.woodDark)
  arch.add(box(0.08, 2.4, 0.06, frame, { pos: [-0.5, 0, 0] }))
  arch.add(box(0.08, 2.4, 0.06, frame, { pos: [0.5, 0, 0] }))
  arch.add(box(1.08, 0.08, 0.06, frame, { pos: [0, 1.2, 0] }))
  arch.position.set(WORK_X / 2, -0.3, -0.92)
  scene.add(arch)
}

function buildDeskFurniture(x, width) {
  const g = new Group()
  const wood = mat(COLORS.wood, { roughness: 0.55 })
  const legMat = mat(COLORS.ink, { roughness: 0.4, metalness: 0.6 })
  g.add(rbox(width, 0.08, 1.5, 0.02, wood, { pos: [0, -0.04, 0] }))
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(box(0.05, 1.42, 0.05, legMat, { pos: [sx * (width / 2 - 0.1), -0.79, sz * 0.6] }))
    }
  }
  g.position.x = x
  return g
}

/* ----------------------------------------------------------- desk items */

function journal() {
  const g = new Group()
  const cover = mat(0x2f4a3a, { roughness: 0.8 })
  g.add(rbox(0.42, 0.05, 0.56, 0.012, cover, { pos: [0, 0.025, 0] }))
  g.add(box(0.4, 0.035, 0.54, mat(COLORS.cream, { roughness: 1 }), { pos: [0.012, 0.025, 0] }))
  g.add(box(0.012, 0.052, 0.56, mat(0x1f1f1f), { pos: [0.15, 0.026, 0] })) // elastic band
  g.add(box(0.03, 0.002, 0.2, mat(0xc9a77e), { pos: [-0.12, 0.002, 0.33] })) // ribbon
  const pen = cyl(0.012, 0.012, 0.36, mat(0x1d1d1d, { metalness: 0.5, roughness: 0.3 }), {
    pos: [0.3, 0.012, 0.02],
    rot: [Math.PI / 2, 0, 0.12],
  })
  g.add(pen)
  return g
}

function digicam() {
  const g = new Group()
  const body = mat(0xc9ccd1, { metalness: 0.6, roughness: 0.35 })
  const black = mat(0x1a1a1c, { roughness: 0.4 })
  g.add(rbox(0.34, 0.2, 0.09, 0.025, body, { pos: [0, 0.1, 0] }))
  g.add(cyl(0.065, 0.07, 0.05, body, { pos: [0.04, 0.1, 0.06], rot: [Math.PI / 2, 0, 0] }))
  g.add(cyl(0.05, 0.05, 0.052, black, { pos: [0.04, 0.1, 0.066], rot: [Math.PI / 2, 0, 0] }))
  g.add(
    sphere(0.03, mat(0x4466aa, { metalness: 0.9, roughness: 0.05 }), {
      pos: [0.04, 0.1, 0.075],
    }),
  )
  g.add(box(0.06, 0.03, 0.01, mat(0xf6f3ea, { emissive: 0x222222 }), { pos: [-0.11, 0.165, 0.046] })) // flash
  g.add(cyl(0.018, 0.018, 0.015, mat(COLORS.accent), { pos: [0.12, 0.205, 0] })) // shutter
  g.add(box(0.012, 0.09, 0.012, mat(0x222222), { pos: [-0.15, 0.03, 0.03], rot: [0, 0, 0.4] })) // strap
  g.rotation.y = 0.35
  return g
}

function homelab(leds) {
  const g = new Group()
  const frame = mat(0x2a2c30, { metalness: 0.7, roughness: 0.35 })
  const W = 0.46
  const H = 0.66
  const D = 0.34
  // open frame: posts, top and base
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(box(0.025, H, 0.025, frame, { pos: [sx * (W / 2 - 0.012), H / 2, sz * (D / 2 - 0.012)] }))
    }
  }
  g.add(box(W, 0.025, D, frame, { pos: [0, H, 0] }))
  g.add(box(W, 0.025, D, frame, { pos: [0, 0.012, 0] }))

  const unitColors = [0x3a3d44, 0x50545c, 0x3a3d44, 0x23252a]
  const ledColors = [ACCENT, 0x6f8fe6, INK]
  const ledSpots = []
  unitColors.forEach((c, i) => {
    const y = 0.08 + i * 0.145
    const h = i === 3 ? 0.06 : 0.1
    g.add(rbox(W - 0.06, h, D - 0.04, 0.008, mat(c, { metalness: 0.5, roughness: 0.45 }), { pos: [0, y, 0] }))
    const ports = i === 3 ? 8 : 3
    for (let p = 0; p < ports; p++) {
      ledSpots.push({
        x: -W / 2 + 0.07 + p * (i === 3 ? 0.04 : 0.035),
        y,
        color: new Color(i === 3 ? ACCENT : ledColors[p % ledColors.length]),
      })
    }
  })
  // all LEDs are one instanced, unlit mesh: one draw call, blinking via per-instance colour
  const ledMesh = new InstancedMesh(
    new BoxGeometry(0.014, 0.014, 0.006),
    new MeshBasicMaterial({ toneMapped: false }),
    ledSpots.length,
  )
  const m4 = new Matrix4()
  ledSpots.forEach((spot, k) => {
    ledMesh.setMatrixAt(k, m4.makeTranslation(spot.x, spot.y, D / 2 - 0.018))
    ledMesh.setColorAt(k, spot.color)
    leds.push({ mesh: ledMesh, index: k, color: spot.color, phase: Math.random() * 10, rate: 1 + Math.random() * 4 })
  })
  g.add(ledMesh)
  // a cable dropping off the back
  g.add(cyl(0.008, 0.008, 0.5, mat(0x1b4f8a), { pos: [0.15, 0.25, -D / 2 - 0.01], rot: [0.2, 0, 0] }, 8))
  g.rotation.y = -0.4
  return g
}

function plushies() {
  const g = new Group()
  // bear
  const fur = mat(0xb07a4f, { roughness: 1 })
  const furLight = mat(0xe6c7a2, { roughness: 1 })
  const eye = mat(0x111111, { roughness: 0.2 })
  const bear = new Group()
  bear.add(sphere(0.14, fur, { pos: [0, 0.13, 0] }))
  bear.add(sphere(0.1, furLight, { pos: [0, 0.12, 0.06] }))
  bear.add(sphere(0.115, fur, { pos: [0, 0.33, 0.01] }))
  for (const s of [-1, 1]) {
    bear.add(sphere(0.042, fur, { pos: [s * 0.085, 0.43, 0] }))
    bear.add(sphere(0.05, fur, { pos: [s * 0.13, 0.17, 0.04] })) // arms
    bear.add(sphere(0.055, fur, { pos: [s * 0.08, 0.04, 0.1] })) // feet
    bear.add(sphere(0.013, eye, { pos: [s * 0.04, 0.35, 0.11] }))
  }
  bear.add(sphere(0.045, furLight, { pos: [0, 0.31, 0.1] }))
  bear.add(sphere(0.014, eye, { pos: [0, 0.325, 0.142] }))
  bear.children.forEach((c) => c.scale.setScalar(1))
  bear.rotation.y = 0.5
  g.add(bear)

  // a round blob friend
  const blob = new Group()
  const blobMat = mat(0xf2d0d6, { roughness: 1 })
  const b = sphere(0.11, blobMat, { pos: [0, 0.09, 0] })
  b.scale.set(1.15, 0.85, 1)
  blob.add(b)
  for (const s of [-1, 1]) {
    blob.add(sphere(0.012, eye, { pos: [s * 0.04, 0.11, 0.1] }))
    blob.add(sphere(0.018, mat(0xee9aa8, { roughness: 1 }), { pos: [s * 0.07, 0.085, 0.088] }))
    const ear = mesh(new ConeGeometry(0.035, 0.06, 12), blobMat, { pos: [s * 0.065, 0.18, 0] })
    blob.add(ear)
  }
  blob.position.set(-0.2, 0, 0.28)
  blob.rotation.y = 0.3
  g.add(blob)
  return g
}

function dumbbell() {
  const g = new Group()
  const iron = mat(0x2b2b2e, { metalness: 0.6, roughness: 0.4 })
  const chrome = mat(0xc8c8cc, { metalness: 1, roughness: 0.2 })
  g.add(cyl(0.022, 0.022, 0.42, chrome, { pos: [0, 0.075, 0], rot: [0, 0, Math.PI / 2] }))
  for (const s of [-1, 1]) {
    const hex = mesh(new CylinderGeometry(0.075, 0.075, 0.1, 6), iron, {
      pos: [s * 0.16, 0.075, 0],
      rot: [0, 0, Math.PI / 2],
    })
    g.add(hex)
  }
  g.rotation.y = 0.5
  return g
}

function controller() {
  const g = new Group()
  const shell = mat(0xe9e6e1, { roughness: 0.5 })
  const dark = mat(0x26262a, { roughness: 0.5 })
  g.add(rbox(0.24, 0.045, 0.12, 0.022, shell, { pos: [0, 0.035, 0] }))
  for (const s of [-1, 1]) {
    const grip = sphere(0.06, shell, { pos: [s * 0.1, 0.03, 0.05] })
    grip.scale.set(1, 0.55, 1.3)
    g.add(grip)
    g.add(cyl(0.022, 0.025, 0.03, dark, { pos: [s * 0.045, 0.065, 0.02] }))
  }
  const btnColors = [0x34d399, 0xf87171, 0x60a5fa, 0xfbbf24]
  const offs = [[0, 0.025], [0.025, 0], [-0.025, 0], [0, -0.025]]
  offs.forEach(([dx, dz], i) =>
    g.add(cyl(0.009, 0.009, 0.012, mat(btnColors[i]), { pos: [0.085 + dx, 0.06, -0.015 + dz] }, 12)),
  )
  g.add(box(0.05, 0.012, 0.014, dark, { pos: [-0.085, 0.06, -0.015] }))
  g.add(box(0.014, 0.012, 0.05, dark, { pos: [-0.085, 0.06, -0.015] }))
  g.rotation.y = -0.25
  return g
}

function bookStack() {
  const g = new Group()
  const pages = mat(0xf3f2ee, { roughness: 1 })
  const covers = [
    { color: 0x6b4f8a, w: 0.3, d: 0.21, t: 0.045, rot: 0.08 },
    { color: 0x2c5f8a, w: 0.27, d: 0.19, t: 0.04, rot: -0.12 },
  ]
  let y = 0
  for (const c of covers) {
    const book = new Group()
    book.add(rbox(c.w, c.t, c.d, 0.006, mat(c.color, { roughness: 0.6 }), { pos: [0, c.t / 2, 0] }))
    book.add(box(c.w - 0.02, c.t - 0.012, c.d - 0.012, pages, { pos: [0.012, c.t / 2, 0] }))
    book.position.y = y
    book.rotation.y = c.rot
    g.add(book)
    y += c.t
  }
  return g
}

function car() {
  const g = new Group()
  const paint = mat(0xb8342b, { metalness: 0.5, roughness: 0.25 })
  const glass = mat(0x1d2733, { metalness: 0.3, roughness: 0.1 })
  const tyre = mat(0x161616, { roughness: 0.9 })
  g.add(rbox(0.34, 0.06, 0.14, 0.025, paint, { pos: [0, 0.05, 0] }))
  g.add(rbox(0.17, 0.055, 0.12, 0.025, paint, { pos: [-0.02, 0.095, 0] }))
  g.add(rbox(0.175, 0.04, 0.122, 0.018, glass, { pos: [-0.02, 0.1, 0] }))
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(cyl(0.032, 0.032, 0.03, tyre, { pos: [sx * 0.1, 0.032, sz * 0.07], rot: [Math.PI / 2, 0, 0] }, 16))
    }
  }
  g.add(box(0.008, 0.015, 0.03, mat(0xfff4cc, { emissive: 0x665a33 }), { pos: [0.171, 0.06, 0.04] }))
  g.add(box(0.008, 0.015, 0.03, mat(0xfff4cc, { emissive: 0x665a33 }), { pos: [0.171, 0.06, -0.04] }))
  g.rotation.y = 0.6
  return g
}

/* --------------------------------------------------------- desk decor */

function monitor() {
  const g = new Group()
  const dark = mat(0x1c1c1f, { roughness: 0.35, metalness: 0.4 })
  g.add(rbox(1.12, 0.64, 0.04, 0.015, dark, { pos: [0, 0.62, 0] }))
  const screenTex = textTexture(1024, 576, (ctx, w, h) => {
    ctx.fillStyle = CSS.surface
    ctx.fillRect(0, 0, w, h)
    for (let x = 0; x <= w; x += 32) {
      ctx.fillStyle = CSS.grid + '0.05)'
      ctx.fillRect(x, 0, 1, h)
    }
    for (let y = 0; y <= h; y += 32) {
      ctx.fillStyle = CSS.grid + '0.05)'
      ctx.fillRect(0, y, w, 1)
    }
    ctx.fillStyle = CSS.ink
    ctx.fillRect(0, 0, w, 34)
    ctx.fillStyle = CSS.surface
    ctx.font = `500 18px ${MONO}`
    ctx.fillText('henry.ts', 20, 23)
    ctx.font = `500 26px ${MONO}`
    const lines = [
      [CSS.accent, 'const'],
      [CSS.ink, ' henry = {'],
    ]
    let x = 50
    lines.forEach(([c, t]) => {
      ctx.fillStyle = c
      ctx.fillText(t, x, 100)
      x += ctx.measureText(t).width
    })
    const body = [
      ['  role: ', "'software engineer',"],
      ['  based: ', "'Brisbane',"],
      ['  likes: ', "['lifting', 'games', 'cars'],"],
    ]
    body.forEach(([k, v], i) => {
      ctx.fillStyle = CSS.ink
      ctx.fillText(k, 50, 146 + i * 44)
      ctx.fillStyle = CSS.accent
      ctx.fillText(v, 50 + ctx.measureText(k).width, 146 + i * 44)
    })
    ctx.fillStyle = CSS.ink
    ctx.fillText('}', 50, 146 + 3 * 44)
    ctx.font = `600 64px ${FONT}`
    ctx.fillText('Henry Lin', 50, h - 90)
    ctx.font = `400 26px ${MONO}`
    ctx.fillStyle = CSS.muted
    ctx.fillText('> click around the desk_', 52, h - 46)
  })
  const screen = new Mesh(
    new PlaneGeometry(1.06, 0.58),
    new MeshBasicMaterial({ map: screenTex, toneMapped: false }),
  )
  screen.position.set(0, 0.62, 0.021)
  g.add(screen)
  g.add(box(0.06, 0.32, 0.04, dark, { pos: [0, 0.2, -0.05] }))
  g.add(rbox(0.3, 0.02, 0.2, 0.008, dark, { pos: [0, 0.01, -0.03] }))
  return g
}

function keyboardAndMouse() {
  const g = new Group()
  const base = mat(0xe8e4dd, { roughness: 0.6 })
  const keyMat = mat(0xf7f5f1, { roughness: 0.6 })
  g.add(rbox(0.9, 0.03, 0.28, 0.01, base, { pos: [0, 0.015, 0.1] }))
  const keyGeo = new BoxGeometry(0.046, 0.02, 0.046)
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 15; c++) {
      g.add(mesh(keyGeo, keyMat, { pos: [-0.385 + c * 0.055, 0.035, r * 0.06] }))
    }
  }
  g.add(box(0.36, 0.022, 0.05, keyMat, { pos: [0, 0.035, 0.235] })) // space bar
  const mouse = sphere(0.05, base, { pos: [0.6, 0.015, 0.16] })
  mouse.scale.set(0.75, 0.45, 1.1)
  g.add(mouse)
  g.add(box(0.5, 0.004, 0.4, mat(0x2d2d30, { roughness: 1 }), { pos: [0.62, 0.002, 0.15], shadow: false })) // mat
  return g
}

function lamp() {
  const g = new Group()
  const m = mat(0x2b2b2e, { metalness: 0.5, roughness: 0.4 })
  g.add(cyl(0.09, 0.1, 0.03, m, { pos: [0, 0.015, 0] }))
  g.add(cyl(0.012, 0.012, 0.55, m, { pos: [0.05, 0.29, 0], rot: [0, 0, -0.18] }))
  g.add(cyl(0.012, 0.012, 0.4, m, { pos: [0.25, 0.62, 0.0], rot: [0, 0, -1.2] }))
  const shade = mesh(new ConeGeometry(0.1, 0.14, 24, 1, true), m, {
    pos: [0.44, 0.65, 0],
    rot: [0, 0, 0.5],
  })
  shade.material = m.clone()
  shade.material.side = DoubleSide
  g.add(shade)
  const bulb = sphere(0.035, new MeshStandardMaterial({ emissive: 0xffe2b0, emissiveIntensity: 3, color: 0xffffff }), {
    pos: [0.46, 0.6, 0],
    shadow: false,
  })
  g.add(bulb)
  return g
}

function mugAndPlant() {
  const g = new Group()
  const mug = new Group()
  const ceramic = mat(COLORS.cream, { roughness: 0.4 })
  mug.add(cyl(0.05, 0.045, 0.11, ceramic, { pos: [0, 0.055, 0] }))
  mug.add(cyl(0.044, 0.044, 0.005, mat(0x3a2418, { roughness: 0.2 }), { pos: [0, 0.1, 0] }))
  const handle = mesh(new TorusGeometry(0.03, 0.009, 8, 16, Math.PI), ceramic, {
    pos: [0.05, 0.055, 0],
    rot: [0, 0, -Math.PI / 2],
  })
  mug.add(handle)
  g.add(mug)

  const plant = new Group()
  plant.add(cyl(0.07, 0.055, 0.12, mat(0xd8cbb8, { roughness: 0.9 }), { pos: [0, 0.06, 0] }))
  const leaf = mat(0x5b8a5a, { roughness: 0.8 })
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2
    const l = sphere(0.05, leaf, { pos: [Math.cos(a) * 0.04, 0.17 + (i % 3) * 0.03, Math.sin(a) * 0.04] })
    l.scale.set(0.5, 1.6, 0.25)
    l.rotation.set(Math.sin(a) * 0.5, a, Math.cos(a) * 0.5)
    plant.add(l)
  }
  plant.position.set(0, 0, 0)
  return { mug, plant }
}

/* ------------------------------------------------------- work scene */

function experienceCard(entry, w, h) {
  const tex = textTexture(640, Math.round(640 * (h / w)), (ctx, cw, ch) => {
    ctx.fillStyle = CSS.surface
    ctx.fillRect(0, 0, cw, ch)
    ctx.strokeStyle = CSS.ink
    ctx.lineWidth = 3
    ctx.strokeRect(1.5, 1.5, cw - 3, ch - 3)
    ctx.fillStyle = entry.kind === 'work' ? CSS.accent : CSS.ink
    ctx.fillRect(0, 0, cw, 12)
    ctx.fillStyle = CSS.muted
    ctx.font = `500 24px ${MONO}`
    ctx.fillText(entry.kind === 'work' ? 'job' : 'uni & volunteering', 34, 62)
    ctx.fillStyle = CSS.ink
    let size = 44
    do ctx.font = `700 ${size}px ${FONT}`
    while (ctx.measureText(entry.org).width > cw - 68 && --size > 28)
    wrap(ctx, entry.org, 34, 118, cw - 68, size + 6)
    ctx.font = `500 30px ${FONT}`
    ctx.fillStyle = CSS.ink
    ctx.fillText(entry.role, 34, ch - 74)
    ctx.fillStyle = CSS.muted
    ctx.font = `400 24px ${MONO}`
    ctx.fillText(entry.dates, 34, ch - 34)
  })
  return new MeshBasicMaterial({ map: tex, toneMapped: false })
}

function wrap(ctx, text, x, y, maxW, lh) {
  const words = text.split(' ')
  let line = ''
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y)
      line = word
      y += lh
    } else line = test
  }
  ctx.fillText(line, x, y)
}

function buildWork(scene, experience, interactive) {
  const group = new Group()
  group.position.x = WORK_X
  scene.add(group)
  group.add(buildDeskFurniture(0, 2.6))

  // pinboard
  const board = new Group()
  board.add(box(2.9, 1.5, 0.05, mat(COLORS.woodDark), { pos: [0, 0, 0] }))
  const boardFace = mesh(new PlaneGeometry(2.78, 1.38), new MeshLambertMaterial({ map: gridTexture(712, 354) }), {
    pos: [0, 0, 0.03],
    shadow: false,
  })
  boardFace.userData.keep = boardFace.userData.noEdges = true
  board.add(boardFace)
  board.position.set(0, 1.25, -0.9)
  group.add(board)

  const header = textTexture(512, 96, (ctx, w, h) => {
    ctx.fillStyle = CSS.ink
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = CSS.surface
    ctx.font = `500 40px ${MONO}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('experience', w / 2, h / 2 + 2)
  })
  board.add(
    mesh(new PlaneGeometry(0.75, 0.14), new MeshBasicMaterial({ map: header, toneMapped: false }), {
      pos: [0, 0.56, 0.05],
      shadow: false,
    }),
  )

  const pinColors = [0x3c5a73, 0xc9a77e, 0x2f6b52, 0x8a9a8f]
  const cw = 1.2
  const ch = 0.52
  experience.forEach((entry, i) => {
    const col = i % 2
    const row = Math.floor(i / 2)
    const card = new Group()
    card.add(
      mesh(new PlaneGeometry(cw, ch), experienceCard(entry, cw, ch), {
        pos: [0, 0, 0],
        shadow: false,
      }),
    )
    card.add(sphere(0.025, mat(pinColors[i % pinColors.length], { roughness: 0.3 }), { pos: [0, ch / 2 - 0.05, 0.02] }))
    card.position.set(-0.66 + col * 1.32, 0.17 - row * 0.62, 0.052)
    card.rotation.z = (i % 2 ? 1 : -1) * 0.015 * (row + 1)
    board.add(card)
    card.userData.interactive = true
    interactive.push({ id: entry.id, object: card, scene: 'work' })
  })

  // laptop on the work desk
  const laptop = new Group()
  const alu = mat(0xb9bcc2, { metalness: 0.7, roughness: 0.35 })
  laptop.add(rbox(0.62, 0.02, 0.42, 0.01, alu, { pos: [0, 0.01, 0] }))
  const lid = new Group()
  lid.add(rbox(0.62, 0.4, 0.015, 0.01, alu, { pos: [0, 0.2, 0] }))
  const lidTex = textTexture(512, 320, (ctx, w, h) => {
    ctx.fillStyle = CSS.surface
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = CSS.accent
    ctx.fillRect(0, 0, w, 26)
    ctx.fillStyle = CSS.ink
    ctx.font = `600 40px ${FONT}`
    ctx.fillText('Experience', 30, 90)
    ctx.fillStyle = CSS.muted
    ctx.font = `400 21px ${MONO}`
    ;['Fortus', 'Just Keep It Fresh', 'UQ · Student Staff Partner', 'UQBAA · Design'].forEach((t, i) => {
      ctx.fillRect(30, 128 + i * 42, 10, 10)
      ctx.fillText(t, 52, 140 + i * 42)
    })
  })
  lid.add(
    mesh(new PlaneGeometry(0.58, 0.36), new MeshBasicMaterial({ map: lidTex, toneMapped: false }), {
      pos: [0, 0.2, 0.009],
      shadow: false,
    }),
  )
  lid.position.set(0, 0.02, -0.2)
  lid.rotation.x = -0.25
  laptop.add(lid)
  laptop.position.set(-0.2, 0, -0.05)
  laptop.rotation.y = 0.15
  group.add(laptop)

  // lanyard / ID badge
  const badge = new Group()
  badge.add(rbox(0.12, 0.006, 0.17, 0.008, mat(0xf7f5f1), { pos: [0, 0.003, 0] }))
  badge.add(box(0.08, 0.002, 0.06, mat(COLORS.accent), { pos: [0, 0.007, -0.03] }))
  const strap = mesh(new TorusGeometry(0.16, 0.008, 6, 40, Math.PI * 1.3), mat(0x3c5a73), {
    pos: [0, 0.005, -0.23],
    rot: [Math.PI / 2, 0, 0.6],
  })
  badge.add(strap)
  badge.position.set(0.65, 0, 0.25)
  badge.rotation.y = -0.4
  group.add(badge)

  const { mug } = mugAndPlant()
  mug.position.set(-0.85, 0, 0.2)
  group.add(mug)
}

/* -------------------------------------------------------------- scene */

function buildDesk(scene, interactive, leds) {
  scene.add(buildDeskFurniture(0, 3.6))

  const place = (obj, x, z, id) => {
    obj.position.set(x, 0, z)
    scene.add(obj)
    if (id) {
      obj.userData.interactive = true
      interactive.push({ id, object: obj, scene: 'desk' })
    }
    return obj
  }

  const mon = monitor()
  mon.position.set(0, 0, -0.5)
  scene.add(mon)
  const kb = keyboardAndMouse()
  kb.position.set(-0.1, 0, 0.05)
  scene.add(kb)

  const l = lamp()
  l.position.set(-1.6, 0, -0.55)
  scene.add(l)

  const { mug, plant } = mugAndPlant()
  mug.position.set(-0.45, 0, 0.55)
  plant.position.set(0.75, 0, -0.55)
  scene.add(mug, plant)

  place(journal(), -0.95, 0.25, 'journal').rotation.y = 0.22
  place(digicam(), -0.78, -0.4, 'digicam')
  place(homelab(leds), 1.35, -0.42, 'homelab')
  place(plushies(), -1.35, -0.3, 'plushies')
  place(dumbbell(), 1.3, 0.35, 'dumbbell')
  place(controller(), 0.62, 0.55, 'controller')
  place(car(), 1.0, -0.05, 'car')
  place(bookStack(), -1.42, 0.5, 'books').rotation.y = 0.3
}

/* -------------------------------------------------------- public api */

export function createStudio(canvas, { experience, onSelect, onHover }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const scene = new Scene()
  scene.background = new Color(PAPER)
  // fade distant geometry into the paper colour, like a drawing that thins out
  scene.fog = new Fog(PAPER, 7, 16)

  const camera = new PerspectiveCamera(38, 1, 0.1, 50)

  // lighting: flat, even "studio" light so the clay reads as a drawing, plus one
  // soft key light for grounding shadows
  scene.add(new HemisphereLight(0xffffff, 0xaab4bf, 2.1))
  const sun = new DirectionalLight(0xffffff, 1.1)
  sun.position.set(-3, 5, 4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -3
  sun.shadow.camera.right = 12
  sun.shadow.camera.top = 4
  sun.shadow.camera.bottom = -3
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.02
  sun.shadow.radius = 6
  sun.target.position.set(WORK_X / 2, 0, 0)
  scene.add(sun, sun.target)

  const interactive = []
  const leds = []
  buildRoom(scene)
  buildDesk(scene, interactive, leds)
  buildWork(scene, experience, interactive)
  for (const item of interactive) mergeByMaterial(item.object)
  mergeByMaterial(scene)

  // Ink outlines on every solid: creases sharper than 30 degrees become lines.
  const inkLines = new LineBasicMaterial({ color: INK, transparent: true, opacity: 0.72, fog: true })
  const noRaycast = () => {}
  const outline = (m, threshold, material) => {
    const lines = new LineSegments(new EdgesGeometry(m.geometry, threshold), material)
    lines.raycast = noRaycast
    m.add(lines)
    return lines
  }
  scene.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && !o.userData.noEdges && o.material.polygonOffset) outline(o, 30, inkLines)
  })

  // Hover/focus feedback: the item's full polygon wireframe fades in, in the accent blue.
  for (const item of interactive) {
    item.rest = item.object.position.clone()
    item.lift = 0
    item.glow = 0
    item.wire = new LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, depthTest: true })
    item.object.traverse((o) => {
      if (o.isMesh) o.userData.itemId = item.id
    })
    const meshes = []
    item.object.traverse((o) => o.isMesh && !o.isInstancedMesh && o.material.polygonOffset && meshes.push(o))
    item.wires = meshes.map((m) => {
      const w = outline(m, 1, item.wire)
      w.visible = false
      return w
    })
  }
  const byId = Object.fromEntries(interactive.map((i) => [i.id, i]))

  /* camera rig */
  // read live: users can switch the OS setting without reloading
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  let reduceMotion = motionQuery.matches
  motionQuery.addEventListener('change', (e) => (reduceMotion = e.matches))
  const camPos = new Vector3()
  const camTarget = new Vector3()
  let tween = null
  let current = { pos: new Vector3(), target: new Vector3() }
  let mode = 'desk'
  let focused = null

  // On tall/narrow screens pull the camera back so the whole desk stays in frame.
  function fit(view) {
    const pos = new Vector3(...view.pos)
    const target = new Vector3(...view.target)
    const k = Math.max(1, 1.5 / camera.aspect)
    if (k > 1) pos.sub(target).multiplyScalar(Math.min(k, 3.1)).add(target)
    return { pos, target }
  }

  function viewFor(name) {
    if (name === 'work' && camera.aspect < 1) return fit(VIEWS.workNarrow)
    if (name === 'desk' && camera.aspect < 1) return fit(VIEWS.deskNarrow)
    if (name === 'desk' || name === 'work') return fit(VIEWS[name])
    const item = byId[name]
    const centre = new Vector3()
    const size = new Vector3()
    const bounds = new Box3().setFromObject(item.object)
    bounds.getCenter(centre)
    bounds.getSize(size)
    if (item.scene === 'work') {
      // stand back far enough to read the card, shifted so the side panel does not cover it
      const narrow = camera.aspect < 1
      const shift = narrow ? new Vector3(0, -0.2, 0) : new Vector3(0.45, 0, 0)
      const target = centre.clone().add(shift)
      return { pos: target.clone().add(new Vector3(0, 0.05, narrow ? 3.2 : 1.9)), target }
    }
    // offset sideways so the info panel (right on desktop, bottom on mobile) does not cover the item
    const narrow = camera.aspect < 1
    const offset = narrow ? new Vector3(0, 1.2, 1.35) : new Vector3(0.32, 0.8, 1.3)
    const scale = MathUtils.clamp(Math.max(size.x, size.y, size.z) / 0.45, 0.85, 1.7)
    offset.multiplyScalar(scale)
    const target = centre.clone().add(narrow ? new Vector3(0, -0.15, 0) : new Vector3(0.28 * scale, 0, 0))
    return { pos: centre.clone().add(offset), target }
  }

  function goTo(name, duration = 1.1) {
    const to = viewFor(name)
    if (reduceMotion || duration === 0) {
      current = { pos: to.pos, target: to.target }
      tween = null
      return
    }
    tween = {
      from: { pos: current.pos.clone(), target: current.target.clone() },
      to,
      t: 0,
      duration,
    }
  }

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

  /* picking */
  const raycaster = new Raycaster()
  const pointer = new Vector2()
  const parallax = new Vector2()
  let hovered = null

  function pick(event) {
    const rect = canvas.getBoundingClientRect()
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointer, camera)
    const active = interactive.filter((i) => i.scene === mode || (mode === 'focus' && i.scene === focused?.scene))
    const hits = raycaster.intersectObjects(
      active.map((i) => i.object),
      true,
    )
    return hits.length ? byId[hits[0].object.userData.itemId] : null
  }

  function setHovered(item) {
    if (hovered === item) return
    hovered = item
    canvas.style.cursor = item ? 'pointer' : ''
    onHover?.(item?.id ?? null)
  }

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect()
    parallax.set(((e.clientX - rect.left) / rect.width) * 2 - 1, ((e.clientY - rect.top) / rect.height) * 2 - 1)
    if (e.pointerType === 'mouse') setHovered(pick(e))
  })
  canvas.addEventListener('pointerleave', () => {
    setHovered(null)
    parallax.set(0, 0)
  })
  canvas.addEventListener('click', (e) => {
    const item = pick(e)
    if (item) onSelect?.(item.id)
  })

  /* size + render loop */
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    // re-fit the resting view to the new aspect; a running glide just gets a new end point
    const name = mode === 'focus' ? focused.id : mode
    const v = viewFor(name)
    if (tween) {
      tween.to = v
      return
    }
    current = { pos: v.pos, target: v.target }
    tween = null
    camera.position.copy(v.pos)
    camera.lookAt(v.target)
  }
  new ResizeObserver(resize).observe(canvas.parentElement)

  let visible = true
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
  }).observe(canvas)

  const timer = new Timer()
  const ledColor = new Color()
  const paperColor = new Color(PAPER)
  let elapsed = 0

  function frame() {
    requestAnimationFrame(frame)
    timer.update()
    const dt = Math.min(timer.getDelta(), 0.05)
    if (!visible || document.hidden) return
    elapsed += dt

    if (tween) {
      tween.t = Math.min(1, tween.t + dt / tween.duration)
      const k = ease(tween.t)
      current.pos.lerpVectors(tween.from.pos, tween.to.pos, k)
      current.target.lerpVectors(tween.from.target, tween.to.target, k)
      if (tween.t >= 1) tween = null
    }

    const sway = reduceMotion ? 0 : 1
    camPos.copy(current.pos)
    camPos.x += parallax.x * 0.08 * sway
    camPos.y -= parallax.y * 0.05 * sway
    camTarget.copy(current.target)
    camera.position.lerp(camPos, tween ? 1 : 0.08)
    camera.lookAt(camTarget)

    for (const item of interactive) {
      const on = item === hovered || (focused && item.id === focused.id)
      const k = Math.min(1, dt * 10)
      item.lift += ((on ? 1 : 0) - item.lift) * k
      item.glow += ((on ? 1 : 0) - item.glow) * k
      if (item.scene === 'desk') item.object.position.y = item.rest.y + item.lift * 0.035
      else item.object.position.z = item.rest.z + item.lift * 0.03
      item.wire.opacity = item.glow * 0.9
      const show = item.glow > 0.01
      if (item.wires[0] && item.wires[0].visible !== show) item.wires.forEach((w) => (w.visible = show))
    }

    if (leds.length) {
      for (const led of leds) {
        const on = Math.sin(elapsed * led.rate + led.phase) > -0.3
        led.mesh.setColorAt(led.index, ledColor.copy(led.color).lerp(paperColor, on ? 0 : 0.8))
      }
      leds[0].mesh.instanceColor.needsUpdate = true
    }

    renderer.render(scene, camera)
  }

  resize()
  // The one signature motion on the page: a slow dolly in to the desk on load.
  if (!reduceMotion) {
    const end = viewFor('desk')
    const start = end.pos.clone().sub(end.target).multiplyScalar(1.45).add(end.target)
    start.y += 0.35
    current = { pos: start, target: end.target.clone() }
    camera.position.copy(start)
    goTo('desk', 2.4)
  }
  frame()

  return {
    showDesk() {
      mode = 'desk'
      focused = null
      goTo('desk')
    },
    showWork() {
      mode = 'work'
      focused = null
      goTo('work', 1.6)
    },
    focus(id) {
      const item = byId[id]
      if (!item) return
      focused = item
      mode = 'focus'
      goTo(id, 0.9)
    },
    unfocus() {
      const back = focused?.scene ?? 'desk'
      focused = null
      mode = back
      goTo(back, 0.9)
    },
    setHovered(id) {
      setHovered(id ? byId[id] : null)
    },
    get mode() {
      return mode
    },
  }
}
