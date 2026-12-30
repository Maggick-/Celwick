# Production research after 2.1

These are proposals with acceptance targets. Dates and performance guarantees depend on artist trials. The first sixteen are in [the set and acting study](SET-RESEARCH.md). The following twelve cover finishing, camera movement and interchange.

## 2.4 · Camera and compositing

| Experiment | Artist test | Reference |
| --- | --- | --- |
| Curved camera rails | Place four handles around a clearing. Travel the curve at constant speed and hold a lantern in the right third. Keep speed variation below 2% between ease regions. | [Blender Follow Path](https://docs.blender.org/manual/en/5.1/animation/constraints/relationship/follow_path.html) |
| Lens shift | Aim a level camera at an illustrated building and move the horizon by 15% with the sensor. Keep two vertical edges parallel within 1 px over 720 lines. | [Camera lens and sensor](https://docs.blender.org/manual/en/latest/render/cameras.html) |
| Overscan delivery | Render 10% beyond each edge for stabilization. Recrop to 1280 × 720 and compare the nominal picture with the original. Flag any frame where the extra margin runs out. | [OpenEXR display and data windows](https://openexr.com/en/latest/TechnicalIntroduction.html) |
| Per-pixel fog | Truck along one long painted floor. Sample five points to verify smooth distance variation and no discontinuity where the floor meets a wall. Preserve transparent edges. | [Blender mist pass](https://docs.blender.org/manual/en/latest/render/layers/passes.html) |
| Shutter-aware velocity pass | Export motion in pixels for a clockwise lid opening. Advect the four corners from f to f+1 with error under 1 px. Flag disocclusions. Zero the vector at a hard cut. | [Vector blur and occlusion limits](https://docs.blender.org/manual/en/5.4/compositing/types/filter/blur/vector_blur.html) |
| Perspective versus orthographic preview | Block a puppet turn in an orthographic view, then restore the perspective take. The orthographic size stays within 1 px over a 3 m change of depth. No edits to the saved camera. | [Camera types](https://docs.blender.org/manual/en/latest/render/cameras.html) |

## 2.5 · Interchange and finishing

| Experiment | Artist test | Reference |
| --- | --- | --- |
| Return camera edits from Blender | Change camera height and FOV in the exported scene. Import only the camera onto a second take. Compare 12 projected points on each of three frames within 1 px. | [Blender world-to-camera projection](https://docs.blender.org/api/5.2/bpy_extras.object_utils.html) |
| Multi-contributor mattes | Grade a green bottle behind translucent steam. Recover the original composite when all corrections are neutral. Preserve the steam and independently select both elements. | [Blender Cryptomatte](https://docs.blender.org/manual/en/latest/render/layers/passes.html) |
| OpenEXR layers | Save RGBA, linear depth, motion and the local light in one file. Recompose at 16-bit half precision and compare a 24-frame sequence. Preserve 32-bit depth within 0.1 mm at 10 m. | [OpenEXR channel types](https://openexr.com/en/latest/TechnicalIntroduction.html) |
| Color-managed proofing | Toggle between scene and display views using a named local configuration. The raw depth and ID bytes must remain unchanged. Compare five neutral patches against a reference view. | [OpenColorIO displays and views](https://opencolorio.readthedocs.io/en/latest/guides/authoring/displays_views.html) |
| Instanced environment exchange | Export 100 painted props from six reusable prototypes. Preserve the six texture references, 100 placements and per-instance visibility on five keyed frames. | [OpenUSD point instancing](https://openusd.org/25.11/api/class_usd_geom_point_instancer.html) |
| Conform a returned multi-shot PNG edit | Trim two shots into their handles and reuse a third at another rate. Detect a missing frame and a stripped source offset. Identify the exact affected cut before replacing anything. | [OpenTimelineIO media schema](https://opentimelineio.readthedocs.io/en/v0.16.0/api/python/opentimelineio.schema.html) |

## What to build first

A revised bottle painting should keep its shelf contact, the actor's grip and the intended focus in every shot. Start with two registration points and per-property inheritance. Keep a comparison board on the current release and record setup time, wrong frames, repaired frames and peak texture memory. Then move to a hand-driven attachment, a camera rail and camera return. The [geometry](SPACE19.md#five-follow-up-experiments) and [camera](CAMERA20.md#further-camera-experiments) guides add nine narrower tests for the same production trial.
