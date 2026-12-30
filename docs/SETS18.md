# Revise a 2.5D set across shots

Open **File → Open Tidewatch · Cards**, then choose **Card stage → Sets**. The controls apply to the card selected at left. The gold coordinates show its current position in the world. The Edit tab holds its local coordinates. Use **Undo** within the stage, **Apply set** to commit or **Cancel** to discard the session.

![The Tidewatch freight crate turns about a group pivot while resting on the jetty](sets18.png)

## Move a group without rebuilding the animation

1. Select **Freight · three views**. Choose **+ Group at card** and name it **Cargo**.
2. Expand **Members** and check another prop. A card belongs to one group at a time. Alternatively, select another card in the left rail and choose **Cargo** from **Group**.
3. Add a group key on frame 1. Scrub to 36 and change **Move X** to 0.5 and **Turn** to 20°. Press Play. The second prop travels around the crate's bottom center. **Pivot X/Z** moves the shared center of rotation in the rest pose.
4. Use **Edit** for a card's own keys. For example, slide a cup on a rotating table. **Move X**, **Lift Y**, **Move Z** and **Turn** in Sets are independent group channels. Edits change the entire move until the first group key is added. After that, edits create keys at the playhead.
5. Choose **Independent** to release one card, or **Dissolve** to release every member. Both preserve the current placement and each card's local curves. They discard the group's influence on released cards at other frames. Keep the original project to retain the complete group move.

## Mark shelf and floor contacts

Set the first bottle's bottom edge on the shelf. Crop unused transparent padding from the source first. Click **+ Mark height** and give the contact a name. Choose that contact on the other bottles, or use **Snap whole group** for a group whose members all rest on the same line.

**Height** sets the world Y at **Origin**. A slope of 5% along X raises the support by 5 cm for each metre to the right. Choose Z for a path that rises away from the camera. The support follows the bottom center after movement and rotation, overriding vertical keys while attached. **Free height** releases one object at its present height. **Remove** releases all objects on that support.

## Share a location and protect a variation

1. In **Shared set**, enter a location name and click **Create link**. **Save set…** writes a reusable file containing the new identity and card identifiers. **Apply set** and save the project.
2. Open that saved set in a different shot. Change its camera. For a broken window that exists only here, select the window and check **Keep this card local**. Replace the artwork and save the second shot.
3. Add the two projects to **Sequence** with **Q → + Project…**. Choose the source with the preferred set as the master. If you edited it outside the board, use **Update from current scene** or **Relink…** first.
4. Choose **Sets…** in the shot panel. Compare before and after at the first cut's thumbnail or start frame for each linked source. Review additions, removals and local card counts. Sources with unresolved live anchors, holdouts, light masks or camera targets start unchecked. Select the updates, then confirm. **Undo** on the board reverses the batch.

The board stores self-contained projects. A matching name alone cannot establish a link. The update follows a shared identity, keeps each receiving shot's camera takes, cuts, character planes and drawing layers, and trims incoming keys past its duration. Group, shelf and light definitions follow the master. A local card keeps its own artwork and keys while following any shared group and shelf. Missing definitions still used by protected cards are retained. Cards marked local on the master are excluded from publication. **Detach** ends sharing for the shot.

The update revises the board's embedded sources and marks their cuts and adjacent affected dissolves for review. The original project files stay unchanged. Each source still counts toward the board's 96 MiB budget.

## Attach a hand or gaze

After applying the stage, choose **Rig → Track a card…**. Pick a face and a position in percentages. Leave the live option on. Use the resulting hidden layer as the target of a gaze, a grip or a prop handoff. The anchor follows the physical card, including its group and camera, through a change of name or card order. It follows the same location within each drawing of a sequence.

If a card is removed or a box face disappears at the current frame, Sets reports the issue and the helper uses its saved motion keys. Check the complete move before delivery. [Rebind or bake the helper](ACTING.md#track-a-point-on-a-card) before removing its original target.

## Import moving artwork

Choose one sequence with a common prefix, dimensions and extension, such as `smoke_1001.png` through `smoke_1048.png`. Set **Hold** to 2 for drawings on twos. Missing numbers inside the range repeat the previous picture under **Hold**, or disappear for that interval under **Blank**. Choose the gap policy before importing. The status line identifies missing numbers.

- **+ Sequence…** creates one new card. **On card…** replaces the selected main image while retaining placement, keys and auxiliary textures.
- **Loop** starts again after the last exposure. Turn it off to hold the last picture. Use **Retime** to apply a different hold or repeat mode to an existing sequence. **Use still** keeps the sampled picture.
- Playback begins at scene frame 1. A 48-drawing sequence held for two frames loops after 96 scene frames, or four seconds at 24 fps. Check frames 96 and 97 for a seam.
- Select up to 384 PNG, WebP or JPEG files spanning at most 480 numbered positions. The [project limits](CARDS.md#save-and-deliver) still apply. A transparent PNG sequence helps preserve clean edges.

## Find the first uncovered frame

Choose **Behind cels → Scan move**. The scan checks every frame at project resolution with the stage and final 2D camera transforms. It ignores the scene fill, cels, solo view and drawing masks. Use **This frame** for a quick check. **First gap** jumps to the earliest affected frame.

Pixels below alpha 254 out of 255 count as uncovered. The readout gives the first affected pixel from the upper left, maximum uncovered count and maximum number of interior pixels. The crop is the smallest uniform whole-pixel inset that removes all uncovered regions connected to an edge by horizontal or vertical neighbors. An enclosed pinhole needs a patch. **No safe crop** means the suggested inset would eliminate the image. The scan only reports coverage. Refit the backdrop or extend the painting and scan again. Test **In front of cels** separately when inspecting a foreground mask. Open areas there are usually intentional.

## Reproduce the checks

Run `node --test test/sets18.test.js e2e/sets18.js` with Google Chrome installed. Exercises cover a rotating eight-piece group, ten contacts, six linked projects, a live track among 102 cards, a 48-picture loop with a missing number, coverage scans and board undo. See the [next production experiments](SET-RESEARCH.md).
