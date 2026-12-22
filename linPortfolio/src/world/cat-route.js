// The office cat's route (cat.js has the model): a function of the world clock, so
// the world's checks and seek can read it without loading the model or its code.
//
// Everything is a function of the world clock, like the commons' scripts: a loop
// of CAT_PERIOD seconds (Henry turns round in his chair at 27.2-30.7 s, while the
// cat sits looking up at him). It stays on the office carpet, clear of the
// visitor's spot at the desk's end and the mail's way in (x 0.85 and up).

export const CAT_PERIOD = 48
export const CAT_SCALE = 0.45 // its back at a figure's knee
const WALK = 0.2 // world units a second
const RUB = 0.12
const STRIDE = 0.198 // the walk clip's ground speed at scale 1 (its feet in stance)

const NAP = [-0.9, 1.0] // the front-left corner of the carpet, by the return desk
const RUB_A = [-0.45, 0.035] // behind Henry's chair, its back at z -0.06
const RUB_B = [0.38, 0.035]
const SIT = [0.52, 0.3] // looking up at Henry as he turns round (his seat 0.04, -0.2)
const HENRY = [0.04, -0.2]
const yawTo = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]) // the model faces +z
const NAP_YAW = 0.8
const SIT_YAW = yawTo(SIT, HENRY)

// The loop: [until, kind, ...], each step from the last one's end. 'walk' steps
// take a polyline and a speed; 'pose' steps hold a pose at a spot, turning to yaw.
const STEPS = [
  [8, 'pose', 'nap', NAP, NAP_YAW],
  [10.5, 'pose', 'stretch', NAP, NAP_YAW],
  [11.5, 'pose', 'stand', NAP, NAP_YAW],
  [null, 'walk', [NAP, RUB_A], WALK],
  [null, 'walk', [RUB_A, RUB_B], RUB, 'rub'],
  [null, 'walk', [RUB_B, SIT], WALK],
  [26, 'pose', 'stand', SIT, SIT_YAW],
  [35, 'pose', 'sit', SIT, SIT_YAW],
  [36.5, 'pose', 'stand', SIT, SIT_YAW],
  [null, 'walk', [SIT, NAP], WALK],
  [46, 'pose', 'stand', NAP, NAP_YAW],
  [CAT_PERIOD, 'pose', 'nap', NAP, NAP_YAW],
]
const len = (p) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0)
const timeline = []
{
  let t0 = 0
  let yaw = NAP_YAW
  let dist = 0 // walked so far this loop: the walk clip's phase carries over between walks
  for (const [until, kind, a, b, c] of STEPS) {
    if (kind === 'walk') {
      const L = len(a)
      const t1 = t0 + L / b
      timeline.push({ t0, t1, walk: a, L, speed: b, rub: c === 'rub', d0: dist })
      dist += L
      const n = a.length
      yaw = yawTo(a[n - 2], a[n - 1])
      t0 = t1
    } else {
      timeline.push({ t0, t1: until, pose: a, at: b, yaw: c, from: yaw })
      yaw = c
      t0 = until
    }
  }
  // a stand before a walk turns to face the way it's going
  timeline.forEach((s, i) => {
    const n = timeline[(i + 1) % timeline.length]
    if (s.pose && n.walk) s.yaw = yawTo(n.walk[0], n.walk[1])
  })
}
const along = (p, d, out) => {
  for (let i = 1; i < p.length; i++) {
    const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])
    if (d <= l || i === p.length - 1) {
      const k = Math.min(1, Math.max(0, d / l))
      out[0] = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k
      out[1] = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k
      return out
    }
    d -= l
  }
  return out
}
const smooth = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
const turnTo = (a, b, k) => a + ((((b - a) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) * k

// Where the cat is at world time t and what it's doing: { x, z, yaw, w } with w
// the weights of its poses (walk, idle, sit, nap, stretch, rub), and the walk
// clip's phase. Pure, so the dev checks can sample it without the model.
const BLEND = 0.6 // seconds into and out of a pose
export function catAt(t, still = false) {
  const tc = still ? 30 : ((t % CAT_PERIOD) + CAT_PERIOD) % CAT_PERIOD
  const i = timeline.findIndex((s) => tc < s.t1)
  const s = timeline[i < 0 ? timeline.length - 1 : i]
  const w = { walk: 0, idle: 0, sit: 0, nap: 0, stretch: 0, rub: 0 }
  const out = { x: 0, z: 0, yaw: 0, w, phase: 0, still }
  if (s.walk) {
    const d = (tc - s.t0) * s.speed
    const p = along(s.walk, d, [0, 0])
    // the heading looks a little ahead, so the corners round off
    const q = along(s.walk, Math.min(s.L, d + 0.05), [0, 0])
    const r = d + 0.05 > s.L ? along(s.walk, s.L - 0.05, [0, 0]) : p
    out.x = p[0]
    out.z = p[1]
    out.yaw = d + 0.05 > s.L ? yawTo(r, s.walk[s.walk.length - 1]) : yawTo(p, q)
    w.walk = 1
    if (s.rub) w.rub = smooth(0, 0.25, d) * smooth(0, 0.25, s.L - d)
    out.phase = (s.d0 + d) / (STRIDE * CAT_SCALE)
    return out
  }
  out.x = s.at[0]
  out.z = s.at[1]
  // turn on the spot over the first second of a pose step (a stand before a walk)
  out.yaw = turnTo(s.from, s.yaw, smooth(0, 1, tc - s.t0))
  if (still) {
    w.sit = 1
    return out
  }
  // into a pose over BLEND, and out of it into whatever follows
  const next = timeline[(i + 1) % timeline.length]
  const into = smooth(s.t0, s.t0 + BLEND, tc)
  const outOf = next.pose === s.pose ? 0 : smooth(s.t1 - BLEND * 0.5, s.t1, tc)
  const prev = timeline[(i - 1 + timeline.length) % timeline.length]
  const mine = s.pose === 'stand' ? 'idle' : s.pose
  const add = (k, v) => (w[k] += v)
  add(mine, into * (1 - outOf))
  // what it's coming from: a pose, or the walk
  add(prev.walk ? 'walk' : prev.pose === 'stand' ? 'idle' : prev.pose, (1 - into) * (1 - outOf))
  add(next.walk ? 'walk' : next.pose === 'stand' ? 'idle' : next.pose, outOf)
  // a walk blending in or out holds its first or last stride
  if (prev.walk) out.phase = (prev.d0 + prev.L) / (STRIDE * CAT_SCALE)
  else if (next.walk) out.phase = next.d0 / (STRIDE * CAT_SCALE)
  return out
}

// The poses, as rotations of each bone from its rest (the rig's rest is all
// identity: x pitches, y yaws, z rolls). How far the hips drop for each is
// measured when the model loads: down until it rests on the floor.
