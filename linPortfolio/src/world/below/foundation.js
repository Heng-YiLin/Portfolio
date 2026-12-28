// A project's foundation: how it was built, straight under it (Henry's request: joined to
// the project in the lab, and the same size). The project rises on its plinth (world.js,
// `raise`) and this stands in the gap: a slab the plinth's own size, posts up to it, and
// one machine for each step (machines.js) round a small belt. The lab's boxes come in to an
// intake (down the lift or the ramp at the end of their belt, descent.js), which
// sends smaller ones round. Each stops at every machine in turn, and what they made goes
// up into the project.
//
// It is seen as a block cut out of the ground: the lab's floor comes up with the project,
// with the hole its boxes go down and the earth under it, and there is earth behind the
// foundation.
//
// Belts, boxes and people are the lab's, and so is the clock: it is all a function of T.
import { Box3, Group, LineBasicMaterial, Mesh, PlaneGeometry, Vector3 } from 'three'
import { ACCENT, INK, PAPER, box, clay, cyl, mergeStatic, paint, rbox } from '../kit.js'
import { createWorker, workerMeshes } from '../workers.js'
import { createInk } from '../ink.js'
import { createBatches } from '../batch.js'
import { BELT, SPEED, belt, beltBetween, bend, polyPath } from '../factory.js'
import { bare, clamp, ease, lerp, live, mod } from './parts.js'
import { PERIOD, machines } from './machines.js'
import { LIFT_R, PITCH_DOWN, RAMP, RAMP_H, RAMP_LEN } from '../descent.js'
import { ramp } from '../hatch.js'

const LANE = 0.17 // the belt's width here
const K = LANE / BELT.w // so everything that rides it is the lab's, this much smaller
const R = 0.35
const SLAB = 0.1
const FRONT = 0.17 // a strip along the front edge for people
const CRUST = 0.26 // the ground between the lab's floor and the foundation
const REACH = 0.44 // from the middle of the lift to the middle of the intake
const TAB = 0.26 // half the width of the floor round the way down
const FALL_S = 1.5 // the lift's trip down, with a box
const SLIDE_S = 0.5 // and the box's, off it and into the intake
const DROP_S = 1.4 // up to the project
const HOP = 0.5 // off the belt into a machine, or out of it
const STILL = PERIOD * 12 + 3.4 // the reduced-motion moment
const tape = clay(0x6f6250)
const kraft = paint(0xc9b48f)
const metal = clay(0x9aa2ab)
const small = { shadow: false }

function parcel() {
  const g = live(box(0.26, 0.2, 0.24, kraft, { pos: [0, 0.1, 0], ...small }), bare(box(0.06, 0.006, 0.244, tape, { pos: [0, 0.202, 0], ...small })))
  g.visible = false
  return g
}
function lay(g, path) {
  path.segs.forEach((sg, i) => {
    if (sg.kind === 'line') {
      g.add(beltBetween(sg.a, sg.b, { endA: i === 0, endB: i === path.segs.length - 1 }))
      return
    }
    const a0 = Math.atan2(sg.A[1] - sg.C[1], sg.A[0] - sg.C[0])
    const turn = mod(Math.atan2(sg.B[1] - sg.C[1], sg.B[0] - sg.C[0]) - a0 + Math.PI, Math.PI * 2) - Math.PI
    const b = bend(R, a0, a0 + turn, [sg.A[0] + sg.B[0] - 2 * sg.C[0], sg.A[1] + sg.B[1] - 2 * sg.C[1]])
    b.position.set(sg.C[0], 0, sg.C[1])
    g.add(b)
  })
}

// entry: the build (content.js); x, z, w, d: the project's plinth; way: where the lab's
// boxes come in, and which way (factory.ways)
export function createFoundation(entry, { x, z, w, d }, way) {
  const makers = machines[entry.id]
  const N = makers.length
  // the intake, just inside the edge
  const inX = (way.ramp ? RAMP.end - 0.2 : way.x + way.dx * REACH) - x
  const inZ = way.z + way.dz * (way.ramp ? 0 : REACH) - z
  // the bit of floor round the way down, from the plinth's edge out (x and z, from and to)
  const back = way.ramp ? RAMP.edge - way.x : 0.5 // how much of the belt comes with it
  const outer = [way.x - way.dx * back, way.z - way.dz * back]
  const tab = way.dx ? [Math.min(outer[0], x - way.dx * (w / 2)), way.z - TAB, Math.max(outer[0], x - way.dx * (w / 2)), way.z + TAB] : [way.x - TAB, Math.min(outer[1], z - way.dz * (d / 2)), way.x + TAB, Math.max(outer[1], z - way.dz * (d / 2))]
  // two rows of places, each with the belt along its front. The intake takes one of them,
  // and the steps go round from there
  const cols = Math.ceil((N + 1) / 2)
  const row = (d - FRONT - 0.04) / 2
  const pitch = (w - 0.34) / cols
  const s = Math.min((row - LANE - 0.03) / 1.45, pitch / 2.0)
  const zOf = (r) => -d / 2 + 0.04 + r * row + (row - LANE) / 2
  const laneZ = (r) => -d / 2 + 0.04 + (r + 1) * row - LANE / 2
  const xOf = (c) => -w / 2 + 0.17 + (c + 0.5) * pitch
  const side = w / 2 - 0.12
  // the places in order round the belt: right along the back, then left along the front
  const ring = [...Array.from({ length: cols }, (_, c) => ({ c, r: 0 })), ...Array.from({ length: cols }, (_, c) => ({ c: cols - 1 - c, r: 1 }))]
  const inRow = inZ > laneZ(0) ? 1 : 0
  const inAt = ring.findIndex((p) => p.r === inRow && p.c === Math.max(0, Math.min(cols - 1, Math.round((inX + w / 2 - 0.17) / pitch - 0.5))))
  const turn = inRow === 0 && inX > 0 ? -1 : 1 // round away from the edge the boxes come in over
  const placeAt = (k) => ring[mod(inAt + turn * k, ring.length)]
  const alongX = (r) => (r ? -1 : 1) * turn // which way the belt runs in a row
  const startX = inX + alongX(inRow) * 0.27
  const pts = [[startX, laneZ(inRow)]]
  for (let k = 1, r = inRow; k <= N; k++) {
    if (placeAt(k).r === r) continue
    pts.push([side * alongX(r), laneZ(r)], [side * alongX(r), laneZ(1 - r)])
    r = 1 - r
  }
  // it ends past the last machine: at the next free place, or short of the corner or the intake
  const endRow = placeAt(N).r
  const next = placeAt(N + 1)
  const endX = next.r !== endRow ? side * alongX(endRow) : xOf(placeAt(N).c) + alongX(endRow) * pitch * (N + 1 === ring.length ? 0.45 : 0.9)
  pts.push([endX, laneZ(endRow)])
  // how far the project rises: enough to see the back row in under it from the house angle
  const height = way.ramp ? RAMP_H : Math.min(2.8, Math.max(1.5, 0.92 * (d / 2 - zOf(0)) + 1.7 * s) + CRUST)
  const roof = height - CRUST // the underside of the ground over it

  const root = new Group() // stays at the origin: the batches below work in world space
  const ink = (o) => new LineBasicMaterial({ color: INK, transparent: true, opacity: o })
  const stage = () => {
    const g = new Group()
    g.position.set(x, 0, z)
    root.add(g)
    return g
  }
  const frame = stage()
  frame.add(rbox(w, SLAB, d, 0.05, clay(0xe3e7ec), { pos: [0, SLAB / 2, 0] }))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) frame.add(box(0.05, roof - SLAB, 0.05, metal, { pos: [sx * (w / 2 - 0.05), (roof + SLAB) / 2, sz * (d / 2 - 0.05)] }))
  // the lift's rails, and the cable that joins the project to what it stands on
  for (const k of [-1, 1]) frame.add(cyl(0.011, 0.011, roof - SLAB, metal, { pos: [endX + alongX(endRow) * 0.05, (roof + SLAB) / 2, laneZ(endRow) + k * 0.06], ...small }, 6))
  for (const [k, m] of [[0, paint(ACCENT)], [1, paint(0x7f8892)]]) frame.add(bare(cyl(0.014, 0.014, roof - SLAB, m, { pos: [w / 2 - 0.12 - k * 0.05, (roof + SLAB) / 2, -d / 2 + 0.05], ...small }, 6)))

  // the earth: behind it, on the two sides away from the house angle, seen from inside
  // only, with a gap where the way down comes in
  const soil = paint(0xb8a88b)
  const seam = paint(0xa39274)
  const [tx0, tz0, tx1, tz1] = [tab[0] - x, tab[1] - z, tab[2] - x, tab[3] - z]
  const bank = (a, b, at, side) => {
    // from a to b along x (side 'z') or z (side 'x')
    if (b - a < 0.02) return
    const strip = (y0, y1, m, out) => {
      const p = new Mesh(new PlaneGeometry(b - a, y1 - y0), m)
      if (side === 'z') p.position.set((a + b) / 2, (y0 + y1) / 2, at + out)
      else {
        p.position.set(at + out, (y0 + y1) / 2, (a + b) / 2)
        p.rotation.y = Math.PI / 2
      }
      p.receiveShadow = true
      frame.add(p)
      return p
    }
    strip(0, roof, soil, 0)
    bare(strip(roof * 0.3, roof * 0.36, seam, 0.004))
    bare(strip(roof * 0.68, roof * 0.78, seam, 0.004))
  }
  if (way.dz > 0) bank(-w / 2, tx0, -d / 2, 'z'), bank(tx1, w / 2, -d / 2, 'z'), bank(tx0, tx1, tz0, 'z'), bank(tz0, -d / 2, tx0, 'x')
  else bank(-w / 2, w / 2, -d / 2, 'z')
  if (way.dx > 0) bank(-d / 2, tz0, -w / 2, 'x'), bank(tz1, d / 2, -w / 2, 'x'), bank(tz0, tz1, tx0, 'x'), bank(tx0, -w / 2, tz0, 'z')
  else bank(-d / 2, d / 2, -w / 2, 'x')
  // under the way down: the floor goes on, with the shaft's posts at its corners
  const slab = (x0, x1, z0, z1, y0, y1, m, g) => x1 - x0 > 0.005 && z1 - z0 > 0.005 && g.add(box(x1 - x0, y1 - y0, z1 - z0, m, { pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] }))
  slab(tx0, tx1, tz0, tz1, 0, SLAB, clay(0xe3e7ec), frame)
  const lx = way.x - x
  const lz = way.z - z
  if (way.ramp) {
    const chute = ramp(RAMP_LEN)
    chute.position.set(lx, height + 0.24, lz)
    frame.add(chute)
    for (const pz of [tz0 + 0.04, tz1 - 0.04]) frame.add(box(0.05, roof - SLAB, 0.05, metal, { pos: [tx1 - 0.04, (roof + SLAB) / 2, pz], ...small }))
  } else {
    for (const a of [-1, 1]) for (const b of [-1, 1]) frame.add(box(0.03, roof - SLAB, 0.03, metal, { pos: [lx + a * (LIFT_R + 0.03), (roof + SLAB) / 2, lz + b * (LIFT_R + 0.03)], ...small }))
  }

  // the ground that comes up with the project: the lab's floor, the hole in it, the last of
  // the belt, and the earth under it all
  const top = stage()
  const hole = way.ramp ? [2.05 - x, 2.84 - x, lz - 0.22, lz + 0.22] : [lx - LIFT_R, lx + LIFT_R, lz - LIFT_R, lz + LIFT_R]
  const layers = [[-CRUST, -0.04, soil], [-0.04, 0, paint(PAPER)]]
  for (const [y0, y1, m] of layers) {
    slab(-w / 2, w / 2, -d / 2, d / 2, y0, y1, m, top)
    slab(tx0, hole[0], tz0, tz1, y0, y1, m, top)
    slab(hole[1], tx1, tz0, tz1, y0, y1, m, top)
    slab(hole[0], hole[1], tz0, hole[2], y0, y1, m, top)
    slab(hole[0], hole[1], hole[3], tz1, y0, y1, m, top)
  }
  const lip = clay(0xb9c0c8)
  slab(hole[0], hole[1], hole[2] - 0.03, hole[2], 0, 0.03, lip, top)
  slab(hole[0], hole[1], hole[3], hole[3] + 0.03, 0, 0.03, lip, top)
  if (!way.dx || way.ramp) slab(hole[0] - 0.03, hole[0], hole[2] - 0.03, hole[3] + 0.03, 0, 0.03, lip, top), slab(hole[1], hole[1] + 0.03, hole[2] - 0.03, hole[3] + 0.03, 0, 0.03, lip, top)
  const stub = back - (way.ramp ? 0 : LIFT_R)
  const last = belt(stub, { endA: false, endB: false, legs: false })
  last.rotation.y = Math.atan2(-way.dz, way.dx)
  const mid = back - stub / 2
  last.position.set(lx - way.dx * mid, 0, lz - way.dz * mid)
  top.add(last)
  for (const k of [-1, 1]) top.add(box(0.04, 0.16, 0.04, metal, { pos: [lx - way.dx * (back - 0.06) + way.dz * k * 0.16, 0.08, lz - way.dz * (back - 0.06) + way.dx * k * 0.16], ...small }))
  mergeStatic(top, ink(0.7))
  // the lift's floor, and the lab's boxes on their way down
  const car = stage()
  const table = live(box(0.31, 0.04, 0.31, metal, { pos: [0, -0.02, 0] }), box(0.31, 0.05, 0.03, metal, { pos: [0, -0.065, -0.14], ...small }), box(0.31, 0.05, 0.03, metal, { pos: [0, -0.065, 0.14], ...small }))
  table.visible = !way.ramp
  const big = [0, 1].map(parcel)
  car.add(table, ...big)
  mergeStatic(car, ink(0.7))
  const LOW = SLAB + 0.05 // the lift's floor at the bottom
  function arrive(taus, h, up) {
    for (const p of big) p.visible = false
    let low = 0
    taus.slice(0, 2).forEach((tau, i) => {
      const p = big[i]
      p.visible = true
      p.rotation.set(0, way.yaw, 0, 'YXZ')
      let k = 1
      if (tau < 0) {
        // on the last of the belt, from the edge of the block
        const u = -tau * SPEED
        k = clamp((back - 0.1 - u) / 0.12)
        p.position.set(lx - way.dx * u, h + BELT.h, lz - way.dz * u)
      } else if (way.ramp) {
        const along = Math.min(RAMP_LEN, tau * SPEED * 1.6)
        const into = clamp((tau * SPEED * 1.6 - RAMP_LEN) / 0.22)
        p.position.set(lx - along * Math.cos(PITCH_DOWN) - into * 0.22, h + BELT.h - along * Math.sin(PITCH_DOWN) * up, lz)
        p.rotation.z = PITCH_DOWN * up * (1 - into)
        p.visible = into < 1
      } else {
        const fall = ease(tau / FALL_S)
        const into = ease((tau - FALL_S) / SLIDE_S)
        low = Math.max(low, fall * (1 - ease((tau - FALL_S - SLIDE_S) / 0.9)))
        p.position.set(lx + way.dx * REACH * into, lerp(h + BELT.h, LOW, fall), lz + way.dz * REACH * into)
        p.visible = into < 1
      }
      p.scale.setScalar(Math.max(0.001, k))
    })
    table.position.set(lx, lerp(h + BELT.h, LOW, low), lz)
  }

  const belts = new Group()
  belts.scale.setScalar(K)
  belts.position.y = SLAB
  frame.add(belts)
  const path = polyPath(pts.map((p) => p.map((v) => v / K)), R)
  lay(belts, path)
  // the intake: a hut open towards the lab's belt, with a short apron for the box to slide over
  const hut = new Group()
  hut.position.set(inX, SLAB, inZ)
  hut.rotation.y = Math.atan2(-way.dx, -way.dz) // its mouth at +z
  const wall = clay(0xd3d9df)
  hut.add(box(0.36, 0.36, 0.2, wall, { pos: [0, 0.18, -0.06] }), box(0.36, 0.06, 0.18, wall, { pos: [0, 0.33, 0.13] }))
  for (const k of [-1, 1]) hut.add(box(0.03, 0.3, 0.18, wall, { pos: [k * 0.165, 0.15, 0.13] }))
  hut.add(bare(box(0.3, 0.3, 0.004, paint(0x4a525d), { pos: [0, 0.15, 0.043], ...small })), box(0.3, 0.03, 0.2, metal, { pos: [0, 0.015, 0.14], ...small }))
  hut.add(bare(box(0.2, 0.012, 0.05, paint(ACCENT), { pos: [0, 0.366, 0.17], ...small })))
  frame.add(hut)
  mergeStatic(frame, ink(0.7))

  const goods = stage()
  const entries = []
  const boxes = [] // what the camera frames for each step
  const tight = [] // and the machine itself
  let at = 0 // along the belt
  let start = 0
  const steps = makers.map((make, i) => {
    const { c, r } = placeAt(i + 1)
    const dir = alongX(r)
    const mx = xOf(c)
    const mz = zOf(r)
    const holder = stage()
    holder.position.x += mx
    holder.position.z += mz
    holder.position.y = SLAB
    const g = new Group()
    g.scale.setScalar(s)
    holder.add(g)
    const m = make(g, dir)
    const e = { id: `${entry.id}:${i}`, root: holder, ink: ink(0.7), hover: 0, anchor: new Vector3(x + mx, SLAB + 1.75 * s, z + mz) }
    mergeStatic(holder, e.ink)
    holder.traverse((o) => o.isMesh && (o.userData.itemId = e.id))
    entries.push(e)
    const pad = 1.85 * s
    tight.push(new Box3(new Vector3(x + mx - 0.95 * s, SLAB, z + mz - 0.72 * s), new Vector3(x + mx + 0.95 * s, SLAB + 1.55 * s, z + mz + 0.72 * s)))
    boxes.push(new Box3(new Vector3(x + mx - pad, 0, z + mz - pad), new Vector3(x + mx + pad, SLAB + 2 * s, z + mz + pad)))
    const to = path.sAt(mx / K, laneZ(r) / K)
    const lead = HOP
    const trip = lead + (to - at) / SPEED
    const st = { from: at, to, lead, trip, start, live: m.live, mx, mz, load: m.load ?? [0, 0.6, 0.2], fed: start + trip + HOP }
    start = st.fed + (m.w ?? 3.2)
    at = to
    return st
  })
  // and the last leg: along to the lift, and up into the project
  steps.push({ from: at, to: path.total, lead: HOP, trip: HOP + (path.total - at) / SPEED, start, up: true })
  for (const st of steps) {
    st.parcels = Array.from({ length: Math.ceil((st.trip + DROP_S) / PERIOD) + 1 }, parcel)
    for (const p of st.parcels) p.scale.setScalar(K)
    goods.add(...st.parcels)
  }
  mergeStatic(goods, ink(0.7))

  // two hands along the front edge, clear of where the boxes come in
  const front = z + d / 2 - 0.09
  const gap = way.dz < 0 ? inX : Infinity // the boxes come in from the front
  const stand = [0.24, 0.12, 0.38].map((k) => w * k).find((v) => Math.abs(v - gap) > 0.36)
  const walkTo = Math.min(-0.12, gap - 0.34)
  const workers = [
    createWorker({ role: 'patrol', hat: true, perch: true, pos: [x - w * 0.3, SLAB, front], path: [[x - w * 0.4, front], [x + walkTo, front]], stops: [[0, Math.PI], [1, Math.PI]], phase: 2 }),
    createWorker({ role: 'notes', perch: true, pos: [x + stand, SLAB, front], rot: Math.PI - 0.3 }),
  ]
  const crew = new Group()
  root.add(crew)
  for (const wk of workers) crew.add(wk.group)
  const figures = workerMeshes()
  figures.meshes.forEach((m) => root.add(m))
  root.updateMatrixWorld(true)
  const inked = createInk(root)
  const batch = createBatches(root)
  const parts = root.children.filter((o) => o.isGroup && o !== top && o !== car)

  const y0 = SLAB + BELT.h * K
  function put(p, st, i, a) {
    // a: seconds since it set off
    p.visible = true
    let size = 1
    let [px, py, pz, yaw] = [0, y0, 0, 0]
    const on = (dist) => {
      const q = path.at(Math.min(path.total - 0.001, dist))
      px = q.x * K
      pz = q.z * K
      yaw = Math.atan2(q.dx, q.dz)
    }
    if (a < st.lead) {
      on(st.from)
      // out of the intake, or of the machine that made it
      const k = ease(a / HOP)
      if (i) pz = lerp(steps[i - 1].mz + 0.4 * s, pz, k)
      else {
        px = lerp(inX + alongX(inRow) * 0.12, px, k)
        pz = lerp(inZ, pz, k)
      }
      py = y0 + Math.sin(k * Math.PI) * 0.08
      size = k
    } else if (a < st.trip) on(st.from + (a - st.lead) * SPEED)
    else {
      on(st.to)
      if (st.up) py = lerp(y0, height, ease((a - st.trip) / DROP_S))
      else {
        const k = ease((a - st.trip) / HOP)
        px = lerp(px, st.mx + st.load[0] * s, k)
        pz = lerp(pz, st.mz + st.load[2] * s, k)
        py = lerp(py, SLAB + st.load[1] * s, k) + Math.sin(k * Math.PI) * 0.1
        size = 1 - 0.8 * k
      }
    }
    p.position.set(px, py, pz)
    p.rotation.y = yaw
    p.scale.setScalar(Math.max(0.001, K * size))
  }

  return {
    root,
    entries,
    height,
    tab,
    stepBox: (i) => tight[i] ?? null,
    focusBox: (i) => boxes[i] ?? null,
    // up: 0 to 1, how far it has come up out of the floor; incoming: factory.incoming
    update(T, t, still, up, incoming) {
      if (still) T = STILL
      root.visible = up > 0
      if (!root.visible) return
      for (const g of parts) g.scale.y = Math.max(0.001, up)
      top.position.y = height * up
      arrive(still ? [way.ramp ? 1.2 : 0.75] : incoming((back - 0.1) / SPEED, way.ramp ? 5 : 3), height * up, up)
      steps.forEach((st, i) => {
        for (const p of st.parcels) p.visible = false
        let slot = 0
        const end = st.trip + (st.up ? DROP_S : HOP)
        for (let a = mod(T - st.start, PERIOD); a < end; a += PERIOD) put(st.parcels[slot++], st, i, a)
        st.live?.(still ? 5.2 : mod(T - st.fed, PERIOD), Math.floor((T - st.fed) / PERIOD), T)
      })
      for (const wk of workers) {
        wk.state.still = still
        wk.update(still ? 0 : t)
        wk.group.position.y = SLAB
      }
      root.updateMatrixWorld()
      figures.sync()
      inked.sync()
      batch.sync()
    },
  }
}
