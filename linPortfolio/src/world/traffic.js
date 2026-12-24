// Passing traffic on the main road: cars, vans and small lorries driving by in
// their lanes (traffic keeps left), each at the road's speed, never turning in.
// Like everything else it is a function of the factory's clock: each cycle has
// its own list of vehicles, from a hash of the cycle's number, and a vehicle is
// only kept if it never touches a delivery truck and stays out of the junction
// while a truck turns in or out (`clash`, from factory.js). That check runs once
// per vehicle and is remembered, so seek() and the reduced-motion still work.
//
// The vehicles are plain clay groups, so batch.js and ink.js draw them with
// everything else: they add no draw calls. Each kind has a pool of them.
import { Color, ExtrudeGeometry, Group, Shape, Vector2 } from 'three'
import { GLASS, LAMP, LAMP_SIZE, TAIL, box, clay, cyl, mesh, paint, rbox } from './kit.js'

export const KINDS = {
  car: { len: 0.74, w: 0.38 },
  van: { len: 0.96, w: 0.44 },
  lorry: { len: 1.34, w: 0.54 },
}
const MIX = ['car', 'car', 'van', 'car', 'lorry', 'van', 'car', 'lorry'] // drawn by hash: cars most
const POOL = 6 // of each kind, more than can be on the road at once
// Each pool is five clay greys and one muted colour (the car's blue, the van's
// sage, the lorry cab's teal), and each vehicle draws its tone by hash, so about
// one in COLOURED keeps a colour and the greys don't all read as one.
// The greys are clay's own cool hue and saturation, over a wider lightness than
// clay() gives (0.66 up), so the tones read apart on the road.
const GREYS = [0.5, 0.78, 0.38, 0.9, 0.64].map((l) => new Color().setHSL(0.59, 0.1, l).getHex())
const COLOUR = { car: 0x8d9cb3, van: 0xa7b2a5, lorry: 0x8aa3a6 }
const COLOURED = 4.5

const glass = paint(GLASS)
const tyre = paint(0x262b31)
const lamp = paint(LAMP)
const tail = paint(TAIL)
// a part with no ink edges of its own (lamps): too small to outline
const bare = (m) => ((m.userData.noEdges = true), m)
const wheel = (g, r, x, z) => g.add(cyl(r, r, 0.05, tyre, { pos: [x, r, z], rot: [Math.PI / 2, 0, 0] }, 14))
// a pair of lamps either side of centre, on the face at x (nose or tail)
const lamps = (g, x, y, z, mat) => {
  for (const s of [-1, 1]) g.add(bare(box(0.012, LAMP_SIZE[0], LAMP_SIZE[1], mat, { pos: [x, y, s * z] })))
}
// a side profile (x, y points, front at +x) extruded across the width, centred on z
const prism = (pts, width, mat, opts) => {
  const shape = new Shape(pts.map(([x, y]) => new Vector2(x, y)))
  const g = new ExtrudeGeometry(shape, { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2)
  return mesh(g, mat, opts)
}

// headlamps at night (night.js): where the beam starts and how wide it is
const beam = (g, { len, w }) => ((g.userData.beam = { front: len / 2, width: w * 1.3 }), g)

function car(body) {
  const g = new Group()
  const { len, w } = KINDS.car
  g.add(rbox(len, 0.14, w, 0.04, body, { pos: [0, 0.135, 0] }))
  g.add(rbox(0.4, 0.12, w - 0.04, 0.04, body, { pos: [-0.05, 0.255, 0] }))
  const win = box(0.36, 0.06, w - 0.035, glass, { pos: [-0.05, 0.26, 0] })
  win.userData.noEdges = true
  g.add(win)
  for (const x of [-0.24, 0.24]) for (const s of [-1, 1]) wheel(g, 0.065, x, s * (w / 2 - 0.02))
  return g
}
// a boxy van: a short nose under a raked windscreen, side windows up front
function van(body) {
  const g = new Group()
  const { len, w } = KINDS.van
  const back = -len / 2
  const xs = len / 2 - 0.2 // where the screen meets the roof
  g.add(rbox(xs - back, 0.34, w, 0.04, body, { pos: [(xs + back) / 2, 0.25, 0] }))
  g.add(rbox(0.22, 0.17, w, 0.04, body, { pos: [len / 2 - 0.11, 0.165, 0] })) // the nose
  g.add(prism([[xs - 0.01, 0.25], [len / 2 - 0.06, 0.25], [xs - 0.01, 0.41]], w - 0.04, glass)) // the windscreen
  for (const s of [-1, 1]) g.add(bare(box(0.16, 0.1, 0.012, glass, { pos: [xs - 0.1, 0.33, s * (w / 2 + 0.002)] })))
  lamps(g, len / 2 + 0.002, 0.18, w / 2 - 0.07, lamp)
  lamps(g, back - 0.002, 0.2, w / 2 - 0.06, tail)
  for (const x of [-0.3, 0.3]) for (const s of [-1, 1]) wheel(g, 0.07, x, s * (w / 2 - 0.02))
  return g
}
// a small lorry: a cab with a windscreen and side windows, a box on a chassis
function lorry(cab) {
  const g = new Group()
  const { len, w } = KINDS.lorry
  g.add(box(len - 0.06, 0.05, w - 0.12, clay(0x3b4148), { pos: [0, 0.12, 0] }))
  const cx = len / 2 - 0.17
  g.add(rbox(0.34, 0.34, w - 0.02, 0.04, cab, { pos: [cx, 0.3, 0] }))
  g.add(bare(box(0.012, 0.12, w - 0.1, glass, { pos: [len / 2 + 0.002, 0.38, 0] })))
  for (const s of [-1, 1]) g.add(bare(box(0.2, 0.11, 0.012, glass, { pos: [cx + 0.03, 0.38, s * (w / 2 - 0.008)] })))
  lamps(g, len / 2 + 0.002, 0.2, w / 2 - 0.07, lamp)
  g.add(rbox(len - 0.4, 0.46, w, 0.02, clay(0xc2c8cf), { pos: [-0.18, 0.39, 0] }))
  lamps(g, -len / 2 - 0.002, 0.2, w / 2 - 0.06, tail)
  for (const x of [-0.45, -0.25, 0.45]) for (const s of [-1, 1]) wheel(g, 0.08, x, s * (w / 2 - 0.03))
  return g
}
// a small shuttle bus for the lab's visitors: a long box on four wheels, a band
// of windows down both sides, a deep windscreen and one glazed door on its left
// (local -z) near the front. Wheels at x -0.33 and 0.37.
export const BUS = { len: 1.2, w: 0.5, axle: -0.33 }
function bus(body) {
  const g = new Group()
  const { len, w } = BUS
  g.add(rbox(len, 0.34, w, 0.05, body, { pos: [0, 0.26, 0] }))
  const band = box(len - 0.24, 0.1, w + 0.008, glass, { pos: [-0.04, 0.35, 0] }) // through the body: a strip on each side
  band.userData.noEdges = true
  g.add(band)
  g.add(bare(box(0.012, 0.16, w - 0.08, glass, { pos: [len / 2 + 0.002, 0.33, 0] }))) // the windscreen
  g.add(bare(box(0.15, 0.24, 0.012, glass, { pos: [len / 2 - 0.2, 0.22, -(w / 2 + 0.002)] }))) // the door
  lamps(g, len / 2 + 0.002, 0.17, w / 2 - 0.07, lamp)
  lamps(g, -len / 2 - 0.002, 0.17, w / 2 - 0.06, tail)
  for (const x of [-0.33, 0.37]) for (const s of [-1, 1]) wheel(g, 0.075, x, s * (w / 2 - 0.03))
  return g
}
const BUILD = {
  car: (body) => beam(car(body), KINDS.car),
  van: (body) => beam(van(body), KINDS.van),
  lorry: (body) => beam(lorry(body), KINDS.lorry),
}
// the visitors' car (wheels at x -0.24 and 0.24) and the shuttle bus, in the
// traffic's style, for arrivals.js
export const visitorCar = (body) => BUILD.car(body)
export const visitorBus = (body) => beam(bus(body), BUS)
export const CLAY_GREYS = GREYS

// a stable pseudo-random number in [0, 1) from two numbers
const hash = (a, b) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453
  return s - Math.floor(s)
}

// Two rectangles in plan, { x, z, hx, hz, len, w } (centre, heading, size): do they
// overlap, each grown by pad on every side? (separating axes)
export function overlap(a, b, pad = 0) {
  const axes = [[a.hx, a.hz], [-a.hz, a.hx], [b.hx, b.hz], [-b.hz, b.hx]]
  const dx = b.x - a.x
  const dz = b.z - a.z
  for (const [ux, uz] of axes) {
    const ra = (a.len / 2 + pad) * Math.abs(a.hx * ux + a.hz * uz) + (a.w / 2 + pad) * Math.abs(-a.hz * ux + a.hx * uz)
    const rb = (b.len / 2 + pad) * Math.abs(b.hx * ux + b.hz * uz) + (b.w / 2 + pad) * Math.abs(-b.hz * ux + b.hx * uz)
    if (Math.abs(dx * ux + dz * uz) > ra + rb) return false
  }
  return true
}

// cycle: the factory's CYCLE; far: where the road runs out of view each way; v: the
// road's speed; east/west: the two lanes' z; clash(T, footprint): true if a
// vehicle there at factory time T would touch a truck or block its turn.
export function createTraffic({ cycle, far, v, east, west, clash }) {
  const pools = Object.fromEntries(
    Object.keys(BUILD).map((kind) => [
      kind,
      Array.from({ length: POOL }, (_, i) => {
        // slot POOL - 1 is the coloured one
        const g = BUILD[kind](paint(i < GREYS.length ? GREYS[i] : COLOUR[kind]))
        g.userData.live = true
        g.visible = false
        g.position.set(0, 0, east) // pops in with the road's ring in the intro
        return g
      }),
    ]),
  )
  const parts = Object.values(pools).flat()
  const LIFE = (2 * far) / v // seconds on the road, end to end
  const GAP = 3.6 // at least this far apart in time in a lane: 11 units at the road's speed

  // where a vehicle is at T, as a footprint
  const at = (car, T, out = {}) => {
    const d = v * (T - car.t0)
    out.x = car.dir > 0 ? -far + d : far - d
    out.z = car.dir > 0 ? east : west
    out.hx = car.dir
    out.hz = 0
    out.len = KINDS[car.kind].len
    out.w = KINDS[car.kind].w
    return out
  }
  // whether a vehicle stays clear of the trucks all the way along, sampled every
  // 0.05 s (less than 0.15 units at the road's speed)
  const fp = {}
  const clear = (car) => {
    for (let T = car.t0; T <= car.t0 + LIFE; T += 0.05) if (clash(T, at(car, T, fp))) return false
    return true
  }
  // Cycle k's vehicles: in each lane, the first a few seconds in, then every 3.6 to
  // 11 s; none starts in the last GAP s of the cycle, so a lane's gaps hold across
  // cycles too. Vehicles that would clash are dropped, which only widens the gaps.
  const memo = new Map()
  const dropped = [] // dev
  function cycleCars(k) {
    if (memo.has(k)) return memo.get(k)
    const out = []
    for (const dir of [1, -1]) {
      let t = k * cycle + hash(k, dir) * 4
      for (let i = 0; t < (k + 1) * cycle - GAP; i++) {
        const car = { k, i, dir, t0: t, kind: MIX[Math.floor(hash(k * 7 + i, dir * 3) * MIX.length)] }
        const h = hash(k * 5 + i, dir * 11)
        car.tone = h < 1 / COLOURED ? POOL - 1 : Math.floor(((h - 1 / COLOURED) / (1 - 1 / COLOURED)) * GREYS.length)
        if (clear(car)) out.push(car)
        else if (import.meta.env.DEV) dropped.push(car)
        t += GAP + hash(k + i * 13, dir) * 7.5
      }
    }
    if (memo.size > 64) memo.delete(memo.keys().next().value)
    memo.set(k, out)
    return out
  }
  // the vehicles on the road at T
  function onRoad(T) {
    const k = Math.floor(T / cycle)
    const out = []
    for (const kk of [k - 1, k]) if (kk >= 0) for (const car of cycleCars(kk)) if (T >= car.t0 && T < car.t0 + LIFE) out.push(car)
    return out
  }
  const p = {}
  // the vehicle's own tone if that slot is free, else the next free grey
  const slot = (pool, tone) => {
    if (!pool[tone].visible) return pool[tone]
    for (let j = 1; j < GREYS.length; j++) {
      const g = pool[(tone + j) % GREYS.length]
      if (!g.visible) return g
    }
    return null
  }
  function draw(T, still) {
    parts.forEach((g) => (g.visible = false))
    if (still) return // reduced motion: no traffic
    for (const car of onRoad(T)) {
      const g = slot(pools[car.kind], car.tone)
      if (!g) continue
      at(car, T, p)
      g.visible = true
      g.position.set(p.x, 0, p.z)
      g.rotation.y = car.dir > 0 ? 0 : Math.PI
    }
  }
  // dev: every vehicle's footprint at T, for the overlap check
  const footprints = (T) => onRoad(T).map((car) => at(car, T, {}))
  return { parts, draw, onRoad, footprints, at, dropped }
}
