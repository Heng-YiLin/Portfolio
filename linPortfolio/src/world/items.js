// One builder per object in the world. Each returns:
//   group:   the object, built around its own origin (y = 0 is the plinth top)
//   size:    [width, depth] footprint, for the plinth
//   workers: worker configs (see workers.js), in the same local space
//   live:    optional (t) => void for moving parts, which are marked userData.live
// Ids match `items` in src/content.js.
import { BoxGeometry, BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, RingGeometry, TubeGeometry, Vector3 } from 'three'
import { BAY, KIT, L, LAUNCH_EVERY, bench, comms, launchPose, mq28, radar, setGear, setLights, smallRack, strobeAt } from './airfield.js'
import { ACCENT, CSS, FONT, LAMP as LIT, MONO, box, clay, cyl, mesh, paint, rbox, sphere, textTexture } from './kit.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SHAPES, createPrint, flies, printedDrone, printedFlight, printedGeometry, T_SPIN } from './printshapes.js'

const screenMat = (tex) => paint(0xffffff, { map: tex })
// a screen that is lit from behind: night.js keeps it at full strength in the dark
const litScreen = (tex) => {
  const m = screenMat(tex)
  m.userData.screen = true
  return m
}

// Machines answer their deliveries: `ld` is { since, n } from factory.loads, the
// seconds since the latest part went in and how many have. cue() is a slow
// ease-in-out that starts `start` s after the part goes in; pulse() goes out and
// back. Before the first part, since is Infinity and every move rests at its end.
const cue = (ld, start, dur) => {
  const x = (ld.since - start) / dur
  return x <= 0 ? 0 : x >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * x)
}
// 0 at rest, 1 while a timed run is going, easing in and out over 0.4 s
const smoothRun = (ld, start, dur) => cue(ld, start, 0.4) * (1 - cue(ld, start + dur - 0.4, 0.4))
const smooth = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
const pulse = (ld, start, up, hold, down) => cue(ld, start, up) * (1 - cue(ld, start + up + hold, down))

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

function pinboard() {
  return textTexture(256, 200, (ctx, w, h) => {
    ctx.fillStyle = '#c9cfd8'
    ctx.fillRect(0, 0, w, h)
    const notes = [
      [18, 18, 96, 70, CSS.surface],
      [130, 26, 100, 56, '#e7edfb'],
      [26, 110, 80, 70, '#e5e9ee'],
      [124, 100, 110, 82, CSS.surface],
    ]
    for (const [x, y, nw, nh, c] of notes) {
      ctx.fillStyle = c
      ctx.fillRect(x, y, nw, nh)
      ctx.fillStyle = CSS.line + '0.35)'
      for (let r = 0; r < 3; r++) ctx.fillRect(x + 10, y + 16 + r * 14, nw - 24 - r * 10, 4)
      ctx.fillStyle = CSS.accent
      ctx.beginPath()
      ctx.arc(x + nw / 2, y + 5, 4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = CSS.ink
    ctx.font = `600 17px ${FONT}`
    ctx.fillText('Henry Lin', 134, 140)
    ctx.fillStyle = CSS.muted
    ctx.font = `400 12px ${FONT}`
    ctx.fillText('Software engineer', 134, 160)
  })
}

// Henry's cubicle, the main office in the middle of the floor. Built at worker
// scale, then scaled up so Henry and his office read as the centre of the world.
// Cut away like a model: partitions on the back and left only.
function henry() {
  const g = new Group()
  const fabric = clay(0x9aa4b0)
  const post = clay(0x5d656e)
  const dark = clay(0x3a4048)
  const top = clay(0xd5dbe1)
  const drawer = clay(0x9aa4b0)
  const FW = 1.36
  const FD = 1.18
  const PH = 0.33 // partition height
  g.add(box(FW, 0.02, FD, clay(0xe9ecf0), { pos: [0, 0.01, 0], shadow: false }))
  // partitions: panels between posts, a rail along the top
  const wall = (x0, z0, x1, z1, n) => {
    const len = Math.hypot(x1 - x0, z1 - z0)
    const wg = new Group()
    for (let i = 0; i < n; i++) wg.add(box(len / n - 0.02, PH - 0.03, 0.022, fabric, { pos: [-len / 2 + (len / n) * (i + 0.5), 0.02 + (PH - 0.03) / 2, 0] }))
    for (let i = 0; i <= n; i++) wg.add(box(0.024, PH, 0.032, post, { pos: [-len / 2 + (len / n) * i, 0.02 + PH / 2, 0] }))
    wg.add(box(len + 0.024, 0.014, 0.036, post, { pos: [0, 0.02 + PH, 0] }))
    wg.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2)
    wg.rotation.y = Math.atan2(-(z1 - z0), x1 - x0)
    g.add(wg)
  }
  const bz = -FD / 2 + 0.02
  const lx = -FW / 2 + 0.02
  wall(lx, bz, FW / 2 - 0.02, bz, 3)
  wall(lx, bz, lx, FD / 2 - 0.2, 2)
  wall(FW / 2 - 0.02, bz, FW / 2 - 0.02, bz + 0.42, 1)
  // pinboard on the left partition, facing in
  g.add(mesh(new PlaneGeometry(0.36, 0.17), screenMat(pinboard()), { pos: [lx + 0.014, 0.25, -0.16], rot: [0, Math.PI / 2, 0], shadow: false }))
  // L-shaped desk
  const DH = 0.15
  const mainW = 1.12
  const mainX = lx + 0.02 + mainW / 2
  g.add(box(mainW, 0.014, 0.27, top, { pos: [mainX, DH, bz + 0.16] }))
  g.add(box(0.27, 0.014, 0.55, top, { pos: [lx + 0.155, DH, bz + 0.295 + 0.27] }))
  g.add(box(mainW - 0.02, 0.1, 0.01, post, { pos: [mainX, DH - 0.06, bz + 0.035] })) // modesty panel
  const pedestal = (x, z) => {
    g.add(box(0.2, DH - 0.01, 0.24, clay(0x7f8a98), { pos: [x, (DH - 0.01) / 2 + 0.02, z] }))
    for (let i = 0; i < 3; i++) g.add(box(0.18, 0.034, 0.008, drawer, { pos: [x, 0.04 + i * 0.042, z + 0.122] }))
  }
  pedestal(mainX + mainW / 2 - 0.12, bz + 0.16)
  pedestal(lx + 0.155, bz + 0.72)
  // leg at the free corner of the return
  g.add(box(0.02, DH - 0.01, 0.02, post, { pos: [lx + 0.27, DH / 2, bz + 0.55] }))
  // monitor, keyboard, phone, mug, lamp
  const mx = 0.02
  g.add(box(0.03, 0.05, 0.03, dark, { pos: [mx, DH + 0.03, bz + 0.09] }))
  g.add(box(0.1, 0.008, 0.06, dark, { pos: [mx, DH + 0.011, bz + 0.09] }))
  g.add(box(0.28, 0.17, 0.014, dark, { pos: [mx, DH + 0.14, bz + 0.09] }))
  g.add(mesh(new PlaneGeometry(0.262, 0.152), litScreen(codeScreen()), { pos: [mx, DH + 0.14, bz + 0.098], shadow: false }))
  g.add(box(0.16, 0.008, 0.05, clay(0x50565e), { pos: [mx, DH + 0.011, bz + 0.23] }))
  g.add(box(0.03, 0.008, 0.04, clay(0x50565e), { pos: [mx + 0.13, DH + 0.011, bz + 0.23] }))
  g.add(box(0.08, 0.03, 0.06, dark, { pos: [mx + 0.34, DH + 0.02, bz + 0.12], rot: [0, -0.3, 0] }))
  g.add(cyl(0.018, 0.016, 0.04, clay(0xf2f4f7), { pos: [mx + 0.24, DH + 0.027, bz + 0.22] }, 14))
  g.add(cyl(0.025, 0.03, 0.01, dark, { pos: [mx - 0.3, DH + 0.012, bz + 0.07] }, 12))
  g.add(box(0.008, 0.11, 0.008, dark, { pos: [mx - 0.3, DH + 0.065, bz + 0.07], rot: [0, 0, 0.2] }))
  const shade = cyl(0.012, 0.035, 0.04, paint(LIT), { pos: [mx - 0.28, DH + 0.13, bz + 0.09], rot: [0.5, 0, -0.6] }, 14) // lit at night (night.js)
  shade.userData.noEdges = true
  g.add(shade)
  // binders along the return, spines out
  const spine = [clay(0x3a4048), clay(0x6b7a99), clay(0x3a4048), clay(0x9aa4b0), clay(0x3a4048), clay(0x6b7a99)]
  spine.forEach((m, i) => g.add(box(0.11, 0.11, 0.022, m, { pos: [lx + 0.08, DH + 0.062, bz + 0.38 + i * 0.026] })))
  g.add(box(0.12, 0.02, 0.09, clay(0x9a8a70), { pos: [lx + 0.12, DH + 0.017, bz + 0.6], rot: [0, 0.25, 0] }))
  // a plant in the free corner
  g.add(cyl(0.05, 0.04, 0.09, clay(0x8c949e), { pos: [FW / 2 - 0.1, 0.065, bz + 0.12] }, 14))
  const leaf = paint(0x8fae97)
  for (const [x, y, z, r] of [[0, 0.16, 0, 0.06], [0.03, 0.21, 0.02, 0.045], [-0.03, 0.2, -0.02, 0.05]]) g.add(sphere(r, leaf, { pos: [FW / 2 - 0.1 + x, y, bz + 0.12 + z] }, 10))
  // a bin and a filing tray on the floor
  g.add(cyl(0.035, 0.03, 0.07, clay(0x5d656e), { pos: [lx + 0.36, 0.055, bz + 0.3] }, 12))
  // swivel chair: Henry turns in it, so it moves as one
  const chair = new Group()
  chair.userData.live = true
  chair.position.set(mx, 0.02, bz + 0.42)
  const seat = clay(0x3a4048)
  chair.add(box(0.13, 0.018, 0.12, seat, { pos: [0, 0.075, 0] }))
  chair.add(box(0.12, 0.12, 0.016, seat, { pos: [0, 0.16, 0.065], rot: [-0.12, 0, 0] }))
  chair.add(cyl(0.01, 0.01, 0.07, dark, { pos: [0, 0.035, 0] }, 8))
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    chair.add(box(0.07, 0.008, 0.012, dark, { pos: [Math.cos(a) * 0.035, 0.006, Math.sin(a) * 0.035], rot: [0, -a, 0] }))
  }
  g.add(chair)
  const S = 2.1
  g.scale.setScalar(S)
  return {
    group: g,
    size: [FW * S + 0.12, FD * S + 0.12],
    scale: S,
    deck: [FW * S, FD * S, 0.02 * S], // the office carpet, raised on the plinth: people walk on it
    workers: [{ role: 'type', pos: [0, 0.015, -0.005], rot: Math.PI, parent: chair }],
    // turned round to whoever drops by, his hands leave the keys
    before(t, still, wks) {
      const c = (t % 16) / 16
      if (wks[0]) wks[0].state.rest = still ? 0 : c > 0.7 && c < 0.92 ? smooth(0, 0.35, Math.sin(((c - 0.7) / 0.22) * Math.PI)) : 0
    },
    live(t) {
      // mostly at the keyboard; now and then he turns round to the room
      const c = (t % 16) / 16
      const turn = c > 0.7 && c < 0.92 ? Math.sin(((c - 0.7) / 0.22) * Math.PI) : 0
      chair.rotation.y = Math.sin(t * 0.6) * 0.06 - turn * 1.35 // round to whoever drops by (commons.js)
    },
  }
}

/* ---------------------------------------------------------------- work */

function boardCards() {
  return textTexture(512, 340, (ctx, w, h) => {
    ctx.fillStyle = '#d8c9ad'
    ctx.fillRect(0, 0, w, h)
    // five cards in two columns, pinned a little unevenly; the newest job is the
    // highlighted one. Text shrinks to fit its card.
    const W = 226
    const H = 92
    const cards = [
      [22, 16, 'Boeing Australia', 'Graduate Software Engineer', true],
      [264, 26, 'UQ', 'B.Eng (Software) Hons', false],
      [22, 124, 'Fortus', 'Full Stack React Dev', false],
      [264, 134, 'UQ', 'Student Staff Partner', false],
      [22, 232, 'Just Keep It Fresh', 'Detailer, team lead', false],
    ]
    const fit = (text, weight, size, room = W - 28) => {
      for (; size > 12; size--) {
        ctx.font = `${weight} ${size}px ${FONT}`
        if (ctx.measureText(text).width <= room) break
      }
    }
    for (const [x, y, t, s, hot] of cards) {
      ctx.fillStyle = hot ? '#e7edfb' : CSS.surface
      ctx.fillRect(x, y, W, H)
      ctx.fillStyle = hot ? CSS.accent : CSS.ink
      fit(t, 600, 24, W - 48) // the title keeps clear of the pin
      ctx.fillText(t, x + 14, y + 40)
      ctx.fillStyle = CSS.muted
      fit(s, 400, 18)
      ctx.fillText(s, x + 14, y + 70)
      ctx.fillStyle = CSS.accent
      ctx.beginPath()
      ctx.arc(x + W - 16, y + 14, 7, 0, Math.PI * 2) // the pin, in the corner clear of the text
      ctx.fill()
    }
  })
}

function work() {
  const g = new Group()
  // a bold frame so the board holds its own beside the printer: painted deep grey
  // (clay() would lift it to the floor's pale tone), a wide border round the
  // cards, a cap rail, and square posts on feet. The cards themselves unchanged.
  const frame = paint(0x7f8892) // the tread slats' grey, as the print bin's mouth
  for (const s of [-1, 1]) {
    g.add(box(0.06, 1.02, 0.06, frame, { pos: [s * 0.57, 0.51, 0] }))
    g.add(box(0.08, 0.03, 0.3, frame, { pos: [s * 0.57, 0.015, 0] })) // a foot
  }
  g.add(box(1.14, 0.74, 0.05, frame, { pos: [0, 0.6, 0] }))
  g.add(box(1.22, 0.05, 0.09, frame, { pos: [0, 0.995, 0] })) // the cap rail
  g.add(mesh(new PlaneGeometry(0.98, 0.62), screenMat(boardCards()), { pos: [0, 0.6, 0.027], shadow: false }))
  // filing cabinet
  const cab = new Group()
  cab.add(box(0.36, 0.62, 0.42, clay(0x8c949e), { pos: [0, 0.31, 0] }))
  for (let i = 0; i < 3; i++) cab.add(box(0.1, 0.02, 0.02, clay(0x3a4048), { pos: [0, 0.14 + i * 0.19, 0.22] }))
  cab.position.set(0.85, 0, 0.1)
  g.add(cab)
  return {
    group: g,
    size: [2.1, 1.0],
    label: [0.2, -0.35, 0.5],
    workers: [
      // two chatting by the board: one points at it now and then, the other nods
      { role: 'talk', pos: [-0.2, 0, 0.2], rot: 1.13 },
      { role: 'listen', pos: [0.3, 0, 0.37], rot: 1.13 - Math.PI },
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
  g.add(cyl(0.018, 0.018, 0.14, clay(0x3a4048), { pos: [0.3, 0.33, 0.07], rot: [0, 0, Math.PI / 2] }, 8))
  return {
    group: g,
    size: [3.0, 1.7], // deep enough for its foundation (below/foundation.js)
    workers: [
      { role: 'climb', pos: [-0.75, 0.2, 0.4], rot: Math.PI, climb: { from: 0.05, to: 0.65 } },
      { role: 'point', pos: [0.55, 0, 0.55], rot: Math.PI * 1.05 },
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
  const shell = clay(0x4b525a)
  const b = sphere(0.09, shell, { pos: [0, 0.07, 0] }, 12)
  b.scale.set(1, 0.6, 1.3)
  g.add(b)
  g.add(sphere(0.045, clay(0x2a2e33), { pos: [0, 0.07, 0.12] }, 10))
  for (const s of [-1, 1]) for (const z of [-0.06, 0, 0.06]) g.add(box(0.12, 0.012, 0.012, clay(0x2a2e33), { pos: [s * 0.08, 0.03, z], rot: [0, 0, s * 0.5] }))
  return g
}

function fortus() {
  const g = new Group()
  const W = 1.05
  const Hp = 2.05
  const shell = clay(0x30353c)
  g.add(rbox(W, Hp, 0.14, 0.12, shell, { pos: [0, Hp / 2 + 0.06, 0] }))
  g.add(mesh(new PlaneGeometry(W - 0.1, Hp - 0.16), litScreen(appScreen()), { pos: [0, Hp / 2 + 0.06, 0.072], shadow: false }))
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
  b.position.set(0.5, 0, 0.62)
  b.rotation.y = 0.8
  g.add(b)
  return {
    group: g,
    size: [2.2, 1.4],
    workers: [
      { role: 'hammer', pos: [0.78, 0.74, 0.1], rot: -Math.PI / 2 },
    ],
  }
}

/* ---------------------------------------------------------------- buddy */

// Buddy: a school-yard kiosk (a portrait screen on a post, under a small canopy)
// and an oversized phone on a stand, facing each other across two parents who
// are chatting between them. Each delivery lights both screens with the same soft
// accent, and a plain speech-bubble card pops up between the parents and fades.
// The kiosk is the hero: taller, at the back; the phone smaller than Fortus's.
const BUDDY_REST = new Color(0xb3bcc7)
const BUDDY_LIT = new Color(0x7db9e8)
function buddy() {
  const g = new Group()
  const frame = paint(0x7f8892)
  const shell = clay(0x5d656e)
  // one material for both screens, so they light together (batched, its colour
  // copied each frame); lamps and glass carry no ink
  const screen = paint(0xb3bcc7).clone()
  const bar = paint(0xf2efe4)
  const face = (w, h, pos, rot) => {
    const m = box(w, h, 0.006, screen, { pos, rot, shadow: false })
    m.userData.keep = true
    m.userData.noEdges = true
    return m
  }
  const bars = (parent, w, y0, z) => {
    // two message bars, one from each side: no text
    const a = box(w * 0.55, 0.07, 0.006, bar, { pos: [-w * 0.14, y0, z], shadow: false })
    const b = box(w * 0.55, 0.07, 0.006, bar, { pos: [w * 0.14, y0 - 0.13, z], shadow: false })
    for (const m of [a, b]) {
      m.userData.noEdges = true
      parent.add(m)
    }
  }
  // the kiosk: a base, a post, a portrait display and a canopy over it
  const kiosk = new Group()
  kiosk.add(box(0.4, 0.05, 0.3, frame, { pos: [0, 0.025, 0] }))
  kiosk.add(box(0.08, 0.5, 0.08, frame, { pos: [0, 0.3, -0.02] }))
  kiosk.add(rbox(0.52, 0.8, 0.09, 0.02, shell, { pos: [0, 0.95, 0] }))
  kiosk.add(face(0.42, 0.68, [0, 0.95, 0.048]))
  bars(kiosk, 0.42, 1.1, 0.052)
  kiosk.add(box(0.66, 0.035, 0.34, frame, { pos: [0, 1.42, 0.06], rot: [0.12, 0, 0] }))
  kiosk.add(box(0.05, 0.08, 0.05, frame, { pos: [0, 1.37, -0.02] }))
  kiosk.position.set(-0.62, 0, -0.38)
  kiosk.rotation.y = 0.72 // toward the phone and the camera
  g.add(kiosk)
  // the phone, on a wedge stand, its screen turned toward the kiosk
  const phone = new Group()
  phone.add(box(0.36, 0.08, 0.28, frame, { pos: [0, 0.04, 0] }))
  const body = new Group()
  body.add(rbox(0.42, 0.78, 0.06, 0.02, clay(0x30353c), { pos: [0, 0.39, 0] }))
  body.add(face(0.36, 0.66, [0, 0.4, 0.033]))
  bars(body, 0.36, 0.52, 0.037)
  body.position.set(0, 0.07, 0.02)
  body.rotation.x = -0.16 // leaning back on the stand
  phone.add(body)
  phone.position.set(0.58, 0, -0.18)
  phone.rotation.y = -0.3
  g.add(phone)
  // the speech bubble between the parents: a plain card and its tail, no text
  const bubble = new Group()
  bubble.userData.live = true
  const card = paint(0xdfe6fb).clone()
  card.transparent = true
  card.depthWrite = false
  const c = rbox(0.3, 0.17, 0.02, 0.01, card, { pos: [0, 0, 0], shadow: false })
  const tail = box(0.06, 0.06, 0.02, card, { pos: [-0.06, -0.09, 0], rot: [0, 0, Math.PI / 4], shadow: false })
  for (const m of [c, tail]) {
    m.userData.noEdges = true
    bubble.add(m)
  }
  bubble.position.set(0.3, 0.6, 0.24)
  bubble.rotation.y = 0.72 // square to the camera
  g.add(bubble)
  return {
    group: g,
    size: [2.2, 1.6], // wide enough for its foundation (below/foundation.js)
    label: [-0.3, -0.4, 0.2],
    workers: [
      { role: 'talk', pos: [-0.12, 0, 0.26], rot: Math.PI / 2 - 0.25 },
      { role: 'listen', pos: [0.32, 0, 0.36], rot: -Math.PI / 2 - 0.25 },
    ],
    live(t, still, ld) {
      // both screens the same soft accent; the bubble pops up after them and fades
      const lit = still ? 1 : pulse(ld, 0.2, 0.5, 2.2, 1.0)
      screen.color.copy(BUDDY_REST).lerp(BUDDY_LIT, lit)
      const pop = still ? 1 : cue(ld, 0.9, 0.35)
      const fade = still ? 0 : cue(ld, 3.6, 0.9)
      const k = pop * (1 - fade)
      bubble.visible = k > 0.01
      bubble.scale.setScalar(0.4 + 0.6 * pop + 0.12 * Math.sin(Math.PI * pop))
      bubble.position.y = 0.54 + 0.06 * pop
      card.opacity = k
    },
  }
}

/* ------------------------------------------------------------- fitquest */

// Fit-Quest: a gym-tracking quest. Three mini gyms on mats round the plot (the
// dumbbell rack, a squat rack, a treadmill), each with a small quest pin over it,
// and a dashed path on the floor linking them in a loop. One member walks the
// quest and does a short rep at each gym: a press at the rack, a squat under
// the bar, a jog on the belt. Each delivery (the card, onto the squat rack)
// lights the next quest point with a hop and a ring on the floor; the member
// heads there, the point holds a moment, then dims. Seekable by ld.n.
const FQ_DIM = new Color(0xc3cad6)
const FQ_LIT = new Color(0x7db9e8) // the screens' pale accent
const FQ_AT = [
  [-0.72, -0.14], // the rack: facing out, pressing
  [0.5, -0.46], // the squat rack: under the bar
  [0.06, 0.42], // the treadmill: on the belt, facing its console (-x)
]
const FQ_YAW = [0, 0, -Math.PI / 2]
// the walks between gyms, i to i + 1
const FQ_WALK = [
  [FQ_AT[0], [0.5, -0.14], FQ_AT[1]], // out to the rack's front, and back in under the bar
  [FQ_AT[1], [0.5, -0.14], [0.42, 0.42], FQ_AT[2]], // out, and onto the belt from its tail
  [FQ_AT[2], [0.06, 0.14], FQ_AT[0]], // off the belt's side, and over to the rack
]
const FQ_V = 0.42 // walking speed, units a second
const FQ_GO = 1.0 // seconds after a delivery the member sets off
const FQ_BAR = 0.25 // the bar's height on its hooks: the member's shoulders
const FQ_STILL = 1 // reduced motion: mid-squat at the squat rack, its point lit
function fitquest() {
  const g = new Group()
  const frame = paint(0x7f8892)
  const iron = clay(0x2f343b)
  // the mats under each gym and the quest's dashes between them: flat, a shade
  // under the floor (as the road), no ink
  const floorMat = paint(0xd7dce2)
  const flat = (w, d, x, z, yaw = 0) => {
    const m = mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), floorMat, { pos: [x, 0.003, z], rot: [0, yaw, 0], shadow: false })
    m.userData.noEdges = true
    g.add(m)
  }
  flat(0.8, 0.5, -0.72, -0.42)
  flat(0.62, 0.42, 0.5, -0.42)
  flat(0.74, 0.34, -0.05, 0.42)
  for (const w of FQ_WALK)
    for (let i = 1; i < w.length; i++) {
      const [a, b] = [w[i - 1], w[i]]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      const yaw = Math.atan2(b[0] - a[0], b[1] - a[1])
      for (let d = 0.06; d < l - 0.04; d += 0.13) {
        const x = a[0] + ((b[0] - a[0]) * d) / l
        const z = a[1] + ((b[1] - a[1]) * d) / l
        if (FQ_AT.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.2)) continue // not on the mats' spots
        flat(0.03, 0.07, x, z, yaw)
      }
    }
  // gym 1, the rack: two tiers of round dumbbells
  const rack = new Group()
  for (const x of [-0.31, 0.31]) {
    rack.add(box(0.05, 0.42, 0.05, frame, { pos: [x, 0.21, 0.1] }))
    rack.add(box(0.05, 0.62, 0.05, frame, { pos: [x, 0.31, -0.1] }))
  }
  rack.add(box(0.68, 0.04, 0.2, frame, { pos: [0, 0.3, 0.08], rot: [0.3, 0, 0] }))
  rack.add(box(0.68, 0.04, 0.2, frame, { pos: [0, 0.52, -0.08], rot: [0.3, 0, 0] }))
  for (const [y, z] of [[0.38, 0.08], [0.6, -0.08]])
    for (const x of [-0.15, 0.15]) {
      rack.add(cyl(0.022, 0.022, 0.24, frame, { pos: [x, y, z], rot: [Math.PI / 2, 0, 0], shadow: false }, 6))
      for (const s of [-1, 1]) rack.add(cyl(0.07, 0.07, 0.07, iron, { pos: [x, y, z + s * 0.11], rot: [Math.PI / 2, 0, 0], shadow: false }, 9))
    }
  rack.position.set(-0.72, 0, -0.6)
  g.add(rack)
  // gym 2, the squat rack: two posts and a top beam, a hook on each post, and the
  // bar with its plates (live: it rides the member's shoulders down and up)
  const [sx, sz] = FQ_AT[1]
  const bz = sz - 0.035 // the bar sits just behind the neck
  for (const s of [-1, 1]) {
    g.add(box(0.06, 0.53, 0.06, frame, { pos: [sx + s * 0.22, 0.265, bz - 0.05] }))
    g.add(box(0.06, 0.03, 0.08, frame, { pos: [sx + s * 0.22, FQ_BAR - 0.03, bz - 0.01], shadow: false }))
  }
  g.add(box(0.5, 0.05, 0.06, frame, { pos: [sx, 0.55, bz - 0.05] }))
  const bar = new Group()
  bar.userData.live = true
  bar.add(cyl(0.014, 0.014, 0.74, clay(0xc8ccd2), { rot: [0, 0, Math.PI / 2], shadow: false }, 6))
  for (const s of [-1, 1]) bar.add(cyl(0.09, 0.09, 0.04, iron, { pos: [s * 0.31, 0, 0], rot: [0, 0, Math.PI / 2] }, 12))
  bar.position.set(sx, FQ_BAR, bz)
  g.add(bar)
  // gym 3, the treadmill: a dark belt flat on the floor, its console at the head
  // (-x) on two uprights with a handlebar
  const [tx, tz] = FQ_AT[2]
  const belt = mesh(new PlaneGeometry(0.62, 0.2).rotateX(-Math.PI / 2), frame, { pos: [tx - 0.06, 0.005, tz], shadow: false })
  belt.userData.noEdges = true
  g.add(belt)
  for (const s of [-1, 1]) g.add(box(0.04, 0.34, 0.04, frame, { pos: [tx - 0.36, 0.17, tz + s * 0.12] }))
  g.add(box(0.06, 0.12, 0.32, clay(0xb8bcc2), { pos: [tx - 0.36, 0.37, tz], rot: [0, 0, -0.5] }))
  g.add(box(0.18, 0.03, 0.03, frame, { pos: [tx - 0.27, 0.28, tz - 0.12], shadow: false }))
  g.add(box(0.18, 0.03, 0.03, frame, { pos: [tx - 0.27, 0.28, tz + 0.12], shadow: false }))
  // a quest pin over each gym: a disc with a paper hole, on a cone tip, in its
  // own colour (dim, or lit to the pale accent); and one ring on the floor that
  // goes out under the point as it lights
  const OVER = [[-0.72, 0.76, -0.55], [sx, 0.7, bz - 0.05], [tx + 0.02, 0.66, tz]] // over the rack, the rack's beam, the runner
  const pins = OVER.map((at) => {
    const pin = new Group()
    pin.userData.live = true
    const col = paint(0xc3cad6).clone() // its own, to light alone
    const disc = cyl(0.086, 0.086, 0.04, col, { pos: [0, 0.096, 0], rot: [Math.PI / 2, 0, 0] }, 14)
    const tip = cyl(0.058, 0.0, 0.106, col, { pos: [0, 0.014, 0] }, 7)
    disc.userData.keep = tip.userData.keep = true
    pin.add(disc, tip)
    const dot = cyl(0.031, 0.031, 0.044, paint(0xf2efe4), { pos: [0, 0.096, 0], rot: [Math.PI / 2, 0, 0], shadow: false }, 8)
    dot.userData.noEdges = true // a paper hole, no ring round it
    pin.add(dot)
    pin.rotation.y = Math.PI / 4 // its face to the camera
    pin.position.set(...at)
    g.add(pin)
    return { pin, col, y: at[1] }
  })
  const ring = mesh(new RingGeometry(0.84, 1, 20).rotateX(-Math.PI / 2), paint(0x7db9e8), { shadow: false })
  ring.userData.keep = true
  ring.userData.noEdges = true
  ring.position.y = 0.004
  g.add(ring)
  // each walk, by distance
  const walks = FQ_WALK.map((w) => {
    const legs = w.slice(1).map((p, i) => ({ a: w[i], b: p, l: Math.hypot(p[0] - w[i][0], p[1] - w[i][1]), yaw: Math.atan2(p[0] - w[i][0], p[1] - w[i][1]) }))
    return { legs, len: legs.reduce((s, l) => s + l.l, 0) }
  })
  // angles the short way round
  const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k
  const walkAt = (w, d) => {
    for (let i = 0; i < w.legs.length; i++) {
      const l = w.legs[i]
      if (d <= l.l || i === w.legs.length - 1) {
        const u = Math.min(1, Math.max(0, d / l.l))
        const from = i ? w.legs[i - 1].yaw : l.yaw
        return [l.a[0] + (l.b[0] - l.a[0]) * u, l.a[1] + (l.b[1] - l.a[1]) * u, turn(from, l.yaw, smooth(0, 0.1, d))] // round each corner
      }
      d -= l.l
    }
  }
  const mod3 = (n) => ((n % 3) + 3) % 3
  // where the quest stands: the gym being worked, the walk under way (0..1 of its
  // length, or -1), and how lit each point is
  const quest = (ld) => {
    const to = mod3(ld.n)
    const from = mod3(ld.n - 1)
    const s = ld.since
    const w = walks[from]
    const dur = w.len / FQ_V
    const walking = ld.n > 0 && s >= FQ_GO && s < FQ_GO + dur
    const before = ld.n > 0 && s < FQ_GO
    const gym = before ? from : to
    const arrive = FQ_GO + dur
    const lit = ld.n > 0 ? pulse(ld, 0.3, 0.3, arrive + 1.2 - 0.6, 0.8) : 0
    // turning: to the first leg before setting off, to the gym's facing on arrival
    const yaw = before ? turn(FQ_YAW[from], w.legs[0].yaw, smooth(FQ_GO - 0.5, FQ_GO, s)) : ld.n > 0 ? turn(w.legs.at(-1).yaw, FQ_YAW[to], smooth(arrive, arrive + 0.5, s)) : FQ_YAW[to]
    return { gym, to, walking, d: walking ? (s - FQ_GO) * FQ_V : 0, w, lit, yaw, settle: before ? 1 - smooth(FQ_GO - 0.7, FQ_GO - 0.4, s) : smooth(arrive, arrive + 0.5, s) }
  }
  let lastLd = { since: Infinity, n: 0 }
  const SQ = { t: 0 }
  return {
    group: g,
    size: [2.3, 1.6],
    label: [-0.4, -0.3, 0.3],
    workers: [{ role: 'haul', pos: [FQ_AT[0][0], 0, FQ_AT[0][1]], rot: 0, bend: true }],
    before(t, still, wks) {
      const wk = wks[0]
      if (!wk) return
      const st = wk.state
      st.press = st.squat = st.hold = 0
      st.moving = false
      let x, z, yaw
      if (still) {
        ;[x, z] = FQ_AT[FQ_STILL]
        yaw = FQ_YAW[FQ_STILL]
        st.hold = 1
        st.squat = 0.6
      } else {
        const q = quest(lastLd)
        if (q.walking) {
          ;[x, z, yaw] = walkAt(q.w, q.d)
          st.moving = true
        } else {
          ;[x, z] = FQ_AT[q.gym]
          yaw = q.yaw
          // a rep: three seconds on, two off, eased in as the member settles
          const c = (t % 5) / 5
          const on = smooth(0, 0.08, c) * (1 - smooth(0.55, 0.63, c)) * q.settle
          const k = (1 - Math.cos(t * 2.6)) / 2
          if (q.gym === 0) st.press = on * k
          if (q.gym === 1) {
            st.hold = q.settle
            st.squat = on * k
          }
          if (q.gym === 2) st.moving = q.settle > 0.5 // jogging on the belt
        }
      }
      wk.group.position.set(x, wk.group.position.y, z)
      wk.group.rotation.y = yaw
      SQ.t = st.squat
    },
    live(t, still, ld) {
      lastLd = ld
      const q = still ? { to: FQ_STILL, lit: 1 } : quest(ld)
      // the bar rides the member's shoulders as the knees bend (workers.js: the
      // hips drop 2 x knee x (1 - cos a), a = 1.1 x squat, in figure units)
      bar.position.y = FQ_BAR - 0.36 * 2 * 0.195 * (1 - Math.cos(1.1 * SQ.t))
      pins.forEach((p, i) => {
        const on = i === q.to ? q.lit : 0
        p.col.color.copy(FQ_DIM).lerp(FQ_LIT, on)
        const hop = still || i !== q.to ? 0 : Math.sin(Math.PI * cue(ld, 0.3, 0.7))
        p.pin.position.y = p.y + (still ? 0 : 0.025 * Math.sin(t * 1.1 + i * 2.1)) + 0.16 * hop
      })
      // the ring: out from the lit point's gym and gone, over a second
      const r = still ? 1 : cue(ld, 0.3, 1.0)
      ring.visible = !still && ld.n > 0 && r > 0 && r < 1
      const [rx, rz] = FQ_AT[q.to]
      ring.position.x = rx
      ring.position.z = rz
      ring.scale.setScalar(0.12 + 0.3 * r)
    },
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

const LAMP = [-1.05] // on the arch's left-hand post, in view of the inspector
const LAMP_OFF = new Color(0x8c949e)
const LAMP_OK = new Color(0x2f9e5b)
const LAMP_BAD = new Color(0xd64545)
const rejected = (n) => n % 4 === 2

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
  // the verdict lamp on top of the arch: dim while idle, then green (valid) or red
  // (rejected) once each scan is done
  g.add(box(0.14, 0.06, 0.14, clay(0x3a4048), { pos: [LAMP[0], 2.13, 0] }))
  const lamp = new Group()
  lamp.userData.live = true
  const lens = new MeshBasicMaterial({ color: LAMP_OFF })
  const bulb = sphere(0.06, lens, { pos: [0, 0.03, 0], shadow: false })
  bulb.userData.noEdges = true
  lamp.add(bulb)
  // a soft halo, a flat disc turned to face the iso camera
  const haloMat = new MeshBasicMaterial({ color: LAMP_OK, transparent: true, opacity: 0, depthWrite: false })
  const halo = mesh(new CircleGeometry(0.17, 24), haloMat, { pos: [0, 0.03, 0], shadow: false })
  halo.userData.noEdges = true
  halo.lookAt(1, 1.03, 1)
  lamp.add(halo)
  lamp.position.set(LAMP[0], 2.16, 0)
  g.add(lamp)
  // conveyor of crates in front, flagged ones in blue
  const belt = new Group()
  belt.add(box(2.4, 0.12, 0.34, clay(0x3a4048), { pos: [0, 0.06, 0] }))
  const crates = new Group()
  crates.userData.live = true
  const flags = [false, true, false, false, true, false, false]
  flags.forEach((f, i) => {
    const k = crate(f ? 0x2589d8 : 0xc9b48f, 0.2)
    if (f) k.material = clay(0x5d656e)
    k.position.set(-1.1 + i * 0.36, 0.12, 0)
    k.userData.keep = true // each one moves on its own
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
      { role: 'point', pos: [1.27, 0, 0.35], rot: -Math.PI / 2 },
      // the inspector under the verdict lamp, with a clipboard: aim faces the returns cage
      { role: 'inspect', pos: [-1.3, 0, 0.45], rot: Math.PI / 2, aim: 1.25, watch: true },
    ],
    live(t, still, ld) {
      // each new coin delivered: the big coin turns a quarter, the scan beam
      // sweeps across once, and the crates step on by one
      const k = cue(ld, 0.3, 2.4)
      const n = ld.n + k
      coin.rotation.z = -n * (Math.PI / 2)
      const sweep = cue(ld, 0.8, 2.2)
      beam.position.x = (ld.n % 2 ? 1 : -1) * (0.9 - 1.8 * sweep)
      // the verdict, once the sweep ends: held 1.5 s, then fading back. Every
      // fourth coin (by delivery count, so it is seekable) is rejected.
      // reduced motion: a coin just passed, the lamp lit green
      const lit = still ? 1 : pulse(ld, 3.0, 0.15, 1.5, 0.6)
      const on = !still && rejected(ld.n) ? LAMP_BAD : LAMP_OK
      lens.color.copy(LAMP_OFF).lerp(on, lit)
      haloMat.color.copy(on)
      haloMat.opacity = 0.35 * lit
      halo.visible = lit > 0.01
      crates.children.forEach((c, i) => {
        c.position.x = wrap(-1.1 + i * 0.36 + n * 0.36)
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
  // closed sides, so it reads as one cabinet; the front stays open for the LEDs and the tray
  for (const sx of [-1, 1]) g.add(box(0.02, Hr - 0.06, D - 0.1, clay(0x4b525a), { pos: [sx * (W / 2 - 0.012), Hr / 2, 0] }))
  const units = [0.18, 0.28, 0.18, 0.12, 0.28, 0.18, 0.12]
  let y = 0.12
  const spots = []
  const unitAt = [] // each unit's first LED, and its height
  // one server is on rails: it slides out when a new blade arrives
  const tray = new Group()
  tray.userData.live = true
  units.forEach((h, i) => {
    const u = rbox(W - 0.1, h - 0.03, D - 0.08, 0.01, clay(i % 2 ? 0x4b525a : 0x3b4148), { pos: [0, y + h / 2, 0], shadow: i !== 4 })
    if (i === 4) tray.add(u)
    else g.add(u)
    const n = h > 0.2 ? 6 : 4
    unitAt.push([spots.length, y + h / 2])
    for (let p = 0; p < n; p++) spots.push([-W / 2 + 0.12 + p * 0.06, y + h / 2, i === 4])
    y += h + 0.04
  })
  g.add(tray)
  // the LEDs, and after them four halo squares (two beeps, each a square and the
  // same turned 45 degrees, so it reads round), in the same instanced mesh
  const HALO = spots.length
  const leds = new InstancedMesh(new BoxGeometry(0.03, 0.03, 0.01), new MeshBasicMaterial({ toneMapped: false }), spots.length + 4)
  leds.userData.live = true
  const m4 = new Matrix4()
  const base = new Color(0xf2f4f7) // white status lights, with one blue
  const blue = new Color(ACCENT)
  const off = new Color(0x2a3038)
  const phases = spots.map(() => [Math.random() * 10, 1 + Math.random() * 4])
  spots.forEach(([x, yy], i) => {
    leds.setMatrixAt(i, m4.makeTranslation(x, yy, D / 2 - 0.035))
    leds.setColorAt(i, base)
  })
  for (let i = HALO; i < HALO + 4; i++) {
    leds.setMatrixAt(i, m4.makeScale(0, 0, 0))
    leds.setColorAt(i, base)
  }
  g.add(leds)
  // the beeps: every 16 s two units beep green (a quick double blink with a halo);
  // every third period one goes red instead and blinks until the ladder fixer has
  // climbed to it and worked on it, then beeps green. All by the clock, so seekable;
  // none near the rack's fire drill. The LEDs sit on the left, clear of its vent.
  const P = 16
  const GREEN = new Color(0x2f9e5b)
  const RED = new Color(0xd64545)
  const faceA = new Color(0x3b4148)
  const faceB = new Color(0x4b525a)
  const RED_AT = 3.5 // within a red period: red from here,
  const FIXED_AT = 10.5 // and green again here
  const bump = (x, a, b) => (x > a && x < b ? Math.sin(((x - a) / (b - a)) * Math.PI) : 0)
  const beep = (x) => Math.max(bump(x, 0, 0.14), bump(x, 0.24, 0.38), x > 0.38 ? 0.35 * (1 - smooth(0.38, 1.1, x)) : 0)
  const unitOf = (q, j) => [1, 5, 2, 6, 0, 3][(q * 2 + j * 3) % 6] // never the tray (unit 4)
  let quietFn = () => false
  const events = (t) => {
    // the beeps on at t: [unit, colour, brightness]
    const q = Math.floor(t / P)
    const u = t - q * P
    if (quietFn(q * P) || quietFn(q * P + P / 2) || quietFn(q * P + P)) return { q, u, list: [], red: null }
    const red = q % 3 === 1 ? unitOf(q, 0) : null
    const list = []
    if (red === null) {
      list.push([unitOf(q, 0), GREEN, beep(u - 2.0)])
      list.push([unitOf(q, 1), GREEN, beep(u - 9.0)])
    } else {
      // a beep, then a slow red blink until it is fixed, then a green beep
      const blink = u > RED_AT + 0.6 && Math.sin((u - RED_AT) * 5) > 0.3 ? 0.75 : 0
      list.push([red, RED, u >= RED_AT && u < FIXED_AT ? Math.max(beep(u - RED_AT), 0.25 + blink) : 0])
      list.push([red, GREEN, beep(u - FIXED_AT)])
    }
    return { q, u, list, red }
  }
  const FIX = { k: 0, y: 0, moving: false }
  const LOOK = { k: 0, x: 0, z: 0 }
  // cable down to a patch box on the floor
  g.add(box(0.3, 0.16, 0.24, clay(0x5d656e), { pos: [0.75, 0.08, 0.35] }))
  g.add(cyl(0.015, 0.015, 0.8, clay(0x3a4048), { pos: [0.6, 0.4, 0.38], rot: [0, 0, 0.55] }, 8))
  const l = ladder(1.5, { lean: 0.15 })
  l.position.set(-0.68, 0, 0.45)
  l.rotation.y = 0.5
  g.add(l)
  const tmp = new Color()
  const hm = new Matrix4()
  const hr = new Matrix4()
  const hr2 = new Matrix4()
  return {
    group: g,
    size: [1.9, 1.5],
    before(t, still, wks, quiet) {
      quietFn = quiet
      const [fixer, typist] = wks
      if (!fixer) return
      fixer.state.fix = null
      if (still) return
      const ev = events(t)
      if (ev.red === null) return
      // the fixer climbs to the unit, works on it, and climbs back to its round
      const u = ev.u
      const up = [RED_AT + 0.4, RED_AT + 2.2]
      const down = [FIXED_AT + 0.6, FIXED_AT + 2.4]
      FIX.k = smooth(up[0], up[1], u) * (1 - smooth(down[0], down[1], u))
      FIX.y = Math.min(1.1, Math.max(0.05, unitAt[ev.red][1] + 0.1 - 0.42))
      FIX.moving = (u > up[0] && u < up[1]) || (u > down[0] && u < down[1])
      fixer.state.fix = FIX
      // the one at the patch box looks round at it
      if (typist && !typist.state.alarm) {
        const p = fixer.group.parent?.position
        LOOK.k = smooth(RED_AT + 0.2, RED_AT + 0.9, u) * (1 - smooth(RED_AT + 2.6, RED_AT + 3.4, u))
        LOOK.x = (p?.x ?? 0) - 0.2
        LOOK.z = (p?.z ?? 0) + D / 2
        typist.state.alarm = LOOK.k > 0 ? LOOK : null
      }
    },
    workers: [
      { role: 'ladder', pos: [-0.72, 0.1, 0.52], rot: Math.PI + 0.5, climb: { from: 0.05, to: 0.8 }, hat: true, phase: 8 },
      { role: 'type', pos: [0.75, 0.16, 0.6], rot: Math.PI },
    ],
    live(t, still, ld) {
      tray.position.z = 0.42 * pulse(ld, 0.2, 1.4, 2.4, 1.4)
      spots.forEach(([x, yy, onTray], i) => {
        if (onTray) leds.setMatrixAt(i, m4.makeTranslation(x, yy, D / 2 - 0.035 + tray.position.z))
      })
      leds.instanceMatrix.needsUpdate = true
      phases.forEach(([ph, rate], i) => {
        leds.setColorAt(i, tmp.copy(Math.sin(t * rate + ph) > -0.2 ? (i === 3 ? blue : base) : off))
      })
      // the beeps over them: the unit's first LED takes the colour, with a halo
      let h = HALO
      for (let i = HALO; i < HALO + 4; i++) leds.setMatrixAt(i, m4.makeScale(0, 0, 0))
      if (!still) {
        for (const [unit, col, b] of events(t).list) {
          if (b < 0.02 || h >= HALO + 4) continue
          const [i, yy] = unitAt[unit]
          const x = spots[i][0]
          leds.setColorAt(i, tmp.copy(off).lerp(col, Math.min(1, 0.35 + b)))
          const hs = 1.4 + 1.6 * b
          const hc = tmp.copy(unit % 2 ? faceB : faceA).lerp(col, 0.25 + 0.3 * b)
          for (const rz of [0, Math.PI / 4]) {
            hm.makeTranslation(x, yy, D / 2 - 0.039).multiply(hr.makeRotationZ(rz)).multiply(hr2.makeScale(hs, hs, 0.05))
            leds.setMatrixAt(h, hm)
            leds.setColorAt(h, hc)
            h++
          }
        }
      }
      leds.instanceMatrix.needsUpdate = true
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
  const BASE = 0.32 // the base's top
  const PX = W / 2 - 0.04 // the posts' centres
  const PZ = D / 2 - 0.04
  g.add(box(W, BASE, D, m, { pos: [0, BASE / 2, 0] }))
  g.add(box(0.5, 0.18, 0.02, paint(0x9fcbee), { pos: [0.35, 0.18, D / 2 + 0.01] })) // display, flush on the front
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.07, Hp, 0.07, m, { pos: [sx * PX, BASE + Hp / 2, sz * PZ] }))
  // the top frame, its bars' tops level with the posts' tops
  const TOP = BASE + Hp - 0.035
  for (const sz of [-1, 1]) g.add(box(W, 0.07, 0.07, m, { pos: [0, TOP, sz * PZ] }))
  for (const sx of [-1, 1]) g.add(box(0.07, 0.07, D, m, { pos: [sx * PX, TOP, 0] }))
  const BED = BASE + 0.04 // the bed's top: a plate lying on the base
  g.add(box(W - 0.3, 0.04, D - 0.3, light, { pos: [0, BASE + 0.02, 0] }))
  // the spool holder: a bar between the right-hand posts, above the gantry's
  // highest point, with an axle out to the side for the spool
  const SY = 1.75
  const SX = PX + 0.035 + 0.11 // the spool's centre, clear outside the frame
  g.add(box(0.07, 0.07, D - 0.08, m, { pos: [PX, SY, 0] }))
  g.add(cyl(0.022, 0.022, SX + 0.13 - PX, light, { pos: [(PX + SX + 0.13) / 2, SY, 0], rot: [0, 0, Math.PI / 2] }, 12))
  g.add(cyl(0.04, 0.04, 0.03, m, { pos: [SX + 0.13, SY, 0], rot: [0, 0, Math.PI / 2] }, 12)) // the axle's end cap

  // Z: the gantry rides up and down the posts. Two Y rails run front to back,
  // each between collars round its side's posts.
  const zStage = new Group()
  zStage.userData.live = true
  for (const sx of [-1, 1]) {
    zStage.add(box(0.05, 0.05, 2 * PZ, light, { pos: [sx * PX, 0, 0] }))
    for (const sz of [-1, 1]) zStage.add(box(0.11, 0.1, 0.11, m, { pos: [sx * PX, 0, sz * PZ] }))
  }
  g.add(zStage)
  // Y: the X bar, sat on a carriage on each rail
  const yCar = new Group()
  yCar.userData.live = true
  for (const sx of [-1, 1]) yCar.add(box(0.1, 0.08, 0.14, m, { pos: [sx * PX, 0.045, 0] }))
  yCar.add(box(2 * PX, 0.05, 0.06, light, { pos: [0, 0.06, 0] }))
  zStage.add(yCar)
  // X: the head, on a carriage wrapping the bar, its nozzle pointing down
  const head = new Group()
  head.userData.live = true
  head.add(box(0.16, 0.11, 0.12, clay(0x5d656e), { pos: [0, 0.06, 0] })) // round the bar
  head.add(box(0.11, 0.1, 0.1, clay(0x5d656e), { pos: [0, -0.04, 0] })) // the hot end
  head.add(cyl(0.012, 0.03, 0.06, m, { pos: [0, -0.12, 0] }, 8))
  const TIP = -0.15 // the nozzle's tip, below the stage
  const HEAD_TOP = 0.115
  yCar.add(head)

  // the print: each delivery prints the next of a cone, a sphere, a lamp, a box
  // and a drone (printshapes.js), layer by layer; grey: the accent stays on the filament
  const print = new Group()
  print.userData.live = true
  const job = createPrint(clay(0xc2c8cf))
  print.add(job.mesh, job.lines)
  print.position.set(0, BED, 0)
  g.add(print)
  let inked = false

  // the out-shelf: at each delivery the tech slides the last print off the bed,
  // across a run-out plate onto a shelf beside the printer (standing on the
  // floor, off the plinth), where it sits on show while the next one prints. The
  // one already there is pushed on, over the end, into a hopper whose dark mouth
  // swallows it.
  const LANE_Z = -0.28 // the slide's line, clear of the posts and of the tech
  const SHELF_Y = 0.32 // the shelf's top, level with the base's
  const SHELF_X = 1.42 // a print's centre on the shelf
  const BIN_X = 1.925 // and in the hopper, a bin two-thirds the shelf's depth
  const BIN_TOP = 0.26
  const shelfMat = clay(0x9aa2ab)
  g.add(box(0.96, 0.04, 0.6, shelfMat, { pos: [1.23, SHELF_Y - 0.02, LANE_Z] })) // the run-out plate, flush with the base
  g.add(box(0.58, SHELF_Y + 0.06, 0.58, m, { pos: [SHELF_X, (SHELF_Y + 0.06) / 2 - 0.1, LANE_Z] })) // its cabinet, floor (-0.1) to the plate
  g.add(box(0.39, BIN_TOP + 0.1, 0.39, light, { pos: [BIN_X, (BIN_TOP + 0.1) / 2 - 0.1, LANE_Z] })) // the hopper, its top below the shelf's
  // its mouth inset 5 cm so the rim reads; the tread slats' deep grey, not ink
  // (painted: clay() would lift it to the hopper's own tone)
  const mouth = box(0.29, 0.004, 0.29, paint(0x7f8892), { pos: [BIN_X, BIN_TOP + 0.002, LANE_Z] })
  mouth.userData.noEdges = true
  g.add(mouth)
  // a finished copy of each shape, one shown at a time (two in the push):
  // static plain clay, so they batch and cost no calls
  const shelved = new Group()
  shelved.userData.live = true
  const copies = SHAPES.map((sh, i) => {
    if (sh.flies) return null // the drone never gets as far as the shelf
    const c = mesh(printedGeometry(i), clay(0xc2c8cf))
    c.userData.keep = true
    c.visible = false
    shelved.add(c)
    return c
  })
  g.add(shelved)
  const N = SHAPES.length
  const wrap = (i) => ((i % N) + N) % N
  // the last print to go on the shelf before delivery n's: a drone flew instead
  const before = (n) => (flies(n - 1) ? n - 2 : n - 1)
  // the drone print once it is finished: the same shape in parts that turn
  const flyer = printedDrone(clay(0xc2c8cf))
  g.add(flyer.group)
  const fly = {}
  const PARK_X = 0.5 // the head and its bar, out of the way of a takeoff
  const PARK_Z = -(PZ - 0.1)
  // the spool, turning on its axle as it feeds; wound with the same filament
  const spool = new Group()
  spool.userData.live = true
  for (const s of [-1, 1]) spool.add(cyl(0.22, 0.22, 0.03, m, { pos: [0, s * 0.075, 0] }, 24))
  spool.add(cyl(0.17, 0.17, 0.12, paint(ACCENT), {}, 24))
  spool.add(cyl(0.045, 0.045, 0.18, light, {}, 12)) // the hub, on the axle
  spool.rotation.z = Math.PI / 2 // its axis along x
  spool.position.set(SX, SY, 0)
  g.add(spool)

  // the filament: off the spool's front, in through the open side of the frame
  // between the holder and the rails, and down into the head's top
  const curve = new CatmullRomCurve3([new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()])
  const pts = curve.points
  pts[0].set(SX, SY - 0.06, 0.168)
  pts[1].set(SX - 0.02, SY - 0.3, 0.3)
  pts[2].set(PX - 0.2, SY - 0.42, 0.3)
  const strandMat = paint(ACCENT)
  const strand = mesh(new BufferGeometry(), strandMat, { shadow: false })
  strand.userData.noEdges = true
  strand.userData.live = true
  g.add(strand)
  let laid = ''
  function feed(hx, hy, hz) {
    const key = `${hx.toFixed(3)},${hy.toFixed(3)},${hz.toFixed(3)}`
    if (key === laid) return
    laid = key
    pts[3].set(hx, Math.max(hy + 0.3, (hy + pts[2].y) / 2), hz)
    pts[4].set(hx, hy, hz)
    const next = new TubeGeometry(curve, 28, 0.009, 5, false)
    strand.geometry.dispose()
    strand.geometry = next
  }
  // the nozzle 5 mm over the print's top, whatever its shape and height
  const place = (shape, h) => {
    const top = job.show(shape, h) // the top layer printed so far
    zStage.position.y = BED + top + 0.005 - TIP
  }
  place(0, 0.02)
  feed(0, zStage.position.y + HEAD_TOP, 0)

  return {
    group: g,
    size: [2.2, 1.9],
    label: [-0.45, -0.2, 0.9], // down-left of the noticeboard's call-out (they collided on phones)
    workers: [
      { role: 'point', pos: [-0.35, 0, D / 2 + 0.38], rot: Math.PI },
      { role: 'notes', pos: [0.4, 0, -1.0], rot: 0.2, phase: 5 },
      // the printer's tech, at the base's side panel between prints
      { role: 'tinker', pos: [0.86, 0, 0.12], rot: -Math.PI / 2, hat: true, watch: true },
    ],
    // the tech has nothing to push off after a drone, and watches one leave
    before(t, still, workers) {
      const S = workers[2].state
      S.nothing = !!S.ld && flies(S.ld.n - 1)
      S.leaving = !!S.ld && flies(S.ld.n)
    },
    live(t, still, ld) {
      if (!inked) {
        // the print's ink follows the printer's own (hover turns it blue)
        g.traverse((o) => o.isLineSegments && o !== job.lines && o.material !== job.lines.material && (job.lines.material = o.material))
        inked = true
      }
      // every spool delivered: the tech slides the last print off the bed onto
      // the shelf (0.6-1.6 s), the shelf's old one is pushed into the hopper
      // (1.05-1.45 s), the gantry comes down (1.6-2.2 s) and the head runs the
      // new shape's layers round its wall for five seconds, then parks
      const shape = wrap(ld.n)
      const last = wrap(ld.n - 1)
      const s = ld.since
      const flew = !still && flies(ld.n - 1) // the bed is already empty
      const moving = !still && s < 1.6 && !flew
      // a finished drone: the gantry clears the bed and it takes off
      const drone = !still && flies(ld.n) && s < 1e6
      const off = drone && s >= T_SPIN
      const clear = drone ? smooth(7.25, T_SPIN, s) : flew ? 1 - smooth(1.6, 2.2, s) : 0
      print.visible = !off && !(flew && s < 2.2)
      flyer.group.visible = false
      if (off && printedFlight(s, fly).on) {
        flyer.group.visible = true
        flyer.group.position.set(fly.x, BED + fly.y, fly.z)
        flyer.group.rotation.set(0, fly.yaw, fly.pitch, 'YXZ')
        flyer.spin(fly.spin)
      }
      for (const c of copies) if (c) c.visible = false
      const sit = (i, x, y) => {
        copies[i].visible = true
        copies[i].position.set(x, y, LANE_Z)
      }
      if (moving) {
        // the last print, sliding: in across the bed to the lane, then out along it
        const a = smooth(0.6, 0.9, s)
        const b = smooth(0.9, 1.6, s)
        const x = 0.3 * a + (SHELF_X - 0.3) * b
        print.position.set(x, BED - (BED - SHELF_Y) * smooth(0.6, 0.8, x), LANE_Z * a)
        job.show(last, job.height(last))
        // the shelf's old one, pushed on over the end and down the hopper's mouth
        const p = smooth(1.05, 1.3, s)
        const x2 = SHELF_X + (BIN_X - SHELF_X) * p
        const sink = smooth(1.3, 1.45, s)
        const y2 = SHELF_Y - (SHELF_Y - BIN_TOP) * smooth(1.71, BIN_X, x2) - 0.6 * sink
        if (s < 1.45) {
          const old = wrap(before(ld.n - 1))
          sit(old, x2, y2)
          copies[old].scale.setScalar(1 - 0.45 * sink) // narrowing through the mouth
        }
      } else {
        print.position.set(0, BED, 0)
        for (const c of copies) c?.scale.setScalar(1)
        sit(wrap(before(ld.n)), SHELF_X, SHELF_Y) // reduced motion too: the last print on show
      }
      const k = still ? 1 : cue(ld, 2.2, 5)
      const run = k > 0 && k < 1 ? 1 : 0
      const lastTop = BED + job.height(last) + 0.005 - TIP
      let h = 0.004
      if (moving) zStage.position.y = lastTop
      else {
        h = Math.max(0.004, job.height(shape) * k)
        const top = job.show(shape, h)
        const down = still ? 1 : smooth(1.6, 2.2, s)
        zStage.position.y = lastTop + (BED + top + 0.005 - TIP - lastTop) * down
      }
      const w = still ? 0 : smoothRun(ld, 2.2, 5)
      const a = t * 2.3
      const r = job.wallAt(shape, h, a) * w
      head.position.x = moving ? 0 : Math.sin(a) * r + PARK_X * clear
      yCar.position.z = moving ? 0 : Math.cos(a) * r + PARK_Z * clear
      spool.rotation.x = -t * 1.4 * run
      feed(head.position.x, zStage.position.y + HEAD_TOP, yCar.position.z)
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
  // the lens: with a fresh battery in, the barrel telescopes out in two rings,
  // the iris opens on the glass, the camera takes a shot (a quick blink of the
  // blades), and then it all closes and draws back in
  const lens = new Group() // the outer ring, out of the body
  lens.userData.live = true
  lens.add(cyl(0.28, 0.28, 0.16, dark, { pos: [0, 0, 0.0], rot: [Math.PI / 2, 0, 0], shadow: false }, 36))
  const inner = new Group() // the inner ring, out of the outer one
  inner.userData.live = true
  inner.add(cyl(0.22, 0.22, 0.16, body, { pos: [0, 0, 0.0], rot: [Math.PI / 2, 0, 0], shadow: false }, 32))
  // the glass, deep blue-grey with a small paper-white highlight: plain colours,
  // so they merge into the inner ring's one mesh
  inner.add(cyl(0.165, 0.165, 0.004, paint(0x26354a), { pos: [0, 0, 0.081], rot: [Math.PI / 2, 0, 0], shadow: false }, 32))
  inner.add(cyl(0.032, 0.032, 0.004, paint(0xf2efe4), { pos: [-0.06, 0.07, 0.0835], rot: [Math.PI / 2, 0, 0], scale: [1.5, 1, 0.8], shadow: false }, 16))
  // the iris: six flat blades, each a wedge from the rim to the centre, that draw
  // back toward the rim (and turn a little) to open
  const blade = new BufferGeometry().setFromPoints([new Vector3(0, 0, 0), new Vector3(Math.sin(0.58) * 0.165, Math.cos(0.58) * 0.165, 0), new Vector3(-Math.sin(0.58) * 0.165, Math.cos(0.58) * 0.165, 0)].map((v) => v.sub(new Vector3(0, 0.165, 0))))
  blade.computeVertexNormals()
  const blades = new InstancedMesh(blade, new MeshBasicMaterial({ side: DoubleSide }), 6)
  blades.position.z = 0.087
  const shade = [new Color(0x1b2027), new Color(0x262c34)]
  for (let i = 0; i < 6; i++) blades.setColorAt(i, shade[i % 2])
  inner.add(blades)
  const bm = new Matrix4()
  const bq = new Matrix4()
  const setIris = (open) => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + open * 0.5
      // the blade's base sits on the rim; it shrinks toward it as the iris opens
      bm.makeRotationZ(a).multiply(bq.makeTranslation(0, 0.165, 0)).multiply(bq.makeScale(1, Math.max(0.04, 1 - open), 1))
      blades.setMatrixAt(i, bm)
    }
    blades.instanceMatrix.needsUpdate = true
  }
  setIris(0)
  lens.add(inner)
  lens.position.set(0.2, Hc / 2, D / 2)
  g.add(lens)
  g.add(box(0.34, 0.14, 0.03, paint(0xf3f5f8), { pos: [-0.55, Hc - 0.18, D / 2 + 0.01] })) // flash
  g.add(cyl(0.07, 0.07, 0.06, clay(0x3a4048), { pos: [0.6, Hc + 0.03, 0] }, 18)) // shutter
  g.add(box(0.22, 0.03, 0.12, dark, { pos: [0.25, Hc + 0.015, 0] }))
  g.add(box(0.05, 0.55, 0.05, dark, { pos: [-W / 2 - 0.02, 0.3, 0.1], rot: [0, 0, 0.35] })) // strap
  return {
    group: g,
    size: [2.3, 1.4],
    workers: [
      { role: 'hammer', pos: [0.6, Hc, -0.05], rot: Math.PI * 0.9, speed: 0.7, hat: true },
      { role: 'point', pos: [-0.25, 0, D / 2 + 0.53], rot: Math.PI * 0.85 },
      { role: 'idle', pos: [0.75, 0, 0.95], rot: Math.PI * 1.15 },
    ],
    live(t, still, ld) {
      if (still) {
        // reduced motion: out, with the iris open, as it is for a shot
        lens.position.z = D / 2 + 0.08 + 0.12
        inner.position.z = 0.16
        setIris(1)
        return
      }
      // out over 0.8 s, the outer ring leading; the iris opens; a shot at 2.9 s; it
      // holds, closes at 4.4 s, and the barrel draws back in from 4.9 s
      lens.position.z = D / 2 + 0.08 + 0.12 * pulse(ld, 0.3, 0.5, 4.5, 0.5)
      inner.position.z = 0.16 * pulse(ld, 0.6, 0.5, 3.9, 0.5)
      const blink = ld.since > 2.9 && ld.since < 3.05 ? Math.sin(((ld.since - 2.9) / 0.15) * Math.PI) : 0
      setIris(pulse(ld, 1.15, 0.45, 2.8, 0.45) * (1 - blink))
    },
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
    label: [1.1, -0.1, 0.45],
    workers: [
      { role: 'push', pos: [0, 0, 0], path: [[-1.0, 0.47], [-0.2, 0.47]], rot: 0 },
      { role: 'lift', pos: [0.4, 0, 0.68], rot: Math.PI * 0.85, hat: true },
      { role: 'point', pos: [1.0, 0, 0.68], rot: -Math.PI * 0.75 },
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
    g.add(cyl(0.022, 0.022, 0.02, clay(cols[i]), { pos: [0.18 + dx, 0.135, -0.02 + dz] }, 10)),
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
  // the lid swings up on its back hinge when a new cartridge goes in
  const lid = new Group()
  lid.userData.live = true
  lid.position.set(-0.2, Hc + 0.01, -0.55)
  lid.add(cyl(0.5, 0.5, 0.04, clay(0xa9aeb5), { pos: [0, 0, 0.5] }, 40))
  lid.add(cyl(0.06, 0.06, 0.03, dark, { pos: [0, 0.03, 0.5] }, 16))
  g.add(lid)
  // under the lid, a disc on its spindle: it spins while the lid is up and
  // runs down to a stop as it shuts (hidden once shut, under the lid). Paper
  // grey with a darker hub and one faint sector so the spin reads; no marks.
  const spinner = new Group()
  spinner.userData.live = true
  spinner.position.set(-0.2, Hc + 0.004, -0.05)
  spinner.add(cyl(0.4, 0.4, 0.008, paint(0xd3d8de), { pos: [0, 0, 0] }, 40))
  const hub = cyl(0.07, 0.07, 0.016, paint(0x6b737d), { pos: [0, 0.004, 0], shadow: false }, 16)
  hub.userData.noEdges = true
  spinner.add(hub)
  const sector = box(0.26, 0.002, 0.07, paint(0xbcc2ca), { pos: [0.2, 0.005, 0], shadow: false })
  sector.userData.noEdges = true
  spinner.add(sector)
  g.add(spinner)
  const OPEN = [0.2, 1.3, 2.6, 1.3] // the lid's pulse: start, up, held, down
  const open = (x) => pulse({ since: x }, ...OPEN)
  const SPIN = 9 // rad/s with the lid fully up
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
      { role: 'point', pos: [W / 2 + 0.48, 0, -0.3], rot: -Math.PI * 0.6 },
    ],
    live(t, still, ld) {
      const k = open(ld.since)
      lid.rotation.x = -1.1 * k
      spinner.visible = k > 0.02
      if (still) return
      // the angle so far: the spin rate follows the lid, so it winds down as it shuts
      const end = Math.min(ld.since, OPEN.reduce((a, b) => a + b))
      let turned = 0
      for (let x = OPEN[0]; x < end; x += 0.05) turned += open(x) * 0.05
      spinner.rotation.y = -SPIN * turned
    },
  }
}

/* --------------------------------------------------------------- boeing */

// Boeing Australia: an open assembly bay for an uncrewed jet, a short runway behind
// it, and radar, comms and small server racks round it (src/world/airfield.js).
// No markings, names or logos. jet() and hangar() are the model seams here (the
// aircraft itself is airfield.js's mq28()); keep their returns ({ group, hatch,
// rudder } and { group }) and the plinth size, and the cues in live() keep working.
// Built along +x: the aircraft's nose faces the line (+x); it leaves backwards off
// the bay's back edge (-x) onto the runway.
function jet() {
  return mq28()
}

// the open bay: no roof or walls, just the floor's stand line and two workbenches
// along the back edge, clear of where the aircraft backs out
function hangar() {
  const g = new Group()
  g.add(box(1.7, 0.004, 0.04, clay(0xf2f4f7), { pos: [0.05, 0.002, 0], shadow: false }))
  const a = bench()
  a.group.position.set(0.75, 0, -0.78)
  g.add(a.group)
  const b = bench()
  b.group.position.set(-0.55, 0, -0.8)
  g.add(b.group)
  return { group: g }
}

function boeing() {
  const g = new Group()
  g.add(hangar().group)
  // two airframes take turns: one launches while the next comes up on the lift
  const planes = [jet(), jet()]
  for (const p of planes) {
    p.group.userData.live = true
    p.group.rotation.order = 'YZX'
    g.add(p.group)
  }
  planes[1].group.visible = false
  // the kit round the bay
  for (const [x, z, r] of KIT.racks) {
    const k = smallRack()
    k.group.position.set(x, -0.1, z)
    k.group.rotation.y = r
    g.add(k.group)
  }
  const rad = radar()
  rad.group.position.set(KIT.radar[0], -0.1, KIT.radar[1])
  g.add(rad.group)
  const com = comms()
  com.group.position.set(KIT.comms[0], -0.1, KIT.comms[1])
  g.add(com.group)
  const pose = {}
  // k < 1: still coming up on the bay's lift, under the floor (the plinth hides
  // what is below its top, so it surfaces fins first)
  const SUNK = 0.72 // deeper than the aircraft is tall
  const place = (p, at, k = 1) => {
    p.group.visible = at.on && k > 0.001
    p.group.position.set(at.x, at.y - SUNK * (1 - k), at.z)
    p.group.rotation.set(0, at.yaw, at.pitch)
    p.group.scale.setScalar(1)
  }
  const parked = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, on: true }
  const WATCH = LAUNCH_WATCH
  const watchPose = {}
  const watchAt = new Vector3()
  let lastLd = null
  return {
    group: g,
    size: [BAY.w, BAY.d],
    // the call-out hangs off the bay, not the mast's top, and toward the camera,
    // clear of the thesis board's (they collided on phones, where all show)
    label: [0.2, -0.45, 0.7],
    workers: [
      // the inspector walks across the nose with a clipboard, stopping at each end
      { role: 'patrol', pos: [1.05, 0, -0.45], path: [[1.05, -0.45], [1.05, 0.72]], stops: [[0, -Math.PI / 2], [1, -Math.PI / 2]], hat: true, phase: 12 },
      // at the first bench with a screwdriver
      { role: 'tinker', pos: [0.75, 0, -0.58], rot: Math.PI, hat: true },
      // kneeling by the nose gear with a wrench and the toolbox
      { role: 'fix', pos: [0.62, 0, 0.6], rot: Math.PI * 0.85, hat: true, phase: 6 },
    ],
    // the bench hand and the kneeling fitter stop to watch each launch roll and
    // climb away (last frame's delivery: before() runs ahead of live())
    before(t, still, wks) {
      for (const wk of [wks[1], wks[2]]) if (wk) wk.state.watch = null
      WATCH.k = 0
      WATCH.s = -1
      if (still || !lastLd || !wks[2]) return
      const s = lastLd.since
      const launching = ((lastLd.n % LAUNCH_EVERY) + LAUNCH_EVERY) % LAUNCH_EVERY === 0
      if (!launching || s < L.roll - 1 || s > L.lift + 6) return
      const p = launchPose(s, watchPose)
      watchAt.set(p.x, 0, p.z)
      g.localToWorld(watchAt)
      WATCH.x = watchAt.x
      WATCH.z = watchAt.z
      WATCH.s = s
      WATCH.k = smooth(L.roll - 0.6, L.roll + 0.6, s) * (1 - smooth(L.lift + 2.5, L.lift + 3.5, s))
      if (WATCH.k <= 0) return
      wks[1].state.watch = WATCH
      wks[2].state.watch = WATCH
    },
    live(t, still, ld) {
      lastLd = ld
      rad.spin.rotation.y = still ? 0.6 : t * 0.9
      // the mast talks to the aircraft harder from the roll until it's well up
      const talking = !still && ((ld.n % LAUNCH_EVERY) + LAUNCH_EVERY) % LAUNCH_EVERY === 0
      com.waves(t, still, talking ? smooth(L.roll - 0.5, L.roll + 0.5, ld.since) * (1 - smooth(L.lift + 3, L.lift + 5, ld.since)) : 0)
      if (still) {
        // reduced motion: one aircraft parked in the bay, its hatch shut
        place(planes[0], parked)
        planes[1].group.visible = false
        planes[0].hatch.rotation.x = 0
        setGear(planes[0], 0)
        setLights(planes[0], { strobe: false }) // lenses only: no flash, no beam
        for (const r of planes[0].rudders) r.rotation.y = 0
        return
      }
      const n = ld.n
      const s = ld.since
      const base = Math.floor(n / LAUNCH_EVERY)
      const pick = (k) => planes[((k % 2) + 2) % 2]
      const launching = ((n % LAUNCH_EVERY) + LAUNCH_EVERY) % LAUNCH_EVERY === 0
      const strobe = strobeAt(t)
      let worked
      if (launching) {
        // this delivery's aircraft goes; the next one rises in as it rolls
        worked = pick(base)
        place(worked, launchPose(s, pose))
        setGear(worked, pose.gear)
        // the landing lights' beam from lining up until just after lift-off
        setLights(worked, { strobe, beam: s > L.lined - 1.2 && s < L.lift + 0.5 })
        const fresh = pick(base + 1)
        // the next airframe's lights come on once this one has gone: one set at a time
        setLights(fresh, { strobe, on: s >= L.gone })
        place(fresh, parked, s < L.fresh ? 0 : smooth(0, 1, (s - L.fresh) / (L.freshUp * 1.5))) // a lift: eased both ends
        fresh.hatch.rotation.x = -1.25
        setGear(fresh, 0)
        for (const r of fresh.rudders) r.rotation.y = 0
      } else {
        worked = pick(base + 1)
        place(worked, parked)
        setGear(worked, 0)
        setLights(worked, { strobe })
        pick(base).group.visible = false
      }
      // the hatch stands open; the part goes in, it swings shut, the tails are
      // moved through a check, and it opens again (or stays shut for the launch)
      const shut = launching ? cue(ld, 0.2, 0.9) : pulse(ld, 0.2, 0.9, 5.5, 1.0)
      worked.hatch.rotation.x = -1.25 * (1 - shut)
      const swing = 0.4 * Math.sin((ld.since - 2.4) * 3.2) * pulse(ld, 2.4, 0.3, 2.0, 0.4)
      for (const r of worked.rudders) r.rotation.y = swing
    },
  }
}

/* --------------------------------------------------------------- garden */

// A limb from a to b: an open six-sided taper (its ends are always buried in a
// joint, a pot or a crown), so a few of them make a twisted trunk cheaply.
const UP = new Vector3(0, 1, 0)
function limb(a, b, r0, r1, mat) {
  const A = new Vector3(...a)
  const d = new Vector3(...b).sub(A)
  // run each end on by its radius, so a bend between two limbs never opens a gap
  const len = d.length()
  const mid = A.clone().addScaledVector(d, 0.5 + (r1 - r0) / 2 / len)
  const m = mesh(new CylinderGeometry(r1, r0, len + r0 + r1, 6, 1, true), mat, { pos: mid.toArray() })
  m.quaternion.copy(new Quaternion().setFromUnitVectors(UP, d.clone().normalize()))
  return m
}
// a leafy pad: a soft 80-face ball (no facet lines at 35 deg), squashed (sy)
// into a cloud pad and stretched (sx) a little wider than deep
const leaf = (r, mat, pos, sy = 1, sx = 1) => mesh(new IcosahedronGeometry(r, 1), mat, { pos, scale: [sx, sy, 1] })

// The garden: a wide plinth of pale gravel with a lemon tree, a bonsai and a
// raised bed. Its own spur brings a box of seedlings each cycle; the gardener
// (the spur's unpacker, factory.js) plants one in the bed, then waters the lemon,
// prunes the bonsai and works the bed. The watering can is the gardener's (workers.js).
export const GARDEN = {
  size: [1.54, 1.34],
  lemon: [0.45, -0.3],
  bonsai: [0.42, 0.36],
  tree: 1.25, // both trees' scale
  bed: [-0.2, -0.45], // the raised bed's centre; its soil top at BED_Y
  bedY: 0.075,
}
function garden() {
  const g = new Group()
  const bark = paint(0x6f6259)
  const [W, D] = GARDEN.size

  // a bed of pale gravel, and two stepping stones past the box drop to the bonsai
  g.add(box(W - 0.1, 0.012, D - 0.1, clay(0xd3d8de), { pos: [0, 0.006, 0], shadow: false }))
  const stone = clay(0xb7bec6)
  for (const [x, z, r] of [[-0.1, 0.24, 0.062], [0.04, 0.15, 0.058]]) {
    g.add(cyl(r, r, 0.016, stone, { pos: [x, 0.02, z], shadow: false }, 6))
  }

  // the raised bed: a timber box of dark soil, four seedlings come up in it
  const [ex, ez] = GARDEN.bed
  g.add(box(0.54, 0.07, 0.22, paint(0x8a7766), { pos: [ex, 0.035, ez] }))
  const soil = box(0.49, 0.006, 0.17, paint(0x5e5550), { pos: [ex, 0.07, ez], shadow: false })
  soil.userData.noEdges = true
  g.add(soil)
  const sprouts = []
  for (const [x, s] of [[-0.18, 1], [-0.06, 0.8], [0.06, 1.1], [0.18, 0.9]]) {
    const geo = new IcosahedronGeometry(0.028 * s, 0)
    geo.scale(1.2, 0.7, 1.2)
    geo.translate(ex + x, GARDEN.bedY + 0.022 * s, ez)
    sprouts.push(geo)
  }
  const leafy = paint(0x6c8a5f)
  const sp = mesh(mergeGeometries(sprouts), leafy, { shadow: false })
  sp.userData.noEdges = true
  g.add(sp)

  // the lemon tree, back right: a terracotta pot, a round crown and seven lemons
  // (each tree is built at its own spot's origin, then set down and scaled)
  const plot = ([x, z]) => {
    const o = new Group()
    o.position.set(x, 0, z)
    o.scale.setScalar(GARDEN.tree)
    g.add(o)
    return o
  }
  const lt = plot(GARDEN.lemon)
  const lx = 0, lz = 0
  lt.add(cyl(0.085, 0.065, 0.12, paint(0xb38a74), { pos: [lx, 0.06, lz] }, 12))
  // it grows from the pot's soil: a sapling, then the crown fills, then the fruit
  const joint = (parent, [x, y, z], [px, py, pz] = [0, 0, 0]) => {
    const j = new Group()
    j.userData.live = true
    j.userData.cast = true
    j.position.set(x - px, y - py, z - pz)
    parent.add(j)
    return j
  }
  const L0 = [lx, 0.115, lz]
  const lemon = joint(lt, L0)
  lemon.add(limb([0, -0.005, 0], [0, 0.085, 0], 0.014, 0.011, bark))
  const R = 0.115, cy = 0.29
  const crown = joint(lemon, [lx, cy - 0.09, lz], L0) // swells up from its foot
  crown.add(leaf(R, leafy, [0, 0.09, 0], 0.95))
  const lemons = []
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + 0.5 // a golden-angle walk round the crown
    const y = cy - 0.03 + 0.07 * Math.sin(i * 1.9)
    const rr = Math.sqrt(Math.max(0, 1 - ((y - cy) / (R * 0.95)) ** 2)) * R * 1.06 // proud of the leaves
    const geo = new IcosahedronGeometry(0.021, 0)
    geo.scale(1, 1.2, 1)
    geo.translate(Math.cos(a) * rr, y - cy, Math.sin(a) * rr)
    lemons.push(geo)
  }
  const fruit = mesh(mergeGeometries(lemons), paint(0xcdb862), { shadow: false })
  fruit.userData.noEdges = true // twenty facets each would ink as a cage
  const ripe = joint(crown, [0, 0.09, 0]) // out through the leaves from the crown's middle
  ripe.add(fruit)

  // the bonsai, front right: a glazed tray on a low slab, a twisted trunk and
  // three flat cloud pads of a dark pine green
  const bt = plot(GARDEN.bonsai)
  const bx = 0, bz = 0
  bt.add(box(0.3, 0.025, 0.18, clay(0x8f98a2), { pos: [bx, 0.0125, bz] }))
  bt.add(box(0.23, 0.04, 0.13, paint(0x55657a), { pos: [bx, 0.045, bz] }))
  const t0 = [bx - 0.03, 0.065, bz], t1 = [bx + 0.03, 0.12, bz + 0.01], t2 = [bx - 0.035, 0.175, bz - 0.01], t3 = [bx + 0.005, 0.22, bz]
  // each length of trunk is hinged on the one below, so the tree grows from the
  // tray up: a bend, the next bend, and the pads opening at their ends
  const pine = paint(0x4f6651)
  const less = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const O = [0, 0, 0]
  const b1 = joint(bt, t0)
  b1.add(limb(O, less(t1, t0), 0.022, 0.017, bark))
  const side = [bx + 0.09, 0.15, bz + 0.02]
  const b2 = joint(b1, t1, t0) // the side branch and its pad
  b2.add(limb(O, less(side, t1), 0.01, 0.007, bark), leaf(0.065, pine, less([bx + 0.1, 0.16, bz + 0.02], t1), 0.38, 1.25))
  const b3 = joint(b1, t1, t0)
  b3.add(limb(O, less(t2, t1), 0.017, 0.013, bark))
  const p3 = joint(b3, t2, t1)
  p3.add(leaf(0.07, pine, less([bx - 0.055, 0.19, bz - 0.01], t2), 0.36, 1.25))
  const b4 = joint(b3, t2, t1)
  b4.add(limb(O, less(t3, t2), 0.013, 0.01, bark))
  const p4 = joint(b4, t3, t2)
  p4.add(leaf(0.06, pine, less([bx + 0.005, 0.245, bz], t3), 0.42, 1.15))

  const size = (o, k) => {
    o.visible = k > 0.01
    o.scale.setScalar(Math.max(0.001, k))
  }
  return {
    group: g,
    size: GARDEN.size,
    label: [0.1, 0.0, 0.0],
    // Both trees grow up once a delivery, on the gardener's round (GARDEN_TEND in
    // factory.js; ld.since runs 3.3 s behind its times). The lemon tree dies back
    // to a sapling as they walk over, and grows and fruits once it is watered. The
    // bonsai is cut back, top first, while they prune it, then grows from the tray
    // up. Reduced motion, and before the first delivery: both full grown.
    live(t, still, ld) {
      const s = still ? Infinity : ld.since
      const grown = s === Infinity
      const w = grown ? 1 : 1 - smooth(3.9, 5.4, s) + smooth(8.2, 13.5, s)
      const c = grown ? 1 : 1 - smooth(3.7, 5.1, s) + smooth(9.4, 16, s)
      const f = grown ? 1 : 1 - smooth(3.5, 4.2, s) + smooth(15.5, 18.5, s)
      size(lemon, 0.45 + 0.55 * w)
      size(crown, 0.35 + 0.65 * c)
      size(ripe, f < 0.01 ? 0 : 0.6 + 0.4 * f)
      // cut(a): gone by a; grow(a, b): back between a and b
      const g2 = (cut, a, b) => (grown ? 1 : 1 - smooth(cut, cut + 0.5, s) + smooth(a, b, s))
      size(p4, g2(15.2, 28.5, 31.5))
      size(b4, g2(16.0, 26.5, 29.5))
      size(p3, g2(16.8, 25.5, 28.5))
      size(b3, g2(17.6, 23.5, 27))
      size(b2, 0.6 + 0.4 * g2(18.4, 21.5, 25))
      size(b1, 0.8 + 0.2 * g2(18.8, 20, 24))
    },
  }
}

export const builders = {
  henry,
  boeing,
  work,
  thesis,
  fortus,
  blockchain,
  homelab,
  printer,
  digicam,
  lifting,
  console: consoleBox,
  garden,
  buddy,
  fitquest,
}

// Where each object stands in the world (x, z). The camera looks from +x +z.
// where the aircraft is while it rolls and climbs away, and how much to watch it
// (k, 0..1): the Boeing bay's builder sets it each frame, before the workers
// update, and the commons' people turn to it (world.js)
export const LAUNCH_WATCH = { k: 0, x: 0, z: 0, s: -1 } // s: seconds since the part went in, -1 off a launch

export const layout = {
  henry: [0, 0.12],
  thesis: [-3.6, -4.4],
  fortus: [-0.5, -4.5],
  blockchain: [4.3, -4.4],
  work: [5.7, -1.0],
  printer: [5.45, 1.9],
  homelab: [1.75, -4.45], // between Fortus and the coin, clear of the airfield's view
  digicam: [-3.3, 4.9],
  lifting: [-0.3, 5.0],
  console: [2.6, 4.9], // west a little, to make room for Buddy's spur
  buddy: [5.55, 4.0], // the front-right corner, its spur round the loop's corner to the kiosk
  fitquest: [-5.72, 4.45], // the front-left corner, south of the commons, its spur round to the squat rack
  garden: [-2.51, 1.26], // inside the loop, south-west of the office: far enough south that its left partition hides none of it from the home view
  boeing: [-6.5, -2.9], // the hangar: 2.4 x 1.8, open toward the line (+x) and the camera (+z)
}
