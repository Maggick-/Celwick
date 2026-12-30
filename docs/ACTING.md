# Acting and prop control

Try **File → Open Firefly · Acting** for a face with nine saved poses and separate head and pupil tracking. **File → Open Double Strap · Handoff** shows a moving grip. **File → Open Tidewatch · Cards** has an animated set camera and a lighthouse you can use as an aim point.

## Track a point on a card

1. In **Tidewatch**, choose **Rig → Track a card…** on an ordinary layer. Select **Beacon island**. Keep **From left** at 50 and set **From top** to 28. A mint crosshair marks a point on the tower. Scrub the shot to check it.
2. Leave **Follow camera and card edits live** checked and choose **Create track**. A hidden layer named **Track · Beacon island** evaluates the attachment while you work. It saves one backup key for each scene frame. The layer's pivot follows the selected point. Its drawing is empty. The crosshair only appears during setup.
3. Select a separate character or prop. Choose the tracking layer under **Gaze…**, **Contact range** or **Pass prop between hands…**. For a hand on a railing, pose the hand at the contact point first and pin it to the tracking layer. Keep character parallax at 100% for the same 2D camera response as the stage.
4. Move the camera and the island in **Card stage**. The live point follows both, even after a card rename or reorder. If you assign a separate character depth, use the same depth for the helper. A missing card or unavailable surface uses the saved keys. Check **Card stage → Sets** for warnings.
5. To revise the anchor, select the hidden layer and choose **Refresh card track…**. Confirm the card, especially on a sampled track from an older scene. **Replace track** retains the layer ID for existing followers and overwrites its backup keys. Uncheck the live option to bake the current move, or check it to convert an older sampled track. Undo restores the previous track.

![A point on the Tidewatch lighthouse as a target for a character](card-track.png)

Coordinates are percentages of the chosen surface, including transparent borders. On an angled wall Celwick locates the point in the physical rectangle before projecting it. On a billboard the rectangle turns with the camera. The target follows the same percentage of each animation tile. A folded box offers its main, side and top surfaces. Only use a face that stays in view throughout the move. Changing to the opposite face can change the anchor. Targets follow geometry through occlusion and do not track moving details inside the picture. A point that crosses the near plane or exceeds the scene limits prevents the operation.

## Mix a performance

Open **Firefly**, choose **Head**, go to frame 12 and open **Rig → Pose mixer…**. Drag across the grid. Try **X 78%, Y 83%**. Click a thumbnail to jump to a saved pose. **Before** toggles the existing picture. The preview frame slider scrubs the result without moving the frame you are editing.

![Pose mixer with nine stops, a moving gaze target and a switched mouth drawing](pose-mixer.png)

- **Grid · 3 × 3** blends neighboring poses on two axes. Use the nine selectors to assign them. **Slider · 2 poses** and **Slider · 3 poses** let you create a single control for a shrug, blink or expression. Angle blends follow the short path across ±180°.
- **Switch saved drawings** changes named library drawings when the control reaches the chosen percentage of each step. The grid applies that decision on each axis. In Firefly, the bottom row uses **Reply**. Turn switching off to preserve a timed line of dialogue.
- **Key frame** changes motion and optional drawing exposures on the branch in one edit. Keying a live arm releases the remainder of its current grip. Locked layers and replacements of pinned holds are refused. **Save controls only** stores the layout and current mix for later without changing keys. Each layer stores one controller. The motion keys it writes can be edited directly.
- To make a custom control, save at least two presets with the same branch under **Rig → Pose presets**. A new preset records the name of any library drawing exposed on each part. Ordinary unnamed drawings remain on their own tracks. Reassign a missing drawing under its original library name or turn switching off. Removing a pose used by a controller clears that controller.

These controls interpolate the transforms you supply. For a turn that reveals the far ear or changes a silhouette, supply alternate drawings. A flat drawing cannot reveal unseen artwork automatically.

## Lead with the eyes

In **Firefly**, the pupils follow the insect immediately. The head follows three frames later. Select **Head → Rig → Gaze · on…** and compare delay 0 with 5. Scrub near frame 16 as the insect changes direction.

| Control | Result |
| --- | --- |
| Follow pivot of | Aim at another layer, including a hidden target or a sampled card. Circular targets and layers inside the driven branch are excluded. |
| Head or prop | Rotate around the keyed pose. Facing 0° means right, −90° means up. Max turn bounds the correction. In Firefly the maximum is 25°, applied at 50% strength. |
| Pupils | Translate the layer toward the target with travel measured in the parent's local pixels. Keep pupils separate from the fixed eye shapes. |
| Delay | Sample the target up to 24 frames earlier, holding the first frame at the start of the shot. |
| Bake gaze | Record one local motion key per frame and disconnect. **Remove** restores the underlying keyed motion. |

A gaze, a prop pass and IK cannot drive the same joint together. Bake a constraint to make the motion independent. For a reusable rig, include target layers inside the exported branch or bake before export.

## Transfer a grip

In **Double Strap**, the glove follows **Strap** through frame 11, reaches **Second strap** on frame 16, then returns on frames 29–36. Move only a strap key and play again. Both endpoints recalculate at every frame.

![A courier transferring the grip between two moving straps](grip-transfer.png)

**One hand moving between two props.** Set a [contact range](POSES11.md) on a two-bone arm. At the start of the move, open **Two-bone IK → Contact range → Transfer grip…**. Choose the receiving prop, first and last frames, and an offset from its pivot. Choose linear or eased timing. Leave **Continue to end of original range** on to keep holding after the transfer. An untrimmed transfer can be edited from inside the interval. For a split transfer, first replace it with an ordinary contact. The hand can still fall short when a joint hits its reach limit.

**One prop moving between two hands.** Select the object layer and set its pivot where it is held. Open **Rig → Pass prop between hands…**. Choose two different hands, start at 11 and end at 16. Each offset rotates and scales in its own hand's coordinates. The prop follows the first hand before frame 11 and the receiving hand after 16. Its own keyed rotation and scale still apply. The pass overrides position for the full shot. Use **Bake pass** for ordinary motion keys. Remove the pass to reveal the original keys. A hand already pinned to the prop cannot also drive it.

## Generate mouth cues

1. Open **Sidelong Glance**, select **Mouth** and pin a hand-timed closure. Import a local mono or stereo WAV through **Audio**. Save at least two library drawings, ideally **Rest** and **Open**. Add **Wide** for a larger opening.
2. Choose **Cues… → Generate mouth cues from a WAV**. Select the dialogue lane. **Analyze** reads the original samples with their timeline offset. Mute and playback gain do not change the analysis.
3. Inspect the chart and drawing assignments. Gray marks quiet frames, cyan marks speech-level energy and gold marks loud frames. Pink marks pinned frames. Lower **Rest below** if quiet syllables vanish. Clear **Wide** for a two-drawing performance. Use **Hold** from one to eight frames to reduce rapid changes. Rerun **Analyze** after changing settings.
4. Confirm the replacements in the cue list. **Apply cues** updates only accepted intervals. A pin splits a proposed hold so nearby editable frames can still be revised.

The analysis uses per-frame RMS level across channels, a 3 dB margin against rapid switches, and a hold interval. It proposes mouth opening from sound energy. It cannot identify phonemes, consonant closures or words. Use a clean voice track. For phonetic timing, [import an external Rhubarb or manual cue list](PERFORMANCE.md).

## Checks and follow-up experiments

Run `node --test test/acting.test.js e2e/acting.js` with an installed Google Chrome. Model tests cover the nine pose stops, angle wrapping, two moving hands, reachable grips, sampled card projections, rig transfer, gaze baking, dependency rejection and stereo analysis. The browser test checks controller previews, baking, both transfer directions, protected cues and refreshing a card target. The audio check uses synthetic level changes. Artist correction time and speech accuracy still need a real dialogue trial.

| Proposed experiment | Acceptance exercise | Reference |
| --- | --- | --- |
| Surface orientation on a grip | Turn a crank and compare the wrist's local angle to the projected handle at 12 marked frames. | [Blender constrained tracking](https://docs.blender.org/manual/en/latest/animation/constraints/tracking/locked_track.html) |
| Mirrored acting presets | Apply a left-hand pose on the right, then compare a partial strength blend with the initial silhouette. | [Blender pose library](https://docs.blender.org/manual/en/dev/animation/armatures/posing/editing/pose_library.html) |
| Secondary motion on accessories | Let a coat cuff follow a reach. Seek frames out of order, then compare the baked and live paths through the stop. | [Harmony dynamic spring](https://docs.toonboom.com/help/harmony-25/premium/reference/node/constraint/dynamic-spring-node.html) |
| Continuous controller animation | Key the two axes of a grid and revise the center pose once across a whole line. Compare with today's per-part keys. | [Harmony grid wizard](https://docs.toonboom.com/help/harmony-25/premium/master-controller/about-grid-wizard.html) and [slider workflow](https://docs.toonboom.com/help/harmony-25/premium/master-controller/use-slider-wizard.html) |
| Multiple handoffs | Pass one object between three people, then put it onto a moving tray. Keep the grip point at each endpoint. | [Blender Child Of](https://docs.blender.org/manual/en/latest/animation/constraints/relationship/child_of.html) |
| Reach warnings across a range | Highlight every frame where the target exceeds the limb's reach before committing a pass. | [Blender distance limits](https://docs.blender.org/manual/en/5.0/animation/constraints/transform/limit_distance.html) |
| Compare manual, level-based and recognized timing | On the same actor-supplied WAV, record closure errors, total drawing changes and minutes spent correcting each method. Protect the same closures in every trial. | [Rhubarb Lip Sync](https://github.com/DanielSWolf/rhubarb-lip-sync#json-format) |
