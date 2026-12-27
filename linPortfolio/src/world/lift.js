// The lab zone, cut out of its surroundings so it can lift off the room below
// (world.js, "levels"). Every material in the lab's scene learns to leave out what
// lies outside the zone, or inside it, by world position (`cut`). Going down, the
// zone is drawn live from a camera that sinks, so it rises, still working; the roads
// round it are drawn from where they were and fade; and both are laid over the room.
import { BufferGeometry, Color, CustomBlending, DoubleSide, EdgesGeometry, Float32BufferAttribute, FramebufferTexture, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three'
import { INK, PAPER } from './kit.js'
import { HOLES } from './descent.js'

export const ZONE = { x0: -8.1, x1: 7.5, z0: -5.4, z1: 6.85 } // the lab floor and a clear margin: inside the runway and the roads. The line's head is on its right edge (factory.js), so the dock and the trucks are off it
export const THICK = 0.5
export const RISE = 12.1 // how far it lifts: its near corner clears the room's back one

// 0: everything; 1: only the zone; -1: only what is round it
export const cut = { value: 0 }
// What drives or flies over the zone's edge isn't sliced by it: each one dissolves as
// a whole on the clear margin (`movers`: where it is and its heading; `moverSizes`:
// half its length and width, and how much of it shows, 0 to 1)
const MOVERS = 8
const movers = { value: Array.from({ length: MOVERS }, () => new Vector4()) }
const moverSizes = { value: Array.from({ length: MOVERS }, () => new Vector3()) }
export const cutUniforms = { uCut: cut, uMovers: movers, uMoverSizes: moverSizes }
export const FADE = 0.5 // over this much floor
let used = 0
export function clearMovers() {
  used = 0
  for (const v of moverSizes.value) v.set(0, 0, 1)
}
// amount: 0 leaves it be, 1 fades it by how near the edge it is
export function addMover(x, z, hx, hz, len, wide, amount) {
  if (used >= MOVERS) return
  const ex = Math.abs(hx) * len + Math.abs(hz) * wide
  const ez = Math.abs(hz) * len + Math.abs(hx) * wide
  const d = Math.min(ZONE.x1 - x - ex, x - ex - ZONE.x0, ZONE.z1 - z - ez, z - ez - ZONE.z0)
  if (d > FADE || d < -2 * Math.max(ex, ez)) return // well inside, or right off it
  movers.value[used].set(x, z, hx, hz)
  moverSizes.value[used++].set(len + 0.06, wide + 0.06, 1 - amount * (1 - Math.max(0, d / FADE)))
}
export const CUT_GLSL = /* glsl */ `
uniform float uCut;
uniform vec4 uMovers[${MOVERS}];
uniform vec3 uMoverSizes[${MOVERS}];
varying vec3 vCut;
void cutOut() {
  if (uCut == 0.0) return;
  bool inside = vCut.x > ${ZONE.x0.toFixed(3)} && vCut.x < ${ZONE.x1.toFixed(3)} && vCut.z > ${ZONE.z0.toFixed(3)} && vCut.z < ${ZONE.z1.toFixed(3)};
  if (inside != (uCut > 0.0)) discard;
  if (uCut < 0.0 || vCut.y < 0.012) return;
  for (int i = 0; i < ${MOVERS}; i++) {
    vec3 m = uMoverSizes[i];
    if (m.z >= 1.0) continue;
    vec2 d = vCut.xz - uMovers[i].xy;
    vec2 h = uMovers[i].zw;
    if (abs(dot(d, h)) < m.x && abs(dot(d, vec2(-h.y, h.x))) < m.y && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= m.z) discard;
  }
}
`
// the openings in the floor, for the materials marked userData.holes
const HOLES_GLSL = `if (${HOLES.map(([x0, x1, z0, z1]) => `(vCut.x > ${x0.toFixed(3)} && vCut.x < ${x1.toFixed(3)} && vCut.z > ${z0.toFixed(3)} && vCut.z < ${z1.toFixed(3)})`).join(' || ')}) discard;`
const seen = new Set()
// teach every built-in material under root to be cut (after night.js has had its turn)
export function cuttable(root) {
  root.traverse((o) => {
    const m = o.material
    if (!m || Array.isArray(m) || m.isShaderMaterial || seen.has(m)) return
    seen.add(m)
    const own = Object.hasOwn(m, 'onBeforeCompile')
    const was = m.onBeforeCompile
    const key = m.customProgramCacheKey()
    m.onBeforeCompile = (sh, r) => {
      if (own) was.call(m, sh, r)
      Object.assign(sh.uniforms, cutUniforms)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCut;').replace(
        '#include <project_vertex>',
        `#include <project_vertex>
{
  vec4 cp = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    cp = batchingMatrix * cp;
  #endif
  #ifdef USE_INSTANCING
    cp = instanceMatrix * cp;
  #endif
  vCut = (modelMatrix * cp).xyz;
}`,
      )
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${CUT_GLSL}`).replace('void main() {', `void main() {\n  cutOut();\n  ${m.userData.holes ? HOLES_GLSL : ''}`)
    }
    m.customProgramCacheKey = () => `cut|${m.userData.holes ? 'holes|' : ''}${own ? key : ''}`
    m.needsUpdate = true
  })
}

// the zone's thickness: its four sides, which grow as it comes away
export function createEdge() {
  const { x0, x1, z0, z1 } = ZONE
  const group = new Group()
  group.visible = false
  // one mesh and one set of lines, each side its own tone
  const pos = []
  const tone = []
  const index = []
  const wall = (a, b, k) => {
    const n = pos.length / 3
    pos.push(a[0], 0, a[1], a[0], -THICK, a[1], b[0], -THICK, b[1], b[0], 0, b[1])
    for (let i = 0; i < 12; i++) tone.push(k)
    index.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  wall([x0, z1], [x1, z1], 0.86)
  wall([x1, z1], [x1, z0], 0.72)
  wall([x1, z0], [x0, z0], 0.86)
  wall([x0, z0], [x0, z1], 0.72)
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new Float32BufferAttribute(tone, 3))
  geo.setIndex(index)
  const sides = new Mesh(geo, new MeshBasicMaterial({ side: DoubleSide, vertexColors: true }))
  group.add(sides, new LineSegments(new EdgesGeometry(geo), new LineBasicMaterial({ color: INK, transparent: true, opacity: 0.6 })))
  const day = new Color(PAPER)
  const dark = new Color(0x33405a)
  return {
    group,
    // k: 0 day, 1 night; grow: 0 to 1
    set(k, grow) {
      group.scale.y = Math.max(0.001, grow)
      sides.material.color.lerpColors(day, dark, k)
    },
  }
}

// Two frames copied off the canvas (so they look exactly as drawn there), laid over
// the room: what is round the zone, fading, and the zone, going out of focus
export function createOverlay(renderer) {
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const px = new Vector2()
  const layer = (order) => {
    const mat = new ShaderMaterial({
      uniforms: { map: { value: null }, opacity: { value: 1 }, blur: { value: new Vector2() } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D map;
        uniform float opacity;
        uniform vec2 blur;
        varying vec2 vUv;
        void main() {
          vec4 c = texture2D(map, vUv);
          if (blur.x > 0.0) {
            // a disc of samples, evenly spread
            for (int i = 1; i < 24; i++) {
              float a = float(i) * 2.39996;
              c += texture2D(map, vUv + blur * sqrt(float(i) / 23.0) * vec2(cos(a), sin(a)));
            }
            c /= 24.0;
          }
          gl_FragColor = c * opacity;
        }`,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    })
    const m = new Mesh(new PlaneGeometry(2, 2), mat)
    m.frustumCulled = false
    m.renderOrder = order
    scene.add(m)
    return m
  }
  const layers = { round: layer(0), zone: layer(1) }
  return {
    // keep what is on the canvas now as this layer
    grab(name) {
      const u = layers[name].material.uniforms
      renderer.getDrawingBufferSize(px)
      if (u.map.value?.image.width !== px.x || u.map.value.image.height !== px.y) {
        u.map.value?.dispose()
        u.map.value = new FramebufferTexture(px.x, px.y)
      }
      renderer.copyFramebufferToTexture(u.map.value)
    },
    // blur in CSS px
    set(name, opacity, blur, size) {
      layers[name].visible = opacity > 0.003
      layers[name].material.uniforms.opacity.value = opacity
      layers[name].material.uniforms.blur.value.set(blur / size.w, blur / size.h)
    },
    draw() {
      renderer.autoClear = false
      renderer.render(scene, camera)
      renderer.autoClear = true
    },
  }
}
