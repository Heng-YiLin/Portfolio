// The world's merged clay, in a couple of draw calls. mergeStatic leaves each
// object, ring and moving part as a mesh or two of vertex-coloured clay that all
// share one material. Here they become instances of one BatchedMesh per
// shadow setting, so the main pass and the shadow pass each draw them once.
// The source meshes stay where they were in the scene graph, on a layer the camera
// and the shadow camera never render; each frame their world matrices and
// visibility are copied to their instances, so the intro, the moving parts and
// focus all work as before, and picking still hits them (the raycaster is told to
// look on that layer too).
import { BatchedMesh, BufferAttribute, FrontSide } from 'three'

export const HIDDEN = 31

const ATTRS = ['position', 'normal', 'color']

export function createBatches(scene) {
  const groups = new Map()
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh || o.isSkinnedMesh) return
    const m = o.material
    if (!m || Array.isArray(m) || !m.isMeshLambertMaterial || !m.vertexColors || m.map || m.transparent) return
    const g = o.geometry
    if (g.index || Object.keys(g.attributes).some((a) => !ATTRS.includes(a)) || ATTRS.some((a) => !g.attributes[a])) return
    if (Object.keys(g.morphAttributes).length) return
    const key = `${o.castShadow}|${o.receiveShadow}`
    if (!groups.has(key)) groups.set(key, { material: m, cast: o.castShadow, receive: o.receiveShadow, sources: [], geos: [], tint: [] })
    const gr = groups.get(key)
    gr.sources.push(o)
    gr.geos.push(o.geometry)
    gr.tint.push(null)
  })
  // and the odd clay part drawn alone (a moving piece with a plain material of its
  // own): its geometry gets white vertex colours, and its material's colour is
  // copied to its instance each frame, so a colour change still shows
  const host = [...groups.values()][0]?.material
  scene.traverse((o) => {
    if (!host || !o.isMesh || o.isInstancedMesh || o.isBatchedMesh || o.layers.mask !== 1) return
    const m = o.material
    if (!m || Array.isArray(m) || !m.isMeshLambertMaterial || m.vertexColors || m.map || m.transparent || m.side !== FrontSide) return
    // (a mesh whose geometry is rebuilt as it runs, userData.rebuilt, stays its own)
    if (m.emissive?.getHex() || o.geometry.type === 'TubeGeometry' || o.userData.rebuilt || Object.keys(o.geometry.morphAttributes).length) return
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a)
    if (!g.attributes.normal) return
    g.setAttribute('color', new BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3))
    const key = `${o.castShadow}|${o.receiveShadow}`
    if (!groups.has(key)) groups.set(key, { material: host, cast: o.castShadow, receive: o.receiveShadow, sources: [], geos: [], tint: [] })
    const gr = groups.get(key)
    gr.sources.push(o)
    gr.geos.push(g)
    gr.tint.push(m)
  })
  const batches = []
  for (const { material, cast, receive, sources, geos, tint } of groups.values()) {
    if (sources.length < 2) continue
    const verts = geos.reduce((n, g) => n + g.attributes.position.count, 0)
    const bm = new BatchedMesh(sources.length, verts, 0, material)
    bm.castShadow = cast
    bm.receiveShadow = receive
    bm.frustumCulled = false // culled per instance instead
    bm.raycast = () => {}
    const ids = geos.map((g) => bm.addInstance(bm.addGeometry(g)))
    for (const o of sources) o.layers.set(HIDDEN)
    scene.add(bm)
    batches.push({ bm, sources, ids, tint })
  }
  const shown = (o) => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false
    return true
  }
  function sync() {
    for (const { bm, sources, ids, tint } of batches) {
      sources.forEach((o, i) => {
        const v = shown(o) && o.material.visible
        bm.setVisibleAt(ids[i], v)
        if (!v) return
        bm.setMatrixAt(ids[i], o.matrixWorld)
        if (tint[i]) bm.setColorAt(ids[i], tint[i].color)
      })
    }
  }
  sync()
  return { sync, count: batches.reduce((n, b) => n + b.sources.length, 0), batches: batches.length }
}
