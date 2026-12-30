# Ink, paint and registered scans

Select a drawing layer and choose **Tools → Ink and color…**. The same command is available from **Edit**. The preview follows the current frame, including camera and rig transforms.

## Light two copies differently

Open **Across the Ravine**, select **Fox**, go to frame 23 and choose **Ink and color… → Local palette**. Choose **Fox coat** and set the color to `#82eff0`. Scrub the leap after applying the change. The outline and other layers keep their original colors.

![An instance-level color override preview on the Fox layer](ink.png)

To make two variations of a character, select the root and enable **Rig → Keep swatch links** before saving a template. Add the rig twice. Choose a linked swatch on one copy and apply an override to the selected layer or its whole branch. Each imported copy gets its own swatch IDs. A dot in the palette list identifies a color used by the current drawing.

An override affects every drawing using that swatch on the chosen layers. It leaves the underlying strokes and project palette intact. **Use project color again** removes the selected override. Choose the same branch scope when reverting. Locked layers block a branch edit. Existing templates exported with literal colors need to be exported again from the linked source for this workflow. Variants and local overrides keep their links automatically.

## Work on four planes

From front to back the planes are **Over**, **Ink**, **Paint** and **Under**. Select a plane before drawing or erasing. For a cheek highlight choose **Over**. Draw the face on **Ink**, fill on **Paint** and draw a rim behind the face on **Under**. Use **A** to select an existing stroke and press a different artwork plane to move it there. Erasing affects the chosen plane only.

**Fence** is an invisible construction plane. To close a gap in a sleeve, first select **Ink and color… → Paint boundaries → Replace with ink centerlines**. This copies brush, line, rectangle and ellipse ink contours from the current drawing. Previous explicit fences on that drawing are replaced. The contours have their own control points and update paint even if the paint was added earlier.

1. Keep **Edit boundaries after applying** checked. The contours show in cyan.
2. Press **U** to draw a short bridge across the sleeve opening. Use **A** to select a cyan line, move an endpoint or delete an excess segment.
3. Choose **Paint**, press **F** and fill the sleeve. Zoom in on its edge. Turn on **Hide ink on this layer** to inspect the paint without the original ink or raster base. This setting affects playback and exports across the layer.
4. Turn the ink back on to deliver the shot. Cyan guides disappear when you leave **Fence** and are always omitted from animation exports.

While any fence exists on the drawing, its contours replace the ordinary ink fence. If you redraw the linework, update the contours too. **Clear and follow ink** returns to the original fill behavior. A cel shared through the drawing library shares its boundaries. Detach it first for a one-off change.

## Make a textured line

In **Pencil texture** try **Graphite** or **Bristle**. Adjust strength and scale. **Choose image…** accepts a local PNG, JPEG or WebP of up to 8 MiB. Dark pixels make denser marks. White or transparent pixels make gaps. Celwick stores a 32 × 16 grayscale sample with 16 density values on each textured stroke.

**Apply** sets the next Brush and Line strokes. To revise one, press **A**, click the line, open **Pencil texture** and check **Apply to selected stroke**. The texture follows stroke direction and pressure as the line bends. **Solid** removes it. With sharp changes in direction, check joints at the intended output size.

## Align a pencil sequence

1. Use **File → Clean scanned drawings… → Choose scans…**. Pick up to 24 PNG, JPEG or WebP images, each up to 24 MiB. The pages sort in natural filename order. Each page fits the shot canvas. The fitted set can occupy up to 24 megapixels.
2. In **Source**, click two widely spaced reference marks on the first page. Select another page below the preview and click its matching marks in the same order. Repeat for all pages. To redo a pair, click again or choose **Clear marks for page**. Leave every page unmarked to skip registration.
3. Switch to **Check against first page**. The pale reference lets you spot drift. Registration uses translation, rotation and uniform scale. It assumes both marks are on the same flat page.
4. Choose **Cleaned ink**. Increase the white point to retain faint pencil. Decrease softness toward zero for a harder threshold. The result is black artwork on transparent pixels. Set **Frame step** to 2 for drawings on twos.
5. **Insert sequence** creates a **Registered ink** layer at the playhead. **Keep fitted originals hidden** adds a separate locked layer of fitted source images for comparison. Both layers are inserted in one undoable edit. The external files remain untouched. The final drawing holds. The scene can grow to frame 480 and must still fit the project limits.

This is raster cleanup. The resulting ink can serve as a paint boundary. Point editing applies to new vector strokes. Keep the full-resolution source files because fitted copies have the shot’s resolution.

## Checks and future experiments

Run `node --test test/ink.test.js e2e/ink.js`. The Chrome exercise verifies clean PNG pixels and registers two synthetic scans separated by 15 pixels. The Node checks include changing only one imported rig and aligning rotated and scaled marks.

| Experiment | Artist trial | Reference |
| --- | --- | --- |
| Suggested peg locations | Scan ten held drawings. Compare automatic mark suggestions and manual placement using drift at the far edge. Flag weak suggestions before inserting. | [OpenToonz scan cleanup](https://opentoonz.readthedocs.io/en/latest/cleaning-up_scanned_drawings.html) |
| Boundary repair preview | Show open contour ends and highlight newly sealed regions before accepting invisible bridges. Verify sleeve, hair and eye shapes. | [Harmony colour art](https://docs.toonboom.com/help/harmony-25/premium/paperless-animation/create-colour-art-line-art.html) |
| Color hints across drawings | Paint two color hints per region, move the silhouette on twos and count wrong-region fills and manual corrections. | [Krita colorize mask](https://docs.krita.org/en/reference_manual/tools/colorize_mask.html) |
| Linked texture library | Revise a shared pencil tile once across twelve drawings, then detach one stroke and inspect grain at turns and tapers. | [Harmony pencil textures](https://docs.toonboom.com/help/harmony-25/premium/drawing/about-pencil-line-texture.html) |
