import '@fontsource-variable/bricolage-grotesque'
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

function setMode(mode) {
  studioEl.dataset.mode = mode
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
  panel.hidden = false
  studioEl.dataset.focus = 'true'
  chipsEl.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.id === id)))
  studio?.focus(id)
}

function closeItem() {
  if (!focusedId) return
  focusedId = null
  panel.hidden = true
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

panel.querySelector('.panel-close').addEventListener('click', closeItem)
// following the panel's link scrolls down the page, so zoom back out first
panel.querySelector('[data-field="link"] a').addEventListener('click', closeItem)

document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]')
  if (!go) return
  closeItem()
  highlightJob(null)
  focusedId = null
  setMode(go.dataset.go)
})

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (studioEl.dataset.mode === 'work' && focusedId) selectJob(focusedId)
    else closeItem()
  }
})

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
    document.fonts.load('600 44px "Bricolage Grotesque Variable"'),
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
