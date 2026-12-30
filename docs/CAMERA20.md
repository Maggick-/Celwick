# Camera takes and focus

Open **File → Open Tidewatch · Cards**, then **Card stage → Camera**. The working camera uses the stage position, lens angle and camera keys in **Edit**. The Camera tab adds shot choices, framing and lens treatments. **Apply set** keeps the edit in the scene. **Cancel** discards the entire session.

![The crate held on the lower-right third with the lighthouse softly out of focus](camera20.png)

## Shoot a wide and a detail

1. On frame 1, name the current camera **Wide** and choose **Save new**. It stores a snapshot of the move and lens. All takes share the stage artwork and card animation.
2. In **Edit**, set **Truck X** to 0.28. Select **Freight** in the card list. In **Camera**, choose the lower-right point of the grid and press **Track card**. Change **Height on card** to 75% to frame the upper quarter of the crate. In **Edit**, try a dolly or narrow the field of view. The anchor stays at the intersection of the lower and right thirds.
3. Choose **Focus card**, then **+ Lens key**. On frame 20 select **Beacon island** and press **Focus card**. Scrub back and forth. The linework on the crate starts sharp and the focus moves to the island.
4. Save this camera as **Detail**. Load a copy of **Wide** into Working. Move to frame 24, select **Detail** in the saved camera list and choose **Cut at 24**. At frame 48 choose **Cut to working here**. Play from the beginning. The two views use the same gull animation and one texture library.
5. Select a cut chip to jump to its first frame. **Uncut** removes only that switch. **Load copy** replaces the working camera and inserts a return cut if a saved take is playing. Undo restores the previous state. Use **Manage takes → Update selected** to replace one saved camera across all its cuts. Remove cuts to a take before deleting it.
6. If the camera reveals the edge of the sky, select **Last light** and use **Edit → Fit backdrop to camera move**. Check both views and the cut frames.

A cut switches cameras at the same source frame. The camera move does not restart. Up to 24 named takes can share a stage. The lens controls show the active take and become read-only during saved shots. Returning to Working enables editing.

## Frame a character or prop

The upper, centre and lower rows of the grid place the target at one third, one half or two thirds of screen height. The columns work the same way. The target point is measured from the bottom of a card up to its top. A floor uses its centre. Use **Release** to return to the original pan and tilt keys.

The lock follows the target through local animation and group edits. Screen position uses the stage lens before a separate 2D camera crop. Capture the lock again after changing the output aspect ratio. Near the lens it fades out to avoid a sudden turn. The panel reports missing targets, near-plane release and extreme framing angles. If a saved take has lost its target, load a copy, relock and update the take.

## Paint the distance

- **Focus card** samples the selected card's centre distance in camera-space metres. **Focus cels** samples the stage's default cel depth. Both set softness to 5 if it was zero. Use additional lens keys to follow a moving subject.
- **Softness** sets maximum blur in pixels at 1280 pixels wide. The amount increases with the distance from the focus plane. A card, including a folded prop, uses one centre depth. A cel uses its branch depth when assigned.
- **Haze** blends toward the mist colour with increasing distance. Set the start and end in metres. **Grade** then tints the image uniformly. **Last light** and **Blue hour** supply warm and cool starting values. **Clear air** removes both colour treatments.
- Before the first lens key, changes apply to the whole move. Once one exists, changing any lens control writes a complete key at the current frame. **Ease**, **Linear** and **Hold** control the outgoing segment. Removing the last key leaves its values in place.
- The stage and cels receive the treatment. The flat document background stays unchanged. Focus and haze use isolated depth layers. Check the edges of intersecting cards, foreground cutouts and holdouts when applying heavy blur. The object and depth passes retain sharp geometry.

## Add an impact or streak

At the first frame of an impact, choose **Add hit**. The default six-frame impulse affects pan and tilt, with a quadratic falloff and a repeatable seed. **Travel** is measured in reference pixels at 1280 wide. Each hit can be updated or removed at its starting frame. Check the perimeter of the set across the entire move after adding a hit.

For a moving wheel or fast background pan, select that card, enable **Blur selected card**, then press **180°**. The shutter angle belongs to the camera and can change at lens keys. The card selection applies across takes. A zero shutter keeps all cards sharp.

Celwick samples 15 positions in the exposure from this frame toward the next. The samples carry the current card artwork and never include the following drawing or camera cut. On twos, held drawings stay distinct. The final frame has no forward movement. Start with one marked object because each marked depth layer costs additional draws.

## Verification

The [camera tests](../test/camera20.test.js) cover a 48-frame off-axis lock through a zoom, repeatable shake, trim, save, cut timing, interpolation and invalid files. The [Chrome workflow](../e2e/camera20.js) checks transparent shutter edges, tile isolation, focus, colour samples and a floor that intersects a wall, then saves a two-camera Tidewatch shot. Set `CELWICK_CAMERA_SOFTWARE=1` to run that workflow without WebGL.

## Further camera experiments

These proposals are for future production trials.

| Candidate | Artist check | Workflow reference |
| --- | --- | --- |
| Movable cuts | Drag a camera change three frames later without retiming either camera path. Check adjacent cuts and undo. | [Blender camera markers](https://docs.blender.org/manual/en/5.4/animation/markers.html) |
| Focus tracking with a signed offset | Keep the eyes sharp on a character approaching the lens. Move the focus to a lantern in their hand with six frames of smoothing. Scrub backward and check repeatability. | [Unreal tracking focus](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/CinematicCamera/FCameraTrackingFocusSettings?application_version=5.8) |
| Shutter weighting | Compare a quick-opening shutter to an even exposure on a spinning wheel. Verify the next held drawing never appears early. | [Blender shutter curves](https://docs.blender.org/manual/en/latest/render/cycles/render_settings/motion_blur.html) |
| Delivery frame warnings | Preview portrait and landscape crops. Flag the first frame where a tracked eye leaves the safe area in either version. | [Blender safe areas](https://docs.blender.org/manual/en/3.0/render/cameras.html) |
