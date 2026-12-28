// A project's story on its own floor below the lab: a card with one step at a time, and
// the ways through it. The floor itself is src/world/below/site.js; the words are the
// entry's `story` and `steps` in content.js, the same ones the text page shows.
import { esc } from './entries.js'

export function createStory(el, item, { onStep, announce, active }) {
  const { story, steps, links } = item
  const link = (l) => `<a class="btn" href="${esc(l.href)}" target="_blank" rel="noreferrer">${esc(l.label)}</a>`
  // every step is laid out in the same place, so the card keeps one size
  el.innerHTML = `
    <div class="story-steps">
      <div class="story-step"><h2 class="story-title">${esc(item.title)}</h2>${story.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
      ${steps
        .map((s, i) => `<div class="story-step"><h2 class="story-title">${esc(s.name)}</h2><p>${esc(s.text)}</p><p class="story-why">${esc(s.why)}</p>${i === steps.length - 1 ? `<p class="story-links">${links.map(link).join('')}</p>` : ''}</div>`)
        .join('')}
    </div>
    <ol class="story-bar" aria-label="Steps">${steps.map((s, i) => `<li><button type="button" data-step-to="${i + 1}">${esc(s.name)}</button></li>`).join('')}</ol>
    <div class="story-nav">
      <button type="button" class="btn story-back">Back</button>
      <button type="button" class="btn btn-primary story-next">Start</button>
      <a class="story-all" href="#/below" data-step>All projects</a>
    </div>`
  const panes = [...el.querySelectorAll('.story-step')]
  const dots = [...el.querySelectorAll('.story-bar button')]
  const back = el.querySelector('.story-back')
  const next = el.querySelector('.story-next')
  const last = steps.length
  let at = 0 // 0: the whole floor; then the steps

  function show(i, quiet) {
    at = Math.max(0, Math.min(last, i))
    panes.forEach((p, k) => p.classList.toggle('on', k === at))
    dots.forEach((d, k) => {
      d.classList.toggle('done', k < at)
      if (k + 1 === at) d.setAttribute('aria-current', 'step')
      else d.removeAttribute('aria-current')
    })
    back.disabled = at === 0
    next.textContent = at === 0 ? 'Start' : at === last ? 'Start again' : 'Next'
    onStep(at - 1)
    if (quiet) return
    const s = steps[at - 1]
    announce(s ? `Step ${at} of ${last}. ${s.name}. ${s.text} ${s.why}` : item.title)
  }
  const go = (i) => {
    if (i >= 0 && i <= last && i !== at) show(i)
  }
  next.addEventListener('click', () => (at === last ? show(0) : go(at + 1)))
  back.addEventListener('click', () => {
    go(at - 1)
    if (back.disabled) next.focus() // a disabled button would drop the focus
  })
  dots.forEach((d) => d.addEventListener('click', () => go(+d.dataset.stepTo)))

  // The wheel moves one step for each push, however long a trackpad coasts on after it
  let sum = 0
  let lastWheel = 0
  let lastStep = 0
  document.addEventListener(
    'wheel',
    (e) => {
      if (!active() || e.ctrlKey || !e.target.closest?.('#world, #story, .tags')) return
      const now = performance.now()
      if (now - lastWheel > 180) sum = 0
      lastWheel = now
      if (now - lastStep < 900) return
      sum += e.deltaY * (e.deltaMode ? 30 : 1)
      if (Math.abs(sum) < 40) return
      go(at + Math.sign(sum))
      sum = 0
      lastStep = now
    },
    { passive: true },
  )
  document.addEventListener('keydown', (e) => {
    if (!active() || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, .levels, .index-menu, .views-menu')) return
    const by = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key]
    if (!by) return
    e.preventDefault()
    go(at + by)
  })
  show(0, true)
  return {
    // a machine on the floor was clicked
    go: (i) => go(i),
    // back to the start, as someone comes in
    reset: () => show(0, true),
    get step() {
      return at - 1
    },
  }
}
