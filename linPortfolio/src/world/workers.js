// The little workers: clean pictogram people. Every figure is identical, one flat
// unlit ink colour with smooth rounded parts and no outlines or details, so they read
// as signs standing in the clay world. At Henry's request some carry simple props:
// a hard hat, a clipboard and pencil, a wrench or screwdriver, a toolbox. Limbs pivot at the shoulders and hips; each
// role is a small procedural loop. Figures are drawn instanced: each body part of
// every worker is one InstancedMesh (see workerMeshes), fed from the placeholder
// objects in each figure's hierarchy, so 50 workers cost a handful of draw calls.
import { BoxGeometry, CapsuleGeometry, CylinderGeometry, Group, InstancedMesh, MeshBasicMaterial, Object3D, SphereGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { INK, clay, paint } from './kit.js'

const H = 1 // figure is built 1 unit tall, then scaled by SIZE
export const SIZE = 0.36 // worker height in world units
const TORSO_Y = 0.56 // the torso spans 0.34 to 0.78
// Joints sit inside the torso, and each limb's round top cap is centred on its
// pivot, so however far a limb swings its end stays a circle inside the body: one
// shape, never a gap. Only the head floats (the pictogram look).
// The figure's build: 0 the original slim figure, 0.5 mild, 1 bold. It widens
// the torso towards a flatter, squarer shoulder line, sets the arms out to
// match, and lifts the hard hat a touch so the head reads clearly under it.
// No new triangles or draw calls whatever the value.
export const FIGURE_BOLD = 1
const BUILD = FIGURE_BOLD
const SHOULDER = { x: 0.098 + 0.03 * BUILD, y: 0.665 }
const HIP = { x: 0.056, y: 0.44 }
const ARM = { r: 0.045, l: 0.26 } // capsule radius and straight length
const LEG = { r: 0.05, l: HIP.y - 0.05 } // the foot's cap just touches the floor
const KNEE = LEG.l / 2 // thigh and shin, for the figures that kneel

// the torso's shoulder line, with no new triangles: the capsule widened more
// towards its top, and its top cap flattened so the shoulders square off
function shoulders(g) {
  if (!BUILD) return g
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const up = Math.min(1, Math.max(0, (y + 0.1) / 0.25)) // 0 low in the body, 1 at the shoulders
    const k = 1 + BUILD * (0.06 + 0.22 * up * up * (3 - 2 * up))
    p.setX(i, p.getX(i) * k)
    p.setZ(i, p.getZ(i) * (1 + 0.05 * BUILD))
    if (y > 0.11) p.setY(i, 0.11 + (y - 0.11) * (1 - 0.4 * BUILD))
  }
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

const geo = {
  head: new SphereGeometry(0.1, 14, 9),
  torso: shoulders(new CapsuleGeometry(0.11, 0.22, 3, 8)), // the outline comes from the caps' profile, not the sides
  arm: new CapsuleGeometry(ARM.r, ARM.l, 2, 6), // unlit ink: only the outline shows, so few sides will do
  leg: new CapsuleGeometry(LEG.r, LEG.l, 2, 6),
  crate: new BoxGeometry(0.34, 0.24, 0.26),
  tool: new BoxGeometry(0.05, 0.22, 0.05), // the hammer; scaled down, a pencil or a screwdriver
  // the props: a hard hat (a dome and a brim) sat on the head, a clipboard, an
  // open-ended wrench along -y from the hand, and a toolbox
  // a hard hat: a tall dome over the head's top half, a short peak in front, a
  // narrow rim round the sides and back, and a ridge from front to back
  hat: mergeGeometries([
    new SphereGeometry(0.113, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.18, 1.04),
    new CylinderGeometry(0.122, 0.122, 0.012, 18).scale(1 + 0.1 * BUILD, 1, 1.04 + 0.1 * BUILD), // the rim, wider as built up
    new CylinderGeometry(0.16, 0.16, 0.012, 14, 1, false, -Math.PI / 2, Math.PI).scale(0.76 + 0.06 * BUILD, 1, 1).translate(0, 0.002, 0),
    new BoxGeometry(0.026, 0.024, 0.2).translate(0, 0.128, 0),
  ]),
  board: new BoxGeometry(0.17, 0.22, 0.016),
  wrench: mergeGeometries([
    new BoxGeometry(0.035, 0.2, 0.02).translate(0, -0.1, 0),
    new BoxGeometry(0.1, 0.035, 0.02).translate(0, -0.215, 0),
    new BoxGeometry(0.025, 0.05, 0.02).translate(-0.0375, -0.255, 0),
    new BoxGeometry(0.025, 0.05, 0.02).translate(0.0375, -0.255, 0),
  ]),
  toolbox: mergeGeometries([new BoxGeometry(0.46, 0.22, 0.24).translate(0, 0.11, 0), new BoxGeometry(0.2, 0.04, 0.04).translate(0, 0.26, 0)]),
  // the gardener's watering can, built hanging from the hand (its top at y 0):
  // a round body, a handle up to the grip and a long spout forward (+z)
  can: mergeGeometries([
    new CylinderGeometry(0.07, 0.075, 0.14, 10).translate(0, -0.13, 0),
    new BoxGeometry(0.03, 0.06, 0.03).translate(0, -0.03, 0),
    new CylinderGeometry(0.014, 0.018, 0.2, 5).rotateX(-1.0).translate(0, -0.11, 0.13),
  ]),
}
const ink = new MeshBasicMaterial({ color: INK })
const mats = {
  crate: paint(0xc9b48f),
  hat: clay(0xeef1f4), // around the paper tone, so it reads against the ink
  board: paint(0xe4e8ec),
  wrench: clay(0x8c949e),
  toolbox: clay(0x6d757e),
  can: paint(0x6d8a7a),
}
const PROPS = new Set(['hat', 'board', 'wrench', 'toolbox', 'can']) // small: no shadows

// every placed part, by kind; workerMeshes() turns them into instanced meshes
const noSlots = () => Object.fromEntries(Object.keys(geo).map((k) => [k, []]))
let slots = noSlots()
function part(kind, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
  const o = new Object3D()
  o.position.set(...pos)
  o.rotation.set(...rot)
  o.scale.setScalar(scale)
  slots[kind].push(o)
  return o
}

// a prop of the figures' kind placed in the world on its own (the gardener's can,
// put down): scaled as a figure is, drawn with the figures' instances
export function prop(kind, pos, rot = [0, 0, 0]) {
  const o = part(kind, pos, rot, SIZE / H)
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
      const im = new InstancedMesh(geo[kind], mats[kind] ?? ink, list.length)
      im.castShadow = !PROPS.has(kind)
      im.frustumCulled = false // the instances move about
      im.userData.noEdges = true
      im.raycast = () => {}
      return { im, list }
    })
  slots = noSlots()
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
const smooth = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
const lerp = (a, b, k) => a + (b - a) * k
// a slow ease-in-out from 0 to 1 over [start, start + dur] seconds after a delivery
// (as cue() in items.js); before any delivery, since is Infinity and it rests at 1
const cue = (ld, start, dur) => smooth(start, start + dur, ld.since)
const NO_LOAD = { since: Infinity, n: 0 }
// the shorter way round from angle a to b
const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k

// A patrol's timetable: walk each leg of the path and back, stopping 6 s at each
// stop ([pointIndex, yaw]) on the way out and on the way back.
const PATROL_V = 0.24
function patrolPlan(path, stops = []) {
  const legs = []
  const at = new Map(stops.map(([i, yaw]) => [i, yaw]))
  const order = [...path.keys(), ...[...path.keys()].reverse().slice(1, -1)]
  order.forEach((i, j) => {
    const a = path[i]
    const b = path[order[(j + 1) % order.length]]
    const c = path[order[(j - 1 + order.length) % order.length]]
    const heading = Math.atan2(b[0] - a[0], b[1] - a[1])
    const from = Math.atan2(a[0] - c[0], a[1] - c[1])
    if (at.has(i)) legs.push({ walk: false, a, dur: 6, yaw: at.get(i), from, on: heading })
    legs.push({ walk: true, a, b, dur: Math.hypot(b[0] - a[0], b[1] - a[1]) / PATROL_V })
  })
  return { legs, period: legs.reduce((s, l) => s + l.dur, 0) }
}

// A script's timetable (commons.js): holds and walks laid end to end over a
// period. Each hold knows where the figure stands before sitting down and after
// getting up (the walks either side), so a seated pose can ease in and out.
function scriptPlan(steps) {
  let t0 = 0
  const segs = steps.map((s) => {
    const seg = { ...s, t0, t1: s.to }
    if (s.walk) {
      const legs = []
      let len = 0
      for (let i = 1; i < s.walk.length; i++) {
        const [a, b] = [s.walk[i - 1], s.walk[i]]
        const l = Math.hypot(b[0] - a[0], b[1] - a[1])
        legs.push({ a, b, s0: len, l, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) })
        len += l
      }
      Object.assign(seg, { legs, len })
    }
    t0 = s.to
    return seg
  })
  const n = segs.length
  segs.forEach((seg, i) => {
    seg.prev = segs[(i - 1 + n) % n]
    seg.next = segs[(i + 1) % n]
  })
  return { segs, period: t0 }
}
const SEATED = new Set(['type', 'listen'])
const SIT_T = 0.7 // seconds to sit down or stand up

/**
 * A worker. role: type | sit | hammer | walk | carry | climb | point | push | lift | idle.
 * pos: [x, y, z] in the item's local space; rot: facing (radians about y, 0 faces +z).
 * path: [[x, z], [x, z]] for walk/carry/push (walks there and back);
 * climb: { from, to } heights for climb.
 */
export function createWorker({ role = 'idle', pos = [0, 0, 0], rot = 0, path, climb, stops, aim = 0, hat = false, phase, speed = 1, perch = false, script, bend = false, garden = false }) {
  // a fixed phase from where it stands, so every run (and every seek) looks the same
  phase ??= (((pos[0] * 7.13 + pos[2] * 3.71) % 10) + 10) % 10
  const f = figure()
  const g = new Group()
  g.add(f.root)
  g.scale.setScalar(SIZE / H)
  g.position.set(...pos)
  g.rotation.y = rot
  g.userData.live = true
  const base = new Vector3(...pos)
  let sched = null

  let crate = null
  if (role === 'carry') {
    crate = part('crate', [0, 0.6, 0.28])
    f.root.add(crate)
  }
  if (role === 'hammer') {
    f.armR.add(part('tool', [0, -0.3, 0.06], [Math.PI / 2, 0, 0]))
  }
  if (hat) f.head.add(part('hat', [0, 0.012 + 0.022 * BUILD, 0], [-0.06, 0, 0])) // built up: more of the head under the brim
  if (role === 'inspect' || role === 'patrol' || role === 'notes' || script?.some((x) => x.pose === 'notes')) {
    // a clipboard held at the chest, tilted up to be read, and a pencil
    f.root.add(part('board', [-0.02, 0.5, 0.2], [-1.0, 0, 0.12]))
    f.armR.add(part('tool', [0, -0.31, 0.02], [0.5, 0, 0], 0.45))
  }
  // a kneeler's legs bend at the knee: each straight leg is swapped for a thigh
  // and a shin, the leg's length split in two
  let knees = null
  let feet = [f.legL.children[0], f.legR.children[0]] // the parts whose ends touch the ground
  if (role === 'fix') {
    f.armR.add(part('wrench', [0, -0.3, 0.01], [0.3, 0, 0]))
    g.add(part('toolbox', [0.5, 0, 0.05], [0, 0.4, 0]))
  }
  // bend: a figure that squats (Fit-Quest's member) gets the kneeler's legs too
  if (role === 'fix' || bend || garden) {
    knees = [f.legL, f.legR].map((pivot) => {
      pivot.children[0].scale.setScalar(0.0001) // the straight leg, put away
      const seg = (parent) => {
        const p = new Group()
        const c = part('leg', [0, -KNEE / 2, 0])
        c.scale.set(1, KNEE / LEG.l, 1)
        p.add(c)
        parent.add(p)
        return p
      }
      const thigh = seg(pivot)
      const shin = seg(thigh)
      shin.position.y = -KNEE
      return { thigh, shin }
    })
    feet = knees.flatMap((k) => [k.thigh.children[0], k.shin.children[0]])
  }
  if (role === 'ladder') f.armR.add(part('wrench', [0, -0.3, 0.01], [0.2, 0, 0]))
  if (role === 'tinker') f.armR.add(part('tool', [0, -0.37, 0.0], [0, 0, 0], 0.55)) // the screwdriver, on along the arm
  // the gardener (a station's unpacker, factory.js): secateurs in the right hand,
  // and the watering can in the left while state.hold is 1
  let can = null
  if (garden) {
    f.armR.add(part('tool', [0, -0.34, 0.03], [0.6, 0, 0], 0.4))
    can = part('can', [0, -ARM.l - ARM.r, 0])
    f.armL.add(can)
  }
  if (role === 'sit' || role === 'type') {
    // seated: thighs forward, body a little lower
    f.legL.rotation.x = f.legR.rotation.x = -1.45
    f.root.position.y = 0.18 - HIP.y // keeps the hips at seat height
  }

  const plan = role === 'script' ? scriptPlan(script) : null
  const hasBoard = !!script?.some((x) => x.pose === 'notes')
  let seatK = 0 // a script figure's sitting: 0 standing, 1 seated
  const state = { ld: NO_LOAD } // set from outside: haul and station moves, and ld (factory.loads) for watchers
  // writing on the clipboard: the pencil hand makes small strokes, head down
  const write = (p, k = 1) => {
    f.armR.rotation.x = lerp(-0.3, -0.98 + Math.sin(p * 6.5) * 0.05, k)
    f.armR.rotation.z = lerp(0.14, -0.32 + Math.sin(p * 2.9) * 0.05, k)
  }
  const holdBoard = () => {
    f.armL.rotation.x = -0.95
    f.armL.rotation.z = 0.32
  }
  // on one knee (k = 1) or standing (k = 0): the back thigh straight down to its
  // knee on the floor, that shin flat behind; the front thigh level, its shin down
  // to a planted foot
  const kneel = (k) => {
    const [front, back] = knees
    f.root.position.y = KNEE * (Math.cos((Math.PI / 2) * k) - 1) // keeps both the knee and the foot down as it bends
    front.thigh.rotation.x = (-Math.PI / 2) * k
    front.shin.rotation.x = (Math.PI / 2) * k
    back.thigh.rotation.x = 0
    back.shin.rotation.x = (Math.PI / 2) * k
    f.body.rotation.x = 0.08 * k
  }
  // walking legs swing as a pair; the body drops by what the swing lifts the feet,
  // so the leading and trailing feet stay on the ground
  const legs = (s, amp) => {
    const a = Math.sin(s) * amp
    f.legL.rotation.x = a
    f.legR.rotation.x = -a
    f.root.position.y = -LEG.l * (1 - Math.cos(a))
  }

  function roleUpdate(t) {
    const p = t * speed + phase
    switch (role) {
      case 'type':
      case 'sit': {
        // state.rest (0..1): turned away from the keys (Henry's chat), the hands
        // drop to the lap, the left one gestures now and then
        const r = state.rest ?? 0
        const gest = Math.max(0, Math.sin(p * 1.2)) * r
        f.armL.rotation.x = lerp(-1.25 + Math.sin(p * 13) * 0.08, -0.6 - gest * 0.5, r)
        f.armR.rotation.x = lerp(-1.25 + Math.sin(p * 13 + 1.7) * 0.08, -0.6, r)
        f.head.rotation.x = lerp(0.12 + Math.sin(p * 0.7) * 0.05, -0.04, r)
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
        f.body.position.y = TORSO_Y + Math.abs(Math.sin(p * 2)) * 0.012 // a bounce in the body, feet planted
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
        // a rep, set from outside (items.js, Fit-Quest): press 0..1 raises both
        // arms overhead; hold 0..1 takes them up and back to a bar on the
        // shoulders; squat 0..1 bends the knees (a figure built with bend), the
        // feet planted under the hips. Only for a figure built with bend.
        if (!bend) break
        f.body.rotation.x = 0
        const pr = state.press ?? 0
        const ho = state.hold ?? 0
        if (pr > 0 || ho > 0) {
          f.armL.rotation.x = f.armR.rotation.x = lerp(lerp(f.armR.rotation.x, -1.1 - 1.9 * pr, Math.min(1, pr * 4)), -2.3, ho)
          f.armL.rotation.z = -0.14 - 0.35 * ho
          f.armR.rotation.z = 0.14 + 0.35 * ho
        } else {
          f.armL.rotation.z = -0.14
          f.armR.rotation.z = 0.14
        }
        {
          const a = 1.1 * (state.squat ?? 0)
          for (const k of knees) {
            k.thigh.rotation.x = -a
            k.shin.rotation.x = 2 * a
          }
          if (a > 0) {
            f.root.position.y = -2 * KNEE * (1 - Math.cos(a))
            f.body.rotation.x = 0.25 * a
          }
        }
        break
      }
      case 'station': {
        // unpacking at a spur's end: state.reach 0..1 brings both arms forward
        const r = state.reach ?? 0
        f.armL.rotation.x = f.armR.rotation.x = -0.15 - r * 1.25
        f.armL.rotation.z = -0.05
        f.armR.rotation.z = 0.05
        f.head.rotation.x = 0.1 + r * 0.25 - (state.look ?? 0) * 0.55 // look: 0..1, up at something overhead
        f.body.rotation.x = r * 0.12
        f.body.position.y = TORSO_Y + Math.sin(p * 1.5) * 0.006
        // walking: a carry station's worker taking the part to the machine (factory.js)
        legs(state.step ?? 0, 0.4 * (state.walking ?? 0))
        // the gardener's work between boxes: kneel (0..1, on one knee), the can in the
        // left hand (hold), watering (water), snipping at the bonsai (prune) and
        // working the bed's soil (pat), each 0..1
        if (garden) {
          const kn = state.kneel ?? 0
          if (kn > 0) kneel(kn)
          else for (const q of knees) q.thigh.rotation.x = q.shin.rotation.x = 0
          can.scale.setScalar(state.hold ? 1 : 0.0001)
          const wa = state.water ?? 0
          const pr = state.prune ?? 0
          const pa = state.pat ?? 0
          const pick = state.pick ?? 0 // down to the can on the ground
          if (wa > 0) {
            // the can held out and tipped: the arm forward, a slow pour
            f.armL.rotation.x = lerp(f.armL.rotation.x, -0.95 + Math.sin(p * 1.3) * 0.08, wa)
            f.armL.rotation.z = lerp(f.armL.rotation.z, 0.12, wa)
            f.head.rotation.x = lerp(f.head.rotation.x, 0.3, wa)
          }
          if (pr > 0) {
            // both hands in the pads, the secateurs closing in short snips
            const snip = Math.max(0, Math.sin(p * 5.5)) * 0.1
            f.armR.rotation.x = lerp(f.armR.rotation.x, -1.05 - snip, pr)
            f.armR.rotation.z = lerp(f.armR.rotation.z, -0.18, pr)
            f.armL.rotation.x = lerp(f.armL.rotation.x, -0.95, pr)
            f.armL.rotation.z = lerp(f.armL.rotation.z, 0.2, pr)
            f.head.rotation.x = lerp(f.head.rotation.x, 0.35, pr)
            f.body.rotation.x = lerp(f.body.rotation.x, 0.1, pr)
          }
          if (pa > 0) {
            // on one knee at the bed, the hands taking turns at the soil
            f.armL.rotation.x = lerp(f.armL.rotation.x, -0.85 + Math.sin(p * 3) * 0.12, pa)
            f.armR.rotation.x = lerp(f.armR.rotation.x, -0.85 - Math.sin(p * 3) * 0.12, pa)
            f.head.rotation.x = lerp(f.head.rotation.x, 0.4, pa)
          }
          if (pick > 0) {
            f.armL.rotation.x = lerp(f.armL.rotation.x, -0.55, pick)
            f.head.rotation.x = lerp(f.head.rotation.x, 0.35, pick)
          }
        }
        // wave: 0..1, the right arm up and waving from the shoulder (the drone pad)
        const w = state.wave ?? 0
        if (w > 0) {
          f.armR.rotation.x = lerp(f.armR.rotation.x, -2.75, w)
          f.armR.rotation.z = lerp(f.armR.rotation.z, 0.3 + Math.sin(t * 9) * 0.32, w)
        }
        break
      }
      case 'ride': {
        // standing on a moving belt: knees soft, arms out a little for balance
        f.armL.rotation.z = -0.25 + Math.sin(p * 1.1) * 0.05
        f.armR.rotation.z = 0.25 - Math.sin(p * 1.1) * 0.05
        f.body.position.y = TORSO_Y + Math.sin(p * 2.2) * 0.008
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
      case 'inspect': {
        // at the coin scanner's lamp (state.ld is Blockchain Buster's): looks up as
        // it lights, nods on green; on red turns to point at the returns cage; then
        // writes it down. Between coins, the odd note and a look about.
        const ld = state.ld
        const red = ld.n % 4 === 2 // as rejected() in items.js
        const up = cue(ld, 2.6, 0.4) * (1 - cue(ld, 5.0, 0.6))
        const turn = red ? cue(ld, 3.5, 0.7) * (1 - cue(ld, 5.6, 0.8)) : 0
        const nod = red ? 0 : Math.sin(smooth(3.4, 4.6, ld.since) * Math.PI * 4) * 0.16
        const writing = cue(ld, 5.2, 0.5) * (1 - cue(ld, 9.5, 0.6))
        const idleNote = (1 - up) * (1 - writing) * smooth(0.55, 0.7, Math.sin(p * 0.35) * 0.5 + 0.5)
        g.rotation.y = lerp(rot, aim, turn)
        holdBoard()
        write(p, Math.max(writing, idleNote))
        const point = red ? cue(ld, 3.9, 0.5) * (1 - cue(ld, 5.2, 0.5)) : 0
        if (point > 0) {
          f.armR.rotation.x = lerp(f.armR.rotation.x, -1.75, point)
          f.armR.rotation.z = lerp(f.armR.rotation.z, 0.25, point)
        }
        f.head.rotation.x = lerp(lerp(0.08, 0.38, Math.max(writing, idleNote)), -0.5, up) + nod
        f.head.rotation.y = (1 - up) * Math.sin(p * 0.3) * 0.25
        break
      }
      case 'notes': {
        // stands by a machine: looks at it a while, then writes, and again
        const c = (p * 0.11) % 1
        const w = smooth(0.45, 0.52, c) * (1 - smooth(0.9, 0.97, c))
        holdBoard()
        write(p, w)
        f.head.rotation.x = lerp(-0.12, 0.38, w)
        f.head.rotation.y = (1 - w) * Math.sin(p * 0.4) * 0.2
        break
      }
      case 'patrol': {
        // a slow walk round a run of points; at each stop it turns to the machine,
        // looks, writes, and moves on. stops: [[pointIndex, yaw]]
        if (!sched) sched = patrolPlan(path, stops)
        const { legs: plan, period } = sched
        let u = (p / speed) % period
        let seg = plan[0]
        for (seg of plan) {
          if (u < seg.dur) break
          u -= seg.dur
        }
        holdBoard()
        if (seg.walk) {
          const k = smooth(0, seg.dur, u) * 0.6 + (u / seg.dur) * 0.4 // soft starts and stops
          g.position.set(lerp(seg.a[0], seg.b[0], k), base.y, lerp(seg.a[1], seg.b[1], k))
          g.rotation.y = Math.atan2(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1])
          const stride = p * 8
          legs(stride, 0.45)
          write(p, 0)
          f.armR.rotation.x = Math.sin(stride) * 0.35
          f.head.rotation.x = 0
        } else {
          g.position.set(seg.a[0], base.y, seg.a[1])
          // turn to the machine, look 2 s, write 3 s, turn to the way on
          const face = smooth(0, 0.8, u) * (1 - smooth(seg.dur - 0.8, seg.dur, u))
          g.rotation.y = u < seg.dur / 2 ? turnTo(seg.from, seg.yaw, smooth(0, 0.8, u)) : turnTo(seg.yaw, seg.on, smooth(seg.dur - 0.8, seg.dur, u))
          legs(0, 0)
          const w = smooth(2.6, 3.0, u) * (1 - smooth(5.6, 6.0, u))
          write(p, w)
          f.head.rotation.x = lerp(-0.15 * face, 0.38, w)
        }
        break
      }
      case 'fix': {
        // kneels by a belt leg turning a wrench (slow pull, quick reset); every
        // so often stands, stretches, and kneels again. Cycle 16 s.
        const c = (p % 16) / 16
        const stand = smooth(0.66, 0.72, c) * (1 - smooth(0.86, 0.92, c))
        const stretch = smooth(0.73, 0.77, c) * (1 - smooth(0.82, 0.85, c))
        kneel(1 - stand)
        const r = (p * 0.7) % 1
        const turn = r < 0.75 ? smooth(0, 0.75, r) : 1 - smooth(0.75, 1, r)
        // the wrench on a bolt of the frame in front, the other hand steadying it
        f.armR.rotation.x = lerp(lerp(-1.45, -0.2, stand), -2.9, stretch)
        f.armR.rotation.z = lerp((0.02 + turn * 0.3) * (1 - stand), 0.15, stretch)
        f.armL.rotation.x = lerp(lerp(-1.3, -0.1, stand), -2.9, stretch)
        f.armL.rotation.z = lerp(0.12 * (1 - stand), -0.15, stretch)
        f.head.rotation.x = lerp(0.12 * (1 - stand), -0.3, stretch)
        break
      }
      case 'tinker': {
        // the printer's tech (state.ld is the printer's): at each delivery reaches
        // up over the bed and slides the last print off onto the out-shelf
        // (items.js, 0-1.6 s), stands back to watch the next one print, and between
        // prints steps in to work a screwdriver into the base's side panel
        const ld = state.ld
        // (state.nothing: the last print flew off; state.leaving: this one will)
        const reach = state.still || state.nothing ? 0 : cue(ld, 0, 0.5) * (1 - cue(ld, 1.4, 0.5))
        const watch = cue(ld, 1.8, 0.8) * (1 - cue(ld, state.leaving ? 13.5 : 7.6, 1.2)) * (1 - reach)
        const s = (1 - watch) * (1 - reach)
        g.position.set(base.x + watch * 0.12 * Math.sin(rot + Math.PI), base.y, base.z + watch * 0.12 * Math.cos(rot + Math.PI))
        legs(0, 0)
        // square on to the panel, both hands at it: the screwdriver hand twists
        // in small turns, the other holds the panel
        const r = (p * 0.9) % 1
        const twist = (r < 0.7 ? smooth(0, 0.7, r) : 1 - smooth(0.7, 1, r)) * 0.16
        f.armR.rotation.x = lerp(-0.2, -1.5, s)
        f.armR.rotation.z = lerp(0.14, -0.12 + twist, s)
        f.armL.rotation.x = lerp(-0.1, -1.45, s)
        f.armL.rotation.z = lerp(-0.14, 0.14, s)
        f.body.rotation.x = 0.06 * s
        f.head.rotation.x = lerp(-0.45, 0.15, s) // up at the head while it prints
        if (reach > 0) {
          // leaning in ~13 deg, both arms up and forward at the bed's top: a push,
          // then the hands drawing the print out along the lane
          const pull = Math.sin(smooth(0.6, 1.4, ld.since) * Math.PI) * 0.25
          f.armR.rotation.x = lerp(f.armR.rotation.x, -2.1 + pull, reach)
          f.armL.rotation.x = lerp(f.armL.rotation.x, -2.1 + pull, reach)
          f.armR.rotation.z = lerp(f.armR.rotation.z, -0.08, reach)
          f.armL.rotation.z = lerp(f.armL.rotation.z, 0.08, reach)
          f.head.rotation.x = lerp(f.head.rotation.x, -0.35, reach)
          f.body.rotation.x = lerp(f.body.rotation.x, 0.22, reach)
        }
        break
      }
      case 'ladder': {
        // up a ladder: climbs, works a wrench over its head a while, climbs down.
        // Cycle 18 s.
        // state.fix = { k, y, moving } takes it to a height to work on a unit instead
        const c = (p % 18) / 18
        const k = smooth(0.0, 0.17, c) * (1 - smooth(0.83, 1.0, c))
        const fx = state.fix
        const fk = fx ? fx.k : 0
        g.position.y = lerp(climb.from + (climb.to - climb.from) * k, fx ? fx.y : 0, fk)
        const climbing = fx && fk > 0 ? (fx.moving ? 1 : 0) : k > 0.01 && k < 0.99 ? 1 : 0
        const s = p * 5
        const r = (p * 0.6) % 1
        const turn = r < 0.75 ? smooth(0, 0.75, r) : 1 - smooth(0.75, 1, r)
        f.armL.rotation.x = -2.6 + Math.sin(s) * 0.3 * climbing
        f.armR.rotation.x = climbing ? -2.6 - Math.sin(s) * 0.3 : -2.95
        f.armR.rotation.z = climbing ? 0 : 0.1 + turn * 0.3
        f.head.rotation.x = climbing ? 0 : -0.35
        legs(s, 0.35 * climbing)
        break
      }
      case 'script': {
        // world time, not the phase: the commons' people keep to one meeting
        // reduced motion (t = 0 from world.js) shows the scene's busiest moment
        const tt = state.still ? (script.stillT ?? 0) : t
        const T = ((tt % plan.period) + plan.period) % plan.period
        const seg = plan.segs.find((x) => T < x.t1) ?? plan.segs[plan.segs.length - 1]
        f.body.rotation.x = 0
        f.body.position.y = TORSO_Y
        f.armL.rotation.z = -0.14
        f.armR.rotation.z = 0.14
        f.head.rotation.set(0, 0, 0)
        state.onFoot = !!seg.walk // for the watch: walkers only turn their heads
        if (seg.walk) {
          const d = (Math.min(1, (T - seg.t0) / (seg.t1 - seg.t0))) * seg.len
          const leg = seg.legs.find((l) => d <= l.s0 + l.l) ?? seg.legs[seg.legs.length - 1]
          const u = leg.l ? Math.min(1, (d - leg.s0) / leg.l) : 1
          g.position.x = leg.a[0] + (leg.b[0] - leg.a[0]) * u
          g.position.z = leg.a[1] + (leg.b[1] - leg.a[1]) * u
          // round each corner over the first 0.12 of a leg
          const i = seg.legs.indexOf(leg)
          const from = i ? seg.legs[i - 1].yaw : (seg.prev.yaw ?? leg.yaw)
          g.rotation.y = turnTo(from, leg.yaw, smooth(0, 0.12, d - leg.s0))
          const stride = d * 32
          legs(stride, 0.5)
          f.armL.rotation.x = -Math.sin(stride) * 0.4
          f.armR.rotation.x = Math.sin(stride) * 0.4
          seatK = 0
          if (hasBoard) holdBoard() // the clipboard carried at the chest
          // a walk can carry a glance: the head turns to a companion and back
          if (seg.glance) f.head.rotation.y = seg.glance * smooth(0.2, 0.7, Math.sin(t * 0.7 + phase) * 0.5 + 0.5)
          break
        }
        // a hold: ease from the walk in, hold the pose, ease out to the walk on
        const inW = seg.prev.walk && seg.prev !== seg
        const outW = seg.next.walk && seg.next !== seg
        const kIn = inW ? smooth(seg.t0, seg.t0 + SIT_T, T) : 1
        const kOut = outW ? 1 - smooth(seg.t1 - SIT_T, seg.t1, T) : 1
        const k = Math.min(kIn, kOut)
        const spot = kIn < kOut ? seg.prev.walk?.at(-1) : seg.next.walk?.[0]
        const seated = SEATED.has(seg.pose)
        const sk = seated ? k : 0 // how far down onto the seat
        const stand = spot ?? seg.at
        g.position.x = lerp(stand[0], seg.at[0], sk)
        g.position.z = lerp(stand[1], seg.at[1], sk)
        // turn from the walk's heading to the hold's facing
        const wy = kIn < kOut ? seg.prev.legs?.at(-1).yaw : seg.next.legs?.[0].yaw
        g.rotation.y = turnTo(wy ?? seg.yaw, seg.yaw, smooth(0, 0.6, k))
        seatK = sk
        f.legL.rotation.x = f.legR.rotation.x = -1.45 * sk
        f.root.position.y = 0.184 * sk // the hips at a 0.16 seat (as the other seated figures)
        const p2 = t + phase
        switch (seg.pose) {
          case 'type':
            f.armL.rotation.x = lerp(-0.1, -1.25 + Math.sin(p2 * 13) * 0.08, sk)
            f.armR.rotation.x = lerp(-0.1, -1.25 + Math.sin(p2 * 13 + 1.7) * 0.08, sk)
            f.head.rotation.x = (0.12 + Math.sin(p2 * 0.7) * 0.05) * sk
            break
          case 'listen': {
            // hands in the lap, nods, and looks over at the screen now and then
            f.armL.rotation.x = f.armR.rotation.x = -0.65 * sk
            const glance = smooth(0.55, 0.7, Math.sin(p2 * 0.35) * 0.5 + 0.5)
            f.head.rotation.x = Math.max(0, Math.sin(p2 * 1.4)) * 0.08 * (1 - glance)
            f.head.rotation.y = glance * (seg.glance ?? 0.5) * sk
            break
          }
          case 'talk': {
            const hand = Math.max(0, Math.sin(p2 * 1.1))
            f.armR.rotation.x = -0.25 - hand * 0.55 * k
            f.armL.rotation.x = -0.1
            f.head.rotation.x = Math.sin(p2 * 0.8) * 0.04
            f.body.position.y = TORSO_Y + Math.sin(p2 * 1.5) * 0.008
            break
          }
          case 'present': {
            // talks to the table, and every few seconds turns to point at the screen
            const c = (p2 * 0.12) % 1
            const point = smooth(0.35, 0.42, c) * (1 - smooth(0.6, 0.67, c)) * k
            const hand = Math.max(0, Math.sin(p2 * 1.3)) * (1 - point) * k
            f.armL.rotation.x = lerp(-0.2 - hand * 0.5, -1.65, point)
            f.armL.rotation.z = lerp(-0.14, -0.55, point)
            f.armR.rotation.x = -0.15 - hand * 0.25
            f.head.rotation.y = point * 0.75
            break
          }
          case 'drink': {
            // a cup now and then, a look round
            const sip = smooth(0.6, 0.75, Math.sin(p2 * 0.5) * 0.5 + 0.5)
            f.armR.rotation.x = lerp(-0.9, -2.1, sip) * k
            f.armR.rotation.z = lerp(0.14, -0.35, sip * k)
            f.head.rotation.x = -0.12 * sip * k
            f.head.rotation.y = Math.sin(p2 * 0.3) * 0.4 * (1 - sip)
            f.body.position.y = TORSO_Y + Math.sin(p2 * 1.5) * 0.008
            break
          }
          case 'nod': {
            // standing, listening: nods along, hands at the sides, a shift of weight
            f.head.rotation.x = Math.max(0, Math.sin(p2 * 1.6)) * 0.1
            f.head.rotation.y = Math.sin(p2 * 0.3) * 0.15
            f.armL.rotation.x = f.armR.rotation.x = -0.08
            f.body.position.y = TORSO_Y + Math.sin(p2 * 1.5) * 0.008
            break
          }
          case 'notes':
            // reading and writing on the clipboard, head down, a look up now and then
            holdBoard()
            write(p2)
            f.head.rotation.x = 0.25 * (1 - smooth(0.7, 0.85, Math.sin(p2 * 0.4) * 0.5 + 0.5))
            break
          default:
            f.armL.rotation.x = f.armR.rotation.x = 0
        }
        if (!seated) f.root.position.y = 0
        break
      }
      case 'talk': {
        // chatting: talks with a hand now and then, points at the board, turns back
        const c = (p * 0.09) % 1
        const point = smooth(0.4, 0.46, c) * (1 - smooth(0.62, 0.68, c))
        const hand = Math.max(0, Math.sin(p * 1.1)) * (1 - point)
        f.armR.rotation.x = lerp(-0.25 - hand * 0.55, -1.7, point)
        f.armR.rotation.z = lerp(0.14, 0.7, point)
        f.armL.rotation.x = -0.1
        f.head.rotation.y = point * 0.7 + Math.sin(p * 0.5) * 0.08
        f.head.rotation.x = Math.sin(p * 0.8) * 0.04
        break
      }
      case 'listen': {
        // and the other nods along, with the odd glance where the first points
        const c = (p * 0.09) % 1
        const glance = smooth(0.42, 0.5, c) * (1 - smooth(0.62, 0.7, c))
        const nod = Math.max(0, Math.sin(p * 1.6)) * 0.1 * smooth(0.55, 0.6, Math.sin(p * 0.45) * 0.5 + 0.5)
        f.head.rotation.x = nod
        f.head.rotation.y = -glance * 0.6
        f.armL.rotation.x = -0.12
        f.armR.rotation.x = -0.12
        break
      }
      default: {
        // idle: weight shift and a look around
        f.body.position.y = TORSO_Y + Math.sin(p * 1.5) * 0.01 // weight shift in the body, feet planted
        f.head.rotation.y = Math.sin(p * 0.4) * 0.5
        f.armL.rotation.x = Math.sin(p * 0.9) * 0.08
        f.armR.rotation.x = -Math.sin(p * 0.9) * 0.08
      }
    }
  }
  // A worker can be taken over for a moment (the fire drill): state.act poses a
  // responder (walking, carrying, aiming), and state.alarm = { k, x, z } has a
  // machine's workers stop, turn to a point, step back from it and point at it.
  let yawBefore = null
  let acted = false
  const perched = perch || ['climb', 'ladder', 'type', 'sit', 'ride'].includes(role)
  function update(t) {
    if (yawBefore !== null) g.rotation.y = yawBefore // undo last frame's turn
    yawBefore = null
    f.root.position.z = 0
    const a = state.act
    if (!a && acted) {
      // back to work: the act's arm and head angles are let go
      acted = false
      f.armL.rotation.set(0, 0, -0.14)
      f.armR.rotation.set(0, 0, 0.14)
      f.head.rotation.set(0, 0, 0)
    }
    if (a) {
      acted = true
      f.body.position.y = TORSO_Y
      f.body.rotation.x = 0
      const stride = a.stride
      legs(stride, a.moving ? 0.5 : 0)
      const swing = a.moving ? Math.sin(stride) * 0.4 : 0
      f.armL.rotation.set(lerp(-swing, -1.15, a.aim), 0, lerp(-0.14, 0.25, a.aim))
      f.armR.rotation.set(lerp(a.carry ? -0.12 : swing, -1.2, a.aim), 0, lerp(a.carry ? 0.32 : 0.14, -0.1, a.aim))
      f.head.rotation.set(0.05 * a.aim, 0, 0)
      return
    }
    roleUpdate(t)
    // the reduced-motion still: nobody frozen mid-stride. Walking legs come
    // together, and arms that were swinging with them (equal and opposite) hang
    if (state.still && !perched && Math.abs(f.legL.rotation.x) > 0.01 && Math.abs(f.legL.rotation.x + f.legR.rotation.x) < 0.01) {
      legs(0, 0)
      if (Math.abs(f.armL.rotation.x + f.armR.rotation.x) < 0.05) f.armL.rotation.x = f.armR.rotation.x = 0
    }
    const al = state.alarm
    if (al && al.k > 0) {
      const wp = g.getWorldPosition(tmp)
      const toward = Math.atan2(al.x - wp.x, al.z - wp.z)
      yawBefore = g.rotation.y
      g.rotation.y = turnTo(g.rotation.y, toward, al.k * (perched ? 0.6 : 1))
      if (!perched) f.root.position.z = -0.45 * al.k // a step back
      f.armR.rotation.x = lerp(f.armR.rotation.x, -1.75, al.k)
      f.armR.rotation.z = lerp(f.armR.rotation.z, 0.12, al.k)
      f.armL.rotation.x = lerp(f.armL.rotation.x, -0.15, al.k)
      f.head.rotation.x = lerp(f.head.rotation.x, -0.05, al.k)
      f.head.rotation.y = lerp(f.head.rotation.y, 0, al.k)
    }
    // state.watch = { k, x, z }: a figure at a standing task turns to watch
    // something go by (the launch), head up a little, hands as they were
    const wa = state.watch
    if (wa && wa.k > 0 && !(al && al.k > 0)) {
      const wp = g.getWorldPosition(tmp)
      const toward = Math.atan2(wa.x - wp.x, wa.z - wp.z)
      // seated and walking script figures turn only their heads (and not right round)
      const headOnly = role === 'script' && (state.onFoot || seatK > 0.5)
      if (headOnly) {
        const rel = Math.atan2(Math.sin(toward - g.rotation.y), Math.cos(toward - g.rotation.y))
        f.head.rotation.y = lerp(f.head.rotation.y, Math.max(-0.9, Math.min(0.9, rel)), wa.k)
        f.head.rotation.x = lerp(f.head.rotation.x, -0.12, wa.k)
      } else {
        if (yawBefore === null) yawBefore = g.rotation.y
        g.rotation.y = turnTo(g.rotation.y, toward, wa.k * (perched ? 0.6 : 0.85))
        f.head.rotation.x = lerp(f.head.rotation.x, -0.12, wa.k)
        f.head.rotation.y = lerp(f.head.rotation.y, 0, wa.k)
      }
    }
  }
  // for a walker: where its own loop has it at time t
  const pathAt = (t) => {
    const p = t * speed + phase
    const [a, b] = path
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const s = (p * 0.28) / len
    const leg = s % 2 < 1 ? s % 1 : 1 - (s % 1)
    const e = leg * leg * (3 - 2 * leg)
    return { x: a[0] + (b[0] - a[0]) * e, z: a[1] + (b[1] - a[1]) * e }
  }
  update(0)
  // Stands on whatever floor is under it (world.js sets its y from groundAt each
  // frame), unless it is perched: seated, on a ladder, or placed up on a machine.
  const grounded = !perched
  // dev: the lowest point of its feet (or knees and shins), in world space
  const end = new Vector3()
  const lowest = () => {
    let y = Infinity
    for (const o of feet) {
      const r = LEG.r * Math.hypot(o.matrixWorld.elements[0], o.matrixWorld.elements[1], o.matrixWorld.elements[2])
      for (const s of [-1, 1]) y = Math.min(y, end.set(0, (s * LEG.l) / 2, 0).applyMatrix4(o.matrixWorld).y - r)
    }
    return y
  }
  // a script figure sitting down (the feet check lets it off the floor)
  const seated = () => seatK > 0.01
  return { group: g, update, state, grounded, lowest, role, pathAt, seated, position: () => g.getWorldPosition(tmp) }
}
