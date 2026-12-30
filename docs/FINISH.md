# Finish a drawing

Open [Silk.json](Silk.json) with **File → Open project**. This original 24-frame shot contains a kite, its silk tail, a wind line and two lighting variants. All painted shapes are editable vectors. Save a working copy before trying the exercises.

![The Silk kite example on frame 7 after a six-drawing bake](silk.png)

## Bend the silk

1. At frame 1, select **Silk** and press **A**. Choose **Bend strip**. This works on the whole visible drawing on the current layer.
2. Try **Direction → Right** and **Pinned → 10**. The blue control marks the end of the pinned section. Blue dots stay close to the root and warm dots follow the far control. Drag the gold handles or type middle and tip offsets in drawing pixels. **Rest** returns both to zero.
3. **Save settings** keeps the setup on the original cel for later. A named drawing shares its setup with its linked exposures. Use Rig → Detach first to keep a separate variation.
4. To reproduce the picture, keep the supplied offsets, choose six drawings, step 2 and **Return to rest**, then **Bake motion**. The new drawings begin at frames 3, 5, 7, 9, 11 and 13. At frame 7 the far end points down. The seam at the kite stays fixed. Frame 13 is an independent copy of the resting pose.
5. A bake preserves the source points and adds ordinary editable cels. Undo the entire bake once to revise it or choose **Revise on copy, hide original**. A normal bake refuses to overwrite occupied exposures or run past the end of the shot.

The strip bends brush strokes, lines, eraser traces and filled paths along one of four axes. Keep hair, cloth or ribbons on their own layer. Rectangles, ellipses, flood fill seeds and raster artwork stay in place. The preview shows local drawing coordinates before camera and layer transforms. Up to 48 cels can be baked in one edit within project size and point limits.

## Match two paths

Return to frame 1 and choose **Wind line**. Press **A**, select the white stroke to the right of the sun and click **In-between**. The next drawing starts at frame 11. Choose stroke 1, turn on **Reverse target points**, place the new drawing at frame 5 and set **Toward target** to 40 percent. Check that the red and blue start dots sit at the same end of the wind line. Hide the guides and choose **Insert drawing**.

The editor matches positions along each path by distance. One pair moves per operation. The independent result takes its color and other strokes from the first drawing. The paired strokes need compatible tools on the same ink or paint plane. Filled paths pair with filled paths. Eraser traces pair with eraser traces. Leave a hold of at least one empty frame between keys. Cancel keeps both originals and all timing intact.

## Clean up and control weight

Select the new wind line with **A → Clean up**. Click a sample in the preview or enter its point number. Set a width as a percentage of brush size, choose feathering in pixels or neighboring points and click **Set width**. **Taper** narrows both ends. **Even** restores full width throughout. A straight line becomes a pressure stroke when you edit its width.

**Simplify** removes nearly collinear samples within a local pixel tolerance while keeping substantial pressure changes. **Smooth** reduces wobble and retains the endpoints. **Reverse** changes the direction of the path. One **Apply edits** commits the whole session. Width controls apply to brush, line and eraser paths. Polygons support geometric cleanup.

## Seal a small leak

Draw a nearly closed outline on a fresh layer. Select **F → Paint**, choose a color and set **Seal gaps** slightly above the gap in pixels. Click inside. The fill uses horizontal and vertical barriers across gaps up to 20 pixels. The setting travels with each fill and leaves the ink untouched. For narrow regions, reduce the setting to avoid bridging genuine openings. Large gaps and irregular diagonal seams may need a manual stroke.

## Switch the lighting

Open **Tools → Palette variants** below the swatches. Apply **Ink blue**, then switch back to **Golden hour**. Edit a swatch and use **Save palette** for a new named snapshot or **Update** to replace the selected snapshot. **Remove** forgets that snapshot and leaves the current colors in place.

Each project holds up to 24 variants linked by swatch ID. Individually chosen colors and swatches absent from a snapshot are unchanged. Rig templates with variants carry the linked colors used by the exported layers. An import gives them fresh IDs and merges snapshots by name without recoloring other layers. Keep within the 60-swatch limit. Rigs saved without variants retain the original fixed-color behavior.

## Reproduce the checks

Run `node --test test/finish.test.js` and `node --test e2e/finish.js` with Google Chrome installed. The latter exercises gap sealing, palette changes, variable widths, a canceled match, a reversed 40 percent match, a six-drawing loop, undo, redo, reload and collision protection.

## Drawing research carried into 1.3

Try landmark pairs, automatic direction for open strokes and distance-based feathering with a copy of Silk. Comparing similar-cost directions side by side remains a proposal. The [Petal guide](ART13.md) covers these controls, painted influence, seeded particles and the next research questions.

| Proposal | Why investigate it | Test before shipping |
| --- | --- | --- |
| Pin corresponding corners | A path-length match can round a corner or move the fork in a ribbon. Harmony lets artists specify which details should correspond between drawings. [Morphing hints](https://docs.toonboom.com/help/harmony-25/premium/getting-started/morphing.html) | Mark the two ends and central notch on two different ribbon shapes. Keep the notch within one pixel of its expected midpoint at 50%. Reject crossed landmark pairs. |
| Suggest path direction | A reversed drawing can make the middle of an outline collapse. Blender offers automatic as well as manual direction control. [Grease Pencil interpolation](https://docs.blender.org/manual/en/3.3/grease_pencil/animation/interpolation.html) | Suggest reversal for the Wind line pair. Let the artist override it. When both directions have similar costs, show the alternatives side by side. |
| Edit width independently of sampling density | The same feather count spans less distance on a slow stroke. Some drawing tools represent width along a central path. [Harmony pencil geometry](https://docs.toonboom.com/help/harmony-25/paint/drawing/about-pencil-tool.html) | Draw the same path at two input rates. Compare widths at 10 equally spaced positions after applying a 12-pixel falloff. Keep differences below half a pixel without moving the centerline. |
