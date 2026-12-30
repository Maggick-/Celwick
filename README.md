# Celwick

An open-source desktop editor for short 2D animation. Draw each pose, reuse a rig, time a performance against a WAV, and animate the camera in the same shot. Celwick works offline on local project files.

**0.5 preview** · [Download](https://github.com/Maggick-/Celwick/releases/tag/v0.5.0-preview.1) · [Feature guide](docs/FEATURES.md) · [Roadmap](ROADMAP.md) · [Research](docs/RESEARCH.md) · [MIT license](LICENSE)

![Across the Ravine mid-leap, with separate drawing exposures, camera keys and layer controls](docs/ravine.png)

## Get the desktop editor

| Computer | Download | Launch |
| --- | --- | --- |
| Windows x64 | [Windows ZIP](https://github.com/Maggick-/Celwick/releases/download/v0.5.0-preview.1/Celwick-0.5.0-win32-x64.zip) | Extract the whole folder and open `Celwick.exe` inside it. |
| Apple silicon Mac | [Apple silicon ZIP](https://github.com/Maggick-/Celwick/releases/download/v0.5.0-preview.1/Celwick-0.5.0-darwin-arm64.zip) | Extract the archive and open `Celwick.app`. |
| Intel Mac | [Intel ZIP](https://github.com/Maggick-/Celwick/releases/download/v0.5.0-preview.1/Celwick-0.5.0-darwin-x64.zip) | Extract the archive and open `Celwick.app`. |

All builds are unsigned previews. The packaged Windows app passed the native file, export and close tests. The experimental Mac bundles were assembled on Windows. Both archives passed checks for processor architecture, executable permissions, framework links and app contents. They have not been launch-tested on macOS or notarized. If an unsigned package is blocked, use the [source instructions](#build-from-source).

[SHA-256 checksums](https://github.com/Maggick-/Celwick/releases/download/v0.5.0-preview.1/SHA256SUMS.txt) · [Two-second WebM sample](https://github.com/Maggick-/Celwick/releases/download/v0.5.0-preview.1/Across-the-Ravine.webm)

## Try five short shots

**Windward** opens on a fresh installation. Press **Space** to play. Use **File** to open any example. Save a named project to keep your changes.

| Open this example | Try this |
| --- | --- |
| [Windward](docs/editor.png) | Hide Scarf and replay. The birds update every four frames, the scarf every two. Press **N** to compare adjacent drawings on the selected layer. |
| Wind at the Window | Shift-drag curtain exposures 5–9 and press **Alt + →**. Undo, set In and Out and try half speed. Open **X-sheet** for a vertical view. |
| Sidelong Glance | Pick Mouth and open **Rig**. Use **1** or **2** to swap a linked drawing. Choose **Detach** before making a one-off change. Try rotating Head around its neck pivot. |
| Sync check | Listen for the two clicks and watch frames 13 and 85. Import a local WAV with **Audio** to try a different recording. Shift-click the waveform for markers. |
| Across the Ravine | Try frame 23. Pick Fox coat in the Palette, then use the pencil to recolor every pose. Press **C** and inspect the camera curve at frame 10. |

![Mouth drawings, parent links, pivots and template controls in Sidelong Glance](docs/rig.png)

## Animate from scratch

1. **File → New scene** sets the canvas, duration, frame rate and background. Draw with **B**. Choose Paint to color underneath ink. Use **A** to select a stroke, then drag a point.
2. Each cel holds until the next exposure. **F7** starts a blank and **F6** duplicates. Step 2 advances on twos. The drawing track stays independent of motion keys.
3. Import artwork or add layers. **V** moves the selected layer. **K** toggles a motion key. Rig controls parenting, pivots and saved drawings. Layer FX controls alpha masks, blend modes and camera parallax.
4. Press **Ctrl/⌘ S** to save. Export a still PNG, a ZIP of numbered PNGs, or a WebM with optional Opus audio. The export uses the full shot, original fps and camera framing.
5. See **Help → Keyboard shortcuts** and the [complete control guide](docs/FEATURES.md).

**Project compatibility.** Version 1 files migrate on open. Save a separate copy in the version 2 format before continuing. Keep named files for different shots. Local recovery has one slot. This preview supports up to 480 frames, 48 layers, one audio track, 32 MiB per project and 128 MiB per export. Lip sync uses manual drawing swaps. No automatic phoneme detection or inverse kinematics is included.

## Build from source

Install Git and Node.js 24 with npm, then run

```sh
git clone https://github.com/Maggick-/Celwick.git
cd Celwick
npm ci
npm start
```

| Command | Purpose |
| --- | --- |
| `npm test` | Run the project, transform, timing, audio and export tests. |
| `npm run test:studio` | Exercise six end-to-end workflows with an installed Google Chrome and temporary loopback servers. |
| `npm run test:desktop` | Test the real Electron shell with isolated user data and controlled native dialog responses. Set `CELWICK_TEST_APP` to an executable to test a packaged build. |
| `npm run preview` | Serve the renderer at [127.0.0.1:8758](http://127.0.0.1:8758/) for local Chrome development. |
| `npm run package` | Build for the host in `dist/0.5.0/`. On a Mac, append `-- x64` to target Intel. |
| `npm run package:mac-preview` | After packaging on Windows x64, assemble both experimental Mac ZIPs from checked Electron distributions. Requires Python 3. Set `PYTHON` to its path if needed. |
| `npm run format` | Apply the repository's formatting conventions. |

## Contributing

See [model.js](src/model.js) for file validation and exposure data, [timing.js](src/timing.js) for safe range moves, [rig.js](src/rig.js) for transforms and drawing links, [render.js](src/render.js) for compositing, [audio.js](src/audio.js) for the playback clock and [export.js](src/export.js) for ZIP and WebM output. The [desktop shell](desktop/main.cjs) exposes native dialogs to an isolated renderer. The [build workflow](https://github.com/Maggick-/Celwick/actions/workflows/desktop.yml) targets Windows x64 and both Mac processor families.

Include a small original scene or test and state the expected frame numbers. For project schema changes, preserve an older fixture and check its rendering after migration. The [research backlog](docs/RESEARCH.md) gives proposed improvements and ways to test each one.
