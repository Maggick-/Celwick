# Timing and retakes

Choose **Timing…** next to **X-sheet** or **Edit → Timing and exposure sheet…**. Shift-drag a range in the timeline first to fill in **From** and **Through**. Drag across several drawing layers, or add their names with Ctrl/⌘-click. The dialog can apply a change to the active layer or all selected layers. Frames start at one. Both ends count.

## Revise a leap across drawings

Open **Across the Ravine**, select **Fox** and go to frame 23. Open **Timing… → Multi-frame**. Set **From** to 15, **Through** to 31, **Center frame** to 23 and **Move Y** to −16. Keep **Taper toward both ends** enabled. Click individual frame numbers to compare the nine drawing starts. Apply and play the retake. Undo restores the original arc in one step.

![Nine drawings of the fox in a multi-frame correction](retakes.png)

- **All strokes** moves vector artwork and fill seeds. Raster bases, pivots, motion and camera keys keep their positions. A numbered stroke refers to the same position in each drawing’s stroke list. Check poses with different stroke orders before applying.
- Centering on a hold uses its drawing start. The correction reaches full strength there and decreases linearly toward the first and last selected frames. Turn taper off for a fixed translation.
- Library and shared drawings require **Detach affected shared drawings**. This makes independent versions of the edited exposures. Other uses and the saved library artwork stay unchanged.
- The preview refuses a change affecting a pinned dialogue drawing. Remove a locked layer from the selection or unlock it first. On rejection the shot stays untouched.

## Mark poses and follow the contacts

1. On **Fox**, go to 11. In **Pose marks**, choose **Contact**, add a note such as “Takeoff” and save. Repeat at 35 for “Landing”. Try **Extreme** at 23.
2. The timeline shows K for key, B for breakdown, E for extreme and C for contact. **Show poses → Contact** lists only the contacts. Choose one to jump there. The mark belongs to the exposure start, even when added partway through a hold. Use **Unmarked** with an empty note to remove it.
3. At 23, open **View → Onion skin settings…** and select **Contact poses**. The earlier and later contacts appear as references. Moving a drawing start in the timeline carries its pose mark. Explicit onion tags stay on their original timeline frames.

A contact label is a timing annotation. To constrain a foot or attach a hand to a moving object use [IK contact ranges](POSES11.md).

## Repeat a blink

Choose the interval with its full holds. **Paste cycle** places drawings starting at **Paste at**, in forward, reverse or ping-pong order. For a source of four single-frame drawings A, B, C and D, one ping-pong pass gives **A B C D C B**. Two passes restart with A. This skips duplicate turnaround frames. Held drawings and blank cels follow the source timing. At the end the last drawing holds until the next exposure.

**Link to source drawings** keeps edits shared across repetitions. Disable it to create independent cels. A paste cannot replace an existing drawing start. Pick clear frames or append to the end. The shot grows as needed up to 480 frames. Only the drawing track and its marks repeat.

## Stretch a walk

For 24 frames, enter **From 1**, **Through 24** and **New length 32**. Cel starts at 1, 7, 13, 19 and 24 land at 1, 9, 17, 25 and 32. The stretch maps positions within the span, rounds to whole frames and leaves later events where they are. If keys merge or new timing would cross a following exposure, the preview identifies the collision. Move later exposures first to make room. On contraction the last drawing holds until the next start.

Choose which tracks to move with the drawings. **Move motion and opacity keys** includes easing and IK key data on the selected layers. **Move contact boundaries** includes handoff timing. **Move pose marks** can be cleared to leave annotations at absolute frame numbers. Camera tracks, audio, cue pins and explicit onion tags keep their original timing. When a hand follows a moving prop, include the prop layer if its motion should change too.

## Print a timing sheet

Choose **Print sheet → Save PDF…**. Each A4 page covers up to five layers and one second at ordinary rates. The number of rows per page is the frame rate clamped to 12–48. At 24 fps, a 96-frame shot with one drawing layer produces four pages of 24 frames. At 30 fps the four pages hold 30, 30, 30 and 6 frames.

Numbers identify the first exposure of each drawing. The sheet also carries library names such as mouth shapes, pose types, notes, blank and hold symbols, motion and camera keys, and audio markers. Hidden and locked layers appear too. Keep notes short for readability. Pages are rasterized at 216 dpi. Save the project for editable text.

## Checks and future experiments

Run `node --test test/retakes.test.js e2e/retakes.js`. With `CELWICK_CAPTURE=1` the Chrome exercise also writes a reference PDF to `dist/kite-timing.pdf` and records the preview above.

| Experiment | Artist trial | Reference |
| --- | --- | --- |
| Holds with independent cycle timing | Repeat an eight-drawing walk, insert one extra contact frame on just the third pass and inspect the next seam. | [Harmony cycles](https://docs.toonboom.com/help/harmony-25/premium/cut-out-animation/create-cycle.html) |
| Intentional blank protection | Fill unexposed cells in a dialogue retake while preserving a designed two-frame blink and a pinned pause. | [Harmony empty cells](https://docs.toonboom.com/help/harmony-25/premium/timing/fill-empty-cell.html) |
| Custom correction falloff | Drag one eyebrow through five poses with an asymmetric ramp. Check weights, linked drawings and final export against hand-edited controls. | [Blender multi-frame editing](https://docs.blender.org/manual/en/5.0/grease_pencil/multiframe.html) |
| Saved reference combinations | Compare only contacts and extremes on the main character while a second layer uses every other breakdown. Verify clean export and a 24 fps playback budget. | [Krita onion skins](https://docs.krita.org/en/reference_manual/dockers/onion_skin.html) |
