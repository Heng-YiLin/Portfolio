// What every floor below the lab is made of: its measures, its shell with the two low
// back walls, the hatched ground round it, its lights by day and night, and the signs.
// The floors themselves are below.js (all the projects) and site.js (this website).
import { Color, DirectionalLight, Group, HemisphereLight, MeshBasicMaterial, PlaneGeometry, RepeatWrapping, Scene, Vector3 } from 'three'
import { CSS, FONT, LAMP, box, clay, mesh, paint, rbox, textTexture, textured } from '../kit.js'
import { ZONE } from '../lift.js'
import { DROP, FLOOR_Y } from '../descent.js'

export const ORIGIN = new Vector3(60, 0, -60)

export const T = 0.16
export const X0 = ZONE.x0 + T // the room inside its walls, which are cut low, and only the two at the back
export const X1 = ZONE.x1
export const Z0 = ZONE.z0 + T
export const Z1 = ZONE.z1
export const W = X1 - X0
export const D = Z1 - Z0
export const CX = (X0 + X1) / 2
export const CZ = (Z0 + Z1) / 2
export const H = 1.6
export const TREAD = 0x7f8892 // the belts' grey: the one dark accent on clay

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
export function shell(posts = []) {
  const g = new Group()
  const wall = clay(0xdfe3e8)
  g.add(rbox(W + T, FLOOR_Y, D + T, 0.03, clay(0xe3e7ec), { pos: [CX - T / 2, FLOOR_Y / 2, CZ - T / 2] }))
  g.add(box(W + T, H, T, wall, { pos: [CX - T / 2, FLOOR_Y + H / 2, Z0 - T / 2] }))
  g.add(box(T, H, D, wall, { pos: [X0 - T / 2, FLOOR_Y + H / 2, CZ] }))
  // the cut tops, dark as a section is
  const top = paint(TREAD)
  g.add(box(W + T, 0.03, T, top, { pos: [CX - T / 2, FLOOR_Y + H + 0.015, Z0 - T / 2], shadow: false }))
  g.add(box(T, 0.03, D, top, { pos: [X0 - T / 2, FLOOR_Y + H + 0.015, CZ], shadow: false }))
  for (const [x, z] of posts) {
    g.add(box(0.26, H, 0.26, wall, { pos: [x, FLOOR_Y + H / 2, z] }))
    g.add(box(0.26, 0.03, 0.26, top, { pos: [x, FLOOR_Y + H + 0.015, z], shadow: false }))
  }
  return g
}

// Wall lights: lit at night, as every LAMP in the world is
export function lights() {
  const g = new Group()
  const one = (w, d, x, z) => {
    const m = box(w, 0.07, d, paint(LAMP), { pos: [x, FLOOR_Y + 0.86, z], shadow: false })
    g.add(m)
  }
  for (const x of [-6.6, -4.6, -1.7, 1.1, 3.2, 5.6]) one(0.5, 0.04, x, Z0 + 0.02)
  for (const z of [-3.4, -0.8, 1.8, 5.2]) one(0.04, 0.5, X0 + 0.02, z)
  return g
}

// Every step's name, on one sheet, so all the signs are one draw call
const SIGN = { w: 1.02, h: 0.3, cols: 3, rows: 8 }
export function signSheet() {
  const names = []
  const tex = textTexture(1024, 800, (ctx, w, h) => {
    ctx.fillStyle = CSS.surface
    ctx.fillRect(0, 0, w, h)
  })
  const mat = textured(tex)
  const draw = () => {
    const ctx = tex.image.getContext('2d')
    ctx.fillStyle = CSS.surface
    ctx.fillRect(0, 0, 1024, 800)
    ctx.fillStyle = CSS.ink
    ctx.font = `600 64px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    names.forEach((n, i) => ctx.fillText(n, ((i % SIGN.cols) + 0.5) * (1024 / SIGN.cols), (Math.floor(i / SIGN.cols) + 0.5) * 100 + 4, 330))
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

// an empty floor: its scene, and the group everything stands in (y 0 is the ground)
export function createRoom() {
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

  return {
    scene,
    room,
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
