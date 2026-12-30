# Celwick 2.1.0-rc.1 validation report

30 December 2026. [Native builds and platform tests](https://github.com/Maggick-/Celwick/actions/runs/52824649306) passed on Windows x64, Apple silicon and Intel Mac. These artifacts come from the application commit eaac273. The follow-up documentation and expanded native test do not change the packaged source.

| Check | Observed outcome |
| --- | --- |
| Core tests | 172 passed locally with Node 24. Tests include migration to version 6, shared revisions, numbered gaps, camera cuts, UV projection, linked looks and cancellation. |
| Chrome | 28 workflows passed with `npm run test:studio` using local loopback servers. Geometry and lens tests were also exercised with WebGL disabled. |
| Packaged Windows | Native file round trip, archive cancellation, recovery and media tests passed. The expanded test streamed a Blender archive with the stage, builder and original artwork from a quarter-size preview. Inno Setup compiled the per-user installer and the ZIP script verified the portable archive. |
| Geometry | Blender 5.3 ran the exported builder in separate background sessions. It measured 138 on-screen corner samples on the public harbor and 1,056 across four private environments. Each scene was checked at frames 1, middle and last. Worst projected-axis error was 0.000328 px. This measures geometric agreement. Lighting, filtering and transparency differ between renderers. |
| OTIO | OpenTimelineIO 0.18.1 resolved the four PNG filenames 1043–1046 for a two-frame cut with handles. A returned edit shifted by one frame mapped back to scene frames 45–46. Third-party editor round trips still need independent testing. |
| Preview and passes | The selected matte used four coverage samples at 1152 × 648. The quarter-size preview differed from the exported beauty frame. The full-resolution preview matched the delivered beauty within a one-level tolerance per channel. The ID, float-depth and selection outputs describe cards only. |
| Private trial | The six-shot board kept two paired locations, a per-shot foreground override, lantern focus, a hinged chest and a moving bottle selected from 102 prop cards. The private WebM decoded to 360 VP9 frames at 1280 × 720, 24 fps, 15 s. The public sample decoded to 72 VP9 frames at 1152 × 648, 24 fps, 3 s. |

**Qualification still open** includes signing and Mac notarization, clean install, upgrade and removal, physical pen hardware, long production workloads and application-specific interchange. The 2.1 milestone is a release candidate. Retain earlier project files before saving version 6 copies.

## Earlier 1.7.0-rc.1 results

Windows local run, 30 December 2026. The [release checklist](../ROADMAP.md) tracks platform work separately from editor features.

| Scope | Evidence |
| --- | --- |
| Node | All 145 tests passed. Run `npm test`. Coverage includes migration through version 5, perspective math, clipping, keyframes, manifests, timing collisions, acting, input validation, scan transforms, editorial media and export cancellation. |
| Google Chrome | All 23 workflows passed with `npm run test:studio`. Playwright runs two at a time against temporary loopback servers. |
| Card stage | Reopened a set and a project, dragged and keyed the crate, checked angles, compared frames 1, 36 and 72 and exported the movie. FFprobe decoded 72 VP9 frames at 1152 × 648 and 24 fps for 3.000 seconds. A separate Chrome run with WebGL disabled rendered all three sample frames through the software path. |
| Pixel comparison | An early byte comparison exposed a difference at frame 36. Decoded values differed in one pixel's blue channel by one step, 112 versus 111. The [card test](../e2e/cards.js) allows at most eight single-step channel differences among 2,985,984 channel values. It reports the count, maximum and first offset if the encoded PNG bytes differ. The final run reported one differing channel. |
| Private location trial | Imported a 27-entry measured layout, 17 pieces in a clearing, a seven-piece room and 102 objects plus a clean shelf wall. Reopened all four projects. A separate assembly, including a revised seated group, produced four 60-frame shots and a 240-frame 1280 × 720 review at 24 fps. The artwork and outputs stay local. The public tests use synthetic data and original examples. |
| Timing and cleanup | A 96-frame, 24 fps timing sheet for one layer produced four A4 pages. The synthetic registration trial corrected a 15-pixel shift to within two pixels. Multi-frame edits use stroke order. Real scans and registration marks need a larger trial. |
| Acting | Nine grid poses, two handoff directions, gaze, protected cue placement, card tracking and helper refresh were exercised. The local analyzer uses synthetic audio levels for its tests. A speech accuracy or correction-time study has yet to be conducted. |
| Editorial | OpenTimelineIO 0.18.1 opened an OTIOZ, retained a 12-frame SMPTE dissolve, a two-second timeline and a WAV start at sample 24,037 through serialization. Chrome reopened the result. Updating a proxy folder preserved unchanged files and regenerated a corrupt one. A quarter-resolution five-cut sweep used 10.3 MiB. A second sweep added 132 hits with zero extra misses. These are measurements of a short example. |
| Packaged Windows x64 | The [native test](../e2e/desktop.js) passed with an isolated profile. It exercised project I/O, card animation, WebM with Opus, PDF, PNG archive writing, incremental folder delivery, cancellation, unsaved close and renderer recovery. Picker responses were controlled. |
| Build artifacts | Inno Setup produced a Windows installer. The Windows portable archive and both Mac archives passed the packaging scripts' structural checks. Mac builds were assembled on Windows. |

**Open qualification work** includes native testing on Intel and Apple silicon Macs, signing, notarization, clean installation and removal, physical tablets and third-party production editor exchange. The new perspective tool reads image assets and placement files. It does not import Blender project files. Save a copy of old scenes before migrating them to version 5.

## Earlier 1.3.0-rc.1 results

Local testing on Windows, 30 December 2026. The [roadmap](../ROADMAP.md) identifies the checks still needed before a stable release.

| Scope | Result |
| --- | --- |
| Model, persistence and formats | 106 tests passed with Node.js 24. Run `npm test`. This includes a corrupt queue entry, invalid OTIO and ORA data, contact dependency cycles, landmarks, painted influence, repeatable particles, lighting connections, safe file replacement and archive cancellation. |
| Editor | 18 Google Chrome workflows passed with `npm run test:studio`. The suite covers migration of versions 1–3 to v4, save and reopen, clean guides, PNG comparisons, audio sync, drawing, mixed-rate boards and paused delivery. |
| Packaged Windows x64 | The isolated [desktop test](../e2e/desktop.js) passed against the packaged executable with scripted file picker responses. It exercised real saves, re-opening, WebM with Opus, contact PDF, a streamed 48-frame ZIP, a 120-frame queued ZIP, cancelled replacement, unsaved close and forced renderer recovery. |
| Windows file lock | An initial native run encountered EPERM on replacement. The corrected build retries the final atomic rename on temporary Windows locks for up to 945 ms of total delay. Tests simulate both recovery and persistent refusal. A refusal retains the original file. |
| Drawing and lighting | The revised grip remains within 0.001 pixel of its strap target across 48 frames. The lighting preview agrees with separate PNG downloads at frames 11, 23 and 36. A seeded particle frame survives save, reopen and batch export. |
| Review and editorial | Python OpenTimelineIO 0.18.1 read the five-cut bundle, including a repeated source, and wrote the edit back. The 24/30 fps mix runs for 144 output frames at 24 fps. FFprobe decoded all four WebM proxies. The example contact sheet has two pages. See [reproduction steps](BOARD12.md#validation). |
| Output | Pause at frame 96 of 120, reload the board, verify and reuse all 96, render 24 and inspect the 120-entry ZIP. FFprobe counted 48 VP9 frames at 960 × 540, 24 fps and 2.000 seconds in the Petal movie. |
| Packaging | Inno Setup 6.7.1 compiled the Windows x64 installer. The portable Windows ZIP and both Mac archives passed structural checks. All builds are unsigned. The Mac archives were built on Windows and checked for architecture, permissions, payload and framework links. |

**Still unverified** · Native startup on either Mac processor, installation, upgrade and uninstall, signing and notarization, hardware pen response, independent editor round trips and long production workloads remain open. The reference library check does not certify compatibility with a particular video editor. Keep old project files and save a new copy after migration. Recovery snapshots can miss the most recent edits.

## Earlier 1.0.0-rc.1 results

Local run on 30 December 2026. Each result describes the stated environment. The [roadmap](../ROADMAP.md) keeps outstanding qualification work open.

| Scope | Local evidence |
| --- | --- |
| Node.js 24.16.0 | 74 passing tests. Run `npm test`. Fixtures come from the Windward demo in commit 0808e32 and Sidelong Glance in de9ba0f using their respective original project serializers. |
| Chrome 159 on Windows | All 11 workflows passed with `npm run test:studio`. The two legacy fixtures render pixel-identical at the first, selected and last frames compared with the current demos after migration and resave. Check the [workspace test](../e2e/workspace.js) for OpenRaster structure, keyboard input, 2× viewport and simulated pressure coverage. |
| Packaged Windows x64 | The [native test](../e2e/desktop.js) passed on the distributed app folder. File picker responses were scripted. The test exercised real writes, reopen, WebM with Opus, streamed 48-frame ZIP, cancelled replacement, unsaved-close protection and recovery after terminating the test renderer. Recovery is asynchronous. Edits within the last 450 ms or during a write can be lost. |
| Sync and timing | The 4.25-second retake had decoded impulses at samples 24,000 and 168,000. The second peak was 49.8% of the first for 50% gain. The three-shot silent review runs for 120 frames at 24 fps. |
| Export interruption | The [archive test](../test/output.test.js) wrote synthetic entries to a temporary archive on disk. Cancellation at 132 MiB left the original file unchanged and removed the temporary file. Free-space rejection was simulated. The large test exercises the writer separately from PNG compression. |
| Installers | Inno Setup 6.7.1 compiled the Windows x64 installer. A local copy of [Tools.InnoSetup](https://www.nuget.org/packages/Tools.InnoSetup/6.7.1) matched the NuGet catalog SHA-512 and the compiler executables and libraries had valid signatures. The app and installer are unsigned. Installation and removal were not run. Mac installer plans were tested without running pkgbuild. |
| Mac archives | Both ZIPs were assembled on Windows. The packaging script checked Electron distribution hashes, ZIP integrity, duplicate names, framework links, app payload equality, executable permissions and CPU type for the app and helpers. Native startup and OS approval remain unverified. |

## Performance sample

Run `npm run profile` to write a fresh local measurement to `dist/profile.json`. The sample used Windows build 10.0.26300, a Ryzen 9 7950X3D, 127 GiB reported RAM, Chrome 159.0.8154.113, a 1440 × 900 viewport at device scale factor 2 and the 1280 × 720 **Across the Ravine** scene.

| Measurement | One run |
| --- | --- |
| 48 seeks through synchronous draw submission | 1.6 ms median, 2.5 ms p95 |
| Playhead changes sampled on animation callbacks | 72 observed, 0 missed, 49.1 ms median, 50.6 ms p95 |
| Reported JavaScript heap | 4.5 MiB before seeking, 5.5 MiB highest sample during playback |

A seek measures JavaScript event handling through paint submission. The test does not measure glass-to-glass stylus latency. Callback sampling is quantized by refresh rate. Heap counts exclude GPU buffers, media surfaces and native process memory. Profile on a lower-memory system with imported backgrounds and long audio before increasing project limits.

## Rebuild

Use the committed lockfile with Node 24 and `npm ci`. Run the [README commands](../README.md#build-from-source) on each intended host. Python 3 is used for archive verification on Windows. The Windows ZIP writer sorts paths and fixes timestamps. The cross-Mac builder preserves permissions and symlinks from the pinned runtime. Host executable metadata, packaging tools and signing timestamps may differ. Bit-for-bit reproducibility across hosts has not been demonstrated.

The [desktop workflow](../.github/workflows/desktop.yml) targets Windows x64, Apple silicon and a dedicated Intel Mac job. The runner labels follow [GitHub’s runner reference](https://docs.github.com/en/actions/reference/runners/github-hosted-runners). The local results above do not rely on remote workflow completion.
