# TODO

Prune finished items; history lives in git. Items marked (Henry) need his input.

## In progress: wireframe theme (branch `feature/wireframe-theme`)
Request (Henry, 2026-12-15): "continue to improve until is a clean aesthetic portfolio website, the theme is engineering, clean minimalistic, wireframe, technology futuristic"
Follow-up request: "also add that it needs to have good UI UX, ie research into what makes a good UI UX website, animations, feedbacks and apply them"
Decisions:
- Technical-drawing look: cool off-white paper, faint grid, ink hairlines, one blueprint-blue accent (#1f4fd1). No dark+neon (cliché per reports).
- 3D: monochrome clay faces + ink edge lines; hovered/focused item shows its polygon wireframe in blue. Grid on wall/floor.
- Fonts: IBM Plex Sans + JetBrains Mono (Bricolage removed).
- Square corners, hairline borders, no drop shadows, corner tick marks on panels.
UX rules applied (from research, sources: NN/g animation-duration, progress-indicators, how-long-do-users-stay; Material motion tokens; WCAG 2.2 target size, non-text contrast; ARIA APG dialog):
- Hover/press feedback ~100-150 ms; panels in ~300 ms ease-out (0,0,0,1), out ~200 ms ease-in (0.3,0,1,1); nothing UI over 400 ms (camera glides exempt).
- Loading: scene takes >1 s, so show a moving indicator + text, not a static "Loading".
- Targets >= 24x24 px (aim 40+); controls and focus rings >= 3:1 contrast; text >= 4.5:1.
- Panels: move focus in on open, Esc closes, return focus to the opener on close; one persistent polite live region.
- Name, role, what I build and a contact/résumé CTA above the fold (users decide in 10-20 s).
- Reduced motion: listen for changes at runtime, not only on load.

## Phase 1: content
- [ ] (Henry) Project cards for the honours thesis (CLD GUI, QSEM, React Flow, HD), Fortus and Buddy: screenshot, role, stack, one outcome, links
- [ ] (Henry) Rewrite desk-item text in `src/content.js` in his own voice (Claude drafted it); check homelab and digicam details are true
- [ ] (Henry) Contact: email or contact button, résumé PDF link, "open to roles" line in the intro
- [ ] (Henry) Books: add more entries plus a `note` each, or hide the section
- [ ] Tighten About so it doesn't repeat the intro and desk text

## Phase 2: quality and performance
- [ ] 3D chunk is 564 KB (143 KB gzip). Named imports did NOT shrink it (WebGLRenderer pulls in most of three). It is lazy-loaded; only revisit if mobile load is slow after deploy.
- [ ] Test on a real phone and with OS reduced-motion on (only checked in 390 px iframes; reduced motion checked by reading code, not emulated)
- [ ] (Henry) og:image (a 1200x630 screenshot) and canonical URL, once the domain is known

## Phase 3: ship
- [ ] (Henry) Choose host (Vercel / Netlify / GitHub Pages); set root dir to `linPortfolio`
- [ ] After deploy, add the live URL to LinkedIn and GitHub

## Later / optional
- Swap primitive desk objects for Blender GLB models
- Light analytics (e.g. Plausible)
