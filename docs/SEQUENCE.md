# Build and review a sequence

See [Review a board and exchange an edit](BOARD12.md) for shot approvals, revisions, printable contact sheets and OpenTimelineIO exchange.

See [Edit, compare and deliver](EDITORIAL17.md) for thumbnail comparisons, dissolves, a separate dialogue track, adaptive preview resolution and incremental proxy folders.

Press **Q** or choose **Sequence** in the top bar. The first board starts with the current scene. **Try example** replaces the local assembly with three editable shots for five seconds of action. **Undo** brings your board back during this session. **Save as…** first to keep a named copy.

![A three-cut sequence in the Celwick editor](sequence.png)

## Cut and review

1. Select **+ Current scene** to take an independent snapshot of the editor. Choose **+ Project…** to import a local Celwick project. These operations do not alter the original files.
2. Click a thumbnail. **In** and **Out** use inclusive source frame numbers. Frames 10 through 24 give 15 frames at the source rate. Enter a note for dialogue, action or an edit to review. Use **←** and **→** below the strip to move the cut.
3. Use **Duplicate** for a second cut of the same source. Change its range and note independently. **Remove** deletes only the selected cut and drops the embedded asset after its last use.
4. Drag the scrubber or play from the selected frame. The counter refers to the whole sequence. **Sound** plays the mix from unmuted WAV lanes with the source offsets and gain. Playback and export both start each clip at its source in point.
5. **Edit shot** opens the selected source in the drawing editor as a new unsaved scene. After editing, return to **Sequence**, select the intended cut and choose **Update from current scene**. This updates every cut linked to that source. Use **+ Current scene** instead to keep a separate take.
6. **Relink…** replaces a shared source with another project. If any linked cut would run past its last frame, trim the affected cuts first. An invalid or incomplete file leaves the current sequence in place.

**Save as…** writes a portable `.celboard`. Each distinct source project appears once. The file carries original drawings, timing, audio and swatches. It stores names rather than paths to private media folders. **Open…** loads a saved board. An edit also updates one local board in the background. Twenty in-memory undo steps last until the panel closes. Save a named copy before trying an alternate edit.

## Export

For long jobs, open **Queue…** to [pause, prioritize and reuse completed frames](STUDIO13.md#pause-a-batch-and-resume-it-later). **Batch PNG** still works for a single pass.

- **Review WebM** produces one continuous movie. Transparent areas use white. Sound is optional. Source audio is mixed to stereo and the picture cut determines placement at 48 kHz.
- **Batch PNG** renders one ZIP with a folder for each shot. Each starts at `frame-0001.png` and contains exactly the frames used in the assembly. Transparent edges remain transparent.
- The first source added sets resolution and frame rate while it remains in the board. Other sources fit inside that canvas without stretching. Celwick samples pictures at the output rate and rounds cumulative durations at each cut. Each cut gets at least one frame. A rate change may repeat or skip drawings.
- The board accepts 64 cuts, 96 MiB of embedded project data, 48 megapixels of unique imported PNGs across the loaded set, 12,000 output frames and ten minutes. The optional stereo review mix supports two minutes. Larger assemblies can render without sound.
- Desktop PNG archives stream one frame at a time into a temporary file beside the destination. The app checks space throughout the write, keeps an 8 MiB reserve and replaces the target only after the archive directory is complete and the file is flushed. Cancel removes the temporary file. The ZIP32 limit is just under 4 GiB. Browser downloads, WebM and OpenRaster are memory-backed and limited to 128 MiB.

## Composite and hand off an illustration

Select a layer and choose **Layer FX → Effect groups…**. Create a group, name it and add up to eight effects. Use ↑ to reorder them. Select a second layer, open the same control, choose the group and apply it. To detach one layer, assign **No group**. Deleting a group removes its effect assignment everywhere after Apply.

Members flatten together at the position of the front member. This changes how intervening layers overlap. Keep members adjacent if the intervening art must remain behind them. Use a Rig layer group for parent transforms and per-child opacity.

**Export → Layered frame · OpenRaster** writes the current camera view as an `.ora` file. Each visible layer becomes a PNG. Each isolated effect group becomes one combined PNG. Camera transforms, masks and opacity are baked. Ordinary blend modes are recorded in the layer stack. Paint applications may interpret blend modes differently. A merged preview and thumbnail accompany the layers. Keep the Celwick project to continue editing rig keys, vector points or sound.

[Import OpenRaster](STUDIO13.md#bring-layered-paint-into-a-scene) to revise a single background or start a new shot. See [Lighting](STUDIO13.md#light-a-character) for reusable graphs and a separate matte input.
