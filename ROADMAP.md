# Celwick roadmap

The 0.5 preview combines the timing, rig, audio and drawing milestones in one release. See the [feature inventory](docs/FEATURES.md) for controls and limits, and the [research backlog](docs/RESEARCH.md) for sources, scope and acceptance tests.

## Delivered through 0.5

Each exercise uses a project from **File**. Save changes to a separate copy. The examples remain available in the menu.

| Milestone | Exercise | Expected result |
| --- | --- | --- |
| 0.1 · Editor | **Windward**. Step through frames 1–16. Hide Scarf, then turn it back on. Export the sequence. | Eight scarf drawings, four bird drawings and a held sky. The ZIP has 48 PNGs. At 24 fps the WebM runs for two seconds. |
| 0.2 · Timing | **Wind at the Window**. Shift-drag across Curtain from 5 to 9. Press Alt + →. Undo. Set In at 5 and Out at 12. Choose ½×. | The curtain starts move to 6, 8 and 10 in one edit. Torso, Bird and motion keys stay put. The loop covers eight frames. The export keeps all 24 frames. |
| 0.3 · Rigging | **Sidelong Glance**. On Mouth, compare 14 and 20 with 28. Edit the linked Reply mouth at 14. Try Detach at 20. Move the Head pivot and rotate the head. Save and reopen. | The linked change reaches 20 and leaves the separate drawing at 28 alone. Detaching permits a local variation. Eyes and mouth stay attached to the head. Templates carry the selected subtree to a new shot. |
| 0.4 · Audio | **Sync check**. Watch and listen at 13 and 85. Nudge the audio, undo, scrub, loop and export with sound. Repeat with sound off. | WebM carries four seconds of optional Opus audio. The decoded impulses line up with single-frame flashes. The example uses calibration clicks. To test a performance, import a WAV with **Audio** and swap library drawings in Rig. No spoken recording is bundled. |
| 0.5 · Cleanup and staging | **Across the Ravine**. Change the Fox coat swatch. Edit the Fox arc at 11 and the Camera curve at 10. Check 11, 23, 35, 36 and 48. | The coat changes across poses. The leap uses drawings on twos and a one-frame impact. The front paw stays planted in world space before and after the jump. The camera pans over different depths. PNG and preview use the same crop. |

**Validation.** The repository contains 37 model and export tests, six Chrome workflows and one desktop integration workflow. Windows and Chrome have been exercised locally. Mac packages have structural checks. Launch tests on macOS, real tablet checks, signing and notarization remain outstanding. Treat all packages as development previews.

## 0.6 · Revise a performance

Start by revising one four-second line without losing a manually timed blink or lip closure.

1. Build an offline cue importer for CSV and JSON with explicit frame rate, offset and duration. Preview a cue table before changing any drawings.
2. Map cue labels to saved mouth shapes and pin hand-edited exposures. Show collisions, support partial acceptance and undo an import in one step.
3. Extend timing ranges across multiple layers. Include motion only when selected and reject partial moves into locked or occupied destinations.
4. Add a second sound lane with separate gain and mute. Preserve sync across review ranges and WebM export.
5. Test the workflow on an actual Apple silicon Mac, an Intel Mac and a Windows pen display. Record limitations alongside the builds.

**Exit test.** A second dialogue take is six frames longer. Shift the gesture, import replacement cues, keep two manual closures, and verify the final sound against start and end markers. Reopen and undo the same operation in a fresh test fixture.

## 0.7 · Control a character

Add grouped layers and reusable pose presets, two-bone IK, pole targets and pose-preserving FK switches. Follow with optional per-channel curve tracks and visible motion paths. First test a hand pinned to a moving train handle, then a walking foot against a scrolling platform. Target less than one pixel of world-space drift in each hold.

## 0.8 · Finish the drawing

Add editable stroke widths, correspondence-based in-betweens, closed-gap fills, named palette variants and line cleanup tools. Prototype a weighted deformation strip for hair or cloth. Preserve original artwork and allow baking to independent cels. Compare the scarf seam during a complete loop.

## 0.9 · Assemble a sequence

Add an animatic with shot durations and notes, shared asset references, relinking and batch export. Introduce effect groups before a general node editor. Stream large sequences to disk with cancellation, disk-space checks and atomic output replacement. Test an interrupted export larger than 128 MiB.

## 1.0 · Distribution criteria

- Validate round trips of real version 1 and version 2 projects on all supported systems.
- Profile latency, memory and frame pacing on documented hardware. Include pressure, high-DPI screens, keyboard-only operation and custom shortcuts.
- Test crash recovery and multi-shot backups. Publish reproducible builds, release notes and checksums. Sign and notarize releases when appropriate credentials are available.
- Track regressions by small original shots, expected frame numbers and automated checks. Treat this sequence as a proposal pending artist feedback.
