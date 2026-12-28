// The way between the lab and the room below it: a ramp with one of the belts running
// down it, and a goods lift. Both levels draw their own part from the measures and the
// timing here, on the factory's clock (T), so a box that leaves the lab arrives below.
// Everything is in the lab's coordinates; y 0 is the lab's floor.

export const DROP = 2.3 // the room's ground, under the lab's floor
export const FLOOR_Y = 0.1 // the room's own floor, over that ground
const BELT_H = 0.24 // the belts' height (factory.js, BELT)

// The ramp: straight down along +z, off the main line by the dock, with the belt on its
// right. Below (x0 to x1) there's a walkway beside the belt; the lab's opening is only as
// wide as the belt needs, clear of the noticeboard's plinth and the zone's edge.
export const RAMP = { x: 7.15, z0: -2.15, z1: 2.25, x0: 6.45, x1: 7.42, end: 2.4 }
const FALL = (DROP - FLOOR_Y) / (RAMP.z1 - RAMP.z0)
export const PITCH_DOWN = Math.atan(FALL)
export const LINE_Z = -2.6 // the main line's middle, where s starts
const S1 = RAMP.z0 - LINE_Z
const S2 = S1 + (RAMP.z1 - RAMP.z0) / Math.cos(PITCH_DOWN)
export const RIDE_LEN = S2 + RAMP.end - RAMP.z1
export const slopeY = (z) => -FALL * (z - RAMP.z0) // the ramp's surface
// a box s along the belt down
export function rideAt(s) {
  if (s <= S1) return { y: BELT_H, z: LINE_Z + s, pitch: 0 }
  if (s >= S2) return { y: BELT_H + FLOOR_Y - DROP, z: RAMP.z1 + s - S2, pitch: 0 }
  const z = RAMP.z0 + (s - S1) * Math.cos(PITCH_DOWN)
  return { y: BELT_H + slopeY(z), z, pitch: PITCH_DOWN }
}

// The goods lift, in front of the office: down with three boxes, up with none. It stops
// with its floor level with the room's belts, and the boxes ride straight off it
// (below/lines.js), one every LIFT_GAP from LIFT_OUT. One trip a truck cycle, so each
// station below gets one package a cycle: two by the ramp, three by the lift.
export const LIFT = { x: 0.9, z: 1.72, w: 0.9, d: 0.5 }
const LIFT_CYCLE = 32 // the factory's CYCLE
export const LIFT_OUT = 8.6
export const LIFT_GAP = 0.7
export const liftSlot = (i) => LIFT.x + (i - 1) * 0.27 // each box's place on it, the first off on the left
const ease = (x) => {
  x = Math.min(1, Math.max(0, x))
  return x * x * (3 - 2 * x)
}
export function liftAt(T) {
  const c = ((T % LIFT_CYCLE) + LIFT_CYCLE) % LIFT_CYCLE
  const down = ease((c - 3) / 5) - ease((c - 13) / 5)
  // how much of box i is on it: gone once it rides off, set down again up in the lab
  const load = (i) => (c < LIFT_OUT + i * LIFT_GAP ? 1 : ease((c - 27 - i) / 0.4))
  return { y: (FLOOR_Y + BELT_H - 0.04 - DROP) * down, load }
}

// what is cut out of the lab's floor: x0, x1, z0, z1 (lift.js)
export const HOLES = [
  [6.82, 7.4, RAMP.z0, -1.0],
  [LIFT.x - LIFT.w / 2, LIFT.x + LIFT.w / 2, LIFT.z - LIFT.d / 2, LIFT.z + LIFT.d / 2],
]
