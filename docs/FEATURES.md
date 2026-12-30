# Celwick feature inventory

Celwick is a desktop editor for short 2D shots. The central design choice is to give each layer two independent tracks. An **exposure** says which drawing is visible and how long it holds. A **motion key** controls where that drawing appears. An artist can keep a face still through a blink, or move a bird across the screen while changing its wings every four frames.

Celwick uses its own project format. Its workflow reference is Toon Boom Harmony, which brings traditional animation, cutout work, timing and compositing into the same scene editor. [Harmony Premium overview](https://docs.toonboom.com/help/harmony-27/premium/about/about.html)

## P0 · First editor (v0.1)

| Area | What an artist can do |
| --- | --- |
| Scene setup | Start a shot with a canvas size, frame count, frame rate and solid or transparent background. Open the original 48-frame **Windward** example to explore mixed timing. |
| Drawing | Pan, zoom and toggle composition guides. Use a pressure-sensitive brush, eraser, line, rectangle, ellipse and contiguous fill. Adjust size and opacity, pick a swatch or sample a color. |
| Artwork | Bring in PNG, JPEG or WebP artwork as a layer. The editor fits it to the canvas and embeds a PNG in the project. Rename, duplicate, reorder, hide and lock layers or adjust their opacity. |
| Frame-by-frame animation | Draw on a held frame to start a new exposure. Insert a blank cel (F7), duplicate a drawing (F6), copy and paste cels, and compare adjacent drawings with tinted onion skins (N). |
| Motion | Drag a layer to key its position. Add or remove a motion key (K). Scale uniformly and rotate about the canvas center. Use a hold, linear interpolation or smooth easing between poses. |
| Timing and review | Scrub, step with the arrow keys, play (Space) and loop the shot (L). Zoom the timeline and drag cel starts and motion keys independently. Undo and redo edits. |
| Project safety | Save and reopen a versioned `.celwick` file locally. Local recovery helps after an interruption. Save a separate project file for anything you want to keep. |
| Delivery | Export a current-frame PNG, a ZIP of numbered PNGs or a silent WebM movie. PNG retains transparency. WebM uses a white matte and requires VP9 or VP8 encoding support. |
| Desktop builds | Run the Electron editor offline. The build workflow targets Windows x64 and macOS on Apple silicon and Intel. Packages are unsigned. |

### What fits in a first project

The v1 reader accepts 1–480 frames at 1–60 fps, up to 48 layers and 64–2,560 pixels per side. At 24 fps that gives 20 seconds per shot. Files are limited to 32 MiB per project and 128 MiB per export. A long PNG sequence can reach the export limit even when its source project is small.

The editor stores drawing strokes and rasterizes them for playback. Individual vector paths cannot yet be edited. Copies are independent drawings. A mouth change currently requires drawing or pasting a cel, and moving the head requires adjusting its component layers separately. There is no audio track.

## Priorities after the first editor

| Priority | Artist's task | Required capabilities |
| --- | --- | --- |
| P1 | Time a hand-drawn action | Draw on ones, twos or fours with automatic advance. Loop a range, change several holds together, shift drawings safely and inspect exposures in a sheet. |
| P1 | Pose a reusable character | Set pivots, parent parts, group layers and save reusable rigs. Link drawings to a named library, swap mouths, eyes and hands, and detach a single instance for a one-off pose. |
| P1 | Perform a line of dialogue | Import local sound, display a waveform, scrub by ear, add markers, offset clips and export synchronized sound. Time mouth swaps separately from blinks and gestures. |
| P2 | Clean up and paint | Select and reshape strokes, stabilize lines, tune pen pressure, close small fill gaps, reuse named palettes and separate ink from color. |
| P2 | Stage and finish a shot | Animate a camera, adjust curves and motion paths, pan across oversized backgrounds, use masks and blend modes, and preview the final crop. |
| P2 | Exchange and deliver work | Stream large image sequences, import layered artwork, package reusable assets, relink missing media and render multiple shots unattended. |
| P2 | Ship reliable desktop releases | Version project migrations, test recovery and tablet input, support keyboard navigation and remapping, and distribute signed builds. |

The [roadmap](../ROADMAP.md) breaks these priorities into testable milestones.
