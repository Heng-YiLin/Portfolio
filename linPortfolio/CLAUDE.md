# Henry Lin portfolio

Personal portfolio site. Current tasks and open questions: see `TODO.md` (read it at the start of a work session).

## Stack
- Vanilla Vite + three.js. No framework: moved back from Next.js in Feb 2026 on purpose. Don't reintroduce React/Next/Tailwind.
- Fonts: Bricolage Grotesque (sans) + JetBrains Mono, via @fontsource-variable.
- Commands: `npm run dev`, `npm run build`, `npm run preview`.

## Layout
- Git root is the parent folder `Portfolio/`; this app is in `linPortfolio/`. Remote: github.com/Heng-YiLin/Portfolio. Work on feature branches, PR into `main`.
- `index.html`: all static sections (about, education, skills, projects, books, contact).
- `src/content.js`: all editable copy for desk items, books, experience. Item ids must match ids in `src/scene/desk.js`.
- `src/main.js`: builds chips/panels/work list from content.js, handles state and events, lazy-loads the 3D scene with a no-WebGL fallback.
- `src/scene/desk.js`: three.js studio, desk scene at x=0 and work wall at x=WORK_X. Built from primitives, no model files.

## Design rules (from C:\Users\Lin\reports)
- No cream/terracotta palette, no all-caps labels, no 01/02/03 numbering, no fade-up on every section.
- One signature motion moment (the 3D desk); everything else stays quiet.
- Lazy-load 3D; honour `prefers-reduced-motion` in CSS and JS; animate only transform/opacity.

## Conventions
- Copy that describes Henry personally must be in his own voice: draft, then flag it in TODO.md for him to check.
