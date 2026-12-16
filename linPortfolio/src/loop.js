// The hero's causal loop diagram: four variables in a reinforcing loop, drawn
// in SVG. Variables can be dragged; links re-route as they move.

const SVG = 'http://www.w3.org/2000/svg'
const W = 520
const H = 400

const variables = [
  { id: 'fixes', label: 'Bugs fixed', x: 120, y: 92 },
  { id: 'quality', label: 'App quality', x: 400, y: 92 },
  { id: 'users', label: 'Active users', x: 400, y: 308 },
  { id: 'reports', label: 'Bug reports', x: 120, y: 308 },
]

// every link is positive, so together they form a reinforcing (R) loop
const links = [
  ['fixes', 'quality'],
  ['quality', 'users'],
  ['users', 'reports'],
  ['reports', 'fixes'],
]

const BEND = 0.22 // how far each link bows out, as a share of its length
const PAD_X = 12
const PAD_Y = 8
const GAP = 6 // space between a link's end and the variable's box
const HIT = 44 // minimum touch target in CSS px, converted to viewBox units below
const ELASTIC = 0.2 // share of the distance a variable follows once dragged past the sheet's edge

const el = (name, attrs = {}) => {
  const n = document.createElementNS(SVG, name)
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v)
  return n
}

export function createLoop(svg) {
  const edgesG = svg.querySelector('.edges')
  const nodesG = svg.querySelector('.nodes')
  const markG = svg.querySelector('.loop-mark')
  const byId = Object.fromEntries(variables.map((v) => [v.id, { ...v }]))
  const hitUnits = HIT * (W / (svg.clientWidth || W)) // the sheet is drawn smaller on phones

  // ---- variables ----
  for (const v of Object.values(byId)) {
    const g = el('g', { class: 'node' })
    const hit = el('rect', { class: 'hit' })
    const box = el('rect', { class: 'box' })
    const text = el('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' })
    text.textContent = v.label
    g.append(hit, box, text)
    nodesG.append(g)
    const b = text.getBBox()
    v.hw = b.width / 2 + PAD_X
    v.hh = b.height / 2 + PAD_Y
    box.setAttribute('x', -v.hw)
    box.setAttribute('y', -v.hh)
    box.setAttribute('width', v.hw * 2)
    box.setAttribute('height', v.hh * 2)
    // invisible, larger hit area so small labels are still easy to grab on touch
    const hw = Math.max(v.hw, hitUnits / 2)
    const hh = Math.max(v.hh, hitUnits / 2)
    hit.setAttribute('x', -hw)
    hit.setAttribute('y', -hh)
    hit.setAttribute('width', hw * 2)
    hit.setAttribute('height', hh * 2)
    v.g = g
    place(v)
    enableDrag(v)
  }

  // ---- links ----
  const edges = links.map(([from, to], i) => {
    const path = el('path', { class: 'edge', 'marker-end': 'url(#arrow)', pathLength: 1 })
    const sign = el('text', { class: 'polarity', 'text-anchor': 'middle', 'dominant-baseline': 'central' })
    sign.textContent = '+'
    path.style.setProperty('--i', i)
    sign.style.setProperty('--i', i)
    edgesG.append(path, sign)
    return { from: byId[from], to: byId[to], path, sign }
  })

  // ---- loop marker: "R" inside a clockwise arrow, at the loop's centre ----
  const ring = el('path', { class: 'ring', 'marker-end': 'url(#arrow)' })
  const r = el('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' })
  r.textContent = 'R'
  markG.append(ring, r)

  function draw() {
    const nodes = Object.values(byId)
    const cx = nodes.reduce((s, n) => s + n.x, 0) / nodes.length
    const cy = nodes.reduce((s, n) => s + n.y, 0) / nodes.length

    for (const e of edges) {
      const { from: a, to: b } = e
      const mx = (a.x + b.x) / 2
      const my = (a.y + b.y) / 2
      const dx = b.x - a.x
      const dy = b.y - a.y
      const len = Math.hypot(dx, dy) || 1
      // normal to the link, flipped to point away from the loop's centre
      let nx = -dy / len
      let ny = dx / len
      if ((mx - cx) * nx + (my - cy) * ny < 0) {
        nx = -nx
        ny = -ny
      }
      const qx = mx + nx * len * BEND
      const qy = my + ny * len * BEND
      const [sx, sy] = exit(a, qx, qy)
      const [ex, ey] = exit(b, qx, qy)
      e.path.setAttribute('d', `M${sx} ${sy} Q${qx} ${qy} ${ex} ${ey}`)
      // polarity sign near the arrowhead, on the outside of the curve
      const t = 0.8
      const px = (1 - t) ** 2 * sx + 2 * (1 - t) * t * qx + t ** 2 * ex
      const py = (1 - t) ** 2 * sy + 2 * (1 - t) * t * qy + t ** 2 * ey
      e.sign.setAttribute('x', px + nx * 13)
      e.sign.setAttribute('y', py + ny * 13)
    }

    const rad = 22
    ring.setAttribute(
      'd',
      `M${cx - rad} ${cy} A${rad} ${rad} 0 1 1 ${cx} ${cy + rad}`,
    )
    r.setAttribute('x', cx)
    r.setAttribute('y', cy)
  }

  // Track phase: the variable follows the pointer 1:1 (past the sheet's edge it
  // rubber-bands). Release phase: if it ended up outside, a spring brings it back.
  function enableDrag(v) {
    let offset = null
    const bounds = () => ({
      x0: v.hw + 2,
      x1: W - v.hw - 2,
      y0: v.hh + 2,
      y1: H - v.hh - 2,
    })
    v.g.addEventListener('pointerdown', (ev) => {
      cancelAnimationFrame(v.raf) // catch a variable that is still springing back
      const [x, y] = toSvg(ev)
      offset = [v.x - x, v.y - y]
      v.g.setPointerCapture(ev.pointerId)
      v.g.classList.add('dragging')
    })
    v.g.addEventListener('pointermove', (ev) => {
      if (!offset) return
      const [x, y] = toSvg(ev)
      const b = bounds()
      v.x = rubber(x + offset[0], b.x0, b.x1)
      v.y = rubber(y + offset[1], b.y0, b.y1)
      place(v)
      draw()
    })
    const end = () => {
      if (!offset) return
      offset = null
      v.g.classList.remove('dragging')
      const b = bounds()
      const tx = clamp(v.x, b.x0, b.x1)
      const ty = clamp(v.y, b.y0, b.y1)
      if (tx === v.x && ty === v.y) return
      if (reduceMotion.matches) {
        v.x = tx
        v.y = ty
        place(v)
        draw()
        return
      }
      spring(v, tx, ty, () => {
        place(v)
        draw()
      })
    }
    v.g.addEventListener('pointerup', end)
    v.g.addEventListener('pointercancel', end)
    v.g.addEventListener('lostpointercapture', end)
  }

  function toSvg(ev) {
    const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse())
    return [p.x, p.y]
  }

  draw()
  // the one load moment: links draw themselves in order (CSS skips it under reduced motion)
  requestAnimationFrame(() => svg.classList.add('ready'))
}

function place(v) {
  v.g.setAttribute('transform', `translate(${v.x} ${v.y})`)
}

// where the line from a variable's centre towards (px, py) leaves its box, plus a small gap
function exit(v, px, py) {
  const dx = px - v.x
  const dy = py - v.y
  const len = Math.hypot(dx, dy) || 1
  const t = Math.min(v.hw / Math.abs(dx || 1e-6), v.hh / Math.abs(dy || 1e-6))
  return [v.x + dx * t + (dx / len) * GAP, v.y + dy * t + (dy / len) * GAP]
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const rubber = (n, lo, hi) => (n < lo ? lo - (lo - n) * ELASTIC : n > hi ? hi + (n - hi) * ELASTIC : n)
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')

// slightly under-damped spring towards (tx, ty); the frame id lives on v.raf so a new drag can catch it
function spring(v, tx, ty, onFrame) {
  const k = 260 // stiffness
  const c = 2 * Math.sqrt(k) * 0.85 // damping, a touch under critical: a hint of settle, no wobble
  let vx = 0
  let vy = 0
  let last = performance.now()
  const step = (now) => {
    const dt = Math.min((now - last) / 1000, 1 / 30)
    last = now
    vx += (-k * (v.x - tx) - c * vx) * dt
    vy += (-k * (v.y - ty) - c * vy) * dt
    v.x += vx * dt
    v.y += vy * dt
    const done = Math.abs(v.x - tx) < 0.2 && Math.abs(v.y - ty) < 0.2 && Math.hypot(vx, vy) < 2
    if (done) {
      v.x = tx
      v.y = ty
    }
    onFrame()
    if (!done) v.raf = requestAnimationFrame(step)
  }
  v.raf = requestAnimationFrame(step)
}
