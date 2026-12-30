# What to build after 0.5

Reviewed 30 December 2026. These are product proposals based on published tool documentation and the small shots shipped with Celwick. They describe workflows artists can try. They make no assumptions about the private production files or pipelines of any television series.

## What changed during this review

An animator working on a line of dialogue needs to see the available drawings while listening to individual frames. Harmony documents this pairing of [sound scrubbing and thumbnail substitutions](https://docs.toonboom.com/help/harmony-25/essentials/cut-out-animation/animate-lip-sync.html). Celwick now crops each of the first nine library previews to the occupied area of the cel. Click a preview or type its number in **Rig**. Try it on the Mouth layer of **Sidelong Glance**.

The [Harmony overview of exposures and columns](https://docs.toonboom.com/help/harmony-25/essentials/layers/about-layer-column.html) explains how an exposure sheet and a timeline can describe the same data. Celwick's sheet now reads the actual drawing and motion tracks. The first frame that uses a linked drawing supplies its number throughout the sheet.

## Proposed work, in priority order

The first four items remove obstacles that show up in the bundled examples. The order is a design recommendation. Relative size estimates are for one feature with tests and a documented sample.

| Order | Artist need and evidence | Celwick implementation and acceptance test | Size |
| --- | --- | --- | --- |
| 1 | Correct a mouth pass without losing hand edits. [Harmony's lip-sync mapping](https://docs.toonboom.com/help/harmony-25/essentials/sound/map-lip-sync-detection.html) separates detection from drawing assignment. | Import timed cues from JSON or CSV. Map a cue label to a named drawing. Preview collisions, preserve pinned closures and accept a range in one undo. A second import must leave manual overrides untouched. Evaluate an optional offline recognizer only after that interchange works. | M |
| 2 | Adjust several tracks during a retake. [Harmony's exposure guide](https://docs.toonboom.com/help/harmony-25/advanced/timing/about-exposure.html) describes planning a shot by columns. | Extend the selection model to multiple layer IDs. Move eyes and mouth by three frames with or without their parent keys. A locked layer or collision must leave the whole transaction unchanged. | M |
| 3 | Keep a hand pinned while its parent moves. [OpenToonz cutout animation](https://opentoonz.readthedocs.io/en/latest/creating_cutout_animation.html) describes hierarchical sections and skeleton controls. | Add two-bone IK with an elbow direction control and explicit FK switching. Test the wrist against a stationary prop through 48 frames. Keep drift below one scene pixel and match the pose on the switch frame. | L |
| 4 | Control camera speed independently from zoom. [Krita's animation curves](https://docs.krita.org/en/reference_manual/dockers/animation_curves.html) describe scalar keyframes and tangent controls. | Migrate the shared outgoing curve to optional curves on X, Y, zoom and roll. Let the zoom settle early while the background keeps panning. Loading a v2 file must preserve the old camera at every frame. | L |
| 5 | Generate a useful starting in-between for a moving scarf. [Blender Grease Pencil interpolation](https://docs.blender.org/manual/en/5.0/grease_pencil/modes/draw/tools/interpolate.html) lets the artist position a new breakdown between poses. | Opt in per pair of selected strokes. Resample by arc length and allow reversing point order. A 40 percent breakdown must be an independent drawing. Canceling leaves both endpoints and their timing unchanged. | M |
| 6 | Bend hair or fabric around a pose. [OpenToonz Plastic](https://opentoonz.readthedocs.io/en/latest/create_animations_using_plastic_tool.html) combines a mesh and skeleton. | Start with a short weighted strip, explicit rest pose and a weight overlay. Deforming the scarf must keep the neck seam pinned. Bake the result to ordinary editable cels before generalizing to a mesh editor. | L |
| 7 | Carry a character's color design between lighting conditions. [Harmony's swatch guide](https://docs.toonboom.com/help/harmony-25/premium/colour/about-colour-swatch.html) includes solids, gradients and textures. | Extend swatches with named color variants, then gradients. A day-to-night switch must update every linked coat drawing, preserve independent colors, and survive a template round trip. | M |
| 8 | Share a lighting effect across several layers. [Harmony's Node view](https://docs.toonboom.com/help/harmony-25/premium/reference/view/node-view.html) represents compositing as connected operations. | Start with ordered effect groups, then reusable subgraphs if the shot requires them. Test a shared matte and shadow, reject cycles, and compare preview and exported RGBA values over transparency. | L |
| 9 | Change the timing of a sequence before polishing a shot. [Krita's storyboard editor](https://docs.krita.org/en/reference_manual/dockers/storyboard_docker.html) provides scene ordering and durations. | A sequence references separate project files, thumbnails, ranges and notes. Reorder three shots, adjust a cut and export a review reel with the correct total duration. Report missing files without overwriting any project. | L |

## Release engineering alongside the feature work

- **Protect longer shots first.** Measure peak memory while exporting an image sequence. Move PNG compression and ZIP writes to a bounded queue. Test cancel, disk-full handling, atomic replacement and time to first frame on both desktop platforms.
- **Make input predictable.** Try short tapered strokes and fast direction changes on a real pen display and a trackpad. Compare latency, jitter and end points at different zoom levels, then tune the stabilizer presets. A simulated pressure test cannot measure pen hardware.
- **Verify platform support.** Launch a clean Mac build on both processor families. Exercise file dialogs, keyboard commands, WebCodecs, display scale and recovery. Record model and OS version. Signing and notarization are separate release tasks.

## Research log for the next iteration

For each proposal, start with an original 2–5 second scene and record the editor version, OS, frame numbers, current workaround and expected result. Count the manual edits and repeated operations. Compare the same task after the change. Save the smallest scene that reproduces a failure and add a regression test. Promote a proposal to the [feature inventory](FEATURES.md) only when a user can reach the control and the workflow passes.

Next interviews should ask a cutout animator to revise an existing line and a hand-drawn animator to add a breakdown without disturbing the contact frame. Record where each artist leaves the editor or loses a manual correction. No user interviews have been conducted yet.
