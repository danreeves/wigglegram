# Wigglegram

A photo alignment editor with live animation and local GIF export. Your photos stay in your browser.

Run `npm install` to install the dependencies. Start the editor with `npm run dev`, then open the local URL. To generate a static site in `dist/`, run `npm run build`.

Add any number of photographs. Drag the thumbnails or use the arrow buttons above them to change their order. Select a frame to move, scale, or rotate it in 90° steps. Use **Onion skin** to overlay the first frame as an alignment reference.

Open **Crop** to drag and resize a crop rectangle while the animation plays. The crop applies to all frames, the live preview, and the exported GIF. **Preview** shows the final result and contains the GIF settings and download button. The editor fills the window, with the frame strip always visible.

Use Command+Z or Ctrl+Z to undo. Use Command+Shift+Z, Ctrl+Shift+Z, or Ctrl+Y to redo. A drag or slider gesture is one edit. The arrow keys nudge the selected photograph, and Shift moves it 10 pixels.

In **Preview**, adjust the frame duration, export size, and looping before exporting. Ping-pong plays forward and then backward without duplicating the endpoints. For four photographs, it exports `1, 2, 3, 4, 3, 2`.

`npm test` checks playback sequences, sizing, undo history, and actual encoded GIF timing, order, and loop metadata.

The sample uses a photograph by Luca Bravo on [Unsplash](https://unsplash.com/photos/body-of-water-near-mountain-during-daytime-zAjdgNXsMeg). Its four frames use small offsets to demonstrate movement.

## Deploy to GitHub Pages

In the repository's **Settings → Pages**, select **GitHub Actions** as the source. Push to `main` to run the tests, build the app, and deploy it. You can also start **Deploy to GitHub Pages** from the **Actions** tab.

The site is available at https://danreeves.github.io/wigglegram/. The workflow sets the asset path from the Pages configuration, so local development still works at the root URL.
