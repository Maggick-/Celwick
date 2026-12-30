# Artist workflows and research backlog

Updated 30 December 2026. The current [feature inventory](FEATURES.md) describes the release candidate. The estimates below are relative engineering sizes. Priorities reflect what we could reproduce in short projects. Artist interviews and long production trials are still needed.

## Findings from 2.1

The four original milestones below now have working controls in [Sets](SETS18.md), [Space](SPACE19.md), [Camera](CAMERA20.md) and [Output](EXCHANGE21.md). The production trial used a shared night exterior, two forest takes, a hinged chest and a shelf with 102 separately positioned prop cards. The new shots and reference material remain private. The public sample **The Signal** exercises the same camera and prop controls on original harbor artwork.

- The wide and close shots shared most placements. A foreground stump had to remain hidden for one view. Whole-card overrides worked for that change. An artist who wants to retain just one painting while inheriting new motion still needs finer control.
- A placement file can represent several bottles as one painted strip. Check the silhouette before blocking a pickup. The trial selected a separate green bottle and animated its departure from the clean shelf. A separate contact point for a replacement painting would save another placement pass.
- A close camera exposed the edge of a distant painting. Extending the sky and the side silhouette fixed the illustrated harbor. Run the coverage scan after locking a new take.
- Blender projected the stage samples within one pixel. Matching geometry alone does not reproduce the lighting and optical treatments. Send the full composite as a reference. See [measurements and limits](VALIDATION.md).

**Next research** covers [16 set and acting trials](SET-RESEARCH.md) and [12 camera and finishing trials](NEXT21.md). [Five geometry](SPACE19.md#five-follow-up-experiments) and [four camera follow-ups](CAMERA20.md#further-camera-experiments) give additional exercises. These are proposed production tests, separate from the release inventory.

## Image cards and camera staging in 1.7

Two local production exercises motivated the [card stage](CARDS.md). A campfire used a screen-space layout of transparent cutouts, depth values, a clean sky, a ground texture and an animated fire sheet. A woodland set instead used a horizontal floor, six surrounding panels and props with separate front, side and top pictures. A related shelf test placed 102 objects over an empty wall. Each needs a different import strategy. None of the source projects or their pictures are distributed with Celwick.

| Production question | Implementation and evidence |
| --- | --- |
| Can an artist separate depth without losing the drawing's composition? | We project the bottom center and size along the same view ray. At the reference pose a card looks unchanged. In a sideways move, a card at 4 m travels three times as far across the picture as a card at 12 m. See [Harmony multiplanes](https://docs.toonboom.com/help/harmony-25/premium/getting-started/multiplane.html), [top and side staging](https://docs.toonboom.com/help/harmony-25/premium/staging/set-up-multiplane.html) and [OpenToonz camera and column movement](https://opentoonz.readthedocs.io/en/latest/creating_movements.html). |
| How should a flat drawing behave when the camera turns? | Trees can face the lens and walls remain fixed. A three-view prop uses separate painted surfaces. [Blender mesh planes](https://docs.blender.org/manual/en/latest/modeling/meshes/import_images_as_planes.html) informed the image aspect and alpha controls. [Godot billboards](https://docs.godotengine.org/en/stable/classes/class_spritebase3d.html) informed the upright facing mode. |
| How can we avoid seeing beyond the background? | Fit a static wall to the union of camera-frustum corner intersections over the whole move. Use additional panels when the view turns past the wall. [Blender camera optics](https://docs.blender.org/manual/en/latest/render/cameras.html) give a reference for field of view and framing. |
| Can a character interact with a moving card? | The [surface tracker](ACTING.md#track-a-point-on-a-card) projects the point in physical coordinates before solving for the 2D target. The test samples an angled wall over 48 frames. The next step is a live dependency with explicit warnings when a referenced face disappears. |
| How do we revise a card without exposing a second copy? | Keep an empty wall or clean plate, register each replacement using its original bounds, and test with a sideways shift. A seated character and chair sometimes work best as a single drawing. For independent acting, restore clean occlusion layers at the seat, arms and table edge. |
| Why split front cards from the set? | Partly transparent surfaces and intersecting geometry complicate ordering. Celwick uses separate passes around the animation stack. The floor draws first, with contact shadows above it. [Unreal's translucency priority](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Landscape/ULandscapeSplineControlPoint/TranslucencySortPriority) and [Godot material transparency](https://docs.godotengine.org/en/latest/tutorials/3d/standard_material_3d.html) are starting points for studying more precise occlusion. |

## Twenty-four new experiments

These were the initial targets for 1.8 through 2.1. The feature guides explain the implemented scope and limits. Longer production trials remain open. Validate each on original artwork. Track setup time, frames that need hand repair and changes after saving and reopening.

### 1.8 · Revise sets without breaking shots

| Proposed control | Acceptance exercise | Reference |
| --- | --- | --- |
| Named card groups with local pivots | Move a table with seven place settings as a unit. Animate one cup and preserve its local keys when the table rotates. | [OpenToonz pegbars](https://opentoonz.readthedocs.io/en/latest/creating_movements.html) |
| Library instances and per-shot overrides | Change a recurring interior across six shots, keeping only a broken window different. Preview the update and undo it. | [Blender library overrides](https://docs.blender.org/manual/en/latest/files/linked_libraries/library_overrides.html) |
| Automatic surface attachments | Move the camera and reorder 102 cards. Keep a hand on the correct bottle. Report an unresolved reference if it disappears. | [Projection workflow](https://docs.blender.org/manual/en/latest/modeling/modifiers/modify/uv_project.html) |
| Foot and shelf snaps | Mark two shelves and a sloped floor. Drop ten items on contact lines and measure gaps after a height change. | [Blender floor constraint](https://docs.blender.org/manual/en/latest/animation/constraints/relationship/floor.html) |
| Coverage and seam report | Scan for uncovered pixels at the edges and through holes in the painting. Return first affected frame and the smallest corrective margin. Test foreground alpha separately. | [Camera background fitting](https://docs.blender.org/manual/en/latest/render/cameras.html) |
| Numbered image sequences as cards | Import 48 RGBA frames on twos. Detect a missing number, offer hold or blank, and compare the first loop seam at two frame rates. | [Krita frame import](https://docs.krita.org/en/reference_manual/import_animation.html) |

### 1.9 · Build more convincing spaces

| Proposed control | Acceptance exercise | Reference |
| --- | --- | --- |
| Per-branch character depth | Walk one character behind a pole and another in front. Keep each limb on the correct plane through a dolly. | [Harmony staging](https://docs.toonboom.com/help/harmony-25/premium/staging/set-up-multiplane.html) |
| Dedicated holdout mattes | Let a hand cross the table edge without hiding the entire character. Inspect curled fingers, silhouette and alpha in PNGs. | [Blender render passes](https://docs.blender.org/manual/en/latest/render/layers/passes.html) |
| Shallow depth-map relief | Import an empty shelf with a grayscale depth map. Compare a flat wall with a shallow mesh and separate objects at a grazing angle. Keep necks and labels straight. | [Blender displacement](https://docs.blender.org/manual/en/5.0/modeling/modifiers/deform/displace.html) |
| Camera-projected paintings | Project a painted façade onto a few corner planes. Reproduce the design at the reference angle and mark newly revealed areas after a move. | [Blender UV projection](https://docs.blender.org/manual/en/latest/modeling/modifiers/modify/uv_project.html) |
| Foldable silhouettes | Separate the lid from a three-view trunk, add overhang and a hinge, and open it without stretching the painted front. | [Mesh planes](https://docs.blender.org/manual/en/latest/modeling/meshes/import_images_as_planes.html) |
| Art-directed light spill | Attach a warm pool to an animated flame. Keep it on the floor, attenuate by distance and mask it behind a prop. | [OpenToonz effects](https://opentoonz.readthedocs.io/en/latest/applying_special_fx.html) |

### 2.0 · Camera and compositing

| Proposed control | Acceptance exercise | Reference |
| --- | --- | --- |
| Multiple camera takes | Save an establishing move, close-up and reverse shot in one location. Cut between them without repeating the image library. | [Blender multicam](https://docs.blender.org/manual/en/latest/video_editing/edit/montage/strips/effects/multicam.html) |
| Camera aim and framing locks | Follow a moving target at the upper-right third while zooming and check for a jump as it crosses the lens axis. | [Camera shift and lens](https://docs.blender.org/manual/en/latest/render/cameras.html) |
| Focus pulls | Rack focus from a sign to the actor. Preserve a crisp outline on the in-focus pose and inspect transparent edge halos. | [Depth of field](https://docs.blender.org/manual/en/latest/render/cameras.html) |
| Depth haze and palette grading | Increase fog with distance while keeping objects at the same depth consistent. Compare a warm sunset with a night palette. | [Mist pass](https://docs.blender.org/manual/en/latest/render/layers/passes.html) |
| Impact shake | Create a repeatable six-frame camera impulse with falloff. Preserve clean lead-in and landing frames and check coverage. | [Harmony camera shake](https://docs.toonboom.com/help/harmony-25/premium/camera/animate-camera-shake-quake-node.html) |
| Selective motion blur | Blur a moving wheel and a fast background pan without blurring held faces or doubling animation drawings on twos. | [Blender shutter controls](https://docs.blender.org/manual/en/latest/render/cycles/render_settings/motion_blur.html) |

### 2.1 · Interchange and production checks

| Proposed control | Acceptance exercise | Reference |
| --- | --- | --- |
| Editable Blender handoff | Export footprint, cards, texture files and camera keys. Compare projected corners in three reference frames to within one pixel. | [Blender image planes](https://docs.blender.org/manual/en/latest/modeling/meshes/import_images_as_planes.html) |
| Object-ID and depth passes | Deliver a frame with individual object selections and a linear depth image. Grade just one bottle, preserving antialiasing. | [Render passes](https://docs.blender.org/manual/en/latest/render/layers/passes.html) |
| Transparent sequences for editorial | Deliver RGBA frames with handles and padding. Check source frame 1001, missing media and trim behavior on a return edit. | [OTIO image sequences](https://opentimelineio.readthedocs.io/en/v0.16.0/api/python/opentimelineio.schema.html) |
| Moving revision wipe | Compare two synchronized moves, mark a one-frame pop and jump to the same camera position after a re-trim. | [Blender frame overlay](https://docs.blender.org/manual/en/latest/editors/video_sequencer/preview/sidebar.html) |
| Proxy textures for large sets | Compare reduced resolution and original textures on a large set. Report memory, startup time and missed frames. Force full size for export. | [Krita performance settings](https://docs.krita.org/en/reference_manual/preferences/performance_settings.html) |
| Shared effect templates | Save a lantern treatment with named inputs. Update all instances, detach one and catch any missing mattes before output. | [OpenToonz effects schematic](https://opentoonz.readthedocs.io/en/latest/applying_special_fx.html) |

### More artist requests to test

The individual guides add experiments on [retake timing](RETAKES.md#checks-and-future-experiments), [acting and speech](ACTING.md#checks-and-follow-up-experiments), [cleanup](INK.md#checks-and-future-experiments) and [delivery](EDITORIAL17.md#research-and-next-experiments). Some overlap the set experiments above. Compare manual versus assisted workflows before committing to larger changes.

## What the 1.3 experiments established

- **Keep construction lines out of artwork.** [Harmony’s two-point guide](https://docs.toonboom.com/help/harmony-25/premium/drawing/edit-2-points-perspective-guide.html) and [Blender’s camera safe areas](https://docs.blender.org/manual/en/latest/render/cameras.html) informed the camera overlay. Celwick projects a line endpoint in camera space and stores only its drawing coordinates. [Try the street exercise](STUDIO13.md#draw-a-street-in-perspective).
- **Give lights a separate silhouette.** The [Harmony highlight node](https://docs.toonboom.com/help/harmony-25/premium/reference/node/combine/highlight-node.html) helped identify a smaller first step toward node editing. Celwick takes a raw matte, restricts inputs to earlier outputs and lets the artist save a recipe independently of the shot. The [lighting regression](../e2e/lighting.js) compares exported pictures at three poses.
- **Preserve the artist’s revisions.** The [OpenRaster layer stack](https://www.openraster.org/baseline/layer-stack-spec.html) defines ordering, visibility and compositing. A Celwick revision places a new raster base at the playhead and keeps vector corrections on that drawing. The next compatibility trial needs external paint software and a mixed stack of isolated and pass-through folders.
- **Separate rendering from delivery.** [OpenToonz batch rendering](https://opentoonz.readthedocs.io/en/latest/rendering_the_animation.html) informed prioritizing jobs. Celwick caches individual verified pictures, so the artist can interrupt a job without losing all completed work. Archive assembly still starts from the first selected frame. Test disk pressure on a lower-capacity machine before raising limits.
- **Preserve editing decisions across tools.** The [OpenTimelineIO bundle specification](https://opentimelineio.readthedocs.io/en/latest/tutorials/otio-filebundles.html) informed the exchange format. The [board trial](BOARD12.md#validation) covers the reference library. A real production editor round trip remains an important test of media compatibility, notes and timing.

## The twenty experiments proposed after 1.3

The following is the original brief. The 1.7 candidate implements the first working version in all twenty areas. The dialogue tool generates level-based mouth opening. Speech recognition, artist accuracy trials and external editing application certification remain open. **S**, **M** and **L** indicate relative implementation size. They are independent of the benefit to an artist.

### 1.4 · Timing and retakes

| Feature | First production test | Scope and reference |
| --- | --- | --- |
| Named pose types | Distinguish keys, breakdowns, extremes and contacts from ordinary onion tags. Filter a walk to contacts only. Move a range and verify each label travels with the drawing. | S · [Harmony drawing marks](https://docs.toonboom.com/help/harmony-25/premium/paperless-animation/about-mark-drawing.html) |
| Cycle paste | Repeat a blink forward, backward and ping-pong. Choose linked drawings or independent copies. Test the seam with a one-frame closure and an intentional blank. | M · [Harmony cycles](https://docs.toonboom.com/help/harmony-25/premium/cut-out-animation/create-cycle.html) |
| Range time stretch | Stretch a 24-frame walk to 32 frames. Preview collisions and select whether keys, contact ranges and labels follow. Preserve pinned dialogue and undo together. | M · [OpenToonz Xsheet timing](https://opentoonz.readthedocs.io/en/latest/working_in_xsheet.html) |
| Multi-frame correction | Move a nose on the middle of five drawings. Let the correction taper toward both ends. Keep locked layers fixed and warn on shared drawings. | L · [Blender multi-frame editing](https://docs.blender.org/manual/en/5.0/grease_pencil/multiframe.html) |
| Printable exposure sheet | Give an assistant a sheet of 96 frames with numbered holds, mouth labels, notes and markers. Verify page breaks at both 24 and 30 fps. | M · [OpenToonz Xsheet workflow](https://opentoonz.readthedocs.io/en/latest/working_in_xsheet.html) |

### 1.5 · Character acting

| Feature | First production test | Scope and reference |
| --- | --- | --- |
| Pose slider | Sweep a saved expression through neutral, skeptical and surprised. Reproduce each endpoint exactly. Choose the switch point of a discrete mouth drawing. | M · [Harmony slider](https://docs.toonboom.com/help/harmony-25/premium/reference/dialog-box/slider-wizard-dialog-box.html) |
| Two-axis head turns | Build a three-by-three pose grid. Evaluate the same look from two drag directions and after reopening. Check eyebrows, hair and a parented accessory. | L · [Harmony grid](https://docs.toonboom.com/help/harmony-25/premium/master-controller/about-grid-wizard.html) |
| Blended contact handoff | Transfer a handle between two hands over six frames. Measure wrist position and speed at both ends. Retain an editable range after a prop revision. | L · [Blender Child Of](https://docs.blender.org/manual/en/latest/animation/constraints/relationship/child_of.html) |
| Gaze target | Follow a moving bird with eyes first and head second. Clamp head turn to 25°, reject circular dependencies and compare a baked version frame by frame. | M · [Blender Damped Track](https://docs.blender.org/manual/en/latest/animation/constraints/tracking/damped_track.html) |
| Local mouth cue generation | Use artist-supplied speech. Compare the manual workflow with a local process feeding the current importer. Record closure errors and correction time. Keep pinned poses and a fully manual route. | L · [Rhubarb output](https://github.com/DanielSWolf/rhubarb-lip-sync#json-format) |

### 1.6 · Ink and color

| Feature | First production test | Scope and reference |
| --- | --- | --- |
| Overlay and underlay planes | Put a cheek highlight above ink and a rim behind paint on one drawing. Erase on each plane separately and compare exported layers. | M · [Harmony art layers](https://docs.toonboom.com/help/harmony-25/premium/paperless-animation/about-art-layer.html) |
| Editable fill boundaries | Derive invisible paint contours from an ink drawing. Close a sleeve gap, fill it, hide ink and inspect the paint shape at 400% zoom. | L · [Harmony line to colour art](https://docs.toonboom.com/help/harmony-25/premium/reference/dialog-box/configure-line-art-to-colour-art-dialog-box.html) |
| Directional pencil texture | Apply a local monochrome texture along a tapered line. Bend the line and check that grain follows it consistently in preview and export. | L · [Harmony pencil textures](https://docs.toonboom.com/help/harmony-25/premium/drawing/about-pencil-line-texture.html) |
| Palette overrides per instance | Put two copies of a rig in one shot. Change only one coat in moonlight, then return to the base colors without duplicating the drawings. | M · [Harmony colour override](https://docs.toonboom.com/help/harmony-25/premium/reference/node/filter/colour-override-node.html) |
| Scan cleanup and registration | Import a skewed pencil sequence. Align reference marks, preserve light lines, preview a threshold sweep and retain original scans. Measure drift on the held background. | L · [OpenToonz scanned cleanup](https://opentoonz.readthedocs.io/en/latest/cleaning-up_scanned_drawings.html) |

### 1.7 · Editorial and delivery

| Feature | First production test | Scope and reference |
| --- | --- | --- |
| Visual revision comparison | Retain a lightweight approved thumbnail, compare with a changed panel side by side and jump only to changed cuts. Measure the board size overhead. | M · [Storyboard Pro change tracking](https://docs.toonboom.com/help/storyboard-pro-22/storyboard/supervision/about-track-change.html) |
| Sound tracks and dissolves | Exchange a dialogue stem and a 12-frame dissolve with an editing application. Check handles, returned duration and impulse alignment. Reject unsupported edits before changing the board. | L · [Blender OTIO](https://docs.blender.org/manual/en/latest/video_editing/interchange/opentimelineio.html) |
| Incremental proxy delivery | Update one of four sources in a directory bundle. Verify untouched file hashes and timestamps, then move the folder and re-open it offline. | M · [OTIO file bundles](https://opentimelineio.readthedocs.io/en/latest/tutorials/otio-filebundles.html) |
| Animated opacity | Fade in mist under a held character over 17 frames. Check interpolation at the start, midpoint and end in the alpha channel of exported PNGs. | M · [Krita animation curves](https://docs.krita.org/en/reference_manual/dockers/animation_curves.html) |
| Memory-bounded preview cache | Replay a five-shot board with large backgrounds, then change one drawing. Count missed frames, cache hits and peak memory under a fixed budget. | L · [Blender sequencer cache](https://docs.blender.org/manual/en/5.0/editors/video_sequencer/sequencer/sidebar/cache.html) |

See also [tracing and constraints](POSES11.md#checks-and-further-research), [landmark tracks, gradient weights and particle emission](ART13.md#research-queue) and [print templates and interchange](BOARD12.md#original-research-proposals). For artist trials, use the same original shot in both versions, record the number of actions and the time to correct mistakes, and ask which edits felt risky to undo.

## Decisions in the 1.0 candidate

- Keep each cut’s timing and notes separate from the drawing project. [Krita’s storyboard editor](https://docs.krita.org/en/reference_manual/dockers/storyboard_docker.html) puts shot context next to its picture. Celwick duplicates share a source, so a revised performance only needs to be relinked once. The [sequence exercise](SEQUENCE.md) checks this.
- Make compositing order visible. [Harmony’s composite documentation](https://docs.toonboom.com/help/harmony-25/premium/nodes/about-composite-node.html) describes combining several drawings before applying effects. Celwick flattens an isolated effect group at the front member, with a separate parent group for transform inheritance.
- Add a layered handoff. [Krita’s OpenRaster guide](https://docs.krita.org/en/general_concepts/file_formats/file_ora.html), the [archive layout](https://www.openraster.org/baseline/file-layout-spec.html) and the [layer stack specification](https://www.openraster.org/baseline/layer-stack-spec.html) informed the single-frame export. Automated checks cover the MIME entry, PNG paths, order, thumbnail and merged image. Real paint-application round trips are a release follow-up.
- Preserve manual acting choices. [Rhubarb's JSON output](https://github.com/DanielSWolf/rhubarb-lip-sync#json-format) provides timed mouth labels. The editor imports that data and previews collisions, with no recognition service or uploads. See [Dialogue and timing](PERFORMANCE.md) for the supported fields.
- The [character notes](CHARACTER.md) and [cleanup experiments](FINISH.md) expand the research into foot orientation, joint limits, trajectory comparison, landmark matching and stroke falloff.

## Experiments proposed at 1.0

Items 1–8 now have working implementations in 1.3. Item 9 remains a proposed trial. The table preserves their original targets.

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

These nine proposals were written for version 0.5. The release candidate implements the initial workflows in all nine areas. A general node editor, unrestricted mesh deformation, automatic recognition and broader editorial interchange remain open.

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
