// How things were built, as machines: one station per entry in content.js's `builds`.
// Each is a row of steps on a plinth, in the lab's clay and ink, with small blocks of
// work going from step to step. All of it is a function of T, seconds since the station's
// package went in (lines.js), which runs on past the next one: so every period here goes
// into the factory's 32 s cycle a whole number of times, and nothing jumps.
// A builder returns { group, size, signs, workers, live(T) }; y 0 is the plinth's top.
import { Group } from 'three'
import { ACCENT, TAIL, box, clay, cyl, paint, rbox } from '../kit.js'

const TREAD = 0x7f8892
const DIM = 0xc3cad6
const LIT = 0x7db9e8
const GOOD = 0x7fae8c
const body = clay(0xd3d8de)
const mid = clay(0xb9c0c8)
const pale = clay(0xf0f2f5)
const post = clay(0x7d858f)
const dark = paint(0x4a525d)
const blue = paint(ACCENT)

export const clamp = (x) => Math.min(1, Math.max(0, x))
export const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x))
export const mod = (a, n) => ((a % n) + n) % n
// up over `rise` seconds from 0, held, gone by `end`
export const pulse = (s, rise, end) => ease(s / rise) * (1 - ease((s - end + rise) / rise))
export const bare = (m) => ((m.userData.noEdges = true), m)
export const live = (...parts) => {
  const g = new Group()
  g.userData.live = true
  g.add(...parts)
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

// a low belt along x, from a to b
const RUN_Y = 0.2
function run(a, b, z) {
  const g = new Group()
  const l = b - a
  g.add(box(l, 0.1, 0.28, mid, { pos: [(a + b) / 2, 0.13, z] }))
  g.add(bare(box(l - 0.03, 0.012, 0.2, paint(TREAD), { pos: [(a + b) / 2, 0.186, z], shadow: false })))
  for (const x of [a + 0.12, b - 0.12]) g.add(box(0.05, 0.08, 0.2, post, { pos: [x, 0.04, z], shadow: false }))
  return g
}
const cube = (size, mat) => live(box(size, size, size, mat, { pos: [0, size / 2, 0], shadow: false }))
// n blocks a `gap` of seconds apart, each s seconds into its trip: move(block, s, count)
function blocks(g, n, gap, make, move) {
  const all = Array.from({ length: n }, () => make())
  all.forEach((b) => g.add(b))
  return (T) =>
    all.forEach((b, i) => {
      const at = T + i * gap
      b.visible = move(b, mod(at, n * gap), Math.floor(at / (n * gap)) * n - i) !== false
    })
}
function screen(w, h, d = 0.05) {
  const g = new Group()
  g.add(rbox(w, h, d, 0.02, body, { pos: [0, h / 2, 0] }))
  return g
}
const at = (o, x, y, z, yaw = 0) => {
  o.position.set(x, y, z)
  o.rotation.y = yaw
  return o
}
// a stack of discs: a database
function database(r, n) {
  const g = new Group()
  const rings = []
  for (let i = 0; i < n; i++) {
    g.add(cyl(r, r, 0.17, pale, { pos: [0, 0.1 + i * 0.2, 0] }))
    const ring = lamp(bare(cyl(r + 0.006, r + 0.006, 0.03, paint(DIM), { pos: [0, 0.2 + i * 0.2, 0], shadow: false })))
    rings.push(ring)
    g.add(ring)
  }
  return { g, rings }
}
function phone() {
  const g = new Group()
  g.add(rbox(0.36, 0.7, 0.06, 0.03, body, { pos: [0, 0.43, 0] }))
  g.add(box(0.44, 0.08, 0.24, mid, { pos: [0, 0.04, 0] }))
  const face = lamp(bare(box(0.29, 0.56, 0.01, paint(DIM), { pos: [0, 0.44, 0.034], shadow: false })))
  g.add(face)
  return { g, face }
}
function monitor(w = 0.7) {
  const g = new Group()
  g.add(rbox(w, 0.46, 0.05, 0.02, body, { pos: [0, 0.55, 0] }))
  g.add(box(0.06, 0.34, 0.05, post, { pos: [0, 0.17, -0.02] }))
  g.add(box(0.32, 0.03, 0.22, mid, { pos: [0, 0.015, 0] }))
  const face = lamp(bare(box(w - 0.08, 0.37, 0.01, paint(DIM), { pos: [0, 0.555, 0.028], shadow: false })))
  g.add(face)
  return { g, face }
}

/* ---- this website: design, model, build, deploy, live ---- */
function site() {
  const g = new Group()
  const Z = 0.42
  g.add(run(-3.05, 2.05, Z))
  // design: a tilted drawing board with the plan of the lab on it
  const board = new Group()
  board.add(box(0.86, 0.04, 0.6, pale))
  for (const [w, d, x, z, m] of [[0.6, 0.03, 0, 0.18, mid], [0.6, 0.03, 0, -0.18, mid], [0.03, 0.36, -0.28, 0, mid], [0.03, 0.36, 0.28, 0, mid], [0.16, 0.14, 0, 0, blue]]) board.add(bare(box(w, 0.01, d, m, { pos: [x, 0.026, z], shadow: false })))
  board.position.set(-2.75, 0.5, -0.25)
  board.rotation.x = 0.7
  g.add(board)
  for (const x of [-3.05, -2.45]) g.add(box(0.05, 0.5, 0.05, post, { pos: [x, 0.25, -0.3] }))
  // model: simple shapes stacked on a turntable
  g.add(cyl(0.36, 0.4, 0.14, mid, { pos: [-1.4, 0.07, -0.3] }))
  const table = live(cyl(0.32, 0.32, 0.03, pale, { pos: [0, 0, 0] }, 24), box(0.32, 0.24, 0.32, body, { pos: [0, 0.135, 0] }), cyl(0.12, 0.12, 0.2, mid, { pos: [0, 0.355, 0] }, 16), cyl(0.001, 0.15, 0.2, blue, { pos: [0, 0.555, 0] }, 16))
  table.position.set(-1.4, 0.155, -0.3)
  g.add(table)
  // build: a press over the belt; big blocks go in, small blue ones come out
  for (const x of [-0.42, 0.42]) g.add(box(0.1, 0.78, 0.62, body, { pos: [x, 0.39, Z - 0.12] }))
  g.add(rbox(0.98, 0.26, 0.7, 0.02, body, { pos: [0, 0.89, Z - 0.12] }))
  g.add(bare(box(0.72, 0.5, 0.02, dark, { pos: [0, 0.5, Z - 0.4], shadow: false })))
  const head = live(box(0.5, 0.2, 0.4, mid), box(0.09, 0.26, 0.09, post, { pos: [0, 0.2, 0] }))
  head.position.set(0, 0.6, Z)
  g.add(head)
  // deploy: a mast with a light for each part of the run: install, build, publish
  g.add(box(0.5, 0.1, 0.4, mid, { pos: [1.4, 0.05, -0.3] }))
  g.add(box(0.3, 0.92, 0.2, body, { pos: [1.4, 0.55, -0.3] }))
  const lights = [0.3, 0.56, 0.82].map((y) => {
    const l = lamp(bare(cyl(0.07, 0.07, 0.03, paint(DIM), { pos: [1.4, y, -0.19], rot: [Math.PI / 2, 0, 0], shadow: false }, 16)))
    g.add(l)
    return l
  })
  // live: the site in a browser window, its machines standing up on the page
  g.add(rbox(1.15, 0.86, 0.07, 0.02, body, { pos: [2.65, 0.63, -0.2] }))
  g.add(box(0.1, 0.2, 0.08, post, { pos: [2.65, 0.1, -0.22] }))
  g.add(box(0.6, 0.04, 0.34, mid, { pos: [2.65, 0.02, -0.2] }))
  const page = lamp(bare(box(1.05, 0.62, 0.01, paint(DIM), { pos: [2.65, 0.56, -0.16], shadow: false })))
  g.add(page)
  for (const i of [0, 1, 2]) g.add(bare(box(0.05, 0.05, 0.012, i ? post : blue, { pos: [2.2 + i * 0.09, 0.96, -0.16], shadow: false })))
  const blocksUp = [[-0.3, 0.26], [0, 0.4], [0.3, 0.2]].map(([x, h]) => {
    const b = live(box(0.18, 1, 0.08, pale, { pos: [0, 0.5, 0], shadow: false }))
    b.position.set(2.65 + x, 0.3, -0.12)
    b.userData.h = h
    g.add(b)
    return b
  })
  const GAP = 16 / 3
  const V = 0.5 // along the belt
  const raw = blocks(g, 2, GAP, () => cube(0.2, pale), (b, s) => {
    b.position.set(-2.95 + s * V, RUN_Y, Z)
    return b.position.x < 0
  })
  const PRESS = 2.95 / V
  const made = blocks(g, 2, GAP, () => cube(0.13, blue), (b, s) => {
    b.position.set((s - (PRESS % (2 * GAP))) * V, RUN_Y, Z)
    return b.position.x > 0 && b.position.x < 1.95
  })
  return {
    group: g,
    size: [6.6, 1.7],
    signs: [['Design', -2.7], ['Model', -1.4], ['Build', 0], ['Deploy', 1.4], ['Live', 2.65]],
    workers: [{ role: 'inspect', pos: [1.95, -0.25], rot: 0.4 }],
    live(T) {
      raw(T)
      made(T)
      table.rotation.y = (T * Math.PI * 6) / 32
      const s = mod(T - PRESS, GAP) // since a block reached the press
      head.position.y = 0.62 - 0.14 * pulse(s + 0.25, 0.2, 0.6)
      const d = s - 1.9 // it draws level with the mast about here
      lights.forEach((l, i) => glow(l, pulse(d - i * 0.35, 0.15, 2.4 - i * 0.35)))
      const up = pulse(d - 1.2, 0.5, 2.6)
      glow(page, 0.35 + up * 0.65)
      blocksUp.forEach((b) => (b.scale.y = b.userData.h * (0.35 + 0.65 * up)))
    },
  }
}

/* ---- the causal loop editor: draw, find loops, score, export ---- */
function loops() {
  const g = new Group()
  // draw: a board with linked variables
  g.add(at(screen(0.9, 0.72, 0.06), -1.55, 0.2, -0.2))
  for (const x of [-1.85, -1.25]) g.add(box(0.05, 0.22, 0.2, post, { pos: [x, 0.11, -0.2] }))
  const N = [[-0.27, 0.5], [0.05, 0.6], [0.28, 0.36], [-0.05, 0.18]]
  N.forEach(([x, y], i) => {
    const [x2, y2] = N[(i + 1) % 4]
    const l = Math.hypot(x2 - x, y2 - y)
    g.add(bare(box(l, 0.018, 0.012, dark, { pos: [-1.55 + (x + x2) / 2, 0.2 + (y + y2) / 2, -0.165], rot: [0, 0, Math.atan2(y2 - y, x2 - x)], shadow: false })))
  })
  const nodes = N.map(([x, y]) => {
    const n = lamp(bare(cyl(0.055, 0.055, 0.03, paint(DIM), { pos: [-1.55 + x, 0.2 + y, -0.155], rot: [Math.PI / 2, 0, 0], shadow: false }, 12)))
    g.add(n)
    return n
  })
  // find loops: the same four on a round track, something always going round it
  g.add(cyl(0.44, 0.48, 0.16, mid, { pos: [-0.5, 0.08, -0.05] }, 28))
  g.add(bare(cyl(0.4, 0.4, 0.012, paint(TREAD), { pos: [-0.5, 0.166, -0.05], shadow: false }, 28)))
  g.add(cyl(0.25, 0.25, 0.05, pale, { pos: [-0.5, 0.18, -0.05] }, 24))
  const ringNodes = [0, 1, 2, 3].map((i) => {
    const a = (i * Math.PI) / 2
    const n = lamp(cyl(0.07, 0.07, 0.16, paint(DIM), { pos: [-0.5 + Math.cos(a) * 0.325, 0.25, -0.05 + Math.sin(a) * 0.325], shadow: false }, 12))
    g.add(n)
    return n
  })
  const runner = cube(0.09, blue)
  g.add(runner)
  // score: a grid of bars, one for each pair of variables
  g.add(box(0.86, 0.1, 0.86, mid, { pos: [0.6, 0.05, -0.05] }))
  const bars = []
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const b = live(box(0.15, 1, 0.15, i === j ? body : pale, { pos: [0, 0.5, 0], shadow: false }))
      b.position.set(0.6 + (i - 1.5) * 0.19, 0.1, -0.05 + (j - 1.5) * 0.19)
      b.userData.h = i === j ? 0.03 : 0.08 + ((i * 7 + j * 5) % 6) * 0.075
      bars.push(b)
      g.add(b)
    }
  // export: a cabinet that slides out a sheet
  g.add(rbox(0.62, 0.5, 0.5, 0.02, body, { pos: [1.6, 0.25, -0.2] }))
  g.add(bare(box(0.46, 0.03, 0.01, dark, { pos: [1.6, 0.32, 0.055], shadow: false })))
  g.add(box(0.5, 0.03, 0.3, mid, { pos: [1.6, 0.16, 0.2], shadow: false }))
  const sheet = live(box(0.36, 0.01, 0.26, pale, { shadow: false }), bare(box(0.2, 0.012, 0.03, blue, { pos: [0, 0.002, 0.04], shadow: false })))
  g.add(sheet)
  const LAP = 8
  return {
    group: g,
    size: [4.3, 1.6],
    signs: [['Draw', -1.55], ['Find loops', -0.5], ['Score', 0.55], ['Export', 1.6]],
    workers: [{ role: 'notes', pos: [1.13, 0.35], rot: -2.2, hat: false }],
    live(T) {
      const s = mod(T, LAP)
      const turn = s / LAP
      nodes.forEach((n, i) => glow(n, pulse(s - i * 0.5, 0.2, 6.5 - i * 0.5)))
      const a = turn * Math.PI * 4
      runner.position.set(-0.5 + Math.cos(a) * 0.325, 0.33, -0.05 + Math.sin(a) * 0.325)
      ringNodes.forEach((n, i) => glow(n, Math.max(0, 1 - Math.abs(mod(a - (i * Math.PI) / 2 + Math.PI, Math.PI * 2) - Math.PI) * 1.4)))
      bars.forEach((b, i) => (b.scale.y = b.userData.h * (0.25 + 0.75 * pulse(s - 2 - i * 0.08, 0.5, 5.5))))
      const out = ease((s - 5) / 0.8)
      sheet.position.set(1.6, s < 7.6 ? 0.32 - 0.14 * ease((s - 5.8) / 0.4) : 0.18, 0.0 + out * 0.2)
      sheet.visible = s > 5
    },
  }
}

// blocks that go to the store and come back: from a, along b, to c
export const lerp = (p, q, k) => p + (q - p) * k
function along(pts, k) {
  const L = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]))
  let d = clamp(k) * L.reduce((a, b) => a + b, 0)
  for (let i = 0; i < L.length; i++) {
    if (d <= L[i] || i === L.length - 1) return [lerp(pts[i][0], pts[i + 1][0], d / L[i]), lerp(pts[i][1], pts[i + 1][1], d / L[i])]
    d -= L[i]
  }
}
// flat cable along the plinth through the points
function cable(g, pts) {
  for (let i = 1; i < pts.length; i++) {
    const [[x0, z0], [x1, z1]] = [pts[i - 1], pts[i]]
    g.add(bare(box(Math.abs(x1 - x0) + 0.05, 0.014, Math.abs(z1 - z0) + 0.05, paint(TREAD), { pos: [(x0 + x1) / 2, 0.007, (z0 + z1) / 2], shadow: false })))
  }
}

/* ---- Buddy: two apps, one API, one database ---- */
function buddies() {
  const g = new Group()
  const ph = phone()
  g.add(at(ph.g, -1.5, 0, 0.1))
  // the school's screen, on its post under a canopy
  g.add(box(0.1, 0.36, 0.08, post, { pos: [-0.72, 0.18, -0.3] }))
  g.add(rbox(0.6, 0.66, 0.08, 0.02, body, { pos: [-0.72, 0.68, -0.3] }))
  g.add(box(0.72, 0.04, 0.26, mid, { pos: [-0.72, 1.05, -0.24] }))
  const wall = lamp(bare(box(0.5, 0.54, 0.01, paint(DIM), { pos: [-0.72, 0.68, -0.255], shadow: false })))
  g.add(wall)
  // the API: one box with a slot each side
  g.add(rbox(0.56, 0.4, 0.5, 0.02, body, { pos: [0.35, 0.2, 0.1] }))
  const door = lamp(bare(box(0.34, 0.06, 0.01, paint(DIM), { pos: [0.35, 0.26, 0.355], shadow: false })))
  g.add(door)
  const db = database(0.3, 4)
  g.add(at(db.g, 1.5, 0, 0.05))
  const A = [[-1.5, 0.36], [0.35, 0.36], [1.5, 0.36]]
  const B = [[-0.72, -0.06], [-0.72, 0.36], [0.35, 0.36], [1.5, 0.36]]
  cable(g, A)
  cable(g, B.slice(0, 2))
  const pkt = cube(0.1, blue)
  g.add(pkt)
  const TRIP = 16 / 3
  return {
    group: g,
    size: [4.2, 1.6],
    signs: [['Phone app', -1.5], ['School screen', -0.5], ['API', 0.5], ['PostgreSQL', 1.5]],
    workers: [{ role: 'inspect', pos: [0.95, -0.3], rot: 0.8 }],
    live(T) {
      const s = mod(T, TRIP)
      const fromWall = Math.floor(T / TRIP) % 2 === 1
      // there in 2.4 s, a moment in the store, and back with the answer
      const k = s < 2.2 ? s / 2.2 : s < 2.6 ? 1 : 1 - (s - 2.6) / 2.2
      const [x, z] = along(fromWall ? B : A, k)
      pkt.position.set(x, 0.02, z)
      pkt.visible = s < 4.8
      db.rings.forEach((r, i) => glow(r, pulse(s - 2.1 - i * 0.08, 0.15, 0.9)))
      glow(door, Math.max(0, 1 - Math.abs(x - 0.35) * 2.5))
      glow(ph.face, 0.25 + 0.75 * (fromWall ? 0 : pulse(s - 4.4, 0.2, 0.9)))
      glow(wall, 0.25 + 0.75 * (fromWall ? pulse(s - 4.4, 0.2, 0.9) : 0))
    },
  }
}

/* ---- Fit-Quest: an app and a website, a server on EC2, its database ---- */
function quest() {
  const g = new Group()
  const ph = phone()
  g.add(at(ph.g, -1.35, 0, 0.05))
  const mon = monitor(0.66)
  g.add(at(mon.g, -0.6, 0, -0.25))
  // the server: a small rack
  g.add(rbox(0.5, 1.0, 0.46, 0.02, body, { pos: [0.42, 0.5, -0.1] }))
  const leds = [0.2, 0.4, 0.6, 0.8].map((y) => {
    g.add(bare(box(0.4, 0.13, 0.01, dark, { pos: [0.42, y, 0.135], shadow: false })))
    const l = lamp(bare(box(0.05, 0.03, 0.012, paint(DIM), { pos: [0.28, y, 0.138], shadow: false })))
    g.add(l)
    return l
  })
  const db = database(0.26, 3)
  g.add(at(db.g, 1.35, 0, -0.05))
  const A = [[-1.35, 0.34], [0.42, 0.34], [1.35, 0.34]]
  const B = [[-0.6, -0.05], [-0.6, 0.34], [0.42, 0.34], [1.35, 0.34]]
  cable(g, A)
  cable(g, B.slice(0, 2))
  const one = cube(0.1, blue)
  const two = cube(0.1, pale)
  g.add(one, two)
  const TRIP = 16 / 3
  return {
    group: g,
    size: [3.9, 1.6],
    signs: [['App', -1.4], ['Website', -0.47], ['AWS EC2', 0.46], ['PostgreSQL', 1.39]],
    workers: [{ role: 'fix', pos: [0.9, 0.5], rot: -2.3 }],
    live(T) {
      const s = mod(T, TRIP)
      // a set logged on the phone goes in; the website then shows it
      const [x, z] = along(A, s / 2.2)
      one.position.set(x, 0.02, z)
      one.visible = s < 2.2
      const [x2, z2] = along(B, 1 - (s - 2.6) / 2)
      two.position.set(x2, 0.02, z2)
      two.visible = s > 2.6 && s < 4.6
      leds.forEach((l, i) => glow(l, pulse(s - 1.2 - i * 0.12, 0.1, 0.8) + pulse(s - 3.0 - i * 0.1, 0.1, 0.7), GOOD))
      db.rings.forEach((r, i) => glow(r, pulse(s - 2.1 - i * 0.08, 0.15, 0.9)))
      glow(ph.face, 0.25 + 0.75 * pulse(s + 0.2, 0.2, 0.8))
      glow(mon.face, 0.25 + 0.75 * pulse(s - 4.4, 0.15, 0.75))
    },
  }
}

/* ---- Blockchain Buster: data, three models, a test ---- */
function chain() {
  const g = new Group()
  const Z = 0.32
  g.add(run(-1.7, 1.75, Z))
  // the data: a hopper of transactions
  g.add(box(0.5, 0.36, 0.4, body, { pos: [-1.5, 0.5, -0.22] }))
  g.add(cyl(0.44, 0.27, 0.26, mid, { pos: [-1.5, 0.8, -0.22], rot: [0, Math.PI / 4, 0] }, 4))
  for (const x of [-1.7, -1.3]) g.add(box(0.05, 0.34, 0.3, post, { pos: [x, 0.17, -0.22] }))
  // the models: three columns that settle as they learn, the last the tallest
  g.add(box(1.0, 0.12, 0.42, mid, { pos: [-0.25, 0.06, -0.25] }))
  const cols = [0.45, 0.6, 0.78].map((h, i) => {
    const c = live(box(0.22, 1, 0.22, i === 2 ? blue : pale, { pos: [0, 0.5, 0] }))
    c.position.set(-0.57 + i * 0.32, 0.12, -0.25)
    c.userData.h = h
    g.add(c)
    return c
  })
  // the test: an arch over the belt with a lamp, and a bin for what it flags
  for (const z of [Z - 0.24, Z + 0.24]) g.add(box(0.1, 0.62, 0.06, body, { pos: [0.85, 0.31, z] }))
  g.add(box(0.16, 0.1, 0.56, body, { pos: [0.85, 0.66, Z] }))
  const verdict = lamp(cyl(0.07, 0.07, 0.08, paint(DIM), { pos: [0.85, 0.75, Z], shadow: false }, 12))
  g.add(verdict)
  g.add(box(0.44, 0.24, 0.36, mid, { pos: [1.5, 0.12, -0.35] }))
  g.add(bare(box(0.36, 0.01, 0.28, dark, { pos: [1.5, 0.243, -0.35], shadow: false })))
  const GAP = 1.6
  const n = 5
  const flagged = (k) => mod(k, 4) === 1
  const clean = Array.from({ length: n }, () => cube(0.12, pale))
  const bad = Array.from({ length: n }, () => cube(0.12, paint(TAIL)))
  g.add(...clean, ...bad)
  return {
    group: g,
    size: [4.2, 1.6],
    signs: [['Data', -1.5], ['Three models', -0.25], ['Test', 0.85]],
    workers: [{ role: 'notes', pos: [0.45, -0.3], rot: -1.2, hat: false }],
    live(T) {
      let red = 0
      let green = 0
      const k0 = Math.floor(T / GAP)
      for (let i = 0; i < n; i++) {
        const k = k0 - i
        const s = T - k * GAP
        const x = -1.5 + s * 0.45
        const hit = x > 0.85 && flagged(k)
        const over = clamp((x - 1.3) / 0.2)
        const show = x < 1.68 && !(flagged(k) && over >= 1)
        const slot = mod(k, n)
        clean[slot].visible = show && !hit
        bad[slot].visible = show && hit
        const o = hit ? bad[slot] : clean[slot]
        o.position.set(x, RUN_Y + (hit ? Math.sin(over * Math.PI) * 0.2 : 0), hit ? lerp(Z, -0.35, over) : Z)
        const near = pulse((x - 0.8) / 0.45, 0.2, 1.1)
        if (flagged(k)) red = Math.max(red, near)
        else green = Math.max(green, near)
      }
      glow(verdict, Math.max(red, green), red > green ? TAIL : GOOD)
      const e = Math.exp(-mod(T, 32 / 3) / 2.2) // each round of training settles
      cols.forEach((c, i) => (c.scale.y = c.userData.h * (1 - 0.55 * e * Math.abs(Math.cos(mod(T, 32 / 3) * 2.2 + i)))))
    },
  }
}

// where each stands (x, z) and how big, clear of the ramp and the lift (descent.js)
export const places = {
  'how-site': [2.6, 5.2, 1.3],
  'how-thesis': [-0.2, -3.5, 1.15],
  'how-buddy': [-4.95, 3.1, 1.28],
  'how-fitquest': [4.85, -3.5, 1.15],
  'how-blockchain': [-5.2, -3.5, 1.15],
}
export const stations = { 'how-site': site, 'how-thesis': loops, 'how-buddy': buddies, 'how-fitquest': quest, 'how-blockchain': chain }
