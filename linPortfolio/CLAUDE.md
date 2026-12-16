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
- `src/world/world.js`: renderer, orthographic iso camera, an endless floor (one 400-unit grid plane, no edges), plinths, ink edges, picking, hover (edges turn blue), pan/zoom (portrait phones start zoomed in 2x), the build-up intro, fly-to tweens, label projection. The overview fits the content box, not the plate, inside `viewArea('overview')` in main.js, which keeps clear of the intro card and refits when it closes. Static parts are merged per object (`mergeStatic`), and the figures are instanced. Keep a frame under ~150 draw calls: small parts don't cast shadows. With reduced motion it renders only on change. There is no idle camera drift: labels are click targets and must stay put. In dev, `?motion` ignores prefers-reduced-motion; `window.__world.stats()` gives calls/triangles, `seek(t)` jumps the clock and `look(x, z, half)` puts the camera anywhere.
- `src/world/factory.js`: the one logistics story, all on one clock (no physics). A truck comes in through the gate on the right edge every `CYCLE` (32 s): it drives in nose-first up the road at x 9.2 from out of frame, stops past the bay, pauses, reverses round into it and stops straight and square, and later pulls out forward on a right-hand arc and drives off. It drives like a car: a kinematic bicycle model (rear-axle midpoint on the path, heading = path tangent, front wheels steer by δ = atan(WB·k), about 30° at most). The legs `LEG_IN`, `LEG_BACK` and `LEG_OUT` are clothoid-eased 90° turns (`turn90`) and straights, integrated once into s → x, z, φ, k tables (`integrate`, `sampleLeg`); `truckPose(c)` maps time to distance (eased stops, crawl through the turn) and samples them. The wheels are a `batch()` that steers and rolls by distance (negative in reverse). In dev a sweep logs `[truck sweep] clear` or the contacts of the truck's footprint with plinths, belts and the barrier posts. Parts flagged `userData.noFrame` (the road, the gate) are left out of the overview framing, and two carriers walk the boxes to the head of the main line. The line runs round the office, and each item has a spur with a pusher, a worker who unpacks the box and loads the part into the machine, and a returns cage. The mail is the truck's last item: it rides to the end of the line and a walker takes it to Henry's desk. Positions come from paths (`polyPath`: straight runs with rounded corners, `at(s)` and `sAt(x, z)`). A box's place is its route's `at((t - t0) * SPEED)`, so any `t` is drawable, including the reduced-motion still `STILL_T` (the busiest frame, truck parked). Every frame draws this cycle's boxes and the two before, so it is always the steady state: the page opens `OPEN_C` (20 s) into a cycle, mid-shift with 6-9 boxes riding, and the box batches rise out of the floor with the belts in the intro (the wheels with their truck). Corners are square-housed 90° belt bends (`bend()`, static and merged; the tread scrolls round them). Boxes, flaps and parts are drawn with `batch()` (instanced mesh plus edge lines). Station offsets are in `STATIONS`, relative to `layout`. `factory.loads(id)` gives `{ since, n }` for an item's last part. Each builder's `live(t, still, ld)` uses it (`cue`/`pulse` in items.js) to make one slow move per delivery and then hold.
- `src/world/items.js`: one builder per object plus `layout` (x, z). `src/world/workers.js`: the figure and its role loops (type, hammer, walk, carry, climb, point, push, lift, sit, idle, plus haul and station, which factory.js drives through `state`). The parts are placeholders drawn by one instanced mesh per body part (`workerMeshes()`). `src/world/kit.js`: palette, `clay()`/`paint()`/`textured()` materials, primitives (segments scale with size), `textTexture()`, `mergeStatic()`.
- Labels: `.tag-major` (projects and Henry) and `.tag-minor` (interests: smaller and quieter, hidden on phones until zoomed in past 1.4x). A builder can return `label: [x, y, z]` to hang its call-out off the belts.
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
