// Panel extras that sit on top of main.js without touching it:
// - the first-visit intro card (the page's h1), shown over the overview
// - previous / next links at the foot of every entry, and the projects by name on the
//   entries with little to say
// It reads state only from the DOM (body[data-mode], body[data-open]) and the hash.
import { builds, items } from './content.js'
import { projectsHTML } from './entries.js'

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

// ?shot: a clean frame for the share image (no intro card, no hint)
if (new URLSearchParams(location.search).has('shot')) {
  body.dataset.intro = 'off'
  body.dataset.shot = ''
}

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
  if (how) how.textContent = 'Drag to look around, pinch to zoom, tap to open.'
}

/* ---- previous / next at the foot of each entry ---- */

const all = [...items, ...builds]
// the stations below the lab go round among themselves, so Next never leaves the room
// (this website's has a floor of its own, and no panel: story.js)
const ring = (id) => (builds.some((b) => b.id === id) ? builds.filter((b) => !b.story) : items).map((i) => i.id)
const beside = (id, by) => {
  const r = ring(id)
  return r[(r.indexOf(id) + by + r.length) % r.length]
}
const titles = Object.fromEntries(all.map((i) => [i.id, i.title]))

for (const art of document.querySelectorAll('#entries .entry')) {
  const item = all.find((i) => i.id === art.dataset.id)
  if (!item) continue
  const prev = beside(item.id, -1)
  const next = beside(item.id, 1)
  const foot = document.createElement('div')
  foot.className = 'entry-foot'
  // an interest (and Boeing, title and dates only) is a line or two: its foot leads on to
  // the projects, in the same list as the intro card's
  if (item.kind === 'hobby' || item.id === 'boeing') {
    const more = document.createElement('nav')
    more.className = 'more'
    more.setAttribute('aria-label', 'Projects')
    more.innerHTML = `<p class="label">More to look at</p><ul class="intro-work">${projectsHTML()}</ul>`
    foot.append(more)
  }
  const nav = document.createElement('nav')
  nav.className = 'pager'
  nav.setAttribute('aria-label', 'More from the workshop')
  nav.innerHTML = `
    <a class="pager-link" href="#/${prev}" data-step><span class="pager-dir">Previous</span><span class="pager-title">${titles[prev]}</span></a>
    <a class="pager-link pager-next" href="#/${next}" data-step><span class="pager-dir">Next</span><span class="pager-title">${titles[next]}</span></a>`
  foot.append(nav)
  art.append(foot)
}

// Stepping between entries replaces the hash instead of pushing, so "Back to the
// workshop" (which undoes one history entry) still lands on the overview.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-step], .more a')
  if (!a || body.dataset.mode !== 'world' || e.metaKey || e.ctrlKey || e.shiftKey) return
  e.preventDefault()
  location.replace(a.getAttribute('href'))
})

// [ and ] step through entries while one is open
document.addEventListener('keydown', (e) => {
  if (!body.dataset.open || body.dataset.mode !== 'world') return
  if (e.target.closest?.('input, textarea, [contenteditable]')) return
  if (e.key !== '[' && e.key !== ']') return
  if (!titles[body.dataset.open]) return
  location.replace(`#/${beside(body.dataset.open, e.key === ']' ? 1 : -1)}`)
})

/* ---- phones: drag the bottom sheet down by its bar to close it ---- */

const sheet = document.getElementById('entries')
const bar = sheet?.querySelector('.panel-bar')
const closeBtn = sheet?.querySelector('.panel-close')
const phone = matchMedia('(max-width: 759px)')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')

if (bar) {
  const grip = document.createElement('span')
  grip.className = 'sheet-grip'
  grip.setAttribute('aria-hidden', 'true')
  bar.prepend(grip)
}

let drag = null
bar?.addEventListener('pointerdown', (e) => {
  if (!phone.matches || body.dataset.mode !== 'world' || !body.dataset.open) return
  if (e.target.closest('button, a')) return // the Back button is still a plain tap
  drag = { y: e.clientY, t: performance.now(), dy: 0, v: 0 }
  bar.setPointerCapture(e.pointerId)
  sheet.style.transition = 'none'
})
bar?.addEventListener('pointermove', (e) => {
  if (!drag) return
  const now = performance.now()
  const raw = e.clientY - drag.y
  // 1:1 downwards, heavy resistance upwards
  const dy = raw >= 0 ? raw : raw / 6
  drag.v = (dy - drag.dy) / Math.max(1, now - drag.t)
  drag.dy = dy
  drag.t = now
  sheet.style.transform = `translateY(${dy}px)`
})
function release() {
  if (!drag) return
  const { dy, v } = drag
  drag = null
  sheet.style.transition = ''
  if (dy > sheet.offsetHeight * 0.25 || (v > 0.6 && dy > 20)) {
    // let the sheet carry on down while it fades, then hand back to the stylesheet
    sheet.style.transform = `translateY(${reduce.matches ? 0 : dy + 40}px)`
    closeBtn?.click()
    setTimeout(() => (sheet.style.transform = ''), 260)
  } else {
    sheet.style.transform = ''
  }
}
bar?.addEventListener('pointerup', release)
bar?.addEventListener('pointercancel', release)
