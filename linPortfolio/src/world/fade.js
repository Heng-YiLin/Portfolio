// While a project is up on its foundation (world.js, `raise`), the rest of the lab fades
// back towards the paper, and what stands in front of it dissolves. Every material in the
// lab's scene learns this by world position, so it costs no extra pass.
import { Vector3, Vector4 } from 'three'
import { HOLES } from './descent.js'

// uFade: 0 (off) to 1. uBoxMin, uBoxMax: the project's plinth, and from the floor to over
// its foundation. uLift: how high the project is.
// uTab: the bit of the lab's floor that comes up with it, where its boxes go down (x and z,
// from and to). uStep, uStepMin, uStepMax: the same for the machine of the step on show,
// which what is in front of it in the foundation gives way to. uEye: towards the camera. uPaper: the background, as shown
export const fade = { uFade: { value: 0 }, uBoxMin: { value: new Vector3() }, uBoxMax: { value: new Vector3() }, uLift: { value: 0 }, uTab: { value: new Vector4() }, uStep: { value: 0 }, uStepMin: { value: new Vector3() }, uStepMax: { value: new Vector3() }, uEye: { value: new Vector3(0, 1, 0) }, uPaper: { value: new Vector3(1, 1, 1) } }
const BACK = 0.82 // how far everything else goes
export const FADE_GLSL = /* glsl */ `
uniform float uFade;
uniform vec3 uBoxMin;
uniform vec3 uBoxMax;
uniform float uLift;
uniform vec4 uTab;
uniform float uStep;
uniform vec3 uStepMin;
uniform vec3 uStepMax;
uniform vec3 uEye;
uniform vec3 uPaper;
varying vec3 vAt;
bool over() {
  if (all(greaterThan(vAt.xz, uTab.xy)) && all(lessThan(vAt.xz, uTab.zw))) return true;
  return all(greaterThan(vAt.xz, uBoxMin.xz)) && all(lessThan(vAt.xz, uBoxMax.xz));
}
// part of the foundation (see ours, below), or of the project on it
bool isUp() {
#ifdef OURS
  return true;
#else
  return over() && vAt.y > uLift - 0.01;
#endif
}
// in front of a box: the line of sight through here goes on into it
bool inFront(vec3 lowest, vec3 highest) {
  vec3 v = -uEye + vec3(equal(uEye, vec3(0.0))) * 1e-5;
  vec3 a = (lowest - vAt) / v;
  vec3 b = (highest - vAt) / v;
  vec3 lo = min(a, b);
  vec3 hi = max(a, b);
  float near = max(max(lo.x, lo.y), lo.z);
  return near > 0.0 && min(min(hi.x, hi.y), hi.z) > near;
}
void clearSight() {
  if (uFade <= 0.0) return;
  float gone = 0.0;
  // (what the lab has reaching in over the plinth's edge isn't in the foundation)
  if (!isUp() && over() && vAt.y > uBoxMin.y) gone = uFade;
  else if (!isUp()) gone = inFront(uBoxMin, uBoxMax) || inFront(vec3(uTab.x, uBoxMin.y, uTab.y), vec3(uTab.z, uLift + 0.45, uTab.w)) ? uFade : 0.0;
  else if (uStep > 0.0 && vAt.y > uStepMin.y + 0.13) gone = inFront(uStepMin, uStepMax) ? uStep * 0.88 : 0.0;
  if (gone > 0.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < gone) discard;
}
float faded() {
  return isUp() ? 0.0 : uFade * ${BACK};
}
`
// the openings in the floor, for the materials marked userData.holes
const HOLES_GLSL = `if (${HOLES.map(([x0, x1, z0, z1]) => `(vAt.x > ${x0.toFixed(3)} && vAt.x < ${x1.toFixed(3)} && vAt.z > ${z0.toFixed(3)} && vAt.z < ${z1.toFixed(3)})`).join(' || ')}) discard;`
const seen = new Set()
// teach every built-in material under root (after night.js has had its turn)
export function fadeable(root) {
  root.traverse((o) => {
    const m = o.material
    if (!m || Array.isArray(m) || m.isShaderMaterial || seen.has(m)) return
    seen.add(m)
    const own = Object.hasOwn(m, 'onBeforeCompile')
    const was = m.onBeforeCompile
    const key = m.customProgramCacheKey()
    const clear = m.transparent
    m.onBeforeCompile = (sh, r) => {
      if (own) was.call(m, sh, r)
      Object.assign(sh.uniforms, fade)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace(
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
  vAt = (modelMatrix * cp).xyz;
}`,
      )
      const f = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FADE_GLSL}`).replace('void main() {', `void main() {\n  clearSight();\n  ${m.userData.holes ? HOLES_GLSL : ''}`)
      const end = f.lastIndexOf('}')
      sh.fragmentShader = `${f.slice(0, end)}  ${clear ? 'gl_FragColor.a *= 1.0 - faded();' : 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uPaper, faded());'}\n}`
    }
    m.customProgramCacheKey = () => `fade|${clear ? 'clear|' : ''}${m.userData.holes ? 'holes|' : ''}${own ? key : ''}`
    m.needsUpdate = true
  })
}
// mark a foundation's drawn materials as its own. They are shared with the lab, so each
// gets a stand-in that follows the original in everything but its shader
export function ours(root) {
  const made = new Map()
  root.traverse((o) => {
    const m = o.material
    if (!m || Array.isArray(m) || o.layers.mask !== 1) return
    if (!made.has(m)) {
      const mine = Object.create(m)
      const key = m.customProgramCacheKey()
      Object.defineProperty(mine, 'id', { value: 1e6 + m.id })
      mine.uuid = `ours-${m.uuid}`
      mine.version = 1
      mine.onBeforeCompile = (sh, r) => {
        m.onBeforeCompile(sh, r)
        sh.fragmentShader = `#define OURS\n${sh.fragmentShader}`
      }
      mine.customProgramCacheKey = () => `ours|${key}`
      made.set(m, mine)
    }
    o.material = made.get(m)
  })
}
