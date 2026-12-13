# Sacred Grid — Wub / X cut

A 20-second, 1080 × 1350, 30 fps in-feed performance. Lead with the art,
not a UI or a title card. Green Flower, the original grid renderer and its
F181 response, a custom 144 BPM half-time score in F minor. No stock assets.

| Frames | Picture / sound |
| --- | --- |
| 0–99 | Pull out from the lit seed into a sixfold rose. Chimes, sub and a snare pickup. |
| 100–299 | First drop. Wobble drives the lens; Fourier bins drive the orbits. Dive into the dial on the turnaround. |
| 300–499 | Amber tenfold answer, triplet bass, half-time snare and a final accelerating fill. |
| 500–599 | Resolve to the blue flower and a sustained chord. Hold SACRED-GRID.ART in gold below it, then return to the seed. |

Keep the address within the central 80% of the frame width. Use the browser's
Liberation Serif or serif fallback. Music, drum cues and camera share a 48 kHz
sample clock (1,600 samples/frame).

## Render

With the project's npm dependencies, Playwright (Chromium) available to Node
and FFmpeg with libx264 and AAC on PATH, run from the repository root:

```sh
node motion/wub/render.cjs --preview  # six quick composition stills, not continuous feedback
node motion/wub/render.cjs            # full sequential render with pre-roll
```

If using a standalone Playwright CLI, set NODE_PATH to its node_modules
folder. The upload file is `motion/wub/out/Sacred-Grid-Wub-X.mp4`.
The generated bundle, stills, raw audio and MP4 stay outside the site build.
