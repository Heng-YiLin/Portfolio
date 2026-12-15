# TODO

Prune finished items; history lives in git. Items marked (Henry) need his input.

## Phase 0: protect the work
- [ ] Commit desk-scene work on `feature/desk-scene` and push the branch

## Phase 1: content
- [ ] (Henry) Project cards for the honours thesis (CLD GUI, QSEM, React Flow, HD), Fortus and Buddy: screenshot, role, stack, one outcome, links
- [ ] (Henry) Rewrite desk-item text in `src/content.js` in his own voice (Claude drafted it); check homelab and digicam details are true
- [ ] (Henry) Contact: email or contact button, résumé PDF link, "open to roles" line in the intro
- [ ] (Henry) Books: add more entries plus a `note` each, or hide the section
- [ ] Tighten About so it doesn't repeat the intro and desk text

## Phase 2: quality and performance
- [ ] Shrink the 3D chunk: `desk.js` builds to 560 KB (142 KB gzip) because of `import * as THREE`; use named imports
- [ ] Browser test: desktop, phone width, reduced motion, WebGL off (fallback), keyboard (Esc, Tab)
- [ ] A11y: focus moves into/out of item panel, visible focus on close button, contrast on `--bg #e9ece8`
- [ ] Head metadata: favicon, Open Graph/Twitter tags + og:image, canonical URL

## Phase 3: ship
- [ ] (Henry) Choose host (Vercel / Netlify / GitHub Pages); set root dir to `linPortfolio`
- [ ] PR `feature/desk-scene` into `main`, then add the live URL to LinkedIn and GitHub

## Later / optional
- Swap primitive desk objects for Blender GLB models
- Light analytics (e.g. Plausible)
