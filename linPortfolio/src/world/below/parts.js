// Small things the machines below the lab are made of (machines.js) and driven by.
import { Group } from 'three'
import { ACCENT, TAIL, box, clay, cyl, paint } from '../kit.js'

export const DIM = 0xc3cad6
export const LIT = 0x7db9e8
export const GOOD = 0x7fae8c
export const WAIT = 0xc9a45c
export const BAD = TAIL
export const body = clay(0xd3d8de)
export const mid = clay(0xb9c0c8)
export const pale = clay(0xf0f2f5)
export const post = clay(0x7d858f)
export const dark = paint(0x4a525d)
export const deep = paint(0x7f8892)
export const blue = paint(ACCENT)
export const flat = { shadow: false }

export const clamp = (x) => Math.min(1, Math.max(0, x))
export const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x))
export const mod = (a, n) => ((a % n) + n) % n
// up over `rise` seconds from 0, held, gone by `end`
export const pulse = (s, rise, end) => ease(s / rise) * (1 - ease((s - end + rise) / rise))
export const bare = (m) => ((m.userData.noEdges = true), m)
export const live = (...parts) => {
  const g = new Group()
  g.userData.live = true
  if (parts.length) g.add(...parts)
  return g
}
// a part whose colour changes: its own copy of the paint, as paint() is shared
export const lamp = (m, from = DIM) => {
  m.material = paint(from).clone()
  m.userData.keep = true
  return m
}
export const glow = (m, k, to = LIT, from = DIM) => {
  m.material.color.setHex(from)
  m.material.color.lerp(lamp.c.setHex(to), k)
}
lamp.c = paint(0xffffff).color.clone()

export const lerp = (p, q, k) => p + (q - p) * k
export const at = (o, x, y, z, yaw = 0) => {
  o.position.set(x, y, z)
  o.rotation.y = yaw
  return o
}
// grown to v (0 to 1), along one axis or all; not drawn at nothing, as a flat part
// would still show as a sliver
export const grow = (o, v, axis) => {
  o.visible = v > 0.01
  if (axis) o.scale[axis] = Math.max(0.01, v)
  else o.scale.setScalar(Math.max(0.01, v))
}
// a part that lights up, flat on a face that looks along +z
export const panel = (g, w, h, x, y, z, from = DIM) => {
  const m = lamp(bare(box(w, h, 0.012, paint(from), { pos: [x, y, z], ...flat })), from)
  g.add(m)
  return m
}
export const dot = (g, r, x, y, z) => {
  const m = lamp(bare(cyl(r, r, 0.02, paint(DIM), { pos: [x, y, z], rot: [Math.PI / 2, 0, 0], ...flat }, 16)))
  g.add(m)
  return m
}
