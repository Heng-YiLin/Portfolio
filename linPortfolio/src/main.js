import '@fontsource-variable/ibm-plex-sans'
import '@fontsource-variable/jetbrains-mono'
import './style.css'
import { books, deskItems, experience, experienceGroups } from './content.js'

const studioEl = document.getElementById('studio')
const canvas = document.getElementById('scene')
const chipsEl = studioEl.querySelector('.chips')
const panel = document.getElementById('item-panel')
const workGroups = studioEl.querySelector('.work-groups')

const itemsById = Object.fromEntries(deskItems.map((i) => [i.id, i]))
const jobsById = Object.fromEntries(experience.map((e) => [e.id, e]))

/* ---- build the HTML side of the studio from content.js ---- */

for (const item of deskItems) {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'chip'
  b.dataset.id = item.id
  b.textContent = item.title
  chipsEl.append(b)
}

for (const group of experienceGroups) {
  const entries = experience.filter((e) => e.kind === group.kind)
  if (!entries.length) continue
  const wrap = document.createElement('div')
  wrap.className = 'work-group'
  wrap.innerHTML = `<h3 class="group-label">${group.label}</h3>`
  for (const e of entries) {
    const art = document.createElement('article')
    art.className = 'job'
    art.dataset.id = e.id
    art.innerHTML = `
      <button type="button" class="job-head" data-id="${e.id}">
        <span class="job-org">${e.org}</span>
        <span class="job-role">${e.role}</span>
        <span class="job-meta">${e.dates} · ${e.place}</span>
      </button>
      <ul class="job-points">${e.points.map((p) => `<li>${p}</li>`).join('')}</ul>`
    wrap.append(art)
  }
  workGroups.append(wrap)
}

const bookList = document.querySelector('.books')
for (const b of books) {
  const li = document.createElement('li')
  li.className = 'book'
  const title = document.createElement('span')
  title.className = 'book-title'
  title.textContent = b.title
  const author = document.createElement('span')
  author.className = 'book-author'
  author.textContent = b.author
  li.append(title, author)
  if (b.note) {
    const note = document.createElement('p')
    note.className = 'book-note'
    note.textContent = b.note
    li.append(note)
  }
  bookList.append(li)
}

/* ---- state ---- */

let studio = null
let focusedId = null
let opener = null // element that opened the item panel, to hand focus back on close
const statusEl = document.getElementById('status')

// one persistent polite live region; clear first so repeated messages are re-read
function announce(text) {
  statusEl.textContent = ''
  requestAnimationFrame(() => (statusEl.textContent = text))
}

function setMode(mode, { fromKeyboard = false } = {}) {
  studioEl.dataset.mode = mode
  announce(mode === 'work' ? 'Showing work and experience' : 'Showing the desk')
  if (fromKeyboard) {
    // keep keyboard users oriented: land on the new scene's heading or its first chip
    const target = mode === 'work' ? document.getElementById('work-heading') : chipsEl.querySelector('.chip')
    setTimeout(() => target?.focus({ preventScroll: true }), 50)
  }
  if (!studio) return
  if (mode === 'work') studio.showWork()
  else studio.showDesk()
}

function openItem(id) {
  const item = itemsById[id]
  if (!item) return
  focusedId = id
  panel.querySelector('[data-field="tag"]').textContent = item.tag
  panel.querySelector('[data-field="title"]').textContent = item.title
  panel.querySelector('[data-field="body"]').textContent = item.body
  const linkRow = panel.querySelector('[data-field="link"]')
  linkRow.hidden = !item.link
  if (item.link) {
    linkRow.firstElementChild.href = item.link.href
    linkRow.firstElementChild.textContent = item.link.label
  }
  const wasOpen = !panel.hidden
  panel.hidden = false
  if (!wasOpen) opener = document.activeElement?.closest?.('.chip') ? document.activeElement : null
  // move focus into the panel so screen readers read it and Tab continues from there
  panel.querySelector('#item-title').focus({ preventScroll: true })
  studioEl.dataset.focus = 'true'
  chipsEl.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.id === id)))
  studio?.focus(id)
}

function closeItem({ restoreFocus = true } = {}) {
  if (!focusedId || panel.hidden) return
  focusedId = null
  const hadFocus = panel.contains(document.activeElement)
  panel.hidden = true
  if (restoreFocus && hadFocus) (opener ?? chipsEl.querySelector('.chip'))?.focus({ preventScroll: true })
  opener = null
  delete studioEl.dataset.focus
  chipsEl.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', 'false'))
  studio?.unfocus()
}

function highlightJob(id, { scroll = true } = {}) {
  workGroups.querySelectorAll('.job').forEach((j) => j.classList.toggle('active', j.dataset.id === id))
  if (id && scroll) {
    workGroups.querySelector(`.job[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
}

function selectJob(id) {
  if (focusedId === id) {
    // second click on the same card zooms back out
    focusedId = null
    highlightJob(null)
    studio?.unfocus()
    return
  }
  focusedId = id
  highlightJob(id)
  studio?.focus(id)
}

/* ---- events ---- */

chipsEl.addEventListener('click', (e) => {
  const chip = e.target.closest('.chip')
  if (chip) openItem(chip.dataset.id)
})
chipsEl.addEventListener('pointerover', (e) => studio?.setHovered(e.target.closest('.chip')?.dataset.id ?? null))
chipsEl.addEventListener('pointerout', () => studio?.setHovered(null))

workGroups.addEventListener('click', (e) => {
  const head = e.target.closest('.job-head')
  if (head) selectJob(head.dataset.id)
})

panel.querySelector('.panel-close').addEventListener('click', () => closeItem())
// following the panel's link scrolls down the page, so zoom back out first
panel.querySelector('[data-field="link"] a').addEventListener('click', () => closeItem({ restoreFocus: false }))

document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]')
  if (!go) return
  closeItem({ restoreFocus: false })
  highlightJob(null)
  focusedId = null
  // e.detail is 0 for keyboard-activated clicks
  setMode(go.dataset.go, { fromKeyboard: e.detail === 0 })
})

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (studioEl.dataset.mode === 'work' && focusedId) selectJob(focusedId)
    else closeItem()
  }
})

/* ---- nav: mark the section in view ---- */

const navLinks = [...document.querySelectorAll('.site-nav nav a')]
const sectionFor = (a) =>
  a.dataset.go === 'work' ? 'studio-work' : a.getAttribute('href').slice(1)
const inView = new Map()
function markCurrent() {
  let current = [...inView.entries()].filter(([, r]) => r > 0).sort((a, b) => b[1] - a[1])[0]?.[0]
  if (current === 'studio') current = studioEl.dataset.mode === 'work' ? 'studio-work' : null
  navLinks.forEach((a) => a.setAttribute('aria-current', String(sectionFor(a) === current)))
}
const navObserver = new IntersectionObserver(
  (entries) => {
    for (const e of entries) inView.set(e.target.id, e.intersectionRatio)
    markCurrent()
  },
  { threshold: [0, 0.25, 0.5, 0.75, 1], rootMargin: '-52px 0px 0px 0px' },
)
for (const id of ['studio', 'about', 'education', 'skills', 'projects', 'books', 'contact']) {
  const el = document.getElementById(id)
  if (el) navObserver.observe(el)
}
new MutationObserver(markCurrent).observe(studioEl, { attributes: true, attributeFilter: ['data-mode'] })

/* ---- 3D (three.js is loaded lazily, after the page itself is usable) ---- */

function webglAvailable() {
  try {
    const c = document.createElement('canvas')
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch {
    return false
  }
}

async function startStudio() {
  // canvas textures draw text, so the web fonts must be ready first
  await Promise.all([
    document.fonts.load('600 44px "IBM Plex Sans Variable"'),
    document.fonts.load('500 24px "JetBrains Mono Variable"'),
  ]).catch(() => {})
  const { createStudio } = await import('./scene/desk.js')
  studio = createStudio(canvas, {
    experience,
    onSelect(id) {
      if (itemsById[id]) openItem(id)
      else if (jobsById[id]) selectJob(id)
    },
    onHover(id) {
      chipsEl.querySelectorAll('.chip').forEach((c) => c.classList.toggle('hover', c.dataset.id === id))
      if (studioEl.dataset.mode === 'work' && !focusedId) highlightJob(jobsById[id] ? id : null, { scroll: false })
    },
  })
  // apply any mode the visitor picked while the scene was loading
  if (studioEl.dataset.mode === 'work') studio.showWork()
  requestAnimationFrame(() => studioEl.classList.add('ready'))
}

function fallback(err) {
  if (err) console.error('3D scene failed to start, falling back to the plain layout.', err)
  studio = null
  studioEl.classList.add('no-webgl')
  canvas.remove()
}

if (webglAvailable()) startStudio().catch(fallback)
else fallback()
