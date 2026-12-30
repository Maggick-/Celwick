# Posing a character

For pose sliders, a two-axis controller, live gaze targets, passing a prop between hands or following a point on a stage card, see [Acting and prop control](ACTING.md).

Open **File → Open Cable Car · IK**. This editable, 48-frame shot follows a courier holding a swaying strap. The courier's torso rotates separately from the strap. The arm bends to keep the glove on the grip.

![Cable Car at frame 13 with shoulder, elbow and wrist guides visible](cable.png)

## Try the arm

1. Go to frame 13. **Rig → Two-bone IK** shows the wrist at world coordinates **901, 225**. Select **Flip pole** to change which way the elbow bends. The glove stays on the grip. Undo.
2. Select **Switch to FK**. The arm keeps its visible pose. Press **V** and rotate the forearm directly, or return to **Upper arm → Rig** and select **Pin here** to resume inverse kinematics at the current wrist.
3. At frame 19 choose **Pick target** and click on the canvas. For a precise target, enter **799** and **297** and choose **Key target**. Use **Pick pole** and click on the side where the elbow should bend. The diamond marks this world-space pole. Escape cancels a pick.
4. Check **Hold end rotation** to keep the glove’s current world angle as the arm moves. Try the same control with a planted foot. The ankle position and the shoe angle can stay fixed while the hips move.
5. Open **Pose presets**, name this pose and save it. At another frame choose **Key pose**. The upper arm, forearm and glove are keyed together. Undo once to restore the previous keys.

The wrist now follows the strap directly on frames 1–48. Move only the strap to revise the reach. Manual target keys, switching to FK or applying a pose releases the remaining section of that contact. An orange joint marks the actual end position. A mint square marks the target. A reach warning reports their separation in scene pixels. See [Live contacts and onion skins](POSES11.md) for range pins and joint limits.

## Build an arm or a leg

1. Put each segment on its own layer. Use **Rig → Pick pivot** to place the upper arm pivot at the shoulder, forearm pivot at the elbow and hand pivot at the wrist. For a leg, use hip, knee and ankle.
2. Set the hand’s parent to the forearm and the forearm’s parent to the upper arm. The upper arm may itself be parented to a moving torso. Keep camera parallax consistent across the limb.
3. Select the upper arm. In **Rig → Two-bone IK**, choose the forearm under **Lower bone**, the hand under **End layer**, and **Pin current pose**. The selected layer owns the target keys. Three distinct pivots and three editable layers are required. Each joint belongs to one chain.
4. Move the torso or set another target. World positions stay in scene coordinates before the camera transform. **Pick pole** guides the bend toward a point. **Flip pole** replaces that point with a fixed bend side. Avoid crossing the shoulder-to-wrist axis with the pole unless you want a flip.
5. The **K** shortcut toggles a motion key. Target keys also live on the upper layer’s motion track. Removing or retiming one moves the IK event with it. A plain transform key between two target keys leaves the target interpolation intact. The target follows X and Y easing on the outgoing target key.

**Switch to FK** records the solved joint angles at the playhead. This preserves the displayed pose on the switch frame. As with any new key, check the timing of neighboring intervals. **Bake motion and unbind** converts the solved motion to ordinary per-frame keys for the full shot, including the hand or foot when its rotation was held. Bake before reparenting a lower joint or deleting a connected layer. Undo restores the live chain.

## Organize and reuse

- **Rig → Layer groups** lists layers with the same parent. Check siblings and choose **Group**. Celwick inserts a new parent and preserves the drawing order. Key that parent to move its descendants. Group visibility and opacity affect descendants individually, including nested groups. Use the effect controls for shared compositing.
- **Ungroup at this frame** releases the children using the current transform. The group's animation and opacity are removed. Move any artwork on the group itself to a separate layer first.
- **Pose presets** stores up to 80 named poses per branch. Each stores the local transforms and current IK targets for that layer and its descendants. The drawing tracks remain independent. Unlock all affected layers before applying a pose. A child moved outside the branch must be reconnected before applying an old preset.
- **Save rig** on the branch root carries its presets, joint references and target keys to another scene. **Add rig** gives each instance independent IDs. Vector templates scale pivot, pole and target coordinates to the destination.

## Time the camera and inspect motion

In **Move** or **Camera**, choose **Timing channel**. Shared interpolation is the default. Override X, Y, rotation or scale for the outgoing interval on a key. For example, set **Scale → Hold** and **X position → Custom Bézier** to pan across the shot before the zoom changes. Choose **Use shared timing** on an individual channel to remove its override. The four channels use the same key frame numbers.

Drag either Bézier handle, or focus the graph and press **1** or **2** to choose a handle. Arrow keys nudge by 0.01 and Shift increases the step to 0.1.

**Show motion path** marks the playhead in white, keys in amber and individual frames in turquoise. A layer path follows its pivot. **World** projects the whole trajectory through the current camera. **Screen** includes the camera and parallax on each sampled frame. The camera’s own path tracks its center. **Path range** limits the trail to four, eight or sixteen frames on each side of the playhead, or the full shot. Paths and joint guides stay out of exports.

## Verification and next research

The [model tests](../test/character.test.js) track the glove against the moving strap, a foot against a scrolling platform, and an ankle under a rotating parent. The test checks less than one scene pixel of contact drift at each of 48 frames. Other cases cover unreachable targets, pole interpolation, rotation holds, template resizing, baking, path projection and damaged project data. The [Chrome workflow](../e2e/character.js) also compares the visible image before and after a switch to FK.

| Reference | What it informed | Exercise |
| --- | --- | --- |
| [Harmony’s IK keyframe constraints](https://docs.toonboom.com/help/harmony-25/premium/cut-out-animation/set-ik-keyframe-constraint.html) | A pinned foot needs control over orientation as well as location. Celwick offers a keyed end rotation hold. | Pin a heel for frames 9–17. Compare the pose before and after the interval, plus sole drift within it. |
| [Harmony’s IK setup](https://docs.toonboom.com/help/harmony-25/premium/cut-out-animation/about-ik-setup.html) | A pole controls bend direction. Joint limits constrain the elbow or knee flexion in IK. | Test a knee limit over a 48-frame walk. When a target exceeds the limit, check the residual distance without stretching a drawing. |
| [Blender's motion paths](https://docs.blender.org/manual/en/latest/animation/motion_paths.html) | Visualizing the path helps diagnose uneven spacing. The editor samples the entire shot in world or screen space. | Compare the full path with a moving window of eight frames on each side of the playhead. Test whether a small hitch is easier to locate. |

The [1.1 regression tests](../test/poses11.test.js) cover a revised prop, rotated grip offsets, mixed fixed and tracked contacts, dependency cycles, template remapping, joint limits and deletion after baking.
