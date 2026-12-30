# Retiming dialogue and action

Use drawing substitutions, timing ranges and up to two embedded WAV tracks together. The workflow runs offline. Celwick can [estimate mouth opening from the level of a WAV](ACTING.md#generate-mouth-cues) or import timed cues. Speech recognition remains external.

## Try a retake

1. Open **File → Open Sidelong Glance rig** and select **Mouth**. In **Rig**, the layer has two saved drawings named Rest and Reply.
2. Go to frame 18. Click **Pin** beside **Cues…** on the timeline. The green line covers 18–19, the current hold. These scene frames stay protected when you import new cues.
3. Open **Cues… → Try sample**. The 19–20 cue is blocked because it touches the pin. Clear any other cues you want to skip. **Apply cues** changes all checked intervals together. Press **Ctrl/⌘ Z** once to restore the original timing.
4. Shift-drag a rectangle from frame 10 on Eyes through frame 12 on Mouth. On the selected range, **Alt + →** moves the blink one frame later and leaves the head motion alone. Press **Ctrl/⌘ Z** again to restore it.
5. Import a recording with **Audio**. **+ WAV** adds another recording. Adjust each track's level, play the shot and export WebM. See the [retake test](../e2e/performance.js) for a six-frame revision with two timed impulses.

## Bring in cue sheets

Choose **Cues… → Choose CSV or JSON…** with a layer selected. Save at least one drawing on that layer in **Rig** first. Use UTF-8 files up to 256 KiB and 480 cues.

CSV uses the columns `start`, `duration` and `label`. Optional `fps` and `offset` columns must have the same values in every row. Quote labels containing commas and double any quote inside a quoted field. Each record needs its own line.

```csv
start,duration,label,fps,offset
3,3,Reply,24,0
6,4,Rest,24,0
10,3,Reply,24,0
```

The equivalent JSON file can hold a plain array of cues or include its source frame rate and destination offset.

```json
{
  "fps": 24,
  "offset": 0,
  "cues": [
    { "start": 3, "duration": 3, "label": "Reply" },
    { "start": 6, "duration": 4, "label": "Rest" },
    { "start": 10, "duration": 3, "label": "Reply" }
  ]
}
```

Start counts from frame 1. Duration counts source frames. Offset is a signed count of **scene frames**, so +6 delays every cue six frames after conversion to scene fps. Adjust source fps and offset in the preview. Omitting them uses the current scene fps and zero offset. The importer rounds both boundaries independently to avoid accumulating timing error.

### Rhubarb Lip Sync

Choose a [Rhubarb JSON result](https://github.com/DanielSWolf/rhubarb-lip-sync#json-format) directly. Celwick reads the `mouthCues` array with `start`, `end` and `value` fields. End times are exclusive. The importer uses 100 ticks per second for Rhubarb's centisecond times. Select the drawing for each shape label and enter any placement offset in scene frames. Celwick ignores source file paths in the metadata. Add the WAV separately with **Audio**.

### Review before applying

- A label matching a drawing name maps automatically, ignoring case. Change the dropdown to remap every occurrence of that label. A checked cue inserts a link to the selected library drawing and resumes the previous animation when the cue ends.
- **Replace at** identifies existing cel starts in that interval. Replacements begin unchecked. Check only the ones you approve. **Clear** deselects every eligible cue. **Select all** includes eligible replacements and leaves protected rows untouched. Changing the timing clears replacement approvals.
- An interval touching a pinned frame, overlapping another cue, outside the shot, rounded to zero frames or missing a drawing stays disabled. Edit the file or timing to resolve collisions. Turn **Pin** off with **Unpin** to permit a deliberate replacement.
- Pins belong to scene frame numbers on a layer. They guard against cue imports only. Ordinary drawing edits and manual timing moves remain possible. After moving a protected pose, check the green lines and repin at the new time if needed.
- Closing the dialog discards uncommitted changes. Saving the project keeps the resulting linked drawings and pins. Mapping choices and input files stay outside the project.

## Move timing across several layers

**Shift-drag** across time and layers to select cel starts. The starting layer stays active. **Ctrl/⌘-click** another timeline layer name to add or remove it, including nonadjacent layers. Click **+ Keys** to include motion keys. Starting the drag on a diamond selects motion keys only. Camera timing remains independent.

Drag the selection to preview a destination or use **Alt + ← / →** for a one-frame nudge. The edit is atomic. A locked participating layer, a key collision on any selected track or a move beyond the shot leaves all layers untouched. Empty tracks are permitted within a selection containing at least one key or cel start. Escape clears the range.

## Mix two recordings

- **Audio** imports a mono or stereo PCM or float WAV into the selected lane. **+ WAV** adds a second lane. Click a lane's name or waveform to select it. Replacing an existing recording preserves that lane's gain, mute, markers and offset. Removing the first track promotes the second to the first lane.
- Each lane has gain from 0 to 200 percent, mute, markers and a signed offset in samples at 48 kHz. A positive offset delays the lane. At 24 fps one frame is 2,000 samples. Shift-click a waveform to mark a picture frame. Markers stay in place when the audio moves.
- Scrubbing, half-speed playback and loops use the same offsets and gains. Playback schedules both lanes on a shared audio clock. The WebM soundtrack combines unmuted lanes into a single Opus stream. A mono recording plays in both channels of a stereo mix. Lower the gains to avoid clipping when loud sounds coincide.
- Both WAVs count toward the project size limit of 32 MiB. Trim recordings before importing when necessary. Exporting PNGs or unchecking the soundtrack option keeps the output silent.
