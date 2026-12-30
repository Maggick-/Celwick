# Build a 2.5D set from images

**File → Open Tidewatch · Cards** loads a three-second shot. Press **Space** to watch the move. At frame 36, open **Card stage** in the menu bar. Select **Freight · three views**. Drag in the picture to move the crate across the shot, or drag its amber dot on the top view to change its depth. Choose **Undo** to compare. **Apply set** commits the whole operation as one scene edit. **Cancel** discards the session.

![Tidewatch with its selected crate, floor plan and stage camera](cards.png)

## Start with a background

1. Start an empty scene at the intended aspect ratio. **Card stage → + Images** accepts local PNGs, JPEGs and WebP files. Use transparent PNGs for cutouts. A photo of a wall or a distant painting can be opaque.
2. Select the painting. Set **Z** to 18 m. Choose **Fit backdrop to camera move**. This makes a fixed wall, fits all four viewing rays at every frame, preserves the picture proportions and adds 4% spare width and height. Repeat after changing the move. Fit checks the rectangle. Use **Sets → Scan move** for transparency and the final 2D crop.
3. Add separate midground and foreground cutouts. Start at 9 m for buildings, 6 m for action and 3 m for plants along the frame. **On floor** puts a card's bottom center at Y = 0. Leave as little transparent padding below a foot as possible. Change **Shadow %** for a soft oval under the base.
4. Choose **Truck** under **Motion**. This moves the camera sideways. The nearer art now sweeps faster. Use **Keep framing on Z edits** before typing a new depth for an upright picture. This changes its size and position together so its composition stays fixed from the **Reference** view. Map drags deliberately move objects freely.
5. Use **4 views** to save a PNG sheet with the current frame, two sideways shifts and a higher angle. Look for seams, doubled objects, missing background and feet that leave the ground. Fix those before committing to cleanup animation.

### How the coordinates work

The reference camera sits at (0, 1.5, 0) m and looks along positive Z with a 54° horizontal field of view. X goes right, Y goes up and Z increases away from the reference camera. Vertical cards use a bottom-center anchor. On the floor, X and Z mark its center. The top view has a one-metre grid and a blue camera cone. A purple dashed line indicates the cel depth. Distant pieces can sit beyond the map. Select them by name and type their coordinates.

| Shape | Use | What moves |
| --- | --- | --- |
| Billboard | Cutout trees, silhouettes, characters, signs that should stay legible | Follows camera heading around the vertical axis. The card stands upright. |
| Wall | Backgrounds, façades and fixed scenery | Keeps its **Turn** angle in the world. **Fit backdrop** resets that angle. |
| Floor | Ground paint, carpet, jetty or a separate shadow painting | Width and floor length describe a horizontal rectangle. |
| Folded box | Trunk, bench, cupboard or parcel | A front, side and top image cover a rectangular volume. Opposite faces reuse the images. Set width, height, depth and turn to match the prop. |

## Make a location kit

Use **+ Images** for a few new pieces. **Import folder…** replaces the set in this editing session. A layout JSON selected with its images also replaces it. Use **Undo** or **Cancel** to go back. Choose just the texture directory or the folder containing the manifest and its images. Layout paths are matched against selected filenames. Celwick never follows external paths from a layout.

| File convention | Import behavior |
| --- | --- |
| `trunk_front.png`, `trunk_side.png`, `trunk_top.png` | One folded prop. Its initial proportions come from the view sizes. For an existing card, open **Surfaces and animation** and supply **Side…** and **Top…**. |
| `ext_ground.png` or `floor_rug.png` | Horizontal floor. |
| `ext_backdrop.png` | Six inward-facing panels sharing a single painting, with a small overlap. Test the reverse angle with **Pan** at 180°. |
| `wall_back.png`, `wall_left.png`, `wall_right.png`, `wall_rear.png` | An interior with the available walls. Left, right and rear filenames may include a suffix. |
| `lamp.png` and `lamp_emit.png` | The emission mask brightens painted areas. Change **Glow %**. Use the **Space** tab for a separate pool of light on the floor. |
| `cards_manifest.json` | A name-to-card map with `path`, optional `emit_path`, `depth_m`, and `src_bounds` as left, top, right, bottom. The default layout is 1280 × 720. Wrap the map as `{"width":1920,"height":1080,"cards":{}}` to use a different source size. A depth-zero environment is a floor. Set `category` to `foreground` for an occluder in front of cels. |
| `fire_anim_sheet.png` | With a matching `fire.png` entry in the card manifest, the importer divides the strip width by the original card's `w` and uses `h` to retain the base position. A matching `fire_anim_sheet_emit.png` can animate with it. For manual imports set **Sheet columns** and **Hold frames**. |
| `props_manifest.json` | A wall layout with `wall_w`, `wall_h`, optional `wall_file` (default `wall_back_empty.png`) and `props`. Each entry gives `file`, optional `emit_file`, `x0,y0,x1,y1` and `depth_layer` of `back`, `mid`, `front` or `front_pilaster`. Each piece can be animated or replaced separately. |

Use one clean painting behind separate items. If a lantern still appears in that painting, its moving copy will reveal a second lantern. Keep artwork names unique across folders. **Replace…** changes the selected surface while preserving its placement. **Duplicate** creates a static copy of the current pose. A multi-card seated character can also be prepared as a single cutout when the chair and figure must move together.

## Animate a card or a camera

Select a card. Press **+ Card key** at the start of its move, scrub and drag the picture. Once that card has a key, changes to position, size, turn, opacity and glow add or edit keys at the current frame. Choose linear, ease or hold for the outgoing span. The amber marks on the scrub bar belong to the selected card. Blue marks are camera keys.

Camera controls work the same way with their own **+ Key** button. Try **Truck** for parallax, **Dolly in** to pass through depth, or **Arc** to change viewpoint while turning. **Freeze** holds the current angle. A preset replaces the camera keys. The ordinary **Camera** tool applies a final 2D transform to the rendered stage. Use the stage camera for a change of perspective.

A sheet cycles from scene frame 1. Columns run left to right and each can hold for 1–48 frames. For a breeze or flickering light, use a short sheet while keying the position independently. **Solo**, **Set only** and **Reference** are inspection modes and never change exports. **Hide** and **Show card stage** affect the saved scene.

## Draw and rig in the set

Cards in **Behind cels** share a depth buffer. **In front** is a separate pass after the drawings, useful for a branch passing in front of a character. **Carry cels with camera** moves and scales the drawing stack on a shared plane. Turn it off for screen-space animation. Use **Cel depth** to line up a character with a bench. The 2D layer order stays under the animator's control.

Open **Rig → Track a card…** to attach an eye target or a moving grip to a point on a card. [The tracking exercise](ACTING.md#track-a-point-on-a-card) explains how to use live anchors, update a helper from an older scene and bake a finished move.

For a recurring location, try the [set revision exercises](SETS18.md). Move several props around one pivot, register a shelf, import a numbered animation and preview a change across shots before committing.

## Save and deliver

**Save set…** creates a reusable `.set.json` with the pictures and stage keys. **Open set…** restores it into another scene and trims keys past that scene's end. **Apply set → Save** writes a self-contained `.celwick` project with the artwork, rig, drawing layers and sound. Keep the original texture files separately. Removing a card drops unused textures from a saved set.

The editor, PNG and WebM output, shot boards and batch renders use the same perspective stage. A layered OpenRaster export separates foreground and background passes around the ordinary drawing layers. Save the project to keep the editable depth and camera.

A scene holds up to 192 cards and 384 textures in addition to 48 drawing layers. Cards share the scene's 32 MiB project and 48-megapixel imported-art budgets. Each texture can be up to 8192 pixels per side and 16 megapixels. WebGL draws perspective-correct textured planes. A software fallback samples the same geometry using nearest pixels. Transparent intersecting cards can require manual separation. Contact shadows and emissive tint are illustrative effects. The importer reads images and layout metadata, with no Blender scene, mesh, material or light import.

Reproduce the checks with `node --test test/cards.test.js e2e/cards.js`. The [research and trials](RESEARCH.md) cover the design and future experiments.
