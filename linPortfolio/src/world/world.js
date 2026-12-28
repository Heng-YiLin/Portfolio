// The world: an endless isometric workshop floor with one big object per item and
// little workers busy around them. Orthographic camera; drag to pan, wheel or
// pinch to zoom, click an object to fly to it. Built from primitives only.
import {
  Box3,
  Color,
  DirectionalLight,
  Matrix4,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  MeshBasicMaterial,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  Raycaster,
  RepeatWrapping,
  Scene,
  ShadowMaterial,
  Timer,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { ACCENT, CSS, INK, PAPER, clay, mergeStatic, mesh, rbox, textTexture } from './kit.js'
import { LAUNCH_WATCH, builders, layout } from './items.js'
import { CYCLE, EDGE, MAIN_Z, ROAD_X, createFactory } from './factory.js'
import { KIT_BOXES, L, LAUNCH_EVERY, launchPose, runwayPieces } from './airfield.js'
import { COMMONS_FLOOR, COMMONS_PEOPLE, commonsPieces } from './commons.js'
import { createFire } from './fire.js'
import { TURRETS, createTurrets } from './turrets.js'
import { LAMPS, LAMP_HEAD, lampParts } from './lamps.js'
import { NIGHT_S, createHeights, createNight } from './night.js'
import { createInk } from './ink.js'
import { HIDDEN, createBatches } from './batch.js'
import { hatch } from './hatch.js'
import { HOLES } from './descent.js'
import { RISE, ZONE, addMover, clearMovers, createEdge, createOverlay, cut, cuttable } from './lift.js'
import { createWorker, workerMeshes } from './workers.js'
import { weekVisitors } from '../analytics.js'
import { createViewCube } from './viewcube.js'
import { catAt } from './cat-route.js'

// The floor runs on forever: one plane far bigger than any view (pan is clamped to
// the content and zoom-out to 1.15x the overview), so no edge is ever on screen.
const FLOOR = 400
const PLINTH_H = 0.1

// In dev, ?motion ignores prefers-reduced-motion, for reviewing the animation on a
// machine that has it turned on.
const forceMotion = import.meta.env.DEV && new URLSearchParams(location.search).has('motion')
const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)')
const motion = { get matches() { return !forceMotion && reducedQuery.matches } }
// the house angle: the camera looks down from 33 degrees, turned 45 degrees round
// (the home view). Middle-drag and the view cube change both; everything that
// works in screen space (pan, zoom, fit, labels, picking) follows the camera.
const YAW = Math.PI / 4
const PITCH = (33 * Math.PI) / 180
const D2R = Math.PI / 180
const PITCH_MIN = 15 * D2R // orbit: no lower than this above the floor (the side views go to 0)
const ORBIT = 0.006 // radians per px of middle-drag
const BACK = 80 // the camera's distance from its target plane (near 0.1, far 200)
// the standard views, by name: yaw and pitch, or null to keep the current yaw
const VIEWS = {
  home: [YAW, PITCH],
  top: [null, 90 * D2R],
  front: [0, 0],
  right: [90 * D2R, 0],
  back: [180 * D2R, 0],
  left: [-90 * D2R, 0],
  'front-right': [45 * D2R, PITCH],
  'back-right': [135 * D2R, PITCH],
  'back-left': [-135 * D2R, PITCH],
  'front-left': [-45 * D2R, PITCH],
}

// a few workers crossing the floor on the open lanes between the loop and the stations
const TRAFFIC = [
  { role: 'walk', path: [[-7.1, -1.6], [-7.1, 2.6]], speed: 0.8, hat: true }, // a walker on the airfield side
  // the floor walker: a slow round inside the main line, in a hard hat with a
  // clipboard, stopping to look at the console, lifting and the homelab
  {
    role: 'patrol',
    path: [[3.3, 2.2], [0.4, 2.2], [-3.2, 2.2]],
    stops: [[0, -0.15], [1, 0], [2, -Math.PI / 2]],
    hat: true,
    phase: 30,
  },
  // the belt tech, kneeling at a leg of the line's front run with a wrench
  { role: 'fix', pos: [1.2, 0, 3.27], rot: Math.PI, hat: true, phase: 3 },
]

// the lamps' light at night (night.js): each kind's strength, how far it reaches,
// how far below level it points, and the size of the glare on its head
const POOLS = {
  street: { power: 2.2, r: 7.5, tip: 0.8, halo: 0.42 },
  work: { power: 2.1, r: 7, tip: 0.7, halo: 0.42 },
}
// light with no lamp of its own to stand on the floor: Henry's desk lamp, a wash
// down the thesis board, the spill of the Fortus phone's screen, and the runway's
// edge lights (small dots). `open`: nothing shades it
const SPOTS = [
  { x: 0, y: 1.1, z: -0.45, r: 3.5, power: 1.1 },
  { x: layout.thesis[0], y: 1.2, z: layout.thesis[1] + 0.7, r: 2.6, power: 0.8, open: true }, // the whiteboard, lit to be read
  { x: layout.fortus[0], y: 0.8, z: layout.fortus[1] + 0.6, r: 2, power: 0.3, cool: true, open: true },
  ...[-9.32, -8.08].flatMap((x) =>
    [-2.9, -5.7, -8.4].filter((z) => x < -9 || z < -3.7).map((z) => ({ x, y: 0.15, z, r: 0.7, power: 0.5, blue: true, open: true, dot: [x, 0.04, z] })),
  ),
]

const LAMPS_ON_S = 0.9 // seconds the lamps take to come on after the intro

function floorTexture() {
  // one tile of the build plate: 0.5-unit squares with a heavier line every 2 units
  const tex = textTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = CSS.paper
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i <= 4; i++) {
      ctx.fillStyle = CSS.line + (i % 4 === 0 ? '0.16)' : '0.07)')
      ctx.fillRect(i * 64, 0, 2, h)
      ctx.fillRect(0, i * 64, w, 2)
    }
  })
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(FLOOR / 2, FLOOR / 2)
  return tex
}

// Building the world is a second or more of work on a slow phone. These pauses hand
// the main thread back every few frames' worth, so taps and scrolling still answer.
let sliceStart = 0
async function breathe() {
  if (performance.now() - sliceStart < 24) return
  if (globalThis.scheduler?.yield) await scheduler.yield()
  else await new Promise((r) => setTimeout(r))
  sliceStart = performance.now()
}
// a pause that also lets the loader's bar be drawn, at most every 80 ms: a frame is
// waited for, but never for long (a tab in the background draws none)
let shownAt = 0
async function show() {
  if (performance.now() - shownAt < 80) return breathe()
  await new Promise((r) => {
    requestAnimationFrame(() => setTimeout(r))
    setTimeout(r, 50)
  })
  sliceStart = shownAt = performance.now()
}

// Async only for those pauses: every one comes before any listener or the first frame,
// so nothing can reach a half-built world.
export async function createWorld(canvas, { items, onSelect, onHover, onBackground, onFrame, onReady, onLift, viewArea, cubeEl, onView, onProgress, night: startNight = false }) {
  // how far the build has got, 0..1, and what it's on now, for the loader (main.js)
  const step = (k, what) => {
    onProgress?.(k, what)
    return show()
  }
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const scene = new Scene()
  scene.background = new Color(PAPER)
  const hemi = new HemisphereLight(0xffffff, 0xa9b3be, 2.2)
  scene.add(hemi)
  const sun = new DirectionalLight(0xffffff, 1.15)
  sun.position.set(-6, 12, 7)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 }) // reaches the truck on the road
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.03
  scene.add(sun, sun.target)

  /* ---- the floor ---- */
  const floorTex = floorTexture()
  floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy()
  // pushed back in depth, so flat things on it (the road, its lines) never fight it
  // when zoomed out
  const floor = mesh(new PlaneGeometry(FLOOR, FLOOR), new MeshBasicMaterial({ map: floorTex, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 }), {
    pos: [0, 0.002, 0],
    rot: [-Math.PI / 2, 0, 0],
    shadow: false,
  })
  floor.userData.noEdges = true
  floor.material.userData.holes = true // the ramp's and the lift's openings (lift.js)
  floor.material.userData.night = true // unlit, but it still goes dark (night.js)
  scene.add(floor)
  // the grid is unlit, so shadows land on a shadow-only layer just above it
  const catcher = mesh(new PlaneGeometry(FLOOR, FLOOR), new ShadowMaterial({ opacity: 0.16, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 }), {
    pos: [0, 0.004, 0],
    rot: [-Math.PI / 2, 0, 0],
    shadow: false,
  })
  catcher.userData.noEdges = true
  catcher.material.userData.holes = true
  scene.add(catcher)

  /* ---- objects ---- */
  const inkFor = (opacity = 0.7) => new LineBasicMaterial({ color: INK, transparent: true, opacity })
  const workers = []
  // The raised floors, [cx, cz, w, d, top]: the plinths, the office's carpet, the
  // dock plate. groundAt(x, z) is the floor's height there, following the plinths'
  // rounded top edges, so a figure stepping on or off one steps cleanly.
  const floors = []
  const EDGE_R = 0.05
  function groundAt(x, z) {
    let y = 0
    for (const [cx, cz, w, d, top] of floors) {
      const din = Math.min(w / 2 - Math.abs(x - cx), d / 2 - Math.abs(z - cz))
      if (din <= 0 || top <= y) continue
      const k = din >= EDGE_R ? 0 : EDGE_R - din
      y = Math.max(y, top - EDGE_R + Math.sqrt(EDGE_R * EDGE_R - k * k))
    }
    return y
  }
  // whether a figure at (x, z) has a foot on a plinth's or deck's rounded lip:
  // within the bevel, or close enough outside that a foot overhangs it
  const FOOT_M = 0.04 // a foot's radius plus half the stance, in world units
  function onEdge(x, z) {
    for (const [cx, cz, w, d, top] of floors) {
      const din = Math.min(w / 2 - Math.abs(x - cx), d / 2 - Math.abs(z - cz))
      if (din > -FOOT_M && din < EDGE_R + FOOT_M && top > 0) return true
    }
    return false
  }
  const standOn = (wk) => {
    const o = wk.group
    const px = o.parent?.position.x ?? 0
    const pz = o.parent?.position.z ?? 0
    o.position.y = groundAt(px + o.position.x, pz + o.position.z)
  }
  const watchers = [] // [worker, item id]: figures that act on an item's deliveries
  const itemWorkers = {} // item id: the figures at it
  const lives = []
  const befores = []
  const entries = []
  let wayLive = null
  for (const [i, item] of items.entries()) {
    const build = builders[item.id]
    if (!build) continue
    await step((0.4 * i) / items.length, `Building: ${item.label ?? item.title}`)
    const built = build()
    const root = new Group()
    const [x, z] = layout[item.id]
    root.position.set(x, 0, z)
    const [w, d] = built.size
    root.add(rbox(w, 0.1, d, 0.05, clay(0xe3e7ec), { pos: [0, 0.05, 0] }))
    floors.push([x, z, w, d, PLINTH_H])
    if (built.deck) floors.push([x, z, built.deck[0], built.deck[1], PLINTH_H + built.deck[2]])
    built.group.position.y = 0.1
    root.add(built.group)
    const scale = built.scale ?? 1
    for (const cfg of built.workers ?? []) {
      if (cfg.parent) {
        // sits on a moving part of the object (a chair): inherits its scale
        const wk = createWorker(cfg)
        cfg.parent.add(wk.group)
        workers.push(wk)
        continue
      }
      const wk = createWorker({ ...cfg, pos: [cfg.pos[0] * scale, cfg.pos[1] * scale + 0.1, cfg.pos[2] * scale], perch: cfg.pos[1] > 0 })
      if (scale !== 1) wk.group.scale.multiplyScalar(scale)
      root.add(wk.group)
      workers.push(wk)
      ;(itemWorkers[item.id] ??= []).push(wk)
      if (cfg.watch) watchers.push([wk, item.id]) // answers the item's deliveries
    }
    // a machine's live(t, still, load) can answer its deliveries (factory.loads)
    if (built.live) lives.push((t, still) => built.live(t, still, factory.loads(item.id)))
    // a builder's before() runs ahead of the workers, so it can steer its own figures
    // that frame; quiet(t) says whether its fire drill is on near t
    if (built.before) befores.push((t, still) => built.before(t, still, itemWorkers[item.id] ?? [], (at) => fire.busy(item.id, at)))
    const ink = inkFor()
    mergeStatic(root, ink)
    root.traverse((o) => {
      if (o.isMesh) o.userData.itemId = item.id
    })
    scene.add(root)
    const bounds = new Box3().setFromObject(root)
    // the label hangs over the object's top, or over a point the builder names to keep it off the belts
    const [lx, ly, lz] = built.label ?? [0, 0, 0]
    entries.push({ id: item.id, root, ink, bounds, anchor: new Vector3(x + lx, bounds.max.y + 0.25 + ly, z + lz), hover: 0, rest: 0 })
  }
  // the ways down to the room below (hatch.js): picked and labelled like an object,
  // but no station, so no plinth, panel or belt
  {
    const way = hatch()
    const root = way.group
    wayLive = way.live
    const ink = inkFor()
    mergeStatic(root, ink)
    root.traverse((o) => o.isMesh && (o.userData.itemId = 'below'))
    scene.add(root)
    const bounds = new Box3().setFromObject(root)
    entries.push({ id: 'below', root, ink, bounds, anchor: new Vector3((HOLES[0][0] + HOLES[0][1]) / 2, 0.45, HOLES[0][3]), hover: 0, rest: 0 })
  }
  const floorParts = [] // things that grow out of the floor in the intro, besides the objects
  let laneWalker = null
  // The commons' people watch each takeoff: each turns over 0.4 s (eased) a
  // moment after the roll starts, and drifts back to their loop at their own time
  const lookers = []
  for (const t of [...TRAFFIC, ...COMMONS_PEOPLE]) {
    const wk = createWorker({ ...t, pos: t.pos ?? [t.path[0][0], 0, t.path[0][1]] })
    if (t.role === 'walk') laneWalker = wk
    if (t.role === 'script') lookers.push({ wk, w: { k: 0, x: 0, z: 0 }, d0: 0, d1: 0 })
    scene.add(wk.group)
    workers.push(wk)
    floorParts.push({ o: wk.group, pop: true })
  }

  lookers.forEach((o, i) => {
    o.d0 = 0.15 + ((i * 0.37) % 1) * 0.6 // 0.15-0.75 s after the roll starts
    o.d1 = ((i * 0.61 + 0.2) % 1) * 1.8 // back 2-3.8 s after lift-off
    o.wk.state.watch = o.w
  })
  const smooth = (a, b, x) => {
    const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return k * k * (3 - 2 * k)
  }
  function commonsWatch() {
    const s = LAUNCH_WATCH.s
    for (const { w, d0, d1 } of lookers) {
      w.k = s < 0 ? 0 : smooth(L.roll + d0, L.roll + d0 + 0.4, s) * (1 - smooth(L.lift + 2 + d1, L.lift + 2.4 + d1, s))
      w.x = LAUNCH_WATCH.x
      w.z = LAUNCH_WATCH.z
    }
  }

  /* ---- the factory floor: the line, the stations' spurs, the dock ---- */
  const decorInk = inkFor(0.5)
  await step(0.4, 'Laying the conveyor belts')
  const factory = createFactory({ ink: decorInk })
  await step(0.55, 'Parking the truck')
  // the fire drill: one machine every third cycle (fire.js)
  const fire = createFire({
    items: Object.fromEntries(['printer', 'fortus', 'homelab'].map((id) => [id, { pos: layout[id], workers: itemWorkers[id] ?? [] }])),
    stationWorker: factory.stationWorker,
    loadPhase: factory.loadPhase,
    clock: factory.clock,
    cycle: CYCLE,
    walker: laneWalker,
    ink: decorInk,
  })
  scene.add(fire.mesh)
  const turrets = createTurrets() // a bug turret at each corner (turrets.js)
  const heights = createHeights() // what stands in the lamps' light at night (night.js)
  for (const e of entries) heights.add(e.root)
  const lamps = lampParts() // street lamps and work lights (lamps.js)
  // static parts are merged in rings out from the middle, so the intro can still
  // grow them ring by ring at a handful of draw calls a ring
  const rings = new Map()
  const framed = new Box3() // what the overview fits: every factory part but the road out
  const obstacles = [] // dev: what the truck must clear, before the parts are merged
  // the Boeing airfield's runway, behind its bay (noFrame: not in the overview's fit)
  const runway = runwayPieces(...layout.boeing)
  // the commons: a meeting table, a hot desk and a coffee counter (commons.js)
  for (const part of [...factory.parts, ...fire.parts, ...turrets.parts, ...lamps, runway, commonsPieces()]) {
    await breathe()
    if (!part.userData.noFrame) framed.union(new Box3().setFromObject(part))
    if (import.meta.env.DEV && !part.userData.live && (!part.userData.noFrame || part.userData.lamp) && !part.userData.dock) {
      const b = new Box3().setFromObject(part)
      if (b.max.y > 0.06) obstacles.push(b)
    }
    if (!part.userData.live && !part.userData.lamp) heights.add(part)
    if (part.userData.live) {
      mergeStatic(part, decorInk) // the truck, gate and turntables move whole: merge inside them
      scene.add(part)
      // the batches (boxes, parts, flaps) live at the origin: they rise out of the
      // floor in place with the belts' ring, not scale in from the middle
      const batch = part.position.lengthSq() < 0.01
      if (!part.userData.noIntro) floorParts.push(batch ? { o: part, pop: false, at: 4 } : { o: part, pop: true })
      continue
    }
    const band = part.userData.band ?? Math.min(6, Math.floor(Math.hypot(part.position.x, part.position.z) / 1.6))
    if (!rings.has(band)) rings.set(band, new Group())
    rings.get(band).add(part)
  }
  let laid = 0
  for (const [band, ring] of rings) {
    await step(0.6 + (0.15 * laid++) / rings.size, 'Bolting down the floor')
    mergeStatic(ring, decorInk)
    scene.add(ring)
    floorParts.push({ o: ring, pop: false, at: band * 1.6 + 0.8 })
  }
  for (const wk of factory.workers) {
    workers.push(wk)
    if (!wk.group.parent) {
      scene.add(wk.group)
      floorParts.push({ o: wk.group, pop: true })
    }
  }
  lives.push((t) => wayLive(factory.clock(t)), factory.live, (t, still) => turrets.live(factory.clock(t), still))
  floors.push(...factory.decks)
  floors.push(COMMONS_FLOOR) // the commons' plinth
  const grounded = workers.filter((wk) => wk.grounded)
  const lampHits = new Map() // dev, [lamps]: a figure at a lamp's foot
  // dev: every grounded figure's feet (or knees) on the floor under it, sampled
  // across a cycle: logs [feet] clear or the offenders
  if (import.meta.env.DEV) {
    const bad = new Map()
    const edge = new Map() // figure: [seconds on a lip so far, longest, where]
    const STEP = CYCLE / 640
    const launchHits = new Map()
    let launchN = 0
    const catIssues = new Map()
    const hatchHits = new Map() // [hatch]: a figure walking over the opening
    let catLip = 0
    let catLipMax = [0, '']
    // nine cycles: one with each of the three fire drills
    for (let k = 0; k <= 9 * 640; k++) {
      const tt = k * STEP
      for (const [wk, id] of watchers) wk.state.ld = factory.loads(id)
      fire.pre(tt, false)
      for (const b of befores) b(tt, false)
      commonsWatch()
      for (const wk of workers) wk.update(tt)
      for (const live of lives) live(tt, false)
      fire.post(tt, false)
      for (const wk of grounded) standOn(wk)
      scene.updateMatrixWorld()
      // no figure walks into a lamp's foot (the heads are over their heads)
      for (const wk of grounded) {
        if (wk.group.scale.x < 1e-3) continue
        const p = wk.group.getWorldPosition(new Vector3())
        if (!hatchHits.has(wk) && HOLES.some(([x0, x1, z0, z1]) => p.x > x0 - 0.1 && p.x < x1 + 0.1 && p.z > z0 - 0.1 && p.z < z1 + 0.1)) hatchHits.set(wk, `${wk.role} at ${p.x.toFixed(2)},${p.z.toFixed(2)} t ${tt.toFixed(1)}`)
        for (const l of LAMPS) {
          const h = (l.kind === 'street' ? 0.06 : 0.1) + 0.08
          const dx = p.x - l.x
          const dz = p.z - l.z
          const u = dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw)
          const v = dx * Math.sin(l.yaw) + dz * Math.cos(l.yaw)
          const key = `${wk.role} ${l.kind} ${l.x},${l.z}`
          if (Math.abs(u) < h && Math.abs(v) < h && !lampHits.has(key)) lampHits.set(key, `${wk.role} at the ${l.kind} lamp ${l.x},${l.z} (${p.x.toFixed(2)},${p.z.toFixed(2)} t ${tt.toFixed(1)})`)
        }
      }
      // the Boeing launch: no figure, kit or drone in the aircraft's way
      const ld = factory.loads('boeing')
      if (((ld.n % LAUNCH_EVERY) + LAUNCH_EVERY) % LAUNCH_EVERY === 0 && ld.since > L.back && ld.since < L.gone) {
        const a = launchPose(ld.since, {})
        const [ox, oz] = layout.boeing
        const foot = { x: ox + a.x, z: oz + a.z, hx: Math.cos(a.yaw), hz: -Math.sin(a.yaw) }
        // in plan the aircraft is a cross: the fuselage, the wing, the tails
        // ([centre along, length, width], in its own frame)
        const parts = [[-0.03, 1.9, 0.32], [-0.12, 0.46, 1.22], [-0.72, 0.4, 0.62]]
        const inFoot = (x, z, r) => {
          const dx = x - foot.x
          const dz = z - foot.z
          const u = dx * foot.hx + dz * foot.hz
          const v = -dx * foot.hz + dz * foot.hx
          return parts.some(([c, l, w]) => Math.abs(u - c) < l / 2 + r && Math.abs(v) < w / 2 + r)
        }
        if (a.y < 0.6) {
          for (const wk of grounded) {
            const p = wk.group.getWorldPosition(new Vector3())
            if (inFoot(p.x, p.z, 0.08)) launchHits.set(wk.role, `${wk.role} at ${p.x.toFixed(2)},${p.z.toFixed(2)} t ${tt.toFixed(1)}`)
          }
          for (const [x0, z0, x1, z1] of KIT_BOXES) {
            for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [(x0 + x1) / 2, (z0 + z1) / 2]])
              if (inFoot(ox + x, oz + z, 0)) launchHits.set(`kit${x0}`, `kit at ${(ox + x).toFixed(2)},${(oz + z).toFixed(2)} t ${tt.toFixed(1)}`)
          }
        }
        const f = factory.flyAt(factory.clock(tt), {})
        if (f.on && Math.hypot(f.x - foot.x, f.y - a.y, f.z - foot.z) < 1.4) launchHits.set('drone', `fly-by drone ${Math.hypot(f.x - foot.x, f.y - a.y, f.z - foot.z).toFixed(2)} away at t ${tt.toFixed(1)}`)
        const cr = factory.courierAt(factory.clock(tt))
        if (cr && Math.hypot(cr.x - foot.x, cr.y - a.y, cr.z - foot.z) < 1.4) launchHits.set('courier', `courier drone ${Math.hypot(cr.x - foot.x, cr.y - a.y, cr.z - foot.z).toFixed(2)} away at t ${tt.toFixed(1)}`)
        launchN++
      }
      // the office cat (cat.js): on the floor, across a lip only in passing, and
      // clear of everyone on foot (it doesn't need its model to be checked)
      {
        const c = catAt(tt)
        const hx = Math.sin(c.yaw) * 0.12 // its nose and tail ends
        const hz = Math.cos(c.yaw) * 0.12
        if (HOLES.some(([x0, x1, z0, z1]) => c.x > x0 - 0.12 && c.x < x1 + 0.12 && c.z > z0 - 0.12 && c.z < z1 + 0.12)) hatchHits.set('cat', `cat at ${c.x.toFixed(2)},${c.z.toFixed(2)} t ${tt.toFixed(1)}`)
        const g = groundAt(c.x, c.z)
        const step = Math.abs(groundAt(c.x + hx, c.z + hz) - g) > 0.004 || Math.abs(groundAt(c.x - hx, c.z - hz) - g) > 0.004
        catLip = step || onEdge(c.x, c.z) ? catLip + STEP : 0
        if (catLip > catLipMax[0]) catLipMax = [catLip, `${c.x.toFixed(2)},${c.z.toFixed(2)} t ${tt.toFixed(1)}`]
        for (const wk of grounded) {
          if (wk.group.scale.x < 1e-3) continue
          const p = wk.group.getWorldPosition(new Vector3())
          const d = Math.hypot(p.x - c.x, p.z - c.z)
          if (d < 0.2 && !(catIssues.get(wk)?.[0] <= d)) catIssues.set(wk, [d, `[cat] near ${wk.role}: ${d.toFixed(2)} at ${c.x.toFixed(2)},${c.z.toFixed(2)} t ${tt.toFixed(1)}`])
        }
      }
      for (const wk of grounded) {
        const p = wk.group.getWorldPosition(new Vector3())
        if (wk.seated()) continue // a commons figure sitting down
        const off = wk.lowest() - groundAt(p.x, p.z)
        if (Math.abs(off) > 0.004 && !(bad.get(wk)?.[0] >= Math.abs(off))) bad.set(wk, [Math.abs(off), `${wk.role} at ${p.x.toFixed(2)},${p.z.toFixed(2)} t ${tt.toFixed(1)}: ${off > 0 ? 'floats' : 'sinks'} ${off.toFixed(3)}`])
        // a step on or off a plinth may cross its lip; standing on it may not
        const e = edge.get(wk) ?? [0, 0, '']
        const oe = onEdge(p.x, p.z)
        e[0] = oe ? e[0] + STEP : 0
        if (e[0] > e[1]) {
          e[1] = e[0]
          e[2] = `${p.x.toFixed(2)},${p.z.toFixed(2)} t ${tt.toFixed(1)}`
        }
        edge.set(wk, e)
      }
    }
    console.info(launchHits.size ? `[launch] ${launchHits.size} in the way:\n${[...launchHits.values()].join('\n')}` : `[launch] clear (${(launchN * STEP).toFixed(0)} s of launches: figures, kit and both drones)`)
    // and no object or lamp stands in an opening
    for (const b of [...entries.filter((e) => e.id !== 'below').map((e) => e.bounds), ...LAMPS.map((l) => ({ min: { x: l.x - 0.12, z: l.z - 0.12 }, max: { x: l.x + 0.12, z: l.z + 0.12 }, lamp: true }))])
      for (const [x0, x1, z0, z1] of HOLES) if (b.max.x > x0 - 0.05 && b.min.x < x1 + 0.05 && b.max.z > z0 - 0.05 && b.min.z < z1 + 0.05) hatchHits.set(b, `${b.lamp ? 'a lamp' : 'an object'} at ${b.min.x.toFixed(2)}..${b.max.x.toFixed(2)}, ${b.min.z.toFixed(2)}..${b.max.z.toFixed(2)}`)
    console.info(hatchHits.size ? `[hatch] walked over:\n${[...hatchHits.values()].join('\n')}` : '[hatch] clear')
    const lip = [...edge].filter(([, e]) => e[1] > 0.3)
    console.info(lip.length ? lip.map(([wk, e]) => `[feet] on edge: ${wk.role} ${e[2]} (${e[1].toFixed(1)} s)`).join('\n') : '[feet] edges clear')
    const catLines = [...catIssues.values()].map((x) => x[1])
    if (catLipMax[0] > 0.3) catLines.push(`[cat] on a lip at ${catLipMax[1]} (${catLipMax[0].toFixed(1)} s)`)
    console.info(catLines.length ? catLines.join('\n') : '[cat] clear (on the floor, off the lips, clear of the figures)')
    // the visitors (arrivals.js), with the car (no count) and with the bus (12):
    // their vehicles clear of the trucks and traffic and under a raised arm, and
    // the visitors on the floor, off the plinths' lips and out of everyone's way
    for (const count of [0, 12]) {
      const T0 = factory.clock(0)
      factory.arrivals.start(count, 0)
      const span = count ? 300 : 160
      const v = factory.arrivals.check(T0, span)
      const vis = factory.arrivals.visitors
      const others = grounded.filter((wk) => !vis.includes(wk))
      const boxes = obstacles.map((b) => [b.min.x, b.min.z, b.max.x, b.max.z])
      const issues = new Map()
      const lipT = new Map()
      const ST = 0.1
      const q = new Vector3()
      for (let tt = 0; tt < span; tt += ST) {
        for (const [wk, id] of watchers) wk.state.ld = factory.loads(id)
        fire.pre(tt, false)
        for (const b of befores) b(tt, false)
        commonsWatch()
        for (const wk of workers) wk.update(tt)
        for (const live of lives) live(tt, false)
        fire.post(tt, false)
        for (const wk of grounded) standOn(wk)
        scene.updateMatrixWorld()
        const shown = vis.filter((wk) => wk.group.scale.x > 1e-3) // hidden ones are scaled to nothing
        for (const wk of shown) {
          const p = wk.group.getWorldPosition(new Vector3())
          const tag = `${count ? 'bus' : 'car'} visitor ${vis.indexOf(wk)}`
          const off = wk.lowest() - groundAt(p.x, p.z)
          if (Math.abs(off) > 0.004 && !issues.has(`${tag} y`)) issues.set(`${tag} y`, `${tag} ${off > 0 ? 'floats' : 'sinks'} ${off.toFixed(3)} at ${p.x.toFixed(2)},${p.z.toFixed(2)} t ${tt.toFixed(1)}`)
          const lt = onEdge(p.x, p.z) ? (lipT.get(wk) ?? 0) + ST : 0
          lipT.set(wk, lt)
          if (lt > 0.3 && !issues.has(`${tag} lip`)) issues.set(`${tag} lip`, `${tag} on a lip at ${p.x.toFixed(2)},${p.z.toFixed(2)} t ${tt.toFixed(1)}`)
          for (let i = 0; i < boxes.length; i++) {
            const [x0, z0, x1, z1] = boxes[i]
            if (p.x > x0 - 0.08 && p.x < x1 + 0.08 && p.z > z0 - 0.08 && p.z < z1 + 0.08 && !issues.has(`${tag} box ${i}`)) issues.set(`${tag} box ${i}`, `${tag} in box ${i} (${x0.toFixed(2)}..${x1.toFixed(2)}, ${z0.toFixed(2)}..${z1.toFixed(2)}) at ${p.x.toFixed(2)},${p.z.toFixed(2)} t ${tt.toFixed(1)}`)
          }
          for (const o of [...others, ...shown.filter((x) => x !== wk)]) {
            if (o.group.scale.x < 1e-3) continue
            o.group.getWorldPosition(q)
            const d = Math.hypot(q.x - p.x, q.z - p.z)
            const lim = vis.includes(o) ? 0.16 : 0.24
            const key = `${tag} near ${o.role}${vis.includes(o) ? vis.indexOf(o) : ''}`
            if (d < lim && !issues.has(key)) issues.set(key, `${key}: ${d.toFixed(2)} at ${p.x.toFixed(2)},${p.z.toFixed(2)} t ${tt.toFixed(1)}`)
          }
        }
      }
      const tt = factory.arrivals.timetable()
      const lines = [...v.hits, ...(v.late !== null ? [`the arm not fully up at T ${v.late.toFixed(1)}`] : []), ...issues.values()]
      console.info(lines.length ? `[arrivals] ${count ? 'bus' : 'car'}: ${lines.length} problems:\n${lines.slice(0, 16).join('\n')}\n${JSON.stringify(tt)}` : `[arrivals] ${count ? 'bus' : 'car'} clear (${v.samples} vehicle samples; ${JSON.stringify(tt)})`)
      factory.arrivals.reset()
    }
    console.info(bad.size ? `[feet] ${bad.size} offenders:\n${[...bad.values()].map((b) => b[1]).join('\n')}` : `[feet] clear (${grounded.length} figures)`)
  }
  await step(0.75, 'Clocking the crew on')
  // every figure, drawn instanced
  const figures = workerMeshes()
  figures.meshes.forEach((m) => scene.add(m))
  // Small parts don't cast shadows: each caster is a second draw call, and at this
  // scale their shadows are a few pixels. The figures keep theirs.
  {
    const figs = new Set(figures.meshes)
    const sc = new Vector3()
    scene.updateMatrixWorld(true)
    scene.traverse((o) => {
      if (!o.isMesh || !o.castShadow || figs.has(o)) return
      if (o.parent?.userData.cast) return // the drones: their shadow on the floor shows their height
      if (o.isInstancedMesh) return void (o.castShadow = false) // boxes, paddles, lights
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
      o.getWorldScale(sc)
      if (o.geometry.boundingSphere.radius * Math.max(sc.x, sc.y, sc.z) < 0.3) o.castShadow = false
    })
  }
  // the office cat (cat.js): loaded after the world is up, in its own chunk; the
  // world runs the same without it
  let cat = null
  const catBuf = new Vector2()
  const fetchCat = () => import('./cat.js')
    .then((m) => m.loadCat(`${import.meta.env.BASE_URL}models/tux-cat.glb`))
    .then((c) => {
      cat = c
      cat.object.visible = false
      night.adopt(cat.object)
      cuttable(cat.object)
      scene.add(cat.object)
      dirty = true
    })
    .catch((err) => import.meta.env.DEV && console.warn('[cat] not loaded:', err.message))
  await step(0.8, 'Inking the outlines')
  // every ink edge drawn in one call (ink.js), once the whole world is built
  const ink = createInk(scene)
  // and the merged clay of every object, ring and moving part in a few (batch.js)
  const clayBatch = createBatches(scene)
  await step(0.87, 'Wiring the lamps')
  // the dark theme's night (night.js): the lamps' pools, halos and headlamps
  const beamed = []
  scene.traverse((o) => o.userData.beam && beamed.push(o))
  const night = createNight({
    scene,
    hemi,
    sun,
    catcher,
    vehicles: beamed,
    spots: SPOTS,
    heights,
    lamps: LAMPS.map(({ kind, x, z, yaw }) => {
      const { tip, halo, ...light } = POOLS[kind]
      const { x: out, y } = LAMP_HEAD[kind]
      const cx = Math.cos(yaw)
      const cz = -Math.sin(yaw)
      const head = [x + cx * out, y, z + cz * out]
      return { ...light, x: head[0], y, z: head[2], aim: [cx * Math.cos(tip), -Math.sin(tip), cz * Math.cos(tip)], halo, head }
    }),
  })
  cuttable(scene) // so the lab zone can lift off the room below (lift.js)
  await step(0.95, 'Warming up the graphics card') // the first frame compiles the shaders
  const byId = Object.fromEntries(entries.map((e) => [e.id, e]))
  // dev: sweep the truck's footprint along its whole route against every object,
  // belt and plinth, and the barrier posts (separating axes, in plan)
  if (import.meta.env.DEV) {
    const boxes = [...obstacles, ...entries.map((e) => e.bounds)].map((b) => [b.min.x, b.min.z, b.max.x, b.max.z])
    for (const [x, z] of factory.gatePosts) boxes.push([x - 0.06, z - 0.06, x + 0.06, z + 0.06])
    const hits = new Set()
    // the kerbs: no point of one may fall inside the truck's footprint
    const kerbs = factory.kerbPoints
    for (const [x, z, hx, hz] of factory.truckSweep()) {
      const ex = 0.8
      const ez = 0.43
      for (let i = 0; i < boxes.length; i++) {
        const [x0, z0, x1, z1] = boxes[i]
        const cx = (x0 + x1) / 2 - x
        const cz = (z0 + z1) / 2 - z
        const bx = (x1 - x0) / 2
        const bz = (z1 - z0) / 2
        // world axes
        const rx = ex * Math.abs(hx) + ez * Math.abs(hz)
        const rz = ex * Math.abs(hz) + ez * Math.abs(hx)
        if (Math.abs(cx) > rx + bx || Math.abs(cz) > rz + bz) continue
        // truck axes
        const along = Math.abs(cx * hx + cz * hz)
        const across = Math.abs(-cx * hz + cz * hx)
        if (along > ex + bx * Math.abs(hx) + bz * Math.abs(hz)) continue
        if (across > ez + bx * Math.abs(hz) + bz * Math.abs(hx)) continue
        hits.add(`${i} at ${x.toFixed(2)},${z.toFixed(2)} box ${boxes[i].map((v) => v.toFixed(2))}`)
      }
      for (const [px, pz] of kerbs) {
        const dx = px - x
        const dz = pz - z
        if (Math.abs(dx * hx + dz * hz) < ex && Math.abs(-dx * hz + dz * hx) < ez) hits.add(`kerb at ${px.toFixed(2)},${pz.toFixed(2)}`)
      }
    }
    console.info(hits.size ? `[truck sweep] ${hits.size} contacts:\n${[...hits].slice(0, 12).join('\n')}` : '[truck sweep] clear')
    // the visitors' car and bus, every route, the same way (a margin of 0.04)
    const vh = new Set()
    for (const [x, z, hx, hz, ex0, ez0] of factory.arrivals.sweep()) {
      const ex = ex0 + 0.04
      const ez = ez0 + 0.04
      for (let i = 0; i < boxes.length; i++) {
        const [x0, z0, x1, z1] = boxes[i]
        const cx = (x0 + x1) / 2 - x
        const cz = (z0 + z1) / 2 - z
        const bx = (x1 - x0) / 2
        const bz = (z1 - z0) / 2
        if (Math.abs(cx) > ex * Math.abs(hx) + ez * Math.abs(hz) + bx || Math.abs(cz) > ex * Math.abs(hz) + ez * Math.abs(hx) + bz) continue
        if (Math.abs(cx * hx + cz * hz) > ex + bx * Math.abs(hx) + bz * Math.abs(hz)) continue
        if (Math.abs(-cx * hz + cz * hx) > ez + bx * Math.abs(hz) + bz * Math.abs(hx)) continue
        vh.add(`box ${i} at ${x.toFixed(2)},${z.toFixed(2)}`)
      }
      for (const [px, pz] of kerbs) {
        const dx = px - x
        const dz = pz - z
        if (Math.abs(dx * hx + dz * hz) < ex && Math.abs(-dx * hz + dz * hx) < ez) vh.add(`kerb ${px.toFixed(2)},${pz.toFixed(2)} at ${x.toFixed(2)},${z.toFixed(2)}`)
      }
    }
    console.info(vh.size ? `[arrivals sweep] ${vh.size} contacts:\n${[...vh].slice(0, 12).join('\n')}` : '[arrivals sweep] clear (car in, bus in, back and out)')
    // and the drones' flights against the same boxes, in 3D: a drone is 0.25 across
    const solids = [...obstacles, ...entries.map((e) => e.bounds)]
    const near = new Map() // one line per object hit, the first contact
    for (const [x, y0, y1, z] of factory.droneSweep())
      for (let i = 0; i < solids.length; i++) {
        const b = solids[i]
        if (x > b.min.x - 0.25 && x < b.max.x + 0.25 && z > b.min.z - 0.25 && z < b.max.z + 0.25 && y0 < b.max.y && y1 > b.min.y)
          if (!near.has(i)) near.set(i, `${i} (${b.min.x.toFixed(1)}..${b.max.x.toFixed(1)}, ${b.min.z.toFixed(1)}..${b.max.z.toFixed(1)}) at ${x.toFixed(2)},${((y0 + y1) / 2).toFixed(2)},${z.toFixed(2)} top ${b.max.y.toFixed(2)}`)
      }
    // and the fly-by never comes within 1.0 of the courier (an hour, every 0.1 s)
    let close = null
    for (let T = 0; T < 3600; T += 0.1) {
      const c = factory.courierAt(T)
      if (!c) continue
      const f = factory.flyAt(T, {})
      const d = f.on ? Math.hypot(f.x - c.x, f.y - c.y, f.z - c.z) : Infinity
      if (d < 1.0 && (!close || d < close.d)) close = { d, T }
    }
    // the printed drone and the bugs: 1.0 from every other flier, and the bugs
    // from the aircraft climbing out (4 hours of visits)
    const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
    let bugN = 0
    for (let T = 0; T < 14400; T += 0.1) {
      const printed = factory.printedAt(T)
      const bugs = turrets.bugsAt(T)
      if (!printed && !bugs.length) continue
      const f = factory.flyAt(T, {})
      const others = { courier: factory.courierAt(T), 'fly-by': f.on ? f : null }
      const ls = factory.launchSince(T)
      if (ls > L.roll && ls < L.gone) {
        const a = launchPose(ls, {})
        others.aircraft = { x: layout.boeing[0] + a.x, y: a.y, z: layout.boeing[1] + a.z }
      }
      bugN += bugs.length
      for (const [who, o] of Object.entries(others)) {
        if (!o) continue
        if (printed && gap(printed, o) < 1) near.set(`printed ${who}`, `the printed drone ${gap(printed, o).toFixed(2)} from the ${who} at T ${T.toFixed(1)}`)
        for (const b of bugs) if (gap(b, o) < 1) near.set(`bug ${who}`, `a bug ${gap(b, o).toFixed(2)} from the ${who} at T ${T.toFixed(1)}`)
      }
      if (printed) for (const b of bugs) if (gap(b, printed) < 1) near.set('bug printed', `a bug ${gap(b, printed).toFixed(2)} from the printed drone at T ${T.toFixed(1)}`)
    }
    if (!bugN) near.set('bugs', 'no bugs seen at all')
    if (close) near.set('fly', `the fly-by ${close.d.toFixed(2)} from the courier at T ${close.T.toFixed(1)}`)
    console.info(near.size ? `[drone sweep] ${near.size} contacts:\n${[...near.values()].slice(0, 12).join('\n')}` : '[drone sweep] clear (both pads, and the fly-by, the printed drone and the bugs kept 1.0 from every flier)')
    // [lamps]: every lamp clear of the figures (above), the objects, belts and
    // plinths, the roads and kerbs (so of every vehicle), the fliers and the launch,
    // and each work light's lit face turned to the house view
    {
      const hits = [...lampHits.values()]
      const lampBoxes = lamps.map((g) => new Box3().setFromObject(g))
      const others = solids.filter((b) => !lampBoxes.some((lb) => lb.equals(b)))
      const name = (l) => `the ${l.kind} lamp at ${l.x},${l.z}`
      const home = new Vector3(Math.cos(PITCH) * Math.sin(YAW), Math.sin(PITCH), Math.cos(PITCH) * Math.cos(YAW))
      LAMPS.forEach((l, i) => {
        const b = lampBoxes[i]
        // objects, belts, plinths (plan, 0.03 apart)
        others.forEach((o, j) => {
          if (b.min.x < o.max.x + 0.03 && b.max.x > o.min.x - 0.03 && b.min.z < o.max.z + 0.03 && b.max.z > o.min.z - 0.03 && b.min.y < o.max.y && b.max.y > o.min.y)
            hits.push(`${name(l)} against box ${j} (${o.min.x.toFixed(2)}..${o.max.x.toFixed(2)}, ${o.min.z.toFixed(2)}..${o.max.z.toFixed(2)})`)
        })
        // on the bare floor, off every plinth and its lip
        const f = l.kind === 'street' ? 0.06 : 0.1
        for (const [cx, cz] of [[-f, -f], [f, -f], [-f, f], [f, f], [0, 0]]) {
          const x = l.x + cx
          const z = l.z + cz
          if (groundAt(x, z) > 0.001 || onEdge(x, z)) hits.push(`${name(l)} on a plinth or its lip at ${x.toFixed(2)},${z.toFixed(2)}`)
        }
        // off the roads and their kerbs: the vehicles keep to them
        const overMain = b.max.z > MAIN_Z - 1.0 - 0.02 && b.min.z < MAIN_Z + 1.0 + 0.02 // factory.js: MAIN_W
        const overLab = b.max.x > ROAD_X - 1.2 - 0.02 && b.min.x < ROAD_X + 1.2 + 0.02 && b.max.z > -7 // and ROAD_W
        if (overMain || overLab) hits.push(`${name(l)} over the ${overMain ? 'main' : 'lab'} road (${b.min.x.toFixed(2)}..${b.max.x.toFixed(2)}, ${b.min.z.toFixed(2)}..${b.max.z.toFixed(2)})`)
        for (const [px, pz] of factory.kerbPoints) if (px > b.min.x - 0.03 && px < b.max.x + 0.03 && pz > b.min.z - 0.03 && pz < b.max.z + 0.03) {
          hits.push(`${name(l)} on the kerb at ${px.toFixed(2)},${pz.toFixed(2)}`)
          break
        }
        // the lit face toward the house view
        if (l.kind === 'work') {
          const n = new Vector3(Math.cos(l.yaw), 0, -Math.sin(l.yaw)).multiplyScalar(Math.cos(0.35)).setY(-Math.sin(0.35))
          if (n.dot(home) < 0.1) hits.push(`${name(l)}: its lit face is turned away from the house view (${n.dot(home).toFixed(2)})`)
        }
      })
      // the fliers: the courier, the printed drone and the bugs (0.25 clear of a
      // lamp, four hours), and the fly-by (the drone sweep has it against the boxes)
      const grow = lampBoxes.map((b) => b.clone().expandByScalar(0.25))
      const inLamp = (o, who, T) => {
        const i = grow.findIndex((b) => b.containsPoint(new Vector3(o.x, o.y, o.z)))
        if (i >= 0 && !hits.some((h) => h.startsWith(who))) hits.push(`${who} at ${name(LAMPS[i])}, T ${T.toFixed(1)}`)
      }
      for (let T = 0; T < 14400; T += 0.1) {
        const c = factory.courierAt(T)
        if (c) inLamp(c, 'the courier', T)
        const pd = factory.printedAt(T)
        if (pd) inLamp(pd, 'the printed drone', T)
        for (const bug of turrets.bugsAt(T)) inLamp(bug, 'a bug', T)
        const f = factory.flyAt(T, {})
        if (f.on) inLamp(f, 'the fly-by', T)
      }
      // the aircraft's roll and climb: its plan cross, 0.15 clear, while under a lamp's top
      const [ox, oz] = layout.boeing
      for (let s = L.back; s < L.gone; s += 0.02) {
        const a = launchPose(s, {})
        if (a.y > 1.5) continue
        const hx = Math.cos(a.yaw)
        const hz = -Math.sin(a.yaw)
        LAMPS.forEach((l, i) => {
          const b = lampBoxes[i]
          for (const [x, z] of [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.min.x, b.max.z], [b.max.x, b.max.z], [l.x, l.z]]) {
            const dx = x - (ox + a.x)
            const dz = z - (oz + a.z)
            const u = dx * hx + dz * hz
            const v = -dx * hz + dz * hx
            if ([[-0.03, 1.9, 0.32], [-0.12, 0.46, 1.22], [-0.72, 0.4, 0.62]].some(([cc, ll, ww]) => Math.abs(u - cc) < ll / 2 + 0.15 && Math.abs(v) < ww / 2 + 0.15)) {
              if (!hits.some((h) => h.startsWith('the aircraft'))) hits.push(`the aircraft over ${name(l)} at ${s.toFixed(2)} s`)
              return
            }
          }
        })
      }
      console.info(hits.length ? `[lamps] ${hits.length} offenders:\n${hits.slice(0, 16).join('\n')}` : `[lamps] clear (${LAMPS.length} lamps: figures, objects, belts, plinths, roads, fliers, the launch; lit faces to the house view)`)
    }
  }
  // the overview fits the content (objects, belts, the truck at the dock), not the
  // whole floor
  const worldBox = new Box3()
  entries.forEach((e) => worldBox.union(e.bounds))
  worldBox.union(framed)
  worldBox.max.x = Math.min(worldBox.max.x, EDGE + 0.3) // the gate; the road beyond it is just floor

  /* ---- camera ---- */
  // the camera's basis comes straight from yaw and pitch (dir: towards the camera,
  // right: level, up: dir x right), so it turns smoothly through the top view
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, BACK + 120)
  const right = new Vector3()
  const up = new Vector3()
  const dir = new Vector3()
  const basis = new Matrix4()
  const size = { w: 1, h: 1 }
  // target: a point on the plane through the origin facing the camera, at the
  // screen's centre; half = half the frustum height, world units
  const view = { target: new Vector3(), half: 8, yaw: YAW, pitch: PITCH }
  function setAngles(yaw, pitch) {
    view.yaw = yaw
    view.pitch = pitch
    const cp = Math.cos(pitch)
    const sp = Math.sin(pitch)
    dir.set(cp * Math.sin(yaw), sp, cp * Math.cos(yaw))
    right.set(Math.cos(yaw), 0, -Math.sin(yaw))
    up.set(-sp * Math.sin(yaw), cp, -sp * Math.cos(yaw))
    camera.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, dir))
  }
  setAngles(YAW, PITCH)
  // the point the view turns about: where the screen's centre meets the floor, or,
  // looking along the floor, the point of the centre line nearest the content
  const pivotAt = (target, out = new Vector3()) => {
    if (dir.y > 0.2) return out.copy(target).addScaledVector(dir, -target.y / dir.y)
    const s = content.getCenter(out).sub(target).dot(dir)
    return out.copy(target).addScaledVector(dir, s)
  }
  // the target (on the camera-facing plane through the origin) that puts p at the centre
  const onPlane = (p, out = new Vector3()) => out.copy(p).addScaledVector(dir, -p.dot(dir))
  // The levels: the lab, and the room below it (below/below.js, loaded on the first
  // way down), which lies straight under the lab zone at the same scale. Going down,
  // the camera glides out to the whole zone; then the zone rises off the room, still
  // running, and goes out of focus (lift.js): `ride.p` is how far, 0 to 1. Coming up
  // it settles back and the lab is drawn alone again.
  let level = 'lab'
  let content = worldBox // what this level's overview fits
  const origin = new Vector3() // where this level stands (the room is off to one side)
  const ride = { to: 'lab', p: 0, hand: null, rest: null } // hand: where the levels rail holds it; rest: the room's view to ride to or from
  let below = null // the floor in view down there: one of `rooms`
  let want = 'below' // and the one asked for: 'below' (every project) or 'site' (this website)
  const rooms = {}
  let belowT = 0
  let beat = 0
  const lastCam = camera.matrixWorld.clone()
  let lastZoom = 0
  let shadeAll = 3 // the room's first frames always draw their shadows
  const still = () => motion.matches
  let labView = null // where the lab's camera was, to come back to
  let overview = { target: new Vector3(), half: 8 } // the resting view
  let full = overview // the whole content in view: pan and zoom limits are relative to it

  // with reduced motion nothing moves on its own, so a frame is drawn only when
  // something changed: the view, a hover, the size
  let dirty = true
  // the week's visitors (analytics.js): asked once, never waited on; the lab's
  // visitors arrive once it is in and the intro has finished (arrivals.js)
  let visitorCount
  weekVisitors().then((n) => {
    visitorCount = n ?? 0
    dirty = true
  })
  reducedQuery.addEventListener('change', () => (dirty = true))
  function apply() {
    dirty = true
    const a = size.w / size.h
    const half = view.half
    camera.top = half
    camera.bottom = -half
    camera.left = -half * a
    camera.right = half * a
    camera.position.copy(view.target).addScaledVector(dir, BACK).add(origin)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  // set by the first drag, wheel or pinch: after that the overview is theirs and
  // nothing reframes it on its own (the life is in the workers and belts)
  let moved = false
  const markMoved = () => (moved = true)


  // the view that fits a box inside a screen rectangle (CSS px)
  const corner = new Vector3()
  // (half: keep this zoom instead, and only centre the box on the rectangle)
  function fit(box3, area, pad = 1.08, half = 0) {
    let r0 = Infinity, r1 = -Infinity, u0 = Infinity, u1 = -Infinity
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box3.max.x : box3.min.x, i & 2 ? box3.max.y : box3.min.y, i & 4 ? box3.max.z : box3.min.z)
      const r = corner.dot(right)
      const u = corner.dot(up)
      r0 = Math.min(r0, r); r1 = Math.max(r1, r)
      u0 = Math.min(u0, u); u1 = Math.max(u1, u)
    }
    const s = half ? (half * 2) / size.h : Math.max((r1 - r0) / area.w, (u1 - u0) / area.h) * pad // world units per px
    const cr = (r0 + r1) / 2
    const cu = (u0 + u1) / 2
    // put the box centre on the area's centre
    const dx = area.x + area.w / 2 - size.w / 2
    const dy = area.y + area.h / 2 - size.h / 2
    const target = new Vector3()
      .addScaledVector(right, cr - dx * s)
      .addScaledVector(up, cu + dy * s)
    return { target, half: (s * size.h) / 2 }
  }

  /* ---- motion ---- */
  let tween = null
  let focused = null
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
  const easeOut = (t) => 1 - (1 - t) ** 3
  const easeInOutSine = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t)
  const easeInOutQuint = (t) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2)
  // a tween runs in pivot space: the floor point at the centre, the zoom and the
  // angles, so a turn keeps what's in the middle where it is
  const stateOf = (to, yaw = view.yaw, pitch = view.pitch) => ({ pivot: pivotAt(to.target), half: to.half, yaw, pitch })
  const pv = new Vector3()
  function setState(st) {
    setAngles(st.yaw, st.pitch)
    onPlane(st.pivot, view.target)
    view.half = st.half
  }
  // a view: { target, half } (fitted at the current angles), or a state with yaw and pitch
  function goTo(to, duration = 0.9, ease = easeInOut) {
    const st = to.pivot ? to : stateOf(to)
    const turns = st.yaw !== view.yaw || st.pitch !== view.pitch
    if (motion.matches || !duration) {
      tween = null
      setState(st)
      if (turns) resizeLimits()
      apply()
      return
    }
    tween = { from: stateOf(view), to: st, t: 0, duration, ease, turns }
  }
  // the shortest way round to a yaw
  const nearYaw = (from, to) => from + ((((to - from) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI
  // turn to an angle. The top and the four sides frame the whole workshop at
  // that angle (like the overview); the isos, edges and home keep what's in the
  // middle and the zoom, except home, which goes back to the house overview.
  function turn(yaw, pitch, frame) {
    if (focused) return
    endIntro()
    markMoved()
    yaw = nearYaw(view.yaw, yaw)
    let st
    if (frame) {
      const keep = [view.yaw, view.pitch]
      setAngles(yaw, pitch)
      resizeLimits()
      st = stateOf(overview)
      setAngles(...keep)
      resizeLimits()
    } else st = { pivot: pivotAt(view.target), half: view.half, yaw, pitch }
    goTo(st, 0.8, easeInOut)
  }
  // the nearest quarter turn (from the house angle, exactly between two, Front is down)
  const snapYaw = () => Math.round(view.yaw / (Math.PI / 2) - 0.01) * (Math.PI / 2)
  function turnTo(name) {
    const v = VIEWS[name]
    if (!v) return
    turn(v[0] ?? snapYaw(), v[1], v[1] !== PITCH || name === 'home')
    onView?.(name)
  }
  // a click on the cube: a face centre is that face's view, an edge or a corner
  // looks along it (corners are the isos)
  function turnToRegion(key) {
    const [x, y, z] = key.split(',').map(Number)
    const side = !!(x || z)
    if (y > 0 && !side) turn(snapYaw(), Math.PI / 2, true)
    else turn(side ? Math.atan2(x, z) : view.yaw, y > 0 ? (x && z ? PITCH : 45 * D2R) : 0, y <= 0 && !(x && z))
    onView?.(key)
  }

  /* ---- pan and zoom ---- */
  const pointers = new Map()
  let drag = null
  const clampView = () => {
    const off = view.target.clone().sub(full.target)
    const a = size.w / size.h
    // the further in you are, the further you may pan, so every edge stays reachable
    const slack = Math.max(0.15, 1 - view.half / full.half)
    const limR = full.half * a * (0.25 + slack * 0.6)
    const limU = full.half * (0.25 + slack * 0.6)
    const r = Math.max(-limR, Math.min(limR, off.dot(right)))
    const u = Math.max(-limU, Math.min(limU, off.dot(up)))
    view.target.copy(full.target).addScaledVector(right, r).addScaledVector(up, u)
    view.half = Math.max(full.half * 0.22, Math.min(full.half * 1.15, view.half))
  }
  function zoomAt(px, py, factor) {
    // keep the point under the cursor fixed while zooming
    const s0 = (view.half * 2) / size.h
    const half = Math.max(full.half * 0.22, Math.min(full.half * 1.15, view.half * factor))
    const s1 = (half * 2) / size.h
    const dx = px - size.w / 2
    const dy = py - size.h / 2
    view.target.addScaledVector(right, dx * (s0 - s1)).addScaledVector(up, -dy * (s0 - s1))
    view.half = half
    clampView()
    apply()
  }
  const local = (e) => {
    const r = canvas.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }

  // the middle button orbits: no autoscroll
  canvas.addEventListener('mousedown', (e) => e.button === 1 && e.preventDefault())
  // the right button grabs and pans: no browser menu (save image and so on)
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  canvas.addEventListener('pointerdown', (e) => {
    endIntro()
    markMoved()
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, local(e))
    tween = null
    follow = null
    if (e.pointerType === 'mouse' && e.button === 1) {
      e.preventDefault()
      // turn about the floor point at the centre; never below 15 degrees, unless a
      // side view already put it lower
      drag = { orbit: true, last: local(e), moved: true, pivot: pivotAt(view.target), floor: Math.min(PITCH_MIN, view.pitch) }
      canvas.style.cursor = 'grabbing'
    } else if (pointers.size === 1) {
      drag = { start: local(e), last: local(e), moved: false, grab: e.pointerType === 'mouse' && e.button === 2 }
      if (drag.grab) canvas.style.cursor = 'grabbing'
    }
    else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]
      drag = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), moved: true }
    }
  })
  canvas.addEventListener('pointermove', (e) => {
    const p = local(e)
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType === 'mouse') {
        const id = pick(p)
        setHovered(id)
        setTurret(id ? null : turretAt(p))
      }
      return
    }
    pointers.set(e.pointerId, p)
    if (!drag || focused) return
    if (drag.orbit) {
      // 1:1: a pixel is always the same turn; drag down to look more from above
      const yaw = view.yaw - (p[0] - drag.last[0]) * ORBIT
      const pitch = Math.max(drag.floor, Math.min(Math.PI / 2, view.pitch + (p[1] - drag.last[1]) * ORBIT))
      setAngles(yaw, pitch)
      onPlane(drag.pivot, view.target)
      resizeLimits()
      apply()
      drag.last = p
      return
    }
    if (pointers.size === 2 && drag.pinch) {
      const [a, b] = [...pointers.values()]
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1])
      zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, drag.pinch / dist)
      drag.pinch = dist
      return
    }
    if (!drag.moved && Math.hypot(p[0] - drag.start[0], p[1] - drag.start[1]) > 5) {
      drag.moved = true
      canvas.style.cursor = 'grabbing'
    }
    if (drag.moved) {
      // 1:1: the floor stays under the pointer
      const s = (view.half * 2) / size.h
      view.target.addScaledVector(right, -(p[0] - drag.last[0]) * s).addScaledVector(up, (p[1] - drag.last[1]) * s)
      clampView()
      apply()
    }
    drag.last = p
  })
  const release = (e) => {
    pointers.delete(e.pointerId)
    if (pointers.size) return
    const wasDrag = drag?.moved || drag?.grab // a right click never selects
    drag = null
    canvas.style.cursor = hovered ? 'pointer' : ''
    if (wasDrag || e.type === 'pointercancel') return
    const hit = pick(local(e))
    // no hover on a touch screen: a tap puts a turret's tally up for a moment
    if (e.pointerType !== 'mouse') setTurret(hit ? null : turretAt(local(e)), 3000)
    if (hit) onSelect?.(hit)
    else onBackground?.()
  }
  canvas.addEventListener('pointerup', release)
  canvas.addEventListener('pointercancel', release)
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (focused) return
      e.preventDefault()
      if (level === 'below' && below.solo && !e.ctrlKey) return // the wheel steps through the story (story.js); a pinch still zooms
      follow = null
      endIntro()
      markMoved()
      tween = null
      const [x, y] = local(e)
      zoomAt(x, y, Math.exp(e.deltaY * 0.0012))
    },
    { passive: false },
  )

  /* ---- picking and hover ---- */
  const raycaster = new Raycaster()
  raycaster.layers.enable(HIDDEN) // the objects' meshes, drawn by their batches (batch.js)
  const ndc = new Vector2()
  const roots = entries.map((e) => e.root)
  let hovered = null
  function pick([x, y]) {
    ndc.set((x / size.w) * 2 - 1, -(y / size.h) * 2 + 1)
    raycaster.setFromCamera(ndc, camera)
    const hit = raycaster.intersectObjects(level === 'lab' ? roots : below.entries.map((e) => e.root), true)[0]
    return hit?.object.userData.itemId ?? null
  }
  // a bug turret near the pointer: a small target, so near counts, in screen space
  const turretAt = ([x, y]) => {
    if (level !== 'lab') return null
    const r = Math.max(18, (0.45 * size.h) / (2 * view.half))
    let best = null
    TURRETS.forEach((T, k) => {
      const [px, py] = onScreen(T.x, 0.36, T.z)
      const d = Math.hypot(px - x, py - y)
      if (d < r && (best === null || d < best.d)) best = { k, d }
    })
    return best ? best.k : null
  }
  const onScreen = (x, y, z) => {
    proj.set(x, y, z).project(camera)
    return [(proj.x * 0.5 + 0.5) * size.w, (-proj.y * 0.5 + 0.5) * size.h]
  }
  let turret = null // the one whose tally is up
  let turretTimer = 0
  function setTurret(k, ms = 0) {
    clearTimeout(turretTimer)
    if (ms) turretTimer = setTimeout(() => setTurret(null), ms)
    if (turret === k) return
    turret = k
    dirty = true
  }
  function setHovered(id) {
    if (hovered === id) return
    hovered = id
    canvas.style.cursor = id ? 'pointer' : ''
    onHover?.(id)
  }
  canvas.addEventListener('pointerleave', (e) => {
    setHovered(null)
    if (e.pointerType === 'mouse') setTurret(null)
  })

  /* ---- size ---- */
  function resize() {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (!w || !h) return
    size.w = w
    size.h = h
    renderer.setSize(w, h, false)
    resizeLimits()
    const to = focused && level === 'lab' ? fit(byId[focused].bounds, viewArea('focus'), 1.65) : (level === 'below' && ride.p === 1 && belowFit()) || overview
    if (tween) tween.to = { ...stateOf(to), yaw: tween.to.yaw, pitch: tween.to.pitch }
    else {
      view.target.copy(to.target)
      view.half = to.half
      apply()
    }
  }
  function resizeLimits() {
    full = fit(content, viewArea('overview'), 1.0)
    // portrait phones: the content is wide, so start zoomed in 2x on the middle,
    // in the part of the screen the intro card leaves free, and let people pan. A short
    // screen (a browser's bars take a fifth of a phone) zooms in less, down to 1.4x
    const narrow = level === 'lab' && size.w < 760 && size.w / size.h < 0.8
    const rest = narrow && viewArea('rest')
    overview = narrow ? fit(content, rest, 1, full.half * Math.min(0.7, Math.max(0.5, (0.5 * rest.w) / rest.h))) : full
  }
  new ResizeObserver(resize).observe(canvas)

  /* ---- intro: everything grows up out of the floor ---- */
  // Like a model being built: objects extrude from the floor in a ripple out from
  // Henry's office, then the workers appear. About 2.5 s; any input skips it.
  const builds = [...entries.map((e) => ({ o: e.root, pop: false })), ...floorParts]
  const wp = new Vector3()
  let introEnd = 0
  for (const b of builds) {
    b.o.getWorldPosition(wp)
    b.delay = 0.35 + (b.at ?? Math.hypot(wp.x, wp.z)) * 0.14 + (b.pop ? 0.3 : 0)
    b.dur = b.pop ? 0.4 : 0.7
    b.base = b.o.scale.clone()
    introEnd = Math.max(introEnd, b.delay + b.dur)
  }
  let introT = motion.matches ? introEnd : 0
  // extrude with a long ease-out, no overshoot: a model being built, not a toy popping
  const back = (x) => 1 - (1 - x) ** 4
  function stepIntro(dt) {
    if (introT >= introEnd && builds.done) return
    introT = Math.min(introEnd, introT + dt)
    for (const b of builds) {
      const k = Math.min(1, Math.max(0, (introT - b.delay) / b.dur))
      const e = Math.max(0.0001, back(k))
      if (b.pop) b.o.scale.copy(b.base).multiplyScalar(k ? e : 0.0001)
      else b.o.scale.set(b.base.x, b.base.y * (k ? e : 0.0001), b.base.z)
    }
    if (introT >= introEnd) {
      builds.done = true
      onReady?.()
    }
  }
  function endIntro() {
    if (introT < introEnd) introT = introEnd
  }

  /* ---- the view cube ---- */
  // drawn into its element's box (cubeEl, placed by CSS) after the main pass, by
  // the same renderer; the element takes the pointer for it
  renderer.info.autoReset = false
  const cube = cubeEl ? createViewCube() : null
  let cubeBox = null
  function measureCube() {
    if (!cube) return
    const r = cubeEl.getBoundingClientRect()
    const c = canvas.getBoundingClientRect()
    cubeBox = r.width && r.height ? { x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height } : null
    dirty = true
  }
  function drawCube() {
    if (!cubeBox) return
    cube.sync(camera.quaternion)
    const { x, y, w, h } = cubeBox
    const by = size.h - y - h
    renderer.autoClear = false
    renderer.setScissorTest(true)
    renderer.setScissor(x, by, w, h)
    renderer.setViewport(x, by, w, h)
    renderer.clearDepth()
    renderer.render(cube.scene, cube.camera)
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, size.w, size.h)
    renderer.autoClear = true
  }
  if (cube) {
    new ResizeObserver(measureCube).observe(cubeEl)
    addEventListener('resize', measureCube)
    const at = (e) => {
      const r = cubeEl.getBoundingClientRect()
      return cube.regionAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
    }
    const light = (key) => {
      if (cube.hover(key)) dirty = true
      cubeEl.style.cursor = key ? 'pointer' : ''
    }
    cubeEl.addEventListener('pointermove', (e) => light(at(e)))
    cubeEl.addEventListener('pointerleave', () => light(null))
    cubeEl.addEventListener('click', (e) => {
      const key = at(e)
      if (key) turnToRegion(key)
    })
  }

  /* ---- frame loop ---- */
  const timer = new Timer()
  const inkColor = new Color(INK)
  const DAY_ACCENT = new Color(ACCENT)
  const NIGHT_ACCENT = new Color(0x86c5f5) // hovered edges, light enough for the dark
  const accentColor = new Color(ACCENT)
  let nightK = startNight ? 1 : 0 // 0 day, 1 night
  let nightTo = nightK
  let lit = 0 // the lamps come on once the intro has grown them, not before
  function applyNight() {
    night.set(nightK, lit)
    cube?.night(nightK)
    below?.setNight(nightK, scene.background)
    accentColor.lerpColors(DAY_ACCENT, NIGHT_ACCENT, nightK)
    dirty = true
  }
  applyNight()
  const proj = new Vector3()
  let t = 0
  const labels = entries.map((e) => ({ id: e.id, x: 0, y: 0 }))
  let belowLabels = []

  /* ---- between the levels ---- */
  const RIDE_S = 1.6
  const edge = createEdge()
  scene.add(edge.group)
  const overlay = createOverlay(renderer)
  const labCam = camera.clone()
  // the whole zone in the middle of the screen, from the house angle: where it lifts from
  const zoneBox = new Box3(new Vector3(ZONE.x0, -0.5, ZONE.z0), new Vector3(ZONE.x1, 2, ZONE.z1))
  function zoneState() {
    const keep = [view.yaw, view.pitch]
    setAngles(YAW, PITCH)
    const to = fit(zoneBox, { x: 0, y: 0, w: size.w, h: size.h }, 1.08)
    const st = { pivot: pivotAt(to.target), half: to.half, yaw: YAW, pitch: PITCH }
    setAngles(...keep)
    return st
  }
  let loading = null
  // fetch and build the room; the lab stays as it is until it's ready
  function loadBelow() {
    loading ??= Promise.all([import('./below/below.js'), import('./below/site.js'), import('./below/room.js')])
      .then(([a, b, { ORIGIN }]) => {
        makeFloor = { below: () => a.createBelow(factory.rampFrom), site: () => b.createSite(), origin: ORIGIN }
        if (level === 'lab') enterFloor()
        dirty = true
      })
      .catch((err) => {
        // couldn't be fetched: stay up, and let the next try fetch it again
        console.error('The room below did not load.', err)
        loading = null
        if (ride.to !== 'below') return
        ride.to = 'lab'
        canvas.style.pointerEvents = ''
        goTo(labView, 0.6)
        onLift?.(null, true)
      })
    return loading
  }
  let makeFloor = null
  // the floor asked for is the one in view, built the first time it's needed
  function enterFloor() {
    if (!rooms[want]) {
      rooms[want] = makeFloor[want]()
      rooms[want].origin = makeFloor.origin
      rooms[want].setNight(nightK, scene.background)
    }
    below = rooms[want]
    below.go?.(storyStep, still())
    belowLabels = below.entries.filter((e) => e.anchor).map((e) => ({ id: e.id, anchor: e.anchor, x: 0, y: 0 }))
    shadeAll = 3
  }
  // from one floor down there to the other: this one goes up out of view, and the next
  // comes up after it (or down, going back up a floor)
  let switching = 0
  function switchFloor() {
    if (!makeFloor) return // still loading: it opens on the floor asked for
    clearTimeout(switching)
    follow = null
    const way = want === 'site' ? -1 : 1
    const slide = (k) => {
      const st = stateOf({ target: view.target.clone().addScaledVector(up, way * k * view.half), half: view.half })
      return st
    }
    const swap = () => {
      switching = 0
      enterFloor()
      content = below.box
      setHovered(null)
      if (ride.p === 1 && ride.to === 'below') {
        setAngles(YAW, PITCH)
        resizeLimits()
        const to = belowFit() ?? overview
        view.half = to.half
        view.target.copy(to.target).addScaledVector(up, -way * 0.35 * to.half)
        apply()
        goTo(to, 0.7, easeOut)
      } else {
        resizeLimits()
        ride.rest = { ...stateOf(overview), yaw: YAW, pitch: PITCH }
      }
      canvas.style.opacity = ''
      canvas.style.transition = still() ? '' : 'opacity 260ms'
      if (level === 'below' && ride.p === 1) canvas.style.pointerEvents = ''
      dirty = true
    }
    if (still()) return swap()
    canvas.style.pointerEvents = 'none'
    canvas.style.transition = 'opacity 200ms'
    canvas.style.opacity = '0'
    if (ride.p === 1) goTo(slide(0.35), 0.25, (k) => k * k)
    switching = setTimeout(swap, 210)
  }
  // The step of a floor's story on show (below/site.js): the camera goes along with what
  // moves, easing from where it stands to where the step is best seen
  let storyStep = -1
  let follow = null
  function setStep(i) {
    storyStep = i
    if (want !== 'site' || below !== rooms.site || !below || switching) return
    const off = below.go(i, still())
    dirty = true
    follow = null
    if (level !== 'below' || ride.p < 1) return
    const to = stateOf(belowFit() ?? overview)
    if (!off) return goTo(to, 1.1, easeInOut)
    tween = null
    const from = stateOf(view)
    const a = below.follow().at.clone()
    follow = { from, to, a, b: null }
  }
  function stepFollow() {
    if (!follow) return
    const { at, k } = below.follow()
    const { from, to, a } = follow
    // the view moves by what the thing has moved, and by what is left over between the
    // two views, so it ends framed on the step
    follow.b ??= below.stop()
    const left = (axis) => to.pivot[axis] - from.pivot[axis] - (follow.b[axis] - a[axis])
    pv.copy(from.pivot)
    pv.x += at.x - a.x + left('x') * k
    pv.z += at.z - a.z + left('z') * k
    const out = 1 + 0.12 * Math.sin(Math.PI * k) // a little further off on the way
    setAngles(from.yaw, from.pitch)
    onPlane(pv, view.target)
    view.half = (from.half + (to.half - from.half) * k) * out
    apply()
    if (k >= 1) follow = null
  }
  function swapLevel(to) {
    setHovered(null)
    setTurret(null)
    tween = null
    level = to
    // the room shares the lab's coordinates, so the view carries straight over
    if (to === 'below') {
      content = below.box
      origin.copy(below.origin)
      resizeLimits()
      ride.rest = { ...stateOf(overview), yaw: YAW, pitch: PITCH }
      rideView()
    } else {
      content = worldBox
      origin.set(0, 0, 0)
      resizeLimits()
      canvas.style.pointerEvents = ''
      if (focused) goTo(fit(byId[focused].bounds, viewArea('focus'), 1.65), 1, easeInOutQuint)
      else goTo(labView, 0.8)
    }
    apply()
  }
  // the station down there whose panel is open: the camera goes to it once it's down
  let belowFocus = null
  const belowFit = () => {
    const at = below?.focusBox?.()
    if (at) return fit(at, viewArea('step'), 1.12)
    const e = belowFocus && below?.entries.find((x) => x.id === belowFocus)
    return e ? fit(e.bounds, viewArea('focus'), 1.65) : null
  }
  // the camera goes with the lift, so dragging the rail carries both
  function rideView() {
    const a = zoneState()
    const b = ride.rest
    const e = easeInOut(ride.p)
    const mix = (x, y) => x + (y - x) * e
    setState({ pivot: a.pivot.lerp(b.pivot, e), half: mix(a.half, b.half), yaw: mix(YAW, nearYaw(YAW, b.yaw)), pitch: mix(PITCH, b.pitch) })
    resizeLimits()
    apply()
  }
  function stepRide(dt, still) {
    if (level === 'lab') {
      if (ride.to !== 'below' || !makeFloor || tween || !builds.done) return
      enterFloor()
      ride.p = still ? 1 : 0
      swapLevel('below')
      if (still) {
        canvas.style.pointerEvents = ''
        if (belowFit()) goTo(belowFit(), 1)
      }
      return
    }
    const end = ride.hand ?? (ride.to === 'below' ? 1 : 0)
    if (ride.held || ride.p === end) return
    if (ride.p === 1) {
      ride.rest = stateOf(view)
      tween = null
      canvas.style.pointerEvents = 'none'
    }
    // by hand it keeps up with the handle; on its own it takes RIDE_S
    const step = still ? 1 : dt / (ride.hand === null ? RIDE_S : 0.35)
    ride.p = end > ride.p ? Math.min(end, ride.p + step) : Math.max(end, ride.p - step)
    rideView()
    if (ride.p === 1) {
      canvas.style.pointerEvents = ''
      if (belowFit()) goTo(belowFit(), 1, easeInOutQuint)
    }
  }
  // the lab's two layers for this frame, copied off the canvas before the room is drawn
  function drawLifted() {
    const { p } = ride
    const e = easeInOut(p)
    // looking down on it, the lab would hide the room it hangs over: it fades out
    const over = 1 - smooth(0.75, 1.05, view.pitch)
    const round = Math.max(0, 1 - p / 0.4)
    const zone = (1 - 0.3 * smooth(0.5, 1, p)) * (1 - e + e * over) * (below.solo ? 1 - smooth(0.55, 1, p) : 1)
    overlay.set('round', round, 0, size)
    overlay.set('zone', zone, 3.2 * smooth(0.2, 1, p), size)
    // up, out of focus and seen from the same place: drawn every other frame, the last
    // picture serving for the one between
    if (p === 1 && !still() && beat % 2 === 1 && lastCam.equals(camera.matrixWorld) && lastZoom === camera.top) return
    lastCam.copy(camera.matrixWorld)
    lastZoom = camera.top
    const bg = scene.background
    scene.background = null
    renderer.setClearColor(0x000000, 0)
    labCam.copy(camera, false)
    labCam.position.sub(origin)
    const sm = renderer.shadowMap
    if (zone > 0.003) {
      labCam.position.y -= RISE * e
      labCam.updateMatrixWorld()
      edge.set(nightK, Math.min(1, p / 0.12))
      edge.group.visible = true
      sm.autoUpdate = p < 1 || still() || beat === 0
      cut.value = 1
      // vehicles, the aircraft and the drones fade on the margin, not at the cut
      const amount = Math.min(1, p / 0.25)
      clearMovers()
      for (const o of beamed) {
        const m = o.matrixWorld.elements
        const n = Math.hypot(m[0], m[2])
        if (n < 1e-3 || !o.parent) continue
        const { front, width } = o.userData.beam
        const jet = front < 0.2 // its marker is by the nose gear, under the body
        if (!jet && !o.visible) continue
        addMover(m[12] - (jet ? (0.19 * m[0]) / n : 0), m[14] - (jet ? (0.19 * m[2]) / n : 0), m[0] / n, m[2] / n, jet ? 1 : front, jet ? 0.65 : width / 2, amount)
      }
      for (const at of Object.values(factory.dronesNow())) if (at) addMover(at[0], at[2], 1, 0, 0.35, 0.35, amount)
      renderer.render(scene, labCam)
      overlay.grab('zone')
      edge.group.visible = false
      labCam.position.y += RISE * e
      sm.autoUpdate = false // the same shadows serve the roads
    }
    if (round > 0.003) {
      labCam.updateMatrixWorld()
      cut.value = -1
      renderer.render(scene, labCam)
      overlay.grab('round')
    }
    sm.autoUpdate = true
    cut.value = 0
    scene.background = bg
    renderer.setClearColor(0x000000, 1)
  }
  // to: 'lab', or the floor to be on
  function setLevel(name) {
    const to = name === 'lab' ? 'lab' : 'below'
    if (to === 'below' && want !== name) {
      want = name
      if (level === 'below') switchFloor()
    }
    if (ride.to === to) return
    ride.to = to
    endIntro()
    markMoved()
    if (to === 'below') {
      loadBelow()
      if (level === 'lab') {
        labView = tween?.to ?? stateOf(view)
        goTo(zoneState(), 0.8)
      }
    } else if (level === 'lab' && !focused) goTo(labView, 0.6)
    follow = null
    canvas.style.pointerEvents = level === 'lab' && to === 'lab' ? '' : 'none' // nothing to grab until it has arrived
    pointers.clear()
    drag = null
    dirty = true
  }
  const BUDGET = 80 // draw calls a frame, shadow pass included (see CLAUDE.md)
  const TRI_BUDGET = 164000 // triangles a frame, both passes (see CLAUDE.md)
  let triPeak = 0
  let peak = 0
  function frameBelow(dt, still) {
    if (!still) belowT += dt
    for (const e of below.entries) {
      const on = e.id === hovered ? 1 : 0
      if (still && e.hover !== on) dirty = true
      e.hover = still ? on : e.hover + (on - e.hover) * Math.min(1, dt * 12)
      e.ink.color.copy(inkColor).lerp(accentColor, e.hover)
      e.ink.opacity = 0.7 + e.hover * 0.3
    }
    below.update(belowT, still, factory.clock(t))
    stepFollow()
    beat = (beat + 1) % 4
    belowLabels.forEach((l) => {
      proj.copy(l.anchor).project(camera)
      l.x = (proj.x * 0.5 + 0.5) * size.w
      l.y = (-proj.y * 0.5 + 0.5) * size.h
    })
    belowLabels.zoom = overview.half / view.half
    belowLabels.tally = null
    onFrame?.(belowLabels)
    onLift?.(ride.p)
    renderer.info.reset()
    drawLifted()
    // the lab's shadows and the room's take turns once the lab is up and out of focus
    renderer.shadowMap.autoUpdate = ride.p < 1 || still || beat % 2 === 1 || shadeAll > 0
    if (shadeAll > 0) shadeAll--
    renderer.render(below.scene, camera)
    renderer.shadowMap.autoUpdate = true
    overlay.draw()
    drawCube()
    dirty = false
  }
  function frame() {
    requestAnimationFrame(frame)
    timer.update()
    const dt = Math.min(timer.getDelta(), 0.05)
    if (document.hidden) return
    const still = motion.matches
    if (!still) t += dt
    if (tween) {
      tween.t = Math.min(1, tween.t + dt / tween.duration)
      const k = tween.ease(tween.t)
      const { from, to } = tween
      setAngles(from.yaw + (to.yaw - from.yaw) * k, from.pitch + (to.pitch - from.pitch) * k)
      onPlane(pv.lerpVectors(from.pivot, to.pivot, k), view.target)
      view.half = from.half + (to.half - from.half) * k
      if (tween.t >= 1) {
        if (tween.turns) resizeLimits()
        tween = null
      }
      apply()
    }
    if (nightK !== nightTo) {
      const step = still ? 1 : dt / NIGHT_S
      nightK = nightTo > nightK ? Math.min(nightTo, nightK + step) : Math.max(nightTo, nightK - step)
      applyNight()
    }
    stepIntro(dt)
    stepRide(dt, still)
    if (level === 'below' && ride.p === 0 && ride.to === 'lab' && ride.hand === null) {
      swapLevel('lab')
      onLift?.(null)
    }
    if (builds.done && lit < 1) {
      lit = still ? 1 : Math.min(1, lit + dt / LAMPS_ON_S)
      if (nightK > 0) applyNight()
    }
    if (builds.done && visitorCount !== undefined && !factory.arrivals.started()) {
      factory.arrivals.start(visitorCount, t, still)
      dirty = true
    }
    // the lab is out of sight from a floor of its own: nothing up there needs moving or drawing
    if (level === 'below' && below.solo && ride.p === 1 && ride.hand === null) {
      if (!still || dirty) frameBelow(dt, still)
      return
    }
    if (still) {
      for (const e of entries) {
        const on = e.id === hovered || e.id === focused ? 1 : 0
        if (e.hover !== on) dirty = true
      }
      if (!dirty) return
    }
    for (const [wk, id] of watchers) wk.state.ld = factory.loads(id)
    fire.pre(t, still)
    for (const b of befores) b(still ? 0 : t, still)
    commonsWatch()
    for (const wk of workers) {
      wk.state.still = still // the commons' scripts show their busiest moment
      wk.update(still ? 0 : t)
    }
    for (const live of lives) live(still ? 0 : t, still)
    fire.post(t, still)
    for (const wk of grounded) standOn(wk)
    if (cat) {
      const c = catAt(t, still)
      cat.object.position.set(c.x, groundAt(c.x, c.z), c.z)
      cat.object.rotation.y = c.yaw
      cat.pose(c, t)
      cat.object.visible = !!builds.done // after the intro has grown the floor
      renderer.getDrawingBufferSize(catBuf)
      cat.px.value.set(catBuf.x / 2, catBuf.y / 2) // its outline: one pixel, like the ink edges
    }
    for (const e of entries) {
      const on = e.id === hovered || e.id === focused ? 1 : 0
      e.hover = still ? on : e.hover + (on - e.hover) * Math.min(1, dt * 12)
      e.ink.color.copy(inkColor).lerp(accentColor, e.hover)
      e.ink.opacity = 0.7 + e.hover * 0.3
    }
    scene.updateMatrixWorld()
    figures.sync()
    fire.draw(t, still)
    ink.sync()
    clayBatch.sync()
    night.sync()
    if (level === 'below') return void frameBelow(dt, still)
    labels.forEach((l, i) => {
      proj.copy(entries[i].anchor).project(camera)
      l.x = (proj.x * 0.5 + 0.5) * size.w
      l.y = (-proj.y * 0.5 + 0.5) * size.h
    })
    labels.zoom = overview.half / view.half // 1 at the overview
    if (turret === null) labels.tally = null
    else {
      const [x, y] = onScreen(TURRETS[turret].x, 0.72, TURRETS[turret].z)
      labels.tally = { x, y, n: turrets.fixed(turret, factory.clock(still ? 0 : t)) }
    }
    onFrame?.(labels)
    renderer.info.reset() // the main pass and the cube's, counted together
    renderer.render(scene, camera)
    drawCube()
    dirty = false
    // dev: the draw-call budget (shadow pass included); warn on each new peak over it
    if (import.meta.env.DEV) {
      const calls = renderer.info.render.calls
      if (calls > BUDGET && calls > peak) {
        peak = calls
        console.warn(`[budget] ${calls} draw calls (cap ${BUDGET}) at t=${t.toFixed(1)}: see __world.breakdown()`)
      }
      // and triangles, both passes: warn on each new peak over the guide
      const tris = renderer.info.render.triangles
      if (tris > TRI_BUDGET && tris > triPeak) {
        triPeak = tris
        console.warn(`[budget] ${(tris / 1000).toFixed(1)}k triangles (guide ${TRI_BUDGET / 1000}k) at t=${t.toFixed(1)}`)
      }
    }
  }

  fetchCat() // after the last pause: it sets `dirty`
  resize()
  // the one signature motion: the world settles into view on load
  if (!motion.matches) {
    view.half = overview.half * 1.35
    view.target.copy(overview.target).addScaledVector(up, -overview.half * 0.12)
    apply()
    goTo(overview, 2.8, easeInOutSine)
  }
  frame()

  return {
    // a drag, pinch or fly-to in progress (main.js keeps the labels up meanwhile)
    busy: () => !!tween || !!follow || !!switching || pointers.size > 0 || (level === 'below' ? ride.p < 1 : ride.to === 'below'),
    focus(id) {
      if (!byId[id]) {
        // a station in the room below
        focused = null
        factory.setFocus(null)
        belowFocus = id
        endIntro()
        if (want === 'below' && level === 'below' && ride.p === 1 && ride.to === 'below') goTo(belowFit() ?? overview, 1.2, easeInOutQuint)
        else setLevel('below')
        dirty = true
        return
      }
      belowFocus = null
      endIntro()
      markMoved()
      factory.setFocus(id)
      focused = id
      setLevel('lab')
      if (level === 'lab') goTo(fit(byId[id].bounds, viewArea('focus'), 1.65), 1.3, easeInOutQuint)
    },
    overview() {
      focused = null
      factory.setFocus(null)
      const was = belowFocus
      belowFocus = null
      if (level === 'lab' || (was && ride.p === 1 && ride.to === 'below')) goTo(overview, 1.2, easeInOutQuint)
    },
    setHovered,
    // go to the room 'below', to this website's own floor ('site'), or back up to the 'lab'
    level: setLevel,
    step: setStep,
    // the levels rail has hold of the lift: 0 to 1, or null to let it settle
    scrub(p) {
      ride.hand = p
      dirty = true
    },
    preload: () => void loadBelow(), // someone is about to: fetch the room now
    // the dark theme: fade to night, or back to day (at once with reduced motion)
    setNight(on) {
      nightTo = on ? 1 : 0
      dirty = true
    },
    // the free screen area changed (the intro card went away): reframe the
    // overview, and glide to it if nobody has moved the camera yet
    refit() {
      resizeLimits()
      if (!focused && !moved) goTo(overview, 0.9)
    },
    get focused() {
      return focused
    },
    // dev checks: draw calls, clock
    // dev: hold the lift part-way (0 to 1), or let it go with null
    ride(p) {
      ride.held = p !== null
      if (p !== null) {
        ride.p = p
        rideView()
      }
      dirty = true
    },
    // dev: jump the clock, e.g. to look at a moment of the truck's cycle
    seek: (to) => void (t = to),
    arrivals: () => ({ offset: factory.clock(0), ...factory.arrivals.timetable() }), // dev: the visitors' timetable, in factory time (world time + offset)
    bugs: (from = 0) => turrets.visits(factory.clock(from)).map((v) => ({ ...v, t: v.t - factory.clock(0), hit: v.hit - factory.clock(0) })), // dev: the bug turrets' visits, in world time
    drills: (from = 0) => fire.schedule(from), // dev: when each fire drill next starts
    // dev: the world time of an item's next delivery after t (its part goes in)
    nextLoad(id, from = 0) {
      const T = factory.clock(from)
      const lp = factory.loadPhase(id)
      const T1 = Math.ceil((T - lp) / CYCLE) * CYCLE + lp
      return +(T1 - T + from).toFixed(2)
    },
    truck: () => factory.truckNow(),
    drones: () => factory.dronesNow(), // dev: where the two drones are (null if hidden)
    cars: () => factory.carsAt(factory.clock(t)), // dev: the passing traffic, kind and place
    // dev: put the camera anywhere, past the zoom limits, e.g. to inspect a figure;
    // yaw and pitch (radians) turn it away from the house angle, for a close look
    // at a model's shading (leave them out to go back to the house angle)
    look: (x, z, half, yaw, pitch) => {
      tween = null
      setAngles(yaw ?? YAW, pitch ?? PITCH)
      onPlane(new Vector3(x, 0.15, z), view.target)
      view.half = half
      resizeLimits()
      apply()
    },
    // turn to a standard view: home, top, front, right, back, left, or a corner iso
    // (front-right, back-right, back-left, front-left)
    view: turnTo,
    project: (x, y, z) => { const v = new Vector3(x, y, z).project(camera); return [+((v.x * 0.5 + 0.5) * size.w).toFixed(0), +((-v.y * 0.5 + 0.5) * size.h).toFixed(0)] }, // dev: a world point on screen
    box: () => ({ min: worldBox.min.toArray().map((v) => +v.toFixed(2)), max: worldBox.max.toArray().map((v) => +v.toFixed(2)) }), // dev: the content box the overview fits
    angles: () => ({ yaw: +(view.yaw / D2R).toFixed(1), pitch: +(view.pitch / D2R).toFixed(1) }), // dev
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, t, still: motion.matches, intro: introT }),
    // dev: what draws, by kind
    breakdown() {
      const out = {}
      scene.traverseVisible((o) => {
        if (!(o.isMesh || o.isLine || o.isPoints) || !o.layers.test(camera.layers)) return
        const kind = o.isInstancedMesh ? 'instanced' : o.isLineSegments ? 'lines' : o.material?.vertexColors ? 'merged-vc' : o.material?.map ? 'textured' : o.material?.isMeshBasicMaterial ? 'basic' : 'mesh'
        let top = o
        while (top.parent && top.parent !== scene) top = top.parent
        const where = top.userData.id ?? top.name ?? ''
        const k = kind + (o.castShadow ? '+shadow' : '')
        out[k] = (out[k] ?? 0) + 1
        if (kind === 'mesh' || kind === 'basic' || kind === 'textured') (out.list ??= []).push(`${kind} ${where || top.type} ${o.material.type}${o.material.transparent ? ' transparent' : ''}${o.material.side === 2 ? ' double' : ''} ${o.geometry.type} @${o.getWorldPosition(new Vector3()).toArray().map((v) => v.toFixed(1))}`)
        out['@' + kind + ':' + (where || top.type)] = (out['@' + kind + ':' + (where || top.type)] ?? 0) + 1
      })
      return out
    },
    // dev: one frame's calls split into the shadow pass and the main pass, and the casters
    passes() {
      const sm = renderer.shadowMap
      sm.needsUpdate = true
      renderer.info.reset()
      renderer.render(scene, camera)
      const all = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }
      sm.autoUpdate = false
      sm.needsUpdate = false
      renderer.info.reset()
      renderer.render(scene, camera)
      const main = renderer.info.render.calls
      sm.autoUpdate = true
      let casters = 0
      scene.traverseVisible((o) => {
        if ((o.isMesh || o.isInstancedMesh) && o.castShadow) casters++
      })
      return { ...all, main, shadow: all.calls - main, casters }
    },
  }
}
