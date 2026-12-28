// The lab's end of the way below (descent.js): the ramp's opening by the dock, with a
// belt running down it, and the goods lift's in front of the office.
import { Group } from 'three'
import { belt } from './factory.js'
import { box, clay, cyl, paint } from './kit.js'
import { HOLES, LIFT, LINE_Z, PITCH_DOWN, RAMP, liftAt, liftSlot, slopeY } from './descent.js'

const PIT = 0.5 // as deep as the lifted floor is thick (lift.js, THICK)
export function lapsRamp(len, from) {
  // a belt lying down the ramp: from `from` (z), len along the slope
  const turn = new Group()
  turn.rotation.y = -Math.PI / 2
  const tip = new Group()
  tip.rotation.z = -PITCH_DOWN
  const b = belt(len, { endA: false, endB: false, legs: false })
  b.position.x = len / 2
  // the belt is built its own height up: turn it about its tread
  b.position.y = -0.24
  tip.add(b)
  turn.add(tip)
  turn.position.set(RAMP.x, slopeY(from) + 0.24, from)
  return turn
}
// the lift's floor, and its three boxes
export function liftCar() {
  const car = new Group()
  car.userData.live = true
  car.add(box(LIFT.w - 0.06, 0.04, LIFT.d - 0.06, clay(0x9aa2ab), { pos: [0, 0, 0] }))
  const load = [0, 1, 2].map((i) => {
    const b = new Group()
    b.userData.live = true
    b.position.set(liftSlot(i) - LIFT.x, 0.02, 0)
    b.rotation.y = -Math.PI / 2 // as it rides off, along -x
    b.add(box(0.26, 0.2, 0.24, paint(0xc9b48f), { pos: [0, 0.1, 0] }))
    const tape = box(0.06, 0.006, 0.244, clay(0x6f6250), { pos: [0, 0.202, 0], shadow: false })
    tape.userData.noEdges = true
    b.add(tape)
    car.add(b)
    return b
  })
  const setLoad = (k) =>
    load.forEach((b, i) => {
      b.visible = k(i) > 0
      b.scale.setScalar(Math.max(0.001, k(i)))
    })
  return { car, setLoad }
}

export function hatch() {
  const g = new Group()
  const dark = paint(0x4a525d)
  const deep = paint(0x2c3542)
  const lip = clay(0xb9c0c8)
  const post = clay(0x7d858f)
  const bare = (m) => {
    m.userData.noEdges = true
    g.add(m)
  }
  HOLES.forEach(([x0, x1, z0, z1], k) => {
    const w = x1 - x0
    const d = z1 - z0
    const cx = (x0 + x1) / 2
    const cz = (z0 + z1) / 2
    // the pit's sides, and its bottom: under the lift, dark
    for (const x of [x0 - 0.02, x1 + 0.02]) bare(box(0.04, PIT, d + 0.08, dark, { pos: [x, -PIT / 2, cz], shadow: false }))
    for (const z of [z0 - 0.02, z1 + 0.02]) bare(box(w, PIT, 0.04, dark, { pos: [cx, -PIT / 2, z], shadow: false }))
    if (k) bare(box(w, 0.02, d, deep, { pos: [cx, -PIT, cz], shadow: false }))
    // a lip and a rail, open on the side you come in by (the ramp's top, the lift's right)
    for (const x of [x0 - 0.02, x1 + 0.02]) g.add(box(0.04, 0.04, d + 0.08, lip, { pos: [x, 0.02, cz], shadow: false }))
    g.add(box(w, 0.04, 0.04, lip, { pos: [cx, 0.02, z1 + 0.02], shadow: false }))
    if (k) g.add(box(w, 0.04, 0.04, lip, { pos: [cx, 0.02, z0 - 0.02], shadow: false }))
    const h = 0.3
    for (const [x, z] of [[x0 - 0.02, z0], [x0 - 0.02, z1 + 0.02], [x1 + 0.02, z0], [x1 + 0.02, z1 + 0.02]]) g.add(cyl(0.016, 0.016, h, post, { pos: [x, h / 2, z], shadow: false }, 6))
    g.add(box(0.024, 0.024, d, post, { pos: [x0 - 0.02, h, cz], shadow: false }))
    if (!k) g.add(box(0.024, 0.024, d, post, { pos: [x1 + 0.02, h, cz], shadow: false }))
    g.add(box(w + 0.04, 0.024, 0.024, post, { pos: [cx, h, z1 + 0.02], shadow: false }))
    if (k) g.add(box(w + 0.04, 0.024, 0.024, post, { pos: [cx, h, z0], shadow: false }))
  })
  // the ramp's surface, and the belt: level off the main line, then down
  const [x0, x1, z0, z1] = HOLES[0]
  const run = (z1 - z0) / Math.cos(PITCH_DOWN)
  const mid = (z0 + z1) / 2
  g.add(box(x1 - x0, 0.04, run, clay(0xc9d0d8), { pos: [(x0 + x1) / 2, slopeY(mid) - 0.02, mid], rot: [PITCH_DOWN, 0, 0], shadow: false }))
  const flat = belt(RAMP.z0 - LINE_Z - 0.18, { endA: false, endB: false, legs: false })
  flat.rotation.y = -Math.PI / 2
  flat.position.set(RAMP.x, 0, (RAMP.z0 + LINE_Z + 0.18) / 2)
  g.add(flat, lapsRamp(run - 0.04, RAMP.z0))
  const { car, setLoad } = liftCar()
  car.position.set(LIFT.x, 0, LIFT.z)
  g.add(car)
  return {
    group: g,
    live(T) {
      const { y, load } = liftAt(T)
      car.position.y = y
      car.visible = y > -0.8 // under the pit's bottom by then
      setLoad(load)
    },
  }
}
