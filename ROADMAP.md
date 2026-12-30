# Celwick roadmap

**1.7.0-rc.1** combines all four planned milestones with a new [2.5D card stage](docs/CARDS.md). See [the full feature list](docs/FEATURES.md), [local validation](docs/VALIDATION.md) and [production experiments](docs/RESEARCH.md). The platform checks below remain open.

## Delivered through 1.7

| Milestone | Try it | Result to check |
| --- | --- | --- |
| 1.4 · Timing | [Stretch a 24-frame walk to 32 frames](docs/RETAKES.md), label contacts, paste a ping-pong cycle and adjust several drawings at once. | Confirm held drawings, protected closures and selected keys. Print a 96-frame exposure sheet in four pages for a single layer at 24 fps. |
| 1.5 · Acting | [Firefly and Double Strap](docs/ACTING.md) demonstrate the pose slider and grid, delayed gaze and grip transfers. Generate local WAV suggestions. | Follow the moving target, bake the result and protect a hand-timed mouth closure. Level analysis estimates opening. Phonetic recognition remains external. |
| 1.6 · Ink | [Compare two scans and color two copies differently](docs/INK.md). Create editable fences, texture a line and erase on a separate plane. | Two-point registration corrects the test offset to within two pixels. The other rig's colors stay intact. |
| 1.7 · Editorial | [Wipe between thumbnails, animate opacity, insert a dissolve and update proxies](docs/EDITORIAL17.md). | A 12-frame dissolve and WAV stem at sample 24,037 survive the OTIO library check. Unchanged media are reused. |
| 1.7 · Sets | [Tidewatch](docs/CARDS.md) uses 15 pieces, independently keyed gulls and a three-view crate. Load a folder of images or a placement manifest. | Compare the fixed and moving camera. Check card attachments, foreground overlap, backdrop coverage and a saved set in a new shot. |

## Proposed milestones

The [24 experiments](docs/RESEARCH.md#twenty-four-new-experiments) have references and artist acceptance checks. The order prioritizes set revisions because a location can appear in many shots. These are planning targets without release dates.

| Target | Focus | First production test |
| --- | --- | --- |
| 1.8 · Set revisions | Card groups, shared sets, live anchors, floor contact, edge checks and image sequences. | Change one recurring location in six shots. Keep one local variation. Find the first frame with an exposed background edge. |
| 1.9 · Depth and occlusion | Depth per character, holdout mattes, relief, camera projection, hinged props and local light spill. | Reach behind a shelf, lift a prop and bring it in front of the body. Inspect fingers and the background under a moving light. |
| 2.0 · Cinematography | Multiple camera takes, framing locks, focus, mist, shake and selective blur. | Use one location for a wide, close-up and reverse shot. Change focus without softening ink on the subject. |
| 2.1 · Studio exchange | Editable Blender handoff, object and depth passes, image sequences, moving comparisons, texture proxies and effect templates. | Match three camera views on another workstation. Rebuild a composite from separate passes and check full-resolution delivery. |

## Delivered through 1.3

| Milestone | Try it | Result to check |
| --- | --- | --- |
| 1.1 · Revisions | [Move the Cable Car strap at frame 13](docs/POSES11.md). Limit the elbow, lift a pin, then compare tagged drawings with offsets. [Approve a cut](docs/BOARD12.md) and revise a shared source. | The wrist follows the revised strap throughout the 48-frame shot within reach. Only affected cuts need review again. The contact PDF includes decisions and revision notes. |
| 1.2 · Interchange | [Package a mixed-rate edit](docs/BOARD12.md), [revise a painted layer and restart a paused render](docs/STUDIO13.md). | Five cuts use four proxies and last 144 frames at 24 fps. An updated background keeps its vector edits. Of 120 requested PNGs, the first 96 survive a restart and only 24 need rendering. |
| 1.3 · Drawing and effects | [Open Petal](docs/ART13.md). Adjust a seam, curl the ribbon, revise a seeded particle pass and match corners on two drawings. [Light the fox and build a street in perspective](docs/STUDIO13.md). | The root remains pinned, hand edits survive on the original take and particles repeat from the same seed. The preview matches exported PNGs at 11, 23 and 36. Guides stay out of the picture. |

## Delivered from 0.6 to 1.0

| Milestone | Try it | What to verify |
| --- | --- | --- |
| 0.6 · Revise a performance | [Sidelong Glance](docs/PERFORMANCE.md). Pin the mouth at 18, import the sample cues, shift the gesture, and add a second WAV. | Protected closures survive. Motion moves only when included. The 102-frame audio regression decodes to 4.25 seconds with the two clicks at samples 24,000 and 168,000. |
| 0.7 · Control a character | [Cable Car](docs/CHARACTER.md). Flip the pole at frame 13, switch to FK, save a pose, and inspect a world-space motion path. | The wrist stays on the matched strap keys within one scene pixel. The switch preserves the pose. Per-channel camera easing can hold zoom while panning. |
| 0.8 · Finish the drawing | [Silk](docs/FINISH.md). Match two strokes, adjust widths, switch lighting, then bake a six-drawing bend loop. | The first drawing stays editable and unchanged. The root stays fixed as the tail bends. Undo removes the bake. |
| 0.9 · Assemble a sequence | [Over the pass](docs/SEQUENCE.md). Press Q, choose Try example, trim, reorder and relink. Export a review WebM and a batch of PNGs. | The original cut lasts 120 frames at 24 fps. A duplicate shares artwork but keeps its own note and in/out points. Verify that a cancelled export leaves the previous file intact. |
| 1.0 · Protect and distribute work | Recover an interrupted edit, remap commands, open old projects and export a layered still. Follow [installer instructions](docs/INSTALLERS.md). | The Windows package recovers the last snapshot after a renderer crash. Earlier file formats reopen with matching pictures in the tested scenes. Compare local results and remaining checks below. |

## Checks remaining before a stable release

- [x] Migrate v1–v4 projects to v5. Compare representative earlier pictures and check a v4 project without a card stage.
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
