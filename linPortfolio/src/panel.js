// Panel extras that sit on top of main.js without touching it:
// - the first-visit intro card (the page's h1), shown over the overview
// - previous / next links at the foot of every entry
// It reads state only from the DOM (body[data-mode], body[data-open]) and the hash.
import { items } from './content.js'

const body = document.body
const STORE = 'intro-hidden'

/* ---- intro card ---- */

const intro = document.getElementById('intro')
const hideBtn = intro?.querySelector('.intro-hide')

function hideIntro() {
  body.dataset.intro = 'off'
  try {
    sessionStorage.setItem(STORE, '1')
  } catch {}
  // keep focus somewhere sensible when the button that had it disappears
  if (intro?.contains(document.activeElement)) document.querySelector('.hud-name')?.focus()
}
try {
  if (sessionStorage.getItem(STORE)) body.dataset.intro = 'off'
} catch {}
hideBtn?.addEventListener('click', hideIntro)

// Once someone starts exploring (a real drag on the world), the card gets out of the way.
let down = null
const canvas = document.getElementById('world')
canvas?.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }))
canvas?.addEventListener('pointermove', (e) => {
  if (!down || body.dataset.intro === 'off') return
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 24) {
    down = null
    hideIntro()
  }
})
addEventListener('pointerup', () => (down = null))

if (matchMedia('(pointer: coarse)').matches) {
  const how = intro?.querySelector('.intro-how')
  if (how) how.textContent = 'Drag to look around, pinch to zoom, tap anything to see more.'
}

/* ---- previous / next at the foot of each entry ---- */

const order = items.map((i) => i.id)
const titles = Object.fromEntries(items.map((i) => [i.id, i.title]))

for (const art of document.querySelectorAll('#entries .entry')) {
  const i = order.indexOf(art.dataset.id)
  if (i < 0) continue
  const prev = order[(i - 1 + order.length) % order.length]
  const next = order[(i + 1) % order.length]
  const nav = document.createElement('nav')
  nav.className = 'pager'
  nav.setAttribute('aria-label', 'More from the workshop')
  nav.innerHTML = `
    <a class="pager-link" href="#/${prev}" data-step><span class="pager-dir">Previous</span><span class="pager-title">${titles[prev]}</span></a>
    <a class="pager-link pager-next" href="#/${next}" data-step><span class="pager-dir">Next</span><span class="pager-title">${titles[next]}</span></a>`
  art.append(nav)
}

// Stepping between entries replaces the hash instead of pushing, so "Back to the
// workshop" (which undoes one history entry) still lands on the overview.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-step]')
  if (!a || body.dataset.mode !== 'world' || e.metaKey || e.ctrlKey || e.shiftKey) return
  e.preventDefault()
  location.replace(a.getAttribute('href'))
})

// [ and ] step through entries while one is open
document.addEventListener('keydown', (e) => {
  if (!body.dataset.open || body.dataset.mode !== 'world') return
  if (e.target.closest?.('input, textarea, [contenteditable]')) return
  if (e.key !== '[' && e.key !== ']') return
  const i = order.indexOf(body.dataset.open)
  if (i < 0) return
  const id = order[(i + (e.key === ']' ? 1 : -1) + order.length) % order.length]
  location.replace(`#/${id}`)
})
