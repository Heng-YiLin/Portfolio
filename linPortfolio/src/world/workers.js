// The little workers. One figure (body, head, hard hat, two arms, two legs) whose
// limbs pivot at the shoulders and hips; each role is a small procedural loop.
// Geometry and materials are shared, so 30 workers cost very little.
import { BoxGeometry, CapsuleGeometry, CylinderGeometry, Group, SphereGeometry, Vector3 } from 'three'
import { ACCENT, mesh, paint } from './kit.js'

const H = 1 // figure is built 1 unit tall at scale 1, then scaled by SIZE
export const SIZE = 0.36 // worker height in world units

const geo = {
  body: new CapsuleGeometry(0.15, 0.2, 3, 8),
  head: new SphereGeometry(0.12, 12, 8),
  hat: new SphereGeometry(0.135, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
  brim: new CylinderGeometry(0.17, 0.17, 0.018, 14),
  limb: new CapsuleGeometry(0.055, 0.2, 2, 6),
  crate: new BoxGeometry(0.34, 0.24, 0.26),
  tool: new BoxGeometry(0.05, 0.22, 0.05),
}
const mats = {
  body: paint(0x55606d), // muted slate: readable on the pale floor, not a black silhouette
  skin: paint(0xd9dee4),
  hat: paint(ACCENT),
  henry: paint(ACCENT),
  hair: paint(0x26303b),
  crate: paint(0xc9b48f),
  tool: paint(0x3a4450),
}

function figure({ henry = false } = {}) {
  const root = new Group()
  const body = mesh(geo.body, henry ? mats.henry : mats.body, { pos: [0, 0.5, 0] })
  const head = new Group()
  head.position.set(0, 0.86, 0)
  head.add(mesh(geo.head, mats.skin))
  if (henry) {
    // Henry: no hard hat, dark hair, blue jumper
    head.add(mesh(geo.hat, mats.hair, { pos: [0, 0.01, -0.01], scale: [0.95, 0.75, 0.95] }))
  } else {
    head.add(mesh(geo.hat, mats.hat, { pos: [0, 0.03, 0] }))
    head.add(mesh(geo.brim, mats.hat, { pos: [0, 0.03, 0.02] }))
  }
  const limb = (x, y, m) => {
    const pivot = new Group()
    pivot.position.set(x, y, 0)
    pivot.add(mesh(geo.limb, m, { pos: [0, -0.15, 0] }))
    root.add(pivot)
    return pivot
  }
  const armL = limb(-0.2, 0.68, henry ? mats.henry : mats.body)
  const armR = limb(0.2, 0.68, henry ? mats.henry : mats.body)
  const legL = limb(-0.08, 0.3, mats.body)
  const legR = limb(0.08, 0.3, mats.body)
  root.add(body, head)
  root.traverse((o) => {
    if (o.isMesh) o.userData.noEdges = true
  })
  return { root, body, head, armL, armR, legL, legR }
}

const tmp = new Vector3()

/**
 * A worker. role: type | sit | hammer | walk | carry | climb | point | push | lift | idle.
 * pos: [x, y, z] in the item's local space; rot: facing (radians about y, 0 faces +z).
 * path: [[x, z], [x, z]] for walk/carry/push (walks there and back);
 * climb: { from, to } heights for climb.
 */
export function createWorker({ role = 'idle', pos = [0, 0, 0], rot = 0, path, climb, henry = false, phase = Math.random() * 10, speed = 1 }) {
  const f = figure({ henry })
  const g = new Group()
  g.add(f.root)
  g.scale.setScalar(SIZE / H)
  g.position.set(...pos)
  g.rotation.y = rot
  g.userData.live = true
  const base = new Vector3(...pos)

  let crate = null
  if (role === 'carry') {
    crate = mesh(geo.crate, mats.crate, { pos: [0, 0.6, 0.28] })
    crate.userData.noEdges = true
    f.root.add(crate)
  }
  if (role === 'hammer') {
    const tool = mesh(geo.tool, mats.tool, { pos: [0, -0.32, 0.06], rot: [Math.PI / 2, 0, 0] })
    tool.userData.noEdges = true
    f.armR.add(tool)
  }
  if (role === 'sit' || role === 'type') {
    // seated: thighs forward, body a little lower
    f.legL.rotation.x = f.legR.rotation.x = -1.45
    f.root.position.y = -0.12
  }

  const legs = (s, amp) => {
    f.legL.rotation.x = Math.sin(s) * amp
    f.legR.rotation.x = -Math.sin(s) * amp
  }

  function update(t) {
    const p = t * speed + phase
    switch (role) {
      case 'type':
      case 'sit': {
        f.armL.rotation.x = -1.25 + Math.sin(p * 13) * 0.08
        f.armR.rotation.x = -1.25 + Math.sin(p * 13 + 1.7) * 0.08
        f.head.rotation.x = 0.12 + Math.sin(p * 0.7) * 0.05
        break
      }
      case 'hammer': {
        // a sharp down-stroke, a slow lift
        const c = (p * 1.6) % 1
        const k = c < 0.2 ? c / 0.2 : 1 - (c - 0.2) / 0.8
        f.armR.rotation.x = -2.7 + k * 1.6
        f.armL.rotation.x = -0.5
        f.body.position.y = 0.5 - k * 0.02
        break
      }
      case 'walk':
      case 'carry':
      case 'push': {
        const [a, b] = path
        const len = Math.hypot(b[0] - a[0], b[1] - a[1])
        const v = role === 'push' ? 0.12 : 0.28
        const s = (p * v) / len
        const leg = s % 2 < 1 ? s % 1 : 1 - (s % 1) // ping-pong 0..1
        const forward = s % 2 < 1
        const e = leg * leg * (3 - 2 * leg) // ease at the turns
        g.position.set(a[0] + (b[0] - a[0]) * e, base.y, a[1] + (b[1] - a[1]) * e)
        g.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]) + (forward ? 0 : Math.PI)
        const stride = p * 9
        legs(stride, 0.55)
        if (role === 'walk') {
          f.armL.rotation.x = -Math.sin(stride) * 0.45
          f.armR.rotation.x = Math.sin(stride) * 0.45
        } else {
          f.armL.rotation.x = f.armR.rotation.x = role === 'push' ? -1.5 : -1.2
          f.body.rotation.x = role === 'push' ? 0.25 : 0
        }
        f.root.position.y = Math.abs(Math.sin(stride)) * 0.025
        break
      }
      case 'climb': {
        const k = (Math.sin(p * 0.6) + 1) / 2
        g.position.y = climb.from + (climb.to - climb.from) * k
        const s = p * 5
        f.armL.rotation.x = -2.6 + Math.sin(s) * 0.3
        f.armR.rotation.x = -2.6 - Math.sin(s) * 0.3
        legs(s, 0.35)
        break
      }
      case 'point': {
        f.armR.rotation.x = -2.1 + Math.sin(p * 1.3) * 0.15
        f.armR.rotation.z = 0.2
        f.armL.rotation.x = -0.2
        f.head.rotation.y = Math.sin(p * 0.5) * 0.3
        f.root.position.y = Math.abs(Math.sin(p * 2)) * 0.015
        break
      }
      case 'lift': {
        const k = (Math.sin(p * 1.8) + 1) / 2
        f.armL.rotation.x = f.armR.rotation.x = -0.3 - k * 2.2
        f.body.position.y = 0.5 + k * 0.01
        break
      }
      default: {
        // idle: weight shift and a look around
        f.root.position.y = Math.sin(p * 1.5) * 0.01
        f.head.rotation.y = Math.sin(p * 0.4) * 0.5
        f.armL.rotation.x = Math.sin(p * 0.9) * 0.08
        f.armR.rotation.x = -Math.sin(p * 0.9) * 0.08
      }
    }
  }
  update(0)
  return { group: g, update, position: () => g.getWorldPosition(tmp) }
}
