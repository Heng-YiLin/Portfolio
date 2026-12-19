// Visitors arrive at the lab. Once the page has drawn and the week's visitor count
// is in (analytics.js, weekVisitors), a small car comes along the main road, turns
// up the lab road through the gate and noses into the car park beside the
// noticeboard; one visitor gets out and takes an unhurried look round (the
// noticeboard, the printer, the console) before milling about by the commons. The
// car stays parked. From BUS_AT visitors a week a shuttle bus comes instead, every
// 90 to 120 s: it parks, five or six visitors step off one by one, look round the
// noticeboard and the printer as a loose file, get back on, and the bus reverses
// out and leaves through the gate.
//
// Like the trucks and traffic, everything is a function of the factory's clock:
// start() fixes the first arrival from the clock at that moment and every later
// time is worked out from there, so seek() and the still work. Each drive is timed
// to stay clear of the trucks and the passing traffic (busy, from factory.js); the
// gate's arm is raised for it (windows) and the guard watches it by (poses).
//
// The vehicles are plain clay groups in the traffic's style (traffic.js), batched
// with everything else; the visitors are ordinary hatless figures (workers.js),
// drawn with the rest.
import { createWorker } from './workers.js'
import { BUS, CLAY_GREYS, KINDS, visitorBus, visitorCar } from './traffic.js'
import { paint } from './kit.js'

export const BUS_AT = 10 // visitors a week from which they come by bus
const V_WALK = 0.4 // a visitor's walking pace
const GAP = 0.35 // between visitors in the file
const EMERGE = 0.9 // s to step out of (or into) a vehicle
const CAR = { len: KINDS.car.len, w: KINDS.car.w, axle: -0.24 }
const POOL = 6 // visitors: the bus's most; the car's is the first

const hash = (a, b) => {
  const s = Math.sin(a * 91.37 + b * 47.91 + 12.13) * 43758.5453
  return s - Math.floor(s)
}
const lerp = (a, b, k) => a + (b - a) * k
const clamp01 = (x) => Math.max(0, Math.min(1, x))
const smooth = (a, b, x) => {
  const k = clamp01((x - a) / (b - a))
  return k * k * (3 - 2 * k)
}
const yawOf = (dx, dz) => Math.atan2(dx, dz)
const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k
const N = Math.PI // facing -z
const W = -Math.PI / 2 // facing -x

// a walk of d over dur seconds, easing in and out over `a` s each end: the
// distance covered at t
function trap(d, dur, t, a = 0.4) {
  if (t <= 0) return 0
  if (t >= dur) return d
  const v = d / (dur - a)
  if (t < a) return (v * t * t) / (2 * a)
  if (t < dur - a) return v * (a / 2 + t - a)
  return d - (v * (dur - t) ** 2) / (2 * a)
}
const walkTime = (d) => Math.abs(d) / V_WALK + 0.4

// A program along a path: from s0, walk to each stop in turn and stand there for
// its hold, facing `face` (or along the path, if none). Returns at(tau) with the
// distance, whether walking, the direction walked and the facing, and its length.
function program(s0, stops) {
  const segs = []
  let t = 0
  let s = s0
  for (const st of stops) {
    if (Math.abs(st.s - s) > 1e-6) {
      const dur = walkTime(st.s - s)
      segs.push({ t0: t, t1: t + dur, s0: s, s1: st.s })
      t += dur
      s = st.s
    }
    if (st.hold) {
      segs.push({ t0: t, t1: t + st.hold, s0: s, s1: s, face: st.face })
      t += st.hold
    }
  }
  const out = { s: s0, moving: false, dir: 1, face: null, k: 0 }
  function at(tau) {
    out.moving = false
    out.face = null
    out.k = 0
    const g = segs.find((q) => tau < q.t1) ?? segs[segs.length - 1]
    if (!g) {
      out.s = s0
      return out
    }
    const u = Math.max(0, Math.min(tau, g.t1) - g.t0)
    if (g.s1 !== g.s0) {
      out.s = g.s0 + Math.sign(g.s1 - g.s0) * trap(Math.abs(g.s1 - g.s0), g.t1 - g.t0, u)
      out.moving = tau < g.t1 && u > 0.05 && u < g.t1 - g.t0 - 0.05
      out.dir = Math.sign(g.s1 - g.s0)
    } else {
      out.s = g.s0
      if (g.face !== undefined) {
        out.face = g.face
        // turn to it over the first half second, and back over the last
        out.k = smooth(0, 0.6, u) * (1 - smooth(g.t1 - g.t0 - 0.6, g.t1 - g.t0, u))
      }
    }
    return out
  }
  // when the program first reaches distance target (walking forward)
  function when(target) {
    for (const g of segs) {
      if (g.s1 <= g.s0 || target > g.s1 + 1e-9 || target < g.s0 - 1e-9) continue
      let lo = 0
      let hi = g.t1 - g.t0
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2
        if (g.s0 + trap(g.s1 - g.s0, g.t1 - g.t0, mid) < target) lo = mid
        else hi = mid
      }
      return g.t0 + hi
    }
    return t
  }
  return { at, when, total: t }
}

export function createArrivals({ add, workers, polyPath, integrate, sampleLeg, timing, straight, sidestep, lanes, speeds, busy, overArm, gateAt }) {
  const { NORTH_X, SOUTH_X, EAST_Z, X_FAR } = lanes
  const { V_MAIN, V_TURN, V_LAB_IN, V_LAB, V_CRAWL } = speeds
  // a 90 deg turn of radius R, winding in and out over ramp: sign -1 is a left turn
  const turn = (sign, R, ramp) => {
    const len = 2 * ramp + ((Math.PI / 2) * R - ramp)
    return { len, k: (s) => (sign / R) * Math.min(1, s / ramp, (len - s) / ramp) }
  }
  const endOf = (pieces) => {
    const t = integrate(0, 0, 0, pieces)
    return [t.x[t.x.length - 1], t.z[t.z.length - 1]]
  }
  const T90 = [1.55, 0.9] // the trucks' turn, onto and off the main road
  const TE90 = endOf([turn(1, ...T90)])

  /* the car park: off the spur's south side, between the noticeboard and the lab
     road, its open side to the floor (the walkway in) at the south */
  const CAR_PARK = [7.56, -0.95] // the car's middle, nose to the west
  const BUS_PARK = [7.61, -1.0]
  const CAR_TURN = [0.75, 0.35]
  const BUS_TURN = [1.1, 0.5]

  // in along the main road from the west, a left turn up the lab road (as the
  // trucks), and a tight left into the car park
  const inLeg = (park, axle, [R, ramp]) => {
    const te = endOf([turn(1, R, ramp)])
    const rear = park[0] - axle // the rear axles' midpoint, parked
    const run = NORTH_X - TE90[0] + X_FAR
    const up = EAST_Z - TE90[1] - (park[1] + te[1])
    const pieces = [straight(run), turn(-1, ...T90), straight(up), turn(-1, R, ramp), straight(Math.max(0, NORTH_X - te[0] - rear))]
    const leg = integrate(-X_FAR, EAST_Z, 0, pieces)
    const lab = run + pieces[1].len // on the lab road
    const turnIn = lab + up // where the turn into the car park starts
    const tim = timing(leg, (s) => (s < run - 0.4 ? V_MAIN : s < lab + 0.3 ? V_TURN : s < turnIn - 0.5 ? V_LAB_IN : 0.8), { v0: V_MAIN, v1: 0, acc: 1.2, brake: 1.1 })
    return { leg, tim, dir: 1 }
  }
  const carIn = inLeg(CAR_PARK, CAR.axle, CAR_TURN)
  const busIn = inLeg(BUS_PARK, BUS.axle, BUS_TURN)
  // the bus out: reversing, its tail swings round into the in lane facing the gate;
  // then forward, a step across into the out lane, down to the main road and a left
  // turn onto it, eastbound, away
  const busOut = (() => {
    const rear = BUS_PARK[0] - BUS.axle
    const te = endOf([turn(1, ...BUS_TURN)])
    const back = integrate(rear, BUS_PARK[1], 0, [straight(Math.max(0, NORTH_X - rear - te[0])), turn(-1, ...BUS_TURN)])
    const x1 = back.x[back.x.length - 1]
    const z1 = back.z[back.z.length - 1]
    // the step's sideways reach, corrected for the curve it drives
    const STEP = 4.5
    let d = SOUTH_X - x1
    let e = null
    for (let i = 0; i < 3; i++) {
      e = integrate(x1, z1, Math.PI / 2, [straight(0.2), sidestep(STEP, -d)])
      d *= (SOUTH_X - x1) / (e.x[e.x.length - 1] - x1)
    }
    e = integrate(x1, z1, Math.PI / 2, [straight(0.2), sidestep(STEP, -d)])
    const zs = e.z[e.z.length - 1]
    const down = EAST_Z - TE90[0] - zs
    const fwd = integrate(x1, z1, Math.PI / 2, [straight(0.2), sidestep(STEP, -d), straight(down), turn(-1, ...T90), straight(X_FAR - SOUTH_X - TE90[1])])
    const t2 = 0.2 + STEP + down // where the turn onto the main road starts
    return {
      back: { leg: back, tim: timing(back, () => 0.7, { v0: 0, v1: 0, acc: 0.5, brake: 0.5 }), dir: -1 },
      fwd: { leg: fwd, tim: timing(fwd, (s) => (s < 1.2 ? V_CRAWL : s < t2 - 0.3 ? V_LAB : s < t2 + turn(1, ...T90).len + 0.3 ? V_TURN : V_MAIN), { v0: 0, v1: V_MAIN, acc: 1.2, brake: 1.1 }), dir: 1 },
    }
  })()
  const PAUSE = 0.6 // stopped, from reverse to forward

  /* where a vehicle is: its footprint, from a leg, the distance along it and the
     direction driven, and its rear axles' offset from its middle */
  const legPt = { x: 0, z: 0, phi: 0, k: 0 }
  function footOn(run, s, dim, out = {}) {
    sampleLeg(run.leg, s, legPt)
    const th = run.dir > 0 ? legPt.phi : legPt.phi + Math.PI
    out.hx = Math.cos(th)
    out.hz = Math.sin(th)
    out.x = legPt.x - out.hx * dim.axle
    out.z = legPt.z - out.hz * dim.axle
    out.len = dim.len
    out.w = dim.w
    return out
  }
  // a drive: legs one after another, from t0 (factory time); the footprint at T
  function driveAt(drive, T, out) {
    let t = T - drive.t0
    if (t < 0) return null // not yet
    for (const part of drive.parts) {
      if (part.hold) {
        if (t < part.hold) return footOn(part.run, part.s, drive.dim, out)
        t -= part.hold
        continue
      }
      const d = part.run.tim.total
      if (t < d) return footOn(part.run, part.run.tim.at(t), drive.dim, out)
      t -= d
    }
    return null // done
  }
  const driveLen = (parts) => parts.reduce((a, p) => a + (p.hold ?? p.run.tim.total), 0)
  // the first start from t0 on (every 0.25 s) at which the whole drive keeps clear
  // of the trucks and traffic, and of any vehicle of ours (other)
  const fp = {}
  const fq = {}
  function clearFrom(t0, parts, dim, other) {
    const len = driveLen(parts)
    for (let k = 0; k < 600; k++) {
      const start = Math.ceil(t0 * 4) / 4 + k * 0.25
      const drive = { t0: start, parts, dim }
      let ok = true
      for (let T = start; T <= start + len && ok; T += 0.05) {
        const f = driveAt(drive, T, fp)
        if (!f) break
        if (busy(T, f)) ok = false
        else if (other) {
          const g = driveAt(other, T, fq)
          if (g && overlapPad(f, g)) ok = false
        }
      }
      if (ok) return start
    }
    if (import.meta.env.DEV) console.warn(`[arrivals] no clear start from ${t0.toFixed(1)}`)
    return t0 // never: the roads are never that full
  }
  const overlapPad = (a, b) => {
    // separating axes, with a gap of 0.3 nose to tail
    const axes = [[a.hx, a.hz], [-a.hz, a.hx], [b.hx, b.hz], [-b.hz, b.hx]]
    for (const [ux, uz] of axes) {
      const ra = (a.len / 2 + 0.15) * Math.abs(a.hx * ux + a.hz * uz) + (a.w / 2 + 0.05) * Math.abs(-a.hz * ux + a.hx * uz)
      const rb = (b.len / 2 + 0.15) * Math.abs(b.hx * ux + b.hz * uz) + (b.w / 2 + 0.05) * Math.abs(-b.hz * ux + b.hx * uz)
      if (Math.abs((b.x - a.x) * ux + (b.z - a.z) * uz) > ra + rb) return false
    }
    return true
  }
  // when, within a drive, a vehicle is over the boom's line: [from, to] in factory time
  function passes(drive) {
    const out = []
    let lo = null
    const end = drive.t0 + driveLen(drive.parts)
    for (let T = drive.t0; T <= end; T += 0.02) {
      const f = driveAt(drive, T, fp)
      const on = f && overArm(f)
      if (on && lo === null) lo = T
      if (!on && lo !== null) {
        out.push([lo, T - 0.02])
        lo = null
      }
    }
    if (lo !== null) out.push([lo, end])
    return out
  }

  /* the vehicles */
  const car = visitorCar(paint(CLAY_GREYS[4]))
  const buses = [0, 1].map(() => visitorBus(paint(CLAY_GREYS[1])))
  for (const g of [car, ...buses]) {
    g.userData.live = true
    g.visible = false
    g.position.set(CAR_PARK[0], 0, CAR_PARK[1]) // pops in with its ring in the intro, though hidden
    add(g)
  }
  const place = (g, f) => {
    g.visible = true
    g.position.set(f.x, 0, f.z)
    g.rotation.y = Math.atan2(-f.hz, f.hx)
  }

  /* the visitors: hatless figures, hidden until they step out */
  const visitors = Array.from({ length: POOL }, (_, i) => {
    const wk = createWorker({ role: 'haul', pos: [CAR_PARK[0], 0, CAR_PARK[1]], hat: false, phase: i * 1.7 })
    wk.visitor = true
    workers.push(wk)
    return { wk, base: wk.group.scale.x }
  })

  /* the walks, as paths with right-angle corners (rounded r 0.3) */
  // the car's visitor: out of the car, west past the noticeboard (stop), round the
  // printer's corner and down its east side (stop), on down to the walkway along the
  // main road, west to the console (stop), on to the commons, then about there
  const carDoor = [CAR_PARK[0] - 0.08, CAR_PARK[1] + 0.12] // inside, by the door
  const carWalk = polyPath([[7.48, -0.5], [7.48, 0.0], [5.4, 0.0], [5.4, 0.6], [6.9, 0.6], [6.9, 6.25], [-7.3, 6.25], [-7.3, 3.15], [-5.7, 3.15]], 0.3) // round Fit-Quest's west end
  const carStops = [
    { s: carWalk.sAt(5.75, 0.0), hold: 7, face: N }, // the noticeboard
    { s: carWalk.sAt(6.9, 1.9), hold: 7, face: W }, // the printer
    { s: carWalk.sAt(2.6, 6.25), hold: 7, face: N }, // the console
    { s: carWalk.total },
  ]
  const carProg = program(0, carStops)
  // and then milling by the commons, along a short line south of it, for ever
  const mill = polyPath([[-6.45, 3.15], [-5.3, 3.15]], 0)
  const MILL0 = 1.15 - 0.4 // where the walk ends, on that line (x -5.7)
  const millProg = program(MILL0, [
    { s: MILL0, hold: 9, face: N },
    { s: 0.12, hold: 8, face: N + 0.5 },
    { s: 1.05, hold: 7, face: N - 0.35 },
    { s: MILL0, hold: 0.01 },
  ])
  // the bus's visitors: in a file from the door, west past the noticeboard (stop,
  // the file along its front), back along the far side of the gangway, down the
  // printer's east side (stop), and round and back up to the door
  const busDoor = [BUS_PARK[0] - (BUS.len / 2 - 0.2), BUS_PARK[1] + 0.05] // inside, at the door
  const busWalk = polyPath([[7.3, -0.5], [7.3, 0.0], [5.0, 0.0], [5.0, 0.6], [6.9, 0.6], [6.9, 3.3], [7.5, 3.3], [7.5, -0.45]], 0.3)

  // a visit's plan for n visitors (the first leads): when each steps out, the
  // file's program from tGo, and when each gets back in (Infinity: stays)
  function busPlan(tPark, n, j) {
    const lead = (n - 1) * GAP
    const prog = program(0, [
      { s: busWalk.sAt(5.3, 0.0) - lead, hold: 8, face: N },
      { s: busWalk.sAt(6.9, 2.75) - lead, hold: 8, face: W },
      { s: busWalk.total },
    ])
    const who = []
    let tGo = 0
    for (let i = 0; i < n; i++) {
      const tOut = tPark + 1.2 + i * 1.2
      const q = (n - 1 - i) * GAP
      tGo = Math.max(tGo, tOut + EMERGE + walkTime(q) + 1.0)
      who.push({ tOut, q, d: i * 0.2, l: (hash(j, i) - 0.5) * 0.12 })
    }
    for (const v of who) v.tBoard = tGo + v.d + prog.when(busWalk.total - v.q)
    return { kind: 'bus', path: busWalk, prog, who, tGo, door: busDoor, out: [7.3, -0.5], end: [7.5, -0.45], last: Math.max(...who.map((v) => v.tBoard)) + EMERGE }
  }
  function carPlan(tPark) {
    const tOut = tPark + 1.0
    return { kind: 'car', path: carWalk, prog: carProg, who: [{ tOut, q: 0, d: 0, l: 0, tBoard: Infinity }], tGo: tOut + EMERGE + 0.4, door: carDoor, out: [7.48, -0.5] }
  }

  /* the timetable, from start() on */
  let mode = null // 'car' or 'bus', once the count is in
  let carDrive = null
  let carVisit = null
  const visits = [] // the bus's: { tA, inDrive, plan, outDrive, gone }
  const windows = [] // the boom's: [from, to] in factory time, as the drives pass the arm
  const BUS_IN = [{ run: busIn }]
  const BUS_OUT = [{ run: busOut.back }, { hold: PAUSE, run: busOut.fwd, s: 0 }, { run: busOut.fwd }]
  function nextVisit() {
    const j = visits.length
    const prev = visits[j - 1]
    const from = j ? Math.max(prev.tA + 90 + hash(j, 3) * 30, prev.tD + 2) : anchor
    const tA = clearFrom(from, BUS_IN, BUS, prev?.outDrive)
    const inDrive = { t0: tA, parts: BUS_IN, dim: BUS }
    const tPark = tA + busIn.tim.total
    const plan = busPlan(tPark, hash(j, 7) < 0.5 ? 5 : 6, j)
    const tD = clearFrom(plan.last + 1.0, BUS_OUT, BUS, null)
    const outDrive = { t0: tD, parts: BUS_OUT, dim: BUS }
    const v = { j, tA, tPark, inDrive, plan, tD, outDrive, gone: tD + driveLen(BUS_OUT) }
    visits.push(v)
    windows.push(...passes(inDrive), ...passes(outDrive))
    return v
  }
  let anchor = 0
  function start(count, T) {
    if (mode) return
    anchor = Math.ceil(T * 2) / 2 // on the half second, so a reload starts the same
    T = anchor
    mode = (count ?? 0) >= BUS_AT ? 'bus' : 'car'
    if (mode === 'car') {
      const tA = clearFrom(T, [{ run: carIn }], CAR, null)
      carDrive = { t0: tA, parts: [{ run: carIn }], dim: CAR }
      carVisit = carPlan(tA + carIn.tim.total)
      windows.push(...passes(carDrive))
    } else nextVisit()
  }
  // the bus visits around T (the one on, and the one leaving or coming), made as needed
  function visitsNear(T) {
    if (mode !== 'bus') return []
    while (visits[visits.length - 1].tA < T + 40) nextVisit()
    return visits.filter((v) => T >= v.tA - 1 && T <= v.gone + 1)
  }

  /* drawing */
  const f0 = {}
  const at = { x: 0, z: 0, dx: 1, dz: 0 }
  function hide(v) {
    v.wk.group.scale.setScalar(v.base * 1e-4)
    v.wk.state.moving = false
  }
  // a visitor of a plan at T: true if shown
  function pose(vis, plan, who, T, still) {
    const g = vis.wk.group
    const st = vis.wk.state
    st.moving = false
    st.carrying = false
    const set = (x, z, yaw, k = 1) => {
      g.position.x = x
      g.position.z = z
      g.rotation.y = yaw
      g.scale.setScalar(vis.base * k)
    }
    if (T < who.tOut) return false
    const P = plan.path
    // stepping out: from inside, by the door, to the walk's start
    if (T < who.tOut + EMERGE) {
      const k = smooth(0, 1, (T - who.tOut) / EMERGE)
      set(lerp(plan.door[0], plan.out[0], k), lerp(plan.door[1], plan.out[1], k), yawOf(plan.out[0] - plan.door[0], plan.out[1] - plan.door[1]), lerp(0.75, 1, k))
      st.moving = !still
      return true
    }
    let s
    let moving = false
    let dir = 1
    let face = null
    let fk = 0
    const tau = T - plan.tGo - who.d
    if (tau < 0) {
      // gathering: along the walk to a place in the file, then waiting there
      const u = T - who.tOut - EMERGE
      const dur = walkTime(who.q)
      s = who.q > 0 ? trap(who.q, dur, u) : 0
      moving = who.q > 0 && u < dur - 0.05
    } else {
      const p = plan.prog.at(tau)
      s = who.q + p.s
      moving = p.moving
      dir = p.dir
      face = p.face
      fk = p.k
    }
    if (T >= who.tBoard) {
      // getting back in: from the walk's end to the door, and in
      const k = smooth(0, 1, (T - who.tBoard) / EMERGE)
      if (k >= 1) return false
      set(lerp(plan.end[0], plan.door[0], k), lerp(plan.end[1], plan.door[1], k), yawOf(plan.door[0] - plan.end[0], plan.door[1] - plan.end[1]), lerp(1, 0.75, k))
      st.moving = !still
      return true
    }
    if (plan.kind === 'car' && tau >= plan.prog.total) {
      // about the commons, for ever
      const m = millProg.at((tau - plan.prog.total) % millProg.total)
      mill.at(m.s, at)
      const yaw = yawOf(at.dx * m.dir, at.dz * m.dir)
      set(at.x, at.z, m.face === null ? (m.moving ? yaw : N) : turnTo(N, m.face, m.k))
      st.moving = m.moving && !still
      return true
    }
    P.at(Math.min(s, P.total), at)
    const yaw = yawOf(at.dx * dir, at.dz * dir)
    set(at.x - at.dz * who.l, at.z + at.dx * who.l, face === null ? yaw : turnTo(yaw, face, fk))
    st.moving = moving && !still
    return true
  }
  const drawn = [] // the vehicles drawn this frame, as footprints, for the gate
  function draw(T, still) {
    car.visible = false
    buses.forEach((b) => (b.visible = false))
    drawn.length = 0
    let used = 0
    if (still && mode) {
      // reduced motion: the car parked and its visitor at the noticeboard; or the
      // bus waiting at the gate
      if (mode === 'car') {
        place(car, footOn(carIn, carIn.leg.total, CAR, f0))
        const plan = carVisit
        const who = plan.who[0]
        pose(visitors[0], plan, who, plan.tGo + plan.prog.when(carStops[0].s) + 3, true)
        used = 1
      } else {
        place(buses[0], { x: NORTH_X, z: gateAt[1] + 0.32 + BUS.len / 2, hx: 0, hz: -1 })
      }
    } else if (mode === 'car') {
      const f = driveAt(carDrive, T, f0)
      if (T >= carDrive.t0) {
        place(car, f ?? footOn(carIn, carIn.leg.total, CAR, f0))
        if (f) drawn.push({ ...f }) // moving: the guard watches it
      }
      if (pose(visitors[0], carVisit, carVisit.who[0], T, false)) used = 1
    } else if (mode === 'bus') {
      let b = 0
      for (const v of visitsNear(T)) {
        const f = T < v.tPark ? driveAt(v.inDrive, T, f0) : T < v.tD ? footOn(busIn, busIn.leg.total, BUS, f0) : driveAt(v.outDrive, T, f0)
        if (f && b < buses.length) {
          place(buses[b++], f)
          if (T < v.tPark || T >= v.tD) drawn.push({ ...f })
        }
        if (T >= v.tPark && T < v.plan.last + 0.1)
          v.plan.who.forEach((who, i) => {
            if (pose(visitors[i], v.plan, who, T, false)) used = Math.max(used, i + 1)
            else hide(visitors[i])
          })
      }
    }
    for (let i = 0; i < POOL; i++) if (i >= used) hide(visitors[i])
    // hidden figures wait inside the car park, out of every walk's way
    visitors.forEach((v) => {
      if (v.wk.group.scale.x < v.base * 0.01) v.wk.group.position.set(BUS_PARK[0] + 0.3, 0, BUS_PARK[1])
    })
    return drawn
  }
  // the boom's windows near T, for the gate
  const windowsNear = (T) => {
    if (mode === 'bus') visitsNear(T)
    return windows.filter(([a, b]) => b > T - 60 && a < T + 60)
  }

  /* dev */
  // every drive's route as footprints every few cm, for the clearance sweep
  const sweep = () => {
    const out = []
    for (const [run, dim] of [[carIn, CAR], [busIn, BUS], [busOut.back, BUS], [busOut.fwd, BUS]])
      for (let s = 0; s <= run.leg.total; s += 0.05) {
        const f = footOn(run, s, dim, {})
        if (Math.abs(f.x) < 18) out.push([f.x, f.z, f.hx, f.hz, f.len / 2, f.w / 2])
      }
    return out
  }
  // the vehicles of ours on the road at T, as footprints
  const footprints = (T) => {
    if (mode === 'car') {
      const f = driveAt(carDrive, T, {})
      return f && T >= carDrive.t0 ? [f] : []
    }
    if (mode === 'bus')
      return visitsNear(T)
        .map((v) => (T < v.tPark ? driveAt(v.inDrive, T, {}) : T >= v.tD ? driveAt(v.outDrive, T, {}) : null))
        .filter(Boolean)
    return []
  }
  const timetable = () =>
    mode === 'car'
      ? { mode, start: anchor, car: carDrive.t0, parked: carDrive.t0 + carIn.tim.total, out: carVisit.who[0].tOut, mill: carVisit.tGo + carProg.total }
      : { mode, start: anchor, visits: visits.map((v) => ({ in: +v.tA.toFixed(2), parked: +v.tPark.toFixed(2), n: v.plan.who.length, tour: +v.plan.tGo.toFixed(1), aboard: +v.plan.last.toFixed(1), out: +v.tD.toFixed(2), gone: +v.gone.toFixed(1) })) }
  // dev: forget the timetable, for the sweep to try each mode
  const reset = () => {
    mode = null
    carDrive = carVisit = null
    visits.length = 0
    windows.length = 0
  }
  return { start, reset, draw, windowsNear, started: () => !!mode, mode: () => mode, sweep, footprints, timetable, visitors: visitors.map((v) => v.wk) }
}
