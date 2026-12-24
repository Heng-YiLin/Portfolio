// The view cube: a small cube in the top right that turns with the camera. Its
// faces, edges and corners are click targets for the standard views (world.js
// view()). Drawn by the world's own renderer into a scissored corner after the
// main pass: one mesh (paper faces with their labels from one canvas texture,
// vertex colours for the baked shading and the hover tint) and one set of ink
// lines, so it costs two draw calls.
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
} from 'three'
import { ACCENT, CSS, FONT, INK, textTexture } from './kit.js'

const E = 0.22 // edge and corner bands, as a fraction of a face

// each face: its outward normal, the text's right and up (read upright from the
// standard view of that face), its label and its tile in the texture
const FACES = [
  { n: [0, 1, 0], r: [1, 0, 0], u: [0, 0, -1], label: 'Top', shade: 1 },
  { n: [0, 0, 1], r: [1, 0, 0], u: [0, 1, 0], label: 'Front', shade: 0.93 },
  { n: [1, 0, 0], r: [0, 0, -1], u: [0, 1, 0], label: 'Right', shade: 0.86 },
  { n: [0, 0, -1], r: [-1, 0, 0], u: [0, 1, 0], label: 'Back', shade: 0.9 },
  { n: [-1, 0, 0], r: [0, 0, 1], u: [0, 1, 0], label: 'Left', shade: 0.88 },
  { n: [0, -1, 0], r: [1, 0, 0], u: [0, 0, 1], label: 'Bottom', shade: 0.8 },
]

// at night the paper goes dark and the ink goes light: black and white swap ends,
// the accent's hover tint stays the lighter one
const NIGHT_PAPER = 0x243044
const NIGHT_INK = 0xe4eaf2

export function createViewCube() {
  const uNight = { value: 0 }
  const flip = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = uNight
      sh.uniforms.uPaper = { value: new Color(NIGHT_PAPER) }
      sh.uniforms.uInk = { value: new Color(NIGHT_INK) }
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;\nuniform vec3 uPaper;\nuniform vec3 uInk;')
        .replace('#include <opaque_fragment>', `
          float lum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
          vec3 tint = vec3(0.10, 0.16, 0.42) * smoothstep(0.1, 0.5, outgoingLight.b - outgoingLight.r);
          outgoingLight = mix(outgoingLight, mix(uInk, uPaper * (0.55 + 0.5 * lum), smoothstep(0.02, 0.45, lum)) + tint, uNight);
          #include <opaque_fragment>`)
    }
    m.customProgramCacheKey = () => 'cube-night'
    return m
  }
  const T = 128
  const tex = textTexture(T * 3, T * 2, (ctx) => {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, T * 3, T * 2)
    ctx.fillStyle = CSS.ink
    ctx.font = `600 31px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    FACES.forEach((f, i) => ctx.fillText(f.label, (i % 3) * T + T / 2, Math.floor(i / 3) * T + T / 2 + 1))
  })

  const pos = []
  const uv = []
  const regionOf = [] // per vertex: the region key, e.g. '1,1,0'
  const shadeOf = []
  const lines = []
  const lineCol = []
  const cuts = [-0.5, -0.5 + E, 0.5 - E, 0.5]
  const ink = new Color(INK)
  const faint = new Color(INK).lerp(new Color(0xffffff), 0.7)
  const P = (f, a, b) => [0, 1, 2].map((k) => f.n[k] * 0.5 + f.r[k] * a + f.u[k] * b)
  FACES.forEach((f, t) => {
    const tu = t % 3
    const tv = Math.floor(t / 3)
    const UV = (a, b) => [(tu + a + 0.5) / 3, 1 - (tv + 0.5 - b) / 2]
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const [a0, a1, b0, b1] = [cuts[i], cuts[i + 1], cuts[j], cuts[j + 1]]
        const key = [0, 1, 2].map((k) => f.n[k] + f.r[k] * (i - 1) + f.u[k] * (j - 1)).join(',')
        for (const [a, b] of [[a0, b0], [a1, b0], [a1, b1], [a0, b0], [a1, b1], [a0, b1]]) {
          pos.push(...P(f, a, b))
          uv.push(...UV(a, b))
          regionOf.push(key)
          shadeOf.push(f.shade)
        }
      }
    // the face's band lines, faint (the cube's own edges are drawn below, in ink)
    for (const c of [cuts[1], cuts[2]]) {
      lines.push(...P(f, c, -0.5), ...P(f, c, 0.5), ...P(f, -0.5, c), ...P(f, 0.5, c))
      for (let k = 0; k < 4; k++) lineCol.push(faint.r, faint.g, faint.b)
    }
  })
  for (let k = 0; k < 3; k++)
    for (const s1 of [-0.5, 0.5])
      for (const s2 of [-0.5, 0.5]) {
        const a = [0, 0, 0]
        const b = [0, 0, 0]
        a[k] = -0.5
        b[k] = 0.5
        a[(k + 1) % 3] = b[(k + 1) % 3] = s1
        a[(k + 2) % 3] = b[(k + 2) % 3] = s2
        lines.push(...a, ...b)
        for (let q = 0; q < 2; q++) lineCol.push(ink.r, ink.g, ink.b)
      }

  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  const col = new Float32Array(pos.length)
  geo.setAttribute('color', new BufferAttribute(col, 3))
  const paper = new Color(CSS.surface)
  const tint = new Color(CSS.surface).lerp(new Color(ACCENT), 0.4)
  const c = new Color()
  const paint = (key) => {
    for (let v = 0; v < regionOf.length; v++) {
      if (key !== undefined && regionOf[v] !== key) continue
      c.copy(regionOf[v] === hovered ? tint : paper).multiplyScalar(regionOf[v] === hovered ? 1 : shadeOf[v])
      col[v * 3] = c.r
      col[v * 3 + 1] = c.g
      col[v * 3 + 2] = c.b
    }
    geo.attributes.color.needsUpdate = true
  }
  let hovered = null
  paint()
  const cube = new Mesh(geo, flip(new MeshBasicMaterial({ map: tex, vertexColors: true })))
  const lgeo = new BufferGeometry()
  lgeo.setAttribute('position', new BufferAttribute(new Float32Array(lines), 3))
  lgeo.setAttribute('color', new BufferAttribute(new Float32Array(lineCol), 3))
  // drawn a hair outside the faces so they never z-fight
  const edges = new LineSegments(lgeo, flip(new LineBasicMaterial({ vertexColors: true })))
  edges.scale.setScalar(1.003)
  const scene = new Scene()
  scene.add(cube, edges)
  const camera = new OrthographicCamera(-0.98, 0.98, 0.98, -0.98, 0.1, 10)
  const raycaster = new Raycaster()
  const ndc = new Vector2()
  const back = new Vector3(0, 0, 1)

  return {
    scene,
    camera,
    night: (k) => (uNight.value = k),
    // follow the main camera's orientation, looking at the cube's centre
    sync(quaternion) {
      camera.quaternion.copy(quaternion)
      camera.position.copy(back.set(0, 0, 4).applyQuaternion(quaternion))
      camera.updateMatrixWorld()
    },
    // the region under a point in the cube's box (0..1 each way, y down), or null
    regionAt(x, y) {
      ndc.set(x * 2 - 1, 1 - y * 2)
      raycaster.setFromCamera(ndc, camera)
      const hit = raycaster.intersectObject(cube)[0]
      return hit ? regionOf[hit.face.a] : null
    },
    // light a region (or none); true if that changed anything
    hover(key) {
      if (key === hovered) return false
      const was = hovered
      hovered = key
      if (was) paint(was)
      if (key) paint(key)
      return true
    },
  }
}
