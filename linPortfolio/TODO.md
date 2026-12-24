# TODO

Prune finished items; history lives in git. Items marked (Henry) need his input.

## Phase 1: content
- [ ] (Henry) Check the workshop world on branch `feature/project-world`: objects, worker jobs and layout (`src/world/items.js`), and the factory story (`src/world/factory.js`): the truck at the right edge, the line round the office, one part per machine, and each machine's move when its part goes in.
- [ ] (Henry) Copy in `src/content.js` marked DRAFT: the 3D printer and console text. Check the rest is your voice, including the About text on the `henry` item and the Fortus stack (React Native, Expo, Victory Native, TypeScript: is that right?).
- [ ] (Henry) Intro card copy in `index.html` (#intro, marked DRAFT): the h1 line reuses your About sentence; check the rest is your voice.
- [ ] (Henry) Project details: screenshots, links (repos, demos), one outcome each, for the thesis, Fortus and Blockchain Buster. Add Buddy as an object once it has a card.
- [ ] (Henry) Boeing Australia (Graduate Software Engineer, Feb 2026 – Present) is listed with no bullet points yet: add 2–4 in `experience` in `src/content.js`, in your voice and within what you can share publicly.
- [ ] (Henry) Check the lines taken from your résumé (Dec 2026) in `src/content.js`: the Buddy, Fit-Quest and Blockchain Buster points, VoteSwiper under education, and the skills.
- [ ] (Henry) Résumé PDF link and an "open to roles" line in the `henry` entry.
- [ ] (Henry) Books: add more, with a `note` each, or drop them from the desk panel.

## Phase 2: quality and performance
- [ ] Test on a real phone: pan, pinch zoom, tapping labels, the bottom sheet, dragging thesis diagram variables. (Only checked in a 390 px iframe.)
- [ ] Turn on OS reduced motion on a real device and check the still frame and that camera moves jump. (Checked in emulated headless Chrome; in dev, `?motion` ignores the setting.)
- [ ] 3D chunk is ~593 KB (155 KB gzip), lazy-loaded behind a loader. Check load time on mobile after deploy. A frame is ~48 draw calls (cap 80) and ~120k triangles (`__world.stats()` in dev).
- [ ] (Henry) Canonical URL and an absolute og:image URL once the domain is known. `public/og.png` is made with headless Chrome at 1200x630 from `/?shot` (see the commit that added it).

## Phase 3: ship
- [ ] (Henry) Choose host (Vercel / Netlify / GitHub Pages); set root dir to `linPortfolio`
- [ ] After deploy, add the live URL to LinkedIn and GitHub

## Later / optional
- Parked: 3D desk on `feature/desk-models`, causal-loop hero on `feature/loop-hero`.
- Cars (detailing, PPF) could be one more object, e.g. a giant car with workers polishing it.
- Light analytics (e.g. Plausible)
