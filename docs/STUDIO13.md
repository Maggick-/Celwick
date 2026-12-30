# Backgrounds, lighting and delivery

## Draw a street in perspective

Choose **View → Drawing guide settings…**. Turn on **Two-point perspective** and **Snap lines**. Set **Left X** to −35, **Right X** to 130 and **Horizon Y** to 45. Values are percentages of the camera width and height. Vanishing points can sit beyond the edge of the canvas. Adjust the opacity and click **Show guides**.

Press **U** and draw the vertical corner of a building. Drag from its top toward either vanishing point. Celwick projects the endpoint onto the closest of the two perspective directions and the vertical through your starting point. Hold **Shift** as you drag to draw freely. Zoom or pan to check the corner. Camera and layer transforms are applied when Celwick stores the stroke.

**G** hides the guides and turns off snapping. The preview also offers thirds, separate action and title safe margins and a reset button. Title margins stay at least as large as the action margins. Preferences stay on this computer. Guides never enter the scene's pixels.

## Bring layered paint into a scene

Choose **File → Import OpenRaster…** and select a local `.ora`. Save an existing shot before replacing it.

| Destination | Result |
| --- | --- |
| New scene | Opens a 48-frame shot at 24 fps with the painting's canvas dimensions. |
| Insert all layers here | Places the imported layers above the selected layer, starting at the playhead. Requires matching canvas dimensions. |
| Revise the selected drawing | Select a source from the painting. Replace the raster base at the playhead on an unlocked drawing layer. The new cel is independent. The layer keeps its motion and existing vector strokes. Earlier frames stay intact. |

To check a revision, import a background with two layers, key a pan, then revise one of those layers at frame 13. Compare frames 12 and 13, undo and redo. **Export → Layered frame · OpenRaster** sends a [camera-space still](SEQUENCE.md#composite-and-hand-off-an-illustration) back to the paint artist. Export bakes the current transforms. Use an untransformed source image when replacing a raster base on a moving layer, or the movement can be applied twice.

Celwick reads stored or deflated ZIP entries, embedded PNGs, layer offsets, visibility, opacity and supported blend modes. An isolated folder is composited to one image. Pass-through folders expand with their names in the layer path. Pixels outside the painting's canvas are cropped. Convert text, vector layers and unsupported blend modes in the source editor first. Keep the original layered painting for revisions.

Limits include 128 MiB per archive, 64–2,560 pixels per canvas side, 48 layers, eight levels of folders, 48 megapixels across both the source check and the separate canvas-sized layer check, and 32 MiB per saved scene.

## Light a character

Open **Across the Ravine**. Select **Fox**, go to frame **23**, then choose **Layer FX → Lighting…**. Choose **Moonlight** and set the matte to **Fox**. Select the second node and change its mix to 80%. Compare **Before** with the processed picture. **Apply** places the complete change in the scene's undo history.

![Preview of the blue light and rim on the fox](lighting.png)

- Start with **Sunlit edge**, **Moonlight**, **Lantern glow**, **Falling shadow** or **Matte light**. Use **+ Node** to add a step. Adjust its inputs and choose which output to show. Selecting a previous output lets you inspect a branch.
- **Artwork** supplies the composited members of this effect group. **Matte** defaults to their alpha. Choose another layer for a separate transformed silhouette. A source's lighting does not feed back into its own matte.
- Up to eight nodes can color, expose, blur, displace, isolate the inside or outside of a matte, or combine two images with Over, Screen, Multiply or Add. Each input can reference artwork, matte or an earlier node. This ordering prevents cycles.
- A group shares the look across its members. Check the group before editing a single character. **Save preset…** writes a small `.light.json` recipe. **Open preset…** loads the recipe into a different scene. Pick the matte in that shot. Presets contain operations, with no embedded pictures or layer IDs.
- **Remove lighting** clears the lighting graph. Use **Effect groups…** for group membership and ordinary filters. Check frames 11, 23 and 36 to see how the light follows the leap.

## Pause a batch and resume it later

Press **Q → Try example → Queue…**. Select shots and use the arrows to prioritize the longest render. Choose **Render selected**. Pause partway through, close the queue and reopen the same board. The queue verifies cached PNGs before it decides what still needs rendering. The display estimates remaining space. Actual PNG sizes depend on the pictures.

![Three-shot render paused with 96 of 120 frames ready](queue.png)

A completed frame and its SHA-256 checksum share a transaction in the editor's local IndexedDB cache. Each lookup includes the scene data used for pictures, output dimensions, source frame and renderer version. A changed drawing invalidates that source. Cut notes, audio and revised trims can reuse overlapping pictures. A missing or corrupt frame renders again. Storage is local to this app profile and can be evicted.

**Save ZIP…** writes selected shots in editorial order, regardless of render priority. Each folder retains its board number and starts with `frame-0001.png`. Desktop writes to a temporary file and only replaces the destination on completion. Interrupted ZIP assembly can start again from verified PNGs. **Clear cache…** deletes cached pictures for all boards in this profile and leaves scenes and saved archives intact. Save a named board and a finished ZIP for handoff.

## Reproduce the checks

Run `node --test test/guides.test.js test/light.test.js test/ora.test.js test/jobs.test.js` and `npm run test:studio`. See the [board guide](BOARD12.md) for cuts, approval decisions, contact sheets and editorial interchange. [Research notes](RESEARCH.md) record the references and proposed follow-up experiments.
