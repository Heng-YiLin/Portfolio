// A project's basement: how it was built, as a line that never stops (Henry's request:
// one for each project, working as the lab does). It keeps the lab's rules and measures:
// the same belts at the same speed on the same clock, the same boxes, plinths and people.
// Boxes come down the ramp's belt from the floor above. At each step a worker lifts one off the belt, opens it and
// loads the machine, which makes its one move; what it made leaves in a new box for the
// next step. It is all a function of T, so any moment can be drawn.
//
// The steps on the card (src/story.js) only move the camera: nothing waits for them.
import { Box3, ExtrudeGeometry, Group, LineBasicMaterial, Shape, Vector3 } from 'three'
import { ACCENT, INK, box, clay, cyl, mergeStatic, mesh, paint, rbox } from '../kit.js'
import { createWorker, workerMeshes } from '../workers.js'
import { createInk } from '../ink.js'
import { createBatches } from '../batch.js'
import { workLight } from '../lamps.js'
import { DROP, FLOOR_Y, LIFT, PITCH_DOWN, RAMP, RIDE_LEN, rideAt, slopeY } from '../descent.js'
import { lapsRamp } from '../hatch.js'
import { BELT, SPEED, beltBetween, bend, bumper, polyPath, returnsCage, scrollTread } from '../factory.js'
import { bare, clamp, ease, lerp, live, mod } from './parts.js'
import { PERIOD, machines } from './machines.js'
import { H, T as WALL, X0, X1, Z0, Z1, createRoom, lights, shell } from './room.js'

const R = 0.35
const PLINTH = 0.1
const SIZE = [2.0, 1.7] // a plinth
const ROWS = [3.2, -2.9] // off the ramp the line runs along the front, right to left, and back along the wall
const TURN_X = -6.85 // where it goes round from one row to the other
const COLS = { 6: [4.35, 0.05, -4.2, -4.2, 0.05, 4.35], 5: [4.35, 0.05, -4.2, -3.2, 2.6], 4: [4.35, -3.0, -3.0, 3.1] }
const IN = 1.62 // from a machine's middle to the end of the belt that feeds it
const OUT = 1.18 // and to the hatch its work leaves by
const BOX = { w: 0.26, h: 0.2, d: 0.24 } // as the lab's (factory.js)
const UNPACK = 5.6
const LOAD_AT = 3.3
const STILL = PERIOD * 12 + 5.2 // the reduced-motion frame: boxes riding, machines mid-move

const kraft = paint(0xc9b48f)
const inside = paint(0x7d6a50)
const tape = clay(0x6f6250)
const hot = paint(ACCENT) // bound for the step on show, as the lab marks the open panel's
const metal = clay(0x9aa2ab)
const frame = clay(0x7d858f)
const small = { shadow: false }
const yawOf = (dx, dz) => Math.atan2(dx, dz)
const turnTo = (a, b, k) => a + (mod(b - a + Math.PI, Math.PI * 2) - Math.PI) * k
const hidden = (...parts) => {
  const g = live(...parts)
  g.visible = false
  return g
}

// a sealed box, with both tapes: `mark` shows the one that's wanted
function parcel() {
  const plain = live(bare(box(0.06, 0.006, BOX.d + 0.004, tape, { pos: [0, BOX.h + 0.002, 0], ...small })))
  const lit = live(bare(box(0.06, 0.008, BOX.d + 0.006, hot, { pos: [0, BOX.h + 0.002, 0], ...small })))
  const g = hidden(box(BOX.w, BOX.h, BOX.d, kraft, { pos: [0, BOX.h / 2, 0] }), plain, lit)
  return Object.assign(g, {
    mark(on) {
      plain.visible = !on
      lit.visible = on
    },
  })
}
// an opened one: four walls, dark inside, and its two flaps
function opened() {
  const t = 0.012
  const wall = (w, d, x, z) => box(w, BOX.h, d, kraft, { pos: [x, BOX.h / 2, z], ...small })
  const g = hidden(wall(BOX.w, t, 0, (BOX.d - t) / 2), wall(BOX.w, t, 0, (t - BOX.d) / 2), wall(t, BOX.d, (BOX.w - t) / 2, 0), wall(t, BOX.d, (t - BOX.w) / 2, 0), bare(box(BOX.w - 2 * t, 0.1, BOX.d - 2 * t, inside, { pos: [0, 0.05, 0], ...small })))
  const flaps = [-1, 1].map((s) => {
    const f = live(box(BOX.w, 0.008, BOX.d / 2, kraft, { pos: [0, 0, (-s * BOX.d) / 4], ...small }))
    f.position.set(0, BOX.h + 0.004, (s * BOX.d) / 2)
    g.add(f)
    return f
  })
  return { g, flaps }
}
const flatBox = () => hidden(box(BOX.w * 1.4, 0.02, BOX.d * 1.1, kraft, { pos: [0, 0.01, 0], ...small }))
// what the box held
const thing = () => hidden(box(0.2, 0.14, 0.03, clay(0xe3e7ec), small), bare(box(0.12, 0.05, 0.034, hot, { pos: [0, 0.015, 0], ...small })))

// a leg's belts; `skip` leaves out its start, which is inside the lift or a hatch
function lay(g, path, skip) {
  path.segs.forEach((sg, i) => {
    if (sg.kind === 'line') {
      const k = i ? 0 : skip / sg.len
      const a = [lerp(sg.a[0], sg.b[0], k), lerp(sg.a[1], sg.b[1], k)]
      if (Math.hypot(sg.b[0] - a[0], sg.b[1] - a[1]) < 0.02) return
      g.add(beltBetween(a, sg.b, { endA: i === 0, endB: i === path.segs.length - 1 }))
      return
    }
    const a0 = Math.atan2(sg.A[1] - sg.C[1], sg.A[0] - sg.C[0])
    const turn = mod(Math.atan2(sg.B[1] - sg.C[1], sg.B[0] - sg.C[0]) - a0 + Math.PI, Math.PI * 2) - Math.PI
    const b = bend(R, a0, a0 + turn, [sg.A[0] + sg.B[0] - 2 * sg.C[0], sg.A[1] + sg.B[1] - 2 * sg.C[1]])
    b.position.set(sg.C[0], 0, sg.C[1])
    g.add(b)
  })
}

// The ramp, cut at the walls' height, with its belt and a walkway beside it: straight under
// the lab's (descent.js, hatch.js). y here is the floor's own
const CUT = 1.25
const ON_RAMP = (CUT - 0.08) / Math.sin(PITCH_DOWN) // how much of its belt is in the room
const TOP = RAMP.z1 - CUT / Math.tan(PITCH_DOWN)
function ramp() {
  const g = new Group()
  const len = RAMP.z1 - TOP
  const wedge = new Shape()
  wedge.moveTo(0, 0)
  wedge.lineTo(len, 0)
  wedge.lineTo(0, CUT)
  g.add(mesh(new ExtrudeGeometry(wedge, { depth: RAMP.x1 - RAMP.x0, bevelEnabled: false }).rotateY(-Math.PI / 2), clay(0xc9d0d8), { pos: [RAMP.x1, 0, TOP] }))
  const slope = Math.hypot(len, CUT)
  const b = lapsRamp(slope, TOP)
  b.position.y += DROP - FLOOR_Y
  g.add(b)
  const y = (z) => DROP - FLOOR_Y + slopeY(z)
  for (let i = 1; i < 9; i++) {
    const z = TOP + (len * i) / 9
    g.add(bare(box(0.34, 0.012, 0.03, paint(0x7f8892), { pos: [RAMP.x0 + 0.21, y(z) + 0.006, z], rot: [PITCH_DOWN, 0, 0], ...small })))
  }
  for (const k of [0.04, 0.5, 0.96]) g.add(cyl(0.014, 0.014, 0.32, frame, { pos: [RAMP.x0 + 0.03, y(TOP + len * k) + 0.16, TOP + len * k], ...small }, 6))
  g.add(box(0.03, 0.025, slope * 0.94, frame, { pos: [RAMP.x0 + 0.03, y(TOP + len / 2) + 0.32, TOP + len / 2], rot: [PITCH_DOWN, 0, 0], ...small }))
  return g
}

// The goods lift, straight under the lab's too: it takes the flattened boxes back up
const LIFT_CYCLE = 32
const liftY = (T) => {
  const c = mod(T, LIFT_CYCLE)
  return 0.18 + (DROP - 0.1) * (ease((c - 12) / 5) - ease((c - 24) / 5))
}
function liftFrame() {
  const g = new Group()
  const x = LIFT.w / 2 + 0.04
  const z = LIFT.d / 2 + 0.04
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      g.add(box(0.06, H, 0.06, metal, { pos: [LIFT.x + sx * x, H / 2, LIFT.z + sz * z] }))
      g.add(box(0.06, 0.02, 0.06, paint(0x7f8892), { pos: [LIFT.x + sx * x, H + 0.01, LIFT.z + sz * z], ...small }))
    }
  for (const y of [0.55, 1.1]) g.add(box(LIFT.w + 0.08, 0.04, 0.04, metal, { pos: [LIFT.x, y, LIFT.z - z], ...small }))
  g.add(box(LIFT.w + 0.14, 0.12, LIFT.d + 0.14, clay(0xb9c0c8), { pos: [LIFT.x, 0.06, LIFT.z] }))
  return g
}

export function createFloor(entry) {
  const { scene, room, setNight } = createRoom()
  const ink = (opacity) => new LineBasicMaterial({ color: INK, transparent: true, opacity })
  const fixed = new Group()
  fixed.add(shell(), lights())
  room.add(fixed)
  mergeStatic(fixed, ink(0.6))
  const stage = () => {
    const g = new Group()
    g.position.y = FLOOR_Y
    room.add(g)
    return g
  }

  /* the steps, two rows of them */
  const makers = machines[entry.id]
  const N = makers.length
  const back = Math.ceil(N / 2)
  const belts = stage()
  belts.add(liftFrame(), ramp())
  const entries = []
  const goods = stage()
  let feed = 0 // when a box sets off for the next step
  let from = [RAMP.x, RAMP.z1]
  let turns = false
  const steps = makers.map((make, i) => {
    const d = i < back ? -1 : 1
    const x = COLS[N][i]
    const z = ROWS[i < back ? 0 : 1]
    const root = stage()
    root.position.set(x, FLOOR_Y, z)
    root.add(rbox(SIZE[0], PLINTH, SIZE[1], 0.05, clay(0xe3e7ec), { pos: [0, PLINTH / 2, 0] }))
    const g = new Group()
    g.position.y = PLINTH
    root.add(g)
    const m = make(g, d)
    // the hatch what it made leaves by, joined to the machine: the last has no more to send
    if (i < N - 1) {
      root.add(rbox(0.44, 0.52, 0.56, 0.02, clay(0xb9c0c8), { pos: [d * OUT, 0.26, 0] }))
      root.add(bare(box(0.012, 0.28, BELT.w, paint(0x4a525d), { pos: [d * (OUT + 0.222), BELT.h + 0.12, 0], ...small })))
      root.add(bare(box(0.3, 0.05, 0.06, hot, { pos: [d * OUT, 0.42, 0.285], ...small })))
    }
    const e = { id: `${entry.id}:${i}`, root, ink: ink(0.7), hover: 0 }
    mergeStatic(root, e.ink)
    root.traverse((o) => o.isMesh && (o.userData.itemId = e.id))
    e.anchor = new Vector3(x, FLOOR_Y - DROP + 1.9, z - 0.2)
    entries.push(e)

    // the belt that feeds it, and where its worker does the unpacking (as the lab's)
    const end = [x - d * IN, z]
    const pts = !i ? [from, [RAMP.x, z], end] : turns ? [from, [TURN_X, from[1]], [TURN_X, z], end] : [from, end]
    const path = polyPath(pts, R)
    lay(belts, path, i ? 0.14 : 0)
    belts.add(alongX(bumper(), end[0] + d * 0.03, z, d))
    const wp = [end[0] + d * 0.05, z + 0.5]
    const drop = [end[0] + d * 0.2, z + 0.98]
    const cage = [end[0] - d * 0.52, z + 0.72]
    belts.add(alongX(returnsCage(), cage[0], cage[1], 1))
    const load = m.load ?? [-d * 0.4, 0.8, 0.2]
    const lead = i ? 0 : ON_RAMP // the first one's boxes come down the ramp before it
    const trip = (lead + path.total) / SPEED
    const st = {
      d, path, lead, trip, end, wp, drop, cage,
      load: [x + load[0], PLINTH + load[1], z + load[2]],
      start: feed,
      fed: feed + trip + LOAD_AT,
      live: m.live,
      sealed: Array.from({ length: Math.ceil(trip / PERIOD) + 1 }, parcel),
      open: opened(),
      flat: flatBox(),
      flats: Array.from({ length: 4 }, flatBox),
      thing: thing(),
    }
    goods.add(...st.sealed, st.open.g, st.flat, ...st.flats, st.thing)
    feed = st.fed + (m.w ?? 3.2)
    from = [x + d * (OUT + 0.02), z]
    turns = i === back - 1
    return st
  })
  const car = live(box(LIFT.w - 0.06, 0.04, LIFT.d - 0.06, metal))
  const empties = live(...[0, 1, 2, 3].map((k) => box(BOX.w * 1.4, 0.02, BOX.d * 1.1, kraft, { pos: [0, 0.035 + k * 0.022, 0], rot: [0, 0.08 * k - 0.1, 0], ...small })))
  car.add(empties)
  goods.add(car)
  // a work light for each machine, as in the lab, clear of its worker
  steps.forEach((st, i) => {
    const l = workLight()
    l.position.set(COLS[N][i] + st.d * 1.9, 0, ROWS[i < back ? 0 : 1] + 1.25)
    l.rotation.y = st.d > 0 ? 2.5 : 0.65 // its lit face is its +x side
    belts.add(l)
  })
  mergeStatic(belts, ink(0.7))
  mergeStatic(goods, ink(0.7))
  for (const e of entries) e.anchor.add(new Vector3(room.position.x, 0, room.position.z))

  /* the crew */
  const hand = (o) => createWorker({ hat: true, perch: true, ...o, pos: [o.pos[0], FLOOR_Y, o.pos[1]] })
  const hands = steps.map((st) => hand({ role: 'station', pos: st.wp, rot: yawOf(-st.d, -0.6) }))
  const workers = [
    ...hands,
    hand({ role: 'patrol', pos: [5.2, 0.4], path: [[5.2, 0.4], [-6.2, 0.4]], stops: [[0, Math.PI], [0.5, Math.PI], [1, 0]], phase: 4 }),
    hand({ role: 'notes', pos: [steps[1].load[0] + 0.75, ROWS[0] + 1.25], rot: Math.PI - 0.3, hat: false }),
    hand({ role: 'talk', pos: [-3.9, 1.3], rot: 1.2, hat: false }),
    hand({ role: 'listen', pos: [-3.3, 1.55], rot: -1.9 }),
  ]
  for (const w of workers) room.add(w.group)
  const figures = workerMeshes()
  figures.meshes.forEach((m) => scene.add(m))
  scene.updateMatrixWorld(true)
  const inked = createInk(scene)
  const batch = createBatches(scene)

  // The unpack, tau seconds after the box reached the belt's end (factory.js, `unpack`):
  // lift it off, open it, take the part out and load it, flatten the box, cage it
  function unpack(st, tau, wk, n, lit) {
    const to = (p) => yawOf(p[0] - st.wp[0], p[p.length - 1] - st.wp[1])
    const [toEnd, toDrop, toLoad, toCage] = [st.end, st.drop, st.load, st.cage].map(to)
    const kLift = ease((tau - 0.35) / 0.7)
    const kOpen = ease((tau - 1.15) / 0.45)
    const kOut = ease((tau - 1.65) / 0.45)
    const kLoad = ease((tau - 2.2) / 1.1)
    const kFlat = ease((tau - 3.7) / 0.5)
    const kCage = ease((tau - 4.4) / 0.8)
    let yaw = turnTo(toEnd, toDrop, kLift)
    yaw = turnTo(yaw, toLoad, ease((tau - 2.2) / 0.5))
    yaw = turnTo(yaw, toDrop, ease((tau - 3.35) / 0.35))
    yaw = turnTo(yaw, toCage, ease((tau - 4.4) / 0.4))
    wk.group.rotation.y = turnTo(yaw, toEnd, ease((tau - 5.2) / 0.4))
    const hold = (a, b, c, e) => ease((tau - a) / (b - a)) * (1 - ease((tau - c) / (e - c)))
    wk.state.reach = Math.max(hold(0, 0.35, 1.05, 1.3), hold(1.55, 1.75, 3.2, 3.4), hold(3.6, 3.8, 5.0, 5.3))
    const by = yawOf(st.d, 0)
    if (kFlat < 1) {
      const b = kOpen > 0 ? st.open.g : st.sealed[0]
      b.visible = true
      st.sealed[0].mark(lit)
      b.position.set(lerp(st.end[0], st.drop[0], kLift), lerp(BELT.h, 0, kLift) + Math.sin(kLift * Math.PI) * 0.18, lerp(st.end[1], st.drop[1], kLift))
      b.rotation.set(0, by, 0)
      b.scale.set(1 + kFlat * 0.3, 1 - kFlat * 0.9, 1)
      st.open.flaps.forEach((f, i) => (f.rotation.x = (i ? 1 : -1) * kOpen * 2.2))
    } else if (kCage < 1) {
      const top = 0.035 + mod(n, 4) * 0.022
      st.flat.visible = true
      st.flat.position.set(lerp(st.drop[0], st.cage[0], kCage), lerp(0, top, kCage) + Math.sin(kCage * Math.PI) * 0.15, lerp(st.drop[1], st.cage[1], kCage))
    }
    if (kOut > 0 && tau < 3.6) {
      st.thing.visible = true
      st.thing.position.set(lerp(st.drop[0], st.load[0], kLoad), lerp(0.1 + kOut * 0.25, st.load[1], kLoad) + Math.sin(kLoad * Math.PI) * 0.22, lerp(st.drop[1], st.load[2], kLoad))
      st.thing.scale.setScalar(Math.max(0.001, 1 - ease((tau - 3.3) / 0.3)))
    }
  }

  let step = -1 // the one on show; -1: the whole floor
  const boxes = steps.map((st, i) => {
    const x = COLS[N][i]
    const z = ROWS[i < back ? 0 : 1]
    return new Box3(new Vector3(x - 0.95 - (st.d > 0 ? 1.1 : 0.25), FLOOR_Y - DROP, z - 0.8), new Vector3(x + 0.95 + (st.d > 0 ? 0.25 : 1.1), FLOOR_Y - DROP + 1.7, z + 1.1))
  })

  return {
    scene,
    entries,
    box: new Box3(new Vector3(X0 - WALL, -DROP, Z0 - WALL), new Vector3(X1, FLOOR_Y + H - DROP, Z1)),
    focusBox: () => boxes[step] ?? null,
    show: (i) => void (step = i),
    // T: the factory's clock
    update(t, still, T) {
      if (still) T = STILL
      scrollTread(T * SPEED)
      car.position.set(LIFT.x, liftY(T), LIFT.z)
      car.visible = car.position.y < H - 0.1
      empties.visible = mod(T, LIFT_CYCLE) < 20
      steps.forEach((st, i) => {
        const wk = hands[i]
        for (const o of [...st.sealed, st.open.g, st.flat, st.thing]) o.visible = false
        st.sealed[0].scale.setScalar(1)
        wk.state.reach = 0
        wk.group.rotation.y = yawOf(st.end[0] - st.wp[0], st.end[1] - st.wp[1])
        const n = Math.floor((T - st.fed) / PERIOD) // how many have gone in
        const age = mod(T - st.start, PERIOD)
        let slot = st.sealed.length
        for (let a = age; a < st.trip + UNPACK; a += PERIOD) {
          if (a >= st.trip) {
            unpack(st, a - st.trip, wk, Math.floor((T - st.start - st.trip) / PERIOD), step === i)
            continue
          }
          const b = st.sealed[--slot]
          b.visible = true
          b.mark(step === i)
          const along = a * SPEED - st.lead
          if (along < 0) {
            const r = rideAt(RIDE_LEN - (RAMP.end - RAMP.z1) + along)
            b.position.set(RAMP.x, r.y + DROP - FLOOR_Y, r.z)
            b.rotation.set(r.pitch, 0, 0)
            continue
          }
          const p = st.path.at(along)
          b.position.set(p.x, BELT.h, p.z)
          b.rotation.set(0, yawOf(p.dx, p.dz), 0)
        }
        // the cage fills to four, and is emptied
        const caged = mod(Math.floor((T - st.start - st.trip - 5.2) / PERIOD) + 1, 4)
        st.flats.forEach((f, k) => {
          f.visible = k < caged
          f.position.set(st.cage[0], 0.035 + k * 0.022, st.cage[1])
          f.rotation.y = 0.08 * k - 0.1
        })
        st.live(still ? 5.2 : mod(T - st.fed, PERIOD), n, T) // still: every machine at the end of its move
      })
      for (const w of workers) {
        w.state.still = still
        w.update(still ? 0 : t)
        w.group.position.y = FLOOR_Y
      }
      scene.updateMatrixWorld()
      figures.sync()
      inked.sync()
      batch.sync()
    },
    setNight,
  }
}
// a part built along +x, set down facing the way the row runs
function alongX(o, x, z, d) {
  o.position.set(x, 0, z)
  o.rotation.y = d > 0 ? 0 : Math.PI
  return o
}
