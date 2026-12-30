# Celwick roadmap

**1.3.0-rc.1** includes the planned 1.1, 1.2 and 1.3 features. It remains a release candidate while the platform checks below are open. See [what is in the editor](docs/FEATURES.md), [what passed locally](docs/VALIDATION.md) and [the research backlog](docs/RESEARCH.md).

## Delivered through 1.3

| Milestone | Try it | Result to check |
| --- | --- | --- |
| 1.1 · Revisions | [Move the Cable Car strap at frame 13](docs/POSES11.md). Limit the elbow, lift a pin, then compare tagged drawings with offsets. [Approve a cut](docs/BOARD12.md) and revise a shared source. | The wrist follows the revised strap throughout the 48-frame shot within reach. Only affected cuts need review again. The contact PDF includes decisions and revision notes. |
| 1.2 · Interchange | [Package a mixed-rate edit](docs/BOARD12.md), [revise a painted layer and restart a paused render](docs/STUDIO13.md). | Five cuts use four proxies and last 144 frames at 24 fps. An updated background keeps its vector edits. Of 120 requested PNGs, the first 96 survive a restart and only 24 need rendering. |
| 1.3 · Drawing and effects | [Open Petal](docs/ART13.md). Adjust a seam, curl the ribbon, revise a seeded particle pass and match corners on two drawings. [Light the fox and build a street in perspective](docs/STUDIO13.md). | The root remains pinned, hand edits survive on the original take and particles repeat from the same seed. The preview matches exported PNGs at 11, 23 and 36. Guides stay out of the picture. |

## Proposed milestones

Each entry below is a proposal. Timing depends on artist feedback and the platform checks. The [feature experiments](docs/RESEARCH.md) describe the references, measurements and risks.

| Target | Priorities | Exit exercise |
| --- | --- | --- |
| 1.4 · Timing and retakes | Pose labels, cycle and ping-pong paste, time stretch, multi-frame edits and printable exposure sheets. | Retime one 24-frame walk to 32 frames. Test the return step, planted contacts, pinned mouth and timing sheet against the edited scene. |
| 1.5 · Character acting | Pose slider, head-turn grid, moving handoff, gaze target, and offline dialogue timing study. | Move a look from a bird to a handle, take hold and deliver a line. Match the baked and live poses and record manual mouth corrections. |
| 1.6 · Ink and color | More art planes, fill boundaries, textured lines, palette overrides and scanned cleanup. | Scan a short pencil pass, clean and color it, then make a night version without changing the daylight palette. |
| 1.7 · Editorial and delivery | Revision comparison, sound and transition exchange, proxy refresh, animated opacity and preview caching. | Replace one of four shared sources, deliver updated proxies and a dissolve with audio, compare an external editor's cut and review only changes. |

## Delivered from 0.6 to 1.0

| Milestone | Try it | What to verify |
| --- | --- | --- |
| 0.6 · Revise a performance | [Sidelong Glance](docs/PERFORMANCE.md). Pin the mouth at 18, import the sample cues, shift the gesture, and add a second WAV. | Protected closures survive. Motion moves only when included. The 102-frame audio regression decodes to 4.25 seconds with the two clicks at samples 24,000 and 168,000. |
| 0.7 · Control a character | [Cable Car](docs/CHARACTER.md). Flip the pole at frame 13, switch to FK, save a pose, and inspect a world-space motion path. | The wrist stays on the matched strap keys within one scene pixel. The switch preserves the pose. Per-channel camera easing can hold zoom while panning. |
| 0.8 · Finish the drawing | [Silk](docs/FINISH.md). Match two strokes, adjust widths, switch lighting, then bake a six-drawing bend loop. | The first drawing stays editable and unchanged. The root stays fixed as the tail bends. Undo removes the bake. |
| 0.9 · Assemble a sequence | [Over the pass](docs/SEQUENCE.md). Press Q, choose Try example, trim, reorder and relink. Export a review WebM and a batch of PNGs. | The original cut lasts 120 frames at 24 fps. A duplicate shares artwork but keeps its own note and in/out points. Verify that a cancelled export leaves the previous file intact. |
| 1.0 · Protect and distribute work | Recover an interrupted edit, remap commands, open old projects and export a layered still. Follow [installer instructions](docs/INSTALLERS.md). | The Windows package recovers the last snapshot after a renderer crash. Earlier file formats reopen with matching pictures in the tested scenes. Compare local results and remaining checks below. |

## Checks remaining before a stable release

- [x] Preserve v1, v2 and v3 projects and compare representative pictures before and after migration to v4.
- [x] Verify two-track WebM, sequence relinking, layered frame structure, abort after 132 MiB of real archive writes and multi-shot recovery.
- [x] Exercise a Windows portable build, keyboard navigation, synthetic pressure and high-DPI Chrome. Record timing and heap observations.
- [x] Build a Windows installer and portable ZIPs for Windows x64, Apple silicon and Intel Mac. Provide build scripts, checksums and test instructions.
- [ ] Install, update and uninstall in clean Windows and Mac environments. Test both Mac CPU families including shortcuts, dialogs, recovery and decoded audio. Cross-packaging on Windows only checks structure.
- [ ] Verify pressure, eraser and fast drawing strokes on real Windows and Mac pen hardware. Complete a keyboard-only audit including the timeline, rig picker and complex dialogs.
- [ ] Compare the layered frame in two paint applications. Rebuild on independent hosts and document differences. Sign the release artifacts and notarize the Mac packages using maintainer credentials.
- [ ] Promote only after recorded results pass. Keep all artifacts clearly marked as candidates until then.

## Delivered through 0.5

Each exercise uses a project from **File**. Save changes to a separate copy. The examples remain available in the menu.

| Milestone | Exercise | Expected result |
| --- | --- | --- |
| 0.1 · Editor | **Windward**. Step through frames 1–16. Hide Scarf, then turn it back on. Export the sequence. | Eight scarf drawings, four bird drawings and a held sky. The ZIP has 48 PNGs. At 24 fps the WebM runs for two seconds. |
| 0.2 · Timing | **Wind at the Window**. Shift-drag across Curtain from 5 to 9. Press Alt + →. Undo. Set In at 5 and Out at 12. Choose ½×. | The curtain starts move to 6, 8 and 10 in one edit. Torso, Bird and motion keys stay put. The loop covers eight frames. The export keeps all 24 frames. |
| 0.3 · Rigging | **Sidelong Glance**. On Mouth, compare 14 and 20 with 28. Edit the linked Reply mouth at 14. Try Detach at 20. Move the Head pivot and rotate the head. Save and reopen. | The linked change reaches 20 and leaves the separate drawing at 28 alone. Detaching permits a local variation. Eyes and mouth stay attached to the head. Templates carry the selected subtree to a new shot. |
| 0.4 · Audio | **Sync check**. Watch and listen at 13 and 85. Nudge the audio, undo, scrub, loop and export with sound. Repeat with sound off. | WebM carries four seconds of optional Opus audio. The decoded impulses line up with single-frame flashes. The example uses calibration clicks. To test a performance, import a WAV with **Audio** and swap library drawings in Rig. No spoken recording is bundled. |
| 0.5 · Cleanup and staging | **Across the Ravine**. Change the Fox coat swatch. Edit the Fox arc at 11 and the Camera curve at 10. Check 11, 23, 35, 36 and 48. | The coat changes across poses. The leap uses drawings on twos and a one-frame impact. The front paw stays planted in world space before and after the jump. The camera pans over different depths. PNG and preview use the same crop. |
