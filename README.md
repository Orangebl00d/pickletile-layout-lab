# PICKLETILE Layout Lab

[Download the prototype](https://github.com/Orangebl00d/pickletile-layout-lab/raw/refs/heads/gh-pages/index.html) while signed in to GitHub and open the saved HTML file in a browser. No installation or server is needed.

1. Choose **Add plan image** to load a PNG or JPEG from your device.
2. Drag a court to move its whole bank. Use **Angle** to rotate that bank. **Size** changes the scale of both banks against the image. Each court module keeps its dimensions.
3. Click a span to set its material, height, gaps and center door marker. Use **Perimeter** or **Dividers** for the selected bank. **Keep mixed** preserves differences across the selection.
4. Check the linear feet by material and height. Choose **Export runs** to download a CSV before refreshing or closing the tab.

This is a nine-court concept study. The two banks are independent. Overlapping banks still count separately. Door markers do not deduct footage. The plan image is a visual reference without calibration. Confirm dimensions and quantities separately before quoting.

The image and changes stay in your browser tab. The CSV contains span data only. It cannot restore the layout or image.

## Local checks

Run `node test.cjs` with `playwright-core` available and `TEST_SHELL` set to a local Chromium executable. The test opens the local HTML by default. Use `TEST_URL` for a local development server.
