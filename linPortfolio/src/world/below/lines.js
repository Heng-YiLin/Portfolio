// The belts in the room below: every station gets its own package each truck cycle, as
// the lab's machines do. Two lines, both on the factory's clock (T), so they seek:
// the ramp's belt carries on to Fit-Quest and the loop editor, and the goods lift's
// three boxes ride to this website, Buddy and Blockchain Buster. At each spur a pusher
// shoves the box off, a hand unpacks it, and the part goes into the station's first step.
import { Group } from 'three'
import { ACCENT, box, clay, cyl, paint } from '../kit.js'
import { BELT, CYCLE, SPEED, along, beltBetween, bend, polyPath, pusherHousing } from '../factory.js'
import { DROP, FLOOR_Y, LIFT, LIFT_GAP, LIFT_OUT, RAMP, RIDE_LEN, liftSlot, rideAt } from '../descent.js'

const R = 0.35
const RAIL = 0.035
const HALF = BELT.w / 2
const UNPACK = 5.6 // as the lab's (factory.js)
const LOAD_AT = 3.3
const BOX = { w: 0.26, h: 0.2, d: 0.24 }

const clamp = (x) => Math.min(1, Math.max(0, x))
const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x))
const lerp = (a, b, k) => a + (b - a) * k
const mod = (a, n) => ((a % n) + n) % n
const yawOf = (dx, dz) => Math.atan2(dx, dz)
const turnTo = (a, b, k) => a + (mod(b - a + Math.PI, Math.PI * 2) - Math.PI) * k

// where the boxes ride (x, z)
const RAMP_LINE = polyPath([[RAMP.x, RAMP.end], [RAMP.x, 3.0], [5.6, 3.0], [5.6, -1.35], [-1.7, -1.35], [-1.7, -2.0]], R)
const LIFT_LINE = polyPath([[liftSlot(2), LIFT.z], [-1.5, LIFT.z], [-1.5, 0.75], [-7.0, 0.75], [-7.0, -2.0]], R)

// A stop: the station, its spur's x and the z it ends at; `off`, the z of the line it
// leaves (none: the line itself ends there); `load`, where the part goes in.
const STOPS = [
  { id: 'how-fitquest', line: 'ramp', i: 0, x: 3.6, off: -1.35, end: -2.0, load: [3.3, 0.62, -3.4] },
  { id: 'how-thesis', line: 'ramp', i: 1, x: -1.7, end: -2.0, load: [-1.98, 0.75, -3.66] },
  { id: 'how-blockchain', line: 'lift', i: 0, x: -7.0, end: -2.0, load: [-6.93, 1.2, -3.75] },
  { id: 'how-buddy', line: 'lift', i: 1, x: -6.3, off: 0.75, end: 1.35, load: [-6.87, 0.66, 3.2] },
  { id: 'how-site', line: 'lift', i: 2, x: -0.7, off: LIFT.z, end: 3.35, load: [-0.97, 0.78, 4.87] },
]

const kraft = paint(0xc9b48f)
const inside = paint(0x7d6a50)
const tape = clay(0x6f6250)
const pale = clay(0xf0f2f5)
const metal = clay(0x9aa2ab)
const dark = clay(0x3b4148)
const blue = paint(ACCENT)
const bare = (m) => ((m.userData.noEdges = true), m)
const part = (...list) => {
  const g = new Group()
  g.userData.live = true
  g.visible = false
  g.add(...list)
  return g
}
const small = { shadow: false }

// what each is sent
const PARTS = {
  // the plan of the lab
  'how-site': () => part(box(0.24, 0.015, 0.17, pale, small), bare(box(0.07, 0.018, 0.06, blue, small))),
  // two variables and a link, to pin on the board
  'how-thesis': () => part(cyl(0.045, 0.045, 0.03, blue, { pos: [-0.08, 0, 0], ...small }, 12), cyl(0.045, 0.045, 0.03, blue, { pos: [0.08, 0, 0], ...small }, 12), bare(box(0.12, 0.012, 0.014, dark, small))),
  // a phone
  'how-buddy': () => part(box(0.1, 0.19, 0.02, pale, small), bare(box(0.08, 0.15, 0.022, blue, small))),
  // a dumbbell
  'how-fitquest': () => part(box(0.2, 0.025, 0.025, metal, small), box(0.05, 0.1, 0.1, dark, { pos: [-0.09, 0, 0], ...small }), box(0.05, 0.1, 0.1, dark, { pos: [0.09, 0, 0], ...small })),
  // a coin
  'how-blockchain': () => part(cyl(0.085, 0.085, 0.03, paint(0xb59a55), small, 20)),
}

// a line's belts: straights and bends, its rail open at every spur
function lay(g, path, skip, mouths) {
  path.segs.forEach((sg, i) => {
    if (sg.kind === 'line') {
      const a = i ? sg.a : [sg.a[0] + (sg.b[0] - sg.a[0]) * (skip / sg.len), sg.a[1] + (sg.b[1] - sg.a[1]) * (skip / sg.len)]
      const len = Math.hypot(sg.b[0] - a[0], sg.b[1] - a[1])
      if (len < 0.02) return
      const ux = (sg.b[0] - a[0]) / len
      const uz = (sg.b[1] - a[1]) / len
      const gaps = []
      for (const m of mouths) {
        const u = (m.x - a[0]) * ux + (m.off - a[1]) * uz - len / 2
        const v = (m.off - a[1]) * ux - (m.x - a[0]) * uz
        if (Math.abs(v) < 0.01 && Math.abs(u) < len / 2) gaps.push({ side: Math.sign(m.end - m.off) * Math.sign(ux), from: u - HALF, to: u + HALF })
      }
      g.add(beltBetween(a, sg.b, { endA: i === 0 && skip > 0, endB: i === path.segs.length - 1, gaps }))
      return
    }
    const a0 = Math.atan2(sg.A[1] - sg.C[1], sg.A[0] - sg.C[0])
    const turn = mod(Math.atan2(sg.B[1] - sg.C[1], sg.B[0] - sg.C[0]) - a0 + Math.PI, Math.PI * 2) - Math.PI
    const b = bend(R, a0, a0 + turn, [sg.A[0] + sg.B[0] - 2 * sg.C[0], sg.A[1] + sg.B[1] - 2 * sg.C[1]])
    b.position.set(sg.C[0], 0, sg.C[1])
    g.add(b)
  })
}

// rampFrom: when each of the ramp's boxes leaves the lab's line, in a cycle's time
// (factory.js). Returns the belts to merge with the room, the moving things, the hands
// who unpack, and `fed(id, T)`: seconds since that station's last part went in.
export const RAMP_H = 1.25 // the ramp's height in the room: cut a little under the walls, so it clears the signs behind it
export function createLines(rampFrom) {
  const fixed = new Group()
  fixed.position.y = FLOOR_Y
  const goods = new Group()
  const spurs = STOPS.filter((s) => s.off !== undefined)
  lay(fixed, RAMP_LINE, 0, spurs.filter((s) => s.line === 'ramp'))
  lay(fixed, LIFT_LINE, liftSlot(2) - (LIFT.x - LIFT.w / 2 - 0.09), spurs.filter((s) => s.line === 'lift'))

  const at = {}
  const stops = STOPS.map((st) => {
    const side = Math.sign(st.end - (st.off ?? 0.75)) // the way the spur runs, along z
    const path = st.line === 'ramp' ? RAMP_LINE : LIFT_LINE
    const s0 = st.line === 'ramp' ? -RIDE_LEN : liftSlot(2) - liftSlot(st.i)
    const sOff = st.off === undefined ? Infinity : path.sAt(st.x, st.off)
    const total = st.off === undefined ? path.total : sOff + Math.abs(st.end - st.off)
    const start = st.line === 'ramp' ? rampFrom[st.i] : LIFT_OUT + st.i * LIFT_GAP
    const drop = [st.x + 0.42, st.end + side * 0.32]
    const cage = [st.x + 0.95, st.end + side * 0.1]
    if (st.off !== undefined) {
      const cut = -Math.abs(st.end - st.off - side * HALF) / 2
      fixed.add(beltBetween([st.x, st.off + side * HALF], [st.x, st.end], { endA: false, gaps: [-1, 1].map((s) => ({ side: s, from: cut, to: cut + RAIL })) }))
      fixed.add(along(pusherHousing(), st.x, st.off - side * 0.34, side, 0))
    }
    // flattened boxes, on a tray
    fixed.add(box(0.44, 0.03, 0.34, metal, { pos: [cage[0], 0.015, cage[1]] }))
    for (const k of [0, 1]) fixed.add(box(BOX.w * 1.4, 0.02, BOX.d * 1.1, kraft, { pos: [cage[0], 0.042 + k * 0.022, cage[1]], rot: [0, k * 0.12, 0], shadow: false }))

    const sealed = [0, 1].map(() => part(box(BOX.w, BOX.h, BOX.d, kraft, { pos: [0, BOX.h / 2, 0] }), bare(box(0.06, 0.006, BOX.d + 0.004, tape, { pos: [0, BOX.h + 0.002, 0], shadow: false }))))
    const open = part(box(BOX.w, BOX.h, BOX.d, kraft, { pos: [0, BOX.h / 2, 0] }), bare(box(BOX.w - 0.024, 0.004, BOX.d - 0.024, inside, { pos: [0, BOX.h + 0.001, 0], shadow: false })))
    const flaps = [-1, 1].map((s) => {
      const f = part(box(BOX.w, 0.008, BOX.d / 2, kraft, { pos: [0, 0, (-s * BOX.d) / 4], shadow: false }))
      f.position.set(0, BOX.h + 0.004, (s * BOX.d) / 2)
      f.visible = true
      open.add(f)
      return f
    })
    const flat = part(box(BOX.w * 1.4, 0.02, BOX.d * 1.1, kraft, { pos: [0, 0.01, 0], shadow: false }))
    const thing = PARTS[st.id]()
    goods.add(...sealed, open, flat, thing)
    let paddle = null
    let rod = null
    if (st.off !== undefined) {
      paddle = part(box(0.26, 0.12, 0.03, dark, small))
      rod = part(bare(box(0.03, 0.03, 1, dark, small)))
      paddle.visible = rod.visible = true
      goods.add(paddle, rod)
    }
    const trip = (total - s0) / SPEED
    at[st.id] = start + trip + LOAD_AT
    const wp = [st.x + 0.5, st.end + side * 0.03]
    return { ...st, side, path, s0, sOff, total, start, trip, drop, cage, wp, sealed, open, flaps, flat, thing, paddle, rod }
  })

  // a box s along its line: `b` set in place; false while it's still up on the ramp
  function ride(st, b, s) {
    if (s < 0) {
      const r = rideAt(s + RIDE_LEN)
      b.position.set(RAMP.x, DROP + r.y, r.z)
      b.rotation.set(r.pitch, 0, 0)
      return r.y + DROP < FLOOR_Y + RAMP_H + 0.22 // on the part of the ramp that's drawn
    }
    const p = st.path.at(Math.min(s, st.sOff))
    b.position.set(p.x, FLOOR_Y + BELT.h, p.z + st.side * Math.max(0, s - st.sOff))
    b.rotation.set(0, yawOf(p.dx, p.dz), 0)
    return true
  }

  function unpack(st, tau, wk) {
    const [wx, wz] = st.wp
    const toEnd = yawOf(st.x - wx, st.end - wz)
    const toDrop = yawOf(st.drop[0] - wx, st.drop[1] - wz)
    const toLoad = yawOf(st.load[0] - wx, st.load[2] - wz)
    const toCage = yawOf(st.cage[0] - wx, st.cage[1] - wz)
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
    const hold = (a, b, c, d) => ease((tau - a) / (b - a)) * (1 - ease((tau - c) / (d - c)))
    wk.state.reach = Math.max(hold(0, 0.35, 1.05, 1.3), hold(1.55, 1.75, 3.2, 3.4), hold(3.6, 3.8, 5.0, 5.3))
    if (kFlat < 1) {
      const b = kOpen > 0 ? st.open : st.sealed[0]
      b.visible = true
      b.position.set(lerp(st.x, st.drop[0], kLift), FLOOR_Y + lerp(BELT.h, 0, kLift) + Math.sin(kLift * Math.PI) * 0.18, lerp(st.end, st.drop[1], kLift))
      b.rotation.set(0, 0, 0)
      b.scale.set(1 + kFlat * 0.3, 1 - kFlat * 0.9, 1)
      st.flaps.forEach((f, i) => (f.rotation.x = (i ? 1 : -1) * kOpen * 2.2))
    } else if (kCage < 1) {
      st.flat.visible = true
      st.flat.position.set(lerp(st.drop[0], st.cage[0], kCage), FLOOR_Y + lerp(0, 0.076, kCage) + Math.sin(kCage * Math.PI) * 0.15, lerp(st.drop[1], st.cage[1], kCage))
    }
    if (kOut > 0 && tau < 3.6) {
      st.thing.visible = true
      st.thing.position.set(lerp(st.drop[0], st.load[0], kLoad), FLOOR_Y + lerp(0.1 + kOut * 0.25, st.load[1], kLoad) + Math.sin(kLoad * Math.PI) * 0.25, lerp(st.drop[1], st.load[2], kLoad))
      st.thing.scale.setScalar(Math.max(0.001, 1 - ease((tau - 3.3) / 0.3)))
    }
  }

  return {
    fixed,
    goods,
    hands: stops.map((st) => ({ role: 'station', pos: st.wp, rot: yawOf(st.x - st.wp[0], st.end - st.wp[1]) })),
    fed: (id, T) => T - at[id],
    // workers: the hands above, in the same order
    update(T, workers) {
      stops.forEach((st, n) => {
        const wk = workers[n]
        for (const o of [...st.sealed, st.open, st.flat, st.thing]) o.visible = false
        st.sealed[0].scale.setScalar(1)
        wk.state.reach = 0
        wk.group.rotation.y = yawOf(st.x - st.wp[0], st.end - st.wp[1])
        let push = 0
        const age = mod(T - st.start, CYCLE)
        for (const k of [0, 1]) {
          const a = age + k * CYCLE
          if (a >= st.trip) {
            if (a - st.trip < UNPACK) unpack(st, a - st.trip, wk)
            continue
          }
          const s = st.s0 + a * SPEED
          const b = st.sealed[1 - k] // the older of the two is the one next unpacked
          b.visible = ride(st, b, s)
          const over = s - st.sOff
          if (over > 0) push = over < 0.36 ? over : 0.36 * (1 - ease((over - 0.36) / 0.24))
        }
        if (!st.paddle) return
        const z = st.off - st.side * 0.17 // resting against the box's side of the housing
        st.paddle.position.set(st.x, FLOOR_Y + BELT.h + 0.09, z + st.side * push)
        const r = 0.13 + push
        st.rod.position.set(st.x, FLOOR_Y + BELT.h + 0.09, z + st.side * (push - r / 2))
        st.rod.scale.z = r
      })
    },
  }
}
