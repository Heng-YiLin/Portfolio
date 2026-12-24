// The bug turrets: one at each corner of the lab. Every so often a few bugs fly in
// from out of frame; the turret on that corner swings round, and shoots them down
// one by one. Between times each turret looks slowly from side to side.
//
// All of it is a function of the factory's clock (seek works, nothing is simulated).
// Everything is plain clay, so batch.js and ink.js draw it with the rest: no draw
// calls of its own. The turrets are squat and boxy, twin-barrelled, on a post.
// Reduced motion: the turrets face out, and there are no bugs.
import { Group, IcosahedronGeometry } from 'three'
import { ACCENT, box, clay, cyl, mesh, paint } from './kit.js'
import { hash } from './drones.js'

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const smooth = (a, b, x) => {
  const k = clamp01((x - a) / (b - a))
  return k * k * (3 - 2 * k)
}
const lerp = (a, b, k) => a + (b - a) * k
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k

// where each stands, and the way (x, z) its bugs come from: out over the open
// floor and the roads, clear of the runway's climb-out and the drones' height
export const TURRETS = [
  { x: -7.35, z: 5.65, from: [-1, 0.25] }, // front left
  { x: 7.1, z: 5.55, from: [0.45, 1] }, // front right
  { x: 6.95, z: -4.85, from: [1, -0.35] }, // back right
  { x: -9.9, z: -4.8, from: [-1, -0.6] }, // back left, past the runway: nearer in, the radar hides it
]
const HEAD_Y = 0.52 // the gun's pivot
const MUZZLE = 0.34 // its barrels' ends, out from the pivot

const SLOT = 26 // seconds: one visit in each, starting 0-SPREAD s in
const SPREAD = 7
const MAX = 3 // bugs a visit, 1 to 3
const FLY = 5 // from out of frame to where a bug is hit
const EACH = 1.5 // between one bug's end and the next's
const FALL = 0.75 // shot, to the floor
const SHOTS = [-0.62, -0.34, -0.06] // a burst: when each bolt arrives, before the hit; the last one hits
const BOLT = 0.16 // a bolt's flight

// visit i: when it starts, whose corner, how many bugs
function visit(i) {
  return { t: i * SLOT + hash(i + 0.13) * SPREAD, k: Math.floor(hash(i + 0.41) * TURRETS.length), n: 1 + Math.floor(hash(i + 0.77) * MAX) }
}
// bug b of a visit at tau seconds into it: alive on its way in, then falling
function bugAt(i, k, b, tau, out) {
  const T = TURRETS[k]
  const end = FLY + b * EACH
  const [fx, fz] = T.from
  const l = Math.hypot(fx, fz)
  const h = hash(i * 7 + b + 0.3)
  const p = Math.min(tau, end)
  const left = end - p // seconds from where it is hit
  const far = 1.9 + left * 1.7
  // it weaves as it comes, less so at the end, so the turret can hit it
  const w = Math.sin(p * 3.1 + h * 6) * 0.35 + Math.sin(p * 1.7 + h * 9) * 0.3 + (b - 1) * 0.35
  out.x = T.x + (fx / l) * far - (fz / l) * w
  out.z = T.z + (fz / l) * far + (fx / l) * w
  out.y = 1.35 + h * 0.2 + Math.sin(p * 4.3 + h * 5) * 0.1
  out.yaw = Math.atan2(fz, -fx) + Math.cos(p * 3.1 + h * 6) * 0.4 // nose along +x
  out.fall = clamp01((tau - end) / FALL)
  out.on = tau > 0 && tau < end + FALL
  return out
}

function turretModel() {
  const g = new Group()
  g.userData.live = true
  const shell = clay(0xb3bac2)
  const dark = clay(0x3b4148)
  g.add(cyl(0.2, 0.24, 0.07, clay(0x9aa2ab), { pos: [0, 0.035, 0] }, 8))
  g.add(box(0.1, 0.36, 0.1, dark, { pos: [0, 0.25, 0] }))
  const head = new Group() // turns about y
  head.userData.live = true
  head.position.y = HEAD_Y
  head.add(box(0.16, 0.05, 0.26, dark, { pos: [0, -0.11, 0] })) // the yoke
  g.add(head)
  const gun = new Group() // tips up and down, and kicks back
  gun.userData.live = true
  gun.add(box(0.28, 0.17, 0.2, shell, { pos: [-0.02, 0, 0] }))
  gun.add(box(0.13, 0.13, 0.08, dark, { pos: [-0.04, -0.01, 0.14] })) // the magazine
  for (const s of [-1, 1]) gun.add(box(0.24, 0.045, 0.045, dark, { pos: [0.22, -0.015, s * 0.055], shadow: false }))
  const eye = box(0.012, 0.035, 0.12, paint(ACCENT), { pos: [0.125, 0.055, 0], shadow: false })
  eye.userData.noEdges = true
  gun.add(eye)
  head.add(gun)
  return { group: g, head, gun }
}

// a beetle, nose along +x: red wing cases, a dark head, two pale wings
function bugModel() {
  const g = new Group()
  g.userData.live = true
  const shell = mesh(new IcosahedronGeometry(0.1, 1), paint(0xd64545), { scale: [1.2, 0.7, 0.9], shadow: false })
  const head = mesh(new IcosahedronGeometry(0.055, 0), paint(0x3d434b), { pos: [0.12, 0, 0], shadow: false })
  head.userData.noEdges = true
  g.add(shell, head)
  const wings = [-1, 1].map((s) => {
    const w = new Group()
    w.userData.live = true
    w.position.set(-0.02, 0.06, s * 0.03)
    w.add(box(0.1, 0.008, 0.18, paint(0xf7f9fb), { pos: [-0.02, 0, s * 0.09], shadow: false }))
    g.add(w)
    return w
  })
  g.visible = false
  return { group: g, wings }
}

export function createTurrets() {
  const turrets = TURRETS.map((T, i) => {
    const m = turretModel()
    m.group.position.set(T.x, 0, T.z)
    m.group.userData.noFrame = true // inside the overview already
    m.rest = Math.atan2(-T.from[1], T.from[0])
    m.i = i
    return m
  })
  const bugs = Array.from({ length: MAX }, bugModel)
  const bolt = new Group() // one bolt in the air at a time
  bolt.userData.live = true
  const bar = box(0.3, 0.035, 0.035, paint(ACCENT), { shadow: false })
  bar.userData.noEdges = true
  bolt.add(bar)
  bolt.visible = false
  const burst = new Group() // the hit: a few chips flying out
  burst.userData.live = true
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4
    const y = 1 - (2 * (i + 0.5)) / 7
    const r = Math.sqrt(1 - y * y)
    const chip = box(0.07, 0.07, 0.07, paint(i % 2 ? 0xffd27a : 0xd64545), { pos: [Math.cos(a) * r * 0.24, y * 0.24, Math.sin(a) * r * 0.24], rot: [a, a, 0], shadow: false })
    chip.userData.noEdges = true
    burst.add(chip)
  }
  burst.visible = false
  const flying = [...bugs.map((b) => b.group), bolt, burst]
  for (const o of flying) {
    o.userData.noFrame = true
    o.userData.noIntro = true
  }
  const p = {}
  const q = {}

  // a turret's aim at (x, y, z)
  const aim = (T, o, out) => {
    const dx = o.x - T.x
    const dz = o.z - T.z
    out.yaw = Math.atan2(-dz, dx)
    out.tip = Math.atan2(o.y - HEAD_Y, Math.hypot(dx, dz))
    return out
  }
  const aimA = {}
  const aimB = {}

  function live(T, still) {
    for (const o of flying) o.visible = false
    const i = Math.floor(T / SLOT)
    const v = visit(i)
    const tau = T - v.t
    const last = FLY + (v.n - 1) * EACH
    turrets.forEach((m, k) => {
      let yaw = m.rest + (still ? 0 : Math.sin(T * 0.4 + k * 1.7) * 0.7)
      let tip = still ? 0.15 : 0.15 + Math.sin(T * 0.23 + k) * 0.08
      let kick = 0
      if (!still && k === v.k) {
        // on to the first bug, over to each next one, then back to looking about
        const b = Math.min(v.n - 1, Math.max(0, Math.ceil((tau - FLY - 0.15) / EACH)))
        aim(TURRETS[k], bugAt(i, k, b, Math.min(tau, FLY + b * EACH), p), aimA)
        if (b > 0) {
          const from = FLY + (b - 1) * EACH
          aim(TURRETS[k], bugAt(i, k, b - 1, from, q), aimB)
          const s = smooth(from + 0.15, from + 0.65, tau)
          aimA.yaw = turn(aimB.yaw, aimA.yaw, s)
          aimA.tip = lerp(aimB.tip, aimA.tip, s)
        }
        const on = smooth(1.6, 2.6, tau) * (1 - smooth(last + 0.6, last + 1.8, tau))
        yaw = turn(yaw, aimA.yaw, on)
        tip = lerp(tip, aimA.tip, on)
        for (let c = 0; c < v.n; c++)
          for (const s of SHOTS) {
            const hit = s === SHOTS[2] ? 0 : s
            const at = FLY + c * EACH + hit // the bolt arrives
            const f = tau - (at - BOLT) // since it was fired
            if (f >= 0 && f < 0.2) kick = Math.max(kick, 1 - f / 0.2)
            if (f < 0 || f >= BOLT) continue
            // from the muzzle to the bug, or for the first two just past it
            const g = bugAt(i, k, c, at, q)
            const miss = hit ? 0.22 : 0
            const mx = TURRETS[k].x + Math.cos(yaw) * Math.cos(tip) * MUZZLE
            const my = HEAD_Y + Math.sin(tip) * MUZZLE
            const mz = TURRETS[k].z - Math.sin(yaw) * Math.cos(tip) * MUZZLE
            const dx = g.x - mx
            const dy = g.y + miss - my
            const dz = g.z - mz
            const u = f / BOLT
            bolt.visible = true
            bolt.position.set(mx + dx * u, my + dy * u, mz + dz * u)
            bolt.rotation.set(0, Math.atan2(-dz, dx), Math.atan2(dy, Math.hypot(dx, dz)), 'YXZ')
          }
      }
      m.head.rotation.y = yaw
      m.gun.rotation.z = tip
      m.gun.position.set(-0.05 * kick * Math.cos(tip), -0.05 * kick * Math.sin(tip), 0)
    })
    if (still) return
    for (let b = 0; b < v.n; b++) {
      if (!bugAt(i, v.k, b, tau, p).on) continue
      const { group, wings } = bugs[b]
      const f = p.fall
      group.visible = true
      // shot: it tumbles to the floor and is gone
      group.position.set(p.x, lerp(p.y, 0.08, f * f), p.z)
      group.rotation.set(f * 7, p.yaw + f * 3, 0.12, 'YXZ')
      group.scale.setScalar(1 - smooth(0.85, 1, f) * 0.95)
      wings.forEach((w, s) => (w.rotation.x = (s ? -1 : 1) * (f > 0 ? 1.1 : 0.35 + Math.sin(T * 55 + b) * 0.55)))
      if (f > 0 && f < 0.5) {
        burst.visible = true
        burst.position.set(p.x, p.y, p.z)
        burst.scale.setScalar(f < 0.25 ? smooth(-0.1, 0.25, f) * 1.2 : 1.2 * (1 - smooth(0.25, 0.5, f)) + 0.01)
      }
    }
  }
  return {
    parts: [...turrets.map((m) => m.group), ...flying],
    live,
    // how many bugs turret k has shot by factory time T
    fixed(k, T) {
      let n = 0
      for (let i = 0; i * SLOT <= T; i++) {
        const v = visit(i)
        if (v.k === k) for (let b = 0; b < v.n; b++) if (v.t + FLY + b * EACH <= T) n++
      }
      return n
    },
    // dev: every bug in the air at T, for the clearance sweeps
    bugsAt(T) {
      const i = Math.floor(T / SLOT)
      const v = visit(i)
      return Array.from({ length: v.n }, (_, b) => bugAt(i, v.k, b, T - v.t, {})).filter((o) => o.on && !o.fall)
    },
    // dev: the visits from factory time T on: start, first hit, corner, bugs
    visits: (T, n = 8) => Array.from({ length: n }, (_, j) => visit(Math.floor(T / SLOT) + j)).map((v) => ({ ...v, hit: v.t + FLY })),
  }
}
