# Petal · drawing and effects in 1.3

Choose **File → Open Petal**. Press play for a two-second shot, then stop on frame 23. Hide **Particles · petal** and scrub the lantern swing to see how the ribbon follows its parent. The lantern, petals, water and landscape are original Celwick drawings. Save a copy to start a new shot.

![Celwick with the editable Petal scene at frame 23](petal.png)

## Change the breeze

1. Select **Particles · petal**. Open **Particles…** in the inspector or press **A** for point editing and use **Particles…** there. The layer remembers the stamp, seed, timing, placement and motion.
2. Keep seed 7977, 26 particles and a frame step of 2. Play the preview, then scrub backwards. Each particle gets its own stream of variations from the seed. Frames can be calculated in any order.
3. Under **Motion**, try changing **Drift X** from 195 to −120. Click the picture to place the origin. The editor takes camera movement and layer depth into account. Drift and lift describe travel in pixels over the pass. Positive lift sends particles up. Gravity adds downward travel proportional to the square of elapsed time. Spin is in degrees.
4. Leave **Hide source layer** checked and click **Bake pass**. A new layer appears above the previous take, with its depth and its own drawings in scene coordinates. It has no parent or transform keys. Toggle visibility to compare takes or undo once to restore the previous version. A locked source remains visible.

Try **Dust burst** for a footfall. In *Across the Ravine*, select Dust at frame 35. Try five particles, 12 frames, step 2, seed 77 and an origin near (1130, 469). **Snow** and **Falling petals** start across a broad band. **This drawing** takes brush marks, straight lines and filled paths from the current drawing, retaining their colors. The new layer keeps a copy called **Particle source** in its library for later bakes.

A pass can contain up to 64 particles over 120 frames, drawn on ones, twos or fours. Custom stamps allow 64 strokes and 2,048 points. Each bake is limited to 320,000 generated points and must fit the shot. A blank exposure ends a pass that finishes early. Hand corrections affect individual baked drawings. Baking again uses the saved settings and stamp, so keep a corrected take if you want to preserve that work.

## Keep a seam still

Select **Ribbon** on frame 1, press **A** and open **Bend strip**. The pinned root holds the seam to the lantern in local drawing coordinates. The lantern can still swing. Drag the middle and tip handles for a broad bend. Try **Curl X** at −30 to pull the outer half of the ribbon back toward the left without moving the tip.

Choose **Paint weights** and drag over the resting drawing. **Influence** of 0% pins the painted area, 100% follows the bend and intermediate values soften it. Blue stays still and gold follows the strip. **Undo paint** steps back one gesture. **Full influence** clears the paint while preserving the pinned root. The saved 65 × 65 grid fits the drawing bounds and scales with a rig import.

Use **Revise on copy, hide original** and **Bake motion** to replace the 23 drawings on twos with a new take. Keep **Return to rest** checked for the loop. Copying keeps the parent, hides the old layer and clears the destination interval only on the copy. Use this on a drawing without dependent children, mask users or IK controls. A normal bake protects existing exposures. **Save settings** stores the controls without baking.

## Align a corner in an in-between

Use the wind line in [Silk](Silk.json), or draw the same contour twice with a gap between keys. With **A**, select a stroke on the earlier key and open **In-between**.

1. Choose **Match to** and check the direction. For open strokes, **Auto** suggests whether to reverse the target. You can override it. For closed paths use **Reverse target points** directly.
2. Click a red vertex and the corresponding blue vertex. **Pair points** records the landmark. The point numbers count from 1 in the original drawings, including when reversed.
3. Use up to 24 pairs. Open endpoints are already paired. On a closed path the first pair chooses where to start around the contour. Each vertex can appear once and pairs must follow the path without crossing. Use **Undo pair** or **Clear** to change them.
4. Set the placement frame and the percentage toward the target independently. **Insert drawing** creates an editable exposure. The selected stroke interpolates position and pressure by distance between successive landmarks. The remaining marks come from the earlier drawing. Pair choices last for this dialog.

For unevenly sampled brush lines choose **Clean up**, select a point, set its width and choose **Pixels** under **Measure**. A feather of 40 reaches 40 pixels along the line in each direction, even when a segment spans that whole distance. Celwick adds boundary points where needed. **Points** keeps the sample-count behavior. Click **Set width**, then **Apply edits**.

## Research queue

These are proposed experiments for later releases. Each has a small shot or drawing that can be used to evaluate the result.

| Candidate | Artist test | Reference |
| --- | --- | --- |
| Reusable landmark tracks | Mark a knuckle once, insert drawings at 20%, 50% and 80%, reopen and adjust the same anchor across the span. Warn if a key has been redrawn. | [Harmony morphing hints](https://docs.toonboom.com/help/harmony-25/premium/getting-started/morphing.html) |
| Multi-stroke interpolation with direction overrides | Turn an eye with three open lashes and a closed lid. Compare the suggested directions against manual flips and preserve overrides across the range. | [Grease Pencil interpolation](https://docs.blender.org/manual/en/5.0/grease_pencil/modes/draw/tools/interpolate.html) |
| Linear and radial weight gradients | Drag from seam to tip to fade from 0% to 100%, then soften around a button with a radial gradient. Check the seam after resizing the rig. | [Blender weight paint tools](https://docs.blender.org/manual/en/5.0/sculpt_paint/weight_paint/tools.html) |
| Drawing-controlled particle emission | Paint a branch silhouette, emit only from its opaque parts and verify the same births after reverse scrubbing and batch rendering. | [OpenToonz particle controls](https://opentoonz.readthedocs.io/en/latest/using_the_particles_effect.html) |
| Reusable width profiles | Save a thin-to-heavy-to-thin brush profile and apply it to short and long strokes with very different sample counts. Compare relative taper positions. | [Harmony pencil controls](https://docs.toonboom.com/help/harmony-25/paint/drawing/about-pencil-tool.html) |

Run `node --test test/art13.test.js e2e/art13.js` from the repository with dependencies and Google Chrome installed. The browser check saves and reopens the particles and compares a batch-rendered PNG with the reopened preview.
