// The factory floor: one logistics story that runs on its own, readable from the
// overview.
//   1. A box truck reverses in to the dock on the right edge, rolls its door up, and
//      drives off again when it is empty. It comes back every CYCLE seconds.
//   2. Two workers carry its boxes onto the head of the main line. A check-in arch
//      scans each one (the one accent moment).
//   3. The main line runs round Henry's office, clear of it, with square belt bends at
//      the corners. Every station has a short spur off it, and a pusher at the
//      branch kicks that station's box onto its spur.
//   4. At the end of each spur a worker lifts the box off, opens it, loads the
//      part into the station, flattens the box and drops it in a returns cage.
//   5. A walker takes the mail from the truck to Henry's desk.
// Everything is a function of one clock: a box's place is pathPoint(path, (t - t0)
// * speed). No physics and no timers, so it never drifts out of step, and reduced
// motion can freeze it on a good frame.
//
// createFactory({ ink }) returns { parts, workers, live(t, still), setFocus(id) }.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  EdgesGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Euler,
  Group,
  InstancedMesh,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ACCENT, GLASS, LAMP, LAMP_SIZE, TAIL, box, clay, cyl, mesh, paint, rbox, textTexture, textured } from './kit.js'
import { flies, printedFlight } from './printshapes.js'
import { DRONE, approach, droneModel, flyBy, flySlot, hash } from './drones.js'
import { createTraffic, overlap } from './traffic.js'
import { createArrivals } from './arrivals.js'
import { layout } from './items.js'
import { LAUNCH_EVERY } from './airfield.js'
import { SIZE, createWorker, prop } from './workers.js'
import { FLAT, LIFTS, RAMP, SHOWN, UNDER_S, ZONE, rideAt, sinkAt } from './descent.js'

export const BELT = { w: 0.36, h: 0.24 } // tread width; tread top height
export const SPEED = 0.6 // belt speed, world units a second
const TILE = 0.12 // tread slat pitch
const R = 0.3 // corner radius on the main line

/* the timetable, in seconds within one truck cycle */
export const CYCLE = 32
// The truck drives in nose-first up the road at the right, braking to a stop past
// the bay (T_DRIVE), waits a moment, then backs round into the bay (T_BACK).
// The line's head is on the lab zone's edge (descent.js), 2.2 further out than the
// timetable was worked out for, so the truck comes and goes earlier by that ride and
// every box still reaches its station when it did.
const EARLY = (ZONE.x1 - 5.3) / SPEED
// Two more boxes a cycle go down to the projects' foundations (descent.js). They come
// off the truck first, so it is here earlier again by their two turns. The first goes to a
// project's lift, each in turn (well ahead of the project's own box), the second down the
// office's ramp.
const UNDER = ['blockchain', 'buddy', 'thesis', 'fitquest']
const DOWN = 2 // three, and it meets the last truck on its way out
const GAP = 1.04 // between boxes put on the line: fourteen a cycle for the lab (thirteen stations and the mail) all off before the door shuts
const T_DRIVE = 6.7 - EARLY - DOWN * GAP // in cycle time, as the rest
const T_PAUSE = 0.3 // stopped, changing from forward to reverse
const T_BACK = 3.3
const T_IN = T_DRIVE + T_PAUSE + T_BACK
const T_LEAVE = CYCLE - 6.7 - EARLY // pulls out forward and drives off, by the main road
const T_DOOR = 0.8
const T_OPEN = T_IN + T_DOOR + DOWN * GAP // the lab's boxes start; the ones for below go before it
const WALK = 1.0 // a carrier's trip from the truck to the line, each way: no longer than GAP, so each of the two is back for its next box
const UNPACK = 5.6
const HEAD = 0.1 // where on the line a box is set down
const PLINTH_TOP = 0.1 // an item's plinth (world.js): the garden's box and can are set down on it

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const ease = (x) => {
  x = clamp01(x)
  return x * x * (3 - 2 * x)
}
const easeOut = (x) => 1 - (1 - clamp01(x)) ** 3
const easeIn = (x) => clamp01(x) ** 3
const lerp = (a, b, k) => a + (b - a) * k
const mod = (a, n) => ((a % n) + n) % n
const yawOf = (dx, dz) => Math.atan2(dx, dz) // facing (dx, dz); 0 faces +z
const turnTo = (a, b, k) => a + (mod(b - a + Math.PI, Math.PI * 2) - Math.PI) * k

/* ------------------------------------------------------------ paths */

// A polyline in the floor plane with its right-angle corners rounded to radius r.
// at(s) gives the point and heading at distance s; total is its length.
export function polyPath(pts, r = 0) {
  const segs = []
  const dir = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  }
  let start = pts[0]
  for (let i = 1; i < pts.length; i++) {
    const v = pts[i]
    const d1 = dir(pts[i - 1], v)
    if (i < pts.length - 1 && r > 0) {
      const d2 = dir(v, pts[i + 1])
      const A = [v[0] - d1[0] * r, v[1] - d1[1] * r]
      const B = [v[0] + d2[0] * r, v[1] + d2[1] * r]
      const C = [A[0] + d2[0] * r, A[1] + d2[1] * r]
      segs.push({ kind: 'line', a: start, b: A })
      segs.push({ kind: 'arc', A, B, C })
      start = B
    } else {
      segs.push({ kind: 'line', a: start, b: v })
      start = v // without this, a path with square corners ran every leg from its first point
    }
  }
  let s = 0
  for (const g of segs) {
    g.len = g.kind === 'line' ? Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]) : (Math.PI / 2) * r
    g.s0 = s
    s += g.len
  }
  const total = s
  function at(s, out = { x: 0, z: 0, dx: 1, dz: 0 }) {
    s = Math.min(total, Math.max(0, s))
    const g = segs.find((q) => s <= q.s0 + q.len) ?? segs[segs.length - 1]
    const u = s - g.s0
    if (g.kind === 'line') {
      const k = g.len ? u / g.len : 0
      out.dx = (g.b[0] - g.a[0]) / (g.len || 1)
      out.dz = (g.b[1] - g.a[1]) / (g.len || 1)
      out.x = lerp(g.a[0], g.b[0], k)
      out.z = lerp(g.a[1], g.b[1], k)
    } else {
      const phi = u / r
      const ax = g.A[0] - g.C[0]
      const az = g.A[1] - g.C[1]
      const bx = g.B[0] - g.C[0]
      const bz = g.B[1] - g.C[1]
      out.x = g.C[0] + ax * Math.cos(phi) + bx * Math.sin(phi)
      out.z = g.C[1] + az * Math.cos(phi) + bz * Math.sin(phi)
      out.dx = (-ax * Math.sin(phi) + bx * Math.cos(phi)) / r
      out.dz = (-az * Math.sin(phi) + bz * Math.cos(phi)) / r
    }
    return out
  }
  // distance along the path of the point on a straight nearest (x, z)
  function sAt(x, z) {
    let best = 0
    let bestD = Infinity
    for (const g of segs) {
      if (g.kind !== 'line' || !g.len) continue
      const k = clamp01(((x - g.a[0]) * (g.b[0] - g.a[0]) + (z - g.a[1]) * (g.b[1] - g.a[1])) / g.len ** 2)
      const d = Math.hypot(lerp(g.a[0], g.b[0], k) - x, lerp(g.a[1], g.b[1], k) - z)
      if (d < bestD) {
        bestD = d
        best = g.s0 + k * g.len
      }
    }
    return best
  }
  return { segs, total, at, sAt }
}

/* ------------------------------------------------------------ belts */

function treadTexture() {
  const tex = textTexture(32, 32, (ctx, w, h) => {
    ctx.fillStyle = '#9aa2ab'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#7f8892'
    ctx.fillRect(0, 0, 6, h) // the gap between two slats
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fillRect(7, 0, 2, h)
  })
  tex.wrapS = tex.wrapT = RepeatWrapping
  return tex
}

const rail = clay(0x9aa2ab)
const under = clay(0x8c949e)
const leg = clay(0x6f7780)
const trim = clay(0x2f343b) // the dark strip along every rail
const frameMat = clay(0x7a828c)
const bodyMat = clay(0xa9b0b8)
const darkMat = clay(0x3b4148)

// every belt shares one tread texture; the frame loop scrolls it
const tread = treadTexture()
const treadMat = textured(tread)
// the slats, run units along: the lab's clock sets them, and a floor below that moves its own line (below/floor.js)
export const scrollTread = (run) => (tread.offset.x = -mod(run / TILE, 1))

// no ink on a part whose outline another already draws (the dark trim on a rail's
// top) or that sits hidden under the belt (its bed, the legs' crossbars): at the
// overview those lines only thicken the belt loop into grey noise
const bare = (m) => {
  m.userData.noEdges = true
  return m
}

// One straight belt along local +x, centred on the origin, standing on the floor.
// `gaps` ({ side: -1 | 1, from, to } in local x) leave the rail and its trim open on
// that side where a spur or a pad joins, so a pushed box crosses no wall.
export function belt(len, { endA = true, endB = true, gaps = [], legs = true } = {}) {
  const g = new Group()
  const { w, h } = BELT
  const pg = new PlaneGeometry(len, w)
  const uv = pg.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / TILE)) // one slat per TILE at any length
  const top = mesh(pg, treadMat, { pos: [0, h, 0], rot: [-Math.PI / 2, 0, 0], shadow: false })
  top.userData.noEdges = true
  g.add(top)
  g.add(bare(box(len, 0.06, w, under, { pos: [0, h - 0.045, 0] })))
  for (const s of [-1, 1]) {
    for (const [x0, x1] of railRuns(len, gaps.filter((q) => q.side === s))) {
      const l = x1 - x0
      const x = (x0 + x1) / 2
      g.add(box(l, 0.09, 0.035, rail, { pos: [x, h - 0.02, s * (w / 2 + 0.0175)] }))
      g.add(bare(box(l, 0.012, 0.037, trim, { pos: [x, h + 0.031, s * (w / 2 + 0.0175)], shadow: false }))) // the rail under it casts its shadow
    }
  }
  if (endA) g.add(cyl(0.055, 0.055, w + 0.02, under, { pos: [-len / 2, h - 0.04, 0], rot: [Math.PI / 2, 0, 0] }, 14))
  if (endB) g.add(cyl(0.055, 0.055, w + 0.02, under, { pos: [len / 2, h - 0.04, 0], rot: [Math.PI / 2, 0, 0] }, 14))
  if (!legs) return g
  const n = Math.max(2, Math.round(len / 0.8) + 1)
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + 0.08 + ((len - 0.16) * i) / (n - 1)
    for (const s of [-1, 1]) g.add(box(0.035, h - 0.07, 0.035, leg, { pos: [x, (h - 0.07) / 2, s * (w / 2 + 0.01)] }))
    g.add(bare(box(0.035, 0.03, w, leg, { pos: [x, 0.07, 0] })))
  }
  return g
}

// the stretches of [-len/2, len/2] left between the gaps; none shorter than 0.04,
// which would only draw as a stray block of ink
const RUN_MIN = 0.04
const RAIL_T = 0.035 // a rail's thickness
function railRuns(len, gaps) {
  const runs = []
  let x = -len / 2
  for (const q of [...gaps].sort((a, b) => a.from - b.from)) {
    if (Math.min(q.from, len / 2) - x >= RUN_MIN) runs.push([x, Math.min(q.from, len / 2)])
    x = Math.max(x, q.to)
  }
  if (len / 2 - x >= RUN_MIN) runs.push([x, len / 2])
  return runs
}

// a group built along +x, placed at (x, z) running along (dx, dz)
export const along = (o, x, z, dx, dz) => {
  o.position.set(x, 0, z)
  o.rotation.y = Math.atan2(-dz, dx)
  return o
}

export function beltBetween(a, b, opts) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  return along(belt(len, opts), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[0] - a[0]) / len, (b[1] - a[1]) / len)
}

// A 90 deg belt bend round centre C (local origin), the same width, tread, rails and
// legs as a straight run, in a square housing. `a0`/`a1` are the angles from C to
// the bend's ends A and B, `P` the corner of the square (the path's corner point).
// All static, so it merges with the straights; the tread scrolls with theirs.
// 15 deg facets on every bend, main line and spurs: below the 35 deg edge threshold,
// so arcs draw clean, at half the triangles of 7.5 deg
const SEG = 6
function arcPts(r, a0, a1) {
  const out = []
  for (let i = 0; i <= SEG; i++) {
    const a = a0 + ((a1 - a0) * i) / SEG
    out.push([Math.cos(a) * r, Math.sin(a) * r])
  }
  return out
}
// a flat outline in (x, z), extruded up from y0 by h
function slab(outline, y0, h, mat) {
  const shape = new Shape(outline.map(([x, z]) => new Vector2(x, -z)))
  const geo = new ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 1 })
  geo.rotateX(-Math.PI / 2).translate(0, y0, 0)
  return mesh(geo, mat)
}
const sector = (r1, r2, a0, a1, y0, h, mat) => slab([...arcPts(r2, a0, a1), ...arcPts(r1, a1, a0)], y0, h, mat)
function bendTread(r, a0, a1, y) {
  const { w } = BELT
  const pos = []
  const uv = []
  for (let i = 0; i <= SEG; i++) {
    const a = a0 + ((a1 - a0) * i) / SEG
    const u = (Math.abs(a - a0) * r) / TILE // slats along the centre line, as on a straight
    for (const [k, rr] of [[0, r - w / 2], [1, r + w / 2]]) {
      pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr)
      uv.push(u, k)
    }
  }
  const idx = []
  for (let i = 0; i < SEG; i++) {
    const p = i * 2
    idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  if (geo.attributes.normal.getY(0) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
    geo.setIndex(idx)
    geo.computeVertexNormals()
  }
  const top = mesh(geo, treadMat, { shadow: false })
  top.userData.noEdges = true
  return top
}
export function bend(r, a0, a1, P) {
  const g = new Group()
  const { w, h } = BELT
  const ri = r - w / 2
  const ro = r + w / 2
  const rw = 0.035
  g.add(bendTread(r, a0, a1, h))
  g.add(bare(sector(ri, ro, a0, a1, h - 0.075, 0.06, under)))
  // inner rail on its arc; the outer rail is a housing that squares the corner off
  g.add(sector(ri - rw, ri, a0, a1, h - 0.065, 0.09, rail))
  g.add(bare(sector(ri - rw - 0.001, ri + 0.001, a0, a1, h + 0.025, 0.012, trim)))
  const ua = [Math.cos(a0), Math.sin(a0)] // C to A, A to the outside
  const ub = [Math.cos(a1), Math.sin(a1)]
  const Ao = [ua[0] * (ro + rw), ua[1] * (ro + rw)]
  const Bo = [ub[0] * (ro + rw), ub[1] * (ro + rw)]
  const Q = [P[0] + (ua[0] + ub[0]) * (w / 2 + rw), P[1] + (ua[1] + ub[1]) * (w / 2 + rw)] // the square's outer corner
  const housing = [Ao, Q, Bo, ...arcPts(ro, a1, a0)]
  g.add(slab(housing, h - 0.065, 0.09, rail))
  g.add(bare(slab(housing, h + 0.025, 0.012, trim)))
  // legs at the outer corners and a crossbar along each outer edge, as on a straight
  const lh = h - 0.07
  for (const [x, z] of [Ao, Q, Bo]) g.add(box(0.035, lh, 0.035, leg, { pos: [x * 0.97, lh / 2, z * 0.97] }))
  g.add(box(0.035, lh, 0.035, leg, { pos: [Math.cos((a0 + a1) / 2) * ri * 0.9, lh / 2, Math.sin((a0 + a1) / 2) * ri * 0.9] }))
  for (const E of [Ao, Bo]) {
    const len = Math.hypot(Q[0] - E[0], Q[1] - E[1])
    const bar = box(len, 0.03, 0.035, leg, { pos: [(Q[0] + E[0]) / 2 * 0.97, 0.07, (Q[1] + E[1]) / 2 * 0.97] })
    bar.rotation.y = Math.atan2(-(Q[1] - E[1]), Q[0] - E[0])
    g.add(bare(bar))
  }
  return g
}

/* ------------------------------------------------------------ batches */

const coloured = (geo, mat) => {
  const g = geo.index ? geo.toNonIndexed() : geo
  const n = g.attributes.position.count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) col.set([mat.color.r, mat.color.g, mat.color.b], i * 3)
  g.setAttribute('color', new BufferAttribute(col, 3))
  if (g.attributes.uv) g.deleteAttribute('uv')
  return g
}
const vcMat = paint(0xffffff, { vertexColors: true })

// Many copies of one small mesh, moved every frame: an InstancedMesh for the faces
// and one shared line buffer for their ink edges, so any number of boxes costs two
// draw calls (plus their shadows). Between begin() and end(), put() places copy i
// with a world matrix; copies not placed are hidden.
function batch(geo, mat, n, ink) {
  const im = new InstancedMesh(geo, mat, n)
  im.castShadow = true
  im.receiveShadow = true
  im.frustumCulled = false
  im.userData.noEdges = true
  im.raycast = () => {}
  const g = new Group()
  g.userData.live = true
  g.add(im)
  const tpl = new EdgesGeometry(geo, 35).attributes.position.array
  const buf = new Float32Array(tpl.length * n)
  const lg = new BufferGeometry()
  lg.setAttribute('position', new BufferAttribute(buf, 3).setUsage(DynamicDrawUsage))
  const lines = new LineSegments(lg, ink)
  lines.frustumCulled = false
  lines.raycast = () => {}
  g.add(lines)
  const zero = new Matrix4().makeScale(0, 0, 0)
  const used = new Uint8Array(n)
  return {
    group: g,
    im,
    put(i, m) {
      used[i] = 1
      im.setMatrixAt(i, m)
      const o = i * tpl.length
      const e = m.elements
      for (let k = 0; k < tpl.length; k += 3) {
        const x = tpl[k]
        const y = tpl[k + 1]
        const z = tpl[k + 2]
        buf[o + k] = e[0] * x + e[4] * y + e[8] * z + e[12]
        buf[o + k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
        buf[o + k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
      }
    },
    begin() {
      used.fill(0)
    },
    end() {
      let top = 0 // draw no further than the last slot in use: a spare one still costs its triangles
      for (let i = 0; i < n; i++) {
        if (used[i]) {
          top = i + 1
          continue
        }
        im.setMatrixAt(i, zero)
        buf.fill(0, i * tpl.length, (i + 1) * tpl.length)
      }
      im.count = top
      im.instanceMatrix.needsUpdate = true
      lg.attributes.position.needsUpdate = true
    },
  }
}

const M = new Matrix4()
const Q = new Quaternion()
const E = new Euler()
const P = new Vector3()
const S = new Vector3(1, 1, 1)
const place = (x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1, pitch = 0, roll = 0) =>
  M.compose(P.set(x, y, z), Q.setFromEuler(E.set(pitch, yaw, roll, 'YXZ')), S.set(sx, sy, sz))

/* ------------------------------------------------------------ the goods */

const BOX = { w: 0.26, h: 0.2, d: 0.24 }
const parcelMat = paint(0xc9b48f) // crates are one of the few real colours (CLAUDE.md)
const parcelGeo = (tapeColour) =>
  mergeGeometries([
    coloured(new BoxGeometry(BOX.w, BOX.h, BOX.d).translate(0, BOX.h / 2, 0), parcelMat),
    coloured(new BoxGeometry(0.06, 0.006, BOX.d + 0.004).translate(0, BOX.h + 0.002, 0), tapeColour),
  ])
const flapGeo = new BoxGeometry(BOX.w, 0.008, BOX.d / 2).translate(0, 0, BOX.d / 4) // hinged on its z = 0 edge
// a truck wheel, its axle along z: a tyre, a hub, and one lug so it can be seen to roll
function wheelGeo() {
  const tyre = new CylinderGeometry(WHEEL_R, WHEEL_R, 0.1, 18).rotateX(Math.PI / 2)
  const hub = new CylinderGeometry(0.065, 0.065, 0.104, 12).rotateX(Math.PI / 2)
  const lug = new BoxGeometry(0.026, 0.026, 0.108).translate(0, 0.04, 0)
  return mergeGeometries([coloured(tyre, paint(0x262b31)), coloured(hub, paint(0x8c949e)), coloured(lug, paint(0x2f343b))])
}

// An opened box: the same walls with no top, lined with a darker inside so it reads
// as open. Drawn in place of the sealed parcel as soon as its flaps start to lift.
function openBoxGeo() {
  const noTop = (g) => {
    // BoxGeometry's faces come in groups +x, -x, +y, -y, +z, -z: drop the +y one
    const top = g.groups[2]
    const idx = [...g.index.array]
    idx.splice(top.start, top.count)
    g.setIndex(idx)
    g.clearGroups()
    return g
  }
  const outer = noTop(new BoxGeometry(BOX.w, BOX.h, BOX.d).translate(0, BOX.h / 2, 0))
  const t = 0.012 // wall thickness
  const inner = noTop(new BoxGeometry(BOX.w - 2 * t, BOX.h - t, BOX.d - 2 * t).translate(0, (BOX.h + t) / 2, 0))
  // turn the liner inside out, so its faces are seen from within the box
  const ii = inner.index.array
  for (let i = 0; i < ii.length; i += 3) [ii[i + 1], ii[i + 2]] = [ii[i + 2], ii[i + 1]]
  const nn = inner.attributes.normal
  for (let i = 0; i < nn.count; i++) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i))
  // and a rim across the wall tops
  const rim = []
  for (const [w, d, x, z] of [[BOX.w, t, 0, (BOX.d - t) / 2], [BOX.w, t, 0, -(BOX.d - t) / 2], [t, BOX.d, (BOX.w - t) / 2, 0], [t, BOX.d, -(BOX.w - t) / 2, 0]])
    rim.push(coloured(new BoxGeometry(w, 0.002, d).translate(x, BOX.h, z), parcelMat))
  return mergeGeometries([coloured(outer, parcelMat), coloured(inner, paint(0x7d6a50)), ...rim])
}
const flatGeo = new BoxGeometry(BOX.w * 1.4, 0.02, BOX.d * 1.1).translate(0, 0.01, 0)

// what each station is sent; sizes are the part's x, y, z
const PARTS = {
  blade: { kind: 'block', s: [0.3, 0.05, 0.2] }, // a server blade
  spool: { kind: 'round', s: [0.12, 0.07, 0.12] }, // filament
  card: { kind: 'block', s: [0.2, 0.14, 0.012] }, // a card to pin up
  plate: { kind: 'round', s: [0.17, 0.035, 0.17] }, // a weight plate
  battery: { kind: 'block', s: [0.12, 0.07, 0.06] },
  cartridge: { kind: 'block', s: [0.16, 0.1, 0.03] },
  panel: { kind: 'block', s: [0.22, 0.3, 0.02] }, // a screen panel
  coin: { kind: 'round', s: [0.1, 0.03, 0.1] }, // a coin segment
  avionics: { kind: 'block', s: [0.16, 0.08, 0.12] }, // a unit for the jet
  pot: { kind: 'round', s: [0.038, 0.045, 0.038] }, // a seedling in its pot, for the garden's bed
}

/* ------------------------------------------------------------ machines */

// a check-in arch the boxes pass through; its light curtain flares as one does
function scanner() {
  const g = new Group()
  const zs = BELT.w / 2 + 0.1
  for (const s of [-1, 1]) g.add(box(0.08, 0.78, 0.08, frameMat, { pos: [0, 0.39, s * zs] }))
  g.add(box(0.12, 0.1, zs * 2 + 0.1, bodyMat, { pos: [0, 0.82, 0] }))
  const lamp = box(0.06, 0.03, zs * 2 - 0.08, paint(ACCENT), { pos: [0, 0.76, 0] })
  lamp.userData.noEdges = true
  g.add(lamp)
  const beamMat = new MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, side: DoubleSide, depthWrite: false })
  const beam = mesh(new PlaneGeometry(zs * 2 - 0.08, 0.5), beamMat, { pos: [0, 0.5, 0], rot: [0, Math.PI / 2, 0], shadow: false })
  beam.userData.noEdges = true
  beam.userData.keep = true
  g.add(beam)
  return { group: g, set: (k) => (beamMat.opacity = k * 0.45) }
}

// the pusher at a branch: a housing beside the main line, opposite the spur
export function pusherHousing() {
  const g = new Group()
  g.add(rbox(0.3, 0.16, 0.14, 0.02, bodyMat, { pos: [0, BELT.h + 0.04, -0.02] }))
  g.add(box(0.05, BELT.h - 0.04, 0.05, leg, { pos: [0, (BELT.h - 0.04) / 2, -0.02] }))
  g.add(box(0.18, 0.02, 0.012, trim, { pos: [0, BELT.h + 0.06, -0.095] }))
  return g
}
// its paddle: a plate, built facing +z (the push direction), on a round rod
// (`rodTo`) that runs from the housing's middle to the plate's back at any reach, so
// it never shows behind the housing
const paddleGeo = coloured(new BoxGeometry(0.26, 0.12, 0.03), darkMat)
// a lift's table: its top at y 0, on a post that goes down with it
const tableGeo = mergeGeometries([
  coloured(new BoxGeometry(0.31, 0.04, 0.31).translate(0, -0.02, 0), clay(0x9aa2ab)),
  coloured(new BoxGeometry(0.1, 0.5, 0.1).translate(0, -0.29, 0), darkMat),
])
const rodTo = (x, z, dx, dz, r) => place(x, BELT.h + 0.08, z, yawOf(dx, dz), 0.015, r - 0.015, 0.015, Math.PI / 2)

export function bumper() {
  const g = new Group()
  g.add(box(0.06, 0.12, BELT.w + 0.08, darkMat, { pos: [0, BELT.h + 0.04, 0] }))
  return g
}

// a returns cage for flattened boxes
export function returnsCage() {
  const g = new Group()
  g.add(box(0.46, 0.03, 0.36, frameMat, { pos: [0, 0.015, 0] }))
  for (const [x, z] of [[-0.21, -0.16], [0.21, -0.16], [-0.21, 0.16], [0.21, 0.16]]) g.add(box(0.025, 0.3, 0.025, leg, { pos: [x, 0.15, z] }))
  g.add(box(0.46, 0.02, 0.02, leg, { pos: [0, 0.29, -0.16] }))
  return g
}

/* ------------------------------------------------------------ the truck */

const TRUCK = { len: 1.6, w: 0.86, bed: 1.08 }
function truck() {
  const g = new Group() // built along +x with the cab at +x and the rear door at -x
  g.userData.live = true
  const { len, w, bed } = TRUCK
  g.userData.beam = { front: len / 2, width: w } // its headlamps at night (night.js)
  const shell = clay(0xc2c8cf)
  const rear = -len / 2
  g.add(box(len - 0.1, 0.08, w - 0.16, darkMat, { pos: [0, 0.2, 0] }))
  // the wheels are drawn by a batch in createFactory, so they can steer and roll
  // the box body, open at the rear, with a floor
  const H = 0.82
  const y0 = 0.26
  g.add(box(bed, 0.04, w, frameMat, { pos: [rear + bed / 2, y0 + 0.02, 0] }))
  for (const s of [-1, 1]) g.add(box(bed, H, 0.04, shell, { pos: [rear + bed / 2, y0 + H / 2, s * (w / 2 - 0.02)] }))
  g.add(box(bed, 0.04, w, shell, { pos: [rear + bed / 2, y0 + H, 0] }))
  g.add(box(0.04, H, w, shell, { pos: [rear + bed - 0.02, y0 + H / 2, 0] }))
  for (const s of [-1, 1]) g.add(box(0.04, H + 0.04, 0.05, frameMat, { pos: [rear + 0.02, y0 + H / 2, s * (w / 2 - 0.025)] }))
  g.add(box(bed - 0.2, 0.05, 0.012, trim, { pos: [rear + bed / 2, y0 + 0.25, w / 2 + 0.006] }))
  g.add(box(bed - 0.2, 0.05, 0.012, trim, { pos: [rear + bed / 2, y0 + 0.25, -w / 2 - 0.006] }))
  // under the box: a low side skirt between the axles, an underrun bar at the back and the rear lamps either side of it
  for (const sd of [-1, 1]) {
    g.add(box(0.26, 0.09, 0.02, frameMat, { pos: [0.11, 0.2, sd * (w / 2 - 0.04)] }))
    const tl = box(0.014, LAMP_SIZE[0], LAMP_SIZE[1], paint(TAIL), { pos: [rear - 0.007, y0 + 0.07, sd * (w / 2 - 0.1)] })
    tl.userData.noEdges = true
    g.add(tl)
  }
  g.add(box(0.04, 0.04, w - 0.12, darkMat, { pos: [rear + 0.04, 0.15, 0] }))
  // the cab: narrower than the box, with a gap before it; a dark windscreen and
  // side windows, a grille, a bumper, two pale headlamps and wing mirrors on short
  // arms (the mirrors stay inside the box's width, so the footprint holds). Bold
  // parts only: anything that reads only in a close-up is left out
  const gap = 0.07
  const cl = len - bed - gap
  const front = len / 2
  const cx = front - cl / 2
  const cw = w - 0.14
  const cabMat = clay(0xa9b0b8)
  const glass = paint(GLASS)
  const bare = (m) => ((m.userData.noEdges = true), m)
  g.add(rbox(cl, 0.72, cw, 0.05, cabMat, { pos: [cx, y0 + 0.36, 0] }))
  g.add(rbox(cl - 0.08, 0.06, cw - 0.06, 0.02, cabMat, { pos: [cx - 0.03, y0 + 0.75, 0] })) // the roof cap
  g.add(bare(box(0.012, 0.22, cw - 0.1, glass, { pos: [front + 0.006, y0 + 0.5, 0] })))
  for (const sd of [-1, 1]) g.add(bare(box(cl - 0.12, 0.2, 0.012, glass, { pos: [cx + 0.03, y0 + 0.5, sd * (cw / 2 + 0.006)] })))
  g.add(box(0.014, 0.1, cw - 0.24, darkMat, { pos: [front + 0.007, y0 + 0.2, 0] })) // the grille
  for (const sd of [-1, 1]) g.add(bare(box(0.014, LAMP_SIZE[0], LAMP_SIZE[1], paint(LAMP), { pos: [front + 0.007, y0 + 0.2, sd * (cw / 2 - 0.07)] })))
  g.add(box(0.05, 0.07, cw + 0.02, darkMat, { pos: [front - 0.022, y0 + 0.04, 0] })) // the bumper
  for (const sd of [-1, 1]) {
    const z = sd * (cw / 2)
    g.add(box(0.016, 0.016, 0.05, darkMat, { pos: [front - 0.05, y0 + 0.58, z + sd * 0.025] }))
    g.add(box(0.03, 0.12, 0.014, darkMat, { pos: [front - 0.05, y0 + 0.54, sd * (w / 2 - 0.01)] }))
  }
  // the roll-up door: a live panel that slides up into the roof
  const door = new Group()
  door.userData.live = true
  door.add(box(0.03, H - 0.04, w - 0.1, clay(0xb3bac2)))
  for (let i = 1; i < 5; i++) door.add(box(0.034, 0.008, w - 0.12, frameMat, { pos: [0, -H / 2 + (i * H) / 5, 0] }))
  door.position.set(rear + 0.02, y0 + H / 2, 0)
  g.add(door)
  return { group: g, door, H, y0 }
}

/* ------------------------------------------------------------ the truck's driving */

// A kinematic bicycle model, precomputed. The reference point is the midpoint of
// the rear (tandem) axles; it moves along a path whose curvature k ramps in and out
// linearly (clothoids, so the steering turns smoothly), and the body's heading is
// always that path's tangent, reversed when backing. The front wheels steer by
// delta = atan(WB k) (negated in reverse), never past ~35 deg. Each leg is
// integrated once into a table of s -> x, z, phi, k and sampled by distance; the
// distance comes from t, so any moment (seek, STILL_T) is drawable.
const WHEEL_R = 0.13
const AXLES = [-0.52, -0.2, 0.55] // wheel axle positions along the truck, local x
const AXLE_R = (AXLES[0] + AXLES[1]) / 2 // the rear axles' midpoint, local x
const WB = AXLES[2] - AXLE_R // wheelbase
const K_TURN = 1 / 1.55 // the tightest curvature: delta = atan(WB / 1.55), about 30 deg
const K_RAMP = 0.9 // length over which curvature winds in or out
const TURN_ARC = Math.PI / 2 / K_TURN - K_RAMP // arc held at K_TURN, for a 90 deg turn
const DS = 0.004

// one 90 deg turn of the given sign: curvature as a function of distance
const turn90 = (sign) => ({
  len: 2 * K_RAMP + TURN_ARC,
  k: (s) => sign * K_TURN * Math.min(1, s / K_RAMP, (2 * K_RAMP + TURN_ARC - s) / K_RAMP),
})
const straight = (len) => ({ len, k: () => 0 })
// a lane change: over len, a sideways step of d (+ to the right), heading the same
// at both ends; the curvature is one sine wave, so the wheel turns smoothly
const sidestep = (len, d) => ({ len, k: (s) => ((2 * Math.PI * d) / (len * len)) * Math.sin((2 * Math.PI * s) / len) })

// integrate a leg of pieces from a start pose into a table
function integrate(x, z, phi, pieces) {
  const T = { s: [0], x: [x], z: [z], phi: [phi], k: [pieces[0]?.k(0) ?? 0] }
  let s = 0
  for (const pc of pieces) {
    for (let u = 0; u < pc.len - 1e-9; ) {
      const d = Math.min(DS, pc.len - u)
      const k0 = pc.k(u)
      const k1 = pc.k(u + d)
      const pm = phi + (k0 * d) / 2 // midpoint heading
      x += Math.cos(pm) * d
      z += Math.sin(pm) * d
      phi += ((k0 + k1) / 2) * d
      u += d
      s += d
      T.s.push(s)
      T.x.push(x)
      T.z.push(z)
      T.phi.push(phi)
      T.k.push(k1)
    }
  }
  T.total = s
  return T
}
function sampleLeg(T, s, out) {
  const n = T.s.length - 1
  const f = Math.max(0, Math.min(n, (s / T.total) * n))
  const i = Math.min(n - 1, Math.floor(f))
  const u = f - i
  out.x = T.x[i] + (T.x[i + 1] - T.x[i]) * u
  out.z = T.z[i] + (T.z[i + 1] - T.z[i]) * u
  out.phi = T.phi[i] + (T.phi[i + 1] - T.phi[i]) * u
  out.k = T.k[i] + (T.k[i + 1] - T.k[i]) * u
  return out
}
// where one 90 deg turn ends, from the origin heading +x: [along, across]
const TURN_END = (() => {
  const t = integrate(0, 0, 0, [turn90(1)])
  return [t.x[t.x.length - 1], t.z[t.z.length - 1]]
})()

/* ------------------------------------------------------------ the road */

// A solid road up the right edge and a spur off it to the bay, meeting as a
// T-junction: rounded kerb returns at both corners, centre dashes that stop at the
// junction's mouth and a give-way line across the spur. At its other end it meets
// the main road, a through road across the bottom of the world (MAIN_Z), in a
// second T-junction with wider returns (KERB_M) for the truck's turns and a
// dashed give-way line. All in plan (x, z).
const ROAD_W = 2.4 // two lanes, so the truck coming in can pass the one going out
const LAB_LANE = 0.6 // a lane's centre, off the centre line
const SPUR_W = 2.0 // wide enough for the reverse in from the near lane
const KERB_R = 0.5 // the corner returns
const KERB_M = 1.1 // the returns where the lab road meets the main road
export const MAIN_Z = 8.5 // the main road's centre line
export const MAIN_W = 2.0 // two lanes; traffic keeps left
export const LANE = MAIN_W / 4 // a lane's centre, off the centre line
const MAIN_END = 60 // the main road runs on past any view either way
const KERB = { w: 0.06, h: 0.035 }
// the car park's front (z), back (x), its corners' radii and the gap in its front kerb
export const CAR_PARK = { zP: -0.3, x0: 9.08, rS: 0.15, rN: 0.12, gap: [9.3, 9.95] }
const GATE_POST = ROAD_W / 2 + 0.1 // the barrier posts, either side of the centre line
const roadEdges = (z0) => {
  const xw = ROAD_X - ROAD_W / 2
  const xe = ROAD_X + ROAD_W / 2
  const zA = DOCK.z - SPUR_W / 2
  const zB = DOCK.z + SPUR_W / 2
  const arc = (cx, cz, a0, a1, r = KERB_R) => {
    const out = []
    for (let i = 0; i <= 12; i++) {
      const a = a0 + ((a1 - a0) * i) / 12
      out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r])
    }
    return out
  }
  const xBay = DOCK.x - 0.05
  const zN = MAIN_Z - MAIN_W / 2 // the main road's near (north) and far edges
  const zS = MAIN_Z + MAIN_W / 2
  const arcM = (cx, cz, a0, a1) => arc(cx, cz, a0, a1).map(([x, z]) => [cx + (x - cx) * (KERB_M / KERB_R), cz + (z - cz) * (KERB_M / KERB_R)])
  const eastReturn = arcM(xe + KERB_M, zN - KERB_M, Math.PI, Math.PI / 2) // from the lab road's east kerb round onto the main road
  const westReturn = arcM(xw - KERB_M, zN - KERB_M, Math.PI / 2, 0) // from the main road round into the lab road's west kerb
  // the visitors' car park, off the spur's north side between the noticeboard and
  // the lab road: in round a return at its mouth, along its front (with a gap to
  // walk through), round two tight corners and back to the spur's kerb
  const { zP, x0, rS, rN, gap } = CAR_PARK
  const parkIn = arc(xw - KERB_R, zP + KERB_R, 0, -Math.PI / 2)
  const parkBack = [...arc(x0 + rS, zP - rS, Math.PI / 2, Math.PI, rS), ...arc(x0 - rN, zB + rN, 0, -Math.PI / 2, rN)]
  return {
    // the surface's outline, round both junctions
    outline: [
      [xw, z0],
      [xe, z0],
      ...eastReturn,
      [MAIN_END, zN],
      [MAIN_END, zS],
      [-MAIN_END, zS],
      [-MAIN_END, zN],
      ...westReturn,
      ...parkIn,
      ...parkBack,
      [xBay, zB],
      [xBay, zA],
      ...arc(xw - KERB_R, zA - KERB_R, Math.PI / 2, 0),
    ],
    // the kerbs: the lab road's far side and dead end, round onto the main road's
    // near side going east; the near side's two runs, with their returns into the
    // spur and onto the main road going west; and the main road's far side
    kerbs: [
      [[xw, z0], [xe, z0], ...eastReturn, [MAIN_END, zN]],
      [[xBay + 0.05, zA], ...arc(xw - KERB_R, zA - KERB_R, Math.PI / 2, 0), [xw, z0]],
      [[-MAIN_END, zN], ...westReturn, ...parkIn, [gap[1], zP]],
      [[gap[0], zP], ...parkBack, [xBay + 0.05, zB]],
      [[-MAIN_END, zS], [MAIN_END, zS]],
    ],
    mouth: zP + KERB_R, // where the lab road's centre dashes start
    end: zN - 0.32, // and where they stop, short of the give-way line
    giveWay: xw - 0.12,
    mainGiveWay: zN - 0.1,
  }
}
// a flat shape in plan, as geometry lying on the floor (shape y is -z)
const planShape = (pts) => new Shape(pts.map(([x, z]) => new Vector2(x, -z)))
// a kerb: the polyline thickened to w, extruded up h
function kerbGeo(pts) {
  const left = []
  const right = []
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const nx = -(b[1] - a[1]) / l
    const nz = (b[0] - a[0]) / l
    left.push([p[0] + (nx * KERB.w) / 2, p[1] + (nz * KERB.w) / 2])
    right.push([p[0] - (nx * KERB.w) / 2, p[1] - (nz * KERB.w) / 2])
  })
  return new ExtrudeGeometry(planShape([...left, ...right.reverse()]), { depth: KERB.h, bevelEnabled: false }).rotateX(-Math.PI / 2)
}
function roadPieces(z0) {
  const E = roadEdges(z0)
  const out = []
  const surface = new Mesh(new ShapeGeometry(planShape(E.outline)).rotateX(-Math.PI / 2).translate(0, 0.012, 0), paint(0xd8d2c2)) // a shade under the floor
  surface.userData.noEdges = true
  out.push(surface)
  const kerbMat = clay(0xd3d8de)
  for (const k of E.kerbs) out.push(new Mesh(kerbGeo(k), kerbMat))
  const line = paint(0xf8f5ec)
  const flat = (w, d, x, z) => {
    const m = box(w, 0.003, d, line, { pos: [x, 0.016, z], shadow: false })
    m.userData.noEdges = true
    return m
  }
  for (let z = E.mouth + 0.35; z < E.end - 0.14; z += 0.55) out.push(flat(0.05, 0.28, ROAD_X, z))
  out.push(flat(0.07, SPUR_W - 0.1, E.giveWay, DOCK.z))
  // the main road: centre dashes the whole way, and a dashed give-way line across
  // the lab road's mouth
  for (let x = -MAIN_END + 0.3; x < MAIN_END - 0.3; x += 0.55) out.push(flat(0.28, 0.05, x, MAIN_Z))
  for (let x = ROAD_X - ROAD_W / 2 + 0.12; x < ROAD_X + ROAD_W / 2 - 0.1; x += 0.2) out.push(flat(0.11, 0.07, x + 0.055, E.mainGiveWay))
  for (const m of out) {
    m.castShadow = false
    m.receiveShadow = true
  }
  return out
}
// dev: points along every kerb, for the truck's clearance sweep
const kerbPoints = (z0) => roadEdges(z0).kerbs.flatMap((k) => {
  const pts = []
  for (let i = 1; i < k.length; i++) {
    const [a, b] = [k[i - 1], k[i]]
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.03)
    for (let j = 0; j <= n; j++) pts.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n])
  }
  return pts
})

/* ------------------------------------------------------------ the plan */

// The main line's centre line, from the dock on the right edge, round the office,
// to a stop at the back where the mail is collected.
const MAIN = [
  [ZONE.x1, -2.6], // on the lab zone's edge
  [3.9, -2.6],
  [3.9, 2.9],
  [-3.9, 2.9],
  [-3.9, -2.6],
  [2.45, -2.6],
]
const DOCK = { x: ZONE.x1 + 0.8, z: -2.6 } // where the truck's rear edge stops; it parks along +x
export const EDGE = 8 // the right edge of the framed content; the road and gate lie past it
export const ROAD_X = DOCK.x + 3.8 // the road runs along z here, in from the front of the floor
// Where vehicles come into and leave the main road: out of frame at every size and
// zoom (the floor is endless).
export const X_FAR = 34
const GATE = [ROAD_X, DOCK.z + 3.3] // the barrier across the road, south of the bay
// the guard house by the pivot post, on the lab side: a person and half again
// either side, a little taller than the posts (0.48)
const BOOTH = { w: 0.5, sill: 0.15, head: 0.5, h: 0.56, x: GATE[0] - GATE_POST - 0.4, z: GATE[1] + 0.32 }

// The three legs, for the rear axles' midpoint. In: along the main road from the
// west in the near (eastbound) lane, a left turn up the lab road, and nose-first to
// a stop past the bay. Back: reversing, the rear swings round into the bay and runs
// in straight and square. Out: forward a little, a right-hand arc onto the lab
// road, down to the main road and a left turn onto it, eastbound, away.
const PARK = [DOCK.x + AXLE_R + TRUCK.len / 2, DOCK.z] // rear edge on the dock
const STOP_Z = DOCK.z - TURN_END[0] // where it stops, so the reverse turn ends on the bay line
const EAST_Z = MAIN_Z - LANE // the eastbound lane, nearer the lab
const WEST_Z = MAIN_Z + LANE // the westbound lane
const NORTH_X = ROAD_X - LAB_LANE // the lab road's lanes: in (northbound), keeping left
const SOUTH_X = ROAD_X + LAB_LANE // and out
const IN_RUN = NORTH_X - TURN_END[0] + X_FAR // along the main road to the turn
const LEG_IN = integrate(-X_FAR, EAST_Z, 0, [straight(IN_RUN), turn90(-1), straight(EAST_Z - TURN_END[1] - STOP_Z)])
const LEG_BACK = integrate(NORTH_X, STOP_Z, Math.PI / 2, [turn90(1), straight(NORTH_X - TURN_END[1] - PARK[0])])
// out of the bay to the first turn, which comes out onto the centre line (straight
// into its lane would swing the cab over the far kerb); then a step left into the
// lane, and down the lab road to the second turn
const OUT_A = ROAD_X - PARK[0] - TURN_END[0]
const OUT_STEP = 5.0
const OUT_B = EAST_Z - TURN_END[0] - DOCK.z - TURN_END[1]
const LEG_OUT = integrate(PARK[0], PARK[1], 0, [
  straight(OUT_A),
  turn90(1),
  straight(0.4),
  sidestep(OUT_STEP, -LAB_LANE),
  straight(OUT_B - 0.4 - OUT_STEP),
  turn90(-1),
  straight(X_FAR - SOUTH_X - TURN_END[1]),
])
const TURN_LEN = turn90(1).len

// A leg's timing, like a driver: caps on the speed along it (cap(s)), no harder
// than `acc` speeding up or `brake` slowing down, from v0 to v1 at the end. The
// speeds are worked out once forward and back, then integrated into a table of
// time against distance; at(tau) reads it.
function timing(T, cap, { v0, v1, acc, brake }) {
  const n = Math.ceil(T.total / 0.01)
  const ds = T.total / n
  const v = new Float64Array(n + 1)
  for (let i = 0; i <= n; i++) v[i] = cap(i * ds)
  v[0] = Math.min(v[0], v0)
  for (let i = 1; i <= n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * acc * ds))
  v[n] = Math.min(v[n], v1)
  for (let i = n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * brake * ds))
  const t = new Float64Array(n + 1)
  for (let i = 1; i <= n; i++) t[i] = t[i - 1] + ds / Math.max(1e-3, (v[i - 1] + v[i]) / 2)
  return {
    total: t[n],
    at(tau) {
      if (tau <= 0) return 0
      if (tau >= t[n]) return T.total
      let lo = 0
      let hi = n
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1
        if (t[mid] <= tau) lo = mid
        else hi = mid
      }
      return (lo + (tau - t[lo]) / (t[hi] - t[lo])) * ds
    },
    // the time it reaches distance s
    when: (s) => t[Math.max(0, Math.min(n, Math.round(s / ds)))],
  }
}
// The speeds: traffic's on the main road, slow through the turns, steady on the
// lab road, a crawl out of the bay.
export const V_MAIN = 3.0
const V_TURN = 1.25
const V_LAB = 2.4
const V_LAB_IN = 1.7 // coming in it takes the lab road slower, so it turns in early: its cab
// swings over the out lane in the turn, and must be clear before the last truck comes down
const V_CRAWL = 1.4
const ARRIVE = timing(LEG_IN, (s) => (s < IN_RUN - 0.4 ? V_MAIN : s < IN_RUN + TURN_LEN + 0.3 ? V_TURN : V_LAB_IN), { v0: V_MAIN, v1: 0, acc: 1.2, brake: 1.1 })
const OUT_TURN2 = OUT_A + TURN_LEN + OUT_B // where the second turn starts
const DEPART = timing(
  LEG_OUT,
  (s) => (s < OUT_A + TURN_LEN + 0.3 ? V_CRAWL : s < OUT_TURN2 - 0.3 ? V_LAB : s < OUT_TURN2 + TURN_LEN + 0.3 ? V_TURN : V_MAIN),
  { v0: 0, v1: V_MAIN, acc: 1.2, brake: 1.1 },
)
const T_ARRIVE = T_DRIVE - ARRIVE.total // in cycle time: before 0, in the last cycle

// Per station, as offsets from the item's layout position (so moving an item moves
// its station): where the spur leaves the main line and where it ends, where the
// worker stands, where the box is set down and opened, where the part goes (with
// its height), which part, and where the returns cage stands.
const STATIONS = [
  { id: 'blockchain', branch: [0.0, 1.8], end: [0.0, 1.13], worker: [-0.42, 1.0], drop: [-0.5, 1.22], load: [-0.25, 0.45, 0.75], part: 'coin', cage: [0.55, 1.13] },
  { id: 'work', branch: [-1.8, 0], end: [-1.15, 0], worker: [-1.0, 0.58], drop: [-0.6, 0.71], load: [-0.25, 0.7, 0.04], part: 'card', cage: [-1.3, -0.55] },
  { id: 'printer', branch: [-1.55, 0], end: [-1.15, 0], worker: [-0.95, 0.6], drop: [-0.95, 1.16], load: [-0.62, 0.9, 0.25], part: 'spool', cage: [-1.0, -1.18] },
  // the console's unpacker works on the spur's west side, leaving the east for Buddy's spur
  { id: 'console', branch: [-0.3, -2.0], end: [-0.3, -1.2], worker: [-0.75, -1.18], drop: [-1.15, -1.35], load: [-0.6, 0.5, -0.4], part: 'cartridge', cage: [0.23, -1.45] },
  // Buddy's and Fit-Quest's spurs turn a corner (via) to reach their plinths: Buddy's
  // south off the front run and east to the kiosk's foot, Fit-Quest's west off the
  // left run, past the commons' corner, and south to the plinth's north edge
  { id: 'buddy', branch: [-2.2, -1.1], via: [[-2.2, -0.585]], end: [-1.34, -0.585], worker: [-1.45, -0.1], drop: [-1.45, 0.25], load: [-0.62, 0.75, -0.38], part: 'card', cage: [-1.42, 0.65] },
  // Fit-Quest's stops on the floor short of the plinth, clear of the squat rack; its
  // unpacker and cage sit off the spur's west side, between the commons and the plinth
  { id: 'fitquest', branch: [1.82, -2.1], via: [[0.94, -2.1]], end: [0.94, -1.23], worker: [0.55, -1.2], drop: [0.52, -1.33], load: [0.5, 0.55, -0.46], part: 'card', cage: [0.27, -1.67] },
  { id: 'lifting', branch: [0.0, -2.1], end: [0.0, -0.7], worker: [0.45, -0.7], drop: [0.85, -0.81], load: [1.12, 0.48, 0.0], part: 'plate', cage: [-0.55, -0.85] },
  { id: 'digicam', branch: [0.3, -2.0], end: [0.3, -0.8], worker: [0.75, -0.75], drop: [1.37, -0.45], load: [0.55, 1.18, -0.05], part: 'battery', cage: [-0.3, -0.95] },
  // the blade is carried up to the rack's front and slid into its tray
  { id: 'homelab', branch: [0.0, 1.85], end: [0.0, 0.85], worker: [0.45, 0.95], drop: [0.6, 1.25], load: [0.0, 0.62, 0.42], carry: [0.38, 0.6], part: 'blade', cage: [1.05, 1.45] },
  { id: 'thesis', branch: [1.0, 1.8], end: [1.0, 1.08], worker: [1.45, 1.0], drop: [1.8, 1.15], load: [0.6, 1.05, 0.06], part: 'card', cage: [0.45, 1.15] },
  { id: 'fortus', branch: [-0.4, 1.9], end: [-0.4, 0.75], worker: [0.15, 0.6], drop: [0.5, 0.95], load: [0.0, 1.05, 0.1], part: 'panel', cage: [-0.95, 0.93] },
  // the hangar's part is carried in: the unpacker walks it to the hatch by the nose
  // (carry: where they stand to put it in), then walks back
  { id: 'boeing', branch: [2.6, 0.75], end: [1.25, 0.75], worker: [1.5, 0.05], drop: [1.62, 0.42], load: [0.6, 0.44, 0.16], carry: [0.86, 0.25], part: 'avionics', cage: [1.9, 1.75] },
  // the garden's spur runs in off the left run to the plinth's west edge, its pusher
  // between the second drone pad and Fit-Quest's spur across the line. Its
  // unpacker is the gardener: sets the box down on the gravel (dropY, the plinth's
  // top), carries the seedling to the raised bed and plants it, cages the box on the
  // floor by the belt (turned to fit between), then tends the trees (GARDEN_TEND)
  { id: 'garden', branch: [-1.39, 0.4], end: [-0.99, 0.4], worker: [-0.6, 0.18], drop: [-0.42, 0.43], dropY: PLINTH_TOP, load: [-0.2, 0.17, -0.45], carry: [-0.22, -0.22], part: 'pot', cage: [-0.975, -0.1], cageYaw: Math.PI / 2, garden: true },
]

// The gardener's round between boxes, in seconds after their box reached the
// spur's end (the unpack takes the first UNPACK + 0.5), at places offset from the
// garden as the stations' are: walk to the lemon tree, kneel for the can, water
// the tree, put the can down, walk to the bonsai and prune it, walk to the bed and
// work it on one knee, and walk back to meet the next box
const GARDEN_CAN = [0.12, -0.16] // where it waters the lemon tree from, the can at its feet
const GARDEN_TEND = [
  { to: 6.6, at: 'wp' },
  { to: 9.8, walk: ['wp', GARDEN_CAN] },
  { to: 11.0, at: GARDEN_CAN, face: [0.45, -0.3], pose: 'pick', take: 10.4 },
  { to: 15.0, at: GARDEN_CAN, face: [0.45, -0.3], pose: 'water' },
  { to: 16.2, at: GARDEN_CAN, face: [0.45, -0.3], pose: 'pick', put: 15.6 },
  { to: 17.8, walk: [GARDEN_CAN, [0.12, 0.37]] },
  { to: 22.8, at: [0.12, 0.37], face: [0.42, 0.36], pose: 'prune' },
  { to: 24.5, walk: [[0.12, 0.37], [-0.22, -0.22]] },
  { to: 29.0, at: [-0.22, -0.22], face: [-0.2, -0.45], pose: 'pat' },
  { to: 30.5, walk: [[-0.22, -0.22], 'wp'] },
  { to: CYCLE, at: 'wp' },
]

// The mail rides the line to its end; a walker takes it from there to Henry's desk.
const MAIL_ROUTE = [[2.35, -2.17], [1.95, -1.6], [1.95, 0.55], [0.85, 0.4]]
const MAIL_SPEED = 0.62
const MAIL_DESK = [0.55, 0.44, -0.5]

// The drone pads: low decks beside the line's left run, near the Boeing bay, their
// tops level with the belts' tread. Every other cycle a courier flies in, winches a
// box down onto one and climbs away; the pad's pusher then shoves the box sideways
// onto the line, and from there it is one more box for DRONE_TO (a card for the
// thesis board, the next station along). The main pad, inside the loop by the
// Boeing spur, takes two flights in three, the second pad across the belt the
// rest, by a hash of the flight. `push` is the way onto the line; the main pad has
// a hard-hat hand who watches the courier in, checks the box and waves it off.
const LINE_X = -3.9 // the line's left run
const PAD_W = 0.58
const PAD_D = 0.6
const PADS = [[-3.27, -1.25, -1], [-4.53, 1.0, 1]].map(([x, z, sx]) => ({
  x,
  z,
  push: [sx, 0],
  box: [x + sx * 0.06, z], // where the box is set down
  housing: [x - sx * 0.24, z], // the pusher, at the pad's far edge
}))
const PAD_WORKER = [-2.74, -0.86]
const padOf = (cy) => (hash(cy / DRONE_EVERY + 0.37) < 1 / 3 ? 1 : 0) // which pad a flight goes to
const DRONE_TO = 'thesis'
const DRONE_EVERY = 2 // cycles; a delivery in each cycle cy with cy % DRONE_EVERY === 0
// its timetable, in seconds within the cycle: in over the pad and down to a hover,
// the box winched down, the line reeled in, then up and away. The box is pushed
// onto the line once the truck's boxes and the mail have all gone by the pads.
const D_IN = 16.4
const D_HOVER = 22.2
const D_DOWN = 24.0
const D_REEL = 24.5
const D_UP = 25.3
const D_OUT = 31.0
const D_PUSH = 27.0
const D_ON = D_PUSH + 0.9 // on the belt at the head, riding
const D_FROM = [-0.5, -13.0] // where it comes in from, out of frame behind the thesis board
const D_TO = [-14.0, 9.0] // and where it leaves to, over the commons, south of the runway
const D_CRUISE = 2.75 // over the coin arch (2.43)
const D_HOVER_Y = 1.22 // its body over the pad while the box goes down
const HOVER_YAW = Math.PI / 2 // and its heading there, so the box hangs as it will ride the left run

/* ------------------------------------------------------------ build */

export function createFactory({ ink }) {
  const parts = []
  const workers = []
  const add = (o, x = 0, z = 0) => {
    o.position.x += x
    o.position.z += z
    parts.push(o)
    return o
  }

  /* the main line: straights, a belt bend at each corner, a bumper at the end */
  const main = polyPath(MAIN, R)
  // its mouths: where a spur or a pad meets it, its rail on that side stops at the
  // spur's tread edges (or the pad lip's ends), so its cut ends fill the corners and
  // the spur's rails butt their outer face
  const mouths = [
    ...STATIONS.map((st) => {
      const [ix, iz] = layout[st.id]
      const p = main.at(main.sAt(ix + st.branch[0], iz + st.branch[1]))
      const to = st.via?.[0] ?? st.end
      const dx = ix + to[0] - p.x
      const dz = iz + to[1] - p.z
      const l = Math.hypot(dx, dz)
      return { x: p.x, z: p.z, d: [dx / l, dz / l], half: BELT.w / 2 }
    }),
    ...PADS.map((pd) => ({ x: LINE_X, z: pd.z, d: [-pd.push[0], -pd.push[1]], half: 0.15 })),
    { x: RAMP.x, z: RAMP.z, d: [-1, 0], half: BELT.w / 2 }, // the office's belt
  ]
  const gapsOn = (sg) => {
    const ux = (sg.b[0] - sg.a[0]) / sg.len
    const uz = (sg.b[1] - sg.a[1]) / sg.len
    const out = []
    for (const m of mouths) {
      const u = (m.x - sg.a[0]) * ux + (m.z - sg.a[1]) * uz - sg.len / 2 // along, from the middle
      const v = -(m.x - sg.a[0]) * uz + (m.z - sg.a[1]) * ux // across, + on local +z
      if (Math.abs(v) > 0.01 || Math.abs(u) > sg.len / 2 + m.half) continue
      const across = -m.d[0] * uz + m.d[1] * ux // the spur's side, in local z
      const sin = Math.abs(m.d[0] * ux + m.d[1] * uz) < 0.999 ? Math.sqrt(1 - (m.d[0] * ux + m.d[1] * uz) ** 2) : 1
      const half = m.half / sin
      out.push({ side: across > 0 ? 1 : -1, from: u - half, to: u + half })
    }
    return out
  }
  main.segs.forEach((sg, i) => {
    if (sg.kind === 'line') {
      if (sg.len > 0.01) add(beltBetween(sg.a, sg.b, { endA: i === 0, endB: i === main.segs.length - 1, gaps: gapsOn(sg) }))
      return
    }
    const a0 = Math.atan2(sg.A[1] - sg.C[1], sg.A[0] - sg.C[0])
    const turn = mod(Math.atan2(sg.B[1] - sg.C[1], sg.B[0] - sg.C[0]) - a0 + Math.PI, Math.PI * 2) - Math.PI // about +-pi/2
    // the path's corner point: from A, straight on by R
    const P = [sg.A[0] + (sg.B[0] - sg.C[0]), sg.A[1] + (sg.B[1] - sg.C[1])]
    add(bend(R, a0, a0 + turn, [P[0] - sg.C[0], P[1] - sg.C[1]]), sg.C[0], sg.C[1])
  })
  const RAMP_HOUSING = RAMP.x + 0.3
  add(along(pusherHousing(), RAMP_HOUSING, RAMP.z, 0, 1)) // pushes along -x
  const last = MAIN[MAIN.length - 1]
  add(along(bumper(), last[0] + 0.03, last[1], 1, 0))

  // the check-in arch, just after the head of the line
  const scanAt = [4.85, -2.6]
  const sScan = main.sAt(...scanAt)
  const scan = scanner()
  add(along(scan.group, scanAt[0], scanAt[1], 1, 0))

  /* the stations: a spur belt, a pusher, a cage and a worker each */
  const stations = STATIONS.map((st, i) => {
    const [ix, iz] = layout[st.id]
    const w = (p) => [ix + p[0], iz + p[1]]
    const sB = main.sAt(...w(st.branch))
    const onMain = main.at(sB)
    const b0 = [onMain.x, onMain.z]
    const e = w(st.end)
    // a spur runs straight to its end, or round a corner (via) with a belt bend
    const via = (st.via ?? []).map(w)
    const unit = (a, b) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
    }
    const d = unit(b0, via[0] ?? e) // off the main line
    const dE = unit(via[via.length - 1] ?? b0, e) // into the station
    // its tread from the main tread's edge, its rails from the main rail's outer face
    const s0 = [b0[0] + d[0] * (BELT.w / 2), b0[1] + d[1] * (BELT.w / 2)]
    const path = via.length ? polyPath([b0, ...via, e], R) : null // the box's way along it
    const len = path ? path.total : Math.hypot(e[0] - b0[0], e[1] - b0[1])
    // a lift at the end of it, or a stop
    const lifts = !!LIFTS[st.id]
    if (lifts && Math.hypot(LIFTS[st.id][0] - e[0], LIFTS[st.id][1] - e[1]) > 0.001) throw new Error(`${st.id}'s lift isn't at the end of its belt (descent.js): ${e}`)
    const spur = polyPath([s0, ...via, lifts ? [e[0] - dE[0] * 0.17, e[1] - dE[1] * 0.17] : e], R)
    spur.segs.forEach((sg, j) => {
      if (sg.kind === 'line') {
        const inset = j === 0 ? [-1, 1].map((side) => ({ side, from: -sg.len, to: -sg.len / 2 + RAIL_T })) : []
        if (sg.len > 0.01) add(beltBetween(sg.a, sg.b, { endA: false, endB: j === spur.segs.length - 1, gaps: inset }))
        return
      }
      const a0 = Math.atan2(sg.A[1] - sg.C[1], sg.A[0] - sg.C[0])
      const turn = mod(Math.atan2(sg.B[1] - sg.C[1], sg.B[0] - sg.C[0]) - a0 + Math.PI, Math.PI * 2) - Math.PI
      const P = [sg.A[0] + (sg.B[0] - sg.C[0]), sg.A[1] + (sg.B[1] - sg.C[1])]
      add(bend(R, a0, a0 + turn, [P[0] - sg.C[0], P[1] - sg.C[1]]), sg.C[0], sg.C[1])
    })
    if (!lifts) add(along(bumper(), e[0] + dE[0] * (BOX.d / 2 + 0.03), e[1] + dE[1] * (BOX.d / 2 + 0.03), dE[0], dE[1]))
    // the pusher housing stands across the main line from the spur
    const hx = b0[0] - d[0] * (BELT.w / 2 + 0.12)
    const hz = b0[1] - d[1] * (BELT.w / 2 + 0.12)
    add(along(pusherHousing(), hx, hz, -d[1], d[0]))
    const cage = w(st.cage)
    const cg = add(returnsCage(), cage[0], cage[1])
    cg.rotation.y = st.cageYaw ?? 0
    const wp = w(st.worker)
    const wk = createWorker({ role: 'station', pos: [wp[0], 0, wp[1]], hat: !st.garden && i % 2 === 0, garden: st.garden }) // every other one in a hard hat
    wk.group.rotation.y = yawOf(e[0] - wp[0], e[1] - wp[1])
    workers.push(wk)
    return {
      ...st,
      lifts,
      leg: via.length ? [via[via.length - 1][0] - dE[0] * 0.2, via[via.length - 1][1] - dE[1] * 0.2] : s0,
      up: 0, // see lift
      from: Infinity, // when it went up, and came down
      to: -Infinity,
      i,
      sB,
      b0,
      // the box stops with its far edge on the bumper
      e: [e[0] - d[0] * 0.0, e[1] - d[1] * 0.0],
      d,
      dE,
      path,
      len,
      route: sB - HEAD + len,
      wk,
      wp,
      drop: w(st.drop),
      carry: st.carry && w(st.carry),
      load: [ix + st.load[0], st.load[1], iz + st.load[2]],
      cage,
      hx,
      hz,
    }
  })
  const N = stations.length
  const byStation = Object.fromEntries(stations.map((st) => [st.id, st]))
  // deliveries go out in route order, nearest station first
  const order = [...stations].sort((a, b) => a.sB - b.sB)
  order.forEach((st, k) => (st.k = k))

  /* the gardener's round (GARDEN_TEND), and the can they put down by the lemon tree */
  const gst = stations.find((st) => st.garden)
  const gPlan = []
  let canPark = null
  if (gst) {
    const [ix, iz] = layout[gst.id]
    const W = (p) => (p === 'wp' ? gst.wp : [ix + p[0], iz + p[1]])
    let t0 = 0
    for (const sg of GARDEN_TEND) {
      gPlan.push({ ...sg, t0, at: sg.at && W(sg.at), walk: sg.walk?.map(W), face: sg.face && W(sg.face) })
      t0 = sg.to
    }
    const water = gPlan.find((sg) => sg.pose === 'water')
    const yaw = yawOf(water.face[0] - water.at[0], water.face[1] - water.at[1])
    // where the can-hand comes down when kneeling there: a little ahead, to the side
    const px = water.at[0] + Math.sin(yaw) * 0.06 - Math.cos(yaw) * 0.055
    const pz = water.at[1] + Math.cos(yaw) * 0.06 + Math.sin(yaw) * 0.055
    const holder = new Group()
    holder.userData.live = true
    canPark = prop('can', [px, PLINTH_TOP + 0.076, pz], [0, yaw, 0])
    holder.add(canPark)
    add(holder)
  }
  const tendYaw = (sg) => (sg.walk ? yawOf(sg.walk[1][0] - sg.walk[0][0], sg.walk[1][1] - sg.walk[0][1]) : sg.face ? yawOf(sg.face[0] - sg.at[0], sg.face[1] - sg.at[1]) : yawOf(gst.e[0] - gst.wp[0], gst.e[1] - gst.wp[1]))
  // tau: seconds after their box reached the spur's end, or null for the
  // reduced-motion still (watering the lemon tree, the can held out)
  function tend(tau) {
    const wk = gst.wk
    const S = wk.state
    S.kneel = S.water = S.prune = S.pat = S.pick = S.walking = 0
    S.reach = 0
    const take = gPlan.find((sg) => sg.take).take
    const put = gPlan.find((sg) => sg.put).put
    let sg
    let x, z, yaw
    if (tau === null) {
      sg = gPlan.find((q) => q.pose === 'water')
      ;[x, z] = sg.at
      yaw = tendYaw(sg)
      S.water = 1
      S.hold = 1
    } else {
      const i = gPlan.findIndex((q) => tau < q.to)
      sg = gPlan[i < 0 ? gPlan.length - 1 : i]
      const prev = gPlan[(gPlan.indexOf(sg) - 1 + gPlan.length) % gPlan.length]
      S.hold = tau >= take && tau < put ? 1 : 0
      const from = tendYaw(prev)
      if (sg.walk) {
        const [a, b] = sg.walk
        const u = clamp01((tau - sg.t0) / (sg.to - sg.t0))
        x = lerp(a[0], b[0], u)
        z = lerp(a[1], b[1], u)
        yaw = turnTo(from, tendYaw(sg), smooth(0, 0.15, u))
        S.walking = 1
        S.step = u * Math.hypot(b[0] - a[0], b[1] - a[1]) * 28
      } else {
        ;[x, z] = sg.at
        yaw = turnTo(from, tendYaw(sg), smooth(sg.t0, sg.t0 + 0.4, tau))
        const e = 0.5
        const k = smooth(sg.t0, sg.t0 + e, tau) * (1 - smooth(sg.to - e, sg.to, tau))
        if (sg.pose === 'pick') S.kneel = S.pick = k
        if (sg.pose === 'pat') S.kneel = S.pat = k
        if (sg.pose === 'water') S.water = smooth(sg.t0, sg.t0 + 0.6, tau) * (1 - smooth(sg.to - 0.6, sg.to, tau))
        if (sg.pose === 'prune') S.prune = k
      }
    }
    wk.group.position.x = x
    wk.group.position.z = z
    wk.group.rotation.y = yaw
    canPark.scale.setScalar(S.hold ? 0.0001 : SIZE)
  }

  /* the road in from the front, its gate, the apron to the bay, and the dock */
  const road = new Group()
  const z0 = STOP_Z - (TRUCK.len / 2 - AXLE_R) - 0.5 // just past the cab at its stop
  for (const piece of roadPieces(z0)) road.add(piece)
  road.userData.noFrame = true // the overview frames the workshop, not the road out
  add(road)
  const gate = new Group()
  const GP = GATE_POST // the posts stand just outside the kerbs
  gate.add(box(0.12, 0.42, 0.12, frameMat, { pos: [0, 0.21, -GP] }))
  gate.add(box(0.12, 0.42, 0.12, frameMat, { pos: [0, 0.21, GP] }))
  gate.add(box(0.16, 0.06, 0.16, darkMat, { pos: [0, 0.45, -GP] }))
  const arm = new Group()
  arm.userData.live = true
  arm.position.set(0, 0.36, -GP)
  for (let i = 0; i < Math.round((2 * GP - 0.16) / 0.24); i++) arm.add(box(0.04, 0.04, 0.24, i % 2 ? trim : clay(0xf2f4f7), { pos: [0, 0, 0.14 + i * 0.24] })) // across both lanes
  arm.userData.noShade = true // it lifts, so it's left out of the lamps' shadows (night.js)
  gate.add(arm)
  gate.rotation.y = Math.PI / 2 // across the road, the arm along x
  gate.userData.noFrame = true
  add(gate, GATE[0], GATE[1])
  // the guard house: a booth by the boom's pivot post, on the lab side of the
  // kerb. Walls to the counter, a window band on the two sides that face the
  // road (east and south), a door on the lab side (west) and a flat roof that
  // overhangs. The window is open, its far walls a darker paint, so the guard
  // inside reads against them; only the outline and the window frame are inked.
  const booth = new Group()
  const BW = BOOTH.w / 2
  const plain = (o) => ((o.userData.noEdges = true), o)
  booth.add(box(BOOTH.w, BOOTH.sill, BOOTH.w, clay(0xdfe3e8), { pos: [0, BOOTH.sill / 2, 0] })) // walls to the counter
  const band = BOOTH.head - BOOTH.sill
  const bandY = BOOTH.sill + band / 2
  booth.add(box(0.04, band, BOOTH.w, clay(0xdfe3e8), { pos: [-BW + 0.02, bandY, 0] })) // the west wall, with the door
  booth.add(box(BOOTH.w - 0.04, band, 0.04, clay(0xdfe3e8), { pos: [0.02, bandY, -BW + 0.02] })) // the north wall
  booth.add(box(0.045, band, 0.045, clay(0xdfe3e8), { pos: [BW - 0.0225, bandY, BW - 0.0225] })) // the corner post between the windows
  const pane = paint(0xa3abb5) // the far walls' insides: the window's darker pane
  booth.add(plain(box(0.004, band, BOOTH.w - 0.08, pane, { pos: [-BW + 0.042, bandY, 0.02], shadow: false })))
  booth.add(plain(box(BOOTH.w - 0.08, band, 0.004, pane, { pos: [0.02, bandY, -BW + 0.042], shadow: false })))
  booth.add(box(BOOTH.w, BOOTH.h - BOOTH.head, BOOTH.w, clay(0xdfe3e8), { pos: [0, (BOOTH.head + BOOTH.h) / 2, 0] })) // over the window
  booth.add(box(BOOTH.w + 0.1, 0.04, BOOTH.w + 0.1, frameMat, { pos: [0, BOOTH.h + 0.02, 0] })) // the roof, overhanging
  // the counter: a sill under both windows, standing proud of the wall
  booth.add(box(0.05, 0.022, BOOTH.w + 0.02, frameMat, { pos: [BW + 0.015, BOOTH.sill + 0.011, 0.01], shadow: false }))
  booth.add(box(BOOTH.w - 0.03, 0.022, 0.05, frameMat, { pos: [-0.005, BOOTH.sill + 0.011, BW + 0.015], shadow: false }))
  booth.add(plain(box(0.006, BOOTH.head - 0.02, 0.17, paint(0x8a939e), { pos: [-BW - 0.003, (BOOTH.head - 0.02) / 2, 0.04], shadow: false }))) // the door
  add(booth, BOOTH.x, BOOTH.z)
  const dock = new Group()
  dock.add(box(0.5, 0.05, 1.3, clay(0x9aa2ab), { pos: [0, 0.025, 0] }))
  for (const s of [-1, 1]) {
    dock.add(box(0.08, 0.14, 0.08, darkMat, { pos: [0.26, 0.12, s * 0.55] })) // dock bumpers
    dock.add(cyl(0.04, 0.04, 0.42, trim, { pos: [0.2, 0.21, s * 0.72] }, 10)) // bollards
  }
  dock.userData.dock = true // the truck backs right up to it: left out of the clearance sweep
  add(dock, DOCK.x - 0.27, DOCK.z)
  // two trucks: each cycle's comes in along the main road while the last one's is
  // still driving off, so they take turns (even and odd cycles)
  const trucks = [truck(), truck()]
  trucks.forEach((tk) => add(tk.group))
  const T = trucks[0]

  /* the drone pads, their pushers, the main pad's worker, and the two drones */
  const PH = BELT.h // the deck is level with the tread
  const mark = paint(0xf3f5f7)
  for (const pd of PADS) {
    const pad = new Group()
    pad.add(rbox(PAD_W, PH - 0.02, PAD_D, 0.03, clay(0x9aa2ab), { pos: [0, (PH - 0.02) / 2, 0] }))
    pad.add(box(PAD_W - 0.06, 0.02, PAD_D - 0.06, darkMat, { pos: [0, PH - 0.01, 0] }))
    pad.add(mesh(new RingGeometry(0.205, 0.235, 40).rotateX(-Math.PI / 2), mark, { pos: [0, PH + 0.002, 0], shadow: false }))
    for (const s of [-1, 1]) pad.add(box(0.032, 0.004, 0.19, mark, { pos: [s * 0.065, PH + 0.002, 0], shadow: false }))
    pad.add(box(0.13, 0.004, 0.032, mark, { pos: [0, PH + 0.002, 0], shadow: false }))
    add(pad, pd.x, pd.z)
    // a lip across the gap to the line, for the box to slide over
    add(box(0.16, 0.02, 0.3, rail, { pos: [0, PH - 0.01, 0] }), pd.x + pd.push[0] * (PAD_W / 2 + 0.07), pd.z)
    add(along(pusherHousing(), pd.housing[0], pd.housing[1], -pd.push[1], pd.push[0]))
    pd.s = main.sAt(LINE_X, pd.z) // where its box joins the line
  }
  const padWorker = createWorker({ role: 'station', pos: [PAD_WORKER[0], 0, PAD_WORKER[1]], hat: true })
  workers.push(padWorker)
  const toPad = yawOf(PADS[0].box[0] - PAD_WORKER[0], PADS[0].box[1] - PAD_WORKER[1])
  padWorker.group.rotation.y = toPad
  // The gate guard stands in the guard house, at its road windows, facing the road
  const GUARD = [BOOTH.x + 0.1, BOOTH.z - 0.03]
  const guard = createWorker({ role: 'station', pos: [GUARD[0], 0, GUARD[1]], hat: true })
  workers.push(guard)
  const near = { x: 0, z: 0 } // the truck nearest the gate, each frame
  const turnAng = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k
  function crew(T, bk, still) {
    // the guard: watches each truck (or visitors' car or bus) come up, works the
    // boom (a hand to the post's control as it rises), and waves it through while
    // it is up
    const watch = still ? 0 : Math.max(bk, boomAt(T + 2.5))
    const rest = yawOf(1, 0.35)
    guard.group.rotation.y = turnAng(rest, yawOf(near.x - GUARD[0], near.z - GUARD[1]), watch * 0.9)
    const rising = still ? 0 : boomAt(T + 0.2) - bk // > 0 while the arm goes up
    guard.state.reach = Math.min(0.45, Math.max(0, rising) * 30)
    guard.state.wave = still ? 0 : smooth(0.97, 1, bk) // waves it through while the arm is fully up
  }
  const courier = droneModel() // the delivery drone
  const flyer = droneModel() // the one that only passes over
  courier.group.position.set(PADS[0].x, PH + DRONE.feet, PADS[0].z)
  flyer.group.position.set(PADS[0].x, 2, PADS[0].z)
  add(courier.group)
  add(flyer.group)

  /* who moves the boxes and the mail */
  const carriers = [-0.17, 0.17].map((oz) => {
    const wk = createWorker({ role: 'haul', pos: [DOCK.x - 0.2, 0, DOCK.z + oz], hat: true })
    workers.push(wk)
    return { wk, oz }
  })
  const head = main.at(HEAD)
  const RAMP_S = main.sAt(RAMP.x, RAMP.z) // where the office's belt leaves the line
  const xA = DOCK.x - 0.18 // a carrier at the truck
  const xB = head.x + 0.24 // a carrier at the line head
  const mailer = createWorker({ role: 'haul', pos: [MAIL_ROUTE[0][0], 0, MAIL_ROUTE[0][1]] })
  mailer.passes = true // walks on and off the office: doesn't ride up with it (world.js, standOn)
  workers.push(mailer)
  const mailPath = polyPath(MAIL_ROUTE, 0)
  // the mail is the last thing off the truck and rides to the end of the line
  const mail = { k: STATIONS.length, route: main.total - HEAD - 0.12 }
  const carried = [...Array.from({ length: DOWN }, (_, i) => ({ k: i - DOWN })), ...order, mail] // by the two hands at the truck

  /* what is drawn each frame */
  const boxes = batch(parcelGeo(clay(0x6f6250)), vcMat, N * 3 + 2 + DOWN * 3, ink) // and two for the drone's, and the ones for the foundations
  const hot = batch(parcelGeo(paint(ACCENT)), vcMat, N * 3 + 2, ink) // bound for the open panel's item
  const flaps = batch(flapGeo, parcelMat, N * 2, ink)
  const opened = batch(openBoxGeo(), vcMat, N, ink) // one box being unpacked per station
  const wheels = batch(wheelGeo(), vcMat, AXLES.length * 2 * 2, ink)
  wheels.im.castShadow = false // under the truck's own shadow
  wheels.group.userData.noIntro = true // each wheel takes its truck's own scale in the intro (live)
  const truckM = new Matrix4()
  const wheelM = new Matrix4()
  const flats = batch(flatGeo, parcelMat, N * 5, ink)
  const blocks = batch(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), clay(0xe3e7ec), N + 1 + PADS.length, ink) // parts, the letter
  const rounds = batch(new CylinderGeometry(1, 1, 1, 14).translate(0, 0.5, 0), clay(0x7f8a98), N + N + PADS.length + 1, ink) // parts, the pushers' rods
  const paddles = batch(paddleGeo, vcMat, N + PADS.length + 1, ink) // and the pads', and the ramp's
  const tables = batch(tableGeo, vcMat, Object.keys(LIFTS).length, ink)
  const liftSts = stations.filter((st) => st.lifts)
  const batches = [tables, boxes, hot, opened, flaps, flats, blocks, rounds, paddles, wheels]
  batches.forEach((b) => add(b.group))

  let focus = null
  const at = { x: 0, z: 0, dx: 1, dz: 0 }

  // how far the truck is from the dock within a cycle: 0 docked, 1 at the road's end
  const newPose = () => ({ x: 0, z: 0, hx: 1, hz: 0, on: false, delta: 0, odo: 0 })
  const pose = newPose()
  const tposes = [newPose(), newPose(), newPose()] // the last, this and the next cycle's truck
  const leg = { x: 0, z: 0, phi: 0, k: 0 }
  // the truck's pose from its leg, distance along it and direction (+1 forward)
  function fromLeg(T, s, dir, odo, out = pose) {
    sampleLeg(T, s, leg)
    const th = dir > 0 ? leg.phi : leg.phi + Math.PI
    out.hx = Math.cos(th)
    out.hz = Math.sin(th)
    // the group's origin is the body's middle, ahead of the rear axles
    out.x = leg.x - out.hx * AXLE_R
    out.z = leg.z - out.hz * AXLE_R
    out.delta = Math.atan(WB * leg.k * dir)
    out.odo = odo
    out.on = true
    return out
  }
  // Where a cycle's truck is, c seconds into its cycle. It comes in along the main
  // road from before the cycle starts (T_ARRIVE < 0) and drives off after it ends,
  // so each cycle's truck overlaps the next one's: two trucks take turns (by cycle).
  function truckPose(c, out = pose) {
    const A = LEG_IN.total
    const B = LEG_BACK.total
    if (c < T_ARRIVE) {
      out.on = false
      return out
    }
    if (c < T_DRIVE) {
      const d = ARRIVE.at(c - T_ARRIVE)
      return fromLeg(LEG_IN, d, 1, d, out)
    }
    if (c < T_DRIVE + T_PAUSE) return fromLeg(LEG_BACK, 0, -1, A, out)
    if (c < T_IN) {
      // reversing gently: ease out of the stop and into the bay
      const d = ease((c - T_DRIVE - T_PAUSE) / T_BACK) * B
      return fromLeg(LEG_BACK, d, -1, A - d, out)
    }
    if (c < T_LEAVE) return fromLeg(LEG_OUT, 0, 1, A - B, out)
    if (c < T_LEAVE + DEPART.total) {
      const d = DEPART.at(c - T_LEAVE)
      return fromLeg(LEG_OUT, d, 1, A - B + d, out)
    }
    out.on = false
    return out
  }
  // In cycle time, when a truck is in the main road's junction (any part of it
  // inside the box where the lab road meets the main road): turning in from the
  // main road, and turning out onto it. Traffic keeps out of the junction then.
  const JUNCTION = { x0: ROAD_X - ROAD_W / 2 - KERB_M - 0.2, x1: ROAD_X + ROAD_W / 2 + KERB_M + 0.2, z0: MAIN_Z - MAIN_W / 2 - 0.2, z1: MAIN_Z + MAIN_W / 2 }
  const inJunction = (p) => {
    // the footprint's corners
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = p.x + p.hx * a * (TRUCK.len / 2) - p.hz * b * (TRUCK.w / 2)
      const z = p.z + p.hz * a * (TRUCK.len / 2) + p.hx * b * (TRUCK.w / 2)
      if (x > JUNCTION.x0 && x < JUNCTION.x1 && z > JUNCTION.z0 && z < JUNCTION.z1) return true
    }
    return false
  }
  const windowOf = (c0, c1) => {
    const p = newPose()
    let lo = null
    let hi = null
    for (let c = c0; c <= c1; c += 0.02)
      if (truckPose(c, p).on && inJunction(p)) {
        lo ??= c
        hi = c
      }
    return [lo, hi]
  }
  const TURN_IN = windowOf(T_ARRIVE, T_DRIVE) // [from, to] in cycle time
  const TURN_OUT = windowOf(T_LEAVE, T_LEAVE + DEPART.total)
  if (import.meta.env.DEV)
    console.info(
      `[truck] in from ${T_ARRIVE.toFixed(1)} s, through the junction ${TURN_IN.map((v) => v.toFixed(1)).join('-')}; out through it ${TURN_OUT.map((v) => v.toFixed(1)).join('-')} (${(TURN_OUT[1] - CYCLE).toFixed(1)} next cycle), gone by ${(T_LEAVE + DEPART.total - CYCLE).toFixed(1)} next cycle`,
    )
  // The boom's timetable, from the trucks' own poses: when any part of a truck
  // (with a margin) is over the arm's line across the road, in cycle time, in
  // and out. The arm is fully up BOOM_M before a nose reaches it and only drops
  // BOOM_M after the tail has cleared; a short gap between two passes keeps it up.
  const BOOM_M = 0.5 // s of clear air either side of a pass
  const BOOM_UP = 1.4 // s to raise
  const BOOM_DOWN = 1.6 // s to lower
  const armPts = []
  for (let x = GATE[0] - GATE_POST; x <= GATE[0] + GATE_POST + 1e-6; x += 0.05) armPts.push([x, GATE[1]])
  const overArm = (p, m = 0.12) => {
    for (const [x, z] of armPts) {
      const u = (x - p.x) * p.hx + (z - p.z) * p.hz
      const v = -(x - p.x) * p.hz + (z - p.z) * p.hx
      if (Math.abs(u) < TRUCK.len / 2 + m && Math.abs(v) < TRUCK.w / 2 + m) return true
    }
    return false
  }
  const passOf = (c0, c1) => {
    const p = newPose()
    let lo = null
    let hi = null
    for (let c = c0; c <= c1; c += 0.02)
      if (truckPose(c, p).on && overArm(p)) {
        lo ??= c
        hi = c
      }
    return [lo, hi]
  }
  const GATE_PASSES = [passOf(T_ARRIVE, T_DRIVE), passOf(T_LEAVE, T_LEAVE + DEPART.total)].filter(([a]) => a !== null)
  // every pass near cycle time c, merged where the arm would not have time to drop
  const boomWindows = (() => {
    const w = []
    for (const k of [-1, 0, 1, 2]) for (const [a, b] of GATE_PASSES) w.push([a + k * CYCLE - BOOM_M, b + k * CYCLE + BOOM_M])
    w.sort((x, y) => x[0] - y[0])
    const out = []
    for (const x of w) {
      const last = out[out.length - 1]
      if (last && x[0] - last[1] < BOOM_UP + BOOM_DOWN) last[1] = Math.max(last[1], x[1])
      else out.push([...x])
    }
    return out
  })()
  // 0 down, 1 fully up, at cycle time c (any cycle: the windows repeat every CYCLE)
  const boomK = (c) => {
    const cc = mod(c, CYCLE)
    let k = 0
    for (const [a, b] of boomWindows) k = Math.max(k, smooth(a - BOOM_UP, a, cc) * (1 - smooth(b, b + BOOM_DOWN, cc)))
    return k
  }
  if (import.meta.env.DEV) {
    // the arm may never be short of fully up while a truck is over its line
    let bad = null
    let n = 0
    const p = newPose()
    for (let c = -CYCLE; c < 2 * CYCLE; c += 0.02) {
      if (truckPose(c, p).on && overArm(p, 0.05)) {
        n++
        if (boomK(c) < 0.999 && !bad) bad = c
      }
    }
    console.info(bad === null ? `[boom] clear (passes ${GATE_PASSES.map(([a, b]) => `${a.toFixed(1)}-${b.toFixed(1)}`).join(', ')} s; up ${BOOM_M} s before the nose, down ${BOOM_M} s after the tail)` : `[boom] a truck meets the arm at cycle time ${bad.toFixed(2)}`)
  }
  /* passing traffic on the main road, kept clear of the trucks */
  const footOf = (p) => ({ x: p.x, z: p.z, hx: p.hx, hz: p.hz, len: TRUCK.len, w: TRUCK.w })
  const tp2 = newPose()
  const JUNCTION_HALF = (JUNCTION.x1 - JUNCTION.x0) / 2
  // would a vehicle with footprint f at factory time T touch a truck, or be in the
  // junction while a truck turns through it?
  const clash = (T, f) => {
    const k = Math.floor(T / CYCLE)
    for (const kk of [k - 1, k, k + 1]) {
      const p = truckPose(T - kk * CYCLE, tp2)
      if (!p.on) continue
      if (overlap(f, { ...footOf(p), len: TRUCK.len + 0.7 }, 0.05)) return true // a gap of 0.35 or more nose to tail; lanes are well apart
      if (inJunction(p) && Math.abs(f.x - ROAD_X) < JUNCTION_HALF + f.len / 2 + 0.3) return true
    }
    return false
  }
  const traffic = createTraffic({ cycle: CYCLE, far: X_FAR, v: V_MAIN, east: EAST_Z, west: WEST_Z, clash })
  traffic.parts.forEach((g) => add(g))

  /* the visitors' car, or bus (arrivals.js), kept clear of the trucks and traffic */
  const cornersIn = (f, box) => {
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = f.x + f.hx * a * (f.len / 2) - f.hz * b * (f.w / 2)
      const z = f.z + f.hz * a * (f.len / 2) + f.hx * b * (f.w / 2)
      if (x > box.x0 && x < box.x1 && z > box.z0 && z < box.z1) return true
    }
    return false
  }
  const tp3 = newPose()
  // would a visitors' vehicle with footprint f at factory time T touch a truck or
  // a passing car, or share the junction with a truck turning through it?
  const busy = (T, f) => {
    const k = Math.floor(T / CYCLE)
    const inJ = cornersIn(f, JUNCTION)
    for (const kk of [k - 1, k, k + 1]) {
      const p = truckPose(T - kk * CYCLE, tp3)
      if (!p.on) continue
      if (overlap(f, { ...footOf(p), len: TRUCK.len + 0.7 }, 0.05)) return true
      if (inJ && inJunction(p)) return true
    }
    for (const g of traffic.footprints(T)) if (overlap(f, { ...g, len: g.len + 1.2 }, 0.05)) return true
    return false
  }
  const overArmOf = (f, m = 0.12) => {
    for (const [x, z] of armPts) {
      const u = (x - f.x) * f.hx + (z - f.z) * f.hz
      const v = -(x - f.x) * f.hz + (z - f.z) * f.hx
      if (Math.abs(u) < f.len / 2 + m && Math.abs(v) < f.w / 2 + m) return true
    }
    return false
  }
  const arrivals = createArrivals({
    add,
    workers,
    polyPath,
    integrate,
    sampleLeg,
    timing,
    straight,
    sidestep,
    lanes: { NORTH_X, SOUTH_X, EAST_Z, X_FAR },
    speeds: { V_MAIN, V_TURN, V_LAB_IN, V_LAB, V_CRAWL },
    busy,
    overArm: overArmOf,
    gateAt: GATE,
  })
  // the boom at factory time T: the trucks' passes and the visitors', merged the
  // same way (a short gap keeps the arm up)
  const boomAt = (T) => {
    if (!arrivals.started()) return boomK(T)
    const k = Math.floor(T / CYCLE)
    const w = []
    for (const kk of [k - 1, k, k + 1, k + 2]) for (const [a, b] of GATE_PASSES) w.push([a + kk * CYCLE - BOOM_M, b + kk * CYCLE + BOOM_M])
    for (const [a, b] of arrivals.windowsNear(T)) w.push([a - BOOM_M, b + BOOM_M])
    w.sort((x, y) => x[0] - y[0])
    let kb = 0
    let cur = null
    const fold = () => cur && (kb = Math.max(kb, smooth(cur[0] - BOOM_UP, cur[0], T) * (1 - smooth(cur[1], cur[1] + BOOM_DOWN, T))))
    for (const x of w) {
      if (cur && x[0] - cur[1] < BOOM_UP + BOOM_DOWN) cur[1] = Math.max(cur[1], x[1])
      else {
        fold()
        cur = [...x]
      }
    }
    fold()
    return kb
  }

  // dev: the whole route as poses every few cm, for a clearance sweep
  const truckSweep = () => {
    const out = []
    for (const [T, dir] of [[LEG_IN, 1], [LEG_BACK, -1], [LEG_OUT, 1]])
      for (let d = 0; d <= T.total; d += 0.05) {
        const p = fromLeg(T, d, dir, 0)
        out.push([p.x, p.z, p.hx, p.hz])
      }
    return out
  }
  const doorOpen = (c) => smooth(T_IN, T_IN + T_DOOR, c) * (1 - smooth(T_LEAVE - 0.8, T_LEAVE, c))

  // a box's place on its route, dist units after the head of the line
  function onRoute(st, dist) {
    if (dist <= st.sB) {
      main.at(dist, at)
      return { x: at.x, z: at.z, yaw: yawOf(at.dx, at.dz), kick: 0 }
    }
    const u = Math.min(st.len, dist - st.sB)
    main.at(st.sB, at)
    if (st.path) {
      // round the spur's corner the box turns with the belt
      const yaw = yawOf(at.dx, at.dz)
      st.path.at(u, at)
      return { x: at.x, z: at.z, yaw: yaw + yawOf(at.dx, at.dz) - yawOf(st.d[0], st.d[1]), kick: u }
    }
    return { x: st.b0[0] + st.d[0] * u, z: st.b0[1] + st.d[1] * u, yaw: yawOf(at.dx, at.dz), kick: u }
  }

  // how many boxes a station has finished with by time t
  function done(st, t) {
    const first = T_OPEN + st.k * GAP + WALK + st.route / SPEED + UNPACK
    return t < first ? 0 : Math.floor((t - first) / CYCLE) + 1
  }

  /* The unpack, tau seconds after the box reached the end of its spur: reach, lift
     it off and set it down, open the flaps, take the part out, turn and load it into
     the station, turn back, flatten the box, drop it in the cage. */
  const LOAD_AT = 3.3 // the end of kLoad below
  // a box for the foundation: down with the lift
  function goUnder(st, tau, slot, target) {
    const p = sinkAt(tau)
    st.table = Math.max(st.table, p.table)
    if (tau < UNDER_S) target.put(slot, place(st.e[0], BELT.h - p.down, st.e[1], st.yawIn))
  }
  for (const st of liftSts) st.yawIn = onRoute(st, st.route + HEAD).yaw // how a box lies on its lift
  // while a project is up, its own boxes go in below too: its deck is out of reach
  const isUp = (st, at) => at >= st.from && at < st.to
  function unpack(st, tau, slot, target, t) {
    const wk = st.wk
    // a carry station's worker walks the part to the machine and back (2.0-4.15 s),
    // so the box is flattened and caged half a second later
    const C = st.carry
    const late = C ? 0.5 : 0
    const toEnd = yawOf(st.e[0] - st.wp[0], st.e[1] - st.wp[1])
    const toDrop = yawOf(st.drop[0] - st.wp[0], st.drop[1] - st.wp[1])
    const toLoad = yawOf(st.load[0] - st.wp[0], st.load[2] - st.wp[1])
    const toCage = yawOf(st.cage[0] - st.wp[0], st.cage[1] - st.wp[1])
    const kLift = ease((tau - 0.35) / 0.7)
    const kOpen = ease((tau - 1.15) / 0.45)
    const kOut = ease((tau - 1.65) / 0.45)
    const kLoad = C ? ease((tau - 2.85) / 0.45) : ease((tau - 2.2) / 1.1)
    const kFlat = ease((tau - 3.7 - late) / 0.5)
    const kCage = ease((tau - 4.4 - late) / 0.8)
    let yaw = turnTo(toEnd, toDrop, kLift)
    if (C) {
      const out = ease((tau - 2.0) / 0.8)
      const back = ease((tau - 3.35) / 0.8)
      const k = out * (1 - back)
      wk.group.position.x = lerp(st.wp[0], C[0], k)
      wk.group.position.z = lerp(st.wp[1], C[1], k)
      const there = yawOf(C[0] - st.wp[0], C[1] - st.wp[1])
      const atLoad = yawOf(st.load[0] - C[0], st.load[2] - C[1])
      yaw = turnTo(yaw, there, ease((tau - 1.9) / 0.3))
      yaw = turnTo(yaw, atLoad, ease((tau - 2.75) / 0.25))
      yaw = turnTo(yaw, there + Math.PI, ease((tau - 3.3) / 0.25))
      yaw = turnTo(yaw, toDrop, ease((tau - 4.1) / 0.35))
      // walking: out and back, the legs swinging with the distance covered
      const moving = (tau > 2.0 && tau < 2.8) || (tau > 3.35 && tau < 4.15)
      wk.state.walking = moving ? 1 : 0
      wk.state.step = (out + back) * 9
    } else {
      yaw = turnTo(yaw, toLoad, ease((tau - 2.2) / 0.5))
      yaw = turnTo(yaw, toDrop, ease((tau - 3.35) / 0.35))
    }
    yaw = turnTo(yaw, toCage, ease((tau - 4.4 - late) / 0.4))
    yaw = turnTo(yaw, toEnd, ease((tau - 5.2 - late * 0.4) / 0.4))
    wk.group.rotation.y = yaw
    wk.state.reach = Math.max(
      smooth(0, 0.35, tau) * (1 - smooth(1.05, 1.3, tau)),
      smooth(1.55, 1.75, tau) * (1 - smooth(3.2, 3.4, tau)),
      smooth(3.6 + late, 3.8 + late, tau) * (1 - smooth(5.0 + late * 0.6, 5.3 + late * 0.6, tau)),
    )
    const by = yawOf(st.dE[0], st.dE[1])
    if (kFlat < 1) {
      const x = lerp(st.e[0], st.drop[0], kLift)
      const z = lerp(st.e[1], st.drop[1], kLift)
      const y = lerp(BELT.h, st.dropY ?? 0, kLift) + Math.sin(kLift * Math.PI) * 0.18
      const sy = 1 - kFlat * 0.9
      // sealed until the flaps lift; from then on the open box, its lid gone
      if (kOpen > 0) opened.put(st.i, place(x, y, z, by, 1 + kFlat * 0.3, sy, 1))
      else target.put(slot, place(x, y, z, by, 1 + kFlat * 0.3, sy, 1))
      if (kOpen > 0 && kFlat < 0.5) {
        // the two flaps swing up and out on the box's top edges
        const top = y + BOX.h * sy
        for (const s of [-1, 1]) {
          const ox = s * Math.sin(by) * (BOX.d / 2)
          const oz = s * Math.cos(by) * (BOX.d / 2)
          flaps.put(st.i * 2 + (s > 0 ? 1 : 0), place(x + ox, top, z + oz, by + (s > 0 ? Math.PI : 0), 1, 1, 1, -kOpen * 2.2))
        }
      }
    } else if (kCage < 1) {
      const n = 1 + (done(st, t) % 4)
      const x = lerp(st.drop[0], st.cage[0], kCage)
      const z = lerp(st.drop[1], st.cage[1], kCage)
      const y = lerp(0.02 + (st.dropY ?? 0), 0.04 + n * 0.022, kCage) + Math.sin(kCage * Math.PI) * 0.15
      flats.put(st.i * 5 + 4, place(x, y, z, st.cageYaw ?? 0))
    }
    // the part rises out of the box, flies into the station and settles there
    if (kOut > 0 && tau < 3.6) {
      const p = PARTS[st.part]
      let x, y, z
      if (C) {
        // out of the box into the hands (in front of the chest), carried, then in
        const g = wk.group
        const hx = g.position.x + Math.sin(g.rotation.y) * 0.17
        const hz = g.position.z + Math.cos(g.rotation.y) * 0.17
        const kHand = ease((tau - 1.65) / 0.4)
        x = lerp(lerp(st.drop[0], hx, kHand), st.load[0], kLoad)
        z = lerp(lerp(st.drop[1], hz, kHand), st.load[2], kLoad)
        const fy = st.dropY ?? 0 // the floor it is unpacked on
        y = lerp(lerp(fy + 0.1 + kOut * 0.25, fy + 0.34, kHand), st.load[1], kLoad)
      } else {
        x = lerp(st.drop[0], st.load[0], kLoad)
        z = lerp(st.drop[1], st.load[2], kLoad)
        y = lerp(0.1 + kOut * 0.25, st.load[1], kLoad) + Math.sin(kLoad * Math.PI) * 0.22
      }
      y += st.up * kLoad
      const k = 1 - smooth(3.3, 3.6, tau)
      const b = p.kind === 'block' ? blocks : rounds
      b.put(st.i, place(x, y, z, lerp(by, toLoad, kLoad), p.s[0] * k, p.s[1] * k, p.s[2] * k))
    }
  }

  /* the drone deliveries */
  const droneSt = stations.find((x) => x.id === DRONE_TO)
  // when the drone's box goes into its machine, in its cycle's time (past CYCLE: it
  // goes in early the next cycle, before that cycle's own box)
  const dRoute = (pd) => droneSt.sB + droneSt.len - pd.s // from a pad's join to the end of the spur
  const D_LOAD = D_ON + dRoute(PADS[0]) / SPEED + LOAD_AT
  // how many drone boxes have gone in by time T: delivery counts stay one apart, so
  // the machine's answer to each (the coin's quarter turn) carries on in step
  const dronesBy = (T) => {
    const d = Math.floor((T - D_LOAD) / CYCLE)
    return d < 0 ? 0 : Math.floor(d / DRONE_EVERY) + 1
  }
  const fly = { x: 0, z: 0, dx: 1, dz: 0, y: 0, on: false }
  const cp = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, line: 0, box: -1 }
  const HOOK_Y = () => cp.y - DRONE.hook
  const SNUG = 0.05 // the line's length with the box drawn up under the body
  // the courier's pose lc s into a delivery's cycle, and where its box hangs
  function courierPose(lc, pd = PADS[0]) {
    const PAD_BOX = pd.box
    cp.pitch = cp.roll = 0
    cp.box = -1
    if (lc < D_HOVER) {
      const u = (lc - D_IN) / (D_HOVER - D_IN)
      approach(D_FROM, PAD_BOX, D_CRUISE, D_HOVER_Y, u, fly)
      cp.x = fly.x
      cp.z = fly.z
      cp.y = fly.y
      cp.yaw = turnTo(Math.atan2(-fly.dz, fly.dx), HOVER_YAW, ease((u - 0.7) / 0.3))
      cp.pitch = -0.09 * fly.speed
      cp.line = SNUG
    } else if (lc < D_UP) {
      cp.x = PAD_BOX[0]
      cp.z = PAD_BOX[1]
      cp.y = D_HOVER_Y + Math.sin(lc * 2.3) * 0.012
      cp.yaw = HOVER_YAW
      // the box goes down on the line, and once it is let go the line reels in
      const top = HOOK_Y() - SNUG
      const down = lerp(top, BELT.h + BOX.h, ease((lc - D_HOVER - 0.2) / (D_DOWN - D_HOVER - 0.2)))
      cp.line = lc < D_REEL ? HOOK_Y() - down : lerp(HOOK_Y() - down, SNUG * 0.6, ease((lc - D_REEL) / (D_UP - D_REEL)))
    } else {
      const u = (lc - D_UP) / (D_OUT - D_UP)
      approach(D_TO, PAD_BOX, D_CRUISE, D_HOVER_Y, 1 - u, fly)
      cp.x = fly.x
      cp.z = fly.z
      cp.y = fly.y
      cp.yaw = turnTo(HOVER_YAW, Math.atan2(fly.dz, -fly.dx), ease((u - 0.12) / 0.25)) // the path's tangent points back to the pad
      cp.pitch = -0.09 * fly.speed * smooth(0.1, 0.3, u)
      cp.line = SNUG * 0.6
    }
    return cp
  }
  // the courier's body at factory time T, or null when it isn't flying
  function courierAt(T) {
    const cy = Math.floor(T / CYCLE)
    for (const c of [cy, cy - 1]) {
      if (c < 0 || c % DRONE_EVERY) continue
      const lc = T - c * CYCLE
      if (lc >= D_IN && lc < D_OUT) return { ...courierPose(lc, PADS[padOf(c)]) }
    }
    return null
  }
  // the fly-by, less any pass that would come within 1.2 of the courier
  // (memoised by slot, so seek works)
  const flyOk = new Map()
  // the printed drone's body at factory time T (printshapes.js), once it is up and
  // away from the printer, or null: every fifth delivery there prints one
  const loadAt = (id) => {
    const st = stations.find((x) => x.id === id)
    return T_OPEN + st.k * GAP + WALK + st.route / SPEED + LOAD_AT // in its cycle's time, may run past CYCLE
  }
  const pLoad = loadAt('printer')
  const pf = {}
  function printedAt(T) {
    const n = Math.floor((T - pLoad) / CYCLE)
    if (n < 0 || !flies(n)) return null
    if (!printedFlight(T - pLoad - n * CYCLE, pf).on || pf.y < 1.8) return null
    const [x, z] = layout.printer
    return { x: x + pf.x, y: PLINTH_TOP + 0.36 + pf.y, z: z + pf.z }
  }
  function flyAt(T, out) {
    const i = flySlot(T)
    if (!flyOk.has(i)) {
      let ok = true
      const f = {}
      for (let u = i * 30; u < (i + 1) * 30 + 30 && ok; u += 0.1) {
        if (flySlot(u) !== i || !flyBy(u, f).on) continue
        for (const c of [courierAt(u), printedAt(u)]) if (c && Math.hypot(f.x - c.x, f.y - c.y, f.z - c.z) < 1.2) ok = false
      }
      flyOk.set(i, ok)
    }
    flyBy(T, out)
    if (!flyOk.get(i)) out.on = false
    return out
  }

  function live(t, still = false) {
    const run = t * SPEED
    scrollTread(run)
    batches.forEach((b) => b.begin())
    const cyc = Math.floor(t / CYCLE)
    const c = t - cyc * CYCLE

    /* the trucks: this cycle's, the last one's driving off, the next one's coming in */
    let tp = pose // this cycle's
    let gap = Infinity
    near.x = GATE[0]
    near.z = GATE[1] + 3
    let wi = 0
    trucks.forEach((tk) => (tk.group.visible = false))
    for (const dk of [-1, 0, 1]) {
      const k = cyc + dk
      if (k < 0 || (still && dk)) continue // the reduced-motion still: only the parked truck
      const p = truckPose((still ? T_LEAVE - 1 : c) - dk * CYCLE, tposes[dk + 1]) // the still keeps it at the dock, its door open
      if (dk === 0) tp = p
      if (!p.on) continue
      const tk = trucks[k % 2]
      tk.group.position.set(p.x, 0, p.z)
      tk.group.rotation.y = Math.atan2(-p.hz, p.hx)
      tk.group.visible = true
      // its wheels: all roll by the distance driven (backwards in reverse); the
      // front pair also steer
      truckM.compose(P.set(p.x, 0, p.z), Q.setFromEuler(E.set(0, tk.group.rotation.y, 0)), S.copy(tk.group.scale))
      const roll = -p.odo / WHEEL_R
      for (const ax of AXLES)
        for (const sd of [-1, 1]) {
          const steer = ax === AXLES[2] ? -p.delta : 0
          wheelM.compose(P.set(ax, WHEEL_R, sd * (TRUCK.w / 2 - 0.08)), Q.setFromEuler(E.set(0, steer, roll, 'YZX')), S.set(1, 1, 1))
          wheels.put(wi++, wheelM.premultiply(truckM))
        }
      // the barrier arm lifts as a truck comes near the gate and drops once it is
      // clear: the gap is from the gate to the nearest point of its centre line
      const ax = p.x - (p.hx * TRUCK.len) / 2
      const az = p.z - (p.hz * TRUCK.len) / 2
      const kk = Math.max(0, Math.min(TRUCK.len, (GATE[0] - ax) * p.hx + (GATE[1] - az) * p.hz))
      const gp = Math.hypot(GATE[0] - (ax + p.hx * kk), GATE[1] - (az + p.hz * kk))
      if (gp < gap) {
        gap = gp
        near.x = p.x
        near.z = p.z
      }
      // the door rolls up into the roof: the top edge stays put, the panel shortens
      const sy = Math.max(0.0001, 1 - doorOpen((still ? T_LEAVE - 1 : c) - dk * CYCLE) * 0.92)
      tk.door.scale.y = sy
      tk.door.position.y = tk.y0 + tk.H - 0.02 - (sy * (tk.H - 0.04)) / 2
    }
    // the visitors' car or bus, and the visitors; the guard watches the vehicle
    // nearest the gate, theirs or a truck
    for (const f of arrivals.draw(t, still)) {
      const ax = f.x - (f.hx * f.len) / 2
      const az = f.z - (f.hz * f.len) / 2
      const kk = Math.max(0, Math.min(f.len, (GATE[0] - ax) * f.hx + (GATE[1] - az) * f.hz))
      const gp = Math.hypot(GATE[0] - (ax + f.hx * kk), GATE[1] - (az + f.hz * kk))
      if (gp < gap) {
        gap = gp
        near.x = f.x
        near.z = f.z
      }
    }
    const bk = still ? 0 : boomAt(t)
    arm.rotation.x = -1.35 * bk
    /* the gate guard */
    crew(t, bk, still)
    traffic.draw(t, still)

    /* every box of this cycle and the two before it */
    for (const st of stations) {
      st.since = Infinity
      st.n = 0
      st.table = 0
    }
    let scanK = 0
    const kicks = new Float32Array(N)
    const busy = new Uint8Array(N)
    for (let back = 2; back >= 0; back--) {
      const cy = cyc - back
      if (cy < 0) continue
      const base = cy * CYCLE
      for (const st of order) {
        const pick = base + T_OPEN + st.k * GAP
        const put = pick + WALK
        const arrive = put + st.route / SPEED
        const slot = mod(cy, 3) * N + st.k
        const target = focus === st.id ? hot : boxes
        if (t < pick) {
          // still in the truck
          if (back === 0 && tp.on) {
            const row = Math.floor(st.k / 3)
            const col = (st.k % 3) - 1
            // in the load bed, carried along with the truck
            const lx = -TRUCK.len / 2 + 0.16 + row * 0.25 // four rows of three, inside the box
            const lz = col * 0.27
            const yaw = Math.atan2(-tp.hz, tp.hx)
            boxes.put(slot, place(tp.x + lx * tp.hx - lz * tp.hz, 0.3, tp.z + lx * tp.hz + lz * tp.hx, Math.PI / 2 + yaw))
          }
        } else if (t < put) {
          // in a carrier's hands
          const u = ease((t - pick) / WALK)
          target.put(slot, place(lerp(xA, xB, u) - 0.12, 0.12, DOCK.z + carriers[st.k % 2].oz, Math.PI / 2))
        } else if (t < arrive) {
          const p = onRoute(st, HEAD + (t - put) * SPEED)
          target.put(slot, place(p.x, BELT.h, p.z, p.yaw))
          scanK = Math.max(scanK, 1 - smooth(0.04, 0.22, Math.abs(HEAD + (t - put) * SPEED - sScan)))
          kicks[st.i] = Math.max(kicks[st.i], p.kick)
        }
        // the part goes into the machine LOAD_AT s into the unpack: the machine's cue
        const load = arrive + LOAD_AT
        if (t >= load) {
          st.since = t - load
          st.n = st === droneSt ? cy + dronesBy(load) : cy
        }
        // the reduced-motion still holds the gardener at the lemon tree, can out
        if (isUp(st, arrive)) {
          if (t >= arrive) goUnder(st, t - arrive, slot, target)
        } else if (t >= arrive && t - arrive < UNPACK && !(still && st === gst)) {
          busy[st.i] = 1
          unpack(st, t - arrive, slot, target, t)
        }
      }
    }

    /* the boxes for the foundations: first off the truck. One goes to a project's lift,
       each in turn, and one down the office's ramp */
    let shove = 0
    for (let back = 2; back >= 0; back--) {
      const cy = cyc - back
      if (cy < 0) continue
      const st = byStation[UNDER[cy % UNDER.length]]
      for (let i = 0; i < DOWN; i++) {
        const pick = cy * CYCLE + T_OPEN - (i + 1) * GAP
        const slot = N * 3 + 2 + mod(cy, 3) * DOWN + i
        if (t < pick) continue
        if (t < pick + WALK) {
          boxes.put(slot, place(lerp(xA, xB, ease((t - pick) / WALK)) - 0.12, 0.12, DOCK.z + carriers[mod(-1 - i, 2)].oz, Math.PI / 2))
          continue
        }
        const dist = HEAD + (t - pick - WALK) * SPEED
        scanK = Math.max(scanK, 1 - smooth(0.04, 0.22, Math.abs(dist - sScan)))
        if (i) {
          if (dist < st.route + HEAD) {
            const p = onRoute(st, dist)
            boxes.put(slot, place(p.x, BELT.h, p.z, p.yaw))
            kicks[st.i] = Math.max(kicks[st.i], p.kick)
          } else goUnder(st, (dist - st.route - HEAD) / SPEED, slot, boxes)
          continue
        }
        const d = dist - RAMP_S
        if (d <= 0) {
          main.at(dist, at)
          boxes.put(slot, place(at.x, BELT.h, at.z, yawOf(at.dx, at.dz)))
        } else if (d < FLAT + SHOWN) {
          const p = rideAt(d)
          if (d < 0.8) shove = d
          boxes.put(slot, place(p.x, p.y, RAMP.z, 0, 1, 1, 1, 0, p.tilt))
        }
      }
    }
    {
      const out = shove > 0 ? Math.min(1, shove / (BELT.w * 0.8)) * (1 - smooth(BELT.w * 1.1, BELT.w * 1.1 + 0.25, shove)) : 0
      const reach = 0.02 + out * (BELT.w + 0.06)
      paddles.put(N + PADS.length, place(RAMP_HOUSING - reach, BELT.h + 0.08, RAMP.z, yawOf(-1, 0)))
      rounds.put(N + N + PADS.length, rodTo(RAMP_HOUSING, RAMP.z, -1, 0, reach))
    }

    /* the drones: the courier's delivery (this cycle's, or the last one's box still
       riding), and the fly-by */
    const reach = PADS.map(() => 0.02)
    let worker = { yaw: toPad, reach: 0, look: 0, wave: 0 }
    courier.group.visible = false
    if (still) {
      // parked on the pad, rotors still
      courier.group.visible = true
      courier.group.position.set(PADS[0].x, BELT.h + DRONE.feet, PADS[0].z)
      courier.group.rotation.set(0, 0, 0)
      courier.spin(0)
      courier.reel(0)
    } else
      for (let back = 1; back >= 0; back--) {
        const cy = cyc - back
        if (cy < 0 || cy % DRONE_EVERY) continue
        const base = cy * CYCLE
        const lc = t - base // may run on past CYCLE, into the next cycle
        const slot = N * 3 + ((cy / DRONE_EVERY) % 2)
        const target = focus === DRONE_TO ? hot : boxes
        const st = droneSt
        const pi = padOf(cy)
        const pd = PADS[pi]
        const PAD_BOX = pd.box
        const [px, pz] = pd.push
        if (lc >= D_IN && lc < D_OUT) {
          const p = courierPose(lc, pd)
          courier.group.visible = true
          courier.group.position.set(p.x, p.y, p.z)
          courier.group.rotation.set(p.roll, p.yaw, p.pitch, 'YXZ')
          courier.spin(t * 26)
          courier.reel(p.line)
          if (lc < D_DOWN) target.put(slot, place(p.x, HOOK_Y() - p.line - BOX.h, p.z, p.yaw - Math.PI / 2))
          // the pad's hand watches it in, checks the box, and waves it off
          const dx = p.x - PAD_WORKER[0]
          const dz = p.z - PAD_WORKER[1]
          const watch = smooth(D_IN + 2.5, D_IN + 3.5, lc) * (1 - smooth(D_UP + 2.2, D_UP + 3, lc))
          const check = smooth(D_DOWN + 0.1, D_DOWN + 0.4, lc) * (1 - smooth(D_UP - 0.2, D_UP + 0.1, lc))
          worker.yaw = turnTo(toPad, yawOf(dx, dz), watch * (1 - check))
          worker.look = watch * (1 - check) * Math.min(1, Math.atan2(p.y - 0.33, Math.hypot(dx, dz)) / 1.1)
          worker.reach = pi === 0 ? check : 0 // the other pad is across the belt: only watches
          worker.wave = smooth(D_UP + 0.2, D_UP + 0.5, lc) * (1 - smooth(D_UP + 1.8, D_UP + 2.2, lc))
        }
        // the paddle's reach from the housing to the box's back face at a distance
        // u along the push
        const H = (pd.box[0] - pd.housing[0]) * px // housing to the box's centre
        const behind = (u) => Math.max(0.02, H + u - BOX.w / 2 - 0.02)
        const yaw = yawOf(0, -1) // as the boxes ride the left run
        const far = (LINE_X - pd.box[0]) * px // to the belt's centre
        if (lc >= D_DOWN && lc < D_PUSH) {
          target.put(slot, place(PAD_BOX[0], BELT.h, PAD_BOX[1], yaw))
          reach[pi] = lerp(0.02, behind(0), ease((lc - D_PUSH + 0.6) / 0.5))
        } else if (lc >= D_PUSH && lc < D_ON) {
          // shoved off the pad, over the lip and onto the line
          const u = far * ease((lc - D_PUSH) / (D_ON - D_PUSH - 0.1))
          target.put(slot, place(PAD_BOX[0] + px * u, BELT.h, PAD_BOX[1], yaw))
          reach[pi] = behind(u)
        } else if (lc >= D_ON && lc < D_ON + 0.6) reach[pi] = behind(far) * (1 - ease((lc - D_ON) / 0.6))
        // then it is one more box on the line, bound for DRONE_TO
        const arrive = base + D_ON + dRoute(pd) / SPEED
        if (lc >= D_ON && t < arrive) {
          const d = pd.s + (lc - D_ON) * SPEED
          const p = onRoute(st, d)
          target.put(slot, place(p.x, BELT.h, p.z, p.yaw))
          scanK = Math.max(scanK, 1 - smooth(0.04, 0.22, Math.abs(d - sScan)))
          kicks[st.i] = Math.max(kicks[st.i], p.kick)
        }
        const load = arrive + LOAD_AT
        if (t >= load && t - load < st.since) {
          st.since = t - load
          st.n = cy + dronesBy(load) // its own count, between the cycle's two coins
        }
        if (isUp(st, arrive)) {
          if (t >= arrive) goUnder(st, t - arrive, slot, target)
        } else if (t >= arrive && t - arrive < UNPACK) {
          busy[st.i] = 1
          unpack(st, t - arrive, slot, target, t)
        }
      }
    padWorker.group.rotation.y = worker.yaw
    padWorker.state.reach = worker.reach
    padWorker.state.look = worker.look
    padWorker.state.wave = worker.wave
    // the pusher's paddle, and its rod run out of the housing
    PADS.forEach((pd, i) => {
      const [px, pz] = pd.push
      const r = reach[i]
      paddles.put(N + i, place(pd.housing[0] + px * r, BELT.h + 0.08, pd.housing[1] + pz * r, yawOf(px, pz)))
      rounds.put(N + N + i, rodTo(pd.housing[0], pd.housing[1], px, pz, r))
    })
    // the fly-by
    flyer.group.visible = false
    if (!still && flyAt(t, fly).on) {
      flyer.group.visible = true
      flyer.group.position.set(fly.x, fly.y, fly.z)
      flyer.group.rotation.set(fly.roll, fly.yaw, fly.pitch, 'YXZ')
      flyer.spin(t * 26 + 1)
      flyer.reel(0)
    }

    liftSts.forEach((st, k) => tables.put(k, place(st.e[0], BELT.h - st.table, st.e[1])))

    /* pushers sweep across as their box is shoved, then draw back */
    for (const st of stations) {
      const k = kicks[st.i]
      const out = k > 0 ? Math.min(1, k / (BELT.w * 0.8)) * (1 - smooth(BELT.w * 1.1, BELT.w * 1.1 + 0.25, k)) : 0
      const reach = 0.02 + out * (BELT.w + 0.06)
      paddles.put(st.i, place(st.hx + st.d[0] * reach, BELT.h + 0.08, st.hz + st.d[1] * reach, yawOf(st.d[0], st.d[1])))
      rounds.put(N + st.i, rodTo(st.hx, st.hz, st.d[0], st.d[1], reach))
      if (!busy[st.i]) {
        st.wk.state.reach = 0
        st.wk.group.rotation.y = yawOf(st.e[0] - st.wp[0], st.e[1] - st.wp[1])
        if (st.carry) {
          // back at the spur's end between deliveries (and after a seek)
          st.wk.group.position.x = st.wp[0]
          st.wk.group.position.z = st.wp[1]
          st.wk.state.walking = 0
        }
        if (st === gst) tend(still ? null : mod(t - (T_OPEN + st.k * GAP + WALK + st.route / SPEED), CYCLE))
      } else if (st === gst) {
        const S = st.wk.state // the can stays down while a box is unpacked
        S.hold = S.kneel = S.water = S.prune = S.pat = S.pick = 0
        canPark.scale.setScalar(SIZE)
      }
    }

    /* the carriers: truck to line head with a box, back empty */
    carriers.forEach((cr, j) => {
      let u = -1
      let carrying = false
      for (const st of carried) {
        if (mod(st.k, 2) !== j) continue
        const pick = T_OPEN + st.k * GAP
        if (c >= pick && c < pick + WALK) {
          u = ease((c - pick) / WALK)
          carrying = true
        } else if (c >= pick + WALK && c < pick + 2 * WALK) u = 1 - ease((c - pick - WALK) / WALK)
      }
      const moving = u >= 0
      const x = moving ? lerp(xA, xB, u) : xA
      cr.wk.group.position.set(x, 0.05 * smooth(DOCK.x - 0.6, DOCK.x - 0.5, x), DOCK.z + cr.oz) // up on the dock plate
      cr.wk.group.rotation.y = carrying ? -Math.PI / 2 : Math.PI / 2
      cr.wk.state.moving = moving
      cr.wk.state.carrying = carrying
    })

    /* the mail: off the truck last, along the whole line, then walked to Henry */
    {
      const L = mailPath.total
      const walk = L / MAIL_SPEED
      let dist = 0
      let moving = false
      let carrying = false
      let returning = false
      let letter = null // where the letter is drawn, if anywhere
      for (let back = 2; back >= 0; back--) {
        const cy = cyc - back
        if (cy < 0) continue
        const pick = cy * CYCLE + T_OPEN + mail.k * GAP
        const put = pick + WALK
        const arrive = put + mail.route / SPEED
        if (t >= pick && t < put) {
          const u = ease((t - pick) / WALK)
          letter = [lerp(xA, xB, u) - 0.12, 0.18, DOCK.z + carriers[mail.k % 2].oz, Math.PI / 2]
        } else if (t >= put && t < arrive) {
          main.at(HEAD + (t - put) * SPEED, at)
          letter = [at.x, BELT.h, at.z, yawOf(at.dx, at.dz)]
          scanK = Math.max(scanK, 1 - smooth(0.04, 0.22, Math.abs(HEAD + (t - put) * SPEED - sScan)))
        } else if (t >= arrive) {
          const lt = t - arrive
          const tUp = 0.6
          if (lt < tUp) {
            // picked up off the end of the line
            main.at(HEAD + mail.route, at)
            const k = ease(lt / tUp)
            letter = [lerp(at.x, MAIL_ROUTE[0][0] - 0.02, k), lerp(BELT.h, 0.2, k), lerp(at.z, MAIL_ROUTE[0][1] - 0.11, k), 0]
            mailer.state.reach = 1
          } else if (lt < tUp + walk) {
            dist = (lt - tUp) * MAIL_SPEED
            moving = carrying = true
          } else if (lt < tUp + walk + 0.9) {
            dist = L
            const k = ease((lt - tUp - walk) / 0.6)
            mailPath.at(L, at)
            letter = [lerp(at.x - 0.11, MAIL_DESK[0], k), lerp(0.2, MAIL_DESK[1], k) + Math.sin(k * Math.PI) * 0.08, lerp(at.z, MAIL_DESK[2], k), 0.3]
          } else if (lt < tUp + 2 * walk + 0.9) {
            dist = L - (lt - tUp - walk - 0.9) * MAIL_SPEED
            moving = returning = true
          }
          if (lt >= tUp + walk + 0.6 && lt < tUp + walk + 9) letter = [MAIL_DESK[0], MAIL_DESK[1], MAIL_DESK[2], 0.3]
        }
      }
      mailPath.at(dist, at)
      mailer.group.position.set(at.x, 0, at.z)
      let yaw = yawOf(at.dx, at.dz) + (returning ? Math.PI : 0)
      if (!moving) yaw = dist >= L ? yawOf(MAIL_DESK[0] - at.x, MAIL_DESK[2] - at.z) : Math.PI // waiting, facing the line's end
      mailer.group.rotation.y = yaw
      mailer.state.moving = moving
      mailer.state.carrying = carrying
      if (carrying) letter = [at.x + Math.sin(yaw) * 0.11, 0.2, at.z + Math.cos(yaw) * 0.11, yaw]
      if (letter) blocks.put(N, place(letter[0], letter[1], letter[2], letter[3], 0.16, 0.014, 0.11))
    }

    scan.set(scanK)

    /* returns cages: one more flat for each box unpacked, up to four */
    for (const st of stations) {
      const n = done(st, t)
      const count = n === 0 ? 0 : 1 + ((n - 1) % 4)
      for (let k = 0; k < count; k++) flats.put(st.i * 5 + k, place(st.cage[0], 0.035 + k * 0.022, st.cage[1], (st.cageYaw ?? 0) + 0.08 * k - 0.1))
    }

    batches.forEach((b) => b.end())
  }

  // Every frame is the steady state: boxes from this cycle and the two before are
  // drawn, so the line is never empty. The page opens at OPEN_C into a cycle, when
  // the most boxes are out (6-9 riding, 2-3 being unpacked) and the truck is still
  // at the bay; it leaves a few seconds in and the next one arrives ~12 s later.
  const OPEN_C = 20
  // reduced motion: freeze on the busiest frame, the truck parked with its door open
  const STILL_T = CYCLE * 4 + 23.5
  live(STILL_T, true)
  // dev: nine cycles from the page's opening, every 0.05 s: no two vehicles (the
  // trucks included) ever touch
  if (import.meta.env.DEV) {
    const hits = new Map()
    let n = 0
    const seen = new Set()
    const p = newPose()
    for (let T = CYCLE * 3 + OPEN_C; T < CYCLE * 12 + OPEN_C; T += 0.05) {
      const all = traffic.footprints(T)
      n = Math.max(n, all.length)
      traffic.onRoad(T).forEach((car) => seen.add(car))
      const k = Math.floor(T / CYCLE)
      for (const kk of [k - 1, k, k + 1]) if (truckPose(T - kk * CYCLE, p).on) all.push({ ...footOf(p), truck: kk })
      for (let i = 0; i < all.length; i++)
        for (let j = i + 1; j < all.length; j++)
          if (overlap(all[i], all[j], 0.02)) {
            const key = `${all[i].truck ?? 'car'}-${all[j].truck ?? 'car'}`
            if (!hits.has(key)) hits.set(key, `${key} at T ${T.toFixed(1)} (${all[i].x.toFixed(1)},${all[i].z.toFixed(1)})`)
          }
    }
    console.info(hits.size ? `[traffic] ${hits.size} overlaps:\n${[...hits.values()].join('\n')}` : `[traffic] clear (${seen.size} vehicles over nine cycles, up to ${n} at once; ${traffic.dropped.length} left out to keep clear of the trucks)`)
  }
  return {
    parts,
    workers,
    live: (t, still) => (still ? live(STILL_T, true) : live(t + CYCLE * 3 + OPEN_C)), // open mid-shift
    // seconds since the latest part went into an item's machine, and a count of
    // parts so far, for the machines to answer each delivery
    loads(id) {
      const st = stations.find((x) => x.id === id)
      return st ? { since: st.since, n: st.n } : { since: Infinity, n: 0 }
    },
    truckSweep,
    // dev: the drones' flights as [x, y0, y1, z] (the span of drone and load), for a
    // clearance check: the fly-by's passes over an hour, the courier's runs in and
    // out (not its hover over the pad)
    droneSweep() {
      const out = []
      const fo = {}
      for (let T = 0; T < 3600; T += 0.1) if (flyAt(T, fo).on) out.push([fo.x, fo.y - 0.09, fo.y + 0.08, fo.z])
      for (const pd of PADS)
        for (let lc = D_IN; lc < D_OUT; lc += 0.05) {
          if (lc > D_HOVER - 1.2 && lc < D_UP + 1.2) continue
          const p = courierPose(lc, pd)
          out.push([p.x, p.y - DRONE.hook - p.line - BOX.h, p.y + 0.08, p.z])
        }
      // the printed drone, once it leaves the air over its printer
      for (let T = 0; T < CYCLE * 6; T += 0.05) {
        const p = printedAt(T)
        if (p && pf.away) out.push([p.x, p.y, p.y + 0.17, p.z])
      }
      return out
    },
    courierAt, // dev
    // dev: seconds since the Boeing bay's launch delivery at factory time T, or -1
    launchSince(T) {
      const n = Math.floor((T - loadAt('boeing')) / CYCLE)
      return n < 0 || n % LAUNCH_EVERY ? -1 : T - loadAt('boeing') - n * CYCLE
    },
    printedAt, // dev: the drone the 3D printer made, in flight
    flyAt, // the fly-by as drawn
    // for the fire drill: factory time from world time, when a station's part goes
    // into its machine within a cycle, and the station's worker
    clock: (t) => t + CYCLE * 3 + OPEN_C,
    // the visitors (arrivals.js): start(count, world time) once the week's count is
    // in; check() is the dev sweep of their vehicles against the trucks, the
    // traffic and the boom
    arrivals: {
      start: (count, t, still) => arrivals.start(count, still ? STILL_T : t + CYCLE * 3 + OPEN_C),
      started: arrivals.started,
      mode: arrivals.mode,
      timetable: arrivals.timetable,
      sweep: arrivals.sweep,
      reset: arrivals.reset,
      visitors: arrivals.visitors,
      check(t0, span) {
        const hits = new Map()
        let n = 0
        let late = null
        const p = newPose()
        for (let T = t0; T < t0 + span; T += 0.05) {
          const ours = arrivals.footprints(T)
          if (!ours.length) continue
          const others = traffic.footprints(T).map((f) => ({ ...f, who: 'car' }))
          const k = Math.floor(T / CYCLE)
          for (const kk of [k - 1, k, k + 1]) if (truckPose(T - kk * CYCLE, p).on) others.push({ ...footOf(p), who: `truck ${kk}` })
          for (const f of ours) {
            n++
            for (const g of [...others, ...ours.filter((x) => x !== f)]) if (overlap(f, g, 0.02) && !hits.has(g.who ?? 'ours')) hits.set(g.who ?? 'ours', `${g.who ?? 'our other vehicle'} at T ${T.toFixed(2)} (${f.x.toFixed(2)},${f.z.toFixed(2)} vs ${g.x.toFixed(2)},${g.z.toFixed(2)}; busy ${busy(T, f)})`)
            if (overArmOf(f, 0.05) && boomAt(T) < 0.999 && !late) late = T
          }
        }
        return { hits: [...hits.values()], late, samples: n }
      },
    },
    loadPhase(id) {
      return mod(loadAt(id), CYCLE)
    },
    stationWorker: (id) => stations.find((x) => x.id === id).wk,
    decks: [[DOCK.x - 0.27, DOCK.z, 0.5, 1.3, 0.05]], // raised floors people step onto: the dock plate
    truckNow: () => ({ ...tposes[1], delta: +((tposes[1].delta * 180) / Math.PI).toFixed(1) }), // dev
    dronesNow: () => Object.fromEntries([['courier', courier], ['flyer', flyer]].map(([k, d]) => [k, d.group.visible ? d.group.position.toArray().map((v) => +v.toFixed(2)) : null])), // dev
    carsAt: (T) => traffic.onRoad(T).map((car) => ({ kind: car.kind, ...traffic.at(car, T, {}) })), // dev: where the passing traffic is
    kerbPoints: import.meta.env.DEV ? kerbPoints(STOP_Z - (TRUCK.len / 2 - AXLE_R) - 0.5).filter((p) => Math.abs(p[0]) < 18) : [],
    gatePosts: [[GATE[0] - GATE_POST, GATE[1]], [GATE[0] + GATE_POST, GATE[1]]],
    // where the boxes for each project's foundation go down, and which way they go
    ways: { henry: { ramp: true, x: RAMP.hinge, z: RAMP.z, dx: -1, dz: 0, yaw: 0 }, ...Object.fromEntries(liftSts.map((st) => [st.id, { x: st.e[0], z: st.e[1], dx: st.dE[0], dz: st.dE[1], yaw: st.yawIn }])) },
    // the boxes on their way down to a project's foundation: seconds since each got to its
    // lift, or to the top of the ramp (from `before` seconds short of it, for `after`). While
    // a project is up its own boxes go down too; one the lift has no time for is left out
    incoming(id, T, before, after) {
      const st = byStation[id]
      const at = []
      for (let cy = Math.max(0, Math.floor(T / CYCLE) - 3); cy * CYCLE < T + 1; cy++) {
        const first = cy * CYCLE + T_OPEN + WALK
        if (!st) at.push(first - GAP + (RAMP_S - HEAD + FLAT) / SPEED)
        else {
          if (UNDER[cy % UNDER.length] === id && st.k > 1) at.push(first - 2 * GAP + st.route / SPEED)
          at.push(first + st.k * GAP + st.route / SPEED)
        }
      }
      return at.map((a) => T - a).filter((tau) => tau > -before && tau < after)
    },
    // dev: when the boxes for the foundations of cycle cy get there: at the ramp's top, and at the lift
    unders: (cy) => ({ ramp: cy * CYCLE + T_OPEN - GAP + WALK + (RAMP_S - HEAD) / SPEED, lift: cy * CYCLE + T_OPEN - 2 * GAP + WALK + byStation[UNDER[cy % UNDER.length]].route / SPEED, to: UNDER[cy % UNDER.length] }),
    // an item's machine has risen h off the floor, u of the way up (0 to 1), at time t
    lift(id, h, u, t) {
      const st = byStation[id]
      if (!st) return
      if (u > 0 && st.to !== Infinity) [st.from, st.to] = [t, Infinity]
      if (u === 0 && st.to === Infinity) st.to = t
      st.up = h
    },
    setFocus(id) {
      focus = id
    },
  }
}
