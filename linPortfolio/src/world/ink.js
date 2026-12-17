// Every ink edge in one draw call. The world's edge lines (each object's merged
// edges, the rings', and those of every moving part) stay in the scene graph as
// they were, so their transforms, visibility and materials still work as before,
// but they are no longer drawn themselves. One LineSegments holds all their
// vertices, each tagged with its source; each frame a small float texture gets
// each source's world matrix and its material's colour and opacity, and the
// shader places and colours every vertex from it. Hover (an object's ink going
// blue) therefore works unchanged: it still just sets that object's material.
// Lines rebuilt every frame (the box batches') are left to draw themselves.
import { BufferAttribute, BufferGeometry, DataTexture, DynamicDrawUsage, FloatType, LineSegments, NearestFilter, RGBAFormat, ShaderMaterial } from 'three'

const HIDDEN = 31 // a layer the camera never renders: the sources are kept, not drawn

export function createInk(scene) {
  const sources = []
  scene.traverse((o) => {
    if (!o.isLineSegments || !o.material?.isLineBasicMaterial || o.material.vertexColors) return
    const pos = o.geometry.attributes.position
    if (!pos || pos.usage === DynamicDrawUsage || o.geometry.isInstancedBufferGeometry || o.userData.ownInk) return
    sources.push(o)
  })
  let total = 0
  const geos = sources.map((o) => {
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
    total += g.attributes.position.count
    return g
  })
  const position = new Float32Array(total * 3)
  const slot = new Float32Array(total)
  let at = 0
  geos.forEach((g, i) => {
    const p = g.attributes.position
    for (let v = 0; v < p.count; v++) {
      position[(at + v) * 3] = p.getX(v)
      position[(at + v) * 3 + 1] = p.getY(v)
      position[(at + v) * 3 + 2] = p.getZ(v)
      slot[at + v] = i
    }
    at += p.count
  })
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(position, 3))
  geo.setAttribute('slot', new BufferAttribute(slot, 1))

  // per source, five texels: the matrix's four columns, then colour and opacity
  const W = 5
  const data = new Float32Array(W * sources.length * 4)
  const tex = new DataTexture(data, W, sources.length, RGBAFormat, FloatType)
  tex.minFilter = tex.magFilter = NearestFilter // float texels, read whole
  tex.needsUpdate = true
  const mat = new ShaderMaterial({
    uniforms: { inkData: { value: tex } },
    vertexShader: /* glsl */ `
      uniform highp sampler2D inkData;
      attribute float slot;
      varying vec4 vInk;
      void main() {
        int s = int(slot + 0.5);
        mat4 M = mat4(texelFetch(inkData, ivec2(0, s), 0), texelFetch(inkData, ivec2(1, s), 0), texelFetch(inkData, ivec2(2, s), 0), texelFetch(inkData, ivec2(3, s), 0));
        vInk = texelFetch(inkData, ivec2(4, s), 0);
        gl_Position = projectionMatrix * viewMatrix * M * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vInk;
      void main() {
        if (vInk.a <= 0.0) discard;
        gl_FragColor = vInk;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
  })
  const lines = new LineSegments(geo, mat)
  lines.frustumCulled = false
  lines.raycast = () => {}
  for (const o of sources) o.layers.set(HIDDEN)

  // shown only if it and every parent up to the scene is visible
  const shown = (o) => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false
    return o.material.visible
  }
  function sync() {
    sources.forEach((o, i) => {
      const k = i * W * 4
      if (!shown(o) || o.material.opacity <= 0) {
        data.fill(0, k, k + W * 4)
        return
      }
      data.set(o.matrixWorld.elements, k)
      const c = o.material.color
      data[k + 16] = c.r
      data[k + 17] = c.g
      data[k + 18] = c.b
      data[k + 19] = o.material.opacity
    })
    tex.needsUpdate = true
  }
  scene.add(lines)
  sync()
  return { lines, sync, count: sources.length }
}
