# TODO

Prune finished items; history lives in git. Items marked (Henry) need his input.

## Phase 1: content
- [ ] (Henry) Copy in `src/content.js` marked DRAFT: the 3D printer and console text. Check the rest is your voice, including the About text on the `henry` item and the Fortus stack (React Native, Expo, Victory Native, TypeScript: is that right?).
- [ ] (Henry) Thesis and Buddy, marked DRAFT: check the points and captions are your voice. The road-congestion diagram in the screenshots is a made-up sample; swap in one of your own if you have a better one.
- [ ] (Henry) Intro card copy in `index.html` (#intro, marked DRAFT): the h1 line reuses your About sentence; the line on Boeing and UQ is new (Dec 2026). Check it's your voice, and that you're happy naming Boeing there. Also the few words beside each project there (`short` in `src/content.js`, reworded from what the entries say).
- [ ] (Henry) Project details: screenshots, links (repos, demos), one outcome each, for Fortus, Buddy, Fit-Quest and Blockchain Buster. The thesis has screenshots, a live demo and a code link; Buddy has screenshots.
- [ ] (Henry) Boeing Australia shows title and dates only, by choice (defence work). Add points in `experience` in `src/content.js` only if there is something you can share publicly.
- [ ] (Henry) Check the lines taken from your résumé (Dec 2026) in `src/content.js`: the Buddy, Fit-Quest and Blockchain Buster points, VoteSwiper under education, and the skills. Its heading line on the noticeboard entry now says "Jobs, study, awards and skills".
- [ ] (Henry) Résumé PDF link and an "open to roles" line in the `henry` entry.
- [ ] (Henry) New wording, marked DRAFT: Buddy's description, and Blockchain Buster's result. It said "top accuracy of about 92%"; the notebook's 92% is recall (accuracy was 99%), so it now gives recall and precision. Check that, and your résumé.
- [ ] (Henry) The loading screen's jokes, all DRAFT: `JOKES` in `src/loader.js` (and the first one in `index.html`). Cut or add as you like.
- [ ] (Henry) This website's own floor (`#/how-site`): the `story` and `steps` of `how-site` in `src/content.js` are DRAFT, with the reasons (`why`) in your voice. Check them, above all Change (it names Claude Code) and Publish. If the floor works for you, the other projects can each get one; Fit-Quest and Buddy need the facts below first.
- [ ] (Henry) The room below the lab: `builds` in `src/content.js` is all DRAFT. Check each step is right and in your voice, above all Fit-Quest (written only from your résumé points; the repo isn't public), your part in Buddy, and the line saying this site was built with Claude Code. Boeing and Fortus are left out on purpose. To add: your own part in Buddy, Fit-Quest and Blockchain Buster; how Fit-Quest's EC2 backend was deployed and what its API was written in; anything you can link or show for those two; and why this site left Next.js.
- [ ] (Henry) Books: add more, with a `note` each, or drop them from the desk panel.

## Phase 2: quality and performance
- [ ] Test on a real phone: pan, pinch zoom, tapping labels, the bottom sheet, dragging thesis diagram variables, and the thesis demo (adding, moving and linking variables by touch). (Only checked in a 390 px iframe.)
- [ ] Turn on OS reduced motion on a real device and check the still frame and that camera moves jump. (Checked in emulated headless Chrome; in dev, `?motion` ignores the setting.)
- [ ] Check load time on a real phone. A frame is ~52 draw calls (cap 80) and ~150k triangles at the overview, peaking at ~161.4k (guide 164k).

## Phase 3: ship
- [ ] (Henry) Add the live URL, https://heng-yilin.github.io/Portfolio/, to LinkedIn and GitHub

## Later / optional
- Parked: 3D desk on `feature/desk-models`, causal-loop hero on `feature/loop-hero`.
- Cars (detailing, PPF) could be one more object, e.g. a giant car with workers polishing it.
