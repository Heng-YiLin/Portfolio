// The lab out of focus, while the camera is under its floor (world.js, `draw`). The canvas
// is copied once the lab is drawn, shrunk to a quarter, blurred there, and laid back over
// it; the foundation is then drawn sharp on top. Copying the canvas, not drawing into a
// target, keeps the lab's own shaders and smooth edges.
import { FramebufferTexture, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget } from 'three'

const RADIUS = 11 // CSS px, at full blur
const TINT = 0.42 // how far it goes to the paper as well, so what is below stands out
const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
export function createBlur(renderer) {
  const eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new Mesh(new PlaneGeometry(2, 2))
  quad.frustumCulled = false
  const flat = { vertexShader, depthTest: false, depthWrite: false }
  const shrink = new ShaderMaterial({
    ...flat,
    uniforms: { map: { value: null }, px: { value: new Vector2() } },
    fragmentShader: `uniform sampler2D map; uniform vec2 px; varying vec2 vUv;
void main() { gl_FragColor = 0.25 * (texture2D(map, vUv + px) + texture2D(map, vUv - px) + texture2D(map, vUv + vec2(px.x, -px.y)) + texture2D(map, vUv + vec2(-px.x, px.y))); }`,
  })
  const smear = new ShaderMaterial({
    ...flat,
    uniforms: { map: { value: null }, way: { value: new Vector2() } },
    fragmentShader: `uniform sampler2D map; uniform vec2 way; varying vec2 vUv;
void main() {
  vec4 c = vec4(0.0); float n = 0.0;
  for (int i = -6; i <= 6; i++) { float x = float(i) / 3.0; float w = exp(-0.5 * x * x); c += w * texture2D(map, vUv + way * x); n += w; }
  gl_FragColor = c / n;
}`,
  })
  const over = new ShaderMaterial({
    ...flat,
    transparent: true,
    uniforms: { sharp: { value: null }, soft: { value: null }, paper: { value: new Vector3() }, k: { value: 0 }, alpha: { value: 1 } },
    fragmentShader: `uniform sampler2D sharp; uniform sampler2D soft; uniform vec3 paper; uniform float k; uniform float alpha; varying vec2 vUv;
void main() { gl_FragColor = vec4(mix(mix(texture2D(sharp, vUv).rgb, texture2D(soft, vUv).rgb, smoothstep(0.0, 0.35, k)), paper, ${TINT} * k), alpha); }`,
  })
  const small = [0, 1].map(() => new WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter }))
  const at = new Vector2()
  let shot = null
  const pass = (material, to) => {
    quad.material = material
    renderer.setRenderTarget(to)
    renderer.render(quad, eye)
  }
  return {
    // what is on the canvas now, k (0 to 1) of the way out of focus
    take(k, paper) {
      renderer.getDrawingBufferSize(at)
      if (!shot || shot.image.width !== at.x || shot.image.height !== at.y) {
        shot?.dispose()
        shot = new FramebufferTexture(at.x, at.y)
        shot.minFilter = shot.magFilter = LinearFilter
        for (const s of small) s.setSize(Math.ceil(at.x / 4), Math.ceil(at.y / 4))
      }
      renderer.copyFramebufferToTexture(shot)
      shrink.uniforms.map.value = shot
      shrink.uniforms.px.value.set(1 / at.x, 1 / at.y)
      pass(shrink, small[0])
      const r = (RADIUS * renderer.getPixelRatio() * Math.max(0.1, k)) / 2
      for (const f of [1, 0.6]) {
        smear.uniforms.map.value = small[0].texture
        smear.uniforms.way.value.set((r * f) / at.x, 0)
        pass(smear, small[1])
        smear.uniforms.map.value = small[1].texture
        smear.uniforms.way.value.set(0, (r * f) / at.y)
        pass(smear, small[0])
      }
      over.uniforms.sharp.value = shot
      over.uniforms.soft.value = small[0].texture
      over.uniforms.k.value = k
      over.uniforms.paper.value.copy(paper)
      renderer.setRenderTarget(null)
    },
    // lay it over the canvas
    lay(alpha) {
      over.uniforms.alpha.value = alpha
      pass(over, null)
    },
  }
}
