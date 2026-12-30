# Send a painted set to Blender or editorial

Open **File → Open The Signal · 2.5D** and play the 72-frame shot. The cut at 32 changes the view of the same pier. At frame 44 the lid reaches its stop. Select **Freight · three views** and open **Card stage → Output**. All ZIPs use the committed scene plus your current stage edits. They ignore Solo, the comparison, texture proxies and the editor zoom. **Apply set** commits edits to the scene. Save a new copy before handing it off.

![The Signal, a hinged crate with a tracked close-up](signal.png)

## Compare two versions in motion

1. Choose **Hold this version**. This retains a snapshot in the open stage window. You can also load a saved .celwick file of the same aspect ratio with **Open revision**.
2. Modify the working camera or the lid. Use **Output → Wipe** and scrub or play. The previous revision appears to the left. A 50% split uses the middle of the picture. Celwick aligns by elapsed time and then adds the previous-frame offset at the previous shot's frame rate. A missing reference frame leaves the current picture unobstructed.
3. Type a source frame note and choose **Mark frame**. One mark per frame is saved with the set. **Jump to source** restores the source playhead, note and offset. A sequence trim leaves the scene's numbering alone. The comparison picture lives in memory until you close this stage. Reopen the reference to compare again.

## Keep previews light

Choose half or quarter size for stage textures on a heavy set. The measurements count four bytes per pixel for unique preview and full textures and show proxy preparation time. During playback, skipped frames count gaps between consecutive displayed frames within a loop. This is a pacing indicator. Full artwork remains decoded for editing. CPU, GPU, effect buffers and other open shots consume additional memory.

## Share a lighting treatment

Select a light. In **Space**, adjust its pool of light. Use **Edit** for shadow and glow. In **Output**, give the template a name and choose **Create**. A required glow mask is a named input. Set the name only if each instance needs its own mask.

- Select another prop, select the template and choose **Link selected**. Bind its own glow mask in **Edit → Surfaces and animation**.
- Revise the source controls and use **Update linked** to publish the selected card's base glow, shadow and floor spill to the linked cards. Individual animation keys still override base values.
- **Detach** preserves the selected instance. **Delete** removes the template and releases its links. Use **Undo** to reverse a change. Saving a set keeps its templates and local image inputs. A missing required mask prevents stage delivery.

## Editable Blender stage

Choose **Blender stage ZIP** and extract the complete archive into a folder. Use a trusted copy of the supplied script. In Blender's Scripting workspace open `build_stage.py` in the Text Editor and run it. The script creates a separate scene. Select its camera and use Material Preview. Save beside the texture directory or pack resources before moving the project. For a separate background process with a new output path, run this in the extracted folder.

```sh
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python build_stage.py -- Signal.blend
```

Each anchor is an editable Empty at the first frame's footprint. Its visible surfaces are child meshes. Celwick swaps its vertical and depth axes for Blender, uses a horizontal sensor, and exports the evaluated camera and panel transforms at integer frames. The script prints the maximum projection error for on-screen corners at the beginning, middle and end. The source layout lives in `stage.json`. The builder reads numeric geometry, image indices and names as data.

The transfer covers the painted stage, including animated billboards, relief meshes, lid motion, sheet UV offsets and camera cuts. Camera constraints and group movement are baked. Interpolation between sampled frames can differ. Projected artwork uses UVs sampled at the first visible pose. Only the surfaces emitted by the camera-facing renderer are exported. A new reverse angle may require new artwork. The post camera, cels, glow, contact shadows, focus and grade stay in Celwick. Export a rendered reference alongside the geometry. There is no .blend import or automatic round trip.

## Deliver a selection and depth

Choose **Card passes ZIP** for the current frame. Keep these files together.

| File | Meaning |
| --- | --- |
| beauty.png | Full composite with cels, background and optics. |
| id.png | Read raw 8-bit gray values. Zero is empty. The first card is 1. The front pass covers the back pass. |
| selection.png | Visible coverage of the selected card, white on black. For images up to 2.1 million pixels, each pixel averages four samples. Larger images use one. |
| depth.pfm | Grayscale float32, little endian, bottom row first, metres along the camera axis. Empty pixels are 0. |
| depth-preview.png | Linear preview scaled by the farthest hit. |
| passes.json | Frame, image size, scaling distance, selected ID, stable card IDs, names and sample count. |

These utility passes describe the nearest contributing card before lens effects. They exclude cels and simulated lighting. Partly transparent stacks cannot be separated into multiple contributors with this ID image. Use **selection.png** as a mask when grading one prop. [Blender's pass guide](https://docs.blender.org/manual/en/latest/render/layers/passes.html) describes the distinction between selection and multi-contributor masks.

## Send a numbered sequence and bring back a trim

Set In and Out to 44 and 45, Handles to 1, Digits to 4 and the number of frame 1 to 1001. Choose **RGBA frames + OTIO**. The archive contains `edit.otio` and four PNGs numbered 1043–1046. The edit starts at 1044. Handles stop at the scene boundaries. The export removes the canvas color. Hide sky and floor artwork first if you want a transparent prop pass.

Extract the ZIP, choose **Check exported frames** and select the frames directory. This checks names and nonzero lengths against the current settings. It does not decode each image. Use **Sequence → OTIO** to import the returned timeline, then match it to the original Celwick source. Celwick reads contiguous [OTIO image sequence references](https://opentimelineio.readthedocs.io/en/v0.16.0/api/python/opentimelineio.schema.html). Preserve the Celwick source offset in media metadata for exports with a trimmed head. Moving the cut one frame forward should give source frames 45–46. Test with your editor before committing a production edit.

Desktop ZIPs stream to temporary output until completion. The browser preview uses a 128 MiB limit. Prefer short ranges for large full-resolution artwork.
