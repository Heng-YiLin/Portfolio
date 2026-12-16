// The little workers: clean pictogram people. Every figure is identical, one flat
// unlit ink colour with smooth rounded parts and no outlines or details, so they read
// as signs standing in the clay world. Limbs pivot at the shoulders and hips; each
// role is a small procedural loop. Figures are drawn instanced: each body part of
// every worker is one InstancedMesh (see workerMeshes), fed from the placeholder
// objects in each figure's hierarchy, so 50 workers cost a handful of draw calls.
import { BoxGeometry, CapsuleGeometry, Group, InstancedMesh, MeshBasicMaterial, Object3D, SphereGeometry, Vector3 } from 'three'
import { INK, paint } from './kit.js'

const H = 1 // figure is built 1 unit tall, then scaled by SIZE
export const SIZE = 0.36 // worker height in world units
const TORSO_Y = 0.56 // the torso spans 0.34 to 0.78
// Joints sit inside the torso, and each limb's round top cap is centred on its
// pivot, so however far a limb swings its end stays a circle inside the body: one
// shape, never a gap. Only the head floats (the pictogram look).
const SHOULDER = { x: 0.098, y: 0.665 }
const HIP = { x: 0.056, y: 0.44 }
const ARM = { r: 0.045, l: 0.26 } // capsule radius and straight length
const LEG = { r: 0.05, l: HIP.y - 0.05 } // the foot's cap just touches the floor

const geo = {
  head: new SphereGeometry(0.1, 14, 9),
  torso: new CapsuleGeometry(0.11, 0.22, 3, 12),
  arm: new CapsuleGeometry(ARM.r, ARM.l, 3, 8),
  leg: new CapsuleGeometry(LEG.r, LEG.l, 3, 8),
  crate: new BoxGeometry(0.34, 0.24, 0.26),
  tool: new BoxGeometry(0.05, 0.22, 0.05),
}
const ink = new MeshBasicMaterial({ color: INK })
const mats = { crate: paint(0xc9b48f) }

// every placed part, by kind; workerMeshes() turns them into instanced meshes
let slots = { head: [], torso: [], arm: [], leg: [], crate: [], tool: [] }
function part(kind, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const o = new Object3D()
  o.position.set(...pos)
  o.rotation.set(...rot)
  slots[kind].push(o)
  return o
}

function figure() {
  const root = new Group()
  const body = part('torso', [0, TORSO_Y, 0])
  // the head floats just clear of the body, as on a sign
  const head = new Group()
  head.position.set(0, 0.92, 0)
  head.add(part('head'))
  const limb = (kind, x, y, l, splay) => {
    const pivot = new Group()
    pivot.position.set(x, y, 0)
    pivot.rotation.z = splay
    pivot.add(part(kind, [0, -l / 2, 0])) // its top cap's centre on the pivot
    root.add(pivot)
    return pivot
  }
  // arms hang a touch out from the body so they read beside it
  const armL = limb('arm', -SHOULDER.x, SHOULDER.y, ARM.l, -0.14)
  const armR = limb('arm', SHOULDER.x, SHOULDER.y, ARM.l, 0.14)
  const legL = limb('leg', -HIP.x, HIP.y, LEG.l, 0)
  const legR = limb('leg', HIP.x, HIP.y, LEG.l, 0)
  root.add(body, head)
  return { root, body, head, armL, armR, legL, legR }
}

/**
 * The draw side of every worker made so far: one InstancedMesh per part kind.
 * Call sync() each frame after the scene's world matrices are up to date.
 */
export function workerMeshes() {
  const sets = Object.entries(slots)
    .filter(([, list]) => list.length)
    .map(([kind, list]) => {
      const im = new InstancedMesh(geo[kind], kind === 'crate' ? mats.crate : ink, list.length)
      im.castShadow = true
      im.frustumCulled = false // the instances move about
      im.userData.noEdges = true
      im.raycast = () => {}
      return { im, list }
    })
  slots = { head: [], torso: [], arm: [], leg: [], crate: [], tool: [] }
  return {
    meshes: sets.map((s) => s.im),
    sync() {
      for (const { im, list } of sets) {
        for (let i = 0; i < list.length; i++) im.setMatrixAt(i, list[i].matrixWorld)
        im.instanceMatrix.needsUpdate = true
      }
    },
  }
}

const tmp = new Vector3()

/**
 * A worker. role: type | sit | hammer | walk | carry | climb | point | push | lift | idle.
 * pos: [x, y, z] in the item's local space; rot: facing (radians about y, 0 faces +z).
 * path: [[x, z], [x, z]] for walk/carry/push (walks there and back);
 * climb: { from, to } heights for climb.
 */
export function createWorker({ role = 'idle', pos = [0, 0, 0], rot = 0, path, climb, phase = Math.random() * 10, speed = 1 }) {
  const f = figure()
  const g = new Group()
  g.add(f.root)
  g.scale.setScalar(SIZE / H)
  g.position.set(...pos)
  g.rotation.y = rot
  g.userData.live = true
  const base = new Vector3(...pos)

  let crate = null
  if (role === 'carry') {
    crate = part('crate', [0, 0.6, 0.28])
    f.root.add(crate)
  }
  if (role === 'hammer') {
    f.armR.add(part('tool', [0, -0.3, 0.06], [Math.PI / 2, 0, 0]))
  }
  if (role === 'sit' || role === 'type') {
    // seated: thighs forward, body a little lower
    f.legL.rotation.x = f.legR.rotation.x = -1.45
    f.root.position.y = 0.18 - HIP.y // keeps the hips at seat height
  }

  const state = {} // set from outside for the haul and station roles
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
        f.body.position.y = TORSO_Y - k * 0.02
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
      case 'haul': {
        // moved from outside (factory.js): walks when state.moving, holds a box when state.carrying
        const stride = p * 10
        legs(stride, state.moving ? 0.55 : 0)
        if (state.carrying) f.armL.rotation.x = f.armR.rotation.x = -1.2
        else {
          f.armL.rotation.x = state.moving ? -Math.sin(stride) * 0.45 : 0
          f.armR.rotation.x = state.moving ? Math.sin(stride) * 0.45 : 0
        }
        f.root.position.y = state.moving ? Math.abs(Math.sin(stride)) * 0.025 : 0
        break
      }
      case 'station': {
        // unpacking at a spur's end: state.reach 0..1 brings both arms forward
        const r = state.reach ?? 0
        f.armL.rotation.x = f.armR.rotation.x = -0.15 - r * 1.25
        f.armL.rotation.z = -0.05
        f.armR.rotation.z = 0.05
        f.head.rotation.x = 0.1 + r * 0.25
        f.body.rotation.x = r * 0.12
        f.root.position.y = Math.sin(p * 1.5) * 0.006
        break
      }
      case 'ride': {
        // standing on a moving belt: knees soft, arms out a little for balance
        f.armL.rotation.z = -0.25 + Math.sin(p * 1.1) * 0.05
        f.armR.rotation.z = 0.25 - Math.sin(p * 1.1) * 0.05
        f.root.position.y = Math.sin(p * 2.2) * 0.008
        f.head.rotation.y = Math.sin(p * 0.35) * 0.6
        break
      }
      case 'operate': {
        // at a control desk: taps buttons, every few seconds pulls the lever
        const c = (p * 0.25) % 1
        const pull = c > 0.8 ? Math.sin(((c - 0.8) / 0.2) * Math.PI) : 0
        f.armL.rotation.x = -1.1 + Math.max(0, Math.sin(p * 6)) * 0.18
        f.armR.rotation.x = -1.15 - pull * 0.6
        f.body.rotation.x = 0.08 + pull * 0.06
        f.head.rotation.x = 0.25
        break
      }
      case 'lift': {
        const k = (Math.sin(p * 1.8) + 1) / 2
        f.armL.rotation.x = f.armR.rotation.x = -0.3 - k * 2.2
        f.body.position.y = TORSO_Y + k * 0.01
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
  return { group: g, update, state, position: () => g.getWorldPosition(tmp) }
}
