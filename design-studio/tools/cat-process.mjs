// Li Hua Tabby Cat (Polyfork, CC BY 4.0) -> our tuxedo cat.
// usage: node cat-process.mjs in.glb out.glb 0.22
// needs @gltf-transform/core, /extensions, /functions and meshoptimizer (npm i in a scratch folder: not app deps)
import { NodeIO } from '@gltf-transform/core'
import { KHRMeshQuantization } from '@gltf-transform/extensions'
import { weld, simplify, quantize, prune, dedup, resample } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
const [, , IN, OUT, RATIO = '0.25'] = process.argv
const io = new NodeIO().registerExtensions([KHRMeshQuantization])
const doc = await io.read(IN)
const root = doc.getRoot()
const prim = root.listMeshes()[0].listPrimitives()[0]
const pos = prim.getAttribute('POSITION'), col = prim.getAttribute('COLOR_0')
const key = (i) => col.getElement(i, []).map((v) => Math.round(v * 255)).join(',')
const WHISKER = '231,226,214'
const WHITE = new Set(['138,114,78', '171,147,105', '202,184,147', '26,6,6', '100,31,27', '67,29,24', '118,70,41'])
// keep the triangles that aren't whiskers, each one flat white or flat dark
const keep = []
const tone = []
for (let t = 0; t < pos.getCount() / 3; t++) {
  const ks = [0, 1, 2].map((k) => key(t * 3 + k))
  if (ks.some((k) => k === WHISKER)) continue
  const P = [0, 1, 2].map((k) => pos.getElement(t * 3 + k, []))
  const [cx, cy, cz] = [0, 1, 2].map((e) => (P[0][e] + P[1][e] + P[2][e]) / 3)
  const u = P[1].map((v, e) => v - P[0][e]), w = P[2].map((v, e) => v - P[0][e])
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
  const nl = Math.hypot(...n) || 1
  const [, ny, nz] = n.map((v) => v / nl)
  // the tuxedo: a white bib down the chest's front, the muzzle and chin, the four socks
  const bib = cz > 0.12 && cy > 0.09 && cy < 0.245 && Math.abs(cx) < 0.045 && (nz > 0.25 || ny < -0.3)
  const muzzle = cz > 0.222 && cy < 0.283 && cy > 0.2
  const white = ks.filter((k) => WHITE.has(k)).length >= 2 || cy < 0.035 || bib || muzzle
  keep.push(t)
  tone.push(white ? 1 : 0)
}
for (const name of prim.listSemantics()) {
  const a = prim.getAttribute(name)
  const n = a.getElementSize()
  const src = a.getArray()
  const dst = new src.constructor(keep.length * 3 * n)
  keep.forEach((t, j) => dst.set(src.subarray(t * 3 * n, (t + 1) * 3 * n), j * 3 * n))
  a.setArray(dst)
}
const c = col.getArray()
tone.forEach((w, j) => { for (let k = 0; k < 9; k++) c[j * 9 + k] = w })
prim.setAttribute('NORMAL', null)
console.log('kept', keep.length, 'tris, white', tone.filter(Boolean).length)
// the clips: Walk and Idle; only the hips move in place
for (const a of root.listAnimations()) {
  if (a.getName() === 'Run') { for (const s of a.listSamplers()) { s.getInput().dispose(); s.getOutput().dispose(); s.dispose() } a.dispose(); continue }
  for (const ch of a.listChannels()) if (ch.getTargetPath() !== 'rotation' && ch.getTargetNode().getName() !== 'Hips') { ch.getSampler().dispose(); ch.dispose() }
}
// 30 fps keys
for (const a of root.listAnimations()) for (const s of a.listSamplers()) {
  const inp = s.getInput(), out = s.getOutput(), n = out.getElementSize()
  const T = inp.getArray(), V = out.getArray(), end = T[T.length - 1]
  const nk = Math.round(end * 30) + 1
  const t2 = new Float32Array(nk), v2 = new Float32Array(nk * n)
  let j = 0
  for (let i = 0; i < nk; i++) {
    const t = Math.min(end, i / 30); t2[i] = t
    while (j < T.length - 2 && T[j + 1] < t) j++
    const u = T[j + 1] > T[j] ? Math.min(1, Math.max(0, (t - T[j]) / (T[j + 1] - T[j]))) : 0
    for (let k = 0; k < n; k++) v2[i * n + k] = V[j * n + k] + (V[(j + 1) * n + k] - V[j * n + k]) * u
    if (n === 4) { const q = v2.subarray(i * 4, i * 4 + 4); const l = Math.hypot(...q); for (let k = 0; k < 4; k++) q[k] /= l }
  }
  const ti = doc.createAccessor().setType('SCALAR').setArray(t2)
  const vo = doc.createAccessor().setType(out.getType()).setArray(v2)
  s.setInput(ti).setOutput(vo)
}
await doc.transform(
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: +RATIO, error: 0.02 }),
  resample({ tolerance: 1e-4 }),
  dedup(),
  prune(),
  quantize({ quantizePosition: 14, quantizeColor: 8, quantizeWeight: 8 }),
)
// the clips' rotations as normalized 16-bit (core glTF allows it for rotations)
const q16 = new Map()
for (const an of root.listAnimations()) for (const ch of an.listChannels()) {
  if (ch.getTargetPath() !== 'rotation') continue
  const out = ch.getSampler().getOutput()
  if (!q16.has(out)) {
    const f = out.getArray()
    const q = new Int16Array(f.length)
    for (let i = 0; i < f.length; i++) q[i] = Math.round(Math.max(-1, Math.min(1, f[i])) * 32767)
    q16.set(out, doc.createAccessor().setType('VEC4').setArray(q).setNormalized(true).setBuffer(out.getBuffer()))
  }
  ch.getSampler().setOutput(q16.get(out))
}
for (const out of q16.keys()) out.dispose()
await doc.transform(dedup(), prune())
const p2 = root.listMeshes()[0].listPrimitives()[0]
console.log('tris', p2.getIndices() ? p2.getIndices().getCount() / 3 : p2.getAttribute('POSITION').getCount() / 3, 'verts', p2.getAttribute('POSITION').getCount())
await io.write(OUT, doc)
