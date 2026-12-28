// The commons: an open office corner on the floor left of the line, between the
// airfield and the camera. A round meeting table with three stools and a screen
// on a stand, a two-seat hot desk, and a coffee counter. Its people follow
// scripts (workers.js, role 'script'): a stand-up meeting every PERIOD seconds,
// with one typist leaving the hot desk for it, a colleague who was chatting at
// the desk, and a presenter who comes over from the coffee counter. Everything is
// plain clay and paint on one plinth, like every station's (its floor is
// COMMONS_FLOOR, for world.js's groundAt), merged into ring band 3, so it costs
// no draw calls. World x, z throughout.
import { Group } from 'three'
import { ACCENT, box, clay, cyl, paint, rbox } from './kit.js'

export const PERIOD = 48 // one meeting a period, on the world clock
const STILL_T = 26 // reduced motion: mid-meeting, the pair talking at the front

const TABLE = [-5.85, 0.55]
const STOOLS = [[-6.27, 0.55], [-5.43, 0.55], [-5.85, 0.97]] // west, east, south
const SCREEN = [-5.95, -0.2] // faces +z, over the table
const DESK = [-5.85, 1.76] // a bench along x, its two seats on the +z side
const SEATS = [[-6.07, 2.03], [-5.63, 2.03]]
const COUNTER = [-6.8, -0.3] // the coffee counter, its front facing +x

const SEAT_H = 0.16 // a seated figure's seat (as the other desks)

// the plinth under the whole corner, [cx, cz, w, d, top] as world.js's floors:
// the stations' profile (0.1 high, 0.05 bevel). Its lips sit at least 0.12 out
// from every spot a figure stands, and walks cross them square, never along:
// the west lip (x -6.98) is just past the coffee counter, 0.12 in from the
// airfield walker's lane (x -7.1, world.js); the north lip (z -0.92) is 0.17
// past the inspector's way round behind the meeting (z -0.75), which crosses
// the east lip. That (x -5.02) keeps 0.18 off the second drone pad's pusher
// (x -4.84).
const PLINTH_H = 0.1
const X0 = -6.98
const X1 = -5.02
const Z0 = -0.92
const Z1 = 2.52
export const COMMONS_FLOOR = [(X0 + X1) / 2, (Z0 + Z1) / 2, X1 - X0, Z1 - Z0, PLINTH_H]

export function commonsPieces() {
  const root = new Group()
  const [fx, fz, fw, fd] = COMMONS_FLOOR
  root.add(rbox(fw, PLINTH_H, fd, 0.05, clay(0xe3e7ec), { pos: [fx, PLINTH_H / 2, fz] }))
  const g = new Group() // the furniture, up on the plinth
  g.position.y = PLINTH_H
  root.add(g)
  const top = clay(0xd9dde2)
  const dark = clay(0x3a4048)
  const leg = clay(0x5d656e)
  // the meeting table: a round top on a pedestal
  g.add(cyl(0.25, 0.25, 0.025, top, { pos: [TABLE[0], 0.24, TABLE[1]] }, 28))
  g.add(cyl(0.03, 0.03, 0.23, leg, { pos: [TABLE[0], 0.115, TABLE[1]], shadow: false }, 10))
  g.add(cyl(0.11, 0.11, 0.012, leg, { pos: [TABLE[0], 0.006, TABLE[1]], shadow: false }, 18))
  // a cup and a notepad on it
  g.add(cyl(0.018, 0.015, 0.035, paint(0xf2f4f7), { pos: [TABLE[0] + 0.1, 0.27, TABLE[1] - 0.05], shadow: false }, 12))
  g.add(box(0.08, 0.006, 0.1, paint(0xf2f4f7), { pos: [TABLE[0] - 0.08, 0.256, TABLE[1] + 0.06], rot: [0, 0.3, 0], shadow: false }))
  // the stools
  for (const [x, z] of STOOLS) {
    g.add(cyl(0.075, 0.075, 0.025, dark, { pos: [x, SEAT_H - 0.012, z] }, 18))
    g.add(cyl(0.015, 0.015, SEAT_H - 0.02, leg, { pos: [x, (SEAT_H - 0.02) / 2, z], shadow: false }, 8))
    g.add(cyl(0.06, 0.06, 0.01, leg, { pos: [x, 0.005, z], shadow: false }, 14))
  }
  // the screen on its stand: a dark face with a chart's bars and an accent line
  const [sx, sz] = SCREEN
  g.add(box(0.06, 0.02, 0.18, leg, { pos: [sx, 0.01, sz], shadow: false }))
  g.add(box(0.025, 0.42, 0.025, leg, { pos: [sx, 0.22, sz] }))
  g.add(box(0.5, 0.3, 0.025, dark, { pos: [sx, 0.55, sz] }))
  const bars = paint(0x9aa4b0)
  ;[0.06, 0.1, 0.08, 0.14].forEach((h, i) => g.add(box(0.05, h, 0.004, bars, { pos: [sx - 0.15 + i * 0.08, 0.45 + h / 2, sz + 0.014], shadow: false })))
  g.add(box(0.36, 0.012, 0.004, paint(ACCENT), { pos: [sx, 0.65, sz + 0.014], shadow: false }))
  // the hot desk: a long top, two monitors facing the seats, keyboards, two chairs
  const [dx, dz] = DESK
  g.add(box(0.92, 0.025, 0.3, top, { pos: [dx, 0.24, dz] }))
  for (const ex of [-0.43, 0.43]) g.add(box(0.025, 0.23, 0.26, leg, { pos: [dx + ex, 0.115, dz], shadow: false }))
  for (const [x] of SEATS) {
    g.add(box(0.22, 0.13, 0.015, dark, { pos: [x, 0.33, dz - 0.08] }))
    g.add(box(0.2, 0.11, 0.004, paint(0x2c3440), { pos: [x, 0.335, dz - 0.07], shadow: false }))
    g.add(box(0.03, 0.06, 0.02, leg, { pos: [x, 0.27, dz - 0.09], shadow: false }))
    g.add(box(0.16, 0.008, 0.05, leg, { pos: [x, 0.257, dz + 0.06], shadow: false }))
    g.add(box(0.13, 0.018, 0.12, dark, { pos: [x, SEAT_H - 0.01, SEATS[0][1] + 0.01] }))
    g.add(box(0.12, 0.12, 0.016, dark, { pos: [x, SEAT_H + 0.08, SEATS[0][1] + 0.08], rot: [0.12, 0, 0] }))
    g.add(cyl(0.01, 0.01, SEAT_H - 0.02, leg, { pos: [x, (SEAT_H - 0.02) / 2, SEATS[0][1] + 0.01], shadow: false }, 8))
  }
  // the coffee counter: a low cabinet, a machine and two cups
  const [cx, cz] = COUNTER
  g.add(box(0.24, 0.26, 0.46, top, { pos: [cx, 0.13, cz] }))
  g.add(box(0.12, 0.13, 0.12, dark, { pos: [cx - 0.02, 0.325, cz - 0.1] }))
  for (const dzc of [0.08, 0.15]) g.add(cyl(0.016, 0.014, 0.03, paint(0xf2f4f7), { pos: [cx + 0.03, 0.275, cz + dzc], shadow: false }, 12))
  root.userData.band = 3
  return root
}

// what a figure in the commons blocks (dev: the [feet] and [launch] checks, and
// the walkers' clear ways), as x0, z0, x1, z1
export const COMMONS_BOXES = [
  [TABLE[0] - 0.25, TABLE[1] - 0.25, TABLE[0] + 0.25, TABLE[1] + 0.25],
  [DESK[0] - 0.46, DESK[1] - 0.15, DESK[0] + 0.46, DESK[1] + 0.15],
  [COUNTER[0] - 0.12, COUNTER[1] - 0.23, COUNTER[0] + 0.12, COUNTER[1] + 0.23],
]

const yawTo = ([x0, z0], [x1, z1]) => Math.atan2(x1 - x0, z1 - z0)
// a seat's approach: where a figure stands before sitting back onto it
const front = ([x, z], yaw, d = 0.13) => [x + Math.sin(yaw) * d, z + Math.cos(yaw) * d]

const W = -Math.PI / 2 // facing -x
const E = Math.PI / 2
const N = Math.PI // facing -z

// The scripts, one per figure, each a loop of PERIOD seconds. A step is
// { to, pose, at, yaw } (hold a pose at a spot until `to`) or { to, walk } (walk
// the polyline, arriving at `to`). Seated poses: type, listen. Standing: idle,
// talk, present, drink.
const typistA = [
  { to: 12, pose: 'type', at: SEATS[0], yaw: N },
  { to: 17.5, walk: [front(SEATS[0], N, -0.13), [-6.5, 2.16], [-6.5, 0.55], front(STOOLS[0], E)] },
  { to: 39.2, pose: 'listen', at: STOOLS[0], yaw: E },
  { to: 44.7, walk: [front(STOOLS[0], E), [-6.5, 0.55], [-6.5, 2.16], front(SEATS[0], N, -0.13)] },
  { to: PERIOD, pose: 'type', at: SEATS[0], yaw: N },
]
const typistB = [{ to: PERIOD, pose: 'type', at: SEATS[1], yaw: N }]
const chat = [-5.22, 2.3] // the colleague walks x -5.2: clear of the second drone pad's pusher (x -4.84)
const colleague = [
  { to: 11, pose: 'talk', at: chat, yaw: yawTo(chat, SEATS[1]) },
  { to: 16.5, walk: [chat, [-5.2, 2.1], [-5.2, 0.55], front(STOOLS[1], W)] },
  { to: 41.6, pose: 'listen', at: STOOLS[1], yaw: W, glance: -0.5 },
  { to: 47.1, walk: [front(STOOLS[1], W), [-5.2, 0.55], [-5.2, 2.1], chat] },
  { to: PERIOD, pose: 'talk', at: chat, yaw: yawTo(chat, SEATS[1]) },
]
const cup = [COUNTER[0] + 0.33, COUNTER[1]]
const stage = [-5.55, -0.06]
const presenter = [
  { to: 12.5, pose: 'drink', at: cup, yaw: W },
  { to: 16, walk: [cup, [-6.1, 0.05], stage] },
  { to: 42.6, pose: 'present', at: stage, yaw: yawTo(stage, TABLE) },
  { to: 45.6, walk: [stage, [-6.1, 0.05], cup] },
  { to: PERIOD, pose: 'drink', at: cup, yaw: W },
]

// A colleague who drops by Henry's desk once a period: reading their clipboard
// on the open floor right of the office, they walk over in time for Henry's
// turn round in his chair (items.js: 11.2-14.7 s of every 16), chat, and go back.
const desk = [0.8, -0.04] // on the office carpet, at the end of Henry's desk
const henrySeat = [0.04, -0.2]
const reading = [1.7, -0.72] // between the office's side wall and the mail's way (x 1.95)
const visitor = [
  { to: 8.5, pose: 'notes', at: reading, yaw: Math.PI * 0.5 },
  { to: 11, walk: [reading, [1.7, -0.04], desk] }, // brisk and square across the carpet's two lips
  { to: 15.2, pose: 'talk', at: desk, yaw: yawTo(desk, henrySeat) },
  { to: 17.7, walk: [desk, [1.7, -0.04], reading] },
  { to: PERIOD, pose: 'notes', at: reading, yaw: Math.PI * 0.5 },
]

// Two colleagues walking and talking on the open floor right of the office,
// inside the loop (in full view; behind the office its partitions would hide
// them): they talk at the back, stroll side by side to the front, talk there,
// and stroll back. Clear of the mail's way (x 1.95) and the line (x 3.9).
const BACK = -1.6
const FRONT = 0.5 // short of the office's ramp (descent.js)
const XA = 2.5
const XB = 2.82
const pairA = [
  { to: 10, pose: 'talk', at: [XA, BACK], yaw: E },
  { to: 20, walk: [[XA, BACK], [XA, FRONT]], glance: -0.45 },
  { to: 30, pose: 'nod', at: [XA, FRONT], yaw: E },
  { to: 40, walk: [[XA, FRONT], [XA, BACK]], glance: 0.45 },
  { to: PERIOD, pose: 'talk', at: [XA, BACK], yaw: E },
]
const pairB = [
  { to: 10, pose: 'nod', at: [XB, BACK], yaw: W },
  { to: 20, walk: [[XB, BACK], [XB, FRONT]], glance: 0.45 },
  { to: 30, pose: 'talk', at: [XB, FRONT], yaw: W },
  { to: 40, walk: [[XB, FRONT], [XB, BACK]], glance: -0.45 },
  { to: PERIOD, pose: 'nod', at: [XB, BACK], yaw: W },
]

// A floor inspector by the line's left run takes a coffee break at the counter
// while the meeting is on (the presenter has left it), and goes back to the line.
const lineSpot = [-4.45, 0.2] // clear of the Boeing spur's cage (z -1.15)
const inspector = [
  { to: 20, pose: 'notes', at: lineSpot, yaw: E },
  { to: 25, walk: [lineSpot, [-4.7, -0.75], [-6.05, -0.75], cup] }, // round behind the meeting
  { to: 33, pose: 'drink', at: cup, yaw: W },
  { to: 38, walk: [cup, [-6.05, -0.75], [-4.7, -0.75], lineSpot] },
  { to: PERIOD, pose: 'notes', at: lineSpot, yaw: E },
]

export const COMMONS_PEOPLE = [
  { role: 'script', script: typistA },
  { role: 'script', script: typistB },
  { role: 'script', script: colleague },
  { role: 'script', script: presenter },
  { role: 'script', script: visitor },
  { role: 'script', script: pairA },
  { role: 'script', script: pairB, hat: true },
  { role: 'script', script: inspector, hat: true },
].map((w) => {
  w.script.stillT = STILL_T
  return { ...w, pos: [w.script[0].at[0], 0, w.script[0].at[1]] }
})

// the presenter's screen, which they turn to point at
export const COMMONS_SCREEN = SCREEN
