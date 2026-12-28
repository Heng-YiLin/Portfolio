// Every item's details as HTML. vite.config.js writes them into index.html, in dev
// and at build, so the copy is in the page before any script runs: it shows at once,
// and search engines, link previews and readers without JavaScript get all of it.
// Pure strings: no DOM here, it runs in Node.
import { awards, books, builds, education, experience, experienceGroups, items, modelCredit, privacyNote, profile, skills } from './content.js'

// the thesis panel's diagram; loop.js draws into it once it's on show
const LOOP = `<figure class="loop">
  <svg viewBox="0 0 520 400" role="img" aria-label="Causal loop diagram. Bugs fixed increases app quality, which increases active users, which increases bug reports, which increases bugs fixed: a reinforcing loop.">
    <defs>
      <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0 0 L10 5 L0 10 z" />
      </marker>
    </defs>
    <g class="edges"></g>
    <g class="loop-mark" aria-hidden="true"></g>
    <g class="nodes"></g>
  </svg>
  <figcaption>A small causal loop to play with: drag a variable to move it.</figcaption>
</figure>`

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const paras = (list) => list.map((p) => `<p class="text">${esc(p)}</p>`).join('')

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

// a screenshot, linked to its full size; loaded only once its entry shows
function shotHTML(s, base) {
  const src = `${base}shots/${s.src}`
  // a squarish one would fill a whole screen at full width
  return `<figure class="shot${s.w < s.h * 1.2 ? ' shot-narrow' : ''}">
    <a href="${esc(src)}" target="_blank" rel="noreferrer"><img src="${esc(src)}" width="${s.w}" height="${s.h}" alt="${esc(s.alt)}" loading="lazy" decoding="async"></a>
    <figcaption>${esc(s.caption)}</figcaption>
  </figure>`
}

// a project and how it was built lead to each other, in the site
const pairHTML = (item) => {
  const build = builds.find((b) => b.of === item.id)
  const [id, label] = item.of ? [item.of, 'About the project'] : build ? [build.id, 'How it was built'] : []
  return id ? `<a class="btn" href="#/${id}" data-step>${label}</a>` : ''
}
const linksHTML = (links, base, more = '') =>
  `<p class="entry-links">${links.map((l, k) => `<a class="btn${k ? '' : ' btn-primary'}" href="${esc(l.href.startsWith('./') ? base + l.href.slice(2) : l.href)}" target="_blank" rel="noreferrer">${esc(l.label)}</a>`).join('')}${more}</p>`

function extras(item, base) {
  let html = ''
  // what a visitor can open comes first, before the screenshots
  const pair = pairHTML(item)
  if (item.links || pair) html += linksHTML(item.links ?? [], base, pair)
  if (item.shots) html += item.shots.map((s) => shotHTML(s, base)).join('')
  if (item.steps) html += `<ul class="steps">${item.steps.map((x) => `<li><strong>${esc(x.name)}</strong><span>${esc(x.text)}${x.why ? ` ${esc(x.why)}` : ''}</span></li>`).join('')}</ul>`
  if (item.points) html += `<ul class="job-points">${item.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`
  if (item.experienceId) {
    const job = experience.find((e) => e.id === item.experienceId)
    if (job?.points.length) html += `<ul class="job-points">${job.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`
  }
  if (item.stack) html += `<p class="stack"><span class="label">Built with</span> ${item.stack.map(esc).join(', ')}</p>`
  if (item.list) {
    html += `<ul class="rows">${item.list.map((r) => `<li><span>${esc(r.brand)}</span><strong>${esc(r.name)}</strong></li>`).join('')}</ul>`
  }
  if (item.id === 'thesis') html += LOOP
  if (item.id === 'henry') {
    html += `<h3 class="h3">Books I have read</h3>
      <ul class="rows">${books.map((b) => `<li><strong>${esc(b.title)}</strong><span>${esc(b.author)}</span></li>`).join('')}</ul>
      <p class="note">${esc(privacyNote)}</p>
      <p class="note">${esc(modelCredit)}</p>`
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
      ${skills.map((s) => `<article class="job"><p class="job-dates">${esc(s.label)}</p><p class="job-skills">${esc(s.text)}</p></article>`).join('')}`
  }
  return html
}

// The order on the text page (one entry shows at a time in the world, so it only
// matters there): what I built, then jobs and study, then me, then interests.
const PAGE = [...items.filter((i) => i.kind === 'project'), ...builds, ...items.filter((i) => i.id === 'work'), ...items.filter((i) => i.id === 'henry'), ...items.filter((i) => i.kind === 'hobby')]

// The contents show only on the text page (list mode, or no JavaScript): plain
// links to each entry's id, so they work with or without the router.
const GROUPS = [
  ['Projects and work', 'project'],
  ['How they were built', 'build'],
  ['About', 'about'],
  ['Outside work', 'hobby'],
]
const contents = () => `<nav class="contents" aria-label="On this page">${GROUPS.map(
  ([label, kind]) => `<div><p class="label">${label}</p><ul>${PAGE.filter((i) => i.kind === kind)
    .map((i) => `<li><a href="#entry-${i.id}">${esc(i.title)}</a></li>`)
    .join('')}</ul></div>`,
).join('')}</nav>`

// the intro card's list: what I built, named on the first screen, this site included
export const projectsHTML = () =>
  [...items, ...builds]
    .filter((i) => i.short)
    .map((i) => `<li><a href="#/${i.id}" data-id="${i.id}"><strong>${esc(i.kind === 'build' ? i.label : i.title)}</strong> <span>${esc(i.short)}</span></a></li>`)
    .join('')

// base: the site's root ('/' in dev, '/Portfolio/' when deployed)
export const entriesHTML = (base) =>
  contents() +
  PAGE.map(
    (item) => `<article class="entry entry-${item.kind}" id="entry-${item.id}" data-id="${item.id}" aria-labelledby="title-${item.id}">
    <p class="entry-tag">${esc(item.tag)}</p>
    <h2 class="h2" id="title-${item.id}" tabindex="-1">${esc(item.title)}</h2>
    ${item.id === 'henry' ? linksHTML(profile.links, base) : '' /* the Contact button lands here: the links come before the reading */}
    ${paras(item.body)}
    ${extras(item, base)}
  </article>`,
  ).join('\n')
