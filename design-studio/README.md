# Design studio

Claude's working space for modelling and visual design on the portfolio.
Nothing in here ships. Changes that ship go into `linPortfolio/` on a feature branch,
and every model change goes to Henry as a before/after (see `linPortfolio/CLAUDE.md`, Originality).

- `compare/`: the composed before/after sheets sent for review, one folder per change. Local only (ignored): delete a change's folder once that branch is pushed and merged.
  (Before on the left, After on the right, same spots, 1400×900 window, saved at half size).
- `shots/`: dated reference screenshots (`YYYY-MM-DD-<what>.png`). The raw frames behind each
  comparison go in `shots/<task>/` and are gitignored: rerun `tools/shot.mjs` to regenerate them.
- `notes/`: design audits, direction notes and drafts (CLAUDE.md drafts live here, not in CLAUDE.md).
- `studies/`: throwaway sketches and model experiments before they go into `src/world/`.
- `tools/`: `shot.mjs` and its spot files.

Read alongside `linPortfolio/CLAUDE.md` (stack, theme, originality and design rules) and `references/`.

## Shooting a before/after

Run a dev server for each side (for example the change on :5180, the base on :5181), then from `tools/`:

```sh
node shot.mjs "http://localhost:5181/?motion" ../shots/<task> before <spots>.json --wait 25000 > ../shots/<task>/before.json
node shot.mjs "http://localhost:5180/?motion" ../shots/<task> after  <spots>.json --wait 25000 > ../shots/<task>/after.json
node shot.mjs "http://localhost:5180/" ../shots/<task> after-still none.json --wait 20000 --reduce   # reduced-motion still
```

A spot is `{ "name", "t", "look": [x, z, half] }`: it seeks the world clock to `t` and puts the camera at `look`.
Each run writes `<prefix>-<name>.png` and prints JSON with draw calls and triangles per spot, the overview
stats, and the dev checks' logs ([feet], [launch], [truck sweep], [drone sweep], [traffic], [budget]).
