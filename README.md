# Celwick

An open-source desktop editor for 2D animation on Windows and macOS. Draw poses, animate a cutout rig, synchronize dialogue, and assemble shots in a local sequence. The editor works offline. The source is [MIT licensed](LICENSE).

**[Download Celwick 1.3 RC1](https://github.com/Maggick-/Celwick/releases/tag/v1.3.0-rc.1)** · [Feature guide](docs/FEATURES.md) · [Watch Petal · 2 seconds](https://github.com/Maggick-/Celwick/releases/download/v1.3.0-rc.1/Petal.webm) · [Roadmap](ROADMAP.md) · [Research](docs/RESEARCH.md)

![Petal in Celwick with the falling petals, swinging lantern and ribbon on separate layers](docs/petal.png)

## Get the desktop editor

| Computer | Downloads | Status |
| --- | --- | --- |
| Windows x64 | [Portable ZIP](https://github.com/Maggick-/Celwick/releases/download/v1.3.0-rc.1/Celwick-1.3.0-rc.1-win32-x64.zip) · [Setup](https://github.com/Maggick-/Celwick/releases/download/v1.3.0-rc.1/Celwick-1.3.0-rc.1-win32-x64-Setup.exe) | Extract the full folder and open `Celwick.exe`. The portable app passed local testing. The installer compiled and awaits a clean install test. |
| Apple silicon Mac | [Mac arm64 ZIP](https://github.com/Maggick-/Celwick/releases/download/v1.3.0-rc.1/Celwick-1.3.0-rc.1-darwin-arm64.zip) | Experimental. Archive structure and architecture checked on Windows. |
| Intel Mac | [Mac x64 ZIP](https://github.com/Maggick-/Celwick/releases/download/v1.3.0-rc.1/Celwick-1.3.0-rc.1-darwin-x64.zip) | Experimental. Archive structure and architecture checked on Windows. |

**All builds are unsigned.** Mac packages have not been launched on macOS or notarized. If your system blocks a candidate, use the [source build](#build-from-source). Review the [validation report](docs/VALIDATION.md) and [checksums](https://github.com/Maggick-/Celwick/releases/download/v1.3.0-rc.1/SHA256SUMS.txt).

**Keep your originals.** Opening version 1, 2 or 3 projects migrates them to version 4 in memory. Save to a new file. Earlier releases cannot read version 4. **File → Recover a scene…** lists up to ten recent sessions stored on this device. Use named project files as your primary copies.

## Try the new tools

Open **File → Open Petal**, press **Space** and stop at frame 23. The lantern swings over a mountain lake. Each gust of petals can be regenerated from its seed. The ribbon has a painted seam and an editable bend. Select **Particles · petal → Layer FX → Particles…**, reverse the drift and bake a second take.

| Workflow | First exercise |
| --- | --- |
| [Character contacts](docs/POSES11.md) | In **Cable Car**, move just the strap at frame 13. Watch the hand follow it. Adjust the elbow limit and check the reach warning. |
| [Hand-drawn animation](docs/ART13.md) | Match corners on two contours. Paint cloth influence, adjust curl and bake a revised loop on a copy. Compare poses using tagged onion skins and shift and trace. |
| [Backdrops and lighting](docs/STUDIO13.md) | Snap street lines to two vanishing points. Import an OpenRaster background. Give the fox a moonlit edge, then save the lighting setup for another shot. |
| [Story review and editorial](docs/BOARD12.md) | Press **Q → Try example**. Approve a cut, change its trim, print a PDF and exchange a timeline with WebM proxies. |
| [Render queue](docs/STUDIO13.md#pause-a-batch-and-resume-it-later) | Pause an export, reopen the board and reuse completed frames. Save a ZIP in cut order. |
| [Dialogue and timing](docs/PERFORMANCE.md) | In **Sidelong Glance**, select Mouth and open **Cues… → Try sample**. Pin a hand-timed closure. Mix two WAVs for WebM. |

![Editing the fox's moonlight setup with a preview and connected operations](docs/lighting.png)

## Animate from scratch

1. **File → New scene** sets the canvas, duration, fps and background. Draw with **B**. Paint goes beneath ink. Choose **A** to edit a stroke.
2. Each cel holds until the next exposure. **F7** starts a blank and **F6** duplicates. Step 2 advances on twos. Shift-drag a range across layers, then use **Alt + →** to shift one frame.
3. Press **V** to move a layer or **C** for the camera. **K** toggles a key. Open **Rig** for parenting, pivots and saved drawings. **Space** plays the shot.
4. **Ctrl/⌘ S** saves the scene. **X** opens export. **Help → Customize shortcuts** changes letter commands. See the [complete inventory](docs/FEATURES.md).

The candidate supports 480 frames, 48 layers, two WAV tracks and 32 MiB per scene. Boards store up to 64 cuts in 96 MiB. Desktop PNG archives stream to disk up to the ZIP32 limit. Other exports support 128 MiB. Mouth cues come from manual timing or CSV, JSON and Rhubarb files. Speech recognition is external.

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
| `npm run test:studio` | Exercise eighteen end-to-end workflows with an installed Google Chrome and temporary loopback servers. |
| `npm run test:desktop` | Test the real Electron shell with isolated user data and controlled native dialog responses. Set `CELWICK_TEST_APP` to an executable to test a packaged build. |
| `npm run preview` | Serve the renderer at [127.0.0.1:8758](http://127.0.0.1:8758/) for local Chrome development. |
| `npm run package` | Build for the host in `dist/1.3.0-rc.1/`. On a Mac, append `-- x64` to target Intel. |
| `npm run package:mac-preview` | After packaging on Windows x64, assemble both experimental Mac ZIPs from checked Electron distributions. Requires Python 3. Set `PYTHON` to its path if needed. |
| `npm run profile` | Measure render submission, frame pacing and JS heap samples on the fox scene. |
| `npm run package:windows-zip` | Archive the packaged Windows x64 app and verify it with Python 3. |
| `npm run package:installer` | Build a native installer. See [toolchain and signing instructions](docs/INSTALLERS.md). |
| `npm run format` | Apply the repository's formatting conventions. |

## Contributing

See [model.js](src/model.js) for file validation and exposure data, [timing.js](src/timing.js) for safe range moves, [rig.js](src/rig.js) for transforms and drawing links, [render.js](src/render.js) for compositing, [audio.js](src/audio.js) for the playback clock and [export.js](src/export.js) for ZIP and WebM output. The [desktop shell](desktop/main.cjs) exposes native dialogs to an isolated renderer. The [build workflow](https://github.com/Maggick-/Celwick/actions/workflows/desktop.yml) targets Windows x64 and both Mac processor families.

Include a small original scene or test and state the expected frame numbers. For project schema changes, preserve an older fixture and check its rendering after migration. The [research backlog](docs/RESEARCH.md) gives proposed improvements and ways to test each one.
