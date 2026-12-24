import '@fontsource-variable/ibm-plex-sans'
import '@fontsource-variable/jetbrains-mono'
import './style.css'
import { awards, books, education, experience, experienceGroups, items, modelCredit, privacyNote, profile, skills } from './content.js'
import { createLoop } from './loop.js'
import { countEntry, loadAnalytics } from './analytics.js'

const body = document.body
const entriesEl = document.getElementById('entries')
const tagsEl = document.querySelector('.tags')
const indexBtn = document.getElementById('index-toggle')
const indexMenu = document.getElementById('index-menu')
const statusEl = document.getElementById('status')
const byId = Object.fromEntries(items.map((i) => [i.id, i]))

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const paras = (list) => list.map((p) => `<p class="text">${esc(p)}</p>`).join('')

/* ---- entries: every item's details, in the page ---- */

function jobHTML(e) {
  return `<article class="job">
    <p class="job-dates">${esc(e.dates)}</p>
    <div>
      <h4 class="job-title">${esc(e.role)}, <span class="job-org">${esc(e.org)}</span></h4>
      <p class="job-place">${esc(e.place)}</p>
      ${e.points.length ? `<ul class="job-points">${e.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
    </div>
  </article>`
}

function extras(item) {
  let html = ''
  if (item.stack) html += `<p class="stack"><span class="label">Built with</span> ${item.stack.map(esc).join(', ')}</p>`
  if (item.list) {
    html += `<ul class="rows">${item.list.map((r) => `<li><span>${esc(r.brand)}</span><strong>${esc(r.name)}</strong></li>`).join('')}</ul>`
  }
  if (item.links) {
    html += `<ul class="rows">${item.links.map((l) => `<li><a href="${esc(l.href)}" target="_blank" rel="noreferrer">${esc(l.label)}</a></li>`).join('')}</ul>`
  }
  if (item.experienceId) {
    const job = experience.find((e) => e.id === item.experienceId)
    if (job?.points.length) html += `<ul class="job-points">${job.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`
  }
  if (item.id === 'thesis') html += document.getElementById('loop-template').innerHTML
  if (item.id === 'henry') {
    html += `<h3 class="h3">Get in touch</h3>
      <ul class="rows">${profile.links
        .map((l) => `<li><span>${esc(l.label)}</span><a href="${esc(l.href)}" target="_blank" rel="noreferrer">${esc(l.text)}</a></li>`)
        .join('')}</ul>
      <p class="note">${esc(privacyNote)}</p>
      <p class="note">${esc(modelCredit)}</p>
      <h3 class="h3">Books I have read</h3>
      <ul class="rows">${books.map((b) => `<li><strong>${esc(b.title)}</strong><span>${esc(b.author)}</span></li>`).join('')}</ul>`
  }
  if (item.id === 'work') {
    for (const group of experienceGroups) {
      const jobs = experience.filter((e) => e.kind === group.kind)
      if (jobs.length) html += `<h3 class="h3">${esc(group.label)}</h3>${jobs.map(jobHTML).join('')}`
    }
    html += `<h3 class="h3">Education</h3>${education
      .map(
        (e) => `<article class="job"><p class="job-dates">${esc(e.dates)}</p><div><h4 class="job-title">${esc(e.title)}</h4>
        <ul class="job-points">${e.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div></article>`,
      )
      .join('')}
      <h3 class="h3">Honours and awards</h3>${awards
        .map(
          (a) => `<article class="job"><p class="job-dates">${esc(a.date)}</p><div><h4 class="job-title">${esc(a.title)}</h4>
          <p class="job-place">${esc(a.issuer)}</p></div></article>`,
        )
        .join('')}
      <h3 class="h3">Skills</h3>
      <ul class="rows">${skills.map((s) => `<li><span>${esc(s.label)}</span><strong>${esc(s.text)}</strong></li>`).join('')}</ul>`
  }
  return html
}

for (const item of items) {
  const art = document.createElement('article')
  art.className = 'entry'
  art.id = `entry-${item.id}`
  art.dataset.id = item.id
  art.setAttribute('aria-labelledby', `title-${item.id}`)
  art.innerHTML = `
    <p class="entry-tag">${esc(item.tag)}</p>
    <h2 class="h2" id="title-${item.id}" tabindex="-1">${esc(item.title)}</h2>
    ${paras(item.body)}
    ${extras(item)}`
  entriesEl.append(art)
}

/* ---- index menu and call-out labels ---- */

indexMenu.querySelector('ul').innerHTML = items
  .map((i) => `<li><a href="#/${i.id}" data-id="${i.id}"><strong>${esc(i.title)}</strong><span>${esc(i.tag)}</span></a></li>`)
  .join('')

const tags = items.map((item) => {
  const b = document.createElement('button')
  b.type = 'button'
  // projects (and Henry) are the primary call-outs; interests are quieter
  const major = item.kind !== 'hobby' || item.id === 'printer'
  b.className = `tag tag-${item.kind} ${major ? 'tag-major' : 'tag-minor'}`
  b.dataset.id = item.id
  b.innerHTML = `<span class="tag-text">${esc(item.kind === 'about' ? item.tag : item.title)}</span><span class="tag-line" aria-hidden="true"></span>`
  b.setAttribute('aria-label', `${item.title}: ${item.tag}`)
  tagsEl.append(b)
  return b
})
const tagById = Object.fromEntries(tags.map((t) => [t.dataset.id, t]))

function setIndex(open) {
  indexMenu.hidden = !open
  indexBtn.setAttribute('aria-expanded', String(open))
  if (open) indexMenu.querySelector('a')?.focus()
}
indexBtn.addEventListener('click', () => setIndex(indexMenu.hidden))
indexMenu.addEventListener('click', (e) => {
  if (e.target.closest('a')) setIndex(false)
})

/* ---- view angles: the home button and the views menu (the cube is the world's) ---- */

const VIEWS = [
  ['home', 'Home'],
  ['top', 'Top'],
  ['front', 'Front'],
  ['right', 'Right'],
  ['back', 'Back'],
  ['left', 'Left'],
  ['front-right', 'Front right'],
  ['back-right', 'Back right'],
  ['back-left', 'Back left'],
  ['front-left', 'Front left'],
]
const viewsBtn = document.getElementById('views-toggle')
const viewsMenu = document.getElementById('views-menu')
viewsMenu.innerHTML = VIEWS.map(([id, label]) => `<li><button type="button" data-view="${id}" aria-label="${label} view">${label}</button></li>`).join('')
function setViews(open) {
  viewsMenu.hidden = !open
  viewsBtn.setAttribute('aria-expanded', String(open))
  if (open) viewsMenu.querySelector('button')?.focus()
}
viewsBtn.addEventListener('click', () => setViews(viewsMenu.hidden))
viewsMenu.addEventListener('click', (e) => {
  const b = e.target.closest('[data-view]')
  if (!b) return
  world?.view(b.dataset.view)
  announce(`${b.textContent} view`)
  setViews(false)
  viewsBtn.focus()
})
document.getElementById('view-home').addEventListener('click', () => {
  world?.view('home')
  announce('Home view')
})
document.addEventListener('pointerdown', (e) => {
  if (!viewsMenu.hidden && !e.target.closest('.view-tools')) setViews(false)
})

/* ---- state: which entry is open ---- */

let world = null
let current = null
let opener = null
let pushedFromOverview = false

// the tab title names the open entry, so shared links and history read apart
const baseTitle = document.title
function setTitle(id) {
  document.title = id && byId[id] ? `${byId[id].title} – Henry Lin` : baseTitle
  if (id && byId[id]) countEntry(id)
}

function announce(text) {
  statusEl.textContent = ''
  requestAnimationFrame(() => (statusEl.textContent = text))
}

const loops = new Set()
function open(id) {
  const item = byId[id]
  if (!item) return close()
  const wasOpen = !!current
  current = id
  body.dataset.open = id
  entriesEl.querySelectorAll('.entry').forEach((e) => e.classList.toggle('current', e.dataset.id === id))
  entriesEl.scrollTop = 0
  if (!wasOpen) opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
  tags.forEach((t) => t.classList.toggle('on', t.dataset.id === id))
  world?.focus(id)
  setTitle(id)
  announce(`Showing ${item.title}`)
  requestAnimationFrame(() => {
    document.getElementById(`title-${id}`)?.focus({ preventScroll: true })
    // the thesis diagram measures its labels, so build it once it is visible
    const svg = document.querySelector(`#entry-${id} .loop svg`)
    if (svg && !loops.has(svg)) {
      loops.add(svg)
      document.fonts.load('500 15px "JetBrains Mono Variable"').catch(() => {}).then(() => createLoop(svg))
    }
  })
}

function close() {
  if (!current) return
  current = null
  delete body.dataset.open
  tags.forEach((t) => t.classList.remove('on'))
  world?.overview()
  setTitle(null)
  announce('Showing the whole workshop')
  const back = opener && document.contains(opener) ? opener : null
  opener = null
  back?.focus({ preventScroll: true })
}

function route() {
  const id = location.hash.startsWith('#/') ? location.hash.slice(2) : ''
  if (body.dataset.mode === 'list') {
    // no 3D: the hash scrolls to the entry, and focus moves to its heading
    // (without a second scroll) so tabbing continues from here
    setTitle(id)
    const entry = id && document.getElementById(`entry-${id}`)
    if (entry) {
      entry.scrollIntoView()
      document.getElementById(`title-${id}`)?.focus({ preventScroll: true })
    }
    return
  }
  if (id && byId[id]) open(id)
  else close()
}
window.addEventListener('hashchange', route)

function go(id) {
  if (!id) {
    // back to the overview: undo our own history entry if we made one
    if (pushedFromOverview) history.back()
    else {
      history.replaceState(null, '', location.pathname + location.search)
      route()
    }
    pushedFromOverview = false
    return
  }
  if (!current) pushedFromOverview = true
  location.hash = `/${id}`
}

// idle labels: with no input for IDLE_MS the call-outs fade (body.labels-idle,
// CSS), and any input brings them straight back. Opacity only, so they stay in
// the accessibility tree and focusable. The open item's label, a hovered one and
// one with keyboard focus stay up (CSS), and a drag, pinch or fly-to counts as
// busy. On touch, a tap on the canvas while they're faded only wakes them. They
// show for IDLE_MS after the intro, then fade; list mode never fades.
const IDLE_MS = 4000
let idleArmed = false
let idle = false
let lastInput = 0
let swallowTap = false
const takeSwallowed = () => {
  const s = swallowTap
  swallowTap = false
  return s
}
const setIdle = (on) => {
  idle = on
  body.classList.toggle('labels-idle', on)
}
const onInput = (e) => {
  if (e.type === 'pointerdown') swallowTap = idle && !labelsOff() && e.pointerType !== 'mouse' && e.target.id === 'world'
  lastInput = performance.now()
  if (idle) setIdle(false)
}
for (const type of ['pointerdown', 'pointermove', 'wheel', 'touchstart', 'keydown'])
  window.addEventListener(type, onInput, { capture: true, passive: true })
function armIdle() {
  if (idleArmed) return
  idleArmed = true
  lastInput = performance.now()
  setInterval(() => {
    if (idle || body.dataset.mode !== 'world') return
    if (world?.busy()) lastInput = performance.now()
    else if (performance.now() - lastInput >= IDLE_MS) setIdle(true)
  }, 200)
}

// the Labels switch in the HUD: off sets body.labels-off (CSS hides every
// call-out). The inline script in index.html applies a saved 'off' before the
// first paint; this keeps aria-pressed and localStorage in step. While off the
// idle fade has nothing to show and a tap is never swallowed (onInput).
const labelsBtn = document.getElementById('labels-toggle')
const labelsOff = () => body.classList.contains('labels-off')
// its name stays "Labels" (aria-pressed carries the state); the tooltip says
// what a click will do
const syncLabelsBtn = (off) => {
  labelsBtn.setAttribute('aria-pressed', String(!off))
  labelsBtn.title = off ? 'Show labels' : 'Hide labels'
}
syncLabelsBtn(labelsOff())
labelsBtn.addEventListener('click', () => {
  const off = !labelsOff()
  body.classList.toggle('labels-off', off)
  syncLabelsBtn(off)
  try {
    if (off) localStorage.setItem('labels', 'off')
    else localStorage.removeItem('labels')
  } catch {}
  announce(off ? 'Labels hidden' : 'Labels shown')
})

tagsEl.addEventListener('click', (e) => {
  const t = e.target.closest('.tag')
  if (t) go(t.dataset.id)
})
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go="overview"]')
  if (!g) return
  e.preventDefault()
  go(null)
})
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return
  if (!indexMenu.hidden) {
    setIndex(false)
    indexBtn.focus()
  } else if (!viewsMenu.hidden) {
    setViews(false)
    viewsBtn.focus()
  } else if (current) go(null)
})

// hovering a label lights its object, and the other way round. With a mouse the
// labels are hidden until their object (or the label) is hovered: .show fades one
// in, and moving off lets it go after a short grace, so the pointer can cross from
// the object to its label and click it (CSS: the hover block in style.css).
let shown = null
let hideTimer = 0
const showTag = (id) => {
  clearTimeout(hideTimer)
  if (id) {
    shown = id
    tags.forEach((t) => t.classList.toggle('show', t.dataset.id === id))
  } else
    hideTimer = setTimeout(() => {
      shown = null
      tags.forEach((t) => t.classList.remove('show'))
    }, 150)
}
const hoverTag = (id) => {
  tags.forEach((t) => t.classList.toggle('hover', t.dataset.id === id))
  showTag(id)
}
tagsEl.addEventListener('pointerover', (e) => world?.setHovered(e.target.closest('.tag')?.dataset.id ?? null))
tagsEl.addEventListener('pointerout', () => world?.setHovered(null))
tagsEl.addEventListener('focusin', (e) => world?.setHovered(e.target.closest('.tag')?.dataset.id ?? null))
tagsEl.addEventListener('focusout', () => world?.setHovered(null))

if (matchMedia('(pointer: coarse)').matches) {
  document.querySelector('.hint').textContent = 'Drag to look around. Tap anything to zoom in.'
}

/* ---- the world (three.js is loaded after the page itself is usable) ---- */

const HUD = 60
function viewArea(kind) {
  const W = innerWidth
  const H = innerHeight
  if (kind === 'overview') {
    // room for the labels' chips round the edges (they hang above and beside objects)
    const padX = W < 760 ? 16 : 72
    const a = { x: padX, y: HUD + 46, w: W - padX * 2, h: H - HUD - 46 - 36 }
    // while the intro card shows, keep the world clear of it: start right of most of it
    const card = document.getElementById('intro')
    if (W >= 760 && card && body.dataset.intro !== 'off') {
      const r = card.getBoundingClientRect()
      if (r.width && W > H) {
        // landscape: the card sits bottom-left, so shift the world right of most of it
        const cut = Math.max(0, r.right - a.x) * 0.7
        a.x += cut
        a.w -= cut
      } else if (r.width) {
        // portrait: the card sits below, so keep the world above it
        a.h = Math.max(a.h * 0.5, r.top - 16 - a.y)
      }
    }
    return a
  }
  if (W < 760) {
    const sheet = entriesEl.offsetHeight || H * 0.56
    return { x: 0, y: HUD, w: W, h: Math.max(120, H - sheet - HUD) }
  }
  const panel = entriesEl.offsetWidth + 32
  return { x: 0, y: HUD, w: W - panel, h: H - HUD }
}

// a bug turret's tally, up while the pointer is on it (world.js, labels.tally): a
// call-out like the others, but only text. It isn't in the accessibility tree: it
// is a flourish, and nothing there can be opened.
const tally = document.createElement('div')
tally.className = 'tally'
tally.setAttribute('aria-hidden', 'true')
tally.innerHTML = '<span class="tag-line"></span><span class="tag-text"></span>'
tagsEl.append(tally)
let tallied = -1
function placeTally(l) {
  if (tally._on !== !!l) tally.classList.toggle('show', (tally._on = !!l))
  if (!l) return
  if (l.n !== tallied) {
    tallied = l.n
    tally.lastChild.textContent = `${l.n} bug${l.n === 1 ? '' : 's'} fixed`
    sizes.delete(tally)
  }
  tally.style.transform = `translate3d(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px, 0)`
  // inside the screen (8 px in) and below the HUD, as the other chips
  const c = chipSize(tally)
  const half = c.w / 2
  const shift = Math.max(8 - (l.x - half), Math.min(0, innerWidth - 8 - (l.x + half)))
  set(tally, shift, Math.min(c.lift, Math.max(0, hudBottom() + 8 - (l.y - c.lift - c.h))), 0)
}

let zoomed = null
function placeTags(labels) {
  placeTally(labels.tally)
  // zoomed in past the overview: the quieter labels come back on phones
  const z = labels.zoom > 1.4
  if (z !== zoomed) {
    zoomed = z
    if (z) tagsEl.dataset.zoomed = ''
    else delete tagsEl.dataset.zoomed
  }
  const W = innerWidth
  const top = hudBottom() + 8
  // which chips are on show together: on touch all the projects' (and the
  // interests' once zoomed in); with a mouse only the hovered one, so no clashes
  const touch = !hoverMq.matches
  const boxes = []
  for (const l of labels) {
    const t = tagById[l.id]
    if (!t) continue
    t.style.transform = `translate3d(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px, 0)`
    // keep the chip inside the screen (8 px in) and below the HUD; the leader
    // stays on the object. Only while the object itself is on screen.
    const c = chipSize(t)
    let shift = 0
    let drop = 0
    if (l.x >= 0 && l.x <= W) {
      const half = c.w / 2
      if (l.x - half < 8) shift = 8 - (l.x - half)
      else if (l.x + half > W - 8) shift = W - 8 - (l.x + half)
      const chipTop = l.y - c.lift - c.h
      if (chipTop < top) drop = Math.min(c.lift, top - chipTop)
    }
    // an object off screen hides its chip (no clipped sliver at the edge), and so
    // does a chip that would sit under the view tools; it stays in the tab order,
    // and focus shows it
    const bottom = l.y - c.lift + drop
    const x0 = l.x + shift - c.w / 2
    const tb = toolsBox()
    const under = tb && x0 < tb.x1 && x0 + c.w > tb.x0 && bottom - c.h < tb.y1 && bottom > tb.y0
    const off = l.x < 0 || l.x > W || l.y < 0 || l.y > innerHeight || under
    if (t._off !== off) t.classList.toggle('tag-off', (t._off = off))
    const shown = !off && touch && (!t.classList.contains('tag-minor') || z)
    if (shown) {
      boxes.push({ t, shift, drop, raise: 0, x0, x1: x0 + c.w, y0: bottom - c.h, y1: bottom })
    } else set(t, shift, drop, 0)
  }
  // a chip slid in from the edge can land on another: lift it, leader and all,
  // until it clears (a few passes; never above the HUD line)
  for (const b of boxes) {
    if (!b.shift) continue
    for (let pass = 0; pass < 4; pass++) {
      const hit = boxes.find((o) => o !== b && o.x0 < b.x1 + 4 && o.x1 > b.x0 - 4 && o.y0 < b.y1 + 4 && o.y1 > b.y0 - 4)
      if (!hit) break
      const up = b.y1 - (hit.y0 - 4)
      if (b.y0 - up < top) break
      b.raise += up
      b.y0 -= up
      b.y1 -= up
    }
  }
  for (const b of boxes) set(b.t, b.shift, b.drop, b.raise)
}
function set(t, shift, drop, raise) {
  if (t._shift !== shift) t.style.setProperty('--shift', `${(t._shift = shift).toFixed(1)}px`)
  if (t._drop !== drop) t.style.setProperty('--drop', `${(t._drop = drop).toFixed(1)}px`)
  if (t._raise !== raise) t.style.setProperty('--raise', `${(t._raise = raise).toFixed(1)}px`)
}
const hoverMq = matchMedia('(hover: hover) and (pointer: fine)')
// each chip's size and lift, and the HUD's bottom edge: read once, again on resize
// and when the fonts load (never in the per-frame pass)
let sizes = new Map()
let hudB = null
const hudEl = document.querySelector('.hud')
function chipSize(t) {
  let c = sizes.get(t)
  if (!c) {
    const x = t.querySelector('.tag-text')
    c = { w: x.offsetWidth, h: x.offsetHeight, lift: parseFloat(getComputedStyle(t).getPropertyValue('--lift')) || 22 } // as the CSS, without --raise
    sizes.set(t, c)
  }
  return c
}
function hudBottom() {
  if (hudB === null) hudB = hudEl ? hudEl.getBoundingClientRect().bottom : 60
  return hudB
}
// the view tools' box (the cube and its buttons; not the menu), or null when
// they're hidden: read once, again on resize and when they show or hide
const toolsEls = [document.getElementById('view-cube'), document.querySelector('.view-row')]
let toolsB
function toolsBox() {
  if (toolsB === undefined) {
    const rs = toolsEls.map((e) => e?.getBoundingClientRect()).filter((r) => r && r.width && r.height)
    toolsB = rs.length ? { x0: Math.min(...rs.map((r) => r.left)) - 4, x1: Math.max(...rs.map((r) => r.right)) + 4, y0: Math.min(...rs.map((r) => r.top)) - 4, y1: Math.max(...rs.map((r) => r.bottom)) + 4 } : null
  }
  return toolsB
}
const remeasure = () => {
  sizes = new Map()
  hudB = null
  toolsB = undefined
}
new ResizeObserver(() => (toolsB = undefined)).observe(document.getElementById('view-tools'))
addEventListener('resize', remeasure)
document.fonts?.ready.then(remeasure)

function webgl() {
  try {
    const c = document.createElement('canvas')
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'))
  } catch {
    return false
  }
}

function listMode(err) {
  if (err) console.error('3D workshop failed to start, showing the list instead.', err)
  body.dataset.mode = 'list'
  document.getElementById('world')?.remove()
  for (const svg of document.querySelectorAll('.entry .loop svg')) {
    loops.add(svg)
    document.fonts.load('500 15px "JetBrains Mono Variable"').catch(() => {}).then(() => createLoop(svg))
  }
  route()
}

async function start() {
  await Promise.all([
    document.fonts.load('600 26px "IBM Plex Sans Variable"'),
    document.fonts.load('500 34px "JetBrains Mono Variable"'),
  ]).catch(() => {})
  const { createWorld } = await import('./world/world.js')
  tagsEl.dataset.pending = ''
  const canvas = document.getElementById('world')
  if (!canvas) return
  world = createWorld(canvas, {
    items,
    viewArea,
    cubeEl: document.getElementById('view-cube'),
    // a tap that only woke the faded labels opens nothing
    onSelect: (id) => !takeSwallowed() && go(id),
    onBackground: () => !takeSwallowed() && current && go(null),
    onHover: hoverTag,
    onFrame: placeTags,
    // labels wait until the world has finished building itself
    onReady: () => {
      delete tagsEl.dataset.pending
      armIdle()
    },
  })
  body.dataset.mode = 'world'
  // the intro card closing frees up the left of the screen: reframe the overview
  new MutationObserver(() => world?.refit()).observe(body, { attributes: true, attributeFilter: ['data-intro'] })
  if (import.meta.env.DEV) window.__world = world // for screenshots and checks in dev
  route()
}

if (webgl() && !new URLSearchParams(location.search).has('list')) start().catch(listMode)
else listMode()

loadAnalytics()
