// Delivery drones: a small quadcopter, and the passes the fly-by drone makes over
// the floor. factory.js owns the drones (the delivery one carries a box into the
// line), so this file is only the model and the flight plans, all on the factory's
// clock: any t is drawable, and nothing is simulated.
//
// The model is plain clay, so it costs no draw calls of its own: the body, arms and
// skids are merged into one vertex-coloured mesh, each rotor is a live group (a
// paper-white disc with two blade streaks that spins), and the winch line is a
// thin box scaled to its length. batch.js draws them as instances of the clay
// BatchedMesh, and ink.js draws their edges with everything else's.
import { Group } from 'three'
import { ACCENT, box, cyl, clay, paint, rbox } from './kit.js'

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const ease = (x) => {
  x = clamp01(x)
  return x * x * (3 - 2 * x)
}
const lerp = (a, b, k) => a + (b - a) * k

export const DRONE = {
  arm: 0.19, // centre to a motor, along each diagonal
  rotor: 0.1, // rotor disc radius
  feet: 0.085, // the skids' underside, below the body's origin
  hook: 0.05, // where the winch line leaves the body, below the origin
}

// One drone, built round its body's centre, nose along +x. The status light is at
// the front. userData.cast keeps its shadow on (world.js turns small parts' off).
export function droneModel() {
  const g = new Group()
  g.userData.live = true
  g.userData.cast = true
  const shell = clay(0xb3bac2)
  const dark = clay(0x3b4148)
  g.add(rbox(0.2, 0.07, 0.16, 0.025, shell, { pos: [0, 0, 0] }))
  g.add(rbox(0.12, 0.04, 0.1, 0.015, clay(0x9aa2ab), { pos: [-0.01, 0.05, 0] }))
  const light = box(0.012, 0.022, 0.05, paint(ACCENT), { pos: [0.103, 0.005, 0] })
  light.userData.noEdges = true
  g.add(light)
  // the arms cross under the shell to a motor pod at each corner
  for (const s of [-1, 1]) {
    g.add(box(DRONE.arm * 2, 0.022, 0.03, dark, { pos: [0, 0.01, 0], rot: [0, (s * Math.PI) / 4, 0] }))
  }
  const tips = []
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = (sx * DRONE.arm) / Math.SQRT2
      const z = (sz * DRONE.arm) / Math.SQRT2
      tips.push([x, z])
      g.add(cyl(0.026, 0.026, 0.05, dark, { pos: [x, 0.025, z] }, 12))
    }
  // landing skids: two rails on short legs
  for (const s of [-1, 1]) {
    g.add(box(0.2, 0.012, 0.014, dark, { pos: [0, -DRONE.feet + 0.006, s * 0.07] }))
    for (const x of [-0.06, 0.06]) g.add(box(0.012, 0.05, 0.012, dark, { pos: [x, -DRONE.feet + 0.03, s * 0.065] }))
  }
  // the rotors: a disc for the blur, two darker streaks so the spin can be seen
  const rotors = tips.map(([x, z], i) => {
    const r = new Group()
    r.userData.live = true
    r.userData.cast = true
    r.position.set(x, 0.058, z)
    r.add(cyl(DRONE.rotor, DRONE.rotor, 0.006, paint(0xf7f9fb), {}, 20))
    const streak = box(DRONE.rotor * 1.7, 0.003, 0.016, paint(0xc4cbd3), { pos: [0, 0.0045, 0] })
    streak.userData.noEdges = true
    r.add(streak)
    r.userData.dir = i % 3 === 0 ? 1 : -1 // diagonal pairs turn the same way
    g.add(r)
    return r
  })
  // the winch line, 1 unit long down from the hook; scaled to its length each frame
  const line = new Group()
  line.userData.live = true
  line.position.set(0, -DRONE.hook, 0)
  line.add(box(0.012, 1, 0.012, clay(0x2f343b), { pos: [0, -0.5, 0], shadow: false }))
  g.add(line)
  return {
    group: g,
    rotors,
    line,
    // spin is an angle; lift 0 stands the rotors still (parked)
    spin(a) {
      rotors.forEach((r) => (r.rotation.y = a * r.userData.dir + r.userData.dir))
    },
    // the line's length below the hook, 0 to hide it
    reel(len) {
      line.visible = len > 0.01
      line.scale.y = Math.max(0.001, len)
    },
  }
}

/* ------------------------------------------------------------ flight plans */

// a point on a quadratic Bezier from a through c to b, and its tangent
export function bezier(a, c, b, u, out) {
  const v = 1 - u
  out.x = v * v * a[0] + 2 * v * u * c[0] + u * u * b[0]
  out.z = v * v * a[1] + 2 * v * u * c[1] + u * u * b[1]
  out.dx = 2 * v * (c[0] - a[0]) + 2 * u * (b[0] - c[0])
  out.dz = 2 * v * (c[1] - a[1]) + 2 * u * (b[1] - c[1])
  return out
}

// a stable pseudo-random number in [0, 1) from an integer
export const hash = (i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

// The fly-by: one pass in each SLOT seconds, starting a random 0-SPREAD s into its
// slot, so passes come 20 to 40 s apart. Each crosses the whole frame on a gently
// curved path at a cruise height of 2.6 to 3.1 (clear of the coin arch, the
// tallest thing at 2.43), from a different side each time.
const SLOT = 30
const SPREAD = 10
const FLY_R = 17 // where a pass starts and ends: well out of frame at any zoom
const FLY_V = 2.1 // cruise speed, units a second
// The flight directions avoid one run along the line of sight. A pass that would
// come near the courier is left out (factory.js, `flyAt`).
const HEADINGS = [0.35, 1.25, 2.2, 3.4, 4.1, 5.3]
export const flySlot = (t) => Math.floor(t / SLOT)
export function flyBy(t, out) {
  const i = Math.floor(t / SLOT)
  const start = i * SLOT + hash(i) * SPREAD
  const a = HEADINGS[Math.floor(hash(i + 0.5) * HEADINGS.length)] + (hash(i + 0.25) - 0.5) * 0.4
  const b = a + Math.PI + (hash(i + 0.75) - 0.5) * 0.9
  const A = [Math.cos(a) * FLY_R, Math.sin(a) * FLY_R]
  const B = [Math.cos(b) * FLY_R, Math.sin(b) * FLY_R]
  // the control point is pushed off the chord, so the path bows gently
  const side = hash(i + 0.6) < 0.5 ? -1 : 1
  const mx = (A[0] + B[0]) / 2
  const mz = (A[1] + B[1]) / 2
  const len = Math.hypot(B[0] - A[0], B[1] - A[1])
  const C = [mx + (-(B[1] - A[1]) / len) * side * 3.2, mz + ((B[0] - A[0]) / len) * side * 3.2]
  const dur = (len * 1.04) / FLY_V
  const u = (t - start) / dur
  out.on = u > 0 && u < 1
  if (!out.on) return out
  bezier(A, C, B, u, out)
  out.y = 2.62 + hash(i + 0.9) * 0.4 + Math.sin(u * Math.PI * 2 + i) * 0.05
  out.yaw = Math.atan2(-out.dz, out.dx) // nose along +x, turned to the heading
  // it leans into its turn and pitches its nose down at cruise
  const cross = (C[0] - A[0]) * (B[1] - A[1]) - (C[1] - A[1]) * (B[0] - A[0])
  out.roll = Math.sign(cross) * 0.12
  out.pitch = -0.16
  return out
}
// dev: every pass's flight over a span of time, as points, for a clearance check
export function flyBySamples(t0, t1, step = 0.1) {
  const pts = []
  const o = {}
  for (let t = t0; t < t1; t += step) if (flyBy(t, o).on) pts.push([o.x, o.y, o.z])
  return pts
}

// The delivery drone's leg: from `from` to over the pad at cruise, easing to a
// hover, then down to `hover`; or the reverse when it leaves. u 0..1 along it.
export function approach(from, pad, cruise, hover, u, out) {
  // the run in, slowing over its last part; the drop starts once it is over the pad
  const k = clamp01(u / 0.78)
  const run = 1 - (1 - k) ** 2.2 // decelerating
  const c = [lerp(from[0], pad[0], 0.55), lerp(from[1], pad[1], 0.55) + 2.2]
  bezier(from, c, pad, run, out)
  out.y = lerp(cruise, hover, ease((u - 0.72) / 0.28))
  out.speed = (1 - k) * 2.2 // for the lean: fast early, still at the end
  return out
}
