// The world's merged clay, in a couple of draw calls. mergeStatic leaves each
// object, ring and moving part as a mesh or two of vertex-coloured clay that all
// share one material. Here they become instances of one BatchedMesh per material
// and shadow setting, so the main pass and the shadow pass each draw them once.
// The source meshes stay where they were in the scene graph, on a layer the camera
// and the shadow camera never render; each frame their world matrices and
// visibility are copied to their instances, so the intro, the moving parts and
// focus all work as before, and picking still hits them (the raycaster is told to
// look on that layer too).
import { BatchedMesh } from 'three'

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
    const key = `${m.uuid}|${o.castShadow}|${o.receiveShadow}`
    if (!groups.has(key)) groups.set(key, { material: m, cast: o.castShadow, receive: o.receiveShadow, sources: [] })
    groups.get(key).sources.push(o)
  })
  const batches = []
  for (const { material, cast, receive, sources } of groups.values()) {
    if (sources.length < 2) continue
    const verts = sources.reduce((n, o) => n + o.geometry.attributes.position.count, 0)
    const bm = new BatchedMesh(sources.length, verts, 0, material)
    bm.castShadow = cast
    bm.receiveShadow = receive
    bm.frustumCulled = false // culled per instance instead
    bm.raycast = () => {}
    const ids = sources.map((o) => bm.addInstance(bm.addGeometry(o.geometry)))
    for (const o of sources) o.layers.set(HIDDEN)
    scene.add(bm)
    batches.push({ bm, sources, ids })
  }
  const shown = (o) => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false
    return true
  }
  function sync() {
    for (const { bm, sources, ids } of batches) {
      sources.forEach((o, i) => {
        const v = shown(o)
        bm.setVisibleAt(ids[i], v)
        if (v) bm.setMatrixAt(ids[i], o.matrixWorld)
      })
    }
  }
  sync()
  return { sync, count: batches.reduce((n, b) => n + b.sources.length, 0), batches: batches.length }
}
