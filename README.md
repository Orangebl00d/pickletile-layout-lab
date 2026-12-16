# PICKLETILE Layout Lab

**[Open Layout Lab](https://orangebl00d.github.io/pickletile-layout-lab/)** or try the [mixed widths](https://orangebl00d.github.io/pickletile-layout-lab/#mixed), [door and shade](https://orangebl00d.github.io/pickletile-layout-lab/#shade) or [tennis](https://orangebl00d.github.io/pickletile-layout-lab/#tennis) examples.

## Start by speaking or typing

1. Choose **Dictate**, use your keyboard microphone or type a short scope in feet. Pause between measurements. You can paste a description too.

   > Four pickleball courts, 30 by 60 feet. 10 foot PickleGlass perimeter. 4 foot chain link dividers. A 4 foot door 8 feet from the left. Six light poles.

2. Check the diagram, read the suggested details and correct any transcription errors. **Use layout** opens the editable design. For an existing PDF or image, **Attach plan** and use **Align to plan**. Click the two ends of the first row’s top edge to position the whole layout. This is a visual overlay. Set scale first for measured quantities.
3. To change the scope, choose **Describe changes**. Try “Make the perimeter 8 ft chain link” or “Add an 18 ft standalone canopy.” Choose a target group if needed. **Apply changes** confirms the draft. **Undo** reverses the batch.

The local phrase reader supports common court layouts and scope descriptions. Review what appears in the preview. It cannot infer the site geometry from a drawing or handle unrestricted conversation. Use the editor for irregular runs, different sports on the same site, additional door locations or custom roof outlines. Suggested lights show possible pole positions only.

The app does not save your prompt or audio in the project. Dictation asks before allowing browser transcription when on-device processing is unavailable. Keep confidential names, pricing and addresses out of voice input.

## Start with a drawing

1. **Choose a plan.** Drag in a PDF, PNG or JPEG. For a PDF set, pick the court sheet. You can start with a description or place items manually.
2. **Set the scale.** Click both ends of a printed dimension. Enter the actual distance in feet or meters. Zoom for accuracy. Use **Measure** to check independent horizontal and vertical dimensions. If the drawing is marked “not to scale,” choose **Use sketch only**. You can still mark equipment and enter known court sizes. The app leaves measured lengths and areas blank.
3. **Choose the part you are proposing.** If courts are already shown, you can start with fences, lights or shade. Use **Select** to change or remove a placed item.
4. **Review & export.** Check the plan, materials and net lengths. Download the PNG markup and CSV scope. **Save project** keeps the sheet and placed items together in a JSON file. Use **Open project** to continue on another day.

## Custom designs

| Tool | How to use it |
| --- | --- |
| Courts | Choose the sport. Click three consecutive corners, starting along the width. For a row of four, enter 4 across and 1 deep. Enter one repeated width or a list such as `32, 30, 30, 30`. Enter the row depth and choose **Add courts**. Trace separate groups on either side of a walkway. Entered sizes adjust the calibrated footprint. On an unscaled plan, they set proportions within the traced outline. |
| Fence | Set the material and height. Click at the start, each corner and every change of scope. Change the settings at a post to start a new material or height. Click **Finish** before moving to a disconnected run. For a regular layout, select a court group and choose **Add fence along court edges**. Fences are independent after placement. Check for overlaps across groups. |
| Door | Click a fence at the actual center of the opening. **Adjust** lets you change the exact center offset from the end marked A. On a sketch, use a percentage. Mark each opening separately. Check the subtraction box only when the opening replaces the fence material. |
| Light | Enter pole height, fixture count and direction of aim. Click each pole position. Use **Select** to reposition individual poles. This shows locations only. |
| Canopy | Choose standalone or glass integrated. For integration, trace the glass first and select its run ID. Set the height. Click the roof corners and choose **Finish**. Drag corners in **Select** to change the shape. |
| Measure | Check another known length. Resolve discrepancies over 1% before relying on quantities. |

Scroll to zoom. Drag empty space to pan. Hold Option or Alt while clicking to bypass snapping. Use Escape to cancel an unfinished outline. Each fence segment is placed as soon as you click its end.

This is a 2D sales concept tool. Defaults are examples. Verify dimensions, attachment details and quantities before quoting. A saved project contains the selected sheet and its markup. Treat it as a private customer document. The public address opens the app only. No project data is sent to GitHub or saved there by the app.

## Local development

Serve the directory with `python3 -m http.server 52831 --bind 127.0.0.1`. No build step or API key is required. PDF.js is included under `vendor` with its license notices. To make a single-file offline copy, run `node build-offline.cjs /absolute/path/Layout-Lab.html`.

Run `node --test geometry.test.cjs scope.test.cjs brief.test.cjs proposal.test.cjs dictation.test.cjs` to check geometry, quantities, prompts and simulated speech. For browser tests, make `playwright-core` available, set `TEST_SHELL` to an isolated Chromium executable, and run `node test.cjs`, `node custom.test.cjs`, `node prompt.test.cjs` and `node nine-court.test.cjs`. Set `TEST_URL` to override the default address for an individual test.
