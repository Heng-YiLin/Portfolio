# Henry Lin portfolio

Personal portfolio site. Current tasks and open questions: see `TODO.md` (read it at the start of a work session).

## Stack
- Vanilla Vite + three.js. No framework: moved back from Next.js in Feb 2026 on purpose. Don't reintroduce React/Next/Tailwind.
- Fonts: IBM Plex Sans + JetBrains Mono, via @fontsource-variable.
- Commands: `npm run dev`, `npm run build`, `npm run preview`.

## Layout
- Git root is the parent folder `Portfolio/`; this app is in `linPortfolio/`. Remote: github.com/Heng-YiLin/Portfolio. Work on feature branches, PR into `main`.
- The whole site is one isometric "workshop world" (since Dec 2026): little workers busy around big objects, one per project or interest. Click an object (or its call-out label) and the camera flies to it while a detail panel opens. Henry types at his desk in the middle.
- `index.html`: HUD (name, Index menu, Contact), the canvas, the labels layer, and `#entries`, which holds every item's details. In the world it is the detail panel and only the open entry shows; in list mode it is a plain page.
- `src/content.js`: all copy. `items` drives the world, the labels, the Index menu and the panels. Its ids must match `builders` and `layout` in `src/world/items.js`. Also `profile`, `experience`, `education`, `skills` and `books`.
- `src/main.js`: renders the entries, labels and Index menu; routes by hash (`#/<id>`); manages focus, Esc and `#status` announcements; lazy-loads the world. `?list` or no WebGL2 → list mode.
- `src/world/world.js`: renderer, orthographic iso camera, plate, plinths, ink edges, picking, hover (edges turn blue), pan/zoom (portrait phones start zoomed in 2x), fly-to tweens, label projection.
- `src/world/items.js`: one builder per object plus `layout` (x, z). `src/world/workers.js`: the figure and its role loops (type, hammer, walk, carry, climb, point, push, lift, sit, idle). `src/world/kit.js`: palette, `clay()`/`paint()` materials, primitives, `textTexture()`, `mergeByMaterial()`.
- `src/loop.js`: the draggable causal loop diagram in the thesis panel.
- Parked: the earlier 3D desk is on branch `feature/desk-models`, and a causal-loop hero draft is on `feature/loop-hero`.

## Originality
- The world takes its concept from Henry's references (`Portfolio/references/`: Valve's Portal 2 PTI trailer and screenshots of two games). Never copy their look: no Aperture branding, no test chambers, no game UI. Workers are clean pictogram people (Henry's choice): every figure identical, flat unlit ink `#16202b`, smooth rounded parts, the head floating just above the body, no outlines or details. Henry at the desk is the same figure, only larger. The console stays generic grey with no logos.

## Design rules (from C:\Users\Lin\reports)
- No cream/terracotta palette, no all-caps labels, no 01/02/03 numbering, no fade-up on every section.
- The world is the one signature motion (workers at work, the camera settling in on load, fly-to on click). The HUD, labels and panel stay quiet.
- Honour `prefers-reduced-motion` in CSS and JS: workers freeze, camera moves jump. In CSS animate transform/opacity only.
- Interaction craft follows emilkowalski/skills (gestures, emil-design-eng): drags track 1:1 and are interruptible, hovers gated behind `(hover: hover) and (pointer: fine)`, buttons scale to 0.97 on press, touch targets >= 44 px.
- No mono eyebrow/kicker labels, no `→` on buttons, no middle-dot meta strings. Mono only appears inside drawings (diagram labels, boards).

## Theme
- Paper `--bg #eef1f4`, ink `#16202b`, one accent `#1f4fd1`. `PAPER`/`INK`/`ACCENT`/`CSS` in `src/world/kit.js` must match the style.css tokens.
- 3D: `clay()` maps any colour to a cool-grey clay tone with ink edge lines (EdgesGeometry, 35°). `paint()` is for the few real colours (accents, screens, coin, crates). Square UI corners, no drop shadows in the UI.
- Motion tokens in style.css: --fast 120ms feedback, --in 300ms ease-out, --out 200ms ease-in. Keep text contrast >= 4.5:1, touch targets >= 44 px.

## Conventions
- Copy that describes Henry personally must be in his own voice: draft, then flag it in TODO.md for him to check.
