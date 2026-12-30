# Celwick

An open-source desktop editor for 2D animation on Windows and macOS. Draw frame by frame, pose a cutout rig and move a camera through painted sets. Time your dialogue, compare revisions and deliver an edit with its media. The editor works offline. The source is [MIT licensed](LICENSE).

**[Download Celwick 2.1 RC1](https://github.com/Maggick-/Celwick/releases/tag/v2.1.0-rc.1)** · [Feature guide](docs/FEATURES.md) · [Watch The Signal · 3 seconds](https://github.com/Maggick-/Celwick/releases/download/v2.1.0-rc.1/The-Signal.webm) · [Roadmap](ROADMAP.md) · [Research](docs/RESEARCH.md)

![The Signal with the camera, top view and a hinged prop](docs/signal.png)

## Get the desktop editor

| Computer | Downloads | Status |
| --- | --- | --- |
| Windows x64 | [Portable ZIP](https://github.com/Maggick-/Celwick/releases/download/v2.1.0-rc.1/Celwick-2.1.0-rc.1-win32-x64.zip) · [Setup](https://github.com/Maggick-/Celwick/releases/download/v2.1.0-rc.1/Celwick-2.1.0-rc.1-win32-x64-Setup.exe) | Extract the full folder and open `Celwick.exe`. The portable app passed local testing. The installer compiled and awaits a clean install test. |
| Apple silicon Mac | [Mac arm64 ZIP](https://github.com/Maggick-/Celwick/releases/download/v2.1.0-rc.1/Celwick-2.1.0-rc.1-darwin-arm64.zip) · [Installer](https://github.com/Maggick-/Celwick/releases/download/v2.1.0-rc.1/Celwick-2.1.0-rc.1-darwin-arm64-Setup.pkg) | Native packaged application smoke test passed. |
| Intel Mac | [Mac x64 ZIP](https://github.com/Maggick-/Celwick/releases/download/v2.1.0-rc.1/Celwick-2.1.0-rc.1-darwin-x64.zip) · [Installer](https://github.com/Maggick-/Celwick/releases/download/v2.1.0-rc.1/Celwick-2.1.0-rc.1-darwin-x64-Setup.pkg) | Native packaged application smoke test passed. |

**All builds are unsigned.** Mac builds have not been notarized. Installation, upgrades and removal still need testing. If your system blocks a candidate, use the [source build](#build-from-source). Review the [validation report](docs/VALIDATION.md) and [checksums](https://github.com/Maggick-/Celwick/releases/download/v2.1.0-rc.1/SHA256SUMS.txt).

**Keep your originals.** Celwick reads project versions 1–6 and writes version 6. Save to a new file. Earlier releases cannot read version 6. Set files now use version 2. **File → Recover a scene…** lists up to ten recent sessions stored on this device. Use named project files as your primary copies.

## Shoot a scene in 2.5D

Choose **File → Open The Signal · 2.5D** and press **Space**. At frame 32 the camera cuts from the harbor to a crate on the pier. At frame 44 a light rises through the open lid. Select **Card stage** and choose **Freight · three views**.

| Stage tab | What to try |
| --- | --- |
| [Sets](docs/SETS18.md) | Turn the whole jetty around its pivot. Set the shelf height once for multiple props. Preview updates to linked shots and keep a local variant. |
| [Space](docs/SPACE19.md) | Scrub the lid angle. Move a character behind the front plank. Project a painting or give it shallow relief. |
| [Camera](docs/CAMERA20.md) | Switch takes, track the crate, change focus or adjust the impact on the lid. |
| [Output](docs/EXCHANGE21.md) | Hold a version and wipe between moves. Export the editable Blender stage, card IDs, linear depth or numbered PNGs with handles and an OTIO timeline. |

## Build a shot from painted cards

Choose **File → Open Tidewatch · Cards** and press **Space**. Stop on frame 36 and open **Card stage**. Select the crate and drag it in the picture. Move its amber dot on the top view to change the depth. The crate has separate front, side and top paintings. The gulls use short animation strips and their own motion keys.

Start a new shot to use your own images. Choose **Card stage → + Images** for individual pictures, or **Import folder…** for a location kit. Select a background and choose **Fit backdrop to camera move**. Add a cutout in front of the cels, choose a **Truck** or **Dolly in** preset and save a four-view check. Read [the illustrated card guide](docs/CARDS.md) for the input conventions, camera and set format.

![Tidewatch playing in Celwick](docs/tidewatch.png)

## Try the other tools

| Workflow | First exercise |
| --- | --- |
| [Timing and retakes](docs/RETAKES.md) | On the fox leap, mark two contacts, shift a run of drawings with a tapered correction and print the timing sheet. |
| [Acting](docs/ACTING.md) | In **Firefly**, adjust a pose with a nine-position control. Let the eyes lead the head. Try **Double Strap** to transfer a moving grip. |
| [Contact and tracing](docs/POSES11.md) | Move the strap at frame 13 in **Cable Car**. Check the reach limit. Compare tagged drawings with shift and trace. |
| [Ink and color](docs/INK.md) | Register scans against two shared points, create an editable fill boundary and change a swatch on just one instance of a rig. |
| [Hand-drawn effects](docs/ART13.md) | In **Petal**, reverse the wind, rebake on a copy and paint the influence on a pinned ribbon. |
| [Lighting](docs/STUDIO13.md) | Import a layered OpenRaster background. Give the fox a moonlit edge and save the recipe. |
| [Dialogue](docs/ACTING.md#generate-mouth-cues) | Generate opening and closing suggestions from the level of a local WAV. Protect hand-timed closures. [Import external cues](docs/PERFORMANCE.md) for phoneme timing. |
| [Review and delivery](docs/EDITORIAL17.md) | Press **Q → Try example**. Compare a retake, dissolve between shots, add a dialogue stem and refresh the proxy folder. [Pause a batch render](docs/STUDIO13.md#pause-a-batch-and-resume-it-later) and resume verified frames. |

![Mixing a facial expression in Firefly](docs/pose-mixer.png)

## Animate from scratch

1. **File → New scene** sets the canvas, duration, fps and background. Draw with **B**. Paint goes beneath ink. Choose **A** to edit a stroke.
2. Each cel holds until the next exposure. **F7** starts a blank and **F6** duplicates. Step 2 advances on twos. Shift-drag a range across layers, then use **Alt + →** to shift one frame.
3. Press **V** to move a layer or **C** for the camera. **K** toggles a key. Open **Rig** for parenting, pivots and saved drawings. **Space** plays the shot.
4. **Ctrl/⌘ S** saves the scene. **X** opens export. **Help → Customize shortcuts** changes letter commands. See the [complete inventory](docs/FEATURES.md).

The candidate supports 480 frames, 48 drawing layers, 192 image cards, two WAV tracks and 32 MiB per scene. Boards store up to 64 cuts in 96 MiB. Desktop PNG archives stream to disk up to the ZIP32 limit. Other exports support 128 MiB. The built-in WAV analyzer measures volume. Speech recognition is external.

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
| `npm run test:studio` | Exercise 28 end-to-end workflows with an installed Google Chrome and temporary loopback servers. |
| `npm run test:desktop` | Test the real Electron shell with isolated user data and controlled native dialog responses. Set `CELWICK_TEST_APP` to an executable to test a packaged build. |
| `npm run preview` | Serve the renderer at [127.0.0.1:8758](http://127.0.0.1:8758/) for local Chrome development. |
| `npm run package` | Build for the host in `dist/2.1.0-rc.1/`. On a Mac, append `-- x64` to target Intel. |
| `npm run package:mac-preview` | After packaging on Windows x64, assemble both experimental Mac ZIPs from checked Electron distributions. Requires Python 3. Set `PYTHON` to its path if needed. |
| `npm run profile` | Measure render submission, frame pacing and JS heap samples on the fox scene. |
| `npm run package:windows-zip` | Archive the packaged Windows x64 app and verify it with Python 3. |
| `npm run package:installer` | Build a native installer. See [toolchain and signing instructions](docs/INSTALLERS.md). |
| `npm run format` | Apply the repository's formatting conventions. |

## Contributing

See [model.js](src/model.js) for file validation and exposure data, [timing.js](src/timing.js) for safe range moves, [rig.js](src/rig.js) for transforms and drawing links, [render.js](src/render.js) for compositing, [audio.js](src/audio.js) for the playback clock and [export.js](src/export.js) for ZIP and WebM output. The [desktop shell](desktop/main.cjs) exposes native dialogs to an isolated renderer. The [build workflow](https://github.com/Maggick-/Celwick/actions/workflows/desktop.yml) targets Windows x64 and both Mac processor families.

Include a small original scene or test and state the expected frame numbers. For project schema changes, preserve an older fixture and check its rendering after migration. The [research backlog](docs/RESEARCH.md) gives proposed improvements and ways to test each one.
