# Celwick roadmap

The first release targets a single short shot. The next goal is to let an animator time an action, reuse a character and finish a spoken performance in the same project. Version numbers indicate a proposed order. The [feature inventory](docs/FEATURES.md) describes current capabilities and limits.

## v0.1 · Establish the baseline

Use **Windward** as the regression scene. At 24 fps its 48 frames should last two seconds. Step through frames 1–16 and count eight scarf drawings, four bird drawings and one held sky. On a copy, shift one scarf cel a frame, add a motion key, undo both, save and reopen. The original timing must survive. Confirm that a PNG sequence contains 48 images and that onion skins never appear in the output.

## v0.2 · Next sprint, faster timing

Build these in order. Each item can be a separate pull request.

1. **Define range edits in the model.** Represent a selection by layer, track and inclusive frame range. Move all selected keys as a single undoable edit. Reject collisions with unselected keys, locked layers or moves beyond the shot. Test both directions, adjacent keys, blank cels and the last frame.
2. **Add exposure controls.** Let the artist choose a one-, two- or four-frame step for new or duplicated cels. Advance after insertion, stop at the last frame and protect existing drawings. Show the duration of the selected hold.
3. **Make timing visible.** Add a highlighted timeline range with drag and keyboard nudging. Show the destination before applying a move. Keep motion and drawing selections independent. Provide a compact exposure sheet backed by the same data.
4. **Review a passage.** Set in and out frames, loop just that passage, preview at half speed and reset the range. Preserve project fps and full-shot export defaults.

**Acceptance scene — Wind at the window.** Make a 24-frame shot with a held torso, a curtain on twos and a bird on fours. Move the curtain starts at 5, 7 and 9 to 6, 8 and 10 in one action. The torso, bird and motion keys must remain unchanged. Undo once, loop frames 5–12, then export all 24 frames.

## v0.3 · Reusable cutout rigs

Add stable drawing and layer IDs with a migration for v1 projects. Introduce local pivots and parent transforms with cycle detection. Preserve the visible pose when reparenting. Add a named drawing library, linked exposures, independent copies and reusable rig templates.

**Acceptance scene — A sidelong glance.** Parent eyes and mouth to a head. Rotate the head around the neck while swapping two mouth drawings and blinking. The face stays aligned. Edit a linked mouth once and verify every linked use changes. A detached variation must stay untouched after saving and reopening.

## v0.4 · Dialogue and sound

Store media once per project. Start with local WAV import, waveform peaks, sample offsets, scrubbing, markers and mute. Drive playback from the audio clock. Add Opus audio to WebM exports while preserving silent export as an option.

**Acceptance scene — Two short replies.** Record an original four-second exchange at 24 fps. Place sync clicks at frames 13 and 85 and match each to a one-frame visual flash. Preview, seek, loop and export. Both clicks must align within one frame in the decoded movie. Move a mouth closure without shifting the soundtrack.

## v0.5 · Drawing cleanup and camera

Start with stroke selection, editable points, stabilization, pressure curves and shared palette colors. Follow with fill tolerance, separate ink and paint, oversized backgrounds, camera keys, curve controls, masks and blend modes.

**Acceptance scene — Across the ravine.** Draw a leap on twos with a one-frame impact. Pan the camera across three depth layers. Recolor the coat once, adjust the landing arc and confirm that the contact foot stays planted in scene space. Compare the preview crop and exported image at takeoff, contact and recovery.

## Toward 1.0 · Production and distribution

- Stream exports to disk with progress and cancellation. Test a sequence larger than 128 MiB, including an interrupted write that leaves existing work intact.
- Add layered interchange, media relinking and a batch renderer. Move a project between Windows and macOS and compare frame count, timing, layer order and rendered landmarks.
- Test pen pressure on real tablets, keyboard-only editing, readable focus states and high-DPI layouts. Record playback speed and peak memory on named test hardware for each release.
- Run clean-install and recovery checks on Windows x64 and both Mac architectures. Publish checksums and release notes. Add signing and macOS notarization when release credentials are available.

## How to contribute

Pick one behavior and include a small original scene, expected frame numbers and an automated test where possible. For any project format change, keep a fixture from the prior version and verify its appearance before and after migration. Report the operating system, app version and exact steps for input, playback or export bugs.
