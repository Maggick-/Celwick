# Live contacts and onion skins · 1.1

## Revise a moving grip

1. Open **File → Open Cable Car · IK** and go to frame **13**. The glove holds the strap at scene coordinates **901, 225**.
2. Select **Strap**, press **V** and change **X** to **60** and **Y** to **19**. Leave the arm keys alone.
3. Select **Upper arm → Rig → Two-bone IK**. The wrist now reads **919, 234**. Open **Contact range** to see which layer drives it. Scrub the whole shot to check the grip between keys.

![The glove follows the revised strap at frame 13. The Rig panel shows Strap as the driver for frames 1–48.](prop-contact.png)

### Pin a foot or attach a hand

Start with a [two-bone chain](CHARACTER.md#build-an-arm-or-a-leg). Pose the wrist or ankle at the contact point, then select the upper arm or thigh. Open **Rig → Two-bone IK → Contact range**.

- Choose **Scene · fixed point** for a planted foot. Choose a layer under **Follow** for a moving platform or prop. Celwick stores the current grip point relative to the prop, including any offset from its pivot. A rotation or scale change on the prop moves that point too.
- Enter **In** and **Out**, including the frame at the playhead, and choose **Pin range**. Both endpoints count. The timeline marks tracked contacts in teal and fixed pins in amber. Use **Hold end rotation** to keep a shoe level. Following a point alone leaves the end angle free.
- Select a range in the list to load its values. **Clear range** reveals the underlying motion over just those frames. Pinning a new interval over an old one replaces the overlapping portion. For example, a fixed pin on frames 9–17 in Cable Car leaves the strap driving 1–8 and 18–48. Undo restores the single interval.
- **Pick target**, **Key target**, switching to FK or keying a pose releases the current contact from that frame to its end. A pole edit changes the bend while keeping the grip. Contacts use absolute scene frames. Check their boundaries after retiming keys.
- A layer cannot follow its own chain, directly or through another layer. Celwick checks dependencies across the whole shot. Clear the contacts or choose **Bake motion and unbind** before deleting a tracked prop. Rig templates keep links inside the branch. For an external prop, the template stores a fixed scene target for each frame of contact.

### Limit the bend

**Joint limits** controls the angle at the elbow or knee across the chain's IK poses. A straight limb is 0° and a fully folded limb is 180°. In the Cable Car retake, try **Max °** of **12** and choose **Apply**. A warning reports how far the hand falls short in scene pixels. The segments keep their length. Choose **Reset** to restore the full range. Use the pole to choose which way the limb bends.

For a closer look at timing, use **Move** or **Camera**, enable **Show motion path** and choose **Path range**. A window of four, eight or sixteen frames on either side of the playhead isolates a short part of a long move.

## Compare selected poses

Open **Across the Ravine**, select **Fox** and go to frame **23**. Choose **View → Onion skin settings…**, or right-click the onion icon. Pick **Tagged frames**, enter **11, 35** and set opacity to **56%**. Open **Shift and trace** and try **−100** for **Earlier X** and **100** for **Later X** to separate the two silhouettes.

![The fox at frame 23 with red and cyan reference poses from frames 11 and 35.](tagged-poses.png)

| Compare by | When to use it |
| --- | --- |
| Drawing starts | Step across holds to compare distinct exposure starts. |
| Every frame | Inspect spacing as a camera or rig moves through a held drawing. |
| Tagged frames | Compare specific poses, including a frame inside a hold. Use **Tag frame** or enter a comma-separated list. Lilac triangles mark the saved frame numbers on the layer. |

Choose zero to six references in each direction. Earlier drawings appear red and later ones cyan. Each successive reference fades. Offsets translate the references in camera pixels and leave the artwork in place. Use **Reset offsets** to line up the views again.

**Cancel** restores the previous preview. **Apply and show** saves the settings with that layer in the project. Press **N** to hide or show the guides. Playback and exported images omit them.

## Checks and further research

The [model tests](../test/poses11.test.js) cover contact accuracy, joint limits, dependency loops, template transfer and reference selection. The [Chrome test](../e2e/poses11.js) changes only the strap at frame 13, checks wrist drift below 0.001 scene pixel at every frame in the saved shot, then compares a PNG exported with guides visible against the clean image byte for byte.

These are proposals for later releases. The acceptance checks describe how to decide whether to ship each one.

| Proposal | Production exercise | Starting point |
| --- | --- | --- |
| Blend into a moving grip | Pass a handle from one prop to another over frames 11–16. At 0% and 100% influence, reproduce the original endpoints exactly. Scrub the handoff and inspect the speed curve for a jump. | [Blender’s Child Of constraint](https://docs.blender.org/manual/en/latest/animation/constraints/relationship/child_of.html) |
| Register a tracing reference from two points | Mark the eyes on two poses. Rotate, scale and translate the ghost so both landmarks match within one pixel. Reset in one action and verify that exported pixels are unchanged. | [Harmony’s Shift and Trace](https://docs.toonboom.com/help/harmony-25/premium/paperless-animation/enable-shift-and-trace.html) |
| Aim a head or eyes at a moving layer | Follow a bird outside the cable car. Clamp head turn to ±25°, reject a target parented to the head, then compare the baked and live poses frame by frame. | [Blender’s Damped Track constraint](https://docs.blender.org/manual/en/latest/animation/constraints/tracking/damped_track.html) |
