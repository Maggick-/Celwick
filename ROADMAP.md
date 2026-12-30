# Celwick roadmap

**1.0.0-rc.1** combines the planned 0.6 through 0.9 features and the 1.0 release engineering work. A stable tag depends on the remaining platform checks. Start with the [feature guide](docs/FEATURES.md), [release validation](docs/VALIDATION.md) or [research and acceptance tests](docs/RESEARCH.md).

## Implemented in the candidate

| Milestone | Try it | What to verify |
| --- | --- | --- |
| 0.6 · Revise a performance | [Sidelong Glance](docs/PERFORMANCE.md). Pin the mouth at 18, import the sample cues, shift the gesture, and add a second WAV. | Protected closures survive. Motion moves only when included. The 102-frame audio regression decodes to 4.25 seconds with the two clicks at samples 24,000 and 168,000. |
| 0.7 · Control a character | [Cable Car](docs/CHARACTER.md). Flip the pole at frame 13, switch to FK, save a pose, and inspect a world-space motion path. | The wrist stays on the matched strap keys within one scene pixel. The switch preserves the pose. Per-channel camera easing can hold zoom while panning. |
| 0.8 · Finish the drawing | [Silk](docs/FINISH.md). Match two strokes, adjust widths, switch lighting, then bake a six-drawing bend loop. | The first drawing stays editable and unchanged. The root stays fixed as the tail bends. Undo removes the bake. |
| 0.9 · Assemble a sequence | [Over the pass](docs/SEQUENCE.md). Press Q, choose Try example, trim, reorder and relink. Export a review WebM and a batch of PNGs. | The original cut lasts 120 frames at 24 fps. A duplicate shares artwork but keeps its own note and in/out points. Verify that a cancelled export leaves the previous file intact. |
| 1.0 · Protect and distribute work | Recover an interrupted edit, remap commands, open old projects and export a layered still. Follow [installer instructions](docs/INSTALLERS.md). | The Windows package recovers the last snapshot after a renderer crash. Earlier file formats reopen with matching pictures in the tested scenes. Compare local results and remaining checks below. |

## Stable 1.0 release gates

- [x] Preserve v1 and v2 projects as fixtures and compare pictures before and after migration to v3.
- [x] Verify two-track WebM, sequence relinking, layered frame structure, abort after 132 MiB of real archive writes and multi-shot recovery.
- [x] Exercise a Windows portable build, keyboard navigation, synthetic pressure and high-DPI Chrome. Record timing and heap observations.
- [x] Build a Windows installer and portable ZIPs for Windows x64, Apple silicon and Intel Mac. Provide build scripts, checksums and test instructions.
- [ ] Install, update and uninstall in clean Windows and Mac environments. Test both Mac CPU families including shortcuts, dialogs, recovery and decoded audio. Cross-packaging on Windows only checks structure.
- [ ] Verify pressure, eraser and fast drawing strokes on real Windows and Mac pen hardware. Complete a keyboard-only audit including the timeline, rig picker and complex dialogs.
- [ ] Compare the layered frame in two paint applications. Rebuild on independent hosts and document differences. Sign the release artifacts and notarize the Mac packages using maintainer credentials.
- [ ] Promote only after recorded results pass. Keep all artifacts clearly marked as candidates until then.

## After 1.0

| Target | Priorities | Exit exercise |
| --- | --- | --- |
| 1.1 · Revisions | Prop-relative IK, range pins, joint limits, tagged onion skins, board revisions and printable contact sheets. | Move only the strap at frame 13 and verify a stable hand. Review a three-shot retake and identify which cuts need approval. |
| 1.2 · Interchange | OpenTimelineIO import/export, OpenRaster import and a resumable render queue. | Exchange a mixed-rate sequence, revise a paint layer, interrupt output at frame 97 and resume while retaining completed frames. |
| 1.3 · Drawing and effects | Landmark pairing, editable cloth weights, reusable lighting graphs and seeded particle drawings. | Revise a scarf loop and a landing dust pass without changing the pinned seam or particle placements after reopening. |

The [research log](docs/RESEARCH.md) records evidence, scope and tests. Interview cutout and hand-drawn animators before choosing a recognition engine or general node editor. These targets have no fixed release dates.

## Delivered through 0.5

Each exercise uses a project from **File**. Save changes to a separate copy. The examples remain available in the menu.

| Milestone | Exercise | Expected result |
| --- | --- | --- |
| 0.1 · Editor | **Windward**. Step through frames 1–16. Hide Scarf, then turn it back on. Export the sequence. | Eight scarf drawings, four bird drawings and a held sky. The ZIP has 48 PNGs. At 24 fps the WebM runs for two seconds. |
| 0.2 · Timing | **Wind at the Window**. Shift-drag across Curtain from 5 to 9. Press Alt + →. Undo. Set In at 5 and Out at 12. Choose ½×. | The curtain starts move to 6, 8 and 10 in one edit. Torso, Bird and motion keys stay put. The loop covers eight frames. The export keeps all 24 frames. |
| 0.3 · Rigging | **Sidelong Glance**. On Mouth, compare 14 and 20 with 28. Edit the linked Reply mouth at 14. Try Detach at 20. Move the Head pivot and rotate the head. Save and reopen. | The linked change reaches 20 and leaves the separate drawing at 28 alone. Detaching permits a local variation. Eyes and mouth stay attached to the head. Templates carry the selected subtree to a new shot. |
| 0.4 · Audio | **Sync check**. Watch and listen at 13 and 85. Nudge the audio, undo, scrub, loop and export with sound. Repeat with sound off. | WebM carries four seconds of optional Opus audio. The decoded impulses line up with single-frame flashes. The example uses calibration clicks. To test a performance, import a WAV with **Audio** and swap library drawings in Rig. No spoken recording is bundled. |
| 0.5 · Cleanup and staging | **Across the Ravine**. Change the Fox coat swatch. Edit the Fox arc at 11 and the Camera curve at 10. Check 11, 23, 35, 36 and 48. | The coat changes across poses. The leap uses drawings on twos and a one-frame impact. The front paw stays planted in world space before and after the jump. The camera pans over different depths. PNG and preview use the same crop. |
