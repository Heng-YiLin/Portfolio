// The ways down through the lab's floor (descent.js): the holes, each a pit with a lip, and
// the office's belt in off the line and down its ramp.
import { Group } from 'three'
import { belt } from './factory.js'
import { box, clay, cyl, paint } from './kit.js'
import { FLAT, HOLES, PITCH_DOWN, RAMP, SHOWN } from './descent.js'

const PIT = 1.1
export function ramp(len) {
  // a belt from the hinge down, its tread's end at the origin
  const tip = new Group()
  tip.rotation.z = PITCH_DOWN
  const down = belt(len, { endA: false, endB: false, legs: false })
  down.rotation.y = Math.PI
  down.position.set(-len / 2, -0.24, 0)
  tip.add(down)
  return tip
}
export function hatch() {
  const g = new Group()
  const dark = paint(0x4a525d)
  const deep = paint(0x2c3542)
  const lip = clay(0xb9c0c8)
  const post = clay(0x7d858f)
  const bare = (w, h, d, m, pos) => {
    const o = box(w, h, d, m, { pos, shadow: false })
    o.userData.noEdges = true
    g.add(o)
  }
  for (const [x0, x1, z0, z1] of HOLES) {
    const w = x1 - x0
    const d = z1 - z0
    const cx = (x0 + x1) / 2
    const cz = (z0 + z1) / 2
    for (const x of [x0 - 0.02, x1 + 0.02]) bare(0.04, PIT, d + 0.08, dark, [x, -PIT / 2, cz])
    for (const z of [z0 - 0.02, z1 + 0.02]) bare(w, PIT, 0.04, dark, [cx, -PIT / 2, z])
    bare(w, 0.02, d, deep, [cx, -PIT, cz])
    for (const z of [z0 - 0.015, z1 + 0.015]) g.add(box(w + 0.06, 0.03, 0.03, lip, { pos: [cx, 0.015, z], shadow: false }))
    for (const x of [x0 - 0.015, x1 + 0.015]) g.add(box(0.03, 0.03, d, lip, { pos: [x, 0.015, cz], shadow: false }))
  }
  // a rail along each side of the ramp
  const [x0, x1, z0, z1] = HOLES[0]
  for (const z of [z0 - 0.02, z1 + 0.02]) {
    for (const x of [x0, x1]) g.add(cyl(0.016, 0.016, 0.3, post, { pos: [x, 0.15, z], shadow: false }, 6))
    g.add(box(x1 - x0, 0.024, 0.024, post, { pos: [(x0 + x1) / 2, 0.3, z], shadow: false }))
  }
  const flat = belt(FLAT - 0.18, { endA: false, endB: false })
  flat.rotation.y = Math.PI
  flat.position.set((RAMP.x - 0.18 + RAMP.hinge) / 2, 0, RAMP.z)
  const down = ramp(SHOWN)
  down.position.set(RAMP.hinge, 0.24, RAMP.z)
  g.add(flat, down)
  return { group: g }
}
