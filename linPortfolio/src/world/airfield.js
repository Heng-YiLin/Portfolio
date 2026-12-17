// The Boeing Australia airfield: an open assembly bay (the item's plinth, built in
// items.js), a short runway behind it, and the equipment round it. The aircraft
// is a generic uncrewed jet in the spirit of a loyal-wingman drone: no markings,
// no names, no logos.
//
// MODEL SEAMS: mq28(), radar(), comms(), smallRack() and bench() are placeholders
// for the modeller. Keep their signatures and returns:
//   mq28()      -> { group, hatch, rudder }  nose at +x, wheels on y = 0, about
//                  1.8 long and 1.2 across; hatch: a live group (the nose payload
//                  bay, hinged at local (0.55, 0.44, 0.125)); rudder: a live group
//                  for the canted tails' control surfaces (live() turns it about y)
//   radar()     -> { group, spin }  spin: a live group turned about y
//   comms()     -> { group }
//   smallRack() -> { group }
//   bench()     -> { group }  a workbench along x, top at about 0.24
// Everything else here (the runway, where things stand, the launch) is layout
// and motion, all on the factory's clock: any t is drawable.
import { Group } from 'three'
import { box, clay, cyl, paint, rbox } from './kit.js'

/* ------------------------------------------------------------ model seams */

export function mq28() {
  const g = new Group()
  const skin = clay(0xc9ced4)
  const dark = clay(0x3b4148)
  // a long, flat-sided body tapering to a chined nose
  g.add(rbox(1.3, 0.16, 0.24, 0.05, skin, { pos: [-0.15, 0.34, 0] }))
  g.add(rbox(0.36, 0.12, 0.18, 0.04, skin, { pos: [0.66, 0.34, 0] }))
  // a dorsal intake hump behind the nose
  g.add(rbox(0.4, 0.06, 0.16, 0.03, skin, { pos: [0.1, 0.44, 0] }))
  // shoulder wings
  g.add(box(0.42, 0.025, 1.15, skin, { pos: [-0.12, 0.38, 0] }))
  // two canted tails, and their control surfaces (the rudder group)
  for (const s of [-1, 1]) g.add(box(0.26, 0.3, 0.02, skin, { pos: [-0.68, 0.53, s * 0.12], rot: [s * 0.45, 0, 0] }))
  const rudder = new Group()
  rudder.userData.live = true
  rudder.position.set(-0.83, 0.53, 0)
  for (const s of [-1, 1]) rudder.add(box(0.06, 0.26, 0.016, skin, { pos: [-0.02, 0, s * 0.12], rot: [s * 0.45, 0, 0] }))
  g.add(rudder)
  // the gear: a nose leg and two mains
  for (const [x, z] of [[0.55, 0], [-0.2, 0.16], [-0.2, -0.16]]) {
    g.add(box(0.025, 0.2, 0.025, dark, { pos: [x, 0.14, z] }))
    g.add(cyl(0.05, 0.05, 0.05, dark, { pos: [x, 0.05, z], rot: [Math.PI / 2, 0, 0] }, 12))
  }
  // the nose payload bay's door, hinged at its top edge (where the part goes in)
  const hatch = new Group()
  hatch.userData.live = true
  hatch.position.set(0.55, 0.44, 0.125)
  hatch.add(box(0.16, 0.1, 0.012, skin, { pos: [0, -0.05, 0.006] }))
  g.add(hatch)
  return { group: g, hatch, rudder }
}

export function radar() {
  const g = new Group()
  const grey = clay(0x8c949e)
  g.add(box(0.26, 0.1, 0.26, grey, { pos: [0, 0.05, 0] }))
  g.add(cyl(0.04, 0.05, 0.5, grey, { pos: [0, 0.35, 0] }, 10))
  const spin = new Group()
  spin.userData.live = true
  spin.position.set(0, 0.62, 0)
  spin.add(box(0.06, 0.08, 0.06, grey, { pos: [0, 0, 0] }))
  spin.add(box(0.05, 0.16, 0.5, clay(0xc9ced4), { pos: [0.05, 0.06, 0] })) // the antenna, a flat panel
  g.add(spin)
  return { group: g, spin }
}

export function comms() {
  const g = new Group()
  const grey = clay(0x8c949e)
  g.add(box(0.22, 0.06, 0.22, grey, { pos: [0, 0.03, 0] }))
  g.add(box(0.04, 1.1, 0.04, grey, { pos: [0, 0.55, 0] })) // the mast
  g.add(cyl(0.12, 0.04, 0.05, clay(0xc9ced4), { pos: [0.06, 0.8, 0], rot: [0, 0, Math.PI / 2] }, 14)) // a dish
  g.add(box(0.1, 0.04, 0.04, grey, { pos: [0, 1.1, 0] }))
  return { group: g }
}

export function smallRack() {
  const g = new Group()
  g.add(rbox(0.28, 0.5, 0.26, 0.02, clay(0x3b4148), { pos: [0, 0.25, 0] }))
  const led = paint(0x58c27d)
  for (let i = 0; i < 3; i++) {
    const l = box(0.03, 0.02, 0.01, led, { pos: [0.08, 0.14 + i * 0.12, 0.132] })
    l.userData.noEdges = true
    g.add(l)
  }
  return { group: g }
}

export function bench() {
  const g = new Group()
  const top = clay(0x9aa2ab)
  const leg = clay(0x6f7780)
  g.add(box(0.56, 0.03, 0.18, top, { pos: [0, 0.225, 0] }))
  for (const x of [-0.25, 0.25]) for (const z of [-0.07, 0.07]) g.add(box(0.025, 0.21, 0.025, leg, { pos: [x, 0.105, z] }))
  g.add(box(0.5, 0.02, 0.14, top, { pos: [0, 0.06, 0] })) // a shelf
  return { group: g }
}

/* ------------------------------------------------------------ the layout */

// In the Boeing item's own frame (its plinth's centre, nose toward +x). The plinth
// is 2.4 x 1.8; the aircraft parks at its centre. The runway runs along z behind
// the bay (at RUNWAY_X), its threshold at the south (+z) end; takeoffs head -z,
// up and away to the top right of the screen.
export const BAY = { w: 2.4, d: 1.8 }
export const RUNWAY_X = -2.2 // local x of the runway's centreline
export const RUNWAY_W = 1.0
export const RUNWAY_Z = [1.5, -5.6] // threshold (south) to far end (local z): short, it is airborne by about -1.2
const PUSH = 1.5 // straight back out of the bay
const ARC = 0.7 // then back round onto the runway, facing -z
const BACK_LEN = PUSH + (Math.PI / 2) * ARC
export const LINEUP = [RUNWAY_X, ARC] // where it stands on the runway, facing -z

// Equipment round the bay, local [x, z] and a turn about y
export const KIT = {
  racks: [[0.65, -1.4, 0], [1.05, -1.4, 0]],
  radar: [-0.5, -1.55],
  comms: [-1.05, -1.25],
}
// where they stand, as plan boxes [x0, z0, x1, z1] (local), for the launch check
export const KIT_BOXES = [
  ...KIT.racks.map(([x, z]) => [x - 0.14, z - 0.13, x + 0.14, z + 0.13]),
  [KIT.radar[0] - 0.25, KIT.radar[1] - 0.25, KIT.radar[0] + 0.25, KIT.radar[1] + 0.25],
  [KIT.comms[0] - 0.11, KIT.comms[1] - 0.11, KIT.comms[0] + 0.11, KIT.comms[1] + 0.11],
]

/* ------------------------------------------------------------ the launch */

// Every LAUNCH_EVERY deliveries (ld.n % LAUNCH_EVERY === 0), the aircraft that
// just had its part fitted is pushed back out of the bay onto the runway, rolls,
// rotates, climbs and flies out of frame; a fresh airframe rises into the bay as
// it rolls. Times are seconds after the part goes in (ld.since).
export const LAUNCH_EVERY = 2
export const L = {
  back: 8.0, // pushback starts (after the delivery's hatch and rudder check)
  lined: 15.5, // lined up on the runway, facing -z
  roll: 16.5, // brakes off
  lift: 19.0, // rotates and lifts
  gone: 26.0, // out of frame
  fresh: 17.0, // the next airframe rises into the bay
  freshUp: 1.6,
}
const ACC = 0.6 // the takeoff roll's acceleration, units/s^2

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const ease = (x) => {
  x = clamp01(x)
  return x * x * (3 - 2 * x)
}

// The aircraft's pose s seconds after its part went in, in the item's frame:
// { x, y, z, yaw (about y; 0 = nose +x), pitch, on (false once it has gone) }
export function launchPose(s, out = {}) {
  out.on = true
  out.pitch = 0
  out.y = 0
  if (s < L.back) {
    out.x = 0
    out.z = 0
    out.yaw = 0
    return out
  }
  if (s < L.lined) {
    // backed out on a smooth speed profile: straight, then round onto the runway
    const d = BACK_LEN * ease((s - L.back) / (L.lined - L.back))
    if (d < PUSH) {
      out.x = -d
      out.z = 0
      out.yaw = 0
    } else {
      const a = (d - PUSH) / ARC // the angle turned, 0..pi/2
      out.x = -PUSH - Math.sin(a) * ARC
      out.z = ARC - Math.cos(a) * ARC
      out.yaw = a // the nose swings from +x round to -z
    }
    // down off the plinth's lip (0.1) as it backs over the bay's back edge
    out.y = -0.1 * clamp01((-out.x - (BAY.w / 2 - 0.15)) / 0.3)
    return out
  }
  out.x = LINEUP[0]
  out.yaw = Math.PI / 2
  out.y = -0.1
  if (s < L.roll) {
    out.z = LINEUP[1]
    return out
  }
  const u = s - L.roll
  const run = 0.5 * ACC * u * u
  out.z = LINEUP[1] - run
  if (s > L.lift) {
    const c = s - L.lift
    out.y = -0.1 + 0.12 * c * c + 0.3 * c
    out.pitch = 0.22 * ease(c / 0.8)
  }
  out.on = s < L.gone
  return out
}

/* ------------------------------------------------------------ the runway */

// The painted runway and its taxi apron, in world terms: flat paint a shade under
// the floor like the lab road, a dashed centreline and threshold bars. noFrame:
// the overview frames the workshop, not the airfield's run-out.
export function runwayPieces(ox, oz) {
  const g = new Group()
  const surface = paint(0xd7dce2)
  const line = paint(0xf4f6f8)
  const [zs, ze] = RUNWAY_Z
  const len = zs - ze
  g.add(box(RUNWAY_W, 0.012, len, surface, { pos: [RUNWAY_X, 0.006, (zs + ze) / 2], shadow: false }))
  // the apron from the bay's back edge to the runway
  const ax0 = RUNWAY_X + RUNWAY_W / 2
  const ax1 = -BAY.w / 2 + 0.02
  g.add(box(ax1 - ax0, 0.012, 1.7, surface, { pos: [(ax0 + ax1) / 2, 0.006, 0.15], shadow: false }))
  // threshold bars across the south end, and the centreline dashes beyond them
  for (let i = -3; i <= 3; i++) if (i) g.add(box(0.07, 0.004, 0.32, line, { pos: [RUNWAY_X + i * 0.12, 0.014, zs - 0.22], shadow: false }))
  for (let z = zs - 0.75; z > ze + 0.4; z -= 0.6) g.add(box(0.04, 0.004, 0.32, line, { pos: [RUNWAY_X, 0.014, z], shadow: false }))
  // the lead-in line from the bay round onto the runway
  for (let x = -BAY.w / 2 - 0.15; x > ax0 + 0.1; x -= 0.3) g.add(box(0.16, 0.004, 0.035, line, { pos: [x, 0.014, 0], shadow: false }))
  g.position.set(ox, 0, oz)
  g.userData.noFrame = true
  return g
}
