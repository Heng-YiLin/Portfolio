# Henry Lin portfolio

Personal portfolio site. Current tasks and open questions: see `TODO.md` (read it at the start of a work session).

## Stack
- Vanilla Vite, no three.js since the desk was parked (Dec 2026). No framework: moved back from Next.js in Feb 2026 on purpose. Don't reintroduce React/Next/Tailwind.
- Fonts: IBM Plex Sans + JetBrains Mono, via @fontsource-variable.
- Commands: `npm run dev`, `npm run build`, `npm run preview`.

## Layout
- Git root is the parent folder `Portfolio/`; this app is in `linPortfolio/`. Remote: github.com/Heng-YiLin/Portfolio. Work on feature branches, PR into `main`.
- `index.html`: all static sections (hero, about, experience, education, skills, projects, books, contact).
- `src/content.js`: editable copy for books and experience (experience is rendered by main.js).
- `src/main.js`: renders experience and books, starts the hero diagram, lazy-loads the paper texture, tracks the current nav section.
- `src/loop.js`: the hero's causal loop diagram (SVG). Variables drag 1:1, rubber-band past the sheet edge, spring back on release.
- `src/vendor/canvas-ui/`: canvas-ui's Canvas component (vanilla WebGL build, MIT + Commons Clause, LICENSE.md alongside), used only for the paper texture behind the diagram. Loaded on idle; if WebGL is missing the sheet stays flat `--surface`. Keep its colours cool grey, never the warm presets.
- Parked: the interactive 3D desk lives on branch `feature/desk-models` (and in PR #3/#4 history). Henry parked it as not clean or professional enough; don't bring it back unless he asks.

## Design rules (from C:\Users\Lin\reports)
- No cream/terracotta palette, no all-caps labels, no 01/02/03 numbering, no fade-up on every section.
- One signature motion moment: the diagram's links drawing in on load. Everything else stays quiet.
- Honour `prefers-reduced-motion` in CSS and JS; animate transform/opacity (the diagram's stroke draw is the one exception: a tiny SVG, once).
- Interaction craft follows emilkowalski/skills (gestures, emil-design-eng): drags track 1:1 and are interruptible, hovers gated behind `(hover: hover) and (pointer: fine)`, buttons scale to 0.97 on press, touch targets >= 44 px.
- No mono eyebrow/kicker labels, no `→` on buttons, no middle-dot meta strings. Mono is only for the diagram.

## Theme: technical drawing (since PR #4)
- Paper `--bg #eef1f4`, ink `#16202b` hairlines, one accent `#1f4fd1`. The drafting grid appears only on the diagram sheet, not the whole page.
- Square corners, no drop shadows. Section headings sit in a left column with a small corner tick.
- Motion tokens in style.css: --fast 120ms feedback, --in 300ms ease-out, --out 200ms ease-in. Keep text contrast >= 4.5:1.

## Conventions
- Copy that describes Henry personally must be in his own voice: draft, then flag it in TODO.md for him to check.
