# Review a board and exchange an edit

The [1.7 editorial guide](EDITORIAL17.md) adds a side-by-side comparison, wipe, dissolves, a separate dialogue track, folder updates and memory controls.

Press **Q** for the [sequence editor](SEQUENCE.md). **Try example** loads three shots. **Undo** restores the previous board. Save a named `.celboard` copy before handing work to another editor.

![A three-cut board in Celwick with shot review controls](board12.png)

## Give a shot a decision

1. Select a cut and scrub to a representative pose. **Set thumbnail** pins that source frame to the card and printed sheet. Trimming past that frame resets the thumbnail to the first frame.
2. Open the revision button in the inspector, initially **r1 · Draft**. Choose **Needs review**, **Changes requested** or **Approved**. Add a review note of up to 500 characters and click **Save review**. Keep dialogue and staging directions in the separate shot note.
3. Use the pending count beside playback to jump between unfinished cuts. Duplicates start in Draft, even if the original was approved.
4. **New revision** records the current decision, review note, shot note and frame range. It increments the revision, clears the review note and sets **Needs review**. A trim does this automatically for the affected cut. **Relink…** and **Update from current scene** do it for every cut sharing the replaced source. Reordering, changing the thumbnail or editing a shot note leaves the decision intact.
5. Save the board to keep the editable sources and the last 12 revisions of each cut's decisions. For previous artwork, keep separate board copies. Older boards open as Draft.

## Print a contact sheet

Choose **Contact PDF** to create an offline A4 portrait PDF with three panels per page. Each panel includes the thumbnail, sequence and source frame ranges, timing, shot note, revision, decision and review note. Long notes can continue into additional panels. Pages are rasterized locally at 216 dpi. Text is part of the image and cannot be searched. Open the saved file in a PDF reader to print it.

## Send a timeline

Choose **OTIO…** and pick a delivery format.

- **Save .otio** writes an OpenTimelineIO timeline. Use **Save proxy** once per source, keeping the suggested filenames beside the timeline.
- **Bundle proxies · .otioz** packages the edit and the WebM files into one archive. Repeated shots share a single proxy. Check that the destination editor supports OTIO bundles and the proxy codecs.
- **Update folder · .otiod…** writes the timeline and verifies existing proxies before encoding replacements. Select an empty parent folder if old media should stay private.

**Check material outside the cut before sharing.** Each proxy contains the full scene, including unmuted audio. Both formats carry shot and review notes and the current decision. Keep the original board for artwork and the complete local review history.

The edit has a single video track. For example, source frames 10–24 at 30 fps become a source start of 9 and a duration of 15 at rate 30. That half second occupies 12 frames on a 24 fps board. The clip holds a source range, and its media reference describes the full available range. The timeline carries the output rate and starting timecode. [OpenTimelineIO serialized schema](https://opentimelineio.readthedocs.io/en/latest/tutorials/otio-serialized-schema-only-fields.html) and [adapter guide](https://opentimelineio.readthedocs.io/en/v0.15/tutorials/write-an-adapter.html).

## Bring back an edit

1. Open the original board, then choose **OTIO… → Import edit…**. Choose a local `.otio` up to 4 MiB or `.otioz` up to 128 MiB. Celwick reads the edit from a bundle and uses Celwick projects for editable artwork.
2. Check every proposed match. Source IDs and unambiguous filenames help suggest matches. **Locate…** lets you choose a project manually. Each repeated reference needs one choice. Celwick treats external links as labels and never follows them.
3. Resolve missing or short sources before clicking **Load edit**. Celwick replaces the sequence as a single undoable step. A changed trim or source version reopens review for the affected cut. Recheck notes after an external edit because other applications may discard custom metadata.

Celwick accepts up to 64 cuts on one video track at an integer board rate of 1–60 fps. It converts source endpoints in seconds to the nearest project frame and accounts for the reference's available start. Version 1.7 supports SMPTE dissolves with sufficient handles and one audio track with a WAV clip and optional silence before and after it. Video gaps, other transitions, retiming effects, disabled items, nested edits, track trims and additional populated tracks require a simpler source timeline. If import fails the current assembly stays intact.

## Validation

Run `node --test test/board12.test.js` for format and revision checks. The Chrome workflow in `node --test e2e/board12.js` exercises review, PDF output, bundle generation, import and undo. It writes samples to `dist/`. Set `CELWICK_CAPTURE=1` to refresh the screenshot above.

The mixed-rate samples opened in Python OpenTimelineIO 0.18.1 and returned through its JSON writer. FFprobe decoded all four proxies. This verifies the reference library path. Individual editing applications still need compatibility testing.

To repeat the library check, run this from the repository root in a Python environment with `opentimelineio` installed after the Chrome test.

```python
import opentimelineio as otio

for ext in ("otio", "otioz"):
    edit = otio.adapters.read_from_file("dist/board-review." + ext)
    clips = list(edit.find_clips())
    assert len(clips) == 5
    assert edit.duration().to_seconds() == 6
    assert len({c.media_reference.target_url for c in clips}) == 4
    assert [c.source_range.duration.rate for c in clips] == [24, 24, 24, 30, 30]
    assert clips[0].metadata["celwick"]["state"] == "approved"

otio.adapters.write_to_file(edit, "dist/board-review-rt.otio")
```

Open `dist/board-review.celboard` and import `dist/board-review-rt.otio` to inspect the result. Expect 144 frames at 24 fps, with the final two cuts sharing the same 30 fps project.

## Original research proposals

Version 1.7 implements the first, third and fourth exercises within the limits in the [editorial guide](EDITORIAL17.md). Studio print templates and third-party editor trials remain open.

| Direction | Smallest useful validation | Reference |
| --- | --- | --- |
| Compare revisions visually | Change framing on one panel, filter to changed shots and compare the previous pose next to the updated pose without reopening unaffected approvals. | [Storyboard Pro change tracking](https://docs.toonboom.com/help/storyboard-pro-22/storyboard/supervision/about-track-change.html) |
| Studio print templates | Print six landscape panels with speaker, translation and director fields. Test long words, right-to-left text and page breaks. | [Krita storyboard export](https://docs.krita.org/en/reference_manual/dockers/storyboard_docker.html) |
| Incremental proxy delivery | Export an OTIOD folder twice, updating only a changed source and its manifest. Verify untouched media timestamps and relink after moving the directory. | [OTIO file bundles](https://opentimelineio.readthedocs.io/en/latest/tutorials/otio-filebundles.html) |
| Separate sound tracks and transitions | Exchange a dialogue stem and a dissolve with an editor. Compare the returned start frame, audio sync, adjacent handles and clip durations at mixed rates. | [Blender OpenTimelineIO interchange](https://docs.blender.org/manual/en/latest/video_editing/interchange/opentimelineio.html) |
