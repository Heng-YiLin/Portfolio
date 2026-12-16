import '@fontsource-variable/ibm-plex-sans'
import '@fontsource-variable/jetbrains-mono'
import './style.css'
import { books, experience, experienceGroups } from './content.js'
import { createLoop } from './loop.js'

/* ---- experience ---- */

const workGroups = document.querySelector('.work-groups')
for (const group of experienceGroups) {
  const entries = experience.filter((e) => e.kind === group.kind)
  if (!entries.length) continue
  const wrap = document.createElement('div')
  wrap.className = 'work-group'
  wrap.innerHTML = `<h3 class="group-label">${group.label}</h3>`
  for (const e of entries) {
    const art = document.createElement('article')
    art.className = 'job'
    art.innerHTML = `
      <p class="job-dates">${e.dates}</p>
      <div class="job-body">
        <h4 class="job-title"><span class="job-role">${e.role}</span>, <span class="job-org">${e.org}</span></h4>
        <p class="job-place">${e.place}</p>
        <ul class="job-points">${e.points.map((p) => `<li>${p}</li>`).join('')}</ul>
      </div>`
    wrap.append(art)
  }
  workGroups.append(wrap)
}

/* ---- books ---- */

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

/* ---- hero diagram ---- */

// node labels are measured, so wait for the mono face before laying out
document.fonts
  .load('500 15px "JetBrains Mono Variable"')
  .catch(() => {})
  .then(() => createLoop(document.getElementById('loop-svg')))

// paper texture under the diagram: decorative, so it loads after everything else
// and the sheet keeps its flat surface colour if WebGL is missing
const paperCanvas = document.querySelector('.loop .paper')
const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 200))
idle(async () => {
  const { createCanvas } = await import('./vendor/canvas-ui/Canvas/CanvasVanilla.ts')
  const paper = createCanvas(
    { output: paperCanvas },
    {
      preset: 'paper',
      color: '#f8f9fb', // --surface
      shadow: '#8c96a3', // cool grey, so the grain matches the ink rather than going warm
      roughness: 0.16,
      fiber: 0.1,
      wrinkles: 0,
      folds: 0,
      stains: 0,
      burn: 0,
      interactive: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      radius: 240,
      glow: 0.3,
    },
  )
  if (paper) requestAnimationFrame(() => paperCanvas.classList.add('on'))
  else paperCanvas.remove()
})

/* ---- nav: mark the section in view ---- */

const navLinks = [...document.querySelectorAll('.site-nav nav a')]
// a section is current while it crosses a line a third of the way down the viewport
const navObserver = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue
      navLinks.forEach((a) => a.setAttribute('aria-current', String(a.getAttribute('href') === `#${e.target.id}`)))
    }
  },
  { rootMargin: '-33% 0px -66% 0px' },
)
for (const el of document.querySelectorAll('main > section[id]')) navObserver.observe(el)
