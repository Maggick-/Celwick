# Character depth, painted surfaces and props

Open **File → Open Tidewatch · Cards**, then **Card stage → Space**. Select a card from the left rail. The layer selector at the top of Space addresses a drawing or rig independently of the selected card. Scrub the frame slider after every edit. Choose **Apply set** to keep the changes in the shot. The dialog has its own Undo history.

![The Tidewatch freight crate with an animated lid and a warm pool of light](space19.png)

## Pass a hand behind a prop

1. Draw a hand on a layer above its sleeve, then place a wall card or a bottle at Z = 6 m. Switch on **Edit → Carry cels with camera** to see depth-dependent parallax.
2. In **Space**, choose the rig root, enter a depth of 8 m, and add a key. Select a later frame and change the depth to 4 m. Once the first key exists, editing depth adds or revises a key at the playhead. Depth changes linearly. Closer cards cover the character until it moves in front.
3. Select just the hand layer and choose a card under **Hold behind**. Its painted alpha now hides the hand even when the hand is nearer. Assign a separate cutout of the table lip for a clean grip. Enable **Holdout only** on that card to hide its own painting while keeping the cutout active. Keep it visible in Edit. **Hide** disables the card completely.
4. Use **Ignore parent holdout** on a finger that reaches over the rim. Select **Inherit from parent** to remove the layer's local plane and holdout. An independent local holdout can inherit a parent's depth. Give the hand its own depth only if you want it to move independently of the wrist on a camera move.
5. Use **Rig → Track a card…** for moving contacts. When the branch uses a custom plane, give the tracking helper the same plane to keep its projected coordinates aligned. Use a clean plate behind a separate prop so lifting it does not expose another painted copy.

Cards in front of a depth-managed character clip it at their actual camera-space depth. Each character branch occupies one plane. The 2D layer stack still decides drawing-against-drawing order. Layers without a custom plane keep the **In front** setting of each card. The branch matte samples the original alpha before lens effects. Check translucent edges, blurred surfaces and additive lighting on the final image. For precise fingers, a separate opaque holdout is often easiest. A missing holdout appears in the selector and in shared-set revision checks.

## Add shallow relief to a painting

Choose **Depth map…** on a wall, floor or cutout and import a grayscale PNG, JPEG or WebP. The editor samples intensity and alpha on a 17 × 17 grid and stores the resulting 289 values in the card. No external file is required after import. Black pixels stay on the original plane. At 0.12 m, white pixels move 12 cm along the face normal. A negative value reverses this. Try a sideways camera move before increasing the displacement.

The grid uses 512 triangles. The preview, camera tracking, card ID and depth passes use the displaced positions. The main surface alone receives the relief. Use separate cards for letters on signs, bottles or other hard silhouettes. **Remove** restores the original flat surface.

## Project a single full-frame painting onto corners

1. Build two wall cards from the same full-frame image. Turn one so the two panels meet at a corner. For this exercise, avoid billboards that turn to face the lens.
2. At the intended reference frame, select each panel in turn and click **Pin view**. Celwick stores the stage eye and frame aspect. The source picture now lines up across the corner from that view.
3. Move the stage camera. Enable **Show unpainted areas** to mark portions of the selected surface that fall outside the reference painting in pink. The overlay appears in Space only. It does not inspect transparent holes or run a visibility test against other objects. Check background alpha with the coverage tool in **Sets**.
4. Add overscan or an adjoining painting before widening the move. **Repin view** captures the current stage camera again. **Unpin** restores the original texture coordinates.

The projector stays in world space. Moving a projected surface changes where the picture lands. Pinning uses the stage camera before the final 2D camera crop. The Blender handoff stores the first visible UV layout. Check moving or highly oblique projections after transfer.

## Open a trunk

Use the **Freight · three views** card in Tidewatch. Choose **Fit lid**. On frame 1 leave the opening at 0° and add a lid key. Move to frame 40 and set it to 82°. Scrub backward to check the rear hinge and the exposed edge. Try a 0.02 m overhang. The front and side retain their painted dimensions. The original top texture swings upward around the rear edge, revealing a shaded insert. You can attach a tracked point to the top. **Remove lid** restores the fixed top.

A fitted lid converts a flat card to a folded box. Set its depth and supply side and top art under **Edit → Surfaces and animation**. The shaded insert represents the interior as a single surface. Opening the lid does not generate unseen objects inside.

## Light a campfire or a shelf

Choose the flame or lamp, then **Add light pool**. Start with a warm tint, a radius of 1.5 m and power of 60%. Enter the floor or shelf height in metres. The pool follows the card's X and Z coordinates and fades radially. Its strength follows the card's keyed **Glow %** and opacity. Move an opaque object between the light and the lens to check the cutoff. Use a shared look in **Output** when several lamps should change together.

The pool is a horizontal additive surface. Keep it near a painted floor or shelf and size it to that surface. It does not automatically conform to slopes or cast shadows. Shadows and light pools are omitted from geometric ID and depth passes.

## Regression checks

- [Geometry tests](../test/space19.test.js) cover depth inheritance, animated keys, branch projection, raised UV contacts, reference-camera projection, the hinge and invalid settings.
- [Chrome workflows](../e2e/space19.js) compare sampled colors with and without WebGL, including a transparent holdout and a blocked light. They also check a 5.5 m displaced surface in the depth pass, the final 2D crop, UI edits and saved project data.
- Smooth images and hard edges can differ between the two renderers. The software renderer samples the nearest texel. WebGL uses linear filtering.

## Five follow-up experiments

These are proposed artist tests. Each includes a reference for further development.

| Experiment | Production check | Reference |
| --- | --- | --- |
| Timed holdouts | Give a hand a shelf matte for frames 10–18, then a bottle matte through frame 32. Verify no gap on frame 19. | [Holdout alpha](https://docs.blender.org/manual/en/4.3/render/shader_nodes/shader/holdout.html) |
| Protected relief regions | Paint a white ridge on a hill, freeze the sign at its base and test a gray midpoint for both inward and outward displacement. | [Displacement masks and midlevel](https://docs.blender.org/manual/en/5.0/modeling/modifiers/deform/displace.html) |
| Multiple projection plates | Register a front and reverse painting on a building. Rotate the camera through the corner and check the transition along one shared seam. | [UV Project](https://docs.blender.org/manual/en/latest/modeling/modifiers/modify/uv_project.html) |
| Adjustable hinge edges and stops | Attach a cupboard door to a vertical edge, cap it at 100° and check a mirrored copy. | [Axis limits](https://docs.blender.org/manual/en/5.0/animation/constraints/transform/limit_rotation.html) |
| Light receivers | Let a fire brighten the ground and one actor while preserving the cool silhouette of a foreground tree. Inspect the result under a moving camera. | [Light linking](https://docs.blender.org/manual/en/4.0/render/cycles/object_settings/light_linking.html) |
