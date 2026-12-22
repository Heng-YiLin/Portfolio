// The office cat: a tuxedo cat round Henry's desk. The model is Li Hua Tabby Cat
// by Polyfork (CC BY 4.0, public/models/CREDITS.md), recoloured, simplified and
// re-posed: it ships with walk and idle clips only, so sitting, napping, the
// stretch and the rub past Henry's chair are poses laid over them here. Its route is
// in cat-route.js.
//
// One draw call: the body and its ink outline are one skinned mesh. The outline
// is an inverted hull pushed out a pixel in screen space, so it reads as the same
// thin line as the objects' ink edges at any zoom. Not clickable, no label.

import { AnimationMixer, BufferAttribute, Color, Euler, MeshLambertMaterial, Quaternion, Vector2, Vector3 } from 'three'
import { CAT_SCALE } from './cat-route.js'

export { CAT_PERIOD, CAT_SCALE, catAt } from './cat-route.js'

const POSES = {
  sit: {
    Hips: [-0.75, 0, 0],
    Neck: [0.3, 0, 0],
    Head: [0.25, 0, 0],
    LeftFrontUpLeg: [0.62, 0, 0],
    RightFrontUpLeg: [0.62, 0, 0],
    LeftHindUpLeg: [-0.95, 0, 0],
    RightHindUpLeg: [-0.95, 0, 0],
    LeftHindLeg: [1.9, 0, 0],
    RightHindLeg: [1.9, 0, 0],
    LeftHindHock: [-0.6, 0, 0],
    RightHindHock: [-0.6, 0, 0],
    Tail: [0.6, 1.1, 0],
    TailTip: [0, 0.9, 0],
  },
  nap: {
    Hips: [0, -0.25, 0],
    Spine: [0, 0.3, 0],
    Chest: [0, 0.35, 0],
    Neck: [0.35, 0.6, 0],
    Head: [0.25, 0.4, 0.25],
    LeftEar: [0.3, 0, 0],
    RightEar: [0.3, 0, 0],
    LeftFrontUpLeg: [1.3, 0, 0],
    RightFrontUpLeg: [1.3, 0, 0],
    LeftFrontElbow: [-2.4, 0, 0],
    RightFrontElbow: [-2.4, 0, 0],
    LeftHindUpLeg: [-1.2, 0, 0],
    RightHindUpLeg: [-1.2, 0, 0],
    LeftHindLeg: [2.2, 0, 0],
    RightHindLeg: [2.2, 0, 0],
    Tail: [0.5, -2.0, 0], // level, then round the flank on the floor to the head
    TailTip: [0.5, -1.0, 0],
  },
  // the play bow: front legs out along the floor, chest low, hips up on straight hind legs
  stretch: {
    ground: 'hind',
    Hips: [0.5, 0, 0],
    Neck: [-0.8, 0, 0],
    Head: [-0.2, 0, 0],
    LeftFrontUpLeg: [-1.9, 0, 0],
    RightFrontUpLeg: [-1.9, 0, 0],
    LeftFrontElbow: [0.4, 0, 0],
    RightFrontElbow: [0.4, 0, 0],
    LeftHindUpLeg: [-0.55, 0, 0],
    RightHindUpLeg: [-0.55, 0, 0],
    Tail: [1.5, 0, 0],
    TailTip: [0.4, 0, 0],
  },
  // laid over the walk: leaning into Henry's chair (on its right), head turned in
  rub: {
    drop: 0.004,
    Hips: [0, 0, 0.1],
    Chest: [0, 0, 0.06],
    Neck: [0, -0.35, 0],
    Head: [0, -0.3, 0.15],
  },
}
// the tail carried up, over the walk and the stand
const TAIL_UP = { Tail: [1.45, 0, 0], TailTip: [0.55, 0, 0] }
export const CAT_POSES = POSES

const DARK = 0x3d434b // deep grey, a shade off the figures' ink
const WHITE = 0xeef0f3
const INK = 0x16202b
const FLOOR = 0xe6e9ed // the carpet: the outline is ink at the objects' edge opacity over it

// The model, ready to pose: a SkinnedMesh with its outline, and a pose(state).
export function buildCat(gltf) {
  const root = gltf.scene
  let body = null
  root.traverse((o) => {
    if (o.isSkinnedMesh) body = o
  })
  const g0 = body.geometry
  // positions to floats (they ship quantized), smooth normals for the outline
  const pos = g0.attributes.position
  const P = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) P.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3)
  g0.setAttribute('position', new BufferAttribute(P, 3))
  g0.computeVertexNormals()
  // the body flat-shaded, each face one tone (the colour attribute ships as a
  // tag: 0 dark, 1 white); the hull the same faces, wound the other way
  const idx = g0.index.array
  const nt = idx.length / 3
  const n = nt * 6
  const attrs = { position: 3, normal: 3, skinIndex: 4, skinWeight: 4 }
  const out = {}
  for (const [k, sz] of Object.entries(attrs)) out[k] = new Float32Array(n * sz)
  const col = new Float32Array(n * 3)
  const ink = new Float32Array(n)
  const dark = new Color(DARK)
  const white = new Color(WHITE)
  const line = new Color(INK).lerp(new Color(FLOOR), 0.3)
  const tag = g0.attributes.color
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  for (let f = 0; f < nt; f++) {
    const v = [idx[f * 3], idx[f * 3 + 1], idx[f * 3 + 2]]
    const tone = v.reduce((s, i) => s + tag.getX(i), 0) >= 1.5 ? white : dark
    a.fromBufferAttribute(g0.attributes.position, v[0])
    b.fromBufferAttribute(g0.attributes.position, v[1])
    c.fromBufferAttribute(g0.attributes.position, v[2])
    const fn = c.sub(b).cross(a.sub(b)).normalize()
    for (const [o, order] of [[f * 3, [0, 1, 2]], [(nt + f) * 3, [0, 2, 1]]]) {
      const hull = o >= nt * 3
      order.forEach((j, k) => {
        const vi = v[j]
        const d = o + k
        for (const [name, sz] of Object.entries(attrs)) {
          const src = g0.attributes[name]
          for (let e = 0; e < sz; e++) out[name][d * sz + e] = src.getComponent(vi, e)
        }
        if (!hull) out.normal.set([fn.x, fn.y, fn.z], d * 3)
        ;(hull ? line : tone).toArray(col, d * 3)
        ink[d] = hull ? 1 : 0
      })
    }
  }
  const geo = g0.clone()
  geo.setIndex(null)
  for (const k of Object.keys(geo.attributes)) geo.deleteAttribute(k)
  for (const [k, sz] of Object.entries(attrs)) geo.setAttribute(k, new BufferAttribute(out[k], sz))
  geo.setAttribute('color', new BufferAttribute(col, 3))
  geo.setAttribute('ink', new BufferAttribute(ink, 1))
  geo.computeBoundingSphere()
  g0.dispose()
  body.geometry = geo

  // the outline: hull vertices pushed out along their normal, a pixel in screen space
  const px = { value: new Vector2(1, 1) } // pixels per NDC unit / 2, set from the canvas
  const mat = new MeshLambertMaterial({ vertexColors: true })
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uInkPx = px
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float ink;\nuniform vec2 uInkPx;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        if (ink > 0.5) {
          vec2 d = (projectionMatrix * vec4(transformedNormal, 0.0)).xy * uInkPx;
          gl_Position.xy += normalize(d + 1e-6) / uInkPx * gl_Position.w;
        }`,
      )
  }
  mat.customProgramCacheKey = () => 'cat-ink'
  body.material = mat
  body.castShadow = false // a small part (CLAUDE.md): one call, no shadow pass
  body.receiveShadow = true
  body.frustumCulled = false // its bounds are the rest pose's
  body.raycast = () => {} // not clickable
  root.scale.setScalar(CAT_SCALE)

  const mixer = new AnimationMixer(root)
  const clip = (name) => gltf.animations.find((x) => x.name === name)
  const walk = mixer.clipAction(clip('Walk'))
  const idle = mixer.clipAction(clip('Idle'))
  walk.play()
  idle.play()
  const walkLen = clip('Walk').duration
  const idleLen = clip('Idle').duration
  const bones = {}
  root.traverse((o) => {
    if (o.isBone) bones[o.name] = o
  })
  const hip0 = bones.Hips.position.y
  const e = new Euler(0, 0, 0, 'YXZ') // pitch, then yaw: a tail lifts level, then swings round
  const q = new Quaternion()
  const target = {}
  for (const name of Object.keys(bones)) target[name] = [0, 0, 0]

  // state: catAt(t). Lays the clips, then the poses over them.
  function pose(st, t) {
    const { w } = st
    const clipW = w.walk + w.idle
    walk.setEffectiveWeight(clipW ? w.walk / clipW : 0)
    idle.setEffectiveWeight(clipW ? w.idle / clipW : 1)
    walk.time = (((st.phase % walkLen) + walkLen) % walkLen) || 0
    idle.time = st.still ? 0 : ((t % idleLen) + idleLen) % idleLen
    mixer.update(0)
    // the replacing poses (sit, nap, stretch) slerp each bone from the clip
    const rep = w.sit + w.nap + w.stretch
    let drop = 0
    for (const name in target) target[name].fill(0)
    for (const k of ['sit', 'nap', 'stretch']) {
      if (!w[k]) continue
      const p = POSES[k]
      drop += p.drop * w[k]
      for (const name in p) if (name in target) for (let i = 0; i < 3; i++) target[name][i] += (p[name][i] * w[k]) / rep
    }
    for (const name in bones) {
      const bone = bones[name]
      if (rep > 0) bone.quaternion.slerp(q.setFromEuler(e.fromArray(target[name])), Math.min(1, rep))
      // laid over: the rub's lean, the tail carried up on the walk and the stand
      const r = w.rub
      const up = clipW * (1 - rep)
      const rb = POSES.rub[name]
      const tu = TAIL_UP[name]
      if ((rb && r) || (tu && up)) {
        e.set((rb?.[0] ?? 0) * r + (tu?.[0] ?? 0) * up, (rb?.[1] ?? 0) * r, (rb?.[2] ?? 0) * r)
        bone.quaternion.multiply(q.setFromEuler(e))
      }
    }
    drop += POSES.rub.drop * w.rub
    bones.Hips.position.y = bones.Hips.position.y * (1 - Math.min(1, rep)) + hip0 * Math.min(1, rep) - drop
  }
  // each pose's drop: its lowest vertices (the 1%: not a stray tail tip) on the floor
  const v = new Vector3()
  const nb = geo.attributes.position.count / 2 // the body; the hull follows it
  const lowest = (k) => {
    root.updateMatrixWorld(true)
    // a pose on its hind feet: those on the floor (their bones sit 0.014 up)
    if (POSES[k].ground === 'hind') return Math.min(...['LeftHindFoot', 'RightHindFoot'].map((n) => bones[n].getWorldPosition(v).y / CAT_SCALE)) - 0.014
    const ys = []
    for (let i = 0; i < nb; i += 3) ys.push(body.getVertexPosition(i, v).applyMatrix4(body.matrixWorld).y / CAT_SCALE)
    return ys.sort((x, y) => x - y)[Math.floor(ys.length * 0.01)]
  }
  for (const k of ['sit', 'nap', 'stretch']) {
    POSES[k].drop = 0
    pose({ w: { walk: 0, idle: 0, sit: 0, nap: 0, stretch: 0, rub: 0, [k]: 1 }, phase: 0, still: true }, 0)
    POSES[k].drop = lowest(k)
  }
  return { object: root, body, pose, px, bones, lowest }
}

// Loads the cat (lazily, after the world is up). If the model can't load, the
// world goes on without it.
export async function loadCat(url) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const gltf = await new GLTFLoader().loadAsync(url)
  return buildCat(gltf)
}
