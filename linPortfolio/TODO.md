# TODO

Prune finished items; history lives in git. Items marked (Henry) need his input.

## Phase 1: content
- [ ] (Henry) Check the workshop world on branch `feature/project-world`: objects, worker jobs and layout (`src/world/items.js`).
- [ ] (Henry) Copy in `src/content.js` marked DRAFT: the 3D printer and console text. Check the rest is your voice, including the About text on the `henry` item and the Fortus stack (React Native, Expo, Victory Native, TypeScript: is that right?).
- [ ] (Henry) Intro card copy in `index.html` (#intro, marked DRAFT): the h1 line reuses your About sentence; check the rest is your voice.
- [ ] (Henry) Project details: screenshots, links (repos, demos), one outcome each, for the thesis, Fortus and Blockchain Buster. Add Buddy as an object once it has a card.
- [ ] (Henry) Résumé PDF link and an "open to roles" line in the `henry` entry.
- [ ] (Henry) Books: add more, with a `note` each, or drop them from the desk panel.

## Phase 2: quality and performance
- [ ] Test on a real phone: pan, pinch zoom, tapping labels, the bottom sheet, dragging thesis diagram variables. (Only checked in a 390 px iframe.)
- [ ] Turn on OS reduced motion and check that workers freeze and camera moves jump. (Checked by reading the code, not emulated.)
- [ ] 3D chunk is ~569 KB (145 KB gzip), lazy-loaded behind a loader. Check load time on mobile after deploy.
- [ ] Labels overlap a little on phones at the starting zoom; consider hiding hobby labels until zoomed in.
- [ ] (Henry) Canonical URL and an absolute og:image URL once the domain is known. `public/og.png` is made with headless Chrome at 1200x630 from `/?shot` (see the commit that added it).

## Phase 3: ship
- [ ] (Henry) Choose host (Vercel / Netlify / GitHub Pages); set root dir to `linPortfolio`
- [ ] After deploy, add the live URL to LinkedIn and GitHub

## Later / optional
- Parked: 3D desk on `feature/desk-models`, causal-loop hero on `feature/loop-hero`.
- Cars (detailing, PPF) could be one more object, e.g. a giant car with workers polishing it.
- Light analytics (e.g. Plausible)
