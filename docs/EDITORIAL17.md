# Edit, compare and deliver in 1.7

## Compare a revised camera setup

Press **Q**, choose **Try example**, select a shot and click **Set thumbnail** at a useful pose. Open **r1 · Draft**, choose **Approved** and save the review. Now change the trim or relink the shot. **Compare** places the approved picture alongside the current one. **Wipe** gives you a movable split to check foreground alignment, missing edges or a changed horizon. **Next change** visits shots with a revision since approval. **Go to shot** selects that cut.

![An approved thumbnail beside a new cut in Celwick](revisions17.png)

Approving again replaces the stored reference. Each approved cut stores one 384 × 216 PNG inside its board. A 1.3 board needs a new approval to capture a picture. A comparison is a review of two stills. For full previous animation, keep a separate board file. Review pictures stay in Celwick. When a returned OTIO cut still matches an original cut's position metadata, source, range and revision number, its local approval reference and review history carry over.

## Fade a drawing or group

Choose the diamond beside **Layers → Opacity**. At frame 1, set 0%, choose **Linear** and click **Set key**. Add a 100% key at frame 17. At frame 9 the slider reads 50%. Try **Ease in and out** on the first key, or **Hold** for a sudden change. Select a key from the list to revise it. Click the graph to choose a frame and an opacity, then confirm the key.

The first key after frame 1 preserves the previous static opacity at frame 1. Once animated, moving the Layers slider creates or updates a key at the playhead. Teal ticks show opacity keys separately from drawings and motion. A group's opacity multiplies its children's visibility. **Clear animation** keeps the value at the playhead. Undo restores the track.

## Dissolve across a cut

1. In **Q → Try example**, set the first cut's **Out** to 42. Set the second cut's **In** to 7. These trims free six unused frames on either side.
2. Select the first shot and open **Edit & playback…**. Enter 6 before and 6 after. Click **Apply edit**. The button now shows **Dissolve 12f…**. Scrub frames 37–48.
3. The first six frames include incoming pictures from before the second shot's In. The next six use outgoing pictures from beyond the first shot's Out. The cut and sequence duration stay fixed. Both reviews reopen.
4. To undo just the transition, choose **Straight cut → Apply edit**. If moving or removing a shot would leave a broken transition, return to a straight cut first.

The mixer uses linear weights on premultiplied pixels. It works in the editor's canvas color space. Audio inside shots still cuts at the edit. Dissolves can use 2–240 output frames. Offsets may differ on each side. Celwick checks available source frames at each source's own rate, rejects overlapping transitions and includes both inputs in queued render checksums.

## Add a separate dialogue stem

Open **Edit & playback… → Choose WAV…**. Set the start in board frames and fine-tune by signed samples. At 24 fps, frame 13 plus 37 samples places the first sample at index 24,037. The board stores one mono or stereo stem as 48 kHz PCM. It mixes with unmuted scene audio. Avoid adding the same recording twice. **Sound** controls review playback and WebM. The stem plays only within the picture duration.

The source limit is 24 MiB of decoded PCM. Audio review supports boards up to two minutes. The OTIO Audio track carries one clip and optional leading or trailing silence. Celwick can import a trimmed source range. With a separate timeline choose **Locate WAV…**. An OTIOZ bundle can supply the WAV internally. Other populated audio tracks, audio effects, nested timelines, video gaps and unfamiliar transition types must be simplified before import.

## Update a proxy folder

Choose **OTIO… → Update folder · .otiod…** and pick a parent folder. On the desktop the OS picker grants a single delivery session. In Chrome it requests read and write access to the chosen folder. Celwick writes **Celwick.otiod** inside it.

- Give the editor the complete directory with `content.otio`, `version.txt` and `media/`. Its media references are relative. The directory can move as one unit.
- On a revision, select the same parent. Each generated filename carries the source fingerprint and encoded data checksum. Matching bytes retain their timestamps. Replacing the timeline happens after the new media is complete. A cancelled refresh can leave new files for reuse.
- **Review before sharing.** Proxies include full-length source scenes and unmuted sound, including material outside the cuts. A separate stem includes the full recording. Earlier proxies remain on disk. For a clean handoff use a fresh folder or export a new OTIOZ bundle.
- For a standalone OTIO file, save the WAV and individual proxies beside it with the suggested names. Keep a `.celboard` with the original editable scenes. OTIO media provides reference movies, while Celwick uses projects to restore editing.

## Tune playback

**Edit & playback… → Picture cache** controls a memory budget of 32, 96 or 192 MiB. Choose **Off** or **Clear cache** when needed. Half and quarter size reduce the cost per cached picture. These controls apply immediately. The cache stores shot pictures before transitions. It can reuse repeated frames and cuts after editorial changes. Replacing a source creates a new cache identity. A least-recently-used policy evicts older pictures. Closing the board releases the cache. Rendering, thumbnails and exports always use the full-size original.

The counters measure cached RGBA bytes and skipped playback frames. They exclude application memory, the drawing cache and GPU overhead. The renderer still draws each new shot frame at full resolution before reducing it for preview.

## Validation

Run `node --test test/editorial.test.js e2e/editorial.js` with Google Chrome. Then run `npm run test:desktop` for a real temporary folder delivery using a controlled OS picker. The tests cover these exercises.

- Compare opacity at frames 1, 9 and 17 on a transparent layer. Export each PNG and compare it byte for byte with the clean canvas.
- Change one of four sources in an incremental delivery. Compare all untouched media timestamps and SHA-256 values, move the folder and check every reference. Corrupt one proxy and confirm only that file is repaired.
- Scrub five cuts twice at quarter size within 32 MiB. One Windows Chrome run had 60 unique frames and 10.3 MiB of cached pixels. The second pass added 132 hits and no misses. Replacing one source added 30 misses and increased the high-water mark to 16.9 MiB. These are scrub results, independent of real-time playback.
- OpenTimelineIO 0.18.1 read the exported OTIO and OTIOZ files. Its JSON writer returned the bundle's timeline. Celwick recovered 48 output frames at 24 fps from 24 and 30 fps shots, a 6 + 6 frame SMPTE dissolve and the original WAV impulse at sample 24,037. A third-party video editor trial remains open.

To repeat the reference-library check after the Chrome test, run Python with OpenTimelineIO installed.

```python
import opentimelineio as otio

edit = otio.adapters.read_from_file("dist/cross.otioz")
transition = edit.video_tracks()[0][1]
assert edit.duration().to_seconds() == 2
assert transition.transition_type == "SMPTE_Dissolve"
assert transition.in_offset.value == transition.out_offset.value == 6
assert edit.audio_tracks()[0][1].range_in_parent().start_time.value == 24037
otio.adapters.write_to_file(edit, "dist/cross-return.otio")
```

## Research and next experiments

The design draws on [Krita's opacity curves](https://docs.krita.org/en/reference_manual/dockers/animation_curves.html), [Blender's frame overlays](https://docs.blender.org/manual/en/latest/editors/video_sequencer/preview/sidebar.html), [OpenTimelineIO transition timing](https://opentimelineio.readthedocs.io/en/v0.12/tutorials/otio-timeline-structure.html) and the [OTIO bundle specification](https://opentimelineio.readthedocs.io/en/latest/tutorials/otio-filebundles.html). The Chrome path uses [directory handles and writable streams](https://developer.chrome.com/docs/capabilities/web-apis/file-system-access/). The following proposals extend these workflows.

| Proposed feature | Production check | Starting point |
| --- | --- | --- |
| Alternate card-stage camera takes | Record three moves through one set of image cards, then cut by switching cameras. Check that all three reuse one artwork library. | [Blender multicam](https://docs.blender.org/manual/en/latest/video_editing/edit/montage/strips/effects/multicam.html) |
| Two-up moving comparisons | Lock two revisions to the same camera time and drag a wipe through a 48-frame push-in. Identify and mark the first uncovered border. | [Blender frame overlay](https://docs.blender.org/manual/en/latest/editors/video_sequencer/preview/sidebar.html) |
| Transparent sequence references | Send numbered RGBA plates to a compositor with frame padding, handles and missing-frame warnings. Confirm that frame 1001 maps to the right timeline frame. | [OTIO ImageSequenceReference](https://opentimelineio.readthedocs.io/en/v0.16.0/api/python/opentimelineio.schema.html) |
| Stem gain and crossfades | Crossfade two ambience tracks while ducking one under dialogue. Measure peak levels and compare sample positions on return. | [Blender sound strips](https://docs.blender.org/manual/en/3.0/video_editing/sequencer/strips/sound.html) |
| Perceptual dissolve controls | Compare the current mix to a gamma-corrected transition through a bright window. Check for a dip at the middle frame with solid and translucent inputs. | [Blender Gamma Cross](https://docs.blender.org/manual/en/latest/video_editing/edit/montage/strips/transitions/gamma_cross.html) |
| Disk-backed playback | Compare quarter-size RAM frames to an on-disk proxy cache on a long background pan. Record warm-up time, skipped frames and storage use. | [Krita performance preferences](https://docs.krita.org/en/reference_manual/preferences/performance_settings.html) |
