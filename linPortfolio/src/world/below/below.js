// Below the lab: the room under the floor, where the projects' back ends live. Its
// own scene, drawn by the lab's renderer and camera, one level at a time (world.js,
// "levels"), and its own chunk, loaded the first time someone goes down.
//
// It stands at ORIGIN (room.js), far off to one side: the clay's materials are shared with the
// lab, and at night they look their lamplight up by place on the lab's floor
// (night.js), so a room at the lab's own coordinates would catch the lab's lamps.
// Otherwise it shares the lab's coordinates and its zone's footprint (lift.js), one
// storey down, so what stands here is straight under what it serves up there.
// world.js adds ORIGIN to the camera.
import { Box3, ExtrudeGeometry, Group, LineBasicMaterial, PlaneGeometry, Shape, Vector3 } from 'three'
import { ACCENT, FONT, INK, box, clay, cyl, mergeStatic, mesh, paint, rbox } from '../kit.js'
import { createWorker, workerMeshes } from '../workers.js'
import { createInk } from '../ink.js'
import { createBatches } from '../batch.js'
import { DROP, FLOOR_Y, LIFT, RAMP, liftAt, slopeY } from '../descent.js'
import { belt } from '../factory.js'
import { lapsRamp, liftCar } from '../hatch.js'
import { builds } from '../../content.js'
import { places, stations } from './stations.js'
import { RAMP_H, createLines } from './lines.js'
import { CZ, D, H, ORIGIN, T, TREAD, W, X0, X1, Z0, Z1, createRoom, lights, shell, signSheet } from './room.js'

const POSTS = [[-2.2, -0.65], [4.4, 0.6]] // they hold the lab up, cut at the walls' height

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
  feed(2.45, 4.1) // this website's, between the two at the back
  cable(C, fall, C, blue, [bx + 0.055, FLOOR_Y + fall / 2, 3.1])
  cable(-7.6 - bx, 0.02, C, blue, [(bx - 7.6) / 2, fy, 3.1])
  return g
}

// The ways back up (descent.js), cut at the walls' height: the ramp with its belt, and
// the goods lift in its frame. y here is the room's own.
const CUT_Y = FLOOR_Y + RAMP_H // the ramp and what rides on it start here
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
  const flat = belt(RAMP.end - RAMP.z1, { endA: false, endB: false, legs: false }) // and on round the room (lines.js)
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
  g.add(box(LIFT.w - 0.14, 0.17, LIFT.d - 0.12, clay(0xb9c0c8), { pos: [LIFT.x, FLOOR_Y + 0.115, LIFT.z] })) // it comes down onto this, level with the belts
  return g
}

const STILL = 32 * 3 + 9.5 // the reduced-motion frame: boxes on the belt, the lift down with its load

// rampFrom: when the ramp's boxes leave the lab's line (factory.js)
export function createBelow(rampFrom) {
  const { scene, room, setNight } = createRoom()

  const ink = (opacity) => new LineBasicMaterial({ color: INK, transparent: true, opacity })
  const fixed = new Group()
  const lines = createLines(rampFrom)
  fixed.add(shell(POSTS), trays(), lights(), lines.fixed)
  room.add(fixed)
  mergeStatic(fixed, ink(0.6))
  room.add(lines.goods)
  mergeStatic(lines.goods, ink(0.7))
  const up = { id: 'up', root: new Group(), ink: ink(0.7), hover: 0 }
  up.root.add(rampUp(), liftFrame())
  const { car, setLoad } = liftCar()
  car.position.set(LIFT.x, 0, LIFT.z)
  up.root.add(car)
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
      s.position.set(x + sx * k, FLOOR_Y + PLINTH + 0.135, z + d / 2 - 0.15)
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
    lives.push((T) => made.live(lines.fed(id, T))) // its round starts as its part goes in
  }
  room.add(signs)
  mergeStatic(signs, ink(0.6))
  sheet.draw()
  document.fonts?.load(`600 64px ${FONT}`).then(sheet.draw, () => {})

  // a small night shift
  const hand = ({ y = FLOOR_Y, ...o }) => Object.assign(createWorker({ hat: true, perch: true, ...o, pos: [o.pos[0], y, o.pos[1]] }), { y })
  const workers = [
    hand({ role: 'patrol', pos: [4.8, -0.1], path: [[4.8, -0.1], [-5.8, -0.1]], stops: [[0, Math.PI], [1, Math.PI]], phase: 4 }),
    hand({ role: 'inspect', pos: [1.75, 1.75], rot: -Math.PI / 2 }), // by the lift
    ...crew.map(hand),
  ]
  const unpackers = lines.hands.map(hand)
  workers.push(...unpackers)
  for (const w of workers) room.add(w.group)
  const figures = workerMeshes()
  figures.meshes.forEach((m) => scene.add(m))
  scene.updateMatrixWorld(true)
  const inked = createInk(scene)
  const batch = createBatches(scene)

  return {
    scene,
    entries,
    // what the overview fits, in the lab's coordinates
    box: new Box3(new Vector3(X0 - T, -DROP, Z0 - T), new Vector3(X1, FLOOR_Y + H - DROP, Z1)),
    // T: the factory's clock
    update(t, still, T) {
      if (still) T = STILL
      for (const f of lives) f(T)
      const lift = liftAt(T)
      car.position.y = DROP + lift.y + 0.02
      car.visible = car.position.y < FLOOR_Y + H - 0.1
      setLoad(lift.load)
      lines.update(T, unpackers)
      for (const w of workers) {
        w.state.still = still
        w.update(still ? 0 : t)
        w.group.position.y = w.y
      }
      scene.updateMatrixWorld()
      figures.sync()
      inked.sync()
      batch.sync()
    },
    setNight,
  }
}
