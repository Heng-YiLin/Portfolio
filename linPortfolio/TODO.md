# TODO

Prune finished items; history lives in git. Items marked (Henry) need his input.

## Phase 1: content
- [ ] (Henry) Project cards for the honours thesis (CLD GUI, QSEM, React Flow, HD), Fortus and Buddy: screenshot, role, stack, one outcome, links
- [ ] (Henry) Rewrite desk-item text in `src/content.js` in his own voice (Claude drafted it); check homelab and digicam details are true
- [ ] (Henry) Contact: email or contact button, résumé PDF link, "open to roles" line in the intro
- [ ] (Henry) Books: add more entries plus a `note` each, or hide the section
- [ ] (Henry) Check the About section draft in `index.html` (Claude rewrote it to stop repeating the intro and desk hobbies): is the voice yours, and is "leading a small crew… leave things easy for the next person" how you'd describe yourself? Buddy was dropped from About until it has a project card.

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
