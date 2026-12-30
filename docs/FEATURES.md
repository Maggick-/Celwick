# Celwick 2.1 candidate feature inventory

This inventory covers the controls in the desktop candidate. The [roadmap](../ROADMAP.md) lists the acceptance exercises and next milestones. [Research notes](RESEARCH.md) explain the proposals and their sources.

## New in 1.8 through 2.1

Open **File → Open The Signal · 2.5D**. The five tabs on the right of **Card stage** share the selection, time and undo history. Save a set as an embedded version 2 file. Existing version 1 sets open in the new editor.

| Milestone | New controls |
| --- | --- |
| [1.8 · Layout](SETS18.md) | Pivot groups with animation keys, linked set revisions with preview and whole-card overrides, live card surface targets, sloping floor and shelf guides, alpha edge and hole scans, numbered card sequences with hold or blank gaps. |
| [1.9 · Space](SPACE19.md) | Keyed depth on a layer or rig subtree, explicit holdouts, 17 × 17 depth relief, perspective painting projection with uncovered-region overlays, hinged lids and floor spill. |
| [2.0 · Camera](CAMERA20.md) | 24 named takes per set, frame cuts, framing locks, focus pulls, atmospheric haze and grading, repeatable shake, selective motion blur. |
| [2.1 · Studio exchange](EXCHANGE21.md) | Blender package, ID and depth outputs with a selected matte, numbered RGBA and OTIO handles, synchronized revision playback and source marks, proxy texture previews, linked lighting templates with named glow inputs. |

## Added in 1.4 through 1.7

| Goal | Controls |
| --- | --- |
| [Stage image cards](CARDS.md) | Click **Card stage**. Load local backgrounds, floors, cutouts, six-panel perimeters, three-view props, glow masks or animation sheets. Import measured screen-space and shelf layouts. Use the top view and camera view to place pieces in metres, preserve framing when changing depth and fit the entire camera move. |
| [Animate the set](CARDS.md#animate-a-card-or-a-camera) | Key card position, size, turn, opacity and glow. Animate the angle, translation and lens of the perspective camera. Choose near or far cel passes, a shared actor depth and a reference preview. Save a reusable set or a four-angle PNG. **File → Open Tidewatch** demonstrates the workflow. |
| [Timing and retakes](RETAKES.md) | **Timing…** handles pose labels, forward, reverse and ping-pong cycles, linked or independent drawings, time stretching with collision checks, corrections across multiple drawings and printable exposure sheets. |
| [Character acting](ACTING.md) | **Rig** offers a two- or three-pose slider, nine-pose grid, gaze with delay and travel limits, moving grips, hand-to-hand object transfers and a live or sampled target from a card surface. Refresh the saved fallback after set changes. |
| [Local dialogue suggestions](ACTING.md#generate-mouth-cues) | **Cues…** analyzes an imported WAV and generates suggested mouth openings from sound levels. Adjust thresholds and holds, inspect replacements and protect closures with pins. Use a manual or external cue table for phonemes. |
| [Drawing and scans](INK.md) | Draw on Over, Ink, Paint or Under. Edit invisible fill boundaries on Fence. Set directional pencil texture and local palette overrides. Import up to 24 scans, align two points, clean ink and keep fitted originals. |
| [Editorial review](EDITORIAL17.md) | Compare a saved approval with a revised frame side by side or with a wipe. Jump to changes, add a dissolve with handles and mix a separate WAV stem. Adjust preview resolution, inspect cache use and update a portable proxy folder. |
| [Opacity](EDITORIAL17.md#fade-a-drawing-or-group) | Key opacity independently for a layer or group. Adjust hold, linear or eased interpolation. Inspect motion and opacity ticks separately. |

## Added in 1.1 through 1.3

| Milestone | What you can do |
| --- | --- |
| 1.1 · Character revision | [Hold a foot or follow a prop over a range, lock the wrist angle, set joint limits, bake contacts and inspect a shorter motion path](POSES11.md). Compare adjacent frames, drawings or tagged poses. Offset earlier and later references independently. |
| 1.1 · Shot review | [Choose thumbnails, give each cut a review status, keep decision history, find pending shots and print a multipage PDF](BOARD12.md). Trims and changes to a shared source reopen affected approvals. |
| 1.2 · Editorial | [Import or export cuts on one video track in OpenTimelineIO](BOARD12.md#send-a-timeline). Write WebM proxies separately or as an OTIOZ bundle. Relink the returned timeline to editable projects. |
| 1.2 · Paint and delivery | [Read layered OpenRaster paintings, revise a single drawing, prioritize shots and resume PNG batches](STUDIO13.md). The queue verifies previously rendered frames and writes the selected shots in editorial order. |
| 1.3 · Drawing | [Pair landmarks, feather width by distance, paint a pinned cloth strip, adjust curl and rebake on a copy](ART13.md). **View → Drawing guide settings…** sets action and title margins, thirds, opacity and two-point perspective. **U** snaps lines, **Shift** releases them. |
| 1.3 · Effects | [Bake dust, petals, snow or your own stamp into editable drawings](ART13.md#change-the-breeze). [Connect lighting nodes, supply a matte, compare the result and save a reusable preset](STUDIO13.md#light-a-character). Try **File → Open Petal**. |

## Choose a workflow

| Goal | Where to start |
| --- | --- |
| Revise a performance | [Cue preview, protected exposures, multi-layer retiming and two WAV tracks](PERFORMANCE.md) |
| Pose a character | [Layer groups, pose presets, two-bone IK, pole points, FK, paths and timing per channel](CHARACTER.md) |
| Finish artwork | [Point widths, taper, smoothing, simplification, path in-betweens, gap sealing, lighting variants and weighted bend strips](FINISH.md) |
| Edit a sequence | [Portable boards, notes, shared sources, relinking, effect groups, batch ZIP, OpenRaster and review movies](SEQUENCE.md) |
| Protect work | **File → Recover a scene…** lists up to ten recent editing sessions. Automatic recovery uses the last stored snapshot. Save named projects separately. |
| Customize | **Help → Customize shortcuts…** reassigns letter commands and swaps conflicts. **Help → Keyboard shortcuts** reflects the assigned letters. Tab and Enter open menus, then use ↑ and ↓ to navigate. |

## Make a shot

| Task | Controls and behavior |
| --- | --- |
| Start | **File → New scene** sets width, height, frame count, fps and a solid or transparent background. Change timing, name or background by clicking the project name. Shortening a shot asks before trimming cels, motion keys, camera keys and markers. Undo restores them. |
| Draw | **B** draws with pressure. **E** erases. Use **U**, **R**, **O** for lines, rectangles and ellipses. **F** fills a contiguous area. **I** samples the composite. **[** and **]** adjust size. Set opacity in Tools. |
| Refine | **A** selects a stroke. Drag the stroke to move it, then drag individual points or endpoints to reshape it. Change the selection's size, color, opacity or drawing plane. Delete removes the selected stroke. Editable points apply to drawn strokes and the vector examples. Imported images and the Windward base artwork remain flattened within their cels. |
| Pen response | Open **Pen settings** for stabilization and linear, soft, firm or constant pressure. Stabilization averages interior samples at pen-up and keeps endpoints fixed. |
| Ink and paint | Select Ink or Paint before drawing. Paint sits underneath ink. Paint fills use the ink present at fill time as a boundary. Tolerance adjusts the accepted RGBA difference from the seed. The eraser affects the chosen plane. |
| Color | Pick a named swatch to link a stroke to that color. The pencil beside Palette edits the shared swatch throughout the project. **+** adds a swatch. The color picker sets an independent color. Up to 60 swatches. |
| Navigate | **H** or the middle mouse button pans the workspace. Scroll to zoom around the pointer, **0** fits, **G** toggles composition guides. These controls leave the exported shot unchanged. |
| Layers | Add, rename, reorder, duplicate, hide, lock or delete a layer. Adjust opacity or undo an edit. Layer FX supplies blend mode, a source layer for an alpha mask, inversion and camera parallax. Hide a mask source if its color should stay out of the shot. Masks use the source's transformed alpha before its own effects. |
| Artwork | Use **Card stage** for perspective depth. For a single layer, import PNG, JPEG or WebP. **Import image** fits artwork to the scene. **Full-size background** centers it at native size, including outside the crop. Both insert at the current frame on a new layer. |

## Set timing

Each layer has a drawing track of holds and a separate motion track of poses. Large circles start cels, hollow circles start blanks and diamonds mark motion. The camera has its own row once keyed.

| Task | Controls and behavior |
| --- | --- |
| Expose a drawing | A drawing holds until the next cel. Drawing inside an ordinary hold splits it. **F7** inserts a blank. **F6** duplicates independently. **Ctrl/⌘ C** and **Ctrl/⌘ V** copy and paste a drawing. Delete removes a cel start when no stroke is selected. |
| Advance | Step Off edits the current frame. When that frame already starts a cel, F6 tries the following held frame. Step 1, 2 or 4 inserts forward and advances to the new cel. It stops at the final frame and refuses to cross or replace existing cel starts. The toolbar shows the current hold duration. |
| Retime | Drag a dot or diamond. Shift-drag across a layer to select an inclusive range of drawing starts. Start on a diamond for motion. Drag the selection to preview a move, or use **Alt + ← / →** to nudge. Locked layers, collisions and moves outside the shot are rejected. Escape clears the selection. Extend the drag across layers, Ctrl/⌘-click names for nonadjacent layers, or use **+ Keys** to include motion. |
| Read the X-sheet | Open **X-sheet** to see the same data vertically. Numbers identify the first occurrence of a drawing, vertical marks show holds, circles show blanks and diamonds show motion. Select a cell to jump to that layer and frame. |
| Review | **Space** plays or pauses. **L** toggles looping. **← / →** step, Shift steps ten, comma and period jump between drawings, Home and End jump to shot bounds. **N** shows adjacent drawings on the active layer in red and blue. **Shift I**, **Shift O** and **Shift X** set or clear a review range. **½×** slows playback. These settings leave export timing intact. |
| History | **Ctrl/⌘ Z** undoes and **Ctrl/⌘ Shift Z** redoes. Up to 80 edits are retained in memory. |

## Pose and composite

| Task | Controls and behavior |
| --- | --- |
| Animate a layer | **V** moves the selected layer. Set X, Y, uniform scale and rotation. **K** toggles a key. The first later pose creates an initial key at frame 1. Choose Hold, Linear, Ease in & out or Custom Bézier for the outgoing interval. Drag the two handles for time easing. A negative vertical arc lifts a path between keys. |
| Build a rig | **Rig → Parent layer** attaches a part to another layer. Cycles are rejected. Pick a pivot on the canvas or enter coordinates. Changes preserve the visible pose at the current frame. The parent's later motion applies to the child. |
| Reuse drawings | In **Rig**, name and save the current drawing. Click one of nine thumbnail shortcuts or press **1–9** with Rig open to link it at the playhead. The list includes the entire library. **Link** propagates edits to every use. **Copy** or **Detach** gives one exposure its own drawing. Removing a library entry keeps placed drawings. |
| Move a character between shots | **Save rig** writes the selected layer, descendants and drawing libraries to a local rig JSON file. **Add rig** creates fresh IDs and preserves links inside that instance. Vector templates adapt to the target scene. Raster and stock artwork require matching dimensions. Rigs with variants preserve swatch links. Other rigs resolve swatches to colors. Timing is in frames, and the destination may grow to fit. |
| Animate the view | **C** or **Camera** selects the camera for dragging and keying. Scale controls zoom and rotation controls roll. A layer's parallax percentage controls response to camera translation. Try 0 for a fixed sky, 100 for the subject and 150 for a nearer plane. |
| Composite | Normal, Multiply, Screen, Overlay, Darken, Lighten, Soft light, Difference and Add. Alpha masks can be inverted. Preview and export use the same drawing, transformation, camera and compositing functions. |

## Recordings and files

| Task | Controls and behavior |
| --- | --- |
| Import sound | **Audio** imports a mono or stereo uncompressed PCM or float WAV into an embedded 48 kHz lane. Choose **+ WAV** to add a second. Importing again replaces the selected lane in one undoable edit. The waveform follows the frame ruler. Scrub gives short audio cues when seeking. |
| Sync | Shift-click the waveform to add or remove a marker, or use the marker controls. Navigate between markers, nudge by frames or enter a signed sample offset. A positive offset delays playback. Mute, remove and undo are supported. Playback follows the audio clock when sound is active. Map CSV, JSON or Rhubarb timing to drawings with **Cues…**. **Pin** protects a hold from imports. |
| Save | **Ctrl/⌘ S** writes a version 6 `.celwick` project. Versions 1–5 migrate on open. Save a new copy to keep the old format. Repeated PNGs share one media entry. The last local draft can recover after an interruption. Save separate project files for all shots you want to retain. |
| Deliver | PNG exports the current frame. OpenRaster exports it with raster layers. ZIP contains the full numbered PNG sequence. Both preserve transparency. WebM exports the entire shot on white with optional Opus audio and VP9 or VP8 video. The encoder must be available. Export supports cancellation. |
| Limits | 1–480 frames, 1–60 fps, 48 drawing layers, 192 cards, 384 stage textures, 64–2,560 pixels per canvas side. Full-size backgrounds can be up to 8,192 pixels per side and 16 megapixels total. Allow up to 48 megapixels of imported images, 24 MiB decoded PCM per lane and 32 MiB per project. Desktop PNG ZIP supports just under 4 GiB. Other exports support 128 MiB. Media encoding and other data count toward the project limit. |
