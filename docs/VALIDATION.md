# 1.0.0-rc.1 validation report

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
