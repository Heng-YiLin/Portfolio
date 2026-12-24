// Night: the dark theme's lighting. No real lights are added, as each would cost
// every fragment: the lamps' pools are drawn once into a small top-down light map
// (one texel per 1/12 unit), and every lit material looks its own light up in it by
// world position. A face looks a little way out along its normal, so the side of a
// thing that faces a lamp is the brighter one. By day the shaders skip all of it.
//  - uNight fades the sun to a moon; uLamps comes on a moment later, as street
//    lamps do.
//  - A few colours (GLOWS) are lamps, screens and lit windows: at night they are
//    drawn at full strength, whatever they are merged into.
//  - `glow` is one additive instanced mesh (night only): a soft halo round each
//    lamp head, and a beam on the floor in front of every vehicle.
import { AdditiveBlending, Color, DataTexture, DataUtils, DoubleSide, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, PlaneGeometry, RGBAFormat, ShaderMaterial } from 'three'
import { ACCENT, CSS, LAMP, TAIL } from './kit.js'

export const NIGHT_S = 1.4 // seconds from day to night
const SKY = new Color(0x141c28)
const HEMI = [new Color(0xffffff), new Color(0x8fa9d6), new Color(0xa9b3be), new Color(0x2c3a52)] // sky by day, by night; ground by day, by night
const SUN = [new Color(0xffffff), new Color(0xa9c0ec)]
const WARM = new Color(0xffd08a)
const COOL = new Color(0xdfe8ff)
const BLUE = new Color(0x7f9fff)

// [the paint's colour, what it shines at night, how strongly]
const GLOWS = [
  [LAMP, 0xffe6b0, 1.0],
  [TAIL, 0xff5a48, 0.9],
  [ACCENT, 0x5f8bff, 0.4],
  [0x9fb6ef, 0x9fb6ef, 1.0], // the printer's display
  [0xa3abb5, 0xf2cf8f, 0.9], // the guard house's window
]

/* ---- the light map ---- */
const X0 = -30
const X1 = 30
const Z0 = -12
const Z1 = 14
const PER = 12 // texels a unit
function lightMap(pools) {
  const w = (X1 - X0) * PER
  const h = (Z1 - Z0) * PER
  const sum = new Float32Array(w * h * 3)
  for (const { x, z, r, color, power } of pools) {
    const i0 = Math.max(1, Math.floor((x - r - X0) * PER))
    const i1 = Math.min(w - 2, Math.ceil((x + r - X0) * PER))
    const j0 = Math.max(1, Math.floor((z - r - Z0) * PER))
    const j1 = Math.min(h - 2, Math.ceil((z + r - Z0) * PER))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot((i + 0.5) / PER + X0 - x, (j + 0.5) / PER + Z0 - z) / r
        if (d >= 1) continue
        // a bright middle and a long soft edge that reaches 0 at r
        const f = (power * (1 - d * d) ** 2) / (1 + 2.5 * d * d)
        const k = (j * w + i) * 3
        sum[k] += color.r * f
        sum[k + 1] += color.g * f
        sum[k + 2] += color.b * f
      }
  }
  const data = new Uint16Array(w * h * 4)
  const one = DataUtils.toHalfFloat(1)
  for (let i = 0; i < w * h; i++) {
    // overlapping pools level off instead of burning out
    for (let c = 0; c < 3; c++) data[i * 4 + c] = DataUtils.toHalfFloat(1.15 * (1 - Math.exp(-sum[i * 3 + c])))
    data[i * 4 + 3] = one
  }
  const tex = new DataTexture(data, w, h, RGBAFormat, HalfFloatType)
  tex.minFilter = tex.magFilter = LinearFilter
  tex.needsUpdate = true
  return tex
}

const col = (c) => `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`

/* ---- the materials ---- */
const VERT_PARS = /* glsl */ `#include <common>
varying vec3 vNightPos;`
const VERT = /* glsl */ `#include <project_vertex>
{
  vec4 np = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    np = batchingMatrix * np;
  #endif
  #ifdef USE_INSTANCING
    np = instanceMatrix * np;
  #endif
  vNightPos = (modelMatrix * np).xyz;
}`
const FRAG_PARS = /* glsl */ `#include <common>
varying vec3 vNightPos;
uniform float uNight;
uniform float uLamps;
uniform sampler2D uLightMap;
vec3 lampAt(vec2 p) { return texture2D(uLightMap, (p - vec2(${X0}.0, ${Z0}.0)) / vec2(${X1 - X0}.0, ${Z1 - Z0}.0)).rgb; }`
const FRAG = /* glsl */ `
if (uNight > 0.0) {
  #ifdef LAMBERT
    vec3 nw = inverseTransformDirection(normal, viewMatrix);
    // tall things run up out of the lamps' light
    float low = 1.0 - 0.55 * smoothstep(0.9, 2.6, vNightPos.y);
    outgoingLight += diffuseColor.rgb * lampAt(vNightPos.xz + nw.xz * 0.45) * mix(0.62, 0.95, max(nw.y, 0.0)) * low * uLamps;
    #ifdef NIGHT_SCREEN
      outgoingLight = mix(outgoingLight, diffuseColor.rgb * 0.95, uNight);
    #else
      ${GLOWS.map(([from, to, k]) => `if (distance(diffuseColor.rgb, ${col(new Color(from))}) < 0.004) outgoingLight = mix(outgoingLight, ${col(new Color(to))}, uLamps * ${k.toFixed(2)});`).join('\n      ')}
    #endif
  #else
    outgoingLight *= mix(vec3(1.0), uFloor + lampAt(vNightPos.xz) * uLamps, uNight);
  #endif
}
#include <opaque_fragment>`

/* ---- halos and beams ---- */
const BEAM = 2.1 // how far a vehicle's headlamps reach

export function createNight({ scene, hemi, sun, catcher, lamps, spots, vehicles }) {
  const pools = [
    ...lamps.map((l) => ({ x: l.x, z: l.z, r: l.r, color: l.cool ? COOL : WARM, power: l.power })),
    ...spots.map((s) => ({ x: s.x, z: s.z, r: s.r, color: s.blue ? BLUE : s.cool ? COOL : WARM, power: s.power })),
  ]
  const uniforms = {
    uNight: { value: 0 },
    uLamps: { value: 0 },
    uLightMap: { value: lightMap(pools) },
    uFloor: { value: new Color(0x3d4c68) }, // the bare floor by moonlight
  }
  const night = (sh) => {
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VERT_PARS).replace('#include <project_vertex>', VERT)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `${FRAG_PARS}\nuniform vec3 uFloor;`).replace('#include <opaque_fragment>', FRAG)
  }
  // Every Lambert material under `root`, and any unlit one marked userData.night
  // (the floor); the rest of the unlit ones (ink figures, LEDs, flames, beams) are
  // either black or lights themselves, and stay as they are.
  const seen = new Set()
  function adopt(root) {
    root.traverse((o) => {
      const m = o.material
      if (!m || Array.isArray(m) || seen.has(m) || !(m.isMeshLambertMaterial || m.userData.night)) return
      seen.add(m)
      if (m.userData.screen) m.defines = { ...m.defines, NIGHT_SCREEN: '' }
      const was = Object.hasOwn(m, 'onBeforeCompile') ? m.onBeforeCompile : null
      const key = m.customProgramCacheKey()
      m.onBeforeCompile = (sh, r) => {
        was?.(sh, r)
        night(sh)
      }
      m.customProgramCacheKey = () => `night|${was ? key : ''}`
      m.needsUpdate = true
    })
  }
  adopt(scene)

  // one instance per halo, then one per vehicle: [matrix's x axis and position, kind]
  const plane = new PlaneGeometry(1, 1)
  const geo = new InstancedBufferGeometry()
  geo.index = plane.index
  geo.setAttribute('position', plane.attributes.position)
  const halos = lamps.filter((l) => l.head).map((l) => ({ at: l.head, size: l.halo, color: l.cool ? COOL : WARM, k: 0.55 }))
  for (const d of spots.filter((s) => s.dot)) halos.push({ at: d.dot, size: d.size ?? 0.34, color: d.blue ? BLUE : d.cool ? COOL : WARM, k: 0.9 })
  const n = halos.length + vehicles.length
  const at = new InstancedBufferAttribute(new Float32Array(n * 4), 4) // place, and size (a halo) or minus the width (a beam)
  const way = new InstancedBufferAttribute(new Float32Array(n * 4), 4) // a halo's colour, or a beam's heading; strength
  halos.forEach((h, i) => {
    at.setXYZW(i, ...h.at, h.size)
    way.setXYZW(i, h.color.r, h.color.g, h.color.b, h.k)
  })
  geo.setAttribute('at', at)
  geo.setAttribute('way', way)
  geo.instanceCount = n
  const glow = new Mesh(
    geo,
    new ShaderMaterial({
      uniforms: { uLamps: uniforms.uLamps },
      vertexShader: /* glsl */ `
        attribute vec4 at;
        attribute vec4 way;
        varying vec2 vUv;
        varying vec4 vWay;
        varying float vBeam;
        void main() {
          vWay = way;
          vBeam = step(at.w, 0.0);
          if (vBeam > 0.5) {
            // flat on the floor, x from the lamps (0) to the end of the beam (1)
            vUv = vec2(position.x + 0.5, position.y * 2.0);
            vec2 f = way.xz;
            vec2 p = at.xz + f * vUv.x * ${BEAM.toFixed(2)} + vec2(-f.y, f.x) * vUv.y * -at.w;
            gl_Position = projectionMatrix * viewMatrix * vec4(p.x, at.y, p.y, 1.0);
          } else {
            vUv = position.xy * 2.0;
            vec4 c = viewMatrix * vec4(at.xyz, 1.0);
            // in front of the lamp it belongs to, and square to the camera
            gl_Position = projectionMatrix * (c + vec4(position.xy * at.w, 0.25, 0.0));
          }
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLamps;
        varying vec2 vUv;
        varying vec4 vWay;
        varying float vBeam;
        void main() {
          float a;
          vec3 c = vWay.rgb;
          if (vBeam > 0.5) {
            float half_ = mix(0.35, 1.0, vUv.x);
            float s = clamp(1.0 - abs(vUv.y) / half_, 0.0, 1.0);
            a = s * s * (3.0 - 2.0 * s) * smoothstep(0.0, 0.08, vUv.x) * (1.0 - vUv.x) * (1.0 - vUv.x);
            c = ${col(new Color(0xffeec8))};
          } else {
            float d = clamp(1.0 - length(vUv), 0.0, 1.0);
            a = d * d * d;
          }
          gl_FragColor = vec4(c * a * vWay.w * uLamps, 1.0);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      blending: AdditiveBlending,
      side: DoubleSide, // the beams lie either way up
      depthWrite: false,
    }),
  )
  glow.frustumCulled = false
  glow.raycast = () => {}
  glow.renderOrder = 5
  glow.visible = false
  scene.add(glow)

  const shown = (o) => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false
    return true
  }
  const went = vehicles.map(() => ({ x: 0, z: 0, k: 0 }))
  // the beams follow the vehicles; called after the world matrices, on a night frame
  function sync() {
    glow.visible = uniforms.uLamps.value > 0
    if (!glow.visible) return
    vehicles.forEach((o, i) => {
      const e = o.matrixWorld.elements
      const k = halos.length + i
      const s = Math.hypot(e[0], e[2])
      const on = shown(o) && s > 0.5
      // headlamps are on while it drives, and go off once it has parked
      const was = went[i]
      const moved = Math.hypot(e[12] - was.x, e[14] - was.z) > 1e-4
      was.x = e[12]
      was.z = e[14]
      was.k = Math.min(1, Math.max(0, was.k + (moved ? 0.1 : -0.02)))
      const { front, width } = o.userData.beam
      at.setXYZW(k, e[12] + e[0] * front, 0.02, e[14] + e[2] * front, -width)
      way.setXYZW(k, on ? e[0] / s : 1, 0, on ? e[2] / s : 0, on ? 0.62 * was.k : 0)
    })
    at.needsUpdate = way.needsUpdate = true
  }

  const DAY = new Color(CSS.paper)
  // k: 0 day, 1 night
  function set(k) {
    uniforms.uNight.value = k
    const l = Math.min(1, Math.max(0, (k - 0.4) / 0.5))
    uniforms.uLamps.value = l * l * (3 - 2 * l)
    hemi.color.lerpColors(HEMI[0], HEMI[1], k)
    hemi.groundColor.lerpColors(HEMI[2], HEMI[3], k)
    hemi.intensity = 2.2 + (0.72 - 2.2) * k
    sun.color.lerpColors(SUN[0], SUN[1], k)
    sun.intensity = 1.15 + (0.4 - 1.15) * k
    catcher.material.opacity = 0.16 + 0.1 * k
    scene.background.lerpColors(DAY, SKY, k)
  }
  return { set, sync, adopt, uniforms }
}
