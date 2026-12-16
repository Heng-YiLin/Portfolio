// One builder per object in the world. Each returns:
//   group:   the object, built around its own origin (y = 0 is the plinth top)
//   size:    [width, depth] footprint, for the plinth
//   workers: worker configs (see workers.js), in the same local space
//   live:    optional (t) => void for moving parts, which are marked userData.live
// Ids match `items` in src/content.js.
import { BoxGeometry, CircleGeometry, Color, DoubleSide, Group, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry } from 'three'
import { ACCENT, CSS, FONT, MONO, box, clay, cyl, mesh, paint, rbox, sphere, textTexture } from './kit.js'

const screenMat = (tex) => paint(0xffffff, { map: tex })

/* ------------------------------------------------------------ helpers */

function ladder(height, { width = 0.22, lean = 0.22 } = {}) {
  const g = new Group()
  const m = clay(0x8a929c)
  for (const s of [-1, 1]) g.add(box(0.025, height, 0.025, m, { pos: [(s * width) / 2, height / 2, 0] }))
  for (let y = 0.12; y < height; y += 0.14) g.add(box(width, 0.018, 0.018, m, { pos: [0, y, 0] }))
  g.rotation.x = -lean
  return g
}

function crate(color = 0xc9b48f, s = 0.2) {
  return rbox(s, s * 0.75, s * 0.8, 0.01, clay(color), { pos: [0, s * 0.375, 0] })
}

/* ------------------------------------------------------------- henry */

function codeScreen() {
  return textTexture(256, 160, (ctx, w, h) => {
    ctx.fillStyle = CSS.ink
    ctx.fillRect(0, 0, w, h)
    const rows = [
      [0, 60, CSS.accentSoft],
      [12, 120, '#8fa3bf'],
      [12, 90, '#8fa3bf'],
      [24, 140, '#e5e9ee'],
      [24, 70, CSS.accentSoft],
      [12, 40, '#8fa3bf'],
      [0, 20, '#8fa3bf'],
      [0, 100, CSS.accentSoft],
      [12, 130, '#e5e9ee'],
    ]
    rows.forEach(([x, len, c], i) => {
      ctx.fillStyle = c
      ctx.fillRect(16 + x, 14 + i * 15, len, 6)
    })
    ctx.fillStyle = CSS.accent
    ctx.fillRect(16 + 136, 14 + 8 * 15, 4, 8) // cursor
  })
}

function henry() {
  // built at worker scale, then the whole set is scaled up so Henry stands out
  const g = new Group()
  const wood = clay(0xb9a48a)
  const dark = clay(0x3a4048)
  // desk
  g.add(box(0.56, 0.02, 0.26, wood, { pos: [0, 0.15, 0] }))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.02, 0.14, 0.02, dark, { pos: [sx * 0.26, 0.07, sz * 0.11] }))
  // monitor
  g.add(box(0.03, 0.05, 0.03, dark, { pos: [0, 0.185, -0.07] }))
  g.add(box(0.24, 0.15, 0.012, dark, { pos: [0, 0.28, -0.075] }))
  g.add(mesh(new PlaneGeometry(0.225, 0.135), screenMat(codeScreen()), { pos: [0, 0.28, -0.068], shadow: false }))
  // keyboard, mug, lamp, books
  g.add(box(0.15, 0.008, 0.05, clay(0x50565e), { pos: [-0.01, 0.164, 0.06] }))
  g.add(cyl(0.018, 0.016, 0.04, paint(ACCENT), { pos: [0.2, 0.18, 0.04] }, 14))
  g.add(cyl(0.025, 0.03, 0.01, dark, { pos: [-0.22, 0.165, -0.06] }, 12))
  g.add(box(0.008, 0.11, 0.008, dark, { pos: [-0.22, 0.22, -0.06], rot: [0, 0, 0.2] }))
  g.add(cyl(0.012, 0.035, 0.04, paint(0xf2f4f7), { pos: [-0.2, 0.285, -0.04], rot: [0.5, 0, -0.6] }, 14))
  g.add(box(0.09, 0.02, 0.06, clay(0x6b7a99), { pos: [0.19, 0.17, -0.07], rot: [0, 0.2, 0] }))
  g.add(box(0.08, 0.018, 0.055, clay(0x9a8a70), { pos: [0.19, 0.189, -0.07], rot: [0, -0.1, 0] }))
  // chair
  g.add(box(0.13, 0.015, 0.12, dark, { pos: [0, 0.075, 0.19] }))
  g.add(box(0.13, 0.13, 0.015, dark, { pos: [0, 0.15, 0.25], rot: [-0.1, 0, 0] }))
  g.add(cyl(0.01, 0.01, 0.07, dark, { pos: [0, 0.035, 0.19] }, 8))
  g.add(cyl(0.06, 0.06, 0.008, dark, { pos: [0, 0.004, 0.19] }, 5))
  // rug
  const rug = cyl(0.42, 0.42, 0.006, paint(0xdde3ea), { pos: [0, 0.003, 0.05], shadow: false }, 40)
  g.add(rug)
  const S = 2.2
  g.scale.setScalar(S)
  return {
    group: g,
    size: [1.6, 1.4],
    scale: S,
    workers: [{ role: 'type', henry: true, pos: [0, 0.015, 0.18], rot: Math.PI }],
  }
}

/* ---------------------------------------------------------------- work */

function boardCards() {
  return textTexture(512, 340, (ctx, w, h) => {
    ctx.fillStyle = '#d8c9ad'
    ctx.fillRect(0, 0, w, h)
    const cards = [
      [30, 30, 'Fortus', 'Full Stack React Dev', true],
      [270, 40, 'Just Keep It Fresh', 'Detailer, team lead', false],
      [40, 190, 'UQ', 'B.Eng (Software) Hons', false],
      [280, 190, 'UQ', 'Student Staff Partner', false],
    ]
    for (const [x, y, t, s, hot] of cards) {
      ctx.fillStyle = hot ? '#e7edfb' : CSS.surface
      ctx.fillRect(x, y, 200, 110)
      ctx.fillStyle = hot ? CSS.accent : CSS.ink
      ctx.font = `600 26px ${FONT}`
      ctx.fillText(t, x + 16, y + 44)
      ctx.fillStyle = CSS.muted
      ctx.font = `400 19px ${FONT}`
      ctx.fillText(s, x + 16, y + 78)
      ctx.fillStyle = CSS.accent
      ctx.beginPath()
      ctx.arc(x + 100, y + 8, 7, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

function work() {
  const g = new Group()
  const frame = clay(0x6f7780)
  for (const s of [-1, 1]) g.add(box(0.04, 0.95, 0.04, frame, { pos: [s * 0.5, 0.475, 0] }))
  g.add(box(1.04, 0.66, 0.04, frame, { pos: [0, 0.6, 0] }))
  g.add(mesh(new PlaneGeometry(0.98, 0.62), screenMat(boardCards()), { pos: [0, 0.6, 0.022], shadow: false }))
  // filing cabinet
  const cab = new Group()
  cab.add(box(0.36, 0.62, 0.42, clay(0x8c949e), { pos: [0, 0.31, 0] }))
  for (let i = 0; i < 3; i++) cab.add(box(0.1, 0.02, 0.02, clay(0x3a4048), { pos: [0, 0.14 + i * 0.19, 0.22] }))
  cab.position.set(0.85, 0, 0.1)
  g.add(cab)
  return {
    group: g,
    size: [2.1, 1.0],
    workers: [
      { role: 'hammer', pos: [-0.18, 0, 0.22], rot: Math.PI },
      { role: 'point', pos: [0.3, 0, 0.45], rot: Math.PI * 0.9 },
    ],
  }
}

/* -------------------------------------------------------------- thesis */

function cldBoard() {
  return textTexture(1024, 640, (ctx, w, h) => {
    ctx.fillStyle = CSS.surface
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = CSS.line + '0.07)'
    ctx.lineWidth = 1
    for (let x = 0; x < w; x += 32) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    for (let y = 0; y < h; y += 32) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
    const nodes = {
      a: [250, 150, 'Workload'],
      b: [770, 150, 'Stress'],
      c: [770, 470, 'Productivity'],
      d: [250, 470, 'Backlog'],
      e: [512, 320, 'Hiring'],
    }
    const arrow = (p, q, bend, sign, colour = CSS.ink) => {
      const mx = (p[0] + q[0]) / 2 + bend[0]
      const my = (p[1] + q[1]) / 2 + bend[1]
      ctx.strokeStyle = colour
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(p[0], p[1])
      ctx.quadraticCurveTo(mx, my, q[0], q[1])
      ctx.stroke()
      const ang = Math.atan2(q[1] - my, q[0] - mx)
      ctx.fillStyle = colour
      ctx.beginPath()
      ctx.moveTo(q[0], q[1])
      ctx.lineTo(q[0] - 26 * Math.cos(ang - 0.4), q[1] - 26 * Math.sin(ang - 0.4))
      ctx.lineTo(q[0] - 26 * Math.cos(ang + 0.4), q[1] - 26 * Math.sin(ang + 0.4))
      ctx.fill()
      ctx.fillStyle = CSS.accent
      ctx.font = `700 40px ${MONO}`
      ctx.fillText(sign, mx - 12 + bend[0] * 0.25, my + 14 + bend[1] * 0.25)
    }
    const { a, b, c, d, e } = nodes
    arrow([a[0] + 110, a[1]], [b[0] - 100, b[1]], [0, -70], '+')
    arrow([b[0], b[1] + 40], [c[0], c[1] - 40], [90, 0], '−')
    arrow([c[0] - 130, c[1]], [d[0] + 110, d[1]], [0, 70], '−')
    arrow([d[0], d[1] - 40], [a[0], a[1] + 40], [-90, 0], '+')
    arrow([d[0] + 80, d[1] - 40], [e[0] - 50, e[1] + 30], [0, 0], '+', CSS.muted)
    arrow([e[0] + 40, e[1] + 30], [c[0] - 90, c[1] - 40], [0, 0], '+', CSS.muted)
    for (const [x, y, label] of Object.values(nodes)) {
      ctx.font = `500 34px ${MONO}`
      const tw = ctx.measureText(label).width + 44
      ctx.fillStyle = CSS.surface
      ctx.fillRect(x - tw / 2, y - 36, tw, 72)
      ctx.strokeStyle = CSS.ink
      ctx.lineWidth = 3
      ctx.strokeRect(x - tw / 2, y - 36, tw, 72)
      ctx.fillStyle = CSS.ink
      ctx.textAlign = 'center'
      ctx.fillText(label, x, y + 12)
      ctx.textAlign = 'left'
    }
    ctx.font = `700 46px ${MONO}`
    ctx.fillStyle = CSS.ink
    ctx.fillText('B', 500, 195)
  })
}

function thesis() {
  const g = new Group()
  const frame = clay(0x5d656e)
  const W = 2.6
  const Hb = 1.62
  for (const s of [-1, 1]) {
    g.add(box(0.06, Hb + 0.3, 0.06, frame, { pos: [s * (W / 2 + 0.03), (Hb + 0.3) / 2, 0] }))
    g.add(box(0.06, 0.04, 0.6, frame, { pos: [s * (W / 2 + 0.03), 0.02, 0] }))
  }
  g.add(box(W + 0.12, Hb + 0.06, 0.05, frame, { pos: [0, 0.3 + Hb / 2, 0] }))
  g.add(mesh(new PlaneGeometry(W, Hb), screenMat(cldBoard()), { pos: [0, 0.3 + Hb / 2, 0.027], shadow: false }))
  const l = ladder(1.2)
  l.position.set(-0.75, 0, 0.36)
  g.add(l)
  // marker tray
  g.add(box(1.2, 0.03, 0.08, frame, { pos: [0.4, 0.3, 0.06] }))
  g.add(cyl(0.018, 0.018, 0.14, paint(ACCENT), { pos: [0.3, 0.33, 0.07], rot: [0, 0, Math.PI / 2] }, 8))
  return {
    group: g,
    size: [3.0, 1.3],
    workers: [
      { role: 'climb', pos: [-0.75, 0.2, 0.4], rot: Math.PI, climb: { from: 0.05, to: 0.65 } },
      { role: 'point', pos: [0.55, 0, 0.55], rot: Math.PI * 1.05 },
      { role: 'carry', pos: [0, 0, 0.75], path: [[-1.1, 0.8], [1.2, 0.8]] },
      { role: 'hammer', pos: [0.95, 0, 0.25], rot: Math.PI },
    ],
  }
}

/* -------------------------------------------------------------- fortus */

function appScreen() {
  return textTexture(400, 800, (ctx, w, h) => {
    ctx.fillStyle = CSS.surface
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = CSS.ink
    ctx.font = `600 36px ${FONT}`
    ctx.fillText('Weight', 36, 90)
    ctx.fillStyle = CSS.muted
    ctx.font = `400 22px ${FONT}`
    ctx.fillText('Last 12 weeks', 36, 124)
    // line chart
    ctx.strokeStyle = CSS.accent
    ctx.lineWidth = 6
    ctx.beginPath()
    const pts = [82, 80, 81, 78, 79, 76, 75, 76, 73, 72, 72, 70]
    pts.forEach((v, i) => {
      const x = 40 + i * 29
      const y = 180 + (v - 68) * 14
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
    })
    ctx.stroke()
    ctx.fillStyle = CSS.line + '0.12)'
    ctx.fillRect(36, 380, w - 72, 2)
    // bars
    ctx.fillStyle = CSS.ink
    ctx.font = `600 28px ${FONT}`
    ctx.fillText('Sessions', 36, 450)
    ;[3, 5, 4, 6, 5, 7].forEach((v, i) => {
      ctx.fillStyle = i === 5 ? CSS.accent : CSS.accentSoft
      ctx.fillRect(44 + i * 54, 640 - v * 22, 36, v * 22)
    })
    // routine rows
    ctx.fillStyle = CSS.ink
    ctx.fillRect(36, 690, w - 72, 70)
    ctx.fillStyle = '#fff'
    ctx.font = `600 26px ${FONT}`
    ctx.fillText('Start routine', 60, 735)
  })
}

function bug() {
  const g = new Group()
  const shell = paint(0x2f6b3a)
  const b = sphere(0.09, shell, { pos: [0, 0.07, 0] }, 12)
  b.scale.set(1, 0.6, 1.3)
  g.add(b)
  g.add(sphere(0.045, paint(0x1d2a20), { pos: [0, 0.07, 0.12] }, 10))
  for (const s of [-1, 1]) for (const z of [-0.06, 0, 0.06]) g.add(box(0.12, 0.012, 0.012, paint(0x1d2a20), { pos: [s * 0.08, 0.03, z], rot: [0, 0, s * 0.5] }))
  return g
}

function fortus() {
  const g = new Group()
  const W = 1.05
  const Hp = 2.05
  const shell = clay(0x30353c)
  g.add(rbox(W, Hp, 0.14, 0.12, shell, { pos: [0, Hp / 2 + 0.06, 0] }))
  g.add(mesh(new PlaneGeometry(W - 0.1, Hp - 0.16), screenMat(appScreen()), { pos: [0, Hp / 2 + 0.06, 0.072], shadow: false }))
  // stand
  g.add(box(0.7, 0.06, 0.5, clay(0x8c949e), { pos: [0, 0.03, 0.05] }))
  // scissor lift beside the phone
  const lift = new Group()
  const m = clay(0x7a828c)
  lift.add(box(0.42, 0.06, 0.32, m, { pos: [0, 0.03, 0] }))
  for (let i = 0; i < 3; i++) {
    for (const s of [-1, 1]) lift.add(box(0.48, 0.025, 0.025, m, { pos: [0, 0.15 + i * 0.22, s * 0.15], rot: [0, 0, i % 2 ? 0.45 : -0.45] }))
  }
  lift.add(box(0.44, 0.04, 0.34, m, { pos: [0, 0.72, 0] }))
  lift.add(box(0.44, 0.12, 0.015, m, { pos: [0, 0.8, -0.16] }))
  lift.position.set(0.82, 0, 0.18)
  g.add(lift)
  const b = bug()
  b.position.set(-0.55, 0, 0.6)
  b.rotation.y = 0.8
  g.add(b)
  return {
    group: g,
    size: [2.2, 1.4],
    workers: [
      { role: 'hammer', pos: [0.78, 0.74, 0.1], rot: -Math.PI / 2 },
      { role: 'hammer', pos: [-0.35, 0, 0.75], rot: Math.PI * 0.75, speed: 1.4 },
      { role: 'carry', pos: [0, 0, 0.8], path: [[-0.9, 0.95], [0.9, 0.95]] },
    ],
  }
}

/* ---------------------------------------------------------- blockchain */

function coinFace() {
  return textTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#c9b06a'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#8f7a3e'
    ctx.lineWidth = 14
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, 210, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#7b6731'
    ctx.font = `700 260px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('₿', w / 2, h / 2 + 10)
  })
}

function blockchain() {
  const g = new Group()
  const R = 0.82
  // coin on edge, turning slowly on its rollers
  const coin = new Group()
  coin.userData.live = true
  const faceMat = paint(0xffffff, { map: coinFace() })
  const rim = paint(0xb39a55)
  const c = cyl(R, R, 0.16, rim, { rot: [Math.PI / 2, 0, 0] }, 40)
  coin.add(c)
  for (const s of [-1, 1]) {
    const face = mesh(new CircleGeometry(R * 0.97, 40), faceMat, { pos: [0, 0, s * 0.081], rot: [0, s < 0 ? Math.PI : 0, 0], shadow: false })
    face.userData.noEdges = true
    coin.add(face)
  }
  coin.position.set(0, R + 0.16, 0)
  g.add(coin)
  // cradle
  const m = clay(0x6d757e)
  for (const s of [-1, 1]) g.add(box(0.28, 0.2, 0.42, m, { pos: [s * 0.45, 0.1, 0] }))
  // scanner arch with a moving scan beam
  const arch = clay(0x8c949e)
  for (const s of [-1, 1]) g.add(box(0.1, 2.0, 0.14, arch, { pos: [s * 1.05, 1.0, 0] }))
  g.add(box(2.24, 0.12, 0.18, arch, { pos: [0, 2.04, 0] }))
  const beam = new Group()
  beam.userData.live = true
  const plane = mesh(new PlaneGeometry(0.03, 1.9), new MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.65, side: DoubleSide }), { pos: [0, 1.0, 0.12], shadow: false })
  plane.userData.noEdges = true
  beam.add(plane)
  beam.add(box(0.12, 0.08, 0.2, paint(ACCENT), { pos: [0, 1.96, 0] }))
  g.add(beam)
  // conveyor of crates in front, flagged ones in blue
  const belt = new Group()
  belt.add(box(2.4, 0.12, 0.34, clay(0x3a4048), { pos: [0, 0.06, 0] }))
  const crates = new Group()
  crates.userData.live = true
  const flags = [false, true, false, false, true, false, false]
  flags.forEach((f, i) => {
    const k = crate(f ? 0x1f4fd1 : 0xc9b48f, 0.2)
    if (f) k.material = paint(0x5b7fe0)
    k.position.set(-1.1 + i * 0.36, 0.12, 0)
    crates.add(k)
  })
  belt.add(crates)
  belt.position.set(0, 0, 0.75)
  g.add(belt)
  const wrap = (x) => ((((x + 1.2) % 2.4) + 2.4) % 2.4) - 1.2
  return {
    group: g,
    size: [2.8, 1.8],
    workers: [
      { role: 'point', pos: [1.35, 0, 0.35], rot: -Math.PI / 2 },
      { role: 'carry', pos: [0, 0, 1.2], path: [[-1.2, 1.2], [1.3, 1.2]] },
      { role: 'idle', pos: [-1.35, 0, 0.5], rot: Math.PI / 2 },
    ],
    live(t) {
      coin.rotation.z = -t * 0.35 // rolling slowly on its cradle
      beam.position.x = Math.sin(t * 0.9) * 0.9
      crates.children.forEach((k, i) => {
        k.position.x = wrap(-1.1 + i * 0.36 + t * 0.18)
      })
    },
  }
}

/* ------------------------------------------------------------- homelab */

function homelab() {
  const g = new Group()
  const frame = clay(0x2f343b)
  const W = 0.95
  const Hr = 2.0
  const D = 0.75
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.05, Hr, 0.05, frame, { pos: [sx * (W / 2 - 0.025), Hr / 2, sz * (D / 2 - 0.025)] }))
  g.add(box(W, 0.05, D, frame, { pos: [0, Hr, 0] }))
  g.add(box(W, 0.06, D, frame, { pos: [0, 0.03, 0] }))
  const units = [0.18, 0.28, 0.18, 0.12, 0.28, 0.18, 0.12]
  let y = 0.12
  const spots = []
  units.forEach((h, i) => {
    g.add(rbox(W - 0.1, h - 0.03, D - 0.08, 0.01, clay(i % 2 ? 0x4b525a : 0x3b4148), { pos: [0, y + h / 2, 0] }))
    const n = h > 0.2 ? 6 : 4
    for (let p = 0; p < n; p++) spots.push([-W / 2 + 0.12 + p * 0.06, y + h / 2])
    y += h + 0.04
  })
  const leds = new InstancedMesh(new BoxGeometry(0.03, 0.03, 0.01), new MeshBasicMaterial({ toneMapped: false }), spots.length)
  leds.userData.live = true
  const m4 = new Matrix4()
  const base = new Color(ACCENT)
  const off = new Color(0x2a3038)
  const phases = spots.map(() => [Math.random() * 10, 1 + Math.random() * 4])
  spots.forEach(([x, yy], i) => {
    leds.setMatrixAt(i, m4.makeTranslation(x, yy, D / 2 - 0.035))
    leds.setColorAt(i, base)
  })
  g.add(leds)
  // cable down to a patch box on the floor
  g.add(box(0.3, 0.16, 0.24, clay(0x5d656e), { pos: [0.75, 0.08, 0.35] }))
  g.add(cyl(0.015, 0.015, 0.8, paint(0x1b4f8a), { pos: [0.6, 0.4, 0.38], rot: [0, 0, 0.55] }, 8))
  const l = ladder(1.5, { lean: 0.15 })
  l.position.set(-0.68, 0, 0.45)
  l.rotation.y = 0.5
  g.add(l)
  const tmp = new Color()
  return {
    group: g,
    size: [1.9, 1.5],
    workers: [
      { role: 'climb', pos: [-0.72, 0.1, 0.52], rot: Math.PI + 0.5, climb: { from: 0.05, to: 0.8 } },
      { role: 'type', pos: [0.75, 0.16, 0.6], rot: Math.PI },
    ],
    live(t) {
      phases.forEach(([ph, rate], i) => {
        leds.setColorAt(i, tmp.copy(Math.sin(t * rate + ph) > -0.2 ? base : off))
      })
      leds.instanceColor.needsUpdate = true
    },
  }
}

/* ------------------------------------------------------------- printer */

function printer() {
  const g = new Group()
  const m = clay(0x3b4148)
  const light = clay(0x9aa2ab)
  const W = 1.5
  const D = 1.3
  const Hp = 1.7
  g.add(box(W, 0.32, D, m, { pos: [0, 0.16, 0] }))
  g.add(box(0.5, 0.18, 0.02, paint(0x9fb6ef), { pos: [0.35, 0.18, D / 2 + 0.01] })) // display
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.07, Hp, 0.07, m, { pos: [sx * (W / 2 - 0.04), 0.32 + Hp / 2, sz * (D / 2 - 0.04)] }))
  for (const sz of [-1, 1]) g.add(box(W, 0.07, 0.07, m, { pos: [0, 0.32 + Hp, sz * (D / 2 - 0.04)] }))
  for (const sx of [-1, 1]) g.add(box(0.07, 0.07, D, m, { pos: [sx * (W / 2 - 0.04), 0.32 + Hp, 0] }))
  g.add(box(W - 0.3, 0.04, D - 0.3, light, { pos: [0, 0.4, 0] })) // bed
  // gantry: beam moves in z, head moves in x
  const gantry = new Group()
  gantry.userData.live = true
  gantry.add(box(W - 0.1, 0.06, 0.08, light, { pos: [0, 0, 0] }))
  const head = new Group()
  head.add(box(0.18, 0.18, 0.16, paint(ACCENT), { pos: [0, -0.04, 0] }))
  head.add(cyl(0.01, 0.025, 0.08, m, { pos: [0, -0.17, 0] }, 8))
  gantry.add(head)
  gantry.position.y = 1.05
  g.add(gantry)
  // the print: a vase that grows, then starts again
  const print = new Group()
  print.userData.live = true
  const vase = cyl(0.2, 0.28, 0.5, paint(0x7f9ce8), { pos: [0, 0.25, 0] }, 20)
  print.add(vase)
  print.position.set(0, 0.42, 0)
  g.add(print)
  // spool on the side
  const spool = new Group()
  spool.add(cyl(0.22, 0.22, 0.04, m, { pos: [0, 0, -0.07], rot: [Math.PI / 2, 0, 0] }, 24))
  spool.add(cyl(0.22, 0.22, 0.04, m, { pos: [0, 0, 0.07], rot: [Math.PI / 2, 0, 0] }, 24))
  spool.add(cyl(0.17, 0.17, 0.12, paint(0x7f9ce8), { rot: [Math.PI / 2, 0, 0] }, 24))
  spool.position.set(W / 2 + 0.05, 1.4, 0)
  spool.rotation.y = Math.PI / 2
  g.add(spool)
  return {
    group: g,
    size: [2.2, 1.9],
    workers: [
      { role: 'point', pos: [-0.35, 0, D / 2 + 0.3], rot: Math.PI },
      { role: 'carry', pos: [0, 0, 1.2], path: [[-0.9, 1.15], [0.95, 1.15]] },
      { role: 'idle', pos: [0.95, 0, 0.55], rot: -Math.PI / 2 },
    ],
    live(t) {
      const c = (t % 24) / 24
      gantry.position.y = 0.5 + 0.5 * c + 0.05
      head.position.x = Math.sin(t * 2.3) * 0.26
      gantry.position.z = Math.cos(t * 2.3) * 0.26
      print.scale.set(1, Math.max(0.02, c), 1)
    },
  }
}

/* ------------------------------------------------------------- digicam */

function digicam() {
  const g = new Group()
  const body = clay(0xc9ccd1)
  const dark = clay(0x2a2e33)
  const W = 1.8
  const Hc = 1.05
  const D = 0.5
  g.add(rbox(W, Hc, D, 0.12, body, { pos: [0, Hc / 2, 0] }))
  g.add(cyl(0.36, 0.38, 0.14, body, { pos: [0.2, Hc / 2, D / 2 + 0.07], rot: [Math.PI / 2, 0, 0] }, 36))
  g.add(cyl(0.28, 0.28, 0.16, dark, { pos: [0.2, Hc / 2, D / 2 + 0.09], rot: [Math.PI / 2, 0, 0] }, 36))
  g.add(cyl(0.16, 0.16, 0.02, paint(0x3e5aa8), { pos: [0.2, Hc / 2, D / 2 + 0.17], rot: [Math.PI / 2, 0, 0] }, 28))
  g.add(box(0.34, 0.14, 0.03, paint(0xf3f5f8), { pos: [-0.55, Hc - 0.18, D / 2 + 0.01] })) // flash
  g.add(cyl(0.07, 0.07, 0.06, paint(ACCENT), { pos: [0.6, Hc + 0.03, 0] }, 18)) // shutter
  g.add(box(0.22, 0.03, 0.12, dark, { pos: [0.25, Hc + 0.015, 0] }))
  g.add(box(0.05, 0.55, 0.05, dark, { pos: [-W / 2 - 0.02, 0.3, 0.1], rot: [0, 0, 0.35] })) // strap
  return {
    group: g,
    size: [2.3, 1.4],
    workers: [
      { role: 'hammer', pos: [0.6, Hc, -0.05], rot: Math.PI * 0.9, speed: 0.7 },
      { role: 'point', pos: [-0.25, 0, D / 2 + 0.45], rot: Math.PI * 0.85 },
      { role: 'walk', pos: [0, 0, 1], path: [[-0.9, 0.95], [0.9, 0.95]] },
    ],
  }
}

/* -------------------------------------------------------------- lifting */

function lifting() {
  const g = new Group()
  const iron = clay(0x2f343b)
  const chrome = clay(0xc8ccd2)
  const r = 0.38
  g.add(cyl(0.07, 0.07, 2.2, chrome, { pos: [0, r, 0], rot: [0, 0, Math.PI / 2] }, 16))
  for (const s of [-1, 1]) {
    g.add(cyl(r, r, 0.42, iron, { pos: [s * 0.82, r, 0], rot: [0, 0, Math.PI / 2] }, 6))
    g.add(cyl(0.12, 0.12, 0.46, chrome, { pos: [s * 0.82, r, 0], rot: [0, 0, Math.PI / 2] }, 12))
  }
  return {
    group: g,
    size: [2.5, 1.2],
    workers: [
      { role: 'push', pos: [0, 0, 0], path: [[-1.0, 0.55], [-0.2, 0.55]], rot: 0 },
      { role: 'lift', pos: [0.4, 0, 0.6], rot: Math.PI * 0.85 },
      { role: 'idle', pos: [0.82, 0.76, 0], rot: Math.PI * 0.8 },
    ],
  }
}

/* -------------------------------------------------------------- console */

function controller() {
  const g = new Group()
  const shell = clay(0xb8bcc2)
  const dark = clay(0x3b4148)
  g.add(rbox(0.6, 0.11, 0.3, 0.05, shell, { pos: [0, 0.07, 0] }))
  for (const s of [-1, 1]) g.add(rbox(0.16, 0.12, 0.34, 0.06, shell, { pos: [s * 0.26, 0.06, 0.1], rot: [0, s * 0.25, 0] }))
  const cols = [0x34a36b, 0xd65c5c, 0x5b7fe0, 0xd9a43a]
  ;[[0, -0.05], [0.05, 0], [-0.05, 0], [0, 0.05]].forEach(([dx, dz], i) =>
    g.add(cyl(0.022, 0.022, 0.02, paint(cols[i]), { pos: [0.18 + dx, 0.135, -0.02 + dz] }, 10)),
  )
  g.add(box(0.11, 0.02, 0.035, dark, { pos: [-0.18, 0.135, -0.02] }))
  g.add(box(0.035, 0.02, 0.11, dark, { pos: [-0.18, 0.135, -0.02] }))
  return g
}

function consoleBox() {
  const g = new Group()
  const shell = clay(0xb8bcc2)
  const dark = clay(0x5d656e)
  const W = 1.75
  const Hc = 0.42
  const D = 1.35
  g.add(rbox(W, Hc, D, 0.05, shell, { pos: [0, Hc / 2, 0] }))
  g.add(cyl(0.5, 0.5, 0.04, clay(0xa9aeb5), { pos: [-0.2, Hc + 0.01, -0.05] }, 40)) // lid
  g.add(cyl(0.06, 0.06, 0.03, dark, { pos: [-0.2, Hc + 0.04, -0.05] }, 16))
  for (let i = 0; i < 3; i++) g.add(cyl(0.06, 0.06, 0.04, dark, { pos: [0.45 + i * 0.17, Hc + 0.015, 0.35] }, 16))
  g.add(box(0.5, 0.06, 0.02, dark, { pos: [-0.3, 0.2, D / 2 + 0.01] }))
  // a disc leaning on the side, being pushed along
  const disc = cyl(0.36, 0.36, 0.02, paint(0xdfe4ea), { pos: [W / 2 + 0.25, 0.37, 0.2], rot: [0, 0, Math.PI / 2 - 0.15] }, 36)
  g.add(disc)
  g.add(cyl(0.06, 0.06, 0.025, clay(0x8a929c), { pos: [W / 2 + 0.25, 0.37, 0.2], rot: [0, 0, Math.PI / 2 - 0.15] }, 16))
  const pad = controller()
  pad.scale.setScalar(1.25)
  pad.position.set(-0.2, 0, D / 2 + 0.55)
  pad.rotation.y = -0.15
  g.add(pad)
  g.add(cyl(0.012, 0.012, 0.6, dark, { pos: [-0.2, 0.03, D / 2 + 0.22], rot: [Math.PI / 2, 0, 0] }, 6))
  return {
    group: g,
    size: [2.5, 2.2],
    workers: [
      { role: 'sit', pos: [-0.2, 0.16, D / 2 + 0.58], rot: Math.PI },
      { role: 'push', pos: [0, 0, 0], path: [[W / 2 + 0.35, -0.35], [W / 2 + 0.35, 0.0]] },
      { role: 'idle', pos: [0.3, Hc, 0.05], rot: Math.PI * 0.75 },
    ],
  }
}

export const builders = {
  henry,
  work,
  thesis,
  fortus,
  blockchain,
  homelab,
  printer,
  digicam,
  lifting,
  console: consoleBox,
}

// Where each object stands in the world (x, z). The camera looks from +x +z.
export const layout = {
  henry: [0, 0.2],
  work: [2.3, 0.4],
  thesis: [-3.6, -3.4],
  fortus: [0.1, -3.6],
  blockchain: [3.8, -3.3],
  homelab: [-4.9, 0.4],
  printer: [5.0, 0.6],
  digicam: [-3.3, 4.0],
  lifting: [0.3, 4.2],
  console: [3.9, 4.1],
}

