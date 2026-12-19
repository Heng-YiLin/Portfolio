// The fire drill. Every third cycle one machine catches fire, in turn the 3D
// printer, the Fortus phone and the homelab rack. Its workers step back and point,
// a responder fetches the extinguisher from its stand, puts the fire out, and
// takes it back; then everyone carries on. All of it is a function of the factory's
// clock, so any moment can be drawn (seek), and the reduced-motion still has no
// fire. Flames, smoke, spray and the extinguishers are one instanced mesh with a
// colour per instance: one draw call, no shadows.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DynamicDrawUsage, EdgesGeometry, Group, InstancedMesh, LatheGeometry, LineSegments, Matrix4, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Euler, Vector2, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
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
    toStand: [[4.18, 2.5]], // straight off the plinth's side, not along its corner
    stand: [4.3, 3.0], // in the gap between the printer and Buddy, north of Buddy's spur
    toSpot: [],
    spot: [4.95, 3.0],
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
    responder: { station: 'homelab' },
    toStand: [],
    stand: [2.72, -3.45],
    toSpot: [],
    spot: [2.4, -3.52],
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
    [0.46, 0.16],
    [0.5, 0.32],
    [0.42, 0.52],
    [0.12, 0.9],
    [0, 1],
  ].map(([x, y]) => new Vector2(x, y)),
  8, // unlit flat colour: only the outline shows, so few sides and bands will do
)
// The extinguisher, upright with its base at the origin: a red bottle with a
// rounded shoulder, a dark valve head with its lever, and a dark hose down the
// front. One merged, vertex-coloured geometry, drawn by one instanced mesh. Its
// silhouette is what matters: it should read as an extinguisher, not a drop.
const tint = (g, hex) => {
  g = g.index ? g.toNonIndexed() : g
  for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a)
  const c = new Color(hex)
  g.setAttribute('color', new BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3))
  return g
}
const BODY = [
  tint(new LatheGeometry([[0, 0], [0.028, 0], [0.028, 0.105], [0.022, 0.122], [0.01, 0.13]].map(([x, y]) => new Vector2(x, y)), 12), 0xd64545),
  tint(new CylinderGeometry(0.011, 0.011, 0.025, 12).translate(0, 0.14, 0), 0x2f343b), // the valve head
  tint(new BoxGeometry(0.05, 0.008, 0.014).translate(-0.012, 0.156, 0).rotateZ(0.12), 0x2f343b), // its lever
]
const BOTTLE = mergeGeometries([
  ...BODY,
  tint(new CylinderGeometry(0.006, 0.006, 0.1, 6).rotateX(0.32).translate(0, 0.095, 0.034), 0x2f343b), // the hose, down the front
])
// its ink edges, like every other clay part (35 deg); the thin hose has none
const BOTTLE_EDGES = new EdgesGeometry(mergeGeometries(BODY), 35).attributes.position.array

const COL = {
  red: new Color(0xd64545),
  orange: new Color(0xf08a24),
  core: new Color(0xffd27a),
  smoke: new Color(0xa3abb4),
  cloud: new Color(0xeef1f4), // the extinguisher's cloud: paper white,
  cloudDk: new Color(0xd9dee4), // and a shade darker for its depth
}

/**
 * items: { id: { pos: [x, z], workers: [worker] , fire: [x, y, z] } } in world
 * terms; stationWorker(id), loadPhase(id) and clock(t, still) come from the factory;
 * walker is the lane walker.
 */
export function createFire({ items, stationWorker, loadPhase, clock, cycle, walker, ink }) {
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
    stand.userData.band = 3 // all in one ring, whose merge already has their grey: no extra draw calls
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

  const fx = new InstancedMesh(DROP, new MeshBasicMaterial({ color: 0xffffff }), 160)
  const ext = new InstancedMesh(BOTTLE, new MeshLambertMaterial({ vertexColors: true }), drills.length + 1)
  ext.castShadow = false // small: no shadow
  ext.receiveShadow = true
  ext.frustumCulled = false
  ext.userData.noEdges = true
  ext.raycast = () => {}
  const extLines = new Float32Array(BOTTLE_EDGES.length * ext.instanceMatrix.count)
  const extGeo = new BufferGeometry()
  extGeo.setAttribute('position', new BufferAttribute(extLines, 3).setUsage(DynamicDrawUsage))
  const extInk = new LineSegments(extGeo, ink)
  extInk.frustumCulled = false
  extInk.raycast = () => {}
  const EV = new Vector3() // the bottle edges, per instance
  let ne = 0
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
    if (n >= fx.instanceMatrix.count) return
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
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(tilt, yaw, 0, 'YXZ')), S.set(1, 1, 1))
    if (ne < ext.instanceMatrix.count) {
      const o = ne * BOTTLE_EDGES.length
      for (let k = 0; k < BOTTLE_EDGES.length; k += 3) {
        EV.fromArray(BOTTLE_EDGES, k).applyMatrix4(M).toArray(extLines, o + k)
      }
      ext.setMatrixAt(ne++, M)
    }
    return NOZ.set(x + ax * 0.15, y + ay * 0.15, z + az * 0.15)
  }

  // where the nozzle is while spraying: the hand's place at the spray spot, fully
  // aimed (the same offsets as the bottle drawn below), so the cloud can be drawn
  // at any t, even after the extinguisher is lowered
  const nozzle = (dr) => {
    if (dr.noz) return dr.noz
    const g = dr.wk.group
    const yaw = Math.atan2(dr.fire.x - dr.spot[0], dr.fire.z - dr.spot[1])
    const W = new Matrix4().compose(new Vector3(dr.spot[0], 0, dr.spot[1]), new Quaternion().setFromEuler(new Euler(0, yaw, 0)), g.scale.clone())
    const h = new Vector3(0.07, 0.34, 0.28).applyMatrix4(W)
    const tilt = 0.9
    dr.noz = new Vector3(h.x + Math.sin(yaw) * Math.sin(tilt) * 0.15, h.y - 0.02 + Math.cos(tilt) * 0.15, h.z + Math.cos(yaw) * Math.sin(tilt) * 0.15)
    return dr.noz
  }

  // a soft lumpy puff of radius r: three squashed teardrops round a centre
  const puff = (x, y, z, r, seed, t, dark) => {
    for (let l = 0; l < 3; l++) {
      const ang = seed * 2.4 + l * 2.09 + Math.sin(t * 0.9 + seed) * 0.4
      const rr = r * (0.8 - l * 0.12)
      const ox = Math.cos(ang) * r * 0.45
      const oz = Math.sin(ang) * r * 0.45
      const oy = (l - 1) * r * 0.25
      put(x + ox, y + oy - rr * 0.75, z + oz, rr * 2, rr * 1.55, rr * 2, (l === 2) !== dark ? COL.cloudDk : COL.cloud, 0, 0, ang)
    }
  }

  // the extinguisher's cloud: puffs leave the nozzle small and fast, grow about
  // 4x as they slow, and overlap into a cone that swells round the flames;
  // when the spray stops it lingers, spreads, rises and thins out over ~3 s
  const TRAVEL = 1.1 // a puff's flight from nozzle to fire
  const EMIT = 0.04 // between puffs
  const LINGER = 3.2
  function cloud(dr, tau, sprayT, t) {
    const stopT = sprayT + SPRAY
    if (tau < sprayT || tau > stopT + LINGER) return
    const N = nozzle(dr)
    const F = dr.fire
    const extra = Math.max(0, tau - stopT) // seconds since the spray stopped
    const fade = 1 - smooth(1.0, LINGER, extra)
    const rise = 0.16 * extra
    const spread = 1 + 0.35 * smooth(0, LINGER, extra)
    const lift = 0.1 + Math.max(0, F.y - N.y) * 0.4
    const now = Math.min(tau, stopT)
    const i0 = Math.max(0, Math.ceil((now - TRAVEL * 1.25 - sprayT) / EMIT))
    const i1 = Math.floor((now - sprayT) / EMIT)
    for (let i = i0; i <= i1; i++) {
      const age0 = now - (sprayT + i * EMIT)
      const age = age0 + 0.3 * (1 - Math.exp(-extra / 0.6)) // drifts on, slowing, once the spray stops
      const u = Math.min(1, age / TRAVEL)
      const p = 1 - Math.pow(1 - u, 1.5) // fast out of the nozzle, slowing
      const past = Math.max(0, age0 / TRAVEL - 1) // arrived: sinks into the blob
      const r = (0.03 + 0.05 * smooth(0, 0.45, u)) * (1 - smooth(0, 0.25, past)) * spread * fade
      if (r < 0.003) continue
      const sway = Math.sin(t * 1.3 + i * 0.7) * 0.02 * p
      puff(lerp(N.x, F.x, p) + sway, lerp(N.y, F.y + 0.06, p) + Math.sin(p * Math.PI) * lift + rise, lerp(N.z, F.z, p) - sway, r, i, t, i % 2 === 1)
    }
    // round the fire: a blob that swells over the flames as they die
    const env = smooth(sprayT + 0.5, sprayT + 1.6, tau) * spread * fade
    if (env > 0.01) {
      for (let j = 0; j < 4; j++) {
        const ang = j * 1.57 + 0.4 + Math.sin(t * 0.6 + j) * 0.25
        const R = 0.07 * env * (1 + 0.08 * Math.sin(t * 1.1 + j * 1.9))
        puff(F.x + Math.cos(ang) * 0.06 * env, F.y + 0.09 * env + rise + (j % 2) * 0.03, F.z + Math.sin(ang) * 0.06 * env, R, 30 + j, t, j % 2 === 0)
      }
    }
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
    ne = 0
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
      cloud(dr, tau, sprayT, t)
      // the extinguisher in the responder's hands
      const a = dr.wk.state.act
      if (a?.carry) {
        const g = dr.wk.group
        g.updateMatrixWorld()
        // carried at the right side; aimed, held at the waist in front
        V.set(lerp(0.17, 0.07, a.aim), lerp(0.12, 0.34, a.aim), lerp(0.02, 0.28, a.aim)).applyMatrix4(g.matrixWorld)
        bottle(V.x, V.y - 0.02, V.z, a.aim * 0.9, g.rotation.y)
      }
    }
    fx.count = n
    ext.count = ne
    extGeo.setDrawRange(0, (ne * BOTTLE_EDGES.length) / 3)
    extGeo.attributes.position.needsUpdate = true
    ext.instanceMatrix.needsUpdate = true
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
        if (st >= T0) {
          const at = st - T0 + from
          const home = dr.home ?? walkerAt(at)
          const spray = at + plan(dr, home, home).spray
          return [dr.id, +at.toFixed(2), { sprayOn: +spray.toFixed(2), sprayOff: +(spray + SPRAY).toFixed(2) }]
        }
      }
      return [dr.id, null]
    })

  // whether a machine's drill is on at world time t (with a second either side)
  const busy = (id, t) => {
    for (const dt of [-1, 0, 1]) {
      const a = active(clock(t + dt))
      if (a && a.dr.id === id && a.tau < 20) return true
    }
    return false
  }

  const group = new Group()
  group.add(fx, ext, extInk)
  return { parts, mesh: group, pre, post, draw, schedule, drills, busy }
}
