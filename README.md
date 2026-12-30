# Celwick

An open-source 2D animation editor for Windows and macOS. Draw frame by frame, move layered artwork between poses, or combine both in a shot. Celwick works offline and keeps projects on your computer.

![Celwick showing the six layers and independent timing of the original Windward scene](docs/editor.png)

**v0.1.0 · Early preview** &nbsp; [Feature inventory](docs/FEATURES.md) · [Roadmap](ROADMAP.md) · [Releases](https://github.com/Maggick-/Celwick/releases) · [MIT license](LICENSE)

## Try the editor

Download the [first preview](https://github.com/Maggick-/Celwick/releases/tag/v0.1.0-preview.1) or [watch the two-second Windward render](https://github.com/Maggick-/Celwick/releases/download/v0.1.0-preview.1/Windward.webm). The Windows app was tested on Windows. The experimental Mac archives were assembled on Windows and checked for their CPU architecture, executable permissions, links and contents. They have not been launch-tested on macOS. All three builds are unsigned.

| Computer | Package | Launch |
| --- | --- | --- |
| Windows x64 | [Download ZIP](https://github.com/Maggick-/Celwick/releases/download/v0.1.0-preview.1/Celwick-0.1.0-win32-x64.zip) | Extract the whole folder, then open `Celwick.exe` inside it. |
| Apple silicon Mac | [Download ZIP](https://github.com/Maggick-/Celwick/releases/download/v0.1.0-preview.1/Celwick-0.1.0-darwin-arm64.zip) | Extract the archive and open `Celwick.app`. |
| Intel Mac | [Download ZIP](https://github.com/Maggick-/Celwick/releases/download/v0.1.0-preview.1/Celwick-0.1.0-darwin-x64.zip) | Extract the archive and open `Celwick.app`. |

If your operating system blocks an unsigned build, use the [source instructions](#build-from-source). [SHA-256 checksums](https://github.com/Maggick-/Celwick/releases/download/v0.1.0-preview.1/SHA256SUMS.txt) are available for all three packages. The [Desktop workflow](https://github.com/Maggick-/Celwick/actions/workflows/desktop.yml) builds development snapshots from source.

### First exercise · Change the wind

1. Press **Space** to play **Windward**, the included two-second shot. If a local draft opens, save it and choose **File → Open Windward example**.
2. Pause, then step with **←** and **→**. The scarf changes on twos and the birds on fours. Hide the Scarf layer with its eye button to see how much the tails contribute to the movement. Show it again.
3. Drag the dot at frame 3 on the Scarf row to frame 4. Watch the first drawing hold one frame longer. Press **Ctrl/⌘ Z** to restore the timing.
4. Select Birds and go to frame 24. Press **V**, then drag upward on the canvas. The first pose stays at frame 1, and new diamonds mark the motion. The wing drawings keep their own timing.
5. Save a `.celwick` file, then choose **Export**. Try a single PNG, a ZIP of all 48 PNG frames, or a silent WebM video. Guides and onion skins stay out of the render.

### Draw your own shot

Choose **File → New scene** and set the dimensions, background, frame count and fps. Press **B** to draw. A cel holds until another cel starts. Drawing inside a hold splits it at that frame and preserves the earlier frames. Use **F7** for a blank cel, **F6** for a copy, and **N** for red and blue onion skins. **Help → Keyboard shortcuts** lists the other controls.

Import a PNG, JPEG or WebP with **File → Import image**. It starts on the current frame in a separate layer. Use **V** for position, uniform scale, rotation and interpolation. Motion keys use the center of the canvas as their pivot.

The local recovery slot follows the most recently edited scene. Save named project files to keep separate versions. The bundled example uses original artwork drawn in code. Its layers can be retimed, transformed, painted over or erased. The individual paths do not have editable control points.

## Build from source

Install Git and Node.js 24 with npm. From a terminal in a directory you own, run

```sh
git clone https://github.com/Maggick-/Celwick.git
cd Celwick
npm ci
npm start
```

| Command | Purpose |
| --- | --- |
| `npm test` | Run model, validation, timing and export tests. |
| `npm run test:desktop` | Exercise Electron isolation, native file I/O and close protection in a temporary profile. |
| `npm run test:editor` | Test real editing and exports in an installed Google Chrome with a temporary loopback server. |
| `npm run preview` | Serve the renderer at [127.0.0.1:8758](http://127.0.0.1:8758/) for Chrome development. |
| `npm run package` | Build a portable app for the host platform and architecture in `dist/`. On macOS, use `npm run package -- x64` to target Intel. |

## Scope and contributions

The editor supports short scenes of up to 480 frames, 48 layers and 2,560 pixels per side. Project files are limited to 32 MiB and exports to 128 MiB. The fill tool affects connected pixels of the same color on the active cel. There is no audio timeline, parent rig, automatic lip sync or camera animation yet. The [roadmap](ROADMAP.md) gives each milestone a small acceptance scene.

The renderer uses ES modules and Canvas 2D. Start with [model.js](src/model.js) for exposures and transforms, [render.js](src/render.js) for drawing and compositing, [timeline.js](src/timeline.js) for retiming and [export.js](src/export.js) for delivery. The [Electron shell](desktop/main.cjs) provides the native file dialogs. The versioned JSON project stores strokes, drawing exposures, embedded images and motion keys separately.

Contributions are welcome. Include a reproducible shot or test for timing changes. Please share only artwork you have permission to redistribute.
