# CLAUDE.md updates for feature/model-look (drafts, not applied)

These are drafts for Henry or the designer to apply to `linPortfolio/CLAUDE.md`. I don't edit CLAUDE.md myself.

## fire.js paragraph (line 18): replace one sentence

Old:
> Flames, smoke, spray and extinguishers are one instanced teardrop mesh with a colour per instance; the stands are static, all in ring band 3 (`userData.band`) so they add no draw calls.

New:
> Flames, smoke and spray are one instanced teardrop mesh with a colour per instance. The extinguishers are a second instanced mesh (`BOTTLE`: one merged, vertex-coloured bottle with a valve head, lever and hose; no shadow, no edges), one instance per stand or carried bottle. The stands are static, all in ring band 3 (`userData.band`), so they add no draw calls.

## Possible new bullet: model craft (only if wanted)

> - Model detail follows one bar: fewer, bolder parts that read at overview zoom. A detail that only shows in a close-up, or adds edge-line clutter, is left out (hub caps, door pillars, grille slats). Small parts don't cast shadows, and lamps and glass are `noEdges`. Side profiles (the car's glasshouse, the van's windscreen) are `ExtrudeGeometry` prisms from a `Shape` with no bevel, which cost fewer triangles than stacked rounded boxes.

## Dev hooks (add to the dev hooks list, if there is one)

> `__world.drones()` gives where the courier and fly-by drones are (null if hidden). `__world.cars()` gives the passing traffic now, by kind and place.
