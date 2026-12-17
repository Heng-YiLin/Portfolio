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
import { ExtrudeGeometry, Group, Shape, Vector2 } from 'three'
import { box, clay, cyl, mesh, paint, rbox } from './kit.js'

export const KINDS = {
  car: { len: 0.74, w: 0.38 },
  van: { len: 0.96, w: 0.44 },
  lorry: { len: 1.34, w: 0.54 },
}
const MIX = ['car', 'car', 'van', 'car', 'lorry', 'van', 'car', 'lorry'] // drawn by hash: cars most
const POOL = 6 // of each kind, more than can be on the road at once

const glass = paint(0x3d4a5c)
const tyre = paint(0x262b31)
const lamp = paint(0xeef0e6) // headlamps: pale
const tail = paint(0xb8615a) // tail lamps: a muted red
// a part with no ink edges of its own (lamps): too small to outline
const bare = (m) => ((m.userData.noEdges = true), m)
const wheel = (g, r, x, z) => g.add(cyl(r, r, 0.05, tyre, { pos: [x, r, z], rot: [Math.PI / 2, 0, 0] }, 14))
// a pair of lamps either side of centre, on the face at x (nose or tail)
const lamps = (g, x, y, z, mat, size = 0.045) => {
  for (const s of [-1, 1]) g.add(bare(box(0.012, size * 0.7, size, mat, { pos: [x, y, s * z] })))
}
// a side profile (x, y points, front at +x) extruded across the width, centred on z
const prism = (pts, width, mat, opts) => {
  const shape = new Shape(pts.map(([x, y]) => new Vector2(x, y)))
  const g = new ExtrudeGeometry(shape, { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2)
  return mesh(g, mat, opts)
}

function car() {
  const g = new Group()
  const body = paint(0x8d9cb3) // a muted blue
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
function van() {
  const g = new Group()
  const body = paint(0xa7b2a5) // a muted sage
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
function lorry() {
  const g = new Group()
  const { len, w } = KINDS.lorry
  const cab = paint(0x8aa3a6) // a muted teal
  g.add(box(len - 0.06, 0.05, w - 0.12, clay(0x3b4148), { pos: [0, 0.12, 0] }))
  const cx = len / 2 - 0.17
  g.add(rbox(0.34, 0.34, w - 0.02, 0.04, cab, { pos: [cx, 0.3, 0] }))
  g.add(bare(box(0.012, 0.12, w - 0.1, glass, { pos: [len / 2 + 0.002, 0.38, 0] })))
  for (const s of [-1, 1]) g.add(bare(box(0.2, 0.11, 0.012, glass, { pos: [cx + 0.03, 0.38, s * (w / 2 - 0.008)] })))
  lamps(g, len / 2 + 0.002, 0.2, w / 2 - 0.07, lamp, 0.04)
  g.add(rbox(len - 0.4, 0.46, w, 0.02, clay(0xc2c8cf), { pos: [-0.18, 0.39, 0] }))
  lamps(g, -len / 2 - 0.002, 0.2, w / 2 - 0.06, tail, 0.05)
  for (const x of [-0.45, -0.25, 0.45]) for (const s of [-1, 1]) wheel(g, 0.08, x, s * (w / 2 - 0.03))
  return g
}
const BUILD = { car, van, lorry }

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
      Array.from({ length: POOL }, () => {
        const g = BUILD[kind]()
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
  const used = { car: 0, van: 0, lorry: 0 }
  const p = {}
  function draw(T, still) {
    parts.forEach((g) => (g.visible = false))
    if (still) return // reduced motion: no traffic
    used.car = used.van = used.lorry = 0
    for (const car of onRoad(T)) {
      const g = pools[car.kind][used[car.kind]++]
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
