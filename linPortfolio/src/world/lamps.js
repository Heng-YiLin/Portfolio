// The lab's lamps: street lamps along the main road and up the lab road, and work
// lights (a floodlight on a mast) out on the floor. By day they're plain clay; at
// night (night.js) their lit parts glow: LAMP_HEAD is where, in a model's own frame.
//
// Each model is built facing +x, its base at the origin, and placed by LAMPS (yaw
// turns +x toward (cos yaw, 0, -sin yaw)). Everything is static clay, merged with
// the rings in world.js: no draw calls of their own. None casts: the posts are thin
// and the triangles dear (both passes count). The lit parts are paint(LAMP) with
// no ink, and nothing else here is LAMP.
import { Group } from 'three'
import { LAMP, box, clay, paint } from './kit.js'

// a work light aimed from (x, z) at (tx, tz): its yaw
const aim = (x, z, tx, tz) => +Math.atan2(-(tz - z), tx - x).toFixed(3)
const work = (x, z, tx, tz) => ({ kind: 'work', x, z, yaw: aim(x, z, tx, tz) })
const ROAD = -Math.PI / 2 // the main road's lamps lean out over it (+z)
const LAB_ROAD = Math.PI // the lab road's, from its east side (-x)

export const LAMPS = [
  // the main road's lab side, on the kerb (z 7.5) beside the visitors' path, leaving the junction clear
  ...[-13, -5, 3].map((x) => ({ kind: 'street', x, z: 7.22, yaw: ROAD })),
  // up the lab road's east side, past the kerb (x 13.3)
  { kind: 'street', x: 13.65, z: -0.8, yaw: LAB_ROAD },
  // the floor: one for each project (Henry's own is the lamp on their desk). The
  // house view looks from +x +z, so each stands up and to the left of what it lights
  // and aims down and right, its lit face toward the camera
  work(-5.0, -3.36, -3.6, -3.5), // the thesis
  work(-1.85, -4.6, -0.5, -3.6), // Fortus
  work(0.7, -3.52, 1.75, -3.6), // the homelab
  work(2.45, -3.05, 3.9, -3.2), // the coin
  work(4.35, -1.0, 5.7, -0.6), // the work station
  work(4.2, 0.55, 5.4, 1.9), // the printer
  work(-4.45, 3.3, -3.3, 4.7), // digicam
  work(-1.9, 4.4, -0.4, 4.9), // the lifting rig
  work(1.2, 3.6, 2.4, 4.7), // the console
  work(4.28, 5.05, 5.9, 4.8), // Buddy
  work(-7.75, 2.7, -6.0, 4.3), // Fit-Quest
  work(-3.2, -0.2, -2.5, 1.2), // the garden
  work(-7.6, -4.2, -6.5, -2.9), // the Boeing bay
]

const POST_H = 1.32 // the street lamp's arm, under the drones' heights
const MAST_H = 1.0 // the work light's head: its pivot
const TIP = 0.35 // and how far it is tipped down
const FACE = 0.045 // its lit face, out from the pivot
// the middle of the lit part, in the model's frame (x out along its facing, y up)
export const LAMP_HEAD = {
  street: { x: 0.15, y: POST_H - 0.035 }, // under its cap
  work: { x: +(0.02 + FACE * Math.cos(TIP)).toFixed(3), y: +(MAST_H - FACE * Math.sin(TIP)).toFixed(3) },
}

const steel = clay(0xb3bac2)
const foot = clay(0x9aa2ab)
const cap = clay(0x5d656e)
const lit = paint(LAMP)

// a slim post with an arm out over the road, and a lantern head: a dark cap over a
// deep lit block, so the light shows on its sides from the house view, not only below
function streetLamp() {
  const g = new Group()
  g.add(box(0.12, 0.06, 0.12, foot, { pos: [0, 0.03, 0], shadow: false }))
  g.add(box(0.05, POST_H, 0.05, steel, { pos: [0, POST_H / 2, 0], shadow: false }))
  g.add(box(0.15, 0.04, 0.04, steel, { pos: [0.075, POST_H + 0.0175, 0], shadow: false }))
  g.add(box(0.22, 0.035, 0.14, cap, { pos: [LAMP_HEAD.street.x, POST_H + 0.0175, 0], shadow: false }))
  const lens = box(0.19, 0.07, 0.11, lit, { pos: [LAMP_HEAD.street.x, LAMP_HEAD.street.y, 0], shadow: false })
  lens.userData.noEdges = true
  g.add(lens)
  return g
}

// a weighted block, a mast and one wide floodlight tipped down toward +x:
// its lit face stands proud of the housing, so its top edge catches the eye too
export function workLight() {
  const g = new Group()
  g.add(box(0.2, 0.07, 0.2, foot, { pos: [0, 0.035, 0], shadow: false }))
  g.add(box(0.045, MAST_H - 0.07, 0.045, steel, { pos: [0, 0.07 + (MAST_H - 0.07) / 2, 0], shadow: false }))
  const head = new Group()
  head.position.set(0.02, MAST_H, 0)
  head.rotation.z = -TIP
  head.add(box(0.07, 0.15, 0.3, cap, { pos: [0, 0, 0], shadow: false }))
  const lens = box(0.025, 0.12, 0.26, lit, { pos: [FACE, 0, 0], shadow: false })
  lens.userData.noEdges = true
  head.add(lens)
  g.add(head)
  return g
}

// the placed lamps, for world.js to merge with the rest of the floor
export function lampParts() {
  return LAMPS.map((l) => {
    const g = l.kind === 'street' ? streetLamp() : workLight()
    g.position.set(l.x, 0, l.z)
    g.rotation.y = l.yaw
    g.userData.noFrame = true // the overview frames the lab, not the road's length
    g.userData.lamp = l
    return g
  })
}
