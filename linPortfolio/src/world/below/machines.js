// The machines in the projects' basements, one for each step of how a project was built
// (content.js, `builds`). As in the lab, each stands on its plinth and waits: a worker
// loads what came in the box (`load`, where the part goes in), and it makes its one move.
//
// A maker is given its group (y 0 is the plinth's top, x -0.95 to 0.95, z -0.7 to 0.7, the
// front at +z) and d, the way the line runs (1: in from the left). It returns
// { live(s, n, t), load?, w? }: s, seconds since its last part went in (0 to PERIOD); n, how
// many it has had; t, the floor's clock; w, how long until what it made goes out.
import { ACCENT, POP, box, cyl, paint, rbox } from '../kit.js'
import { BAD, DIM, GOOD, LIT, WAIT, at, bare, blue, body, dark, deep, dot, ease, flat, glow, grow, lerp, live, mid, mod, pale, panel, post, pulse } from './parts.js'

export const PERIOD = 8 // a package reaches each step this often: four a truck cycle
const HOLD = PERIOD - 0.15 // what a part did stays up until the next one
const held = (s, from, rise = 0.4) => pulse(s - from, rise, HOLD - from)

/* ---- things more than one project uses ---- */

// a big phone on a stand, as Buddy's and Fortus's are in the lab
function phone(g, x, z, h = 1.45) {
  const w = h * 0.5
  g.add(box(w + 0.2, 0.1, 0.44, mid, { pos: [x, 0.05, z] }))
  g.add(rbox(w, h, 0.1, 0.02, body, { pos: [x, 0.1 + h / 2, z] }))
  const face = panel(g, w - 0.1, h - 0.16, x, 0.1 + h / 2, z + 0.052)
  return { face, x0: x - w / 2 + 0.1, w: w - 0.2, top: h - 0.08, f: z + 0.06 }
}
// a rack of units with a row of lamps on each
function rack(g, x, z, w = 0.8, units = 5) {
  const h = 0.14 + units * 0.26
  g.add(rbox(w, h, 0.72, 0.02, body, { pos: [x, h / 2, z] }))
  return Array.from({ length: units }, (_, i) => {
    const y = 0.2 + i * 0.26
    g.add(bare(box(w - 0.12, 0.19, 0.012, dark, { pos: [x, y, z + 0.362], ...flat })))
    return [0, 1, 2].map((k) => panel(g, 0.07, 0.045, x - w / 2 + 0.15 + k * 0.12, y, z + 0.37))
  })
}
// a store: a stack of drums, with a ring between each that lights as it's written to
function drums(g, x, z, r = 0.52, n = 4) {
  const rings = []
  for (let i = 0; i < n; i++) {
    g.add(cyl(r, r, 0.26, pale, { pos: [x, 0.14 + i * 0.32, z] }, 28))
    const ring = live(bare(cyl(r + 0.008, r + 0.008, 0.055, paint(DIM), { pos: [0, 0, 0], ...flat }, 28)))
    const m = ring.children[0]
    m.material = m.material.clone()
    m.userData.keep = true
    g.add(at(ring, x, 0.3 + i * 0.32, z))
    rings.push(m)
  }
  return rings
}
// a browser window on two feet
function browser(g, w, h, z = -0.1) {
  g.add(rbox(w, h, 0.09, 0.02, body, { pos: [0, 0.2 + h / 2, z] }))
  for (const s of [-1, 1]) g.add(box(0.09, 0.22, 0.3, post, { pos: [s * w * 0.32, 0.11, z] }))
  const f = z + 0.052
  const face = panel(g, w - 0.1, h - 0.24, 0, 0.13 + h / 2, f)
  for (const i of [0, 1, 2]) g.add(bare(box(0.055, 0.055, 0.014, i ? post : blue, { pos: [-w / 2 + 0.12 + i * 0.1, 0.1 + h, f], ...flat })))
  return { face, f: f + 0.008, x0: -w / 2 + 0.14, top: h - 0.02 }
}
// a line of words that writes itself, from its left end
function line(g, w, h, x, y, z, mat = post) {
  const l = live(bare(box(w, h, 0.012, mat, { pos: [w / 2, 0, 0], ...flat })))
  g.add(at(l, x, y, z))
  return l
}
const bar = (g, w, d, x, y, z, mat, h) => {
  const b = live(box(w, 1, d, mat, { pos: [0, 0.5, 0], ...flat }))
  b.userData.h = h
  g.add(at(b, x, y, z))
  return b
}

/* ---- this website ---- */

function change(g) {
  g.add(box(1.5, 0.06, 0.6, mid, { pos: [0, 0.44, -0.05] }))
  for (const s of [-0.66, 0.66]) g.add(box(0.06, 0.42, 0.5, post, { pos: [s, 0.21, -0.05] }))
  g.add(rbox(1.3, 0.86, 0.06, 0.02, body, { pos: [0, 0.98, -0.16] }))
  g.add(box(0.12, 0.1, 0.08, post, { pos: [0, 0.51, -0.17] }))
  g.add(bare(box(1.2, 0.76, 0.012, dark, { pos: [0, 0.98, -0.128], ...flat })))
  g.add(box(0.5, 0.025, 0.16, pale, { pos: [0, 0.485, 0.1], ...flat }))
  const rows = [[0, 0.55], [0.12, 0.62], [0.24, 0.44], [0.24, 0.58], [0.12, 0.34], [0, 0.2]].map(([i, w], k) => line(g, w, 0.045, -0.5 + i, 1.26 - k * 0.11, -0.118, k === 2 || k === 3 ? blue : mid))
  return {
    load: [0, 0.6, 0.12],
    // the two new lines are typed, a few letters at a time
    live: (s) => [2, 3].forEach((k, i) => grow(rows[k], Math.floor(held(s, 0.3 + i * 1.2, 1.1) * 9) / 9, 'x')),
  }
}

function check(g) {
  for (const s of [-1, 1]) g.add(box(0.12, 1.15, 0.8, body, { pos: [s * 0.62, 0.575, 0] }))
  g.add(rbox(1.42, 0.26, 0.86, 0.02, body, { pos: [0, 1.27, 0] }))
  g.add(box(0.9, 0.3, 0.6, mid, { pos: [0, 0.15, 0] }))
  // what's being checked: a scrap of the lab, with a lorry on it
  g.add(box(0.7, 0.03, 0.44, pale, { pos: [0, 0.315, 0], ...flat }))
  g.add(box(0.12, 0.2, 0.12, pale, { pos: [-0.22, 0.43, -0.08], ...flat }))
  g.add(box(0.12, 0.12, 0.12, blue, { pos: [0.2, 0.39, -0.08], ...flat }))
  const truck = live(box(0.13, 0.09, 0.08, body, { pos: [-0.03, 0.045, 0], ...flat }), box(0.05, 0.07, 0.08, post, { pos: [0.065, 0.035, 0], ...flat }))
  g.add(at(truck, 0, 0.33, 0.13))
  const beam = live()
  const sheet = panel(beam, 0.02, 0.7, 0, 0.68, 0)
  sheet.scale.z = 50
  g.add(beam)
  const lamps = [-0.3, 0, 0.3].map((x) => dot(g, 0.075, x, 1.27, 0.435))
  return {
    load: [0, 0.42, 0.2],
    live(s) {
      truck.position.x = lerp(-0.26, 0.26, ease(s / 2.6) * (1 - ease((s - 7) / 0.8)))
      beam.position.x = -0.5 + Math.abs(mod(s / 1.3 + 1, 2) - 1) * 1.0
      beam.visible = s < 2.6
      glow(sheet, 1)
      lamps.forEach((l, i) => glow(l, held(s, 0.7 + i * 0.7, 0.15), GOOD))
    },
  }
}

function merge(g) {
  g.add(box(1.7, 0.42, 1.1, mid, { pos: [0, 0.21, 0] }))
  // main runs straight across the top; the branch comes up to it from the front
  g.add(bare(box(1.6, 0.02, 0.2, deep, { pos: [0, 0.43, -0.25], ...flat })))
  g.add(bare(box(0.9, 0.02, 0.14, deep, { pos: [-0.35, 0.43, 0.28], ...flat })))
  g.add(bare(box(0.14, 0.02, 0.62, deep, { pos: [0.03, 0.43, 0.04], ...flat })))
  const row = Array.from({ length: 7 }, () => live(box(0.15, 0.15, 0.15, pale, { pos: [0, 0.075, 0], ...flat })))
  const own = live(box(0.15, 0.15, 0.15, blue, { pos: [0, 0.075, 0], ...flat }))
  g.add(own, ...row)
  g.add(box(0.06, 0.95, 0.06, post, { pos: [0.62, 0.89, 0.3] }))
  g.add(rbox(0.24, 0.46, 0.14, 0.02, body, { pos: [0.62, 1.4, 0.3] }))
  const wait = dot(g, 0.075, 0.62, 1.51, 0.38)
  const go = dot(g, 0.075, 0.62, 1.29, 0.38)
  return {
    load: [-0.7, 0.6, 0.28],
    w: 4.2,
    live(s) {
      // along the branch, a stop while it's looked over, then into the gap left on main
      const a = ease((s - 0.1) / 0.8)
      const b = ease((s - 2) / 0.7)
      const c = ease((s - 2.9) / 1.5)
      own.position.set(lerp(-0.72, 0.03, a) + c * 0.95, 0.44, lerp(0.28, -0.25, b))
      own.visible = s > 0 && c < 0.8
      row.forEach((r, i) => {
        const k = i - 3 + (i >= 3 ? 1 : 0)
        const x = 0.03 + k * 0.24 + c * 0.95
        const x1 = x > 0.8 ? x - 1.92 : x
        r.position.set(x1, 0.44, -0.25)
        r.visible = Math.abs(x1) < 0.76
      })
      glow(wait, pulse(s - 0.7, 0.15, 1.25), WAIT)
      glow(go, held(s, 1.9, 0.12), GOOD)
    },
  }
}

function build(g) {
  for (const s of [-1, 1]) g.add(box(0.16, 1.02, 0.9, body, { pos: [s * 0.66, 0.51, -0.05] }))
  g.add(rbox(1.56, 0.32, 1, 0.02, body, { pos: [0, 1.17, -0.05] }))
  g.add(bare(box(1.16, 0.96, 0.02, dark, { pos: [0, 0.52, -0.46], ...flat })))
  g.add(box(1.1, 0.26, 0.7, mid, { pos: [0, 0.13, -0.05] }))
  const head = live(box(0.86, 0.16, 0.54, mid), box(0.1, 0.34, 0.1, post, { pos: [-0.24, 0.24, 0] }), box(0.1, 0.34, 0.1, post, { pos: [0.24, 0.24, 0] }))
  g.add(at(head, 0, 0.8, -0.05))
  const loose = [[-0.28, 0.1], [0, -0.12], [0.26, 0.06], [-0.05, 0.12]].map(([x, z], i) => {
    const b = live(box(0.14, 0.14, 0.14, i === 1 ? blue : pale, { pos: [0, 0.07, 0], ...flat }))
    g.add(at(b, x, 0.26, z))
    return b
  })
  const one = live(box(0.42, 0.18, 0.34, blue, { pos: [0, 0.09, 0], ...flat }))
  g.add(at(one, 0, 0.26, 0))
  const gear = live(cyl(0.24, 0.24, 0.09, mid, {}, 20), ...Array.from({ length: 8 }, (_, i) => box(0.08, 0.09, 0.08, mid, { pos: [Math.cos((i * Math.PI) / 4) * 0.26, 0, Math.sin((i * Math.PI) / 4) * 0.26], rot: [0, (-i * Math.PI) / 4, 0] })), bare(cyl(0.07, 0.07, 0.1, blue, flat, 12)))
  g.add(at(gear, 0, 1.38, -0.05))
  const lamps = [-0.3, -0.1, 0.1, 0.3].map((x) => panel(g, 0.13, 0.055, x, 1.17, 0.456))
  return {
    load: [0, 0.5, 0.15],
    w: 3.8,
    live(s, n) {
      gear.rotation.y = (n + ease(s / 3.4)) * Math.PI
      const hit = [0.9, 1.8, 2.7].reduce((m, a) => Math.max(m, pulse(s - a, 0.2, 0.6)), 0)
      head.position.y = 0.82 - 0.24 * hit
      const made = s > 2.95
      loose.forEach((b) => (b.visible = s > 0.1 && !made))
      one.visible = made && s < 3.8
      lamps.forEach((l, i) => glow(l, held(s, 0.5 + i * 0.8, 0.15), GOOD))
    },
  }
}

function publish(g, d) {
  const a = rack(g, -0.42 * d, -0.1)
  const b = rack(g, 0.42 * d, -0.1)
  return {
    load: [-0.42 * d, 0.7, 0.35],
    live(s, n, t) {
      // it is copied across: up one rack, then up the other
      ;[...a, ...b].forEach((row, i) => {
        glow(row[0], held(s, 0.3 + i * 0.22, 0.12), GOOD)
        for (const k of [1, 2]) glow(row[k], 0.25 + 0.6 * pulse(s - 0.3 - i * 0.22, 0.1, 0.9) + 0.15 * Math.sin(t * (2 + k) + i * 1.7))
      })
    },
  }
}

function online(g) {
  const p = browser(g, 1.75, 1.35)
  const words = [0.52, 0.66, 0.6, 0.38].map((w, i) => line(g, w, i ? 0.05 : 0.09, p.x0, 1.18 - i * 0.13 - (i ? 0.03 : 0), p.f, i ? post : dark))
  const ground = live(box(0.84, 0.03, 0.34, pale, { pos: [0, 0, 0.17], ...flat }))
  g.add(at(ground, 0.32, 0.36, p.f))
  const blocks = [[-0.28, 0.28, 0.14], [-0.07, 0.48, 0.12], [0.14, 0.2, 0.2], [0.31, 0.36, 0.12]].map(([x, h, z], i) => bar(g, 0.14, 0.13, 0.32 + x, 0.375, p.f + z, i === 1 ? blue : body, h))
  return {
    load: [-0.4, 0.8, 0.1],
    // the words first, then the lab stands up behind them
    live(s) {
      glow(p.face, 0.25 + 0.75 * held(s, 0.1))
      words.forEach((l, i) => grow(l, held(s, 0.4 + i * 0.18), 'x'))
      grow(ground, held(s, 1.7))
      blocks.forEach((b, i) => grow(b, b.userData.h * held(s, 2 + i * 0.25), 'y'))
    },
  }
}

/* ---- the causal loop editor ---- */

const NODES = [[-0.42, 0.98], [0.06, 1.14], [0.44, 0.74], [-0.1, 0.46]]
function draw(g) {
  g.add(rbox(1.5, 1.12, 0.08, 0.02, body, { pos: [0, 0.82, -0.15] }))
  for (const s of [-0.5, 0.5]) g.add(box(0.07, 0.3, 0.34, post, { pos: [s, 0.15, -0.15] }))
  g.add(bare(box(1.38, 1.0, 0.012, pale, { pos: [0, 0.82, -0.108], ...flat })))
  const links = NODES.map(([x, y], i) => {
    const [x2, y2] = NODES[(i + 1) % 4]
    const l = line(g, Math.hypot(x2 - x, y2 - y), 0.026, x, y, -0.1, dark)
    l.rotation.z = Math.atan2(y2 - y, x2 - x)
    return l
  })
  const nodes = NODES.map(([x, y]) => {
    const n = live(bare(cyl(0.09, 0.09, 0.03, blue, { rot: [Math.PI / 2, 0, 0], ...flat }, 18)))
    g.add(at(n, x, y, -0.085))
    return n
  })
  return {
    load: [-0.3, 0.8, 0],
    w: 4,
    live(s) {
      nodes.forEach((n, i) => grow(n, held(s, 0.2 + i * 0.35, 0.25)))
      links.forEach((l, i) => grow(l, held(s, 1.7 + i * 0.45), 'x'))
    },
  }
}

function findLoops(g) {
  // the same four on a round track. A runner goes round until it's back where it began
  g.add(cyl(0.72, 0.76, 0.22, mid, { pos: [0, 0.11, 0] }, 32))
  g.add(bare(cyl(0.66, 0.66, 0.012, deep, { pos: [0, 0.226, 0], ...flat }, 32)))
  g.add(cyl(0.4, 0.4, 0.06, pale, { pos: [0, 0.25, 0] }, 28))
  const posts = [0, 1, 2, 3].map((i) => {
    const a = (i * Math.PI) / 2
    const p = live(cyl(0.11, 0.11, 0.3, paint(DIM), { ...flat }, 16))
    const m = p.children[0]
    m.material = m.material.clone()
    m.userData.keep = true
    g.add(at(p, Math.cos(a) * 0.53, 0.38, Math.sin(a) * 0.53))
    return m
  })
  const runner = live(box(0.13, 0.13, 0.13, blue, { ...flat }))
  g.add(runner)
  // the verdict, over the middle: reinforcing or balancing, in turn
  g.add(box(0.07, 0.8, 0.07, post, { pos: [0, 0.66, 0] }))
  g.add(rbox(0.6, 0.34, 0.12, 0.02, body, { pos: [0, 1.2, 0] }))
  const r = dot(g, 0.095, -0.14, 1.2, 0.07)
  const b = dot(g, 0.095, 0.14, 1.2, 0.07)
  return {
    load: [-0.35, 0.6, 0.3],
    w: 3.8,
    live(s, n) {
      const a = ease(s / 3) * Math.PI * 2
      runner.position.set(Math.cos(a) * 0.53, 0.62, Math.sin(a) * 0.53)
      runner.rotation.y = -a
      runner.visible = s > 0.05 && s < 3.3
      posts.forEach((p, i) => glow(p, held(s, 0.15 + i * 0.72, 0.2)))
      const odd = mod(n, 2) === 1
      glow(r, odd ? 0 : held(s, 3.1, 0.15), ACCENT)
      glow(b, odd ? held(s, 3.1, 0.15) : 0, POP)
    },
  }
}

function score(g) {
  g.add(box(1.36, 0.18, 1.16, mid, { pos: [0, 0.09, 0] }))
  const bars = []
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 5; j++) {
      const same = i === j // nothing is scored against itself
      const b = bar(g, 0.19, 0.17, (i - 2) * 0.25, 0.18, (j - 2) * 0.215, same ? post : (i * 3 + j) % 7 === 2 ? blue : pale, same ? 0.03 : 0.1 + ((i * 7 + j * 5) % 6) * 0.12)
      b.userData.at = same ? -1 : i + j
      bars.push(b)
    }
  return {
    load: [-0.45, 0.5, 0.3],
    live: (s) => bars.forEach((b) => grow(b, b.userData.h * (b.userData.at < 0 ? 1 : 0.12 + 0.88 * held(s, 0.2 + b.userData.at * 0.28)), 'y')),
  }
}

function classify(g) {
  g.add(rbox(1.5, 1.24, 0.08, 0.02, body, { pos: [0, 0.86, -0.15] }))
  for (const s of [-0.5, 0.5]) g.add(box(0.07, 0.26, 0.34, post, { pos: [s, 0.13, -0.15] }))
  // four quarters: steering, autonomous, ambivalent, measuring
  const quarters = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, y]) => panel(g, 0.63, 0.52, x * 0.335, 0.86 + y * 0.28, -0.105))
  const dots = [[-0.42, 0.36, 0], [0.2, 0.42, 1], [0.5, 0.16, 1], [-0.18, -0.3, 2], [0.38, -0.36, 3], [-0.5, -0.12, 2]].map(([x, y, q]) => {
    const m = live(bare(cyl(0.055, 0.055, 0.03, blue, { rot: [Math.PI / 2, 0, 0], ...flat }, 14)))
    g.add(m)
    return { m, x, y: 0.86 + y, q }
  })
  return {
    load: [-0.3, 0.8, 0],
    live(s) {
      quarters.forEach((q, i) => glow(q, 0.8 * held(s, 1.4 + i * 0.35)))
      // every factor starts in a heap in the middle and finds its own corner
      dots.forEach((o, i) => {
        const k = held(s, 0.5 + i * 0.25, 0.8)
        at(o.m, lerp((i - 2.5) * 0.04, o.x, k), lerp(0.86, o.y, k), -0.085)
      })
    },
  }
}

function exporter(g) {
  g.add(rbox(1.6, 0.94, 0.62, 0.02, body, { pos: [0, 0.47, -0.25] }))
  // JSON, a spreadsheet and a picture, each out of its own slot
  const sheets = [-0.5, 0, 0.5].map((x, i) => {
    g.add(bare(box(0.38, 0.05, 0.012, dark, { pos: [x, 0.62, 0.064], ...flat })))
    g.add(box(0.42, 0.05, 0.4, mid, { pos: [x, 0.27, 0.26] }))
    const p = live(box(0.32, 0.016, 0.3, pale, flat))
    if (i === 0) for (const k of [0, 1, 2]) p.add(bare(box(0.16 - k * 0.03, 0.02, 0.025, dark, { pos: [-0.03 + k * 0.02, 0.002, -0.07 + k * 0.07], ...flat })))
    if (i === 1) for (const a of [-0.07, 0, 0.07]) for (const b of [-0.06, 0.03]) p.add(bare(box(0.055, 0.02, 0.06, a ? mid : blue, { pos: [a, 0.002, b], ...flat })))
    if (i === 2) p.add(bare(box(0.24, 0.02, 0.18, paint(LIT), { pos: [0, 0.001, 0], ...flat })), bare(cyl(0.045, 0.045, 0.024, blue, { pos: [0.05, 0.002, -0.02], ...flat }, 12)))
    g.add(p)
    return p
  })
  const lamps = [-0.5, 0, 0.5].map((x) => dot(g, 0.055, x, 0.8, 0.064))
  return {
    load: [-0.5, 1.0, -0.1],
    live: (s) =>
      sheets.forEach((p, i) => {
        const a = 0.4 + i * 1.1
        const k = ease((s - a) / 0.7)
        const f = ease((s - a - 0.7) / 0.3)
        p.position.set(lamps[i].position.x, lerp(0.62, 0.305, f), lerp(-0.1, 0.27, k))
        p.visible = s > a && s < HOLD
        glow(lamps[i], held(s, a, 0.15), GOOD)
      }),
  }
}

/* ---- Buddy ---- */

function comment(g) {
  const p = phone(g, -0.1, -0.1)
  // the forum's posts, and the parent's own words under them
  for (let i = 0; i < 3; i++) g.add(bare(box(p.w, 0.17, 0.012, pale, { pos: [-0.1, p.top - 0.14 - i * 0.22, p.f], ...flat })))
  const own = live(bare(box(p.w, 0.3, 0.014, blue, { pos: [0, 0, 0], ...flat })))
  g.add(at(own, -0.1, 0.42, p.f))
  const words = [0.4, 0.32].map((w, i) => line(g, w, 0.045, p.x0 + 0.05, 0.48 - i * 0.1, p.f + 0.008, pale))
  // the bubble that sets off with it
  const bubble = live(box(0.4, 0.26, 0.05, pale, flat), bare(box(0.26, 0.03, 0.056, blue, { pos: [0, 0.04, 0], ...flat })), bare(box(0.18, 0.03, 0.056, blue, { pos: [-0.04, -0.04, 0], ...flat })))
  g.add(bubble)
  return {
    load: [-0.1, 0.8, 0.1],
    live(s) {
      glow(p.face, 0.25 + 0.75 * held(s, 0.1))
      grow(own, held(s, 0.3))
      words.forEach((l, i) => grow(l, held(s, 0.8 + i * 0.6, 0.5), 'x'))
      const k = ease((s - 2.1) / 0.9)
      at(bubble, lerp(-0.1, 0.62, k), 0.5 + Math.sin(k * Math.PI) * 0.4 + k * 0.4, 0.06)
      grow(bubble, pulse(s - 2.1, 0.25, 1.5))
    },
  }
}

function api(g) {
  g.add(rbox(1.5, 1.0, 0.8, 0.02, body, { pos: [0, 0.5, -0.1] }))
  // one hatch for every request, with a lamp for each kind of thing behind it
  g.add(bare(box(0.62, 0.34, 0.012, dark, { pos: [0, 0.4, 0.306], ...flat })))
  g.add(box(0.72, 0.05, 0.26, mid, { pos: [0, 0.2, 0.42] }))
  const doors = [-0.54, -0.27, 0, 0.27, 0.54].map((x) => panel(g, 0.2, 0.1, x, 0.8, 0.306))
  const pkt = live(box(0.16, 0.16, 0.16, blue, { pos: [0, 0.08, 0], ...flat }))
  g.add(pkt)
  // and out along a pipe on the roof
  g.add(box(1.3, 0.05, 0.16, mid, { pos: [0, 1.03, -0.1] }))
  const out = live(box(0.14, 0.14, 0.14, blue, { pos: [0, 0.07, 0], ...flat }))
  g.add(out)
  return {
    load: [0, 0.4, 0.45],
    live(s, n) {
      pkt.position.set(0, 0.225, lerp(0.42, 0.2, ease((s - 0.3) / 0.6)))
      pkt.visible = s > 0 && s < 0.9
      const pick = 3 // comments: the fourth of its tables
      doors.forEach((m, i) => glow(m, Math.max(i === pick ? held(s, 1.8, 0.15) : 0, 0.8 * pulse(s - 0.8 - i * 0.18, 0.1, 0.3)), i === pick && s > 1.7 ? GOOD : LIT))
      out.position.set(lerp(-0.55, 0.6, ease((s - 2) / 1.1)), 1.055, -0.1)
      out.visible = s > 2 && s < 3.15
    },
  }
}

function store(g) {
  const rings = drums(g, 0, -0.05, 0.6)
  const disc = live(cyl(0.3, 0.3, 0.06, blue, flat, 24))
  g.add(disc)
  return {
    load: [0, 1.6, 0],
    live(s) {
      const k = ease((s - 0.1) / 0.8)
      at(disc, 0, lerp(1.75, 1.24, k), -0.05)
      disc.visible = s > 0 && k < 1
      rings.forEach((r, i) => glow(r, 0.25 * held(s, 0.8 + (3 - i) * 0.2) + 0.75 * pulse(s - 0.8 - (3 - i) * 0.2, 0.15, 1.4)))
    },
  }
}

function wordCloud(g) {
  // the school's screen, under its canopy as in the lab
  g.add(box(0.8, 0.1, 0.5, mid, { pos: [0, 0.05, -0.1] }))
  for (const s of [-0.3, 0.3]) g.add(box(0.09, 0.4, 0.09, post, { pos: [s, 0.28, -0.15] }))
  g.add(rbox(1.6, 1.06, 0.1, 0.02, body, { pos: [0, 0.96, -0.12] }))
  g.add(box(1.74, 0.05, 0.42, mid, { pos: [0, 1.53, -0.02] }))
  const face = panel(g, 1.48, 0.94, 0, 0.96, -0.065)
  // the more a word was used, the bigger it is: the bigger ones come up first
  const words = [[0, 0.98, 0.66, 0.15, blue], [-0.36, 1.2, 0.46, 0.1, dark], [0.4, 0.74, 0.5, 0.1, dark], [0.42, 1.2, 0.34, 0.08, post], [-0.4, 0.74, 0.36, 0.08, post], [-0.52, 0.97, 0.24, 0.06, dark], [0.52, 0.99, 0.24, 0.06, post], [0, 1.32, 0.26, 0.05, post], [0.02, 0.6, 0.3, 0.05, dark]].map(([x, y, w, h, m]) => {
    const l = live(bare(box(w, h, 0.012, m, flat)))
    g.add(at(l, x, y, -0.054))
    return l
  })
  return {
    load: [-0.3, 0.9, 0.05],
    live(s) {
      glow(face, 0.25 + 0.75 * held(s, 0.1))
      words.forEach((l, i) => grow(l, held(s, 0.5 + i * 0.2, 0.35)))
    },
  }
}

/* ---- Fit-Quest ---- */

function workout(g, d) {
  const p = phone(g, 0.3 * d, -0.12, 1.4)
  const rows = [0, 1, 2, 3].map((i) => {
    g.add(bare(box(p.w, 0.13, 0.012, pale, { pos: [0.3 * d, 1.2 - i * 0.2, p.f], ...flat })))
    return panel(g, 0.07, 0.07, 0.3 * d + p.w / 2 - 0.08, 1.2 - i * 0.2, p.f + 0.008)
  })
  const save = panel(g, p.w, 0.13, 0.3 * d, 0.32, p.f)
  // a dumbbell on a low bench, lifted once for each set
  g.add(box(0.62, 0.22, 0.5, mid, { pos: [-0.5 * d, 0.11, 0.1] }))
  const bell = live(box(0.36, 0.045, 0.045, post, flat), ...[-0.17, 0.17].map((x) => cyl(0.12, 0.12, 0.1, dark, { pos: [x, 0, 0], rot: [0, 0, Math.PI / 2] }, 8)))
  g.add(bell)
  return {
    load: [-0.5 * d, 0.5, 0.2],
    live(s) {
      glow(p.face, 0.25 + 0.75 * held(s, 0.1))
      at(bell, -0.5 * d, 0.34 + 0.42 * [0.2, 0.9, 1.6].reduce((m, a) => m + pulse(s - a, 0.3, 0.62), 0), 0.1)
      rows.forEach((r, i) => glow(r, i < 3 ? held(s, 0.8 + i * 0.7, 0.12) : 0, GOOD))
      glow(save, held(s, 2.6, 0.15), ACCENT)
    },
  }
}

function ec2(g) {
  const units = rack(g, 0, -0.1, 0.96, 5)
  // who is on it: several phones and screens at once, wired in along the front
  const users = [[-0.74, 0.42, 0.14, 0.24], [-0.74, -0.16, 0.26, 0.2], [0.74, 0.42, 0.14, 0.24], [0.74, -0.16, 0.26, 0.2]].map(([x, z, w, h]) => {
    g.add(box(0.3, 0.2, 0.26, mid, { pos: [x, 0.1, z] }))
    g.add(box(w, h, 0.03, body, { pos: [x, 0.2 + h / 2, z] }))
    g.add(bare(box(0.34, 0.012, 0.035, deep, { pos: [x * 0.72, 0.006, z], ...flat })))
    return panel(g, w - 0.04, h - 0.04, x, 0.2 + h / 2, z + 0.02)
  })
  return {
    load: [-0.2, 0.8, 0.35],
    live(s, n, t) {
      units.forEach((row, i) => {
        glow(row[0], held(s, 0.2 + i * 0.25, 0.12), GOOD)
        for (const k of [1, 2]) glow(row[k], 0.25 + 0.6 * pulse(s - 0.2 - i * 0.25, 0.1, 1) + 0.15 * Math.sin(t * (2 + k) + i * 1.7))
      })
      users.forEach((m, i) => glow(m, 0.25 + 0.75 * held(s, 1.6 + i * 0.3)))
    },
  }
}

function records(g, d) {
  const rings = drums(g, 0.3 * d, -0.05, 0.52)
  // three drawers of cards: workouts, exercises and routines
  g.add(rbox(0.6, 1.1, 0.6, 0.02, body, { pos: [-0.56 * d, 0.55, -0.1] }))
  const drawers = [0.86, 0.54, 0.22].map((y) => {
    const o = live(box(0.5, 0.26, 0.4, mid, { pos: [0, 0, 0], ...flat }), bare(box(0.14, 0.035, 0.03, dark, { pos: [0, 0.02, 0.21], ...flat })))
    g.add(at(o, -0.56 * d, y, 0.02))
    return o
  })
  return {
    load: [-0.56 * d, 1.1, 0.25],
    live(s) {
      drawers.forEach((o, i) => (o.position.z = 0.02 + 0.2 * pulse(s - 0.2 - i * 0.6, 0.25, 0.75)))
      rings.forEach((r, i) => glow(r, 0.25 * held(s, 1.4 + i * 0.2) + 0.75 * pulse(s - 1.4 - i * 0.2, 0.15, 1.3)))
    },
  }
}

function stats(g) {
  const p = browser(g, 1.75, 1.35)
  // the week's sessions, and the routines beside them
  const bars = [0.2, 0.34, 0.28, 0.46, 0.4, 0.6].map((h, i) => bar(g, 0.1, 0.03, -0.62 + i * 0.15, 0.42, p.f, i === 5 ? blue : pale, h))
  const rows = [0.44, 0.36, 0.44, 0.3].map((w, i) => line(g, w, 0.07, 0.34, 1.1 - i * 0.17, p.f, i ? post : dark))
  return {
    load: [-0.4, 0.8, 0.1],
    live(s) {
      glow(p.face, 0.25 + 0.75 * held(s, 0.1))
      bars.forEach((b, i) => grow(b, b.userData.h * (i < 5 ? 0.6 + 0.4 * held(s, 0.4 + i * 0.15) : held(s, 1.4, 0.7)), 'y'))
      rows.forEach((l, i) => grow(l, held(s, 0.5 + i * 0.2), 'x'))
    },
  }
}

/* ---- Blockchain Buster ---- */

function dataset(g) {
  // a web of transactions over a hopper; the coloured few are the illicit ones
  g.add(cyl(0.62, 0.3, 0.42, mid, { pos: [0, 0.75, 0], rot: [0, Math.PI / 4, 0] }, 4))
  g.add(box(0.5, 0.54, 0.5, body, { pos: [0, 0.27, 0] }))
  const N = [[-0.5, 1.3, -0.2], [-0.16, 1.52, 0], [0.24, 1.36, 0.18], [0.54, 1.56, -0.1], [-0.4, 1.66, 0.2], [0.1, 1.74, -0.24]]
  const E = [[0, 1], [1, 2], [2, 3], [1, 4], [4, 5], [5, 3], [1, 5]]
  const web = live()
  for (const [a, b] of E) {
    const [x, y, z] = N[a]
    const [x2, y2, z2] = N[b]
    const l = Math.hypot(x2 - x, y2 - y, z2 - z)
    const m = bare(box(l, 0.018, 0.018, dark, { pos: [(x + x2) / 2, (y + y2) / 2, (z + z2) / 2], ...flat }))
    m.rotation.set(0, Math.atan2(-(z2 - z), x2 - x), Math.asin((y2 - y) / l), 'YZX')
    web.add(m)
  }
  N.forEach(([x, y, z], i) => web.add(box(0.13, 0.13, 0.13, i === 3 ? paint(BAD) : pale, { pos: [x, y, z], ...flat })))
  g.add(web)
  const drops = [0, 1, 2, 3, 4].map((i) => {
    const b = live(box(0.1, 0.1, 0.1, i === 3 ? paint(BAD) : pale, flat))
    g.add(b)
    return b
  })
  return {
    load: [-0.2, 0.95, 0.2],
    live(s, n) {
      web.rotation.y = (n + ease(s / 3)) * (Math.PI / 2)
      drops.forEach((b, i) => {
        const k = clampK((s - 0.4 - i * 0.4) / 0.6)
        b.position.set((i - 2) * 0.09 * (1 - k), lerp(1.4, 0.85, k * k), 0)
        b.visible = k > 0 && k < 1
      })
    },
  }
}
const clampK = (x) => Math.min(1, Math.max(0, x))

function split(g) {
  // ten in a row: eight go to the training bin, two are kept back behind glass
  g.add(box(1.7, 0.3, 0.5, mid, { pos: [0, 0.15, -0.35] }))
  const bins = [[-0.36, 0.9, body], [0.62, 0.5, body]].map(([x, w, m]) => g.add(box(w, 0.2, 0.56, m, { pos: [x, 0.1, 0.32] })))
  bins.forEach(() => {})
  g.add(bare(box(0.8, 0.01, 0.46, deep, { pos: [-0.36, 0.205, 0.32], ...flat })), bare(box(0.4, 0.01, 0.46, paint(LIT), { pos: [0.62, 0.205, 0.32], ...flat })))
  const fence = live(box(0.04, 0.62, 1.2, blue, { pos: [0, 0.31, 0], ...flat }))
  g.add(at(fence, 0.24, 0.2, 0))
  const blocks = Array.from({ length: 10 }, (_, i) => {
    const b = live(box(0.13, 0.13, 0.13, i >= 8 ? blue : pale, { pos: [0, 0.065, 0], ...flat }))
    g.add(b)
    return b
  })
  return {
    load: [-0.5, 0.6, -0.1],
    live(s) {
      fence.position.y = 0.2 + 0.5 * (1 - held(s, 0.7))
      blocks.forEach((b, i) => {
        const from = [-0.7 + i * 0.155, 0.3, -0.35]
        const to = i < 8 ? [-0.66 + (i % 4) * 0.2, 0.21, 0.2 + Math.floor(i / 4) * 0.22] : [0.52 + (i - 8) * 0.2, 0.21, 0.32]
        const k = held(s, 1.2 + i * 0.12, 0.6)
        b.position.set(lerp(from[0], to[0], k), lerp(from[1], to[1], k) + Math.sin(k * Math.PI) * 0.3, lerp(from[2], to[2], k))
        b.visible = s > 0.05
      })
    },
  }
}

function balance(g) {
  // a pair of scales: the few illicit ones, and more made to match half the licit pile
  g.add(cyl(0.34, 0.42, 0.12, mid, { pos: [0, 0.06, -0.1] }, 24))
  g.add(box(0.1, 1.05, 0.1, post, { pos: [0, 0.6, -0.1] }))
  const beam = live(box(1.44, 0.06, 0.08, body, flat), bare(cyl(0.07, 0.07, 0.1, blue, { rot: [Math.PI / 2, 0, 0], ...flat }, 14)))
  g.add(at(beam, 0, 1.12, -0.1))
  const pans = [-1, 1].map((side) => {
    const p = live(cyl(0.34, 0.3, 0.05, mid, flat, 24))
    for (const x of [-0.22, 0.22]) p.add(box(0.02, 0.5, 0.02, post, { pos: [x, 0.27, 0], ...flat }))
    g.add(p)
    return { p, side }
  })
  const cube = (m) => live(box(0.12, 0.12, 0.12, m, { pos: [0, 0.06, 0], ...flat }))
  const spot = (i) => [((i % 3) - 1) * 0.15, 0.025 + Math.floor(i / 6) * 0.125, (Math.floor(i / 3) % 2) * 0.15 - 0.075]
  const licit = Array.from({ length: 12 }, () => cube(pale))
  const bad = Array.from({ length: 6 }, () => cube(paint(BAD)))
  licit.forEach((b, i) => pans[0].p.add(at(b, ...spot(i))))
  bad.forEach((b, i) => pans[1].p.add(at(b, ...spot(i))))
  return {
    load: [0.55, 1.0, 0],
    live(s) {
      const k = held(s, 0.5, 2.2)
      const tip = 0.26 - 0.18 * k
      beam.rotation.z = tip
      pans.forEach(({ p, side }) => p.position.set(side * 0.66 * Math.cos(tip), 0.62 + side * 0.66 * Math.sin(tip), -0.1))
      bad.forEach((b, i) => grow(b, i ? held(s, 0.4 + i * 0.4, 0.3) : 1))
    },
  }
}

function train(g) {
  g.add(box(1.7, 0.24, 0.9, mid, { pos: [0, 0.12, -0.05] }))
  // three models learning side by side: they swing about, then settle
  const cols = [[-0.55, 0.62], [0, 0.86], [0.55, 1.16]].map(([x, h], i) => {
    g.add(box(0.42, 0.03, 0.42, body, { pos: [x, 0.255, -0.1], ...flat }))
    return bar(g, 0.32, 0.32, x, 0.27, -0.1, i === 2 ? blue : pale, h)
  })
  const lamps = [-0.55, 0, 0.55].map((x) => dot(g, 0.06, x, 0.12, 0.41))
  return {
    load: [0, 0.6, 0.3],
    w: 4,
    live(s) {
      const e = Math.exp(-Math.max(0, s) / 1.1) * ease(s / 0.2)
      cols.forEach((c, i) => grow(c, c.userData.h * (1 - 0.55 * e * Math.abs(Math.cos(s * 3 + i))), 'y'))
      lamps.forEach((l, i) => glow(l, held(s, 2.4 + i * 0.4, 0.15), i === 2 ? GOOD : LIT))
    },
  }
}

function test(g) {
  // a hundred illicit transactions it had never been trained on: 92 are caught
  g.add(rbox(1.5, 1.5, 0.1, 0.02, body, { pos: [0, 0.9, -0.2] }))
  for (const s of [-0.5, 0.5]) g.add(box(0.08, 0.2, 0.36, post, { pos: [s, 0.1, -0.2] }))
  const missed = new Set([13, 27, 34, 48, 56, 71, 79, 95])
  const rows = Array.from({ length: 10 }, (_, r) => {
    const row = live()
    for (let c = 0; c < 10; c++) {
      const x = -0.61 + c * 0.1355
      if (missed.has(r * 10 + c)) g.add(bare(box(0.1, 0.1, 0.012, paint(DIM), { pos: [x, 1.51 - r * 0.1355, -0.145], ...flat })))
      else row.add(bare(box(0.1, 0.1, 0.012, paint(BAD), { pos: [x, 0, 0], ...flat })))
      g.add(bare(box(0.1, 0.1, 0.008, paint(DIM), { pos: [x, 1.51 - r * 0.1355, -0.147], ...flat })))
    }
    g.add(at(row, 0, 1.51 - r * 0.1355, -0.142))
    return row
  })
  const scan = live(bare(box(1.42, 0.03, 0.03, blue, flat)))
  g.add(scan)
  return {
    load: [-0.3, 0.9, 0],
    live(s) {
      const k = ease((s - 0.3) / 2.6)
      at(scan, 0, lerp(1.6, 0.2, k), -0.12)
      scan.visible = s > 0.1 && k < 1
      rows.forEach((r, i) => (r.visible = s > 0 && s < HOLD && lerp(1.6, 0.2, k) < 1.47 - i * 0.1355))
    },
  }
}

// by entry (content.js, `builds`), in the order of its steps. `part`: what comes in each box
export const machines = {
  'how-site': [change, check, merge, build, publish, online],
  'how-thesis': [draw, findLoops, score, classify, exporter],
  'how-buddy': [comment, api, store, wordCloud],
  'how-fitquest': [workout, ec2, records, stats],
  'how-blockchain': [dataset, split, balance, train, test],
}
