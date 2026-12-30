# Artist workflows and research backlog

Updated 30 December 2026. The current [feature inventory](FEATURES.md) describes the release candidate. The estimates below are relative engineering sizes. Priorities reflect what we could reproduce in short projects. Artist interviews and long production trials are still needed.

## Decisions in the 1.0 candidate

- Keep each cut’s timing and notes separate from the drawing project. [Krita’s storyboard editor](https://docs.krita.org/en/reference_manual/dockers/storyboard_docker.html) puts shot context next to its picture. Celwick duplicates share a source, so a revised performance only needs to be relinked once. The [sequence exercise](SEQUENCE.md) checks this.
- Make compositing order visible. [Harmony’s composite documentation](https://docs.toonboom.com/help/harmony-25/premium/nodes/about-composite-node.html) describes combining several drawings before applying effects. Celwick flattens an isolated effect group at the front member, with a separate parent group for transform inheritance.
- Add a layered handoff. [Krita’s OpenRaster guide](https://docs.krita.org/en/general_concepts/file_formats/file_ora.html), the [archive layout](https://www.openraster.org/baseline/file-layout-spec.html) and the [layer stack specification](https://www.openraster.org/baseline/layer-stack-spec.html) informed the single-frame export. Automated checks cover the MIME entry, PNG paths, order, thumbnail and merged image. Real paint-application round trips are a release follow-up.
- Preserve manual acting choices. [Rhubarb's JSON output](https://github.com/DanielSWolf/rhubarb-lip-sync#json-format) provides timed mouth labels. The editor imports that data and previews collisions, with no recognition service or uploads. See [Dialogue and timing](PERFORMANCE.md) for the supported fields.
- The [character notes](CHARACTER.md) and [cleanup experiments](FINISH.md) expand the research into foot orientation, joint limits, trajectory comparison, landmark matching and stroke falloff.

## Next experiments in priority order

| Priority | Artist task and evidence | Smallest useful test | Size |
| --- | --- | --- | --- |
| 1 | **Bind a hand to a prop.** [Harmony IK constraints](https://docs.toonboom.com/help/harmony-25/premium/cut-out-animation/set-ik-keyframe-constraint.html) inform a distinction between position and rotation holds. | Change only the Cable Car strap at frame 13. A new layer-space target should keep the glove anchored across all 48 frames. Reject a dependency cycle. Bake before removing the prop. | M |
| 2 | **Exchange a cut with editorial.** [OpenTimelineIO’s adapter guide](https://opentimelineio.readthedocs.io/en/v0.18.0/tutorials/write-an-adapter.html) covers clips and external media references. | Exchange the three-shot board with OTIO at 24 and 30 fps. Keep notes, cut order, in points, repeated sources and duration to one frame. Report a missing file without altering the board. | M |
| 3 | **Check revisions in context.** [Krita’s storyboard workflow](https://docs.krita.org/en/reference_manual/dockers/storyboard_docker.html) includes comments beside scene pictures. | Store a revision and approval status per cut, print a contact sheet and show which cuts changed when the shared background is replaced. | S |
| 4 | **Choose useful onion skins.** [Grease Pencil onion skinning](https://docs.blender.org/manual/en/4.4/grease_pencil/properties/onion_skinning.html) exposes options per layer. | On the fox, show only the two contact poses while reviewing a breakdown. Step by frame, drawing or tagged key. Confirm a clean export. | S |
| 5 | **Refine cloth and expressions.** [Harmony’s deformers](https://docs.toonboom.com/help/harmony-25/premium/getting-started/deformation.html) provide useful comparisons for flexible parts. | Add a fourth handle and paintable weight falloff. Keep the Silk seam within one pixel and preserve point width after a bake. Compare with the existing strip. | L |
| 6 | **Review and retry batch jobs.** [OpenToonz’s production workflow](https://opentoonz.readthedocs.io/en/latest/production_workflow.html) describes rendering multiple scenes. | Persist a per-shot queue, skip verified frames on resume and show remaining disk needs. Cancel at frame 97 and resume without rewriting the first 96 files. | L |
| 7 | **Draw reusable weather and dust.** [OpenToonz’s particle effect](https://opentoonz.readthedocs.io/en/latest/using_the_particles_effect.html) suggests scattering an artist’s own drawings. | Emit five dust shapes at landing. A saved seed must reproduce the same positions during backward scrubbing, a fresh launch and a batch render. | M |
| 8 | **Reuse a lighting setup.** [Harmony’s group documentation](https://docs.toonboom.com/help/harmony-25/premium/nodes/about-group-node.html) distinguishes group and composite behavior. | Prototype reusable subgraphs with an explicit matte input. Compare a highlight and shadow at frames 11, 23 and 36. Reject cycles and preserve the current linear group as a fallback. | L |
| 9 | **Retake a longer line.** Compare the current cue importer with a local recognizer feeding the same table. | With artist-supplied WAVs and manually marked closures, count wrong transitions and correction time. Preserve pinned frames and measure the value of offline detection before bundling a model. | L |

## Earlier research log

These nine proposals were written for version 0.5. The release candidate implements the initial workflows in all nine areas. A general node editor, unrestricted mesh deformation, automatic recognition and external editorial interchange remain open.

## What changed during this review

An animator working on a line of dialogue needs to see the available drawings while listening to individual frames. Harmony documents this pairing of [sound scrubbing and thumbnail substitutions](https://docs.toonboom.com/help/harmony-25/essentials/cut-out-animation/animate-lip-sync.html). Celwick now crops each of the first nine library previews to the occupied area of the cel. Click a preview or type its number in **Rig**. Try it on the Mouth layer of **Sidelong Glance**.

The [Harmony overview of exposures and columns](https://docs.toonboom.com/help/harmony-25/essentials/layers/about-layer-column.html) explains how an exposure sheet and a timeline can describe the same data. Celwick's sheet now reads the actual drawing and motion tracks. The first frame that uses a linked drawing supplies its number throughout the sheet.

## Original 0.5 proposals and acceptance tests

These are historical design targets. Consult the current feature guide for actual limits.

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

## Release engineering follow-up

- **Protect longer shots first.** Measure peak memory while exporting an image sequence. Measure the implemented single-frame queue against a two-frame queue. Test cancel, disk-full handling, atomic replacement and time to first frame on both desktop platforms.
- **Make input predictable.** Try short tapered strokes and fast direction changes on a real pen display and a trackpad. Compare latency, jitter and end points at different zoom levels, then tune the stabilizer presets. A simulated pressure test cannot measure pen hardware.
- **Verify platform support.** Launch a clean Mac build on both processor families. Exercise file dialogs, keyboard commands, WebCodecs, display scale and recovery. Record model and OS version. Signing and notarization are separate release tasks.

## Research log for the next iteration

For each proposal, start with an original 2–5 second scene and record the editor version, OS, frame numbers, current workaround and expected result. Count the manual edits and repeated operations. Compare the same task after the change. Save the smallest scene that reproduces a failure and add a regression test. Promote a proposal to the [feature inventory](FEATURES.md) only when a user can reach the control and the workflow passes.

Next interviews should ask a cutout animator to revise an existing line and a hand-drawn animator to add a breakdown without disturbing the contact frame. Record where each artist leaves the editor or loses a manual correction. No user interviews have been conducted yet.
