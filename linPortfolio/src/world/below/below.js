// Below the lab: the room under the floor, where the projects' back ends live. Its
// own scene, drawn by the lab's renderer and camera, one level at a time (world.js,
// "levels"), and its own chunk, loaded the first time someone goes down.
//
// It stands at ORIGIN, far off to one side: the clay's materials are shared with the
// lab, and at night they look their lamplight up by place on the lab's floor
// (night.js), so a room at the lab's own coordinates would catch the lab's lamps.
// Otherwise it shares the lab's coordinates and its zone's footprint (lift.js), one
// storey down, so what stands here is straight under what it serves up there.
// world.js adds ORIGIN to the camera.
import { Box3, Color, DirectionalLight, ExtrudeGeometry, Shape, Group, HemisphereLight, LineBasicMaterial, MeshBasicMaterial, PlaneGeometry, RepeatWrapping, Scene, Vector3 } from 'three'
import { ACCENT, CSS, FONT, INK, LAMP, box, clay, cyl, mergeStatic, mesh, paint, rbox, textTexture, textured } from '../kit.js'
import { createWorker, workerMeshes } from '../workers.js'
import { createInk } from '../ink.js'
import { createBatches } from '../batch.js'
import { ZONE } from '../lift.js'
import { DROP, FLOOR_Y, LIFT, RAMP, liftAt, rideAt, slopeY } from '../descent.js'
import { belt } from '../factory.js'
import { lapsRamp, liftCar } from '../hatch.js'
import { builds } from '../../content.js'
import { places, stations } from './stations.js'

export const ORIGIN = new Vector3(60, 0, -60)

const T = 0.16
const X0 = ZONE.x0 + T // the room inside its walls, which are cut low, and only the two at the back
const X1 = ZONE.x1
const Z0 = ZONE.z0 + T
const Z1 = ZONE.z1
const W = X1 - X0
const D = Z1 - Z0
const CX = (X0 + X1) / 2
const CZ = (Z0 + Z1) / 2
const H = 1.6
const TREAD = 0x7f8892 // the belts' grey: the one dark accent on clay

// The ground round the room, hatched like cut earth on a section drawing
function groundTexture() {
  const tex = textTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = CSS.paper
    ctx.fillRect(0, 0, w, h)
    // lines along x: they slant across the screen from the house view
    ctx.fillStyle = `${CSS.line}0.09)`
    ctx.fillRect(0, 0, w, 3)
  })
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(800, 800)
  return tex
}

// the same half-unit grid as the lab's floor
function floorTexture() {
  const tex = textTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = CSS.surface
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i <= 4; i++) {
      ctx.fillStyle = CSS.line + (i % 4 === 0 ? '0.14)' : '0.06)')
      ctx.fillRect(i * 64, 0, 2, h)
      ctx.fillRect(0, i * 64, w, 2)
    }
  })
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(W / 2, D / 2)
  return tex
}

// posts that hold the lab up, cut at the walls' height
const POSTS = [[-2.2, 0.6], [4.4, 0.6]]
function shell() {
  const g = new Group()
  const wall = clay(0xdfe3e8)
  g.add(rbox(W + T, FLOOR_Y, D + T, 0.03, clay(0xe3e7ec), { pos: [CX - T / 2, FLOOR_Y / 2, CZ - T / 2] }))
  g.add(box(W + T, H, T, wall, { pos: [CX - T / 2, FLOOR_Y + H / 2, Z0 - T / 2] }))
  g.add(box(T, H, D, wall, { pos: [X0 - T / 2, FLOOR_Y + H / 2, CZ] }))
  // the cut tops, dark as a section is
  const top = paint(TREAD)
  g.add(box(W + T, 0.03, T, top, { pos: [CX - T / 2, FLOOR_Y + H + 0.015, Z0 - T / 2], shadow: false }))
  g.add(box(T, 0.03, D, top, { pos: [X0 - T / 2, FLOOR_Y + H + 0.015, CZ], shadow: false }))
  for (const [x, z] of POSTS) {
    g.add(box(0.26, H, 0.26, wall, { pos: [x, FLOOR_Y + H / 2, z] }))
    g.add(box(0.26, 0.03, 0.26, top, { pos: [x, FLOOR_Y + H + 0.015, z], shadow: false }))
  }
  return g
}

// The cable tray round both walls, with a drop to a run along the floor for each
// station, and risers through the floor to the lab
const TRAY_Y = 1.24
function trays() {
  const g = new Group()
  const metal = clay(0xb9c0c8)
  const blue = paint(ACCENT)
  const grey = paint(TREAD)
  const bz = Z0 + 0.13
  const bx = X0 + 0.13
  const x1 = X1 - 1.2
  const z1 = Z1 - 0.8
  const mx = (X0 + x1) / 2
  const mz = (Z0 + z1) / 2
  g.add(box(x1 - X0, 0.03, 0.22, metal, { pos: [mx, TRAY_Y, bz] }))
  g.add(box(0.22, 0.03, z1 - Z0 - 0.24, metal, { pos: [bx, TRAY_Y, mz + 0.12] }))
  const cable = (w, h, d, mat, pos) => {
    const m = box(w, h, d, mat, { pos, shadow: false })
    m.userData.noEdges = true
    g.add(m)
  }
  const C = 0.035
  for (const [mat, off] of [[blue, 0.055], [grey, -0.035]]) {
    cable(x1 - X0 - 0.2, C, C, mat, [mx, TRAY_Y + 0.03, bz + off])
    cable(C, C, z1 - Z0 - 0.2, mat, [bx + off, TRAY_Y + 0.03, mz])
  }
  const rise = FLOOR_Y + H - TRAY_Y
  for (const x of [-5.6, -0.5, 1.75, 4.6]) cable(C, rise, C, blue, [x, TRAY_Y + rise / 2, bz + 0.055])
  const fall = TRAY_Y - FLOOR_Y
  const fy = FLOOR_Y + 0.012
  // a drop and a floor run to each station
  const feed = (x, to) => {
    cable(C, fall, C, blue, [x, FLOOR_Y + fall / 2, bz + 0.055])
    cable(C, 0.02, to - bz, blue, [x, fy, (bz + to) / 2])
  }
  for (const id of ['how-thesis', 'how-fitquest', 'how-blockchain']) feed(places[id][0] + 0.8, -4.4)
  feed(2.43, 4.1) // this website's, between the two at the back
  cable(C, fall, C, blue, [bx + 0.055, FLOOR_Y + fall / 2, 3.1])
  cable(-7.6 - bx, 0.02, C, blue, [(bx - 7.6) / 2, fy, 3.1])
  return g
}

// Wall lights: lit at night, as every LAMP in the world is
function lights() {
  const g = new Group()
  const one = (w, d, x, z) => {
    const m = box(w, 0.07, d, paint(LAMP), { pos: [x, FLOOR_Y + 0.86, z], shadow: false })
    g.add(m)
  }
  for (const x of [-6.6, -4.6, -1.7, 1.1, 3.2, 5.6]) one(0.5, 0.04, x, Z0 + 0.02)
  for (const z of [-3.4, -0.8, 1.8, 5.2]) one(0.04, 0.5, X0 + 0.02, z)
  return g
}

// The ways back up (descent.js), cut at the walls' height: the ramp with its belt, and
// the goods lift in its frame. y here is the room's own.
const CUT_Y = FLOOR_Y + H // the ramp and what rides on it start here
const RAMP_TOP = RAMP.z0 + (DROP - CUT_Y) / Math.tan(-Math.atan2(slopeY(1) - slopeY(0), 1))
function rampUp() {
  const g = new Group()
  const len = RAMP.z1 - RAMP_TOP
  // a wedge, its section drawn along z
  const wedge = new Shape()
  wedge.moveTo(0, 0)
  wedge.lineTo(len, 0)
  wedge.lineTo(0, CUT_Y - FLOOR_Y)
  const geo = new ExtrudeGeometry(wedge, { depth: RAMP.x1 - RAMP.x0, bevelEnabled: false }).rotateY(-Math.PI / 2)
  g.add(mesh(geo, clay(0xc9d0d8), { pos: [RAMP.x1, FLOOR_Y, RAMP_TOP] }))
  const slope = Math.hypot(len, CUT_Y - FLOOR_Y)
  const b = lapsRamp(slope, RAMP_TOP)
  b.position.y += DROP
  g.add(b)
  const flat = belt(RAMP.end - RAMP.z1, { endA: false })
  flat.rotation.y = -Math.PI / 2
  flat.position.set(RAMP.x, FLOOR_Y, (RAMP.end + RAMP.z1) / 2)
  g.add(flat)
  // cleats on the walkway beside the belt, and a rail
  const post = clay(0x7d858f)
  const pitch = Math.atan2(CUT_Y - FLOOR_Y, len)
  for (let i = 1; i < 9; i++) {
    const z = RAMP_TOP + (len * i) / 9
    const m = box(0.34, 0.012, 0.03, paint(TREAD), { pos: [RAMP.x0 + 0.21, DROP + slopeY(z) + 0.006, z], rot: [pitch, 0, 0], shadow: false })
    m.userData.noEdges = true
    g.add(m)
  }
  for (const k of [0.04, 0.5, 0.96]) {
    const z = RAMP_TOP + len * k
    g.add(cyl(0.014, 0.014, 0.32, post, { pos: [RAMP.x0 + 0.03, DROP + slopeY(z) + 0.16, z], shadow: false }, 6))
  }
  g.add(box(0.03, 0.025, slope * 0.94, post, { pos: [RAMP.x0 + 0.03, DROP + slopeY(RAMP_TOP + len / 2) + 0.32, RAMP_TOP + len / 2], rot: [pitch, 0, 0], shadow: false }))
  // where the belt ends: the store, with a dark mouth
  g.add(box(0.62, 0.72, 0.62, clay(0xd3d8de), { pos: [RAMP.x, FLOOR_Y + 0.36, RAMP.end + 0.31] }))
  const mouth = box(0.42, 0.34, 0.012, paint(0x4a525d), { pos: [RAMP.x, FLOOR_Y + 0.42, RAMP.end - 0.004], shadow: false })
  mouth.userData.noEdges = true
  g.add(mouth)
  return g
}
function liftFrame() {
  const g = new Group()
  const post = clay(0x9aa2ab)
  const x = LIFT.w / 2 + 0.04
  const z = LIFT.d / 2 + 0.04
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      g.add(box(0.06, H, 0.06, post, { pos: [LIFT.x + sx * x, FLOOR_Y + H / 2, LIFT.z + sz * z] }))
      g.add(box(0.06, 0.02, 0.06, paint(TREAD), { pos: [LIFT.x + sx * x, FLOOR_Y + H + 0.01, LIFT.z + sz * z], shadow: false }))
    }
  for (const y of [0.55, 1.1]) g.add(box(LIFT.w + 0.08, 0.04, 0.04, post, { pos: [LIFT.x, FLOOR_Y + y, LIFT.z - z], shadow: false }))
  g.add(box(LIFT.w + 0.14, 0.03, LIFT.d + 0.14, paint(TREAD), { pos: [LIFT.x, FLOOR_Y + 0.015, LIFT.z], shadow: false }))
  return g
}

// Every step's name, on one sheet, so all the signs are one draw call
const SIGN = { w: 1.02, h: 0.24, cols: 3, rows: 8 }
function signSheet() {
  const names = []
  const tex = textTexture(1024, 640, (ctx, w, h) => {
    ctx.fillStyle = CSS.surface
    ctx.fillRect(0, 0, w, h)
  })
  const mat = textured(tex)
  const draw = () => {
    const ctx = tex.image.getContext('2d')
    ctx.fillStyle = CSS.surface
    ctx.fillRect(0, 0, 1024, 640)
    ctx.fillStyle = CSS.ink
    ctx.font = `600 52px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    names.forEach((n, i) => ctx.fillText(n, ((i % SIGN.cols) + 0.5) * (1024 / SIGN.cols), (Math.floor(i / SIGN.cols) + 0.5) * 80 + 3, 326))
    tex.needsUpdate = true
  }
  return {
    draw,
    sign(name) {
      const i = names.push(name) - 1
      const geo = new PlaneGeometry(SIGN.w, SIGN.h)
      const uv = geo.attributes.uv
      for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % SIGN.cols) + uv.getX(k)) / SIGN.cols, 1 - (Math.floor(i / SIGN.cols) + 1 - uv.getY(k)) / SIGN.rows)
      const m = mesh(geo, mat, { rot: [-0.45, 0, 0], shadow: false })
      m.userData.noEdges = true
      return m
    },
  }
}

// day and night: down here the lights are always on, so night only dims and warms it
const HEMI = [new Color(0xffffff), new Color(0xc3cede), new Color(0xa9b3be), new Color(0x33405a)]
const SUN = [new Color(0xffffff), new Color(0xffd6a0)]
const GROUND = [new Color(0xffffff), new Color(0x2a3446)]

const STILL = 32 * 3 + 9.5 // the reduced-motion frame: boxes on the belt, the lift down with its load

export function createBelow() {
  const scene = new Scene()
  scene.background = new Color(CSS.paper)
  const room = new Group()
  room.position.copy(ORIGIN).setY(-DROP)
  scene.add(room)

  const hemi = new HemisphereLight(0xffffff, 0xa9b3be, 2.2)
  const sun = new DirectionalLight(0xffffff, 1.15)
  sun.position.set(-5, 14, 8).add(ORIGIN)
  sun.target.position.copy(ORIGIN)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 })
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.03
  scene.add(hemi, sun, sun.target)

  const ground = mesh(new PlaneGeometry(400, 400), new MeshBasicMaterial({ map: groundTexture(), polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 }), { rot: [-Math.PI / 2, 0, 0], shadow: false })
  ground.userData.noEdges = true
  room.add(ground)
  const floor = mesh(new PlaneGeometry(W, D), textured(floorTexture()), { pos: [CX, FLOOR_Y + 0.002, CZ], rot: [-Math.PI / 2, 0, 0], shadow: false })
  floor.userData.noEdges = true
  room.add(floor)

  const ink = (opacity) => new LineBasicMaterial({ color: INK, transparent: true, opacity })
  const fixed = new Group()
  fixed.add(shell(), trays(), lights())
  room.add(fixed)
  mergeStatic(fixed, ink(0.6))
  const up = { id: 'up', root: new Group(), ink: ink(0.7), hover: 0 }
  up.root.add(rampUp(), liftFrame())
  const { car, load } = liftCar()
  car.position.set(LIFT.x, 0, LIFT.z)
  up.root.add(car)
  // what rides the belt down
  const PARCELS = 6
  const parcels = Array.from({ length: PARCELS }, () => {
    const p = new Group()
    p.userData.live = true
    p.add(box(0.26, 0.2, 0.24, paint(0xc9b48f), { pos: [0, 0.1, 0] }))
    up.root.add(p)
    return p
  })
  room.add(up.root)
  mergeStatic(up.root, up.ink)
  up.root.traverse((o) => o.isMesh && (o.userData.itemId = 'up'))
  up.anchor = new Vector3(RAMP.x0, CUT_Y - 0.5, 0.6).add(room.position)

  // the stations: how each thing was built (stations.js)
  const PLINTH = 0.1
  const sheet = signSheet()
  const signs = new Group()
  const entries = [up]
  const lives = []
  const crew = []
  for (const { id } of builds) {
    const made = stations[id]?.()
    if (!made) continue
    const [x, z, k] = places[id]
    const [w, d] = made.size.map((v) => v * k)
    const root = new Group()
    root.position.set(x, FLOOR_Y, z)
    root.add(rbox(w, PLINTH, d, 0.05, clay(0xe3e7ec), { pos: [0, PLINTH / 2, 0] }))
    made.group.position.y = PLINTH
    made.group.scale.setScalar(k)
    root.add(made.group)
    for (const [name, sx] of made.signs) {
      const s = sheet.sign(name)
      s.position.set(x + sx * k, FLOOR_Y + PLINTH + 0.11, z + d / 2 - 0.13)
      s.scale.setScalar(k * 0.92)
      signs.add(s)
    }
    for (const o of made.workers) crew.push({ hat: true, ...o, pos: [x + o.pos[0] * k, z + o.pos[1] * k], y: FLOOR_Y + PLINTH })
    const e = { id, root, ink: ink(0.7), hover: 0 }
    room.add(root)
    mergeStatic(root, e.ink)
    root.traverse((o) => o.isMesh && (o.userData.itemId = id))
    room.updateMatrixWorld(true)
    e.bounds = new Box3().setFromObject(root)
    e.bounds.translate(ORIGIN.clone().negate())
    e.anchor = new Vector3(x + ORIGIN.x, e.bounds.max.y + 0.2, z + ORIGIN.z)
    entries.push(e)
    lives.push(made.live)
  }
  room.add(signs)
  mergeStatic(signs, ink(0.6))
  sheet.draw()
  document.fonts?.load(`600 52px ${FONT}`).then(sheet.draw, () => {})

  // a small night shift
  const hand = ({ y = FLOOR_Y, ...o }) => Object.assign(createWorker({ hat: true, perch: true, ...o, pos: [o.pos[0], y, o.pos[1]] }), { y })
  const workers = [
    hand({ role: 'patrol', pos: [5.6, 0.0], path: [[5.6, 0.0], [-1.7, 0.0], [-1.7, -1.7]], stops: [[0, Math.PI / 2], [1, Math.PI], [2, Math.PI]], phase: 4 }),
    hand({ role: 'inspect', pos: [1.75, 1.75], rot: -Math.PI / 2 }), // by the lift
    ...crew.map(hand),
  ]
  for (const w of workers) room.add(w.group)
  const figures = workerMeshes()
  figures.meshes.forEach((m) => scene.add(m))
  scene.updateMatrixWorld(true)
  const lines = createInk(scene)
  const batch = createBatches(scene)

  return {
    scene,
    entries,
    // what the overview fits, in the lab's coordinates
    box: new Box3(new Vector3(X0 - T, -DROP, Z0 - T), new Vector3(X1, FLOOR_Y + H - DROP, Z1)),
    // T: the factory's clock; downAt: the boxes on the belt down (factory.js)
    update(t, still, T, downAt) {
      if (still) T = STILL
      for (const f of lives) f(T)
      const lift = liftAt(T)
      car.position.y = DROP + lift.y + 0.02
      car.visible = car.position.y < CUT_Y - 0.1
      load.visible = lift.loaded
      parcels.forEach((p) => (p.visible = false))
      let n = 0
      for (const s of downAt(T)) {
        const at = rideAt(s)
        if (at.y + DROP > CUT_Y + 0.2 || n >= PARCELS) continue
        const p = parcels[n++]
        p.visible = true
        p.position.set(RAMP.x, DROP + at.y, at.z)
        p.rotation.x = at.pitch
      }
      for (const w of workers) {
        w.state.still = still
        w.update(still ? 0 : t)
        w.group.position.y = w.y
      }
      scene.updateMatrixWorld()
      figures.sync()
      lines.sync()
      batch.sync()
    },
    // k: 0 day, 1 night; sky: the lab's background, already faded
    setNight(k, sky) {
      scene.background.copy(sky)
      ground.material.color.lerpColors(GROUND[0], GROUND[1], k)
      hemi.color.lerpColors(HEMI[0], HEMI[1], k)
      hemi.groundColor.lerpColors(HEMI[2], HEMI[3], k)
      hemi.intensity = 2.2 + (0.95 - 2.2) * k
      sun.color.lerpColors(SUN[0], SUN[1], k)
      sun.intensity = 1.15 + (0.6 - 1.15) * k
    },
  }
}
