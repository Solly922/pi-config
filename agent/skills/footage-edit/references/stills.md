# Stills and thumbnails

A thumbnail is a real frame from the person's footage with a few words set in HTML, exported as a PNG by HyperFrames.

1. **Pick frames.** From the final cut and its transcript, choose three to five moments: the face showing the feeling of the video's point, or the clearest image of the subject. Grab each one:

   ```bash
   mkdir -p stills/frames
   ffmpeg -ss <seconds> -i <final cut> -frames:v 1 -q:v 2 stills/frames/frame-<seconds>.jpg
   ```

   Show them to the person. Done when they choose one.

2. **Build a still.** Start a separate project beside the current one, never inside it, and give it a one-second timeline:

   ```bash
   HF init ../<project>-thumb --resolution landscape --skip-skills --skill=hyperframes --non-interactive
   mkdir -p ../<project>-thumb/assets
   ```

   Copy the chosen frame into its `assets/`. In `index.html`, set `data-duration="1"` on `#root`, show the frame full-bleed as an `<img class="clip">` (`object-fit: cover`), and set two to five words on the next track. Follow /hyperframes for type and look. Use `--resolution portrait` for a vertical cover image.

3. **Export.** In the thumbnail project, run `HF check`, then:

   ```bash
   HF snapshot --at 0.5 --no-end -o export
   ```

   `-o` replaces earlier snapshot stills in its folder, so it gets one of its own. The PNG is `export/frame-00-at-0.5s.png`, at the project's full resolution.

4. **Check at phone size.** `ffmpeg -i export/frame-00-at-0.5s.png -vf scale=320:-1 phone-check.png` and look at it. Done when the words read at that size and the person approves the PNG.
