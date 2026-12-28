// The ways down to the projects' foundations (below/foundation.js), which are under their
// plinths: some of the boxes go there. At a project's station the end of its belt is a small
// lift, which sinks through a hole in the floor with the box. The office has no station, so
// a belt of its own runs in off the line and down a ramp. This is the lab's end; what goes on
// underground is drawn by the foundation, once its project is up.
// Everything is in the lab's coordinates; y 0 is the lab's floor.

export const ZONE = { x0: -8.1, x1: 7.5, z0: -5.4, z1: 6.85 } // the lab floor and a clear margin: inside the runway and the roads. The line's head is on its right edge (factory.js), so the dock and the trucks are off it
const BELT_H = 0.24 // the belts' height (factory.js, BELT)
const ease = (x) => {
  x = Math.min(1, Math.max(0, x))
  return x * x * (3 - 2 * x)
}

/* the lifts, at the end of these stations' belts: the middle of each (factory.js checks them) */
export const LIFTS = { blockchain: [4.3, -3.27], buddy: [4.21, 3.415], thesis: [-2.6, -3.32], fitquest: [-4.78, 3.22] }
export const LIFT_R = 0.17 // half its opening
const SINK = 1.0 // far enough for the box to be out of sight
export const UNDER_S = 1.0
// tau seconds after the box got to the lift: how low it is, and how low the lift's table is
// (it comes back up for the next one)
export function sinkAt(tau) {
  const down = SINK * ease(tau / UNDER_S)
  return { down, table: down * (1 - ease((tau - 1.1) / 0.6)) }
}

/* the office's ramp: off the line's right run, level to the hinge, then down through the
   floor to the foundation's intake at `end` (x), RAMP_H lower */
export const RAMP = { x: 3.9, z: 1.03, hinge: 2.9, end: 1.12, edge: 3.2 }
export const RAMP_H = 2.38
export const PITCH_DOWN = Math.atan((RAMP_H + BELT_H - 0.18) / (RAMP.hinge - RAMP.end))
export const FLAT = RAMP.x - RAMP.hinge
export const RAMP_LEN = (RAMP.hinge - RAMP.end) / Math.cos(PITCH_DOWN)
export const SHOWN = 1.15 // how much of it is seen from the lab
// a box s along it from the middle of the line
export function rideAt(s) {
  const d = Math.min(RAMP_LEN, Math.max(0, s - FLAT))
  return d ? { x: RAMP.hinge - d * Math.cos(PITCH_DOWN), y: BELT_H - d * Math.sin(PITCH_DOWN), tilt: PITCH_DOWN } : { x: RAMP.x - s, y: BELT_H, tilt: 0 }
}

// what is cut out of the lab's floor: x0, x1, z0, z1 (sight.js); the ramp's first
export const HOLES = [[2.05, 2.84, RAMP.z - 0.22, RAMP.z + 0.22], ...Object.values(LIFTS).map(([x, z]) => [x - LIFT_R, x + LIFT_R, z - LIFT_R, z + LIFT_R])]
