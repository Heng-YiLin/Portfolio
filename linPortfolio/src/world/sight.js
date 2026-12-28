// What gives way so something else can be seen: the openings in the lab's floor, and, in a
// foundation, whatever stands in front of the machine of the step on show, which dissolves.
// Every material learns this by world position, so it costs no extra pass.
import { Vector3 } from 'three'
import { HOLES } from './descent.js'

// uStep: 0 (off) to 1, on only while a foundation is drawn. uStepMin, uStepMax: the
// machine's box. uEye: towards the camera
export const sight = { uStep: { value: 0 }, uStepMin: { value: new Vector3() }, uStepMax: { value: new Vector3() }, uEye: { value: new Vector3(0, 1, 0) } }
export const SIGHT_GLSL = /* glsl */ `
uniform float uStep;
uniform vec3 uStepMin;
uniform vec3 uStepMax;
uniform vec3 uEye;
varying vec3 vAt;
void clearSight() {
  if (uStep <= 0.0 || vAt.y < uStepMin.y + 0.13) return;
  // in front of the box: the line of sight through here goes on into it
  vec3 v = -uEye + vec3(equal(uEye, vec3(0.0))) * 1e-5;
  vec3 a = (uStepMin - vAt) / v;
  vec3 b = (uStepMax - vAt) / v;
  vec3 lo = min(a, b);
  vec3 hi = max(a, b);
  float near = max(max(lo.x, lo.y), lo.z);
  if (near <= 0.0 || min(min(hi.x, hi.y), hi.z) <= near) return;
  if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < uStep * 0.88) discard;
}
`
// the openings in the floor, for the materials marked userData.holes
const HOLES_GLSL = `if (${HOLES.map(([x0, x1, z0, z1]) => `(vAt.x > ${x0.toFixed(3)} && vAt.x < ${x1.toFixed(3)} && vAt.z > ${z0.toFixed(3)} && vAt.z < ${z1.toFixed(3)})`).join(' || ')}) discard;`
const seen = new Set()
// teach every built-in material under root (after night.js has had its turn)
export function sighted(root) {
  root.traverse((o) => {
    const m = o.material
    if (!m || Array.isArray(m) || m.isShaderMaterial || seen.has(m)) return
    seen.add(m)
    const own = Object.hasOwn(m, 'onBeforeCompile')
    const was = m.onBeforeCompile
    const key = m.customProgramCacheKey()
    m.onBeforeCompile = (sh, r) => {
      if (own) was.call(m, sh, r)
      Object.assign(sh.uniforms, sight)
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
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${SIGHT_GLSL}`).replace('void main() {', `void main() {\n  clearSight();\n  ${m.userData.holes ? HOLES_GLSL : ''}`)
    }
    m.customProgramCacheKey = () => `sight|${m.userData.holes ? 'holes|' : ''}${own ? key : ''}`
    m.needsUpdate = true
  })
}
