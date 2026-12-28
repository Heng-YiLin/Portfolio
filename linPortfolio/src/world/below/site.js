// This website's floor: one line round the room, and one change riding it from the
// first keystroke to a visitor's screen (Henry's request: each project's story on its
// own floor, followed from start to finish). The visitor moves it along, a step at a
// time (src/story.js, through world.step), and the camera goes with it (world.js).
//
// Everything stands in one group at scale S, so the numbers here are the line's own:
// x and z from the middle of the room, y from its floor. `q` is how far along the change
// is, in steps: 0 at the first machine, 5 at the last. All that depends on the steps is a
// function of q, and the machines' small idle moves are a function of t.
import { Box3, Group, LineBasicMaterial, Vector3 } from 'three'
import { ACCENT, FONT, INK, box, clay, cyl, mergeStatic, paint, rbox } from '../kit.js'
import { createWorker, workerMeshes } from '../workers.js'
import { createInk } from '../ink.js'
import { createBatches } from '../batch.js'
import { DROP, FLOOR_Y } from '../descent.js'
import { BELT, beltBetween, bend, polyPath, scrollTread } from '../factory.js'
import { bare, clamp, ease, glow, lamp, lerp, live, mod, pulse } from './stations.js'
import { CX, CZ, H, T, X0, X1, Z0, Z1, createRoom, lights, shell, signSheet } from './room.js'

const S = 1.5
const R = 0.35
const HALF = BELT.w / 2
const DIM = 0xc3cad6
const LIT = 0x7db9e8
const GOOD = 0x7fae8c
const WAIT = 0xc9a45c
const body = clay(0xd3d8de)
const mid = clay(0xb9c0c8)
const pale = clay(0xf0f2f5)
const post = clay(0x7d858f)
const dark = paint(0x4a525d)
const deep = paint(0x7f8892)
const blue = paint(ACCENT)
const flat = { shadow: false }

// the main branch goes round the room; the change's own branch joins it
const BACK = -2.6
const FRONT = 2
const SIDE = 4.2
const FORK = 1.1
const OWN = -1
const BAY = -1.25 // where the line ends, in the server
const PRESS = 2.1
const LINE = polyPath([[-3.5, OWN], [FORK, OWN], [FORK, BACK], [SIDE, BACK], [SIDE, FRONT], [BAY, FRONT]], R)
const MAIN = polyPath([[-4.9, BACK], [SIDE, BACK], [SIDE, FRONT], [BAY, FRONT]], R)
const sOf = (x, z) => LINE.sAt(x, z)
const STOPS = [0.2, sOf(-1.2, OWN), sOf(2.1, BACK), sOf(0.4, FRONT), LINE.total]
const S_JOIN = sOf(FORK + R, BACK)
const S_PRESS = sOf(PRESS, FRONT)
const M_JOIN = MAIN.sAt(FORK + R, BACK)
const M_PRESS = MAIN.sAt(PRESS, FRONT)
const SCREEN = [-3.7, 1.55]
const WIRE = [[BAY - 0.55, 2.45], [SCREEN[0] + 0.2, 2.45], [SCREEN[0] + 0.2, SCREEN[1] + 0.1]] // from the server to the page

// what the camera frames at each step: x0, x1, height, z0, z1
const VIEWS = [
  [-4.9, -2.6, 1.15, -1.6, -0.4],
  [-2.2, -0.2, 1.15, -1.6, -0.4],
  [0.1, 2.9, 1.0, -2.9, -0.9],
  [0.4, 3.0, 1.35, 1.5, 2.6],
  [-2.2, 0.2, 1.75, 1.5, 2.6],
  [-4.9, -2.3, 1.55, 1.3, 3.1],
]
const NAMES = [['Change', -4.0, -0.42], ['Check', -1.2, -0.42], ['Merge', 2.2, -2.02], ['Build', PRESS, 2.75], ['Publish', BAY, 2.75], ['Live', SCREEN[0], 3.35]]

// the belts, straights and bends
function lay(g, path, last, opts = {}) {
  path.segs.slice(0, last).forEach((sg, i) => {
    if (sg.kind === 'line') return void g.add(beltBetween(sg.a, i === last - 1 && opts.to ? opts.to : sg.b, { endA: i === 0, endB: false, gaps: i === 0 ? opts.gaps : undefined }))
    const a0 = Math.atan2(sg.A[1] - sg.C[1], sg.A[0] - sg.C[0])
    const turn = mod(Math.atan2(sg.B[1] - sg.C[1], sg.B[0] - sg.C[0]) - a0 + Math.PI, Math.PI * 2) - Math.PI
    const b = bend(R, a0, a0 + turn, [sg.A[0] + sg.B[0] - 2 * sg.C[0], sg.A[1] + sg.B[1] - 2 * sg.C[1]])
    b.position.set(sg.C[0], 0, sg.C[1])
    g.add(b)
  })
}
const at = (o, x, y, z) => (o.position.set(x, y, z), o)

// change: the editor, a line of code being typed
function editor(g) {
  const [x, z] = [-4.05, -1.35]
  g.add(box(1.25, 0.05, 0.42, mid, { pos: [x, 0.4, z] }))
  for (const s of [-0.56, 0.56]) g.add(box(0.05, 0.38, 0.36, post, { pos: [x + s, 0.19, z] }))
  g.add(rbox(1.05, 0.66, 0.05, 0.02, body, { pos: [x, 0.83, z - 0.05] }))
  g.add(box(0.1, 0.1, 0.06, post, { pos: [x, 0.46, z - 0.06] }))
  g.add(bare(box(0.96, 0.57, 0.01, dark, { pos: [x, 0.83, z - 0.02], ...flat })))
  const rows = [[0, 0.42], [0.1, 0.5], [0.2, 0.34], [0.2, 0.44], [0.1, 0.26], [0, 0.16]]
  const lines = rows.map(([indent, w], i) => {
    const l = live(bare(box(w, 0.035, 0.008, i === 3 ? blue : mid, { pos: [w / 2, 0, 0], ...flat })))
    g.add(at(l, x - 0.4 + indent, 1.04 - i * 0.082, z - 0.011))
    return l
  })
  return (t) => {
    const s = mod(t, 6)
    lines[3].scale.x = Math.max(0.02, Math.floor(ease(s / 2.4) * 9) / 9)
  }
}

// check: an arch over the belt that looks for trouble
function gate(g) {
  const x = -1.2
  g.add(box(0.62, 0.86, 0.09, body, { pos: [x, 0.43, OWN - HALF - 0.12] }))
  // one post at the front, so the change is seen going through
  g.add(box(0.07, 0.86, 0.09, body, { pos: [x - 0.28, 0.43, OWN + HALF + 0.12] }))
  g.add(rbox(0.72, 0.2, 0.78, 0.02, body, { pos: [x, 0.95, OWN] }))
  const scan = lamp(bare(box(0.02, 0.5, BELT.w, paint(DIM), { pos: [0, 0.54, 0], ...flat })))
  const beam = live(scan)
  g.add(at(beam, x, 0, OWN))
  const lights = [-0.2, 0, 0.2].map((dx) => {
    const l = lamp(bare(cyl(0.055, 0.055, 0.02, paint(DIM), { pos: [x + dx, 0.95, OWN + 0.395], rot: [Math.PI / 2, 0, 0], ...flat }, 16)))
    g.add(l)
    return l
  })
  return (t, q) => {
    beam.position.x = x + Math.sin(t * 1.6) * 0.34
    const on = pulse((q - 0.7) / 0.3, 0.4, 2.2)
    glow(scan, 0.35 + 0.65 * on)
    // a light for each thing it looks at; all green, and it may go on
    lights.forEach((l, i) => glow(l, ease((q - 0.72 - i * 0.09) / 0.08), GOOD))
  }
}

// merge: a barrier over the branch, up once the pull request is approved
function junction(g) {
  const x = FORK - 0.36
  const z = -1.75
  g.add(box(0.16, 0.42, 0.16, body, { pos: [x, 0.21, z] }))
  g.add(box(0.06, 0.62, 0.06, post, { pos: [x - 0.2, 0.31, z] }))
  g.add(rbox(0.16, 0.3, 0.1, 0.02, body, { pos: [x - 0.2, 0.76, z] }))
  const signal = [0.83, 0.69].map((y) => {
    const l = lamp(bare(cyl(0.045, 0.045, 0.02, paint(DIM), { pos: [x - 0.2, y, z + 0.055], rot: [Math.PI / 2, 0, 0], ...flat }, 14)))
    g.add(l)
    return l
  })
  const arm = live(box(0.72, 0.05, 0.03, pale, { pos: [0.3, 0, 0] }), bare(box(0.14, 0.052, 0.032, blue, { pos: [0.16, 0, 0], ...flat })), bare(box(0.14, 0.052, 0.032, blue, { pos: [0.48, 0, 0], ...flat })))
  g.add(at(arm, x, 0.44, z + 0.1))
  return (t, q) => {
    const up = ease((q - 1.12) / 0.22) * (1 - ease((q - 1.9) / 0.1))
    arm.rotation.z = up * 1.35
    const go = ease((q - 1.08) / 0.06)
    glow(signal[0], 1 - go, WAIT)
    glow(signal[1], go, GOOD)
  }
}

// build: a press over the main line. Loose blocks go in, one parcel comes out
function press(g) {
  for (const dx of [-0.66, 0.66]) g.add(box(0.14, 0.98, 0.86, body, { pos: [PRESS + dx, 0.49, FRONT] }))
  g.add(rbox(1.56, 0.3, 0.96, 0.02, body, { pos: [PRESS, 1.12, FRONT] }))
  g.add(bare(box(1.18, 0.7, 0.02, dark, { pos: [PRESS, 0.6, FRONT - 0.41], ...flat })))
  // the line runs in one side and out of the other
  for (const dx of [-0.735, 0.735]) g.add(bare(box(0.01, 0.4, 0.42, dark, { pos: [PRESS + dx, 0.44, FRONT], ...flat })))
  const head = live(box(0.84, 0.16, 0.5, mid), box(0.1, 0.3, 0.1, post, { pos: [-0.22, 0.21, 0] }), box(0.1, 0.3, 0.1, post, { pos: [0.22, 0.21, 0] }))
  g.add(at(head, PRESS, 0.8, FRONT))
  const gear = live(cyl(0.24, 0.24, 0.09, mid, {}, 20), ...Array.from({ length: 8 }, (_, i) => box(0.08, 0.09, 0.08, mid, { pos: [Math.cos((i * Math.PI) / 4) * 0.26, 0, Math.sin((i * Math.PI) / 4) * 0.26], rot: [0, (-i * Math.PI) / 4, 0] })), bare(cyl(0.07, 0.07, 0.1, blue, flat, 12)))
  g.add(at(gear, PRESS - 0.2, 1.32, FRONT))
  const run = [0, 1, 2, 3].map((i) => {
    const l = lamp(bare(box(0.13, 0.05, 0.01, paint(DIM), { pos: [PRESS - 0.3 + i * 0.2, 1.12, FRONT + 0.486], ...flat })))
    g.add(l)
    return l
  })
  return (t, q) => {
    const on = ease((q - 2.45) / 0.15) * (1 - ease((q - 3.3) / 0.3))
    gear.rotation.y = t * 0.5 + q * 9
    head.position.y = 0.82 - 0.2 * on * pulse(mod(t, 1.4), 0.16, 0.6) * (Math.abs(q - 2.75) < 0.12 ? 0 : 1)
    run.forEach((l, i) => glow(l, ease((q - 2.5 - i * 0.11) / 0.08), GOOD))
  }
}

// publish: the server the finished parcel is handed to, in an open bay at the belt's height
function server(g) {
  const w = 0.98
  const d = 0.78
  g.add(box(w, 0.22, d, body, { pos: [BAY - 0.1, 0.11, FRONT] }))
  g.add(box(w, 0.56, 0.06, dark, { pos: [BAY - 0.1, 0.49, FRONT - d / 2 + 0.03] }))
  g.add(box(0.07, 0.56, d, body, { pos: [BAY - 0.1 - w / 2 + 0.035, 0.49, FRONT] }))
  g.add(rbox(w, 0.98, d, 0.02, body, { pos: [BAY - 0.1, 1.25, FRONT] }))
  const leds = []
  for (let i = 0; i < 4; i++) {
    const y = 0.92 + i * 0.21
    g.add(bare(box(w - 0.14, 0.15, 0.01, dark, { pos: [BAY - 0.1, y, FRONT + d / 2 + 0.004], ...flat })))
    const l = [0, 1, 2].map((k) => {
      const m = lamp(bare(box(0.06, 0.04, 0.012, paint(DIM), { pos: [BAY - 0.44 + k * 0.1, y, FRONT + d / 2 + 0.008], ...flat })))
      g.add(m)
      return m
    })
    leds.push(l)
  }
  for (let i = 1; i < WIRE.length; i++) {
    const [[x0, z0], [x1, z1]] = [WIRE[i - 1], WIRE[i]]
    g.add(bare(box(Math.abs(x1 - x0) + 0.05, 0.014, Math.abs(z1 - z0) + 0.05, blue, { pos: [(x0 + x1) / 2, 0.009, (z0 + z1) / 2], ...flat })))
  }
  return (t, q) => {
    const in_ = ease((q - 3.75) / 0.2)
    leds.forEach((row, i) => row.forEach((l, k) => glow(l, k === 0 ? Math.max(0.25, ease((q - 3.7 - i * 0.07) / 0.08)) : in_ * (0.5 + 0.5 * Math.sin(t * (2.1 + k) + i * 1.7)), k === 0 ? GOOD : LIT)))
  }
}

// live: the page in a browser, words first and then the lab standing up on it, and the
// same page on a laptop and a phone
function page(g) {
  const [x, z] = SCREEN
  g.add(rbox(2.0, 1.32, 0.09, 0.02, body, { pos: [x, 0.86, z] }))
  for (const s of [-0.6, 0.6]) g.add(box(0.09, 0.22, 0.3, post, { pos: [x + s, 0.11, z] }))
  const f = z + 0.05
  const sheet = lamp(bare(box(1.88, 1.04, 0.01, paint(DIM), { pos: [x, 0.77, f], ...flat })))
  g.add(sheet)
  for (const i of [0, 1, 2]) g.add(bare(box(0.06, 0.06, 0.012, i ? post : blue, { pos: [x - 0.86 + i * 0.11, 1.41, f], ...flat })))
  g.add(bare(box(1.1, 0.07, 0.012, pale, { pos: [x + 0.2, 1.41, f], ...flat })))
  const words = [0.5, 0.62, 0.56, 0.36].map((w, i) => {
    const l = live(bare(box(w, i ? 0.045 : 0.085, 0.012, i ? post : dark, { pos: [w / 2, 0, 0], ...flat })))
    g.add(at(l, x - 0.84, 1.12 - i * 0.12 - (i ? 0.03 : 0), f + 0.004))
    return l
  })
  // the lab: a floor and its machines
  const ground = live(box(0.9, 0.03, 0.3, pale, { pos: [0, 0, 0.15], ...flat }))
  g.add(at(ground, x + 0.36, 0.36, f))
  const blocks = [[-0.3, 0.3, 0.12], [-0.08, 0.5, 0.1], [0.14, 0.22, 0.16], [0.33, 0.38, 0.1]].map(([dx, h, dz], i) => {
    const b = live(box(0.15, 1, 0.13, i === 1 ? blue : body, { pos: [0, 0.5, 0], ...flat }))
    g.add(at(b, x + 0.36 + dx, 0.375, f + dz))
    b.userData.h = h
    return b
  })
  // a laptop and a phone, on a low table
  const small = [[-4.62, 2.62, 0.5, 0.32], [-2.5, 3.0, 0.17, 0.32]].map(([sx, sz, w, h]) => {
    g.add(box(w + 0.16, 0.36, 0.36, mid, { pos: [sx, 0.18, sz] }))
    if (w > 0.3) g.add(box(w, 0.025, 0.28, post, { pos: [sx, 0.375, sz + 0.04] }))
    g.add(box(w, h, 0.03, body, { pos: [sx, 0.38 + h / 2, sz - 0.1] }))
    const m = lamp(bare(box(w - 0.05, h - 0.05, 0.01, paint(DIM), { pos: [sx, 0.38 + h / 2, sz - 0.082], ...flat })))
    g.add(m)
    return m
  })
  return (t, q) => {
    const k = (a, b) => ease((q - a) / (b - a))
    glow(sheet, 0.2 + 0.8 * k(4.55, 4.7))
    // nothing is drawn until it has some size: a flat part still shows as a sliver
    const grow = (o, v, axis) => {
      o.visible = v > 0.01
      if (axis) o.scale[axis] = Math.max(0.01, v)
      else o.scale.setScalar(Math.max(0.01, v))
    }
    words.forEach((l, i) => grow(l, k(4.62 + i * 0.04, 4.72 + i * 0.04), 'x'))
    grow(ground, k(4.78, 4.84))
    blocks.forEach((b, i) => grow(b, b.userData.h * k(4.82 + i * 0.03, 4.91 + i * 0.03) * (1 + 0.05 * Math.sin(t * 1.3 + i)), 'y'))
    small.forEach((m, i) => glow(m, 0.2 + 0.8 * k(4.84 + i * 0.06, 4.94 + i * 0.06)))
  }
}

export function createSite() {
  const { scene, room, setNight } = createRoom()
  const ink = (opacity) => new LineBasicMaterial({ color: INK, transparent: true, opacity })
  const fixed = new Group()
  fixed.add(shell(), lights())
  room.add(fixed)
  mergeStatic(fixed, ink(0.6))
  const stage = () => {
    const g = new Group()
    g.position.set(CX, FLOOR_Y, CZ)
    g.scale.setScalar(S)
    room.add(g)
    return g
  }

  const belts = stage()
  lay(belts, MAIN, MAIN.segs.length, { to: [BAY + 0.42, FRONT], gaps: (() => {
    const [a, b] = [MAIN.segs[0].a[0], MAIN.segs[0].b[0]]
    const u = FORK - (a + b) / 2
    return [{ side: 1, from: u - HALF, to: u + HALF }]
  })() })
  lay(belts, LINE, 2)
  belts.add(beltBetween([FORK, OWN - R], [FORK, BACK + HALF], { endA: false, endB: false }))
  mergeStatic(belts, ink(0.7))

  // the six machines, each its own thing to point at and click
  const lives = []
  const entries = [editor, gate, junction, press, server, page].map((make, i) => {
    const root = stage()
    lives.push(make(root))
    const e = { id: `step:${i}`, root, ink: ink(0.7), hover: 0 }
    mergeStatic(root, e.ink)
    root.traverse((o) => o.isMesh && (o.userData.itemId = e.id))
    return e
  })

  const sheet = signSheet()
  const signs = stage()
  const sign = (name, x, z, k) => {
    const s = at(sheet.sign(name), x, 0.12 * k, z)
    s.scale.setScalar(k)
    signs.add(s)
  }
  for (const [name, x, z] of NAMES) sign(name, x, z, 0.8)
  mergeStatic(signs, ink(0.6))
  sheet.draw()
  document.fonts?.load(`600 64px ${FONT}`).then(sheet.draw, () => {})

  // what rides the line: the change (blue all the way), the work already on main, and
  // the parcel the build makes of them
  const goods = stage()
  const change = live(box(0.22, 0.22, 0.22, blue, { pos: [0, 0.11, 0] }))
  const parcel = live(box(0.34, 0.26, 0.3, blue, { pos: [0, 0.13, 0] }), bare(box(0.08, 0.265, 0.306, pale, { pos: [0, 0.131, 0], ...flat })))
  const packet = live(box(0.13, 0.13, 0.13, blue, { pos: [0, 0.065, 0], ...flat }))
  const others = Array.from({ length: 24 }, () => live(box(0.2, 0.2, 0.2, pale, { pos: [0, 0.1, 0] })))
  goods.add(change, parcel, packet, ...others)
  mergeStatic(goods, ink(0.7))

  const local = ([x, z]) => [CX + x * S, CZ + z * S]
  const hand = (o) => createWorker({ hat: true, perch: true, ...o, pos: [local(o.at)[0], FLOOR_Y, local(o.at)[1]] })
  const crew = [
    hand({ role: 'point', at: [-4.85, -0.8], rot: 2.2, hat: false }),
    hand({ role: 'notes', at: [-0.45, -0.45], rot: -2.2 }),
    hand({ role: 'inspect', at: [0.15, -1.75], rot: 1.3 }),
    hand({ role: 'fix', at: [3.15, 2.62], rot: -2.4 }),
    hand({ role: 'inspect', at: [-0.35, 2.55], rot: -2.2 }),
    hand({ role: 'idle', at: [-3.35, 2.95], rot: Math.PI, hat: false }),
    hand({ role: 'idle', at: [-3.95, 3.0], rot: Math.PI - 0.3, hat: false }),
  ]
  for (const w of crew) room.add(w.group)
  const figures = workerMeshes()
  figures.meshes.forEach((m) => scene.add(m))
  scene.updateMatrixWorld(true)
  const inked = createInk(scene)
  const batch = createBatches(scene)

  // the change's place, q steps along: { x, y, z } in the line's own numbers
  const p = { x: 0, y: BELT.h, z: 0, dx: 1, dz: 0, s: 0 }
  function place(q) {
    if (q <= 4) {
      const i = Math.min(3, Math.floor(q))
      p.s = lerp(STOPS[i], STOPS[i + 1], q - i)
      LINE.at(p.s, p)
      p.y = BELT.h
      return
    }
    p.s = LINE.total
    const k = clamp((q - 4.12) / 0.4)
    const L = WIRE.slice(1).map((b, i) => Math.abs(b[0] - WIRE[i][0]) + Math.abs(b[1] - WIRE[i][1]))
    let d = k * (L[0] + L[1])
    const i = d > L[0] ? 1 : 0
    if (i) d -= L[0]
    p.x = lerp(WIRE[i][0], WIRE[i + 1][0], d / L[i])
    p.z = lerp(WIRE[i][1], WIRE[i + 1][1], d / L[i])
    p.y = 0.02
  }

  let q = 0
  let trip = null // { from, to, dur, at }: under way
  let e = 1 // how far through it, eased
  let last = 0
  let step = -1 // the one on show; -1: the whole floor
  const spot = new Vector3()
  const boxes = VIEWS.map(([x0, x1, y, z0, z1]) => {
    const [a, b] = [local([x0, z0]), local([x1, z1])]
    return new Box3(new Vector3(a[0], FLOOR_Y - DROP, a[1]), new Vector3(b[0], FLOOR_Y - DROP + y * S, b[1]))
  })

  return {
    scene,
    entries,
    solo: true, // the lab is out of sight from here (world.js)
    box: new Box3(new Vector3(X0 - T, -DROP, Z0 - T), new Vector3(X1, FLOOR_Y + H - DROP, Z1)),
    focusBox: () => boxes[step] ?? null,
    // go to a step (-1: stand back and see it all). Returns true if the change sets off
    go(i, still) {
      step = i
      const to = Math.max(0, i)
      if (i < 0 || still || to === q) {
        q = to
        trip = null
        e = 1
        return false
      }
      place(q)
      const s0 = p.s
      place(to)
      trip = { from: q, to, at: 0, dur: Math.min(3.6, Math.max(1.8, 1.3 + Math.abs(p.s - s0) * 0.22)) }
      e = 0
      return true
    },
    // for the camera: where the change is, on the lab's coordinates, and how far it has got
    follow() {
      place(q)
      const [x, z] = local([p.x, p.z])
      return { at: spot.set(x, 0, z), k: e }
    },
    // and where it is headed
    stop() {
      place(trip ? trip.to : q)
      const [x, z] = local([p.x, p.z])
      return { x, z }
    },
    update(t, still) {
      const dt = Math.min(0.1, Math.max(0, t - last))
      last = t
      if (trip) {
        trip.at = still ? trip.dur : trip.at + dt
        e = ease(trip.at / trip.dur)
        q = lerp(trip.from, trip.to, e)
        if (trip.at >= trip.dur) {
          q = trip.to
          trip = null
        }
      }
      const at0 = still ? 2.2 : t
      place(q)
      scrollTread(p.s)
      change.visible = p.s <= S_PRESS
      parcel.visible = p.s > S_PRESS && q < 4.14
      packet.visible = q > 4.1 && q < 4.56
      const o = q > 4.1 ? packet : p.s > S_PRESS ? parcel : change
      if (o === parcel && q > 4) parcel.position.set(BAY, BELT.h, FRONT)
      else o.position.set(p.x, p.y, p.z)
      o.rotation.y = Math.atan2(p.dx, p.dz)
      parcel.scale.setScalar(q > 4 ? Math.max(0.001, 1 - ease((q - 4.02) / 0.12)) : 1)
      // the rest of main moves with it, one place kept for it
      const flow = p.s < S_JOIN ? M_JOIN : M_JOIN + p.s - S_JOIN
      others.forEach((b, i) => {
        const n = i - 9
        const s = flow + (n >= 0 ? n + 1 : n) * 0.62
        b.visible = s > 0.15 && s < M_PRESS
        if (!b.visible) return
        const m = MAIN.at(s)
        b.position.set(m.x, BELT.h, m.z)
        b.rotation.y = Math.atan2(m.dx, m.dz)
      })
      for (const f of lives) f(at0, q)
      for (const w of crew) {
        w.state.still = still
        w.update(still ? 0 : t)
        w.group.position.y = FLOOR_Y
      }
      scene.updateMatrixWorld()
      figures.sync()
      inked.sync()
      batch.sync()
    },
    setNight,
  }
}
