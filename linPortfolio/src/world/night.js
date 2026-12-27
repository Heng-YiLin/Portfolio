// Night: the dark theme's lighting. No real lights are added, as each would cost
// every fragment: the lamps' light is worked out once, the first time it's needed,
// into a small top-down light map (one texel per 1/12 unit), shadows included, and
// every lit material looks its own light up in it by world position. A second map
// says which way the light comes from, so the side of a thing that faces a lamp is
// the brighter one. By day the shaders skip all of it.
//  - uNight fades the sun to a moon; uLamps comes on a moment later, as street
//    lamps do.
//  - A few colours (GLOWS) are lamps, screens and lit windows: at night they are
//    drawn at full strength, whatever they are merged into.
//  - `glow` is one additive instanced mesh (night only): a faint glare on each
//    lamp head, and a beam on the floor in front of every vehicle.
import { CustomBlending, OneFactor, SrcAlphaFactor, ZeroFactor, Color, DataTexture, DataUtils, DoubleSide, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, PlaneGeometry, RGBAFormat, ShaderMaterial, UnsignedByteType, Vector3 } from 'three'
import { CUT_GLSL, cutUniforms } from './lift.js'
import { ACCENT, CSS, LAMP, TAIL } from './kit.js'

export const NIGHT_S = 1.4 // seconds from day to night
const SKY = new Color(0x141c28)
const HEMI = [new Color(0xffffff), new Color(0x8fa9d6), new Color(0xa9b3be), new Color(0x2c3a52)] // sky by day, by night; ground by day, by night
const SUN = [new Color(0xffffff), new Color(0xa9c0ec)]
const WARM = new Color(0xffd6a0)
const COOL = new Color(0xdfe8ff)
const BLUE = new Color(0x6fb2ff)

// [the paint's colour, what it shines at night, how strongly]
const GLOWS = [
  [LAMP, 0xfff0d0, 1.0],
  [TAIL, 0xff5a48, 0.9],
  [ACCENT, 0x4fa8f0, 0.4],
  [0x9fcbee, 0x9fcbee, 1.0], // the printer's display
  [0xa3abb5, 0xf2cf8f, 0.9], // the guard house's window
]

/* ---- the light map ---- */
const X0 = -30
const X1 = 30
const Z0 = -12
const Z1 = 14
const PER = 12 // texels a unit
const W = (X1 - X0) * PER
const H = (Z1 - Z0) * PER

// The world from above, as heights: what stands in a lamp's light. `add(root)`
// draws a part's triangles into it, keeping the highest at each texel, but for
// anything marked userData.noShade.
export function createHeights() {
  const tall = new Float32Array(W * H)
  const v = [new Vector3(), new Vector3(), new Vector3()]
  function add(root) {
    root.updateWorldMatrix(true, true)
    const visit = (o) => {
      if (o.userData.noShade) return
      o.children.forEach(visit)
      if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh) return
      const pos = o.geometry.attributes.position
      const idx = o.geometry.index
      const n = idx ? idx.count : pos.count
      for (let i = 0; i < n; i += 3) {
        v.forEach((p, k) => {
          p.fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(o.matrixWorld)
          p.x = (p.x - X0) * PER - 0.5
          p.z = (p.z - Z0) * PER - 0.5
        })
        const [a, b, c] = v
        const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z)
        if (Math.abs(det) < 1e-6) continue // on edge: its box's top draws it
        const x0 = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x)))
        const x1 = Math.min(W - 1, Math.floor(Math.max(a.x, b.x, c.x)))
        const z0 = Math.max(0, Math.ceil(Math.min(a.z, b.z, c.z)))
        const z1 = Math.min(H - 1, Math.floor(Math.max(a.z, b.z, c.z)))
        for (let z = z0; z <= z1; z++)
          for (let x = x0; x <= x1; x++) {
            const p = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / det
            const q = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / det
            if (p < -1e-4 || q < -1e-4 || p + q > 1.0001) continue
            const y = p * a.y + q * b.y + (1 - p - q) * c.y
            if (y > tall[z * W + x]) tall[z * W + x] = y
          }
      }
    }
    visit(root)
  }
  return { add, tall }
}

const ramp = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

// Each lamp's light on what lies below it: it falls off with distance and slant as
// a real one's does, leans the way the lamp faces, and stops at whatever stands in
// it, with an edge that softens away from the thing casting it. Two maps: the
// light's colour, and the way it mostly comes from (for the sides of things).
function lightMaps(sources, tall) {
  const sum = new Float32Array(W * H * 3)
  const from = new Float32Array(W * H * 4)
  for (const { x, y, z, r, color, power, aim, open } of sources) {
    const lx = (x - X0) * PER - 0.5
    const lz = (z - Z0) * PER - 0.5
    const R = r * PER
    for (let j = Math.max(1, Math.ceil(lz - R)); j <= Math.min(H - 2, lz + R); j++)
      for (let i = Math.max(1, Math.ceil(lx - R)); i <= Math.min(W - 2, lx + R); i++) {
        const dx = (lx - i) / PER
        const dz = (lz - j) / PER
        const flat = Math.sqrt(dx * dx + dz * dz)
        if (flat >= r) continue
        const k = j * W + i
        const own = tall[k]
        const y0 = Math.min(own, y * 0.6) // a thing taller than the lamp is lit on its side
        const up = y - y0
        const d = Math.sqrt(flat * flat + up * up)
        let f = power * (y / Math.sqrt(flat * flat + y * y)) ** 3 * (1 - (flat / r) ** 2) ** 2
        if (aim) f *= 0.06 + 0.94 * ramp(-0.1, 0.95, (-dx * aim[0] - up * aim[1] - dz * aim[2]) / d)
        if (!open && f > 0.006) {
          const steps = Math.ceil((flat * PER) / 1.5)
          let clear = 1
          let off = false // past its own top yet?
          for (let n = 1; n < steps && clear > 0; n++) {
            const t = n / steps
            const h = tall[((j + 0.5 + (lz - j) * t) | 0) * W + ((i + 0.5 + (lx - i) * t) | 0)]
            if (!off && h > own - 0.04 && own > 0.03) continue
            off = true
            if (h < 0.05) continue
            const soft = 0.03 + 0.22 * t
            const gap = y0 + up * t - h
            if (gap < soft) clear = Math.min(clear, ramp(-soft, soft, gap))
          }
          f *= 0.07 + 0.93 * clear // a little finds its way round
        }
        sum[k * 3] += color.r * f
        sum[k * 3 + 1] += color.g * f
        sum[k * 3 + 2] += color.b * f
        from[k * 4] += (dx / d) * f
        from[k * 4 + 1] += (up / d) * f
        from[k * 4 + 2] += (dz / d) * f
        from[k * 4 + 3] += f
      }
  }
  const light = new Uint16Array(W * H * 4)
  const way = new Uint8Array(W * H * 4).fill(128)
  const ONE = DataUtils.toHalfFloat(1)
  for (let k = 0; k < W * H; k++) {
    light[k * 4 + 3] = ONE
    const f = from[k * 4 + 3]
    if (f < 1e-4 || k < W || k >= W * (H - 1)) continue
    for (let c = 0; c < 3; c++) {
      way[k * 4 + c] = 128 + (127 * from[k * 4 + c]) / f
      // softened by a texel each way, so a shadow's edge has no steps
      const q = k * 3 + c
      const w = W * 3
      const v = (4 * sum[q] + 2 * (sum[q - 3] + sum[q + 3] + sum[q - w] + sum[q + w]) + sum[q - w - 3] + sum[q - w + 3] + sum[q + w - 3] + sum[q + w + 3]) / 16
      light[k * 4 + c] = DataUtils.toHalfFloat(1.1 * (1 - Math.exp(-v))) // overlapping lamps level off instead of burning out
    }
  }
  return [[light, HalfFloatType], [way, UnsignedByteType]].map(([data, type]) => {
    const tex = new DataTexture(data, W, H, RGBAFormat, type)
    tex.minFilter = tex.magFilter = LinearFilter
    tex.needsUpdate = true
    return tex
  })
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
uniform sampler2D uLightFrom;
vec2 lampUv(vec2 p) { return (p - vec2(${X0}.0, ${Z0}.0)) / vec2(${X1 - X0}.0, ${Z1 - Z0}.0); }
vec3 lampAt(vec2 p) { return texture2D(uLightMap, lampUv(p)).rgb; }`
const FRAG = /* glsl */ `
if (uNight > 0.0) {
  #ifdef LAMBERT
    vec3 nw = inverseTransformDirection(normal, viewMatrix);
    // tall things run up out of the lamps' light
    float low = 1.0 - 0.7 * smoothstep(0.8, 2.6, vNightPos.y);
    vec2 beside = vNightPos.xz + nw.xz * 0.2;
    float faces = max(dot(nw.xz, texture2D(uLightFrom, lampUv(beside)).xz * 2.0 - 1.0), 0.0);
    outgoingLight += diffuseColor.rgb * lampAt(beside) * mix(0.22 + 1.1 * faces, 0.95, max(nw.y, 0.0)) * low * uLamps;
    #ifdef NIGHT_SCREEN
      outgoingLight = mix(outgoingLight, diffuseColor.rgb * 0.95, uLamps);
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

export function createNight({ scene, hemi, sun, catcher, lamps, spots, vehicles, heights }) {
  const sources = [...lamps, ...spots].map((l) => ({ ...l, color: l.blue ? BLUE : l.cool ? COOL : WARM }))
  const uniforms = {
    uNight: { value: 0 },
    uLamps: { value: 0 },
    uLightMap: { value: null },
    uLightFrom: { value: null },
    uFloor: { value: new Color(0x2c3850) }, // the bare floor by moonlight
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
  const halos = lamps.filter((l) => l.head).map((l) => ({ at: l.head, size: l.halo, color: WARM, k: 0.4 }))
  for (const d of spots.filter((s) => s.dot)) halos.push({ at: d.dot, size: d.size ?? 0.16, color: d.blue ? BLUE : d.cool ? COOL : WARM, k: 0.9 })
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
      uniforms: { uLamps: uniforms.uLamps, ...cutUniforms },
      vertexShader: /* glsl */ `
        attribute vec4 at;
        attribute vec4 way;
        varying vec2 vUv;
        varying vec4 vWay;
        varying float vBeam;
        varying vec3 vCut;
        void main() {
          vWay = way;
          vCut = at.xyz;
          vBeam = step(at.w, 0.0);
          if (vBeam > 0.5) {
            // flat on the floor, x from the lamps (0) to the end of the beam (1)
            vUv = vec2(position.x + 0.5, position.y * 2.0);
            vec2 f = way.xz;
            vec2 p = at.xz + f * vUv.x * ${BEAM.toFixed(2)} + vec2(-f.y, f.x) * vUv.y * -at.w;
            vCut = vec3(p.x, at.y, p.y);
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
        ${CUT_GLSL}
        void main() {
          cutOut();
          float a;
          vec3 c = vWay.rgb;
          if (vBeam > 0.5) {
            float half_ = mix(0.35, 1.0, vUv.x);
            float s = clamp(1.0 - abs(vUv.y) / half_, 0.0, 1.0);
            a = s * s * (3.0 - 2.0 * s) * smoothstep(0.0, 0.08, vUv.x) * pow(1.0 - vUv.x, 3.0);
            c = ${col(new Color(0xffeec8))};
          } else {
            float d = clamp(1.0 - length(vUv), 0.0, 1.0);
            a = d * d * d * d;
          }
          gl_FragColor = vec4(c * a * vWay.w * uLamps, 1.0);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      // additive, leaving the canvas's alpha alone: the lab may be lying over the room below
      blending: CustomBlending,
      blendSrc: SrcAlphaFactor,
      blendDst: OneFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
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
      way.setXYZW(k, on ? e[0] / s : 1, 0, on ? e[2] / s : 0, on ? 0.5 * was.k : 0)
    })
    at.needsUpdate = way.needsUpdate = true
  }

  const DAY = new Color(CSS.paper)
  // k: 0 day, 1 night; lit: 0 while the intro has yet to grow the lamps, 1 once they're on
  function set(k, lit) {
    if (k > 0 && !uniforms.uLightMap.value) {
      const maps = lightMaps(sources, heights.tall)
      uniforms.uLightMap.value = maps[0]
      uniforms.uLightFrom.value = maps[1]
    }
    uniforms.uNight.value = k
    const l = Math.min(1, Math.max(0, (k - 0.4) / 0.5))
    uniforms.uLamps.value = l * l * (3 - 2 * l) * lit * lit * (3 - 2 * lit)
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
