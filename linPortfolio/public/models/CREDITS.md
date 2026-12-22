# Model credits

## tux-cat.glb

- **Title:** Li Hua Tabby Cat
- **Author:** Polyfork
- **Source:** https://polyfork.dev/asset/li-hua-tabby-cat-ec5a38
- **Licence:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- **Changes:**
  - Recoloured from a striped tabby to a tuxedo: a deep grey body with a white bib, muzzle and paws. The texture, the green eyes and the whiskers are gone.
  - Simplified from 3,452 to 738 triangles and the normals dropped (the site shades it flat).
  - The Run clip is removed; Walk and Idle are kept as rotations only and resampled to 30 fps.
  - Quantized; 1.6 MB down to 61 KB.
  - In the site, procedural sit, nap, stretch and rub poses are laid over the clips, and an ink outline is drawn round it.
- **Script:** `design-studio/tools/cat-process.mjs` (glTF Transform and meshoptimizer).
