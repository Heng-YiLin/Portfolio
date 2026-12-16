// The world: a floating isometric build plate with one big object per item and
// little workers busy around them. Orthographic camera; drag to pan, wheel or
// pinch to zoom, click an object to fly to it. Built from primitives only.
import {
  Box3,
  Color,
  DirectionalLight,
  EdgesGeometry,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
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
import { builders, layout } from './items.js'
import { createFactory } from './factory.js'
import { createWorker, workerMeshes } from './workers.js'

// the build plate: the content's footprint plus about a tile and a half; its right
// edge is where the truck's road comes in (factory.js EDGE)
const PLATE = { x0: -7.6, x1: 8, z0: -6.0, z1: 6.75 }
PLATE.w = PLATE.x1 - PLATE.x0
PLATE.d = PLATE.z1 - PLATE.z0
PLATE.cx = (PLATE.x0 + PLATE.x1) / 2
PLATE.cz = (PLATE.z0 + PLATE.z1) / 2

// In dev, ?motion ignores prefers-reduced-motion, for reviewing the animation on a
// machine that has it turned on.
const forceMotion = import.meta.env.DEV && new URLSearchParams(location.search).has('motion')
const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)')
const motion = { get matches() { return !forceMotion && reducedQuery.matches } }
const YAW = Math.PI / 4
const PITCH = (33 * Math.PI) / 180
const DIR = new Vector3(Math.cos(PITCH) * Math.sin(YAW), Math.sin(PITCH), Math.cos(PITCH) * Math.cos(YAW))

// a few workers crossing the floor on the open lanes between the loop and the stations
const TRAFFIC = [
  { role: 'walk', path: [[-7.1, -2.4], [-7.1, 2.6]], speed: 0.8 },
]

function floorTexture() {
  // one tile of the build plate: 0.5-unit squares with a heavier line every 2 units
  const tex = textTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = CSS.surface
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i <= 4; i++) {
      ctx.fillStyle = CSS.line + (i % 4 === 0 ? '0.16)' : '0.07)')
      ctx.fillRect(i * 64, 0, 2, h)
      ctx.fillRect(0, i * 64, w, 2)
    }
  })
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(PLATE.w / 2, PLATE.d / 2)
  return tex
}

export function createWorld(canvas, { items, onSelect, onHover, onBackground, onFrame, onReady, viewArea }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const scene = new Scene()
  scene.background = new Color(PAPER)
  scene.add(new HemisphereLight(0xffffff, 0xa9b3be, 2.2))
  const sun = new DirectionalLight(0xffffff, 1.15)
  sun.position.set(-6, 12, 7)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 })
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.03
  scene.add(sun, sun.target)

  /* ---- the plate ---- */
  const plate = new Group()
  plate.add(rbox(PLATE.w, 0.5, PLATE.d, 0.08, clay(0xd5dbe1), { pos: [PLATE.cx, -0.25, PLATE.cz], shadow: false }))
  const top = mesh(new PlaneGeometry(PLATE.w - 0.1, PLATE.d - 0.1), new MeshBasicMaterial({ map: floorTexture() }), {
    pos: [PLATE.cx, 0.002, PLATE.cz],
    rot: [-Math.PI / 2, 0, 0],
    shadow: false,
  })
  top.userData.noEdges = true
  plate.add(top)
  scene.add(plate)
  // the grid is unlit, so shadows land on a shadow-only layer just above it
  const catcher = mesh(new PlaneGeometry(PLATE.w, PLATE.d), new ShadowMaterial({ opacity: 0.16 }), {
    pos: [PLATE.cx, 0.004, PLATE.cz],
    rot: [-Math.PI / 2, 0, 0],
    shadow: false,
  })
  catcher.userData.noEdges = true
  scene.add(catcher)

  /* ---- objects ---- */
  const inkFor = (opacity = 0.7) => new LineBasicMaterial({ color: INK, transparent: true, opacity })
  const workers = []
  const lives = []
  const entries = []
  for (const item of items) {
    const build = builders[item.id]
    if (!build) continue
    const built = build()
    const root = new Group()
    const [x, z] = layout[item.id]
    root.position.set(x, 0, z)
    const [w, d] = built.size
    root.add(rbox(w, 0.1, d, 0.05, clay(0xe3e7ec), { pos: [0, 0.05, 0] }))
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
      const wk = createWorker({ ...cfg, pos: [cfg.pos[0] * scale, cfg.pos[1] * scale + 0.1, cfg.pos[2] * scale] })
      if (scale !== 1) wk.group.scale.multiplyScalar(scale)
      root.add(wk.group)
      workers.push(wk)
    }
    // a machine's live(t, still, load) can answer its deliveries (factory.loads)
    if (built.live) lives.push((t, still) => built.live(t, still, factory.loads(item.id)))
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
  const floorParts = [] // things that grow out of the plate in the intro, besides the objects
  for (const t of TRAFFIC) {
    const wk = createWorker({ ...t, pos: [t.path[0][0], 0, t.path[0][1]] })
    scene.add(wk.group)
    workers.push(wk)
    floorParts.push({ o: wk.group, pop: true })
  }

  /* ---- the factory floor: the line, the stations' spurs, the dock ---- */
  const decorInk = inkFor(0.5)
  const factory = createFactory({ ink: decorInk })
  // static parts are merged in rings out from the middle, so the intro can still
  // grow them ring by ring at a handful of draw calls a ring
  const rings = new Map()
  for (const part of factory.parts) {
    if (part.userData.live) {
      mergeStatic(part, decorInk) // the truck, gate and turntables move whole: merge inside them
      scene.add(part)
      const far = part.position.lengthSq() < 0.01 // batches live at the origin: show them last
      floorParts.push({ o: part, pop: true, at: far ? 7 : undefined })
      continue
    }
    const band = Math.min(6, Math.floor(Math.hypot(part.position.x, part.position.z) / 1.6))
    if (!rings.has(band)) rings.set(band, new Group())
    rings.get(band).add(part)
  }
  for (const [band, ring] of rings) {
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
  lives.push(factory.live)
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
      if (o.isInstancedMesh) return void (o.castShadow = false) // boxes, paddles, lights
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
      o.getWorldScale(sc)
      if (o.geometry.boundingSphere.radius * Math.max(sc.x, sc.y, sc.z) < 0.3) o.castShadow = false
    })
  }
  const byId = Object.fromEntries(entries.map((e) => [e.id, e]))
  // the overview fits the content (objects, belts, the truck at the dock), not the
  // whole plate; the plate's corners may run a little off screen
  const worldBox = new Box3()
  entries.forEach((e) => worldBox.union(e.bounds))
  for (const ring of rings.values()) worldBox.union(new Box3().setFromObject(ring))
  worldBox.max.x = Math.min(worldBox.max.x, PLATE.x1)

  /* ---- camera ---- */
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100)
  const right = new Vector3()
  const up = new Vector3()
  {
    camera.position.copy(DIR).multiplyScalar(40)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    up.setFromMatrixColumn(camera.matrixWorld, 1)
  }
  const size = { w: 1, h: 1 }
  const view = { target: new Vector3(), half: 8 } // half = half the frustum height, world units
  let overview = { target: new Vector3(), half: 8 } // the resting view
  let full = overview // the whole plate in view: pan and zoom limits are relative to it

  // with reduced motion nothing moves on its own, so a frame is drawn only when
  // something changed: the view, a hover, the size
  let dirty = true
  reducedQuery.addEventListener('change', () => (dirty = true))
  function apply() {
    dirty = true
    const a = size.w / size.h
    const half = view.half
    camera.top = half
    camera.bottom = -half
    camera.left = -half * a
    camera.right = half * a
    look.copy(view.target)
    camera.position.copy(look).addScaledVector(DIR, 40)
    camera.lookAt(look)
    camera.updateProjectionMatrix()
  }

  // set by the first drag, wheel or pinch: after that the overview is theirs and
  // nothing reframes it on its own (the life is in the workers and belts)
  let moved = false
  const look = new Vector3()
  const markMoved = () => (moved = true)


  // the view that fits a box inside a screen rectangle (CSS px)
  const corner = new Vector3()
  function fit(box3, area, pad = 1.08) {
    let r0 = Infinity, r1 = -Infinity, u0 = Infinity, u1 = -Infinity
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box3.max.x : box3.min.x, i & 2 ? box3.max.y : box3.min.y, i & 4 ? box3.max.z : box3.min.z)
      const r = corner.dot(right)
      const u = corner.dot(up)
      r0 = Math.min(r0, r); r1 = Math.max(r1, r)
      u0 = Math.min(u0, u); u1 = Math.max(u1, u)
    }
    const s = Math.max((r1 - r0) / area.w, (u1 - u0) / area.h) * pad // world units per px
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
  function goTo(to, duration = 0.9, ease = easeInOut) {
    if (motion.matches || !duration) {
      view.target.copy(to.target)
      view.half = to.half
      tween = null
      apply()
      return
    }
    tween = { from: { target: view.target.clone(), half: view.half }, to, t: 0, duration, ease }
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

  canvas.addEventListener('pointerdown', (e) => {
    endIntro()
    markMoved()
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, local(e))
    tween = null
    if (pointers.size === 1) drag = { start: local(e), last: local(e), moved: false }
    else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]
      drag = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), moved: true }
    }
  })
  canvas.addEventListener('pointermove', (e) => {
    const p = local(e)
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType === 'mouse') setHovered(pick(p))
      return
    }
    pointers.set(e.pointerId, p)
    if (!drag || focused) return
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
      // 1:1: the plate stays under the pointer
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
    const wasDrag = drag?.moved
    drag = null
    canvas.style.cursor = hovered ? 'pointer' : ''
    if (wasDrag || e.type === 'pointercancel') return
    const hit = pick(local(e))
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
  const ndc = new Vector2()
  const roots = entries.map((e) => e.root)
  let hovered = null
  function pick([x, y]) {
    ndc.set((x / size.w) * 2 - 1, -(y / size.h) * 2 + 1)
    raycaster.setFromCamera(ndc, camera)
    const hit = raycaster.intersectObjects(roots, true)[0]
    return hit?.object.userData.itemId ?? null
  }
  function setHovered(id) {
    if (hovered === id) return
    hovered = id
    canvas.style.cursor = id ? 'pointer' : ''
    onHover?.(id)
  }
  canvas.addEventListener('pointerleave', () => setHovered(null))

  /* ---- size ---- */
  function resize() {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (!w || !h) return
    size.w = w
    size.h = h
    renderer.setSize(w, h, false)
    resizeLimits()
    const to = focused ? fit(byId[focused].bounds, viewArea('focus'), 1.65) : overview
    if (tween) tween.to = to
    else {
      view.target.copy(to.target)
      view.half = to.half
      apply()
    }
  }
  function resizeLimits() {
    full = fit(worldBox, viewArea('overview'), 1.0)
    // portrait phones: the plate is wide, so start zoomed in on the middle and let people pan
    const narrow = size.w < 760 && size.w / size.h < 0.8
    overview = narrow ? { target: full.target.clone(), half: full.half * 0.5 } : full
  }
  new ResizeObserver(resize).observe(canvas)

  /* ---- intro: the plate rises, then everything grows up out of it ---- */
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
    const pk = easeOut(Math.min(1, introT / 0.7))
    plate.position.y = (1 - pk) * -0.7
    catcher.position.y = 0.004 + plate.position.y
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

  /* ---- frame loop ---- */
  const timer = new Timer()
  const inkColor = new Color(INK)
  const accentColor = new Color(ACCENT)
  const proj = new Vector3()
  let t = 0
  const labels = entries.map((e) => ({ id: e.id, x: 0, y: 0 }))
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
      view.target.lerpVectors(tween.from.target, tween.to.target, k)
      view.half = tween.from.half + (tween.to.half - tween.from.half) * k
      if (tween.t >= 1) tween = null
      apply()
    }
    stepIntro(dt)
    if (still) {
      for (const e of entries) {
        const on = e.id === hovered || e.id === focused ? 1 : 0
        if (e.hover !== on) dirty = true
      }
      if (!dirty) return
    }
    for (const wk of workers) wk.update(still ? 0 : t)
    for (const live of lives) live(still ? 0 : t, still)
    for (const e of entries) {
      const on = e.id === hovered || e.id === focused ? 1 : 0
      e.hover = still ? on : e.hover + (on - e.hover) * Math.min(1, dt * 12)
      e.ink.color.copy(inkColor).lerp(accentColor, e.hover)
      e.ink.opacity = 0.7 + e.hover * 0.3
    }
    scene.updateMatrixWorld()
    figures.sync()
    labels.forEach((l, i) => {
      proj.copy(entries[i].anchor).project(camera)
      l.x = (proj.x * 0.5 + 0.5) * size.w
      l.y = (-proj.y * 0.5 + 0.5) * size.h
    })
    labels.zoom = overview.half / view.half // 1 at the overview
    onFrame?.(labels)
    renderer.render(scene, camera)
    dirty = false
  }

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
    focus(id) {
      if (!byId[id]) return
      endIntro()
      markMoved()
      factory.setFocus(id)
      focused = id
      goTo(fit(byId[id].bounds, viewArea('focus'), 1.65), 1.3, easeInOutQuint)
    },
    overview() {
      focused = null
      factory.setFocus(null)
      goTo(overview, 1.2, easeInOutQuint)
    },
    setHovered,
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
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, t, still: motion.matches, intro: introT }),
    census: () => {
      const out = { mesh: 0, cast: 0, lines: 0, inst: 0 }
      scene.traverse((o) => {
        if (!o.visible) return
        if (o.isLineSegments) out.lines++
        else if (o.isMesh) {
          out.mesh++
          if (o.castShadow) out.cast++
          if (o.isInstancedMesh) out.inst++
        }
      })
      return out
    },
    heavy: () => {
      const out = []
      scene.traverse((o) => {
        if (!o.isMesh || !o.geometry) return
        const g = o.geometry
        const tris = (g.index ? g.index.count : g.attributes.position.count) / 3
        out.push([Math.round(tris * (o.count ?? 1)), o.castShadow, o.parent?.type, o.userData.itemId ?? ''])
      })
      return out.sort((a, b) => b[0] - a[0]).slice(0, 25)
    },
  }
}
