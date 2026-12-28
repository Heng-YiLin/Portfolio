import '@fontsource-variable/ibm-plex-sans'
import '@fontsource-variable/jetbrains-mono'
import './style.css'
import { awards, books, builds, doors, education, experience, items, skills } from './content.js'
import { esc } from './entries.js'
import { createLoop } from './loop.js'
import { countEntry, loadAnalytics } from './analytics.js'
import { createLoader } from './loader.js'
import { createStory } from './story.js'

const body = document.body
const entriesEl = document.getElementById('entries')
const tagsEl = document.querySelector('.tags')
const indexBtn = document.getElementById('index-toggle')
const indexMenu = document.getElementById('index-menu')
const statusEl = document.getElementById('status')
// a call-out over each machine in the basements, named after its step
const stepTags = builds.flatMap((b) => b.steps.map((s, k) => ({ id: `${b.id}:${k}`, kind: 'step', title: s.name, tag: `Step ${k + 1} of ${b.steps.length}`, floor: b.id })))
const byId = Object.fromEntries([...items, ...builds, ...doors].map((i) => [i.id, i]))
const kindOf = (id) => byId[id]?.kind ?? 'step'

/* ---- index menu and call-out labels ---- */

indexMenu.querySelector('.index-items').innerHTML = [...items, ...builds]
  .map((i) => `<li><a href="#/${i.id}" data-id="${i.id}"><strong>${esc(i.title)}</strong><span>${esc(i.tag)}</span></a></li>`)
  .join('')

const tags = [...items, ...doors, ...stepTags].map((item) => {
  const b = document.createElement('button')
  b.type = 'button'
  // projects (and Henry) are the primary call-outs; interests are quieter
  const major = item.kind !== 'hobby'
  b.className = `tag tag-${item.kind} ${major ? 'tag-major' : 'tag-minor'}`
  b.dataset.id = item.id
  b.dataset.level = item.floor ?? 'lab'
  b.hidden = !!item.floor // each level shows only its own (setLevel)
  b.innerHTML = `<span class="tag-text">${esc(item.label ?? item.title)}</span><span class="tag-line" aria-hidden="true"></span>`
  b.setAttribute('aria-label', `${item.title}: ${item.tag}`)
  tagsEl.append(b)
  return b
})
const tagById = Object.fromEntries(tags.map((t) => [t.dataset.id, t]))

function setIndex(open) {
  indexMenu.hidden = !open
  indexBtn.setAttribute('aria-expanded', String(open))
  if (!open) return
  findEl.value = ''
  find()
  // no keyboard popping up over the list on a touch screen: tap the box for that
  if (matchMedia('(pointer: coarse)').matches) indexMenu.querySelector('a')?.focus()
  else findEl.focus()
}
indexBtn.addEventListener('click', () => setIndex(indexMenu.hidden))
indexMenu.addEventListener('click', (e) => {
  if (e.target.closest('a')) setIndex(false)
})

// The Index is also a search (Ctrl/Cmd K): it filters the items by title, copy and
// what they were built with, and offers the site's few settings. Every word typed
// must start a word in the item. A match on a tool says so under the title.
const findEl = document.getElementById('index-find')
const noneEl = indexMenu.querySelector('.index-none')
const plain = (s) => ` ${s.toLowerCase().replace(/[^a-z0-9+#]+/g, ' ')} `
const indexRows = [...indexMenu.querySelectorAll('.index-items li')].map((li, k) => {
  const i = [...items, ...builds][k]
  const jobs = i.id === 'work' ? [...experience, ...education, ...awards] : experience.filter((e) => e.id === i.experienceId)
  const tools = [...(i.stack ?? []), ...(i.id === 'work' ? skills.flatMap((s) => s.text.split(', ')) : [])]
  const more = [
    ...jobs.flatMap((e) => [e.role, e.org, e.title, e.issuer, ...(e.points ?? [])]),
    ...(i.steps ?? []).flatMap((r) => [r.name, r.text, r.why]),
    ...(i.list ?? []).flatMap((r) => [r.brand, r.name]),
    ...(i.id === 'work' ? ['volunteering'] : []),
    ...(i.id === 'henry' ? ['contact email linkedin github books', ...books.flatMap((b) => [b.title, b.author])] : []),
  ]
  // title matches come first, then the things themselves, then the pages about me:
  // "python" should lead to the project, not to the list of skills
  const rank = i.kind === 'about' ? 0 : 1
  return { li, rank, sub: li.querySelector('span'), tag: i.tag, tools, title: plain(i.title), text: plain([i.title, i.tag, ...i.body, ...(i.points ?? []), ...tools, ...more].filter(Boolean).join(' ')) }
})
const ACTIONS = [
  { label: () => (isNight() ? 'Switch to day' : 'Switch to night'), words: 'dark mode light theme day night lights', run: () => themeBtn.click() },
  { label: () => (labelsOff() ? 'Show labels' : 'Hide labels'), words: 'labels names show hide', run: () => labelsBtn.click() },
  { label: () => (isBelow() ? 'Back to the lab' : 'Below the lab'), words: 'below under basement downstairs backend back end hosting server deploy up lab', run: () => go(isBelow() ? null : 'below') },
  { label: () => 'Home view', words: 'home view reset camera overview', run: () => (go(null), world?.view('home')) },
  { label: () => 'Read it as a page', words: 'list page text plain read accessible', run: () => (location.href = '?list') },
]
const actionsEl = indexMenu.querySelector('.index-actions')
actionsEl.innerHTML = ACTIONS.map(() => '<li><button type="button"></button></li>').join('')
const actionRows = [...actionsEl.children].map((li, k) => ({ li, a: ACTIONS[k], btn: li.firstElementChild }))
actionRows.forEach(({ a, btn }) =>
  btn.addEventListener('click', () => {
    setIndex(false)
    indexBtn.focus()
    a.run()
  }),
)
function find() {
  const words = plain(findEl.value).trim().split(' ').filter(Boolean)
  const has = (text) => words.every((w) => text.includes(` ${w}`))
  let n = 0
  for (const r of indexRows) {
    const hit = has(r.text)
    r.li.hidden = !hit
    if (hit) n++
    // the tools that match every word, or failing that any of them
    const by = (how) => r.tools.filter((t) => words[how]((w) => plain(t).includes(` ${w}`)))
    const tools = !words.length || has(r.title) ? [] : by('every').length ? by('every') : by('some')
    r.sub.textContent = tools.length ? `Uses ${tools.join(', ')}` : r.tag
  }
  const list = indexRows[0].li.parentElement
  for (const r of words.length ? [...indexRows].sort((a, b) => has(b.title) - has(a.title) || b.rank - a.rank) : indexRows) list.append(r.li)
  let m = 0
  for (const { li, a, btn } of actionRows) {
    btn.textContent = a.label()
    li.hidden = !has(plain(`${a.label()} ${a.words}`))
    if (!li.hidden) m++
  }
  noneEl.hidden = n + m > 0
  actionsEl.hidden = !m
  return n + m
}
findEl.addEventListener('input', () => {
  const n = find()
  announce(`${n} result${n === 1 ? '' : 's'}`)
})
const indexStops = () => [...indexMenu.querySelectorAll('li:not([hidden]) > a, li:not([hidden]) > button')]
indexMenu.addEventListener('keydown', (e) => {
  const stops = indexStops()
  const at = stops.indexOf(document.activeElement)
  if (e.key === 'Enter' && e.target === findEl) {
    e.preventDefault()
    if (findEl.value.trim() && !e.isComposing) stops[0]?.click()
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const to = at + (e.key === 'ArrowDown' ? 1 : -1)
    if (to < 0) findEl.focus()
    else stops[Math.min(to, stops.length - 1)]?.focus()
  }
})
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || body.dataset.mode === 'list') return
  e.preventDefault()
  setIndex(indexMenu.hidden)
  if (indexMenu.hidden) indexBtn.focus()
})
document.addEventListener('pointerdown', (e) => {
  if (!indexMenu.hidden && !e.target.closest('#index-menu, #index-toggle')) setIndex(false)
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
let pushedLevel // and the level it opened on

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
  setLevel('lab', true)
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

/* ---- the levels: the lab, and a basement for each project (#/how-…) ---- */

const levelsEl = document.getElementById('levels')
levelsEl.insertAdjacentHTML('beforeend', builds.map((b) => `<button type="button" data-to="${b.id}" aria-label="${esc(b.title)}">${esc(b.stop)}</button>`).join(''))
const levelBtns = [...levelsEl.querySelectorAll('button')]
const THUMB = 28 // the handle's height, as in style.css
const FLOORS = builds.map((b) => b.id)
const LEVELS = ['lab', ...FLOORS] // top to bottom, evenly spaced on the rail
const railAt = (to) => LEVELS.indexOf(to) / (LEVELS.length - 1)
// data-floor on the body: which basement this is, if any
const isBelow = () => !!body.dataset.floor
const levelNow = () => body.dataset.floor ?? 'lab'
let stepping = 0
// quiet: something else is about to be announced
function setLevel(to, quiet) {
  const from = levelNow()
  if (from === to) return
  if (to === 'lab') delete body.dataset.floor
  else {
    body.dataset.floor = to
    story.load(to)
  }
  for (const t of tags) t.hidden = t.dataset.level !== to
  sizes.clear() // a hidden chip measures nothing
  for (const b of levelBtns) {
    if (b.dataset.to === to) b.setAttribute('aria-current', 'true')
    else b.removeAttribute('aria-current')
  }
  cardB = undefined
  if (idle) setIdle(false) // the steps' names stay up
  // between two floors nothing lifts, so the handle glides there by itself
  if (from !== 'lab' && to !== 'lab') {
    clearTimeout(stepping)
    levelsEl.classList.add('gliding')
    stepping = setTimeout(() => levelsEl.classList.remove('gliding'), 450)
    setThumb(railAt(to))
  }
  world?.level(to)
  if (!quiet) announce('Showing the whole workshop')
}
const goLevel = (to) => {
  if (to !== levelNow()) go(to === 'lab' ? null : to)
}
const story = createStory(document.getElementById('story'), builds, {
  onStep: (i) => world?.step(i),
  announce,
  active: () => isBelow() && body.dataset.mode === 'world' && !current,
})
// the card's own links go through go(), so one Escape still leads back to the lab
document.getElementById('story').addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#/"]')
  if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return
  e.preventDefault()
  go(a.hash.slice(2))
})
// The levels rail: click a stop, scroll over it, or drag the handle, which carries
// the lab up and down with it; let go and it settles on the nearest level.
const setThumb = (p) => levelsEl.style.setProperty('--p', p.toFixed(4))
let scrub = null
let scrubbed = false // a drag just ended: the click that follows it isn't one
levelsEl.addEventListener('pointerdown', (e) => {
  if (e.button || !world) return
  world.preload()
  scrubbed = false
  const track = levelsEl.querySelector('.levels-rail').getBoundingClientRect()
  scrub = { id: e.pointerId, y: e.clientY, from: +levelsEl.style.getPropertyValue('--p') || 0, travel: track.height - THUMB, on: false, p: 0 }
})
addEventListener('pointermove', (e) => {
  if (scrub?.id !== e.pointerId) return
  const dy = e.clientY - scrub.y
  if (!scrub.on) {
    if (Math.abs(dy) < 5) return
    scrub.on = true
    levelsEl.setPointerCapture(e.pointerId)
    levelsEl.classList.add('dragging')
    if (!isBelow()) goLevel(FLOORS[0]) // from the lab: a basement has to be there to lift off
  }
  scrub.p = Math.min(1, Math.max(0, scrub.from + dy / scrub.travel))
  setThumb(scrub.p)
  world.scrub(Math.min(1, scrub.p / railAt(FLOORS[0])))
})
for (const type of ['pointerup', 'pointercancel'])
  addEventListener(type, (e) => {
    if (scrub?.id !== e.pointerId) return
    const { on, p } = scrub
    scrub = null
    if (!on) return
    scrubbed = true
    setTimeout(() => (scrubbed = false))
    levelsEl.classList.remove('dragging')
    world.scrub(null)
    const to = LEVELS[Math.round(p * (LEVELS.length - 1))]
    if (to === levelNow()) setThumb(railAt(to))
    goLevel(to)
  })
levelsEl.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (b && !scrubbed) goLevel(b.dataset.to)
})
// one level for each push of the wheel, not for each of its events
let railWheel = 0
levelsEl.addEventListener('wheel', (e) => {
  e.preventDefault()
  const now = performance.now()
  if (Math.abs(e.deltaY) < 4 || now - railWheel < 700) return
  const to = LEVELS[LEVELS.indexOf(levelNow()) + Math.sign(e.deltaY)]
  if (!to) return
  railWheel = now
  goLevel(to)
}, { passive: false })
levelsEl.addEventListener('keydown', (e) => {
  const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]
  const to = by && LEVELS[LEVELS.indexOf(levelNow()) + by]
  if (by) e.preventDefault()
  if (!to) return
  levelBtns.find((b) => b.dataset.to === to).focus()
  goLevel(to)
})
// fetch the room a moment before it's asked for
for (const type of ['pointerenter', 'focusin']) levelsEl.addEventListener(type, () => world?.preload())
// p: how far the lab has lifted off the room, 0 to 1; null once it's back down
let lastFloor = FLOORS[0] // the one being left, on the way back up
function placeLift(p, failed) {
  const riding = p !== null && p < 1
  if (!scrub?.on) setThumb((p ?? 0) * railAt(isBelow() ? levelNow() : lastFloor))
  if (isBelow()) lastFloor = levelNow()
  if (body.hasAttribute('data-riding') !== riding) body.toggleAttribute('data-riding', riding)
  if (failed) {
    go(null)
    announce('The basement could not be loaded. Try again in a moment.')
  }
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
  // 'below', the way down in the lab's floor: the first basement
  const floor = id === 'below' ? FLOORS[0] : id
  if (FLOORS.includes(floor)) {
    // a basement, not a panel
    close()
    setTitle(floor)
    setLevel(floor, true)
    announce(`${byId[floor].title}. ${byId[floor].story.join(' ')}`)
  } else if (byId[id]) open(id)
  else {
    if (isBelow()) setTitle(null)
    close()
    setLevel('lab')
  }
}
window.addEventListener('hashchange', route)

function go(id) {
  if (!id) {
    // back to the overview: undo our own history entry if we made one
    // (unless a link inside the panel has since crossed to the other level)
    if (pushedFromOverview && pushedLevel === isBelow()) history.back()
    else {
      history.replaceState(null, '', location.pathname + location.search)
      route()
    }
    pushedFromOverview = false
    return
  }
  // from one basement to another: in place, so closing it still goes back to the lab
  if (isBelow() && FLOORS.includes(id)) return location.replace(`#/${id}`)
  if (!current) {
    pushedFromOverview = !isBelow() // from a basement to a panel: closing it shows the lab
    pushedLevel = id === 'below' || FLOORS.includes(id)
  }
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
    // the room's few labels say what is there, so they stay
    if (world?.busy() || isBelow()) lastInput = performance.now()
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

// the night switch in the HUD: data-theme="night" on <html> swaps the colour
// tokens (style.css) and the world fades to night with its lamps on (night.js).
// The inline script in index.html applies a saved 'night' before the first paint.
const themeBtn = document.getElementById('theme-toggle')
const isNight = () => document.documentElement.dataset.theme === 'night'
const syncThemeBtn = () => {
  themeBtn.setAttribute('aria-pressed', String(isNight()))
  themeBtn.title = isNight() ? 'Switch to day' : 'Switch to night'
  document.querySelector('meta[name="theme-color"]').content = isNight() ? '#141c28' : '#e9e5d6'
}
syncThemeBtn()
themeBtn.addEventListener('click', () => {
  const on = !isNight()
  if (on) document.documentElement.dataset.theme = 'night'
  else delete document.documentElement.dataset.theme
  syncThemeBtn()
  world?.setNight(on)
  try {
    if (on) localStorage.setItem('theme', 'night')
    else localStorage.removeItem('theme')
  } catch {}
  announce(on ? 'Night' : 'Day')
})

// an object, a door, or a machine in a basement (its entry's id and its step)
const pickId = (id) => (kindOf(id) === 'step' ? story.go(+id.split(':')[1] + 1) : go(id))
tagsEl.addEventListener('click', (e) => {
  const t = e.target.closest('.tag')
  if (t) pickId(t.dataset.id)
})
// the labels cover a good part of a phone's screen, so a finger that lands on one can
// still drag or pinch the world: past a tap's worth of movement the canvas takes the
// pointer over, from where it went down
const onTag = new Map()
tagsEl.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' && e.target.closest('.tag')) onTag.set(e.pointerId, e)
})
tagsEl.addEventListener('pointermove', (e) => {
  const from = onTag.get(e.pointerId)
  if (!from || Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) <= 6) return
  onTag.delete(e.pointerId)
  const { pointerId, pointerType, isPrimary, clientX, clientY } = from
  document.getElementById('world')?.dispatchEvent(new PointerEvent('pointerdown', { pointerId, pointerType, isPrimary, clientX, clientY, buttons: 1 }))
})
for (const type of ['pointerup', 'pointercancel']) tagsEl.addEventListener(type, (e) => onTag.delete(e.pointerId))
// in the world the entries are hidden until one is open, so "skip to the projects"
// opens the Index, which lists them all
document.querySelector('.skip-link').addEventListener('click', (e) => {
  if (body.dataset.mode === 'list' || current) return
  e.preventDefault()
  setIndex(true)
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
  } else if (current || isBelow()) go(null)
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
  if (id === 'below') world?.preload()
  tags.forEach((t) => t.classList.toggle('hover', t.dataset.id === id))
  showTag(id)
}
tagsEl.addEventListener('pointerover', (e) => world?.setHovered(e.target.closest('.tag')?.dataset.id ?? null))
tagsEl.addEventListener('pointerout', () => world?.setHovered(null))
tagsEl.addEventListener('focusin', (e) => world?.setHovered(e.target.closest('.tag')?.dataset.id ?? null))
tagsEl.addEventListener('focusout', () => world?.setHovered(null))

// the intro card's projects do the same: pointing at one lights its machine
const workEl = document.querySelector('.intro-work')
const workId = (e) => e.target.closest('a')?.dataset.id ?? null
workEl.addEventListener('pointerover', (e) => e.pointerType === 'mouse' && world?.setHovered(workId(e)))
workEl.addEventListener('pointerout', (e) => e.pointerType === 'mouse' && world?.setHovered(null))
workEl.addEventListener('focusin', (e) => e.target.matches(':focus-visible') && world?.setHovered(workId(e)))
workEl.addEventListener('focusout', () => world?.setHovered(null))

if (matchMedia('(pointer: coarse)').matches) {
  document.querySelector('.hint').textContent = 'Drag to look around. Tap anything to zoom in.'
}

/* ---- the world (three.js is loaded after the page itself is usable) ---- */

const HUD = 60
function viewArea(kind) {
  const W = innerWidth
  const H = innerHeight
  const carded = body.dataset.intro !== 'off' && !isBelow() // the intro card is up
  if (isBelow()) {
    // beside the story's card, or above it on a phone, and clear of the rail
    const r = document.getElementById('story').getBoundingClientRect()
    const right = levelsEl.getBoundingClientRect().left
    if (W < 760 && H > W) return { x: 8, y: HUD, w: right - 16, h: Math.max(120, r.top - HUD - 8) }
    const x = kind === 'step' ? r.right + 24 : r.right - 40 // the whole floor: its left corner is above the card
    return { x, y: HUD, w: Math.max(160, right - x - 12), h: H - HUD - 24 }
  }
  if (kind === 'overview') {
    // room for the labels' chips round the edges (they hang above and beside objects)
    const padX = W < 760 ? 16 : 72
    const a = { x: padX, y: HUD + 46, w: W - padX * 2, h: H - HUD - 46 - 36 }
    // while the intro card shows, keep the world clear of it: start right of most of it
    const card = document.getElementById('intro')
    if (W >= 760 && card && carded) {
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
  if (kind === 'rest') {
    // phones start zoomed in: what the intro card (a bottom sheet there) leaves free
    const card = carded && document.getElementById('intro')
    return { x: 0, y: HUD + 46, w: W, h: Math.max(120, (card ? card.offsetTop : H) - HUD - 46) }
  }
  if (W < 760) {
    const sheet = entriesEl.offsetHeight || H * 0.72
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

const RANK = { project: 0, about: 1, door: 1, step: 0, hobby: 2 }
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
    // on touch the chips are all up: one that would sit under the view tools slides
    // left of them, as far as its leader allows
    const tb = toolsBox()
    if (touch && tb && l.y - c.lift + drop > tb.y0 && l.y - c.lift + drop - c.h < tb.y1) {
      const over = l.x + shift + c.w / 2 - tb.x0
      if (over > 0 && l.x + 8 < tb.x0) shift -= over
    }
    // an object off screen hides its chip (no clipped sliver at the edge), and so
    // does a chip that would sit under the view tools (on touch, under the header or
    // the intro card too); it stays in the tab order, and focus shows it
    const bottom = l.y - c.lift + drop
    const x0 = l.x + shift - c.w / 2
    const covers = (r) => r && x0 < r.x1 && x0 + c.w > r.x0 && bottom - c.h < r.y1 && bottom > r.y0
    const under = covers(tb) || (touch && (bottom - c.h < top - 8 || covers(cardBox())))
    const off = l.x < 0 || l.x > W || l.y < 0 || l.y > innerHeight || under
    // the steps' names are always up in a basement: they are its signposts
    const shown = !off && (touch || kindOf(l.id) === 'step') && (!t.classList.contains('tag-minor') || z || !quietMq.matches)
    if (shown) {
      boxes.push({ t, rank: RANK[kindOf(l.id)], y: l.y, shift, drop, raise: 0, x0, x1: x0 + c.w, y0: bottom - c.h, y1: bottom })
    } else {
      setOff(t, off)
      set(t, shift, drop, 0)
    }
  }
  // no chip covers another: projects first (the header and the Index reach the rest),
  // then nearest object first; each later one is lifted, leader and all, until it
  // clears those already placed. One with no room left under the HUD waits for a zoom,
  // as the interests do on phones. The order is by kind and by the objects' place on
  // screen, which a pan doesn't change, so chips don't swap over while dragging
  boxes.sort((a, b) => a.rank - b.rank || b.y - a.y)
  for (let k = 1; k < boxes.length; k++) {
    const b = boxes[k]
    for (let pass = 0; pass < k; pass++) {
      const hit = boxes.find((o, j) => j < k && !o.off && o.x0 < b.x1 + 4 && o.x1 > b.x0 - 4 && o.y0 < b.y1 + 4 && o.y1 > b.y0 - 4)
      if (!hit) break
      const up = b.y1 - (hit.y0 - 4)
      if (b.y0 - up < top) {
        b.off = true
        break
      }
      b.raise += up
      b.y0 -= up
      b.y1 -= up
    }
  }
  for (const b of boxes) {
    setOff(b.t, !!b.off)
    set(b.t, b.shift, b.drop, b.raise)
  }
}
function setOff(t, off) {
  if (t._off !== off) t.classList.toggle('tag-off', (t._off = off))
}
function set(t, shift, drop, raise) {
  if (t._shift !== shift) t.style.setProperty('--shift', `${(t._shift = shift).toFixed(1)}px`)
  if (t._drop !== drop) t.style.setProperty('--drop', `${(t._drop = drop).toFixed(1)}px`)
  if (t._raise !== raise) t.style.setProperty('--raise', `${(t._raise = raise).toFixed(1)}px`)
}
// where the interests' labels wait for a zoom (the same query as in style.css)
const quietMq = matchMedia('(max-width: 760px), (max-height: 500px)')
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
const toolsEls = [document.getElementById('view-cube'), document.querySelector('.view-row'), levelsEl]
let toolsB
function toolsBox() {
  if (toolsB === undefined) {
    const rs = toolsEls.map((e) => e?.getBoundingClientRect()).filter((r) => r && r.width && r.height)
    toolsB = rs.length ? { x0: Math.min(...rs.map((r) => r.left)) - 4, x1: Math.max(...rs.map((r) => r.right)) + 4, y0: Math.min(...rs.map((r) => r.top)) - 4, y1: Math.max(...rs.map((r) => r.bottom)) + 4 } : null
  }
  return toolsB
}
// the intro card's box, or null once it has gone
let cardB
function cardBox() {
  if (cardB === undefined) {
    const r = body.dataset.intro !== 'off' && !isBelow() && document.getElementById('intro').getBoundingClientRect()
    cardB = r ? { x0: r.left, x1: r.right, y0: r.top, y1: r.bottom } : null
  }
  return cardB
}
const remeasure = () => {
  cardB = undefined
  sizes = new Map()
  hudB = null
  toolsB = undefined
}
const toolsRO = new ResizeObserver(() => (toolsB = undefined))
for (const el of [document.getElementById('view-tools'), levelsEl]) toolsRO.observe(el)
addEventListener('resize', remeasure)
document.fonts?.ready.then(remeasure)

function webgl() {
  try {
    // asked of the world's own canvas, with the settings three.js will ask for, so the
    // context is made once and not thrown away (it is slow to make on a phone)
    const c = document.getElementById('world')
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2', { alpha: true, depth: true, stencil: false, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false }))
  } catch {
    return false
  }
}

function listMode(err) {
  if (err) console.error('3D workshop failed to start, showing the list instead.', err)
  loader?.stop()
  body.dataset.mode = 'list'
  document.getElementById('world')?.remove()
  for (const svg of document.querySelectorAll('.entry .loop svg')) {
    loops.add(svg)
    document.fonts.load('500 15px "JetBrains Mono Variable"').catch(() => {}).then(() => createLoop(svg))
  }
  route()
}

const painted = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)))

let loader = null
async function start() {
  loader = createLoader(document.querySelector('.loader'))
  await Promise.all([
    document.fonts.load('600 26px "IBM Plex Sans Variable"'),
    document.fonts.load('500 34px "JetBrains Mono Variable"'),
  ]).catch(() => {})
  // nothing says how much of a script has arrived, so the bar creeps towards the next mark
  loader.at(0.06, 'Fetching the workshop', 0.3)
  const { createWorld } = await import('./world/world.js')
  loader.at(0.3, 'Unpacking the workshop')
  await painted() // let the step show before the build holds the main thread
  tagsEl.dataset.pending = ''
  const canvas = document.getElementById('world')
  if (!canvas) return
  world = await createWorld(canvas, {
    onProgress: (k, what) => loader.at(0.3 + k * 0.7, what),
    items,
    viewArea,
    night: isNight(),
    cubeEl: document.getElementById('view-cube'),
    // a tap that only woke the faded labels opens nothing
    onSelect: (id) => !takeSwallowed() && pickId(id),
    onBackground: () => !takeSwallowed() && current && go(null),
    onHover: hoverTag,
    onFrame: placeTags,
    onLift: placeLift,
    // labels wait until the world has finished building itself
    onReady: () => {
      delete tagsEl.dataset.pending
      armIdle()
    },
  })
  body.dataset.mode = 'world'
  loader.stop()
  world.setNight(isNight()) // in case it was switched while loading
  // the intro card closing frees up the left of the screen: reframe the overview
  new MutationObserver(() => {
    cardB = undefined
    world?.refit()
  }).observe(body, { attributes: true, attributeFilter: ['data-intro'] })
  if (import.meta.env.DEV) window.__world = world // for screenshots and checks in dev
  // an entry opened while the world was loading stays as it is: only the camera catches up
  if (isBelow()) {
    world.step(story.step)
    world.level(levelNow())
  }
  if (current) world.focus(current)
  else if (!isBelow()) route()
}

if (!new URLSearchParams(location.search).has('list') && webgl()) {
  route() // a link to an entry shows its text at once; the world loads behind it
  start().catch(listMode)
} else listMode()

loadAnalytics()
