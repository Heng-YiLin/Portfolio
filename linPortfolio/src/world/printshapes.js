// The 3D printer's prints: one shape per delivery, in turn a cone, a sphere, a
// lamp (base, stem, shade), a box and a small drone, each grown layer by layer. A shape is a
// profile, [r, y] points from the axis at the bed up its outside, turned round
// y; cut(h) is the shape printed up to height h: the profile clipped at h and
// capped flat there, which is where the nozzle is. The box is the same profile
// turned in four flat sides.
//
// MODEL SEAM: createPrint(material) -> { mesh, lines, show(shape, h) -> shown h, wallAt(shape, h, a), height(shape) }
//   mesh  the print, rebuilt only when its shape or height changes
//   lines its ink: the profile's creases and the fresh layer's rim, in a fixed
//         buffer (DynamicDrawUsage) that ink.js copies each frame
// printedGeometry(shape): a finished print's geometry, for the out-shelf's copies
//   wallAt the nozzle's distance from the axis at height h, heading a (round
//         the wall for the round ones, the square's sides for the box)
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, LineBasicMaterial, LineSegments, Mesh } from 'three'
import { INK, mesh as part } from './kit.js'

const ROUND = 16 // segments round a round print
const CREASE = Math.cos((35 * Math.PI) / 180) // the ink's crease angle

function sphereProfile(R, foot) {
  // a ball with its bottom sliced flat so it stands (and sticks to the bed)
  const c = R - foot // the centre's height
  const p = [[0, 0]]
  const a0 = Math.asin(-c / R)
  const N = 6
  for (let i = 0; i <= N; i++) {
    const a = a0 + ((Math.PI / 2 - a0) * i) / N
    p.push([i === N ? 0 : R * Math.cos(a), c + R * Math.sin(a)])
  }
  return p
}

// The drone, printed whole and then flown off the bed (items.js): a quadcopter
// the size of the couriers (drones.js), built of upright prisms, [outline, y0, y1],
// so it too can be cut off flat at any height. BODY stays put; each BLADE turns.
const ARM = 0.155 // centre to a motor, in x and in z
const slab = (w, d, x = 0, z = 0, a = 0) =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
    const px = (u * w) / 2
    const pz = (v * d) / 2
    return [x + px * Math.cos(a) - pz * Math.sin(a), z + px * Math.sin(a) + pz * Math.cos(a)]
  })
const MOTORS = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => [sx * ARM, sz * ARM])
const BLADE_Y = 0.145
const blade = (x, z, i) => [slab(0.23, 0.034, x, z, 0.5 + i * 0.9), BLADE_Y, BLADE_Y + 0.014]
const BODY = [
  ...[-1, 1].flatMap((s) => [
    [slab(0.24, 0.022, 0, s * 0.08), 0, 0.016], // the skids and their legs
    [slab(0.022, 0.022, -0.07, s * 0.08), 0.016, 0.06],
    [slab(0.022, 0.022, 0.07, s * 0.08), 0.016, 0.06],
    [slab(ARM * 2.83, 0.036, 0, 0, (s * Math.PI) / 4), 0.085, 0.112], // the arms
  ]),
  [slab(0.24, 0.19), 0.06, 0.13],
  [slab(0.14, 0.11, -0.01), 0.13, 0.16],
  ...MOTORS.map(([x, z]) => [slab(0.05, 0.05, x, z), 0.08, BLADE_Y]),
]
const DRONE_PRINT = [...BODY, ...MOTORS.map(([x, z], i) => blade(x, z, i))]

export const SHAPES = [
  { name: 'cone', profile: [[0, 0], [0.27, 0], [0, 0.5]] },
  { name: 'sphere', profile: sphereProfile(0.24, 0.03) },
  {
    name: 'lamp', // a foot, a stem, and a shade wider at the bottom
    profile: [[0, 0], [0.2, 0], [0.2, 0.04], [0.04, 0.04], [0.04, 0.3], [0.23, 0.3], [0.13, 0.5], [0, 0.5]],
  },
  { name: 'box', profile: [[0, 0], [0.28, 0], [0.28, 0.36], [0, 0.36]], sides: 4 },
  { name: 'drone', prisms: DRONE_PRINT, flies: true, wall: (h) => (h < 0.08 ? 0.12 : 0.25) },
]
for (const s of SHAPES) s.top = Math.max(...(s.prisms ? s.prisms.map(([, , y]) => y) : s.profile.map(([, y]) => y)))
// whether delivery n's print is the drone
export const flies = (n) => !!SHAPES[((n % SHAPES.length) + SHAPES.length) % SHAPES.length].flies

// prisms cut off at h, as flat-shaded triangles (no undersides: nobody sees them
// but a courier) and, with buf, as ink: both rims and every upright edge
function extrude(prisms, h) {
  const pos = []
  const nor = []
  for (const [o, y0, y1] of prisms) {
    const y = Math.min(y1, h)
    if (y <= y0) continue
    for (let i = 0; i < o.length; i++) {
      const [ax, az] = o[i]
      const [bx, bz] = o[(i + 1) % o.length]
      const l = Math.hypot(bx - ax, bz - az)
      const n = [(bz - az) / l, 0, -(bx - ax) / l]
      pos.push(ax, y0, az, bx, y, bz, bx, y0, bz, ax, y0, az, ax, y, az, bx, y, bz)
      for (let k = 0; k < 6; k++) nor.push(...n)
    }
    for (let i = 1; i < o.length - 1; i++) {
      pos.push(o[0][0], y, o[0][1], o[i + 1][0], y, o[i + 1][1], o[i][0], y, o[i][1])
      for (let k = 0; k < 3; k++) nor.push(0, 1, 0)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  return g
}
function prismLines(prisms, h, buf) {
  let k = 0
  for (const [o, y0, y1] of prisms) {
    const y = Math.min(y1, h)
    if (y <= y0) continue
    for (let i = 0; i < o.length; i++) {
      const [ax, az] = o[i]
      const [bx, bz] = o[(i + 1) % o.length]
      for (const v of [ax, y0, az, bx, y0, bz, ax, y, az, bx, y, bz, ax, y0, az, ax, y, az]) buf[k++] = v
    }
  }
  buf.fill(0, k)
}

// the finished drone in parts, to fly: the body, and a blade on each motor
export function printedDrone(material) {
  const group = new Group()
  group.userData.live = true
  group.userData.cast = true
  group.visible = false
  group.add(part(extrude(BODY, 1), material))
  const blades = MOTORS.map(([x, z], i) => {
    const r = new Group()
    r.userData.live = true
    r.position.set(x, 0, z)
    r.add(part(extrude([blade(0, 0, i)], 1), material))
    group.add(r)
    return r
  })
  return { group, spin: (a) => blades.forEach((r, i) => (r.rotation.y = a * (i === 0 || i === 3 ? 1 : -1))) }
}

// Its flight, s seconds after the delivery (the print is done at 7.2 s): the
// blades wind up, it climbs straight out through the open top of the printer's
// frame, turns to its heading and leaves to the right, over the lab road. Where it
// is, from the bed's middle; a pure function of s, so it can be sought.
export const T_SPIN = 8.0
const T_LIFT = 9.3
const T_GO = 11.6 // over the frame, away
const CLIMB = 2.45
const EXIT = Math.atan2(4.2, 12) // its heading: +x, a little to the back
const V = 2.3
const ACC = 1.1
const REACH = 13
export function printedFlight(s, out) {
  const step = (a, b) => {
    const k = Math.min(1, Math.max(0, (s - a) / (b - a)))
    return k * k * (3 - 2 * k)
  }
  const u = Math.max(0, s - T_GO)
  const t1 = V / ACC
  const d = u < t1 ? (ACC * u * u) / 2 : V * (u - t1 / 2)
  out.on = s >= T_SPIN && d < REACH
  out.away = u > 0
  out.x = Math.cos(EXIT) * d
  out.z = -Math.sin(EXIT) * d
  out.y = CLIMB * step(T_LIFT, T_GO) + (s > T_LIFT ? Math.sin((s - T_LIFT) * 2.3) * 0.012 : 0)
  out.yaw = EXIT * step(T_LIFT + 1, T_GO)
  out.pitch = -0.16 * step(T_GO - 0.2, T_GO + 1.2)
  // the blades' angle: wound up over the first second, then steady
  const w = Math.max(0, s - T_SPIN)
  out.spin = w < 1 ? 13 * w * w : 26 * w - 13
  return out
}

// the profile up to h, capped flat at h
function cut(profile, h) {
  const out = [profile[0]]
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]
    const [r1, y1] = profile[i]
    if (y1 <= h) {
      out.push([r1, y1])
      continue
    }
    if (y0 < h) out.push([r0 + ((r1 - r0) * (h - y0)) / (y1 - y0), h])
    break
  }
  const [r, y] = out[out.length - 1]
  if (r > 1e-6) out.push([0, y])
  return out
}

// the radius of the profile's outside at h
function rAt(profile, h) {
  let r = 0
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]
    const [r1, y1] = profile[i]
    if (y1 > y0 && h >= y0 && h <= y1) r = Math.max(r, r0 + ((r1 - r0) * (h - y0)) / (y1 - y0))
  }
  return r
}

// the profile's normal along each segment, in (r, y): out of the solid
const segNormals = (p) =>
  p.slice(1).map(([r1, y1], i) => {
    const [r0, y0] = p[i]
    const l = Math.hypot(r1 - r0, y1 - y0) || 1
    return [(y1 - y0) / l, -(r1 - r0) / l]
  })

// turn the profile into triangles: smooth round y (unless flat-sided), and
// smooth along the profile only where it bends less than the ink's crease
function revolve(p, sides) {
  const n = sides ?? ROUND
  const flat = !!sides
  const phase = flat ? Math.PI / 4 : 0
  const ns = segNormals(p)
  const pos = []
  const nor = []
  const at = (r, y, a) => [r * Math.cos(a), y, r * Math.sin(a)]
  // a vertex's profile normal: its segment's, or blended with the neighbour's
  const pn = (s, end) => {
    const o = end ? s + 1 : s - 1
    const [a, b] = ns[s]
    if (o < 0 || o >= ns.length) return [a, b]
    const [c, d] = ns[o]
    if (a * c + b * d < CREASE) return [a, b]
    const l = Math.hypot(a + c, b + d)
    return [(a + c) / l, (b + d) / l]
  }
  const nrm = ([nr, ny], a) => [nr * Math.cos(a), ny, nr * Math.sin(a)]
  for (let s = 0; s < ns.length; s++) {
    const [r0, y0] = p[s]
    const [r1, y1] = p[s + 1]
    if (Math.hypot(r1 - r0, y1 - y0) < 1e-6) continue
    const n0 = pn(s, false)
    const n1 = pn(s, true)
    for (let i = 0; i < n; i++) {
      const a0 = phase + (i / n) * Math.PI * 2
      const a1 = phase + ((i + 1) / n) * Math.PI * 2
      const am = (a0 + a1) / 2
      const A0 = at(r0, y0, a0)
      const A1 = at(r0, y0, a1)
      const B0 = at(r1, y1, a0)
      const B1 = at(r1, y1, a1)
      const NA0 = nrm(flat ? ns[s] : n0, flat ? am : a0)
      const NA1 = nrm(flat ? ns[s] : n0, flat ? am : a1)
      const NB0 = nrm(flat ? ns[s] : n1, flat ? am : a0)
      const NB1 = nrm(flat ? ns[s] : n1, flat ? am : a1)
      const tris = []
      if (r0 > 1e-6) tris.push([[A0, NA0], [A1, NA1], [B1, NB1]])
      if (r1 > 1e-6) tris.push([[A0, NA0], [B1, NB1], [B0, NB0]])
      for (const t of tris) {
        // wind each triangle to face along its normal
        const [[p0], [p1], [p2]] = t
        const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2]
        const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2]
        const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx
        const want = nrm(ns[s], am)
        if (cx * want[0] + cy * want[1] + cz * want[2] < 0) t.reverse()
        for (const [v, nv] of t) {
          pos.push(...v)
          nor.push(...nv)
        }
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  return g
}

// the most line vertices any shape needs: a ring at every profile point, and
// for the box an edge up each corner per segment
// one printed layer: the step the print grows by, and is rebuilt at
const LAYER = 0.01

const CAP = Math.max(DRONE_PRINT.length * 24, ...SHAPES.filter((s) => s.profile).map((s) => (s.profile.length + 1) * (s.sides ?? ROUND) * 2 + (s.profile.length + 1) * 4 * 2))

function inkLines(p, sides, buf) {
  const n = sides ?? ROUND
  const phase = sides ? Math.PI / 4 : 0
  const ns = segNormals(p)
  let k = 0
  const put = (x, y, z) => {
    buf[k++] = x
    buf[k++] = y
    buf[k++] = z
  }
  for (let j = 1; j < p.length; j++) {
    const [r, y] = p[j]
    if (r < 1e-6) continue
    // a crease where the profile bends past the ink's angle (the last point
    // before the cap is the fresh layer's rim, always a crease)
    const a = ns[j - 1]
    const b = ns[j]
    if (b && a[0] * b[0] + a[1] * b[1] >= CREASE) continue
    for (let i = 0; i < n; i++) {
      const a0 = phase + (i / n) * Math.PI * 2
      const a1 = phase + ((i + 1) / n) * Math.PI * 2
      put(r * Math.cos(a0), y, r * Math.sin(a0))
      put(r * Math.cos(a1), y, r * Math.sin(a1))
    }
  }
  if (sides) {
    // the box's corners: up each side segment that has width
    for (let j = 1; j < p.length; j++) {
      const [r0, y0] = p[j - 1]
      const [r1, y1] = p[j]
      if (r0 < 1e-6 || r1 < 1e-6 || y1 - y0 < 1e-6) continue
      for (let i = 0; i < sides; i++) {
        const a = phase + (i / sides) * Math.PI * 2
        put(r0 * Math.cos(a), y0, r0 * Math.sin(a))
        put(r1 * Math.cos(a), y1, r1 * Math.sin(a))
      }
    }
  }
  buf.fill(0, k)
}

// a finished print, whole: the out-shelf's static copies (items.js)
export const printedGeometry = (shape) => SHAPES[shape].prisms ? extrude(SHAPES[shape].prisms, SHAPES[shape].top) : revolve(cut(SHAPES[shape].profile, SHAPES[shape].top), SHAPES[shape].sides)

export function createPrint(material) {
  const mesh = new Mesh(new BufferGeometry(), material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.userData.keep = true
  mesh.userData.noEdges = true
  mesh.userData.rebuilt = true // kept out of the clay batches (batch.js): they'd freeze its first shape
  const buf = new Float32Array(CAP * 3)
  const lg = new BufferGeometry()
  lg.setAttribute('position', new BufferAttribute(buf, 3).setUsage(DynamicDrawUsage))
  // a stand-in ink until the printer's own is borrowed (adopt)
  const lines = new LineSegments(lg, new LineBasicMaterial({ color: INK, transparent: true, opacity: 0.7 }))
  lines.frustumCulled = false
  lines.raycast = () => {}
  let shown = ''
  return {
    mesh,
    lines,
    show(shape, h) {
      const s = SHAPES[shape]
      // whole layers only: the mesh and its ink are rebuilt when the print
      // crosses a LAYER step, not every frame (about 7-15 a second while printing)
      const hh = Math.min(s.top, Math.max(0.004, Math.floor(h / LAYER + 1e-6) * LAYER))
      const key = `${shape}|${hh.toFixed(4)}`
      if (key === shown) return hh
      shown = key
      mesh.geometry.dispose()
      if (s.prisms) {
        mesh.geometry = extrude(s.prisms, hh)
        prismLines(s.prisms, hh, buf)
      } else {
        const p = cut(s.profile, hh)
        mesh.geometry = revolve(p, s.sides)
        inkLines(p, s.sides, buf)
      }
      mesh.geometry.computeBoundingSphere()
      lg.attributes.position.needsUpdate = true
      return hh
    },
    height: (shape) => SHAPES[shape].top,
    wallAt(shape, h, a) {
      const s = SHAPES[shape]
      if (s.wall) return s.wall(h)
      const r = rAt(s.profile, Math.min(s.top, h))
      if (!s.sides) return r
      // the box: r is the corner's distance; along its sides it is nearer
      const half = r * Math.SQRT1_2
      return half / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))
    },
  }
}
