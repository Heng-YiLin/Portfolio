// The Boeing Australia airfield: an open assembly bay (the item's plinth, built in
// items.js), a short runway behind it, and the equipment round it. The aircraft
// is a generic uncrewed jet in the spirit of a loyal-wingman drone: no markings,
// no names, no logos.
//
// MODEL SEAMS: mq28(), radar(), comms(), smallRack() and bench() are the models.
// Keep their signatures and returns:
//   mq28()      -> { group, hatch, rudder, rudders, lights, beam }  nose at +x, wheels
//                  on y = 0, about 1.95 long and 1.2 across; hatch: a live group (the
//                  nose payload bay's door, hinged at local (0.55, 0.44, 0.055));
//                  rudders: the two canted tails' control surfaces, each a live group
//                  that live() turns about its own y (rudder is the near one);
//                  lights: its lamps, one unlit mesh; beam: where the landing lights'
//                  beam starts (setLights)
//   radar()     -> { group, spin }  spin: a live group turned about y
//   comms()     -> { group, waves(t, still, boost) }: signal rings off the whip's tip
//   smallRack() -> { group }
//   bench()     -> { group }  a workbench along x, top at about 0.24
// Everything else here (the runway, where things stand, the launch) is layout
// and motion, all on the factory's clock: any t is drawable.
import { BufferGeometry, CapsuleGeometry, Color, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, LatheGeometry, Mesh, MeshBasicMaterial, Object3D, ShaderMaterial, Shape, SphereGeometry, Vector2 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ACCENT, box, clay, cyl, mesh, paint } from './kit.js'

/* ------------------------------------------------------------ model seams */

const dark = clay(0x3b4148)
const steel = clay(0x7a828c)
const bare = (m) => ((m.userData.noEdges = true), m)
// a side profile (x, y points) extruded across z, centred on z = 0
const profile = (pts, depth) => new ExtrudeGeometry(new Shape(pts.map(([x, y]) => new Vector2(x, y))), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2)
// a plan shape (x, z points) extruded up from y = 0 by the thickness
const plan = (pts, depth) => new ExtrudeGeometry(new Shape(pts.map(([x, z]) => new Vector2(x, -z))), { depth, bevelEnabled: false }).rotateX(-Math.PI / 2)

// A body lofted through stations along x. Each station is [x, w, chine y, top y,
// bottom y]: a smooth rounded top arching from a sharp chine either side (at
// half-width w) up to the spine (top y), and a flat-sided, flat-bottomed belly
// under the chines. A station with w = 0 is a point. Between the stations the
// body runs on smooth curves (monotone cubics through each column, so nothing
// bulges past them), sampled at `rows` x's: closer along the nose's taper, where
// the light turns fastest. `bump(x, z)` raises the top (the dorsal intake), so
// it is part of the one surface. The whole top is one indexed sheet, its normals
// averaged across every seam, and split finely enough that no ink line crosses
// it; the chines and the belly stay flat-shaded, so they read as hard edges. The
// tail end is capped. Returns the geometry and the top's height, topY(x, z).
const FACETS = 18 // facets across the top, chine to chine
// monotone cubic (Fritsch-Carlson) through (xs, ys), xs ascending
function monotone(xs, ys) {
  const n = xs.length
  const d = []
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]))
  const m = [d[0]]
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (3 * (xs[i + 1] - xs[i - 1])) / ((2 * xs[i + 1] - xs[i] - xs[i - 1]) / d[i - 1] + (xs[i + 1] + xs[i] - 2 * xs[i - 1]) / d[i]))
  m.push(d[n - 2])
  return (x) => {
    let i = 0
    while (i < n - 2 && x > xs[i + 1]) i++
    const h = xs[i + 1] - xs[i]
    const t = Math.min(1, Math.max(0, (x - xs[i]) / h))
    const t2 = t * t
    const t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1]
  }
}
function loft(stations, rows, bump = () => 0) {
  const asc = [...stations].sort((a, b) => a[0] - b[0])
  const col = [1, 2, 3, 4].map((j) => monotone(asc.map((s) => s[0]), asc.map((s) => s[j])))
  const at = (x) => [x, ...col.map((f) => f(x))]
  const arch = (w, k) => {
    const a = Math.PI * (1 - k / FACETS) // -z chine, over the spine, to the +z chine
    const c = Math.cos(a)
    // a superellipse: a full shoulder, so the top reads broad and rounded
    return [Math.pow(Math.sin(a), 0.6), w * Math.sign(c) * Math.pow(Math.abs(c), 0.85)]
  }
  const top = ([x, w, yc, ty]) => {
    const pts = []
    for (let k = 0; k <= FACETS; k++) {
      const [s, z] = arch(w, k)
      pts.push([x, yc + (ty - yc) * s + bump(x, z), z])
    }
    return pts
  }
  // the top's height over (x, z), for seating parts on it
  const topY = (x, z) => {
    const [, w, yc, ty] = at(x)
    const u = Math.min(1, Math.abs(z) / Math.max(w, 1e-6)) // |c|^0.85 = u
    const s = Math.sqrt(Math.max(0, 1 - Math.pow(u, 2 / 0.85)))
    return yc + (ty - yc) * Math.pow(s, 0.6) + bump(x, z)
  }
  const belly = ([x, w, yc, , bot]) => [[x, yc, w], [x, bot, w * 0.55], [x, bot, -w * 0.55], [x, yc, -w]]
  const st = rows.map(at)
  // the top: indexed, so its normals are shared and it shades smooth
  const tops = st.map(top)
  const up = new BufferGeometry()
  up.setAttribute('position', new Float32BufferAttribute(tops.flat(2), 3))
  const idx = []
  const N = FACETS + 1
  for (let s = 0; s < tops.length - 1; s++) {
    for (let k = 0; k < FACETS; k++) {
      const a = s * N + k
      const b = (s + 1) * N + k
      // rows run nose (+x) to tail, so this winding faces out
      idx.push(a, b, b + 1, a, b + 1, a + 1)
    }
  }
  up.setIndex(idx)
  up.computeVertexNormals()
  const smooth = up.toNonIndexed()
  // the belly and the tail cap: flat
  const pos = []
  const tri = (p, q, r) => pos.push(...p, ...q, ...r)
  const bel = st.map(belly)
  for (let s = 0; s < bel.length - 1; s++) {
    for (let i = 0; i < 3; i++) {
      tri(bel[s][i], bel[s + 1][i], bel[s + 1][i + 1])
      tri(bel[s][i], bel[s + 1][i + 1], bel[s][i + 1])
    }
  }
  const last = st[st.length - 1]
  const rim = [...tops[tops.length - 1], ...bel[bel.length - 1].slice(1, 3)]
  const mid = [last[0], (last[2] + last[3]) / 2, 0]
  for (let i = 0; i < rim.length; i++) tri(mid, rim[(i + 1) % rim.length], rim[i])
  const flat = new BufferGeometry()
  flat.setAttribute('position', new Float32BufferAttribute(pos, 3))
  flat.computeVertexNormals()
  // one geometry: the smooth top's normals and the flat parts' face normals
  const g = new BufferGeometry()
  const P = smooth.getAttribute('position').array
  const Q = flat.getAttribute('position').array
  const join = (a, b) => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o }
  g.setAttribute('position', new Float32BufferAttribute(join(P, Q), 3))
  g.setAttribute('normal', new Float32BufferAttribute(join(smooth.getAttribute('normal').array, flat.getAttribute('normal').array), 3))
  return { geometry: g, topY }
}
const smoothstep = (x) => {
  x = Math.min(1, Math.max(0, x))
  return x * x * (3 - 2 * x)
}

// An uncrewed jet in the MQ-28's shape, with no markings of any kind (refined
// against Henry's reference photos, references/mq28*.jfif). A broad, flat,
// chined body: a long shovel nose that widens straight into the wing roots, a
// low dorsal intake hump behind the nose, and a wide flat tail. A mid-set
// trapezoid wing, its leading edge swept about 36 deg, square tips. Two big
// trapezoid fins canted well outward on the tail's corners. No canopy, no
// horizontal tail. Nose at +x, inside x -1.05..0.95 and |z| < 0.62.
export function mq28() {
  const g = new Group()
  g.userData.noShade = true // it flies off, so it's left out of the lamps' shadows (night.js)
  const skin = clay(0xb8bec6)
  // the dorsal intake: a low hump blended into the spine behind the nose, its
  // face rising steeply at x 0.43..0.3 and easing back down to the spine by
  // -0.4; across, a flat crown (half-width 0.04) easing down over 0.12 into the
  // arch, broad enough that the facets over the spine never fold into an ink line
  const INTAKE = { h: 0.045, front: 0.43, face: 0.13, back: -0.4, run: 0.5, crown: 0.04, shoulder: 0.12 }
  const intake = (x, z) =>
    INTAKE.h * smoothstep((INTAKE.front - x) / INTAKE.face) * smoothstep((x - INTAKE.back) / INTAKE.run) * (1 - smoothstep((Math.abs(z) - INTAKE.crown) / INTAKE.shoulder))
  // rows: every 0.045 along the nose's taper, every 0.08 over the intake hump,
  // and every 0.16 behind it, where the body runs nearly straight to the tail
  const rows = []
  for (let x = 0.95; x > 0.6; x -= 0.045) rows.push(x)
  for (let x = 0.6; x > -0.4; x -= 0.08) rows.push(x)
  for (let x = -0.52; x > -1.0; x -= 0.16) rows.push(x)
  rows.push(-1.0)
  //                 x     w     chine top   bottom
  const { geometry: body, topY } = loft([
    [0.95, 0.0, 0.335, 0.335, 0.335],
    [0.8, 0.05, 0.335, 0.37, 0.31],
    [0.55, 0.108, 0.344, 0.43, 0.29],
    [0.25, 0.165, 0.35, 0.465, 0.28],
    [-0.15, 0.205, 0.355, 0.465, 0.28],
    [-0.6, 0.205, 0.36, 0.445, 0.29],
    [-0.88, 0.18, 0.365, 0.425, 0.315],
    [-1.0, 0.16, 0.37, 0.41, 0.34],
  ], rows, intake)
  g.add(mesh(body, skin))
  // the intake's mouth: a thin slot lying flush on the hump's leading face, in
  // the tread grey (a dark accent, not near-black), so it reads as a shadowed
  // opening close up and is gone at climb or overview size
  {
    const x0 = 0.375
    const y0 = topY(x0, 0)
    const slope = Math.atan2(topY(x0 - 0.01, 0) - topY(x0 + 0.01, 0), 0.02)
    g.add(bare(box(0.024, 0.003, 0.07, paint(0x7f8892), { pos: [x0, y0 + 0.001, 0], rot: [0, 0, slope] })))
  }
  // the wing: a broad trapezoid set at the chine, root from the body's edge
  g.add(mesh(plan([[0.3, 0], [0.22, 0.2], [-0.07, 0.6], [-0.27, 0.6], [-0.44, 0.2], [-0.48, 0], [-0.44, -0.2], [-0.27, -0.6], [-0.07, -0.6], [0.22, -0.2]], 0.022).translate(0, 0.345, 0), skin))
  // the twin fins on the tail's corners, canted well outward, each with its
  // rudder hinged on the trailing edge (a live panel turning about the fin's
  // own upright)
  const rudders = []
  const TE = [[-0.95, 0], [-1.0, 0.24]] // the fin's trailing edge, root to tip
  for (const s of [1, -1]) {
    const cant = new Group()
    cant.position.set(0, 0.43, s * 0.11)
    cant.rotation.x = s * 0.52
    cant.add(mesh(profile([[-0.46, 0], [TE[0][0], 0], [TE[1][0], TE[1][1]], [-0.8, 0.24]], 0.018), skin))
    const lean = new Group()
    lean.position.set(TE[0][0], 0, 0)
    lean.rotation.z = Math.atan2(TE[0][0] - TE[1][0], TE[1][1])
    const rudder = new Group()
    rudder.userData.live = true
    rudder.add(box(0.06, 0.21, 0.014, skin, { pos: [-0.03, 0.115, 0] }))
    lean.add(rudder)
    cant.add(lean)
    g.add(cant)
    rudders.push(rudder)
  }
  // the gear: a slim nose leg and two mains under the wing roots, each a live leg
  // hinged inside the body that folds up into it after lift-off (gear: 0 down,
  // 1 up; setGear). The nose leg folds back, the mains fold in towards the spine.
  const legs = []
  for (const [x, z, hy, fold] of [[0.56, 0, 0.35, [0, 0, -1]], [-0.22, 0.17, 0.33, [1, 0, 0]], [-0.22, -0.17, 0.33, [-1, 0, 0]]]) {
    const leg = new Group()
    leg.userData.live = true
    leg.position.set(x, hy, z)
    leg.add(box(0.02, hy - 0.06, 0.02, dark, { pos: [0, -(hy - 0.06) / 2, 0] }))
    leg.add(cyl(0.04, 0.04, 0.04, dark, { pos: [0, 0.04 - hy, 0], rot: [Math.PI / 2, 0, 0] }, 12))
    leg.userData.fold = fold
    g.add(leg)
    legs.push(leg)
  }
  // the payload hatch: the swappable nose section's side panel on the near side,
  // a live panel hinged at its top edge, where the delivered part goes in
  const hatch = new Group()
  hatch.userData.live = true
  hatch.position.set(0.55, 0.43, 0.054)
  const panel = new Group()
  panel.rotation.x = -0.56 // lies on the slope between the spine and the chine
  panel.add(box(0.18, 0.08, 0.01, skin, { pos: [0, -0.04, 0.005] }))
  hatch.add(panel)
  g.add(hatch)
  const lights = jetLights()
  g.add(lights.mesh)
  // where the landing lights' beam starts: night.js lays it on the floor ahead of
  // anything with userData.beam that is shown and moving (setLights shows it)
  const beam = new Object3D()
  beam.position.set(0.19, 0, 0)
  beam.userData.beam = { front: 0.05, width: 0.3 }
  beam.visible = false
  g.add(beam)
  return { group: g, hatch, rudder: rudders[0], rudders, legs, lights, beam }
}

// The jet's lights, by the usual convention: a red lens on the port (left, -z)
// wingtip and a green one on starboard (+z), each a nub on the tip's leading
// corner that faces forward and outboard; a white one on each tip's trailing
// corner, facing aft; a strobe dome on each tip's top; and a warm-white landing
// light in each wing root's leading edge. All of them one unlit mesh (one draw
// call, no shading, no ink, no shadow), so they read as lights in the sun and
// keep their colour at night. Its colours are per vertex: setLights blinks the
// strobes by rewriting theirs.
const NAV = { port: 0xd2463c, starboard: 0x2f9e63, aft: 0xffffff, landing: 0xffe2b0, strobe: 0xffffff, off: 0xa8b0ba }
const TIP = { z: 0.6, y: 0.356, front: -0.09, back: -0.25 } // the square tip, x -0.07..-0.27, the wing 0.022 thick
function jetLights() {
  const parts = []
  const add = (geo, hex) => {
    const c = new Color(hex)
    const n = geo.attributes.position.count
    geo.setAttribute('color', new Float32BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3))
    parts.push(geo)
    return n
  }
  // a nub along the tip's edge, half in the wing: its cap is the lens
  const nub = (x, z) => new CapsuleGeometry(0.017, 0.04, 2, 6).rotateZ(Math.PI / 2).translate(x, TIP.y, z)
  for (const [s, hex] of [[-1, NAV.port], [1, NAV.starboard]]) {
    add(nub(TIP.front, s * TIP.z), hex)
    add(nub(TIP.back, s * TIP.z), NAV.aft)
    // the landing light, a bead set in the root's leading edge, which runs from
    // (0.22, 0.2) out to (-0.07, 0.6)
    add(new SphereGeometry(0.014, 6, 3).translate(0.185, TIP.y, s * 0.248), NAV.landing)
  }
  // the strobes last, so their colours are one run at the end
  let strobe = 0
  for (const s of [-1, 1]) strobe += add(new SphereGeometry(0.011, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2).translate(-0.17, TIP.y + 0.009, s * (TIP.z - 0.012)), NAV.off)
  for (const p of parts) {
    p.deleteAttribute('normal')
    p.deleteAttribute('uv')
  }
  const geo = mergeGeometries(parts)
  const mesh = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true }))
  mesh.castShadow = false
  mesh.receiveShadow = false
  mesh.userData.noEdges = true
  mesh.userData.keep = true // not into mergeStatic: it keeps no colours, and setLights rewrites them
  mesh.userData.strobe = { from: geo.attributes.position.count - strobe, on: null }
  return { mesh }
}

// The lights' state: `strobe` flashes the strobes (held off or on as given), and
// `beam` lays the landing lights' beam ahead (night only: night.js)
const STROBE = [new Color(NAV.off), new Color(NAV.strobe)]
export function setLights(plane, { strobe = false, beam = false, on = true } = {}) {
  const m = plane.lights.mesh
  m.visible = on
  plane.beam.visible = on && beam
  const st = m.userData.strobe
  if (st.on === strobe) return
  st.on = strobe
  const col = m.geometry.attributes.color
  const c = STROBE[strobe ? 1 : 0]
  for (let i = st.from; i < col.count; i++) col.setXYZ(i, c.r, c.g, c.b)
  col.needsUpdate = true
}
// a short flash every 1.5 s on the clock
export const strobeAt = (t) => ((t % 1.5) + 1.5) % 1.5 < 0.09

// the gear's fold, 0 (down) to 1 (stowed in the body)
export function setGear(plane, k) {
  for (const leg of plane.legs) {
    const [fx, , fz] = leg.userData.fold
    leg.rotation.set(fx * k * Math.PI / 2, 0, fz * k * Math.PI / 2)
  }
}

// A small search radar: a pedestal and a short mast, and on top the turning head
// (`spin`, about y): a yoke carrying a wide, back-tilted antenna.
export function radar() {
  const S = 1.4 // its scale: big enough to read beside the aircraft at overview zoom
  const g = new Group()
  g.add(box(0.26 * S, 0.12 * S, 0.26 * S, clay(0xb3bac2), { pos: [0, 0.06 * S, 0] }))
  g.add(cyl(0.035 * S, 0.045 * S, 0.5 * S, steel, { pos: [0, 0.37 * S, 0] }, 12))
  const spin = new Group()
  spin.userData.live = true
  spin.position.set(0, 0.64 * S, 0)
  spin.add(cyl(0.06 * S, 0.06 * S, 0.05 * S, dark, { pos: [0, 0, 0] }, 12))
  spin.add(box(0.03 * S, 0.1 * S, 0.03 * S, steel, { pos: [0.03 * S, 0.06 * S, 0] }))
  // the antenna: a curved reflector, a band of a ring seen edge-on, tilted back
  const arc = new Shape()
  const R = 0.34 * S
  const A = 0.62
  arc.absarc(0, 0, R, -A, A, false)
  arc.absarc(0, 0, R - 0.03 * S, A, -A, true)
  const reflector = new ExtrudeGeometry(arc, { depth: 0.13 * S, bevelEnabled: false, curveSegments: 6 })
    .rotateX(-Math.PI / 2) // the ring in plan, its band 0.13 high
    .translate(-R + 0.06 * S, -0.065 * S, 0)
  const head = new Group()
  head.position.set(0, 0.13 * S, 0)
  head.rotation.z = 0.3
  head.add(mesh(reflector, clay(0xd5dae0)))
  spin.add(head)
  g.add(spin)
  return { group: g, spin }
}

// A comms mast: a guyed pole on a footing, a dish on a side arm and two panel
// antennas near the top.
export function comms() {
  const g = new Group()
  const H = 1.5
  g.add(box(0.2, 0.06, 0.2, clay(0xb3bac2), { pos: [0, 0.03, 0] }))
  g.add(cyl(0.025, 0.03, H, steel, { pos: [0, H / 2, 0] }, 10))
  // the dish: a shallow bowl on an arm, facing out along +x +z
  const dish = new Group()
  dish.position.set(0.1, 1.0, 0.1)
  dish.rotation.set(0, Math.PI / 4, -0.25)
  const bowl = [[0.005, 0], [0.06, 0.012], [0.11, 0.035], [0.13, 0.05]].map(([r, y]) => new Vector2(r, y))
  dish.add(mesh(new LatheGeometry(bowl, 16).rotateZ(-Math.PI / 2), clay(0xd5dae0)))
  dish.add(box(0.06, 0.02, 0.02, steel, { pos: [0.03, 0, 0] }))
  g.add(box(0.14, 0.02, 0.02, steel, { pos: [0.05, 1.0, 0.05], rot: [0, -Math.PI / 4, 0] }))
  g.add(dish)
  // two panel antennas, back to back near the top
  for (const a of [Math.PI / 4, (5 * Math.PI) / 4]) {
    const p = new Group()
    p.rotation.y = a
    p.add(box(0.05, 0.3, 0.1, clay(0xd5dae0), { pos: [0.07, H - 0.2, 0] }))
    g.add(p)
  }
  g.add(cyl(0.008, 0.008, 0.2, steel, { pos: [0, H + 0.1, 0] }, 6)) // a whip on top
  const w = signalRings()
  w.mesh.position.y = H + 0.2
  g.add(w.mesh)
  return { group: g, waves: w.set }
}

// Signal waves off the whip: RINGS thin flat rings that grow out from the tip and
// fade, staggered over one PERIOD, on world time (so seeking shows them where
// they'd be). One draw call: a ring strip instanced RINGS times, each instance
// with its own radius and opacity; the line keeps one width as it grows. Accent
// blue, see-through, no glow, no shadow, no ink. boost (0..1) brightens them,
// for while the aircraft is rolling out and climbing away. Reduced motion: one
// faint ring, still.
const RINGS = 3
const PERIOD = 2.6 // s
const REACH = 0.55 // the radius a ring fades out at
const RISE = 0.3 // how far up a ring drifts per unit it grows
function signalRings() {
  const SEG = 32
  const geo = new InstancedBufferGeometry()
  const pos = []
  const edge = []
  // each vertex: where it is at full reach (so the bounds are true) and which edge it is on (0 in, 1 out)
  for (let i = 0; i < SEG; i++) {
    const a0 = (i / SEG) * Math.PI * 2
    const a1 = ((i + 1) / SEG) * Math.PI * 2
    const [c0, s0, c1, s1] = [Math.cos(a0), Math.sin(a0), Math.cos(a1), Math.sin(a1)]
    for (const [c, sn, e] of [[c0, s0, 0], [c0, s0, 1], [c1, s1, 1], [c0, s0, 0], [c1, s1, 1], [c1, s1, 0]]) {
      pos.push(c * REACH, 0, sn * REACH)
      edge.push(e)
    }
  }
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('edge', new Float32BufferAttribute(edge, 1))
  const radius = new InstancedBufferAttribute(new Float32Array(RINGS), 1)
  const alpha = new InstancedBufferAttribute(new Float32Array(RINGS), 1)
  geo.setAttribute('radius', radius)
  geo.setAttribute('alpha', alpha)
  geo.instanceCount = RINGS
  const mat = new ShaderMaterial({
    uniforms: { color: { value: new Color(ACCENT) }, width: { value: 0.022 } },
    vertexShader: `
      attribute float radius;
      attribute float alpha;
      attribute float edge;
      uniform float width;
      varying float vAlpha;
      void main() {
        vAlpha = alpha;
        vec3 p = position * ((radius + (edge - 0.5) * width) / ${REACH.toFixed(3)});
        p.y = (radius - 0.04) * ${RISE.toFixed(3)}; // each rises a little as it grows
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 color;
      varying float vAlpha;
      void main() {
        gl_FragColor = vec4(color, vAlpha);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  })
  const m = new Mesh(geo, mat)
  m.userData.keep = true
  m.userData.noEdges = true
  m.castShadow = false
  m.receiveShadow = false
  m.raycast = () => {}
  const set = (t, still, boost = 0) => {
    if (still) {
      for (let i = 0; i < RINGS; i++) {
        radius.array[i] = 0.3
        alpha.array[i] = i === 0 ? 0.2 : 0
      }
    } else {
      const peak = 0.5 + 0.35 * boost
      for (let i = 0; i < RINGS; i++) {
        const k = (((t / PERIOD + i / RINGS) % 1) + 1) % 1 // 0 at the tip, 1 at REACH
        radius.array[i] = 0.04 + (REACH - 0.04) * k
        alpha.array[i] = peak * Math.min(1, k / 0.12) * (1 - k)
      }
    }
    radius.needsUpdate = true
    alpha.needsUpdate = true
  }
  set(0, true)
  return { mesh: m, set }
}

// A small outdoor server cabinet, knee to shoulder high on a worker: a plinth, a
// body with a door, a vent and a rain hood, and a status lamp in the accent blue.
export function smallRack() {
  const g = new Group()
  const W = 0.2
  const D = 0.16
  const H = 0.28
  g.add(box(W + 0.02, 0.03, D + 0.02, dark, { pos: [0, 0.015, 0] }))
  g.add(box(W, H, D, clay(0xb3bac2), { pos: [0, 0.03 + H / 2, 0] }))
  g.add(box(W + 0.03, 0.015, D + 0.04, clay(0x8c949e), { pos: [0, 0.03 + H + 0.008, 0.01] })) // the hood
  // the door on the +z face: a panel, a vent and a handle
  g.add(box(W - 0.04, H - 0.04, 0.008, clay(0xc9ced4), { pos: [0, 0.03 + H / 2, D / 2 + 0.002] }))
  for (const y of [0.09, 0.11, 0.13]) g.add(bare(box(0.08, 0.008, 0.004, dark, { pos: [-0.02, y, D / 2 + 0.008] })))
  g.add(bare(box(0.012, 0.05, 0.008, dark, { pos: [W / 2 - 0.035, 0.03 + H / 2, D / 2 + 0.008] })))
  g.add(bare(box(0.02, 0.02, 0.006, paint(ACCENT), { pos: [-W / 2 + 0.04, 0.03 + H - 0.04, D / 2 + 0.008] })))
  return { group: g }
}

// A workbench: a thick top on four legs with a shelf, a vice at one end and a
// toolbox at the other.
export function bench() {
  const g = new Group()
  const L = 0.5
  const D = 0.22
  const Y = 0.24 // the top, where the tinker works
  g.add(box(L, 0.03, D, clay(0xb3bac2), { pos: [0, Y - 0.015, 0] }))
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(box(0.025, Y - 0.03, 0.025, steel, { pos: [x * (L / 2 - 0.03), (Y - 0.03) / 2, z * (D / 2 - 0.03)] }))
  g.add(box(L - 0.06, 0.015, D - 0.04, clay(0x9aa1aa), { pos: [0, 0.06, 0] })) // the shelf
  // the vice: a fixed jaw, a sliding jaw and the screw handle
  g.add(box(0.06, 0.05, 0.05, dark, { pos: [L / 2 - 0.06, Y + 0.025, D / 2 - 0.04] }))
  g.add(box(0.02, 0.05, 0.05, dark, { pos: [L / 2 - 0.06, Y + 0.025, D / 2 + 0.0] }))
  g.add(cyl(0.006, 0.006, 0.08, steel, { pos: [L / 2 - 0.06, Y + 0.02, D / 2 + 0.03], rot: [0, 0, Math.PI / 2] }, 6))
  // the toolbox: a box with a handle on its lid
  g.add(box(0.14, 0.06, 0.08, dark, { pos: [-L / 2 + 0.11, Y + 0.03, -0.02] }))
  g.add(box(0.08, 0.012, 0.012, steel, { pos: [-L / 2 + 0.11, Y + 0.07, -0.02] }))
  return { group: g }
}

/* ------------------------------------------------------------ the layout */

// In the Boeing item's own frame (its plinth's centre, nose toward +x). The plinth
// is 2.4 x 1.8; the aircraft parks at its centre. The runway runs along z behind
// the bay (at RUNWAY_X), its threshold at the south (+z) end; takeoffs head -z,
// up and away to the top right of the screen.
export const BAY = { w: 2.4, d: 1.8 }
export const RUNWAY_X = -2.2 // local x of the runway's centreline
export const RUNWAY_W = 1.0
export const RUNWAY_Z = [1.5, -5.6] // threshold (south) to far end (local z): short, it is airborne by about -1.2
const PUSH = 1.5 // straight back out of the bay
const ARC = 0.7 // then back round onto the runway, facing -z
const BACK_LEN = PUSH + (Math.PI / 2) * ARC
export const LINEUP = [RUNWAY_X, ARC] // where it stands on the runway, facing -z

// Equipment round the bay, local [x, z] and a turn about y
export const KIT = {
  racks: [[0.65, -1.4, 0], [1.05, -1.4, 0]],
  radar: [-0.5, -1.55],
  comms: [0.2, -1.6], // between the radar and the racks: clear of the line of sight to the lift-off
}
// where they stand, as plan boxes [x0, z0, x1, z1] (local), for the launch check
export const KIT_BOXES = [
  ...KIT.racks.map(([x, z]) => [x - 0.14, z - 0.13, x + 0.14, z + 0.13]),
  [KIT.radar[0] - 0.25, KIT.radar[1] - 0.25, KIT.radar[0] + 0.25, KIT.radar[1] + 0.25],
  [KIT.comms[0] - 0.11, KIT.comms[1] - 0.11, KIT.comms[0] + 0.11, KIT.comms[1] + 0.11],
]

/* ------------------------------------------------------------ the launch */

// Every LAUNCH_EVERY deliveries (ld.n % LAUNCH_EVERY === 0), the aircraft that
// just had its part fitted is pushed back out of the bay onto the runway, rolls,
// rotates, climbs and flies out of frame; a fresh airframe rises into the bay as
// it rolls. Times are seconds after the part goes in (ld.since).
export const LAUNCH_EVERY = 2
export const L = {
  back: 8.0, // pushback starts (after the delivery's hatch and rudder check)
  lined: 15.5, // lined up on the runway, facing -z
  roll: 16.5, // brakes off
  lift: 19.0, // rotates and lifts
  gone: 26.0, // out of frame
  fresh: 17.0, // the next airframe rises into the bay
  freshUp: 1.6,
}
const ACC = 0.6 // the takeoff roll's acceleration, units/s^2

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const ease = (x) => {
  x = clamp01(x)
  return x * x * (3 - 2 * x)
}

// The aircraft's pose s seconds after its part went in, in the item's frame:
// { x, y, z, yaw (about y; 0 = nose +x), pitch, on (false once it has gone) }
export function launchPose(s, out = {}) {
  out.on = true
  out.pitch = 0
  out.y = 0
  // the gear folds up once it is clear of the runway
  out.gear = s > L.lift ? ease(clamp01((s - L.lift - 0.7) / 1.4)) : 0
  if (s < L.back) {
    out.x = 0
    out.z = 0
    out.yaw = 0
    return out
  }
  if (s < L.lined) {
    // backed out on a smooth speed profile: straight, then round onto the runway
    const d = BACK_LEN * ease((s - L.back) / (L.lined - L.back))
    if (d < PUSH) {
      out.x = -d
      out.z = 0
      out.yaw = 0
    } else {
      const a = (d - PUSH) / ARC // the angle turned, 0..pi/2
      out.x = -PUSH - Math.sin(a) * ARC
      out.z = ARC - Math.cos(a) * ARC
      out.yaw = a // the nose swings from +x round to -z
    }
    // down off the plinth's lip (0.1) as it backs over the bay's back edge
    out.y = -0.1 * clamp01((-out.x - (BAY.w / 2 - 0.15)) / 0.3)
    return out
  }
  out.x = LINEUP[0]
  out.yaw = Math.PI / 2
  out.y = -0.1
  if (s < L.roll) {
    out.z = LINEUP[1]
    return out
  }
  const u = s - L.roll
  const run = 0.5 * ACC * u * u
  out.z = LINEUP[1] - run
  if (s > L.lift) {
    const c = s - L.lift
    out.y = -0.1 + 0.12 * c * c + 0.3 * c
    out.pitch = 0.22 * ease(c / 0.8)
  }
  out.on = s < L.gone
  return out
}

/* ------------------------------------------------------------ the runway */

// The painted runway and its taxi apron, in world terms: flat paint a shade under
// the floor like the lab road, a dashed centreline and threshold bars. noFrame:
// the overview frames the workshop, not the airfield's run-out.
export function runwayPieces(ox, oz) {
  const g = new Group()
  const surface = paint(0xd7dce2)
  const line = paint(0xf4f6f8)
  const [zs, ze] = RUNWAY_Z
  const len = zs - ze
  g.add(box(RUNWAY_W, 0.012, len, surface, { pos: [RUNWAY_X, 0.006, (zs + ze) / 2], shadow: false }))
  // the apron from the bay's back edge to the runway
  const ax0 = RUNWAY_X + RUNWAY_W / 2
  const ax1 = -BAY.w / 2 + 0.02
  g.add(box(ax1 - ax0, 0.012, 1.7, surface, { pos: [(ax0 + ax1) / 2, 0.006, 0.15], shadow: false }))
  // threshold bars across the south end, and the centreline dashes beyond them
  for (let i = -3; i <= 3; i++) if (i) g.add(box(0.07, 0.004, 0.32, line, { pos: [RUNWAY_X + i * 0.12, 0.014, zs - 0.22], shadow: false }))
  for (let z = zs - 0.75; z > ze + 0.4; z -= 0.6) g.add(box(0.04, 0.004, 0.32, line, { pos: [RUNWAY_X, 0.014, z], shadow: false }))
  // the lead-in line from the bay round onto the runway
  for (let x = -BAY.w / 2 - 0.15; x > ax0 + 0.1; x -= 0.3) g.add(box(0.16, 0.004, 0.035, line, { pos: [x, 0.014, 0], shadow: false }))
  g.position.set(ox, 0, oz)
  g.userData.noFrame = true
  return g
}
