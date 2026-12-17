// The fire drill. Every third cycle one machine catches fire, in turn the 3D
// printer, the Fortus phone and the homelab rack. Its workers step back and point,
// a responder fetches the extinguisher from its stand, puts the fire out, and
// takes it back; then everyone carries on. All of it is a function of the factory's
// clock, so any moment can be drawn (seek), and the reduced-motion still has no
// fire. Flames, smoke, spray and the extinguishers are one instanced mesh with a
// colour per instance: one draw call, no shadows.
import { Color, Group, InstancedMesh, LatheGeometry, Matrix4, MeshBasicMaterial, Quaternion, Euler, Vector2, Vector3 } from 'three'
import { box, clay } from './kit.js'

const smooth = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
const lerp = (a, b, k) => a + (b - a) * k

const WALK_V = 0.55 // brisk
const PICK = 0.7 // lifting the extinguisher off its stand, or putting it back
const NOTICE = 1.0 // the responder sees it and turns
const AIM = 0.5
const SPRAY = 3.0
const LOWER = 0.5
const WAIT = 1.0
const START = 7 // seconds after the machine's delivery, once its reaction is over

// Per machine: where the fire is (item-local, on the object's group, y up from
// the plinth top), who answers (a station's worker, or the lane walker), their
// way to the stand and from there to where they spray from, all in world x, z.
export const DRILLS = [
  {
    id: 'printer',
    fire: [-0.35, 0.36, 0.3], // on the bed, beside the print
    responder: { station: 'printer' },
    toStand: [[4.32, 2.92]],
    stand: [4.28, 3.42],
    toSpot: [[4.7, 3.62]],
    spot: [5.05, 3.25],
  },
  {
    id: 'fortus',
    fire: [0.25, 0.06, 0.22], // the phone's charging stand
    responder: { station: 'fortus' },
    toStand: [[-0.35, -3.22]],
    stand: [0.9, -3.2],
    toSpot: [],
    spot: [0.45, -3.35],
  },
  {
    id: 'homelab',
    fire: [0.2, 0.75, 0.38], // a server's vent on the rack's front
    responder: { walker: true },
    toStand: [],
    stand: [-7.35, 1.42],
    toSpot: [[-7.0, 1.65]],
    spot: [-5.6, 1.62],
  },
]

// a polyline walked at WALK_V: its length and a point at distance s
function line(pts) {
  const seg = []
  let total = 0
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    seg.push([pts[i - 1], pts[i], total, l])
    total += l
  }
  return {
    total,
    at(s, out) {
      for (const [a, b, s0, l] of seg) {
        if (s <= s0 + l || seg[seg.length - 1][0] === a) {
          const k = l ? Math.min(1, Math.max(0, (s - s0) / l)) : 0
          out.x = lerp(a[0], b[0], k)
          out.z = lerp(a[1], b[1], k)
          out.dx = (b[0] - a[0]) / (l || 1)
          out.dz = (b[1] - a[1]) / (l || 1)
          return out
        }
      }
      out.x = pts[0][0]
      out.z = pts[0][1]
      return out
    },
  }
}

// a teardrop of unit height, its round end down
const DROP = new LatheGeometry(
  [
    [0, 0],
    [0.3, 0.04],
    [0.46, 0.16],
    [0.5, 0.32],
    [0.42, 0.52],
    [0.27, 0.72],
    [0.12, 0.9],
    [0, 1],
  ].map(([x, y]) => new Vector2(x, y)),
  10,
)
const COL = {
  red: new Color(0xd64545),
  orange: new Color(0xf08a24),
  core: new Color(0xffd27a),
  smoke: new Color(0xa3abb4),
  spray: new Color(0xcdd6e0), // pale, but a shade under the paper so it reads over the floor
  bottle: new Color(0xd64545),
  cap: new Color(0x2f343b),
}

/**
 * items: { id: { pos: [x, z], workers: [worker] , fire: [x, y, z] } } in world
 * terms; stationWorker(id), loadPhase(id) and clock(t, still) come from the factory;
 * walker is the lane walker.
 */
export function createFire({ items, stationWorker, loadPhase, clock, cycle, walker }) {
  const parts = []
  const drills = DRILLS.map((d, i) => {
    const it = items[d.id]
    const fire = new Vector3(it.pos[0] + d.fire[0], 0.1 + d.fire[1], it.pos[1] + d.fire[2])
    const wk = d.responder.walker ? walker : stationWorker(d.responder.station)
    const home = d.responder.walker ? null : [wk.group.position.x, wk.group.position.z]
    // the stand: a post with a bracket, the extinguisher (drawn below) on it
    const stand = new Group()
    const m = clay(0x7a828c) // the factory's frame grey: merges in with the parts round it
    stand.add(box(0.12, 0.012, 0.12, m, { pos: [0, 0.006, 0] }))
    stand.add(box(0.025, 0.2, 0.025, m, { pos: [-0.045, 0.1, 0] }))
    stand.add(box(0.05, 0.012, 0.05, m, { pos: [-0.02, 0.15, 0] }))
    stand.position.set(d.stand[0], 0, d.stand[1])
    parts.push(stand)
    return { ...d, i, it, fire, wk, home, lp: loadPhase(d.id) }
  })

  // the timetable of one drill, given where the responder starts and ends
  function plan(dr, from, to) {
    const a = line([from, ...dr.toStand, dr.stand])
    const b = line([dr.stand, ...dr.toSpot, dr.spot])
    const c = line([dr.stand, ...[...dr.toStand].reverse(), to])
    const T = []
    let s = NOTICE
    const step = (name, dur, extra) => {
      T.push({ name, t0: s, dur, ...extra })
      s += dur
    }
    step('fetch', a.total / WALK_V, { path: a })
    step('pick', PICK)
    step('go', b.total / WALK_V, { path: b })
    step('aim', AIM)
    step('spray', SPRAY)
    step('lower', LOWER + WAIT)
    step('back', b.total / WALK_V, { path: b, reverse: true })
    step('put', PICK)
    step('home', c.total / WALK_V, { path: c })
    return { T, end: s, spray: T.find((x) => x.name === 'spray').t0 }
  }

  // which drill is on at factory time T, and how far in
  function active(T) {
    for (const dr of drills) {
      const cy = Math.floor((T - dr.lp - START) / cycle)
      if (cy % 3 !== 0 || (cy / 3) % 3 !== dr.i) continue
      const t0 = cy * cycle + dr.lp + START
      return { dr, tau: T - t0, t0 }
    }
    return null
  }

  const fx = new InstancedMesh(DROP, new MeshBasicMaterial({ color: 0xffffff }), 56)
  fx.castShadow = fx.receiveShadow = false
  fx.frustumCulled = false
  fx.userData.noEdges = true
  fx.raycast = () => {}
  const M = new Matrix4()
  const Q = new Quaternion()
  const E = new Euler()
  const P = new Vector3()
  const S = new Vector3()
  const V = new Vector3()
  let n = 0
  const put = (x, y, z, sx, sy, sz, col, rx = 0, rz = 0, ry = 0) => {
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz)) // turned, then tipped along its own facing
    fx.setMatrixAt(n, M)
    fx.setColorAt(n, col)
    n++
  }
  // the extinguisher: a red bottle with a dark cap, upright at world point (x, y, z)
  // returns the nozzle's tip, where a spray leaves it
  const NOZ = new Vector3()
  const bottle = (x, y, z, tilt = 0, yaw = 0) => {
    const ax = Math.sin(yaw) * Math.sin(tilt)
    const ay = Math.cos(tilt)
    const az = Math.cos(yaw) * Math.sin(tilt)
    put(x, y, z, 0.055, 0.13, 0.055, COL.bottle, tilt, 0, yaw)
    put(x + ax * 0.12, y + ay * 0.12, z + az * 0.12, 0.022, 0.03, 0.022, COL.cap, tilt, 0, yaw)
    return NOZ.set(x + ax * 0.15, y + ay * 0.15, z + az * 0.15)
  }

  const at = { x: 0, z: 0, dx: 0, dz: 1 }
  const cur = { dr: null, tau: 0, sched: null, t0: -1 }
  const AL = { k: 0, x: 0, z: 0 }

  // before the workers update: who is acting, and who is alarmed
  function pre(t, still) {
    for (const dr of drills) {
      dr.wk.state.act = null
      for (const w of dr.it.workers) w.state.alarm = null
    }
    cur.dr = null
    if (still) return
    const T = clock(t)
    const a = active(T)
    if (!a) return
    const { dr, tau, t0 } = a
    if (cur.t0 !== t0 || cur.sched?.dr !== dr) {
      // a station worker leaves from and comes back to their post; the lane
      // walker leaves from where it is and rejoins its lane where it will be
      const start = t - tau // in world time
      let sc
      if (dr.home) sc = plan(dr, dr.home, dr.home)
      else {
        const from = walkerAt(start)
        sc = plan(dr, from, from)
        for (let k = 0; k < 3; k++) sc = plan(dr, from, walkerAt(start + sc.end))
      }
      cur.sched = { dr, ...sc }
      cur.t0 = t0
    }
    const sc = cur.sched
    if (tau >= sc.end) return
    cur.dr = dr
    cur.tau = tau
    // the machine's own workers: stop, step back, point, until it is out and a beat after
    const outT = sc.spray + SPRAY
    AL.k = smooth(0.4, 1.2, tau) * (1 - smooth(outT + 1.0, outT + 2.2, tau))
    AL.x = dr.fire.x
    AL.z = dr.fire.z
    for (const w of dr.it.workers) w.state.alarm = AL
    dr.wk.state.act = actAt(sc, tau, t)
  }

  // the responder's pose and place at tau
  const act = { moving: false, stride: 0, carry: false, aim: 0, x: 0, z: 0, yaw: 0 }
  function actAt(sc, tau, t) {
    const dr = sc.dr
    act.moving = false
    act.carry = false
    act.aim = 0
    act.stride = t * 10
    let phase = sc.T[0]
    for (const ph of sc.T) if (tau >= ph.t0) phase = ph
    const u = tau - phase.t0
    const face = (x, z) => Math.atan2(x - act.x, z - act.z)
    if (tau < NOTICE) {
      // turns from what it was doing toward the stand
      const p0 = sc.T[0].path.at(0, at)
      act.x = p0.x
      act.z = p0.z
      act.yaw = Math.atan2(at.dx, at.dz)
      act.turnK = smooth(0, NOTICE, tau)
    } else if (phase.path) {
      const L = phase.path.total
      const s = phase.reverse ? L - u * WALK_V : u * WALK_V
      phase.path.at(Math.max(0, Math.min(L, s)), at)
      act.x = at.x
      act.z = at.z
      act.yaw = Math.atan2(at.dx, at.dz) + (phase.reverse ? Math.PI : 0)
      act.moving = true
      act.carry = phase.name === 'go' || phase.name === 'back'
      act.turnK = 1
    } else {
      const atSpot = phase.name === 'aim' || phase.name === 'spray' || phase.name === 'lower'
      const p = atSpot ? dr.spot : dr.stand
      act.x = p[0]
      act.z = p[1]
      act.yaw = atSpot ? face(dr.fire.x, dr.fire.z) : face(dr.stand[0] + 1, dr.stand[1]) + Math.PI / 2
      act.carry = phase.name === 'aim' || phase.name === 'spray' || phase.name === 'lower' || (phase.name === 'pick' ? u > PICK / 2 : u < PICK / 2)
      act.aim = phase.name === 'aim' ? smooth(0, AIM, u) : phase.name === 'spray' ? 1 : phase.name === 'lower' ? 1 - smooth(0, LOWER, u) : 0
      act.turnK = 1
    }
    return act
  }

  // after the lives: put the responders where their acts say
  function post(t, still) {
    for (const dr of drills) {
      const g = dr.wk.group
      const a = dr.wk.state.act
      if (a) {
        g.position.x = a.x
        g.position.z = a.z
        g.rotation.y = a.turnK < 1 ? g.rotation.y + Math.atan2(Math.sin(a.yaw - g.rotation.y), Math.cos(a.yaw - g.rotation.y)) * a.turnK : a.yaw
      } else if (dr.home) {
        g.position.x = dr.home[0]
        g.position.z = dr.home[1]
      }
    }
  }

  // after the world matrices: the flames, smoke, spray and extinguishers
  function draw(t, still) {
    n = 0
    const on = cur.dr && !still ? cur : null
    for (const dr of drills) {
      const held = on && on.dr === dr && dr.wk.state.act?.carry
      if (!held) bottle(dr.stand[0] - 0.02, 0.012, dr.stand[1])
    }
    if (on) {
      const { dr, tau } = on
      const sc = cur.sched
      const sprayT = sc.spray
      const grow = smooth(0, 2, tau) * (1 - smooth(sprayT + 0.4, sprayT + 2.8, tau))
      const F = dr.fire
      if (grow > 0.001) {
        // five flames: two red behind, two orange, a light core, swaying on sines
        const flames = [
          [0.04, 0.0, 1.0, COL.red],
          [-0.035, 0.02, 0.85, COL.red],
          [0.0, -0.035, 0.8, COL.orange],
          [-0.01, 0.04, 0.7, COL.orange],
          [0.0, 0.0, 0.5, COL.core],
        ]
        flames.forEach(([ox, oz, h, col], j) => {
          const fl = 1 + 0.18 * Math.sin(t * (5.3 + j * 0.9) + j * 1.7) + 0.08 * Math.sin(t * 11.1 + j)
          const H = 0.2 * h * grow * fl
          const W = 0.07 * (0.6 + 0.4 * h) * grow
          put(F.x + ox * grow, F.y, F.z + oz * grow, W, H, W, col, Math.sin(t * 2.1 + j) * 0.14, Math.sin(t * 1.7 + j * 2) * 0.16)
        })
      }
      // smoke: puffs rising and fading, lingering after the flames are out
      const smoke = smooth(0.6, 2.2, tau) * (1 - smooth(sprayT + 3.0, sprayT + 6.0, tau))
      for (let j = 0; j < 4 && smoke > 0.01; j++) {
        const a = (t * 0.35 + j / 4) % 1
        const r = (0.035 + a * 0.06) * smoke * Math.sin(Math.min(1, a * 1.2) * Math.PI)
        if (r < 0.004) continue
        put(F.x + Math.sin(a * 5 + j) * 0.05, F.y + 0.12 + a * 0.55, F.z + Math.cos(a * 4 + j) * 0.04, r * 2, r * 1.6, r * 2, COL.smoke)
      }
      // the extinguisher in the responder's hands, and its spray
      const a = dr.wk.state.act
      if (a?.carry) {
        const g = dr.wk.group
        g.updateMatrixWorld()
        // carried at the right side; aimed, held at the waist in front
        V.set(lerp(0.17, 0.07, a.aim), lerp(0.12, 0.34, a.aim), lerp(0.02, 0.28, a.aim)).applyMatrix4(g.matrixWorld)
        const N = bottle(V.x, V.y - 0.02, V.z, a.aim * 0.9, g.rotation.y)
        if (a.aim > 0.99 && on.tau >= sprayT && on.tau < sprayT + SPRAY) {
          // a continuous stream from the nozzle's tip: tight there, spreading as it
          // goes, lobbed in a gentle arc up onto the flames
          const k = smooth(sprayT, sprayT + 0.3, on.tau) * (1 - smooth(sprayT + SPRAY - 0.3, sprayT + SPRAY, on.tau))
          const lift = 0.1 + Math.max(0, F.y - N.y) * 0.4
          for (let j = 0; j < 28; j++) {
            const f = (t * 1.4 + j / 28) % 1
            const r = (0.011 + f * f * 0.05) * k
            put(lerp(N.x, F.x, f), lerp(N.y, F.y + 0.04, f) + Math.sin(f * Math.PI) * lift, lerp(N.z, F.z, f), r * 1.6, r * 1.3, r * 1.6, COL.spray)
          }
        }
      }
    }
    fx.count = n
    fx.instanceMatrix.needsUpdate = true
    if (fx.instanceColor) fx.instanceColor.needsUpdate = true
  }

  // where the lane walker is at world time t (it walks on its own clock)
  function walkerAt(t) {
    const p = walker.pathAt(t)
    return [p.x, p.z]
  }

  // dev: when each drill next starts, in world seconds from t
  const schedule = (from = 0) =>
    drills.map((dr) => {
      const T0 = clock(from)
      for (let cy = Math.floor(T0 / cycle) - 1; cy < Math.floor(T0 / cycle) + 12; cy++) {
        if (cy % 3 !== 0 || (cy / 3) % 3 !== dr.i) continue
        const st = cy * cycle + dr.lp + START
        if (st >= T0) return [dr.id, +(st - T0 + from).toFixed(2)]
      }
      return [dr.id, null]
    })

  return { parts, mesh: fx, pre, post, draw, schedule, drills }
}
