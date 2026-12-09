---
name: footage-edit
description: Edit the person's own recordings with free, local tools. Cuts pauses and spoken mistakes after their review, cuts a vertical short from a longer take, then adds captions, music and graphics through HyperFrames, and makes thumbnails from their frames. Also builds highlight reels, compilations and quick posts from event clips that arrive in batches through the day. Use for "edit my recording", "cut a short or reel from this", "remove the pauses, flubs or retakes", "make a thumbnail for this video", "new clips are in", or "make a highlight reel from today". Motion graphics with no footage go to hyperframes.
---

# Footage edit

Turn the person's own recording into a finished video. Their footage is the material, and every tool runs on this machine at no cost.

## House rules

- **Their material.** Footage, screen recordings, screenshots and photos come from the person; logos come from the brand's official source. Generate an image, clip, voice or music track only when the person asks for one in the current request.
- **Free.** Leave HeyGen signed out and add no API keys: no `--engine heygen`, no `media-use generate`. When `HEYGEN_API_BASE` is set, a host is paying for HeyGen calls, so ask before any media-use command.
- **media-use, narrowly.** `resolve` only for `logo`, `grade` and `lut`, for `sfx` with `--local-only` (its bundled sounds), and with `--from <file>` to bring in the person's files. Its `image`, `video`, `voice` and `bgm` types fall back to AI generators when a search misses. Run the audio engine (`audio.mjs`) only on the person's own recording lines with `bgm.mode: "none"`.
- **Music and Openverse sound effects** come from [references/music.md](references/music.md), with their licenses recorded.
- **Originals stay untouched.** Every step writes a new file.
- HyperFrames telemetry is off on this machine, so skip the skills' usage note.

## Commands

Run every command from the project folder.

- `HF` is `node <SKILLS>/hyperframes/scripts/plugin-cli.mjs`, the launcher every HyperFrames skill uses.
- `FE` is `<SKILLS>/footage-edit/scripts`; `MU` is `<SKILLS>/media-use/scripts`.

## Event clips

Clips from one event that arrive in batches through the day, for a highlight reel, a compilation or quick posts, follow [references/events.md](references/events.md) instead of the steps below. A whole interview from the event still uses these steps.

## Steps

1. **Set up.** Probe the source with `ffprobe` (duration, size, frame rate, audio streams), then create the project:

   ```bash
   HF init <project> --video <source> --resolution landscape --skip-skills --skip-transcribe --skill=hyperframes --non-interactive
   ```

   `--skip-skills` stops init from installing its own copies of the skills over the synced ones. Use `--resolution portrait` when the source is vertical. Init copies the video into the project as H.264 and writes `index.html` with it as the `a-roll` clip. Done when both exist.

Steps 2 to 5 are one **pass**, and `<pass-dir>` is its folder: `edits/pass-<N>` for the edit, `edits/short/pass-<N>` for a short. The first pass reads the project video (or the short's `source.mp4`); each later pass reads the previous pass's `cut.mp4` and writes the next folder, so no pass overwrites another's evidence.

2. **Transcribe.** `HF transcribe <input> --json` writes `transcript.json` next to the input and prints its `transcriptPath`. Read all of it. Parakeet, the engine on this machine, stretches each word's end across the pause after it and sometimes smooths a stutter away, so trust its words and start times, never its gaps.

   Then write the cutter's input. media-use's cutter ends its output at the last word's end time, so this copy gets an end marker at the true duration:

   ```bash
   mkdir -p <pass-dir>
   D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 <input>)
   jq --argjson d "$D" '. + [{"text":"[end]","start":$d,"end":$d}]' <transcriptPath> > <pass-dir>/cut-input.json
   ```

   Keep `cut-input.json` away from captions, since its marker is not a spoken word. For a short, on the project video's first pass, now choose the moment with [references/short-clips.md](references/short-clips.md).

3. **Find pauses.** `node FE/silence-cuts.mjs <input>` reads pauses from the audio and prints removal ranges. `--min 0.7` is the shortest pause it cuts and `--keep 0.25` the breath it leaves on each side; `--min 0.5 --keep 0.15` gives a tighter short-form pace.

   In a noisy room it can print nothing, because no pause drops below the `--noise=-35` floor. Then rerun with `--noise=-32`, `-29`, `-26` and so on, stopping at the first that finds pauses, and list any range that could cut into a word:

   ```bash
   set -o pipefail
   node FE/silence-cuts.mjs "<input>" --noise=<floor> --json | jq --slurpfile w "<transcriptPath>" '[.ranges[] as $r | select(any($w[0][]; .start >= $r.start - 0.3 and .start < $r.end)) | $r]'
   ```

   It prints the ranges with a word starting inside them or less than 0.3 s before them, since Parakeet's word ends are unreliable and that word may still be sounding. Drop every one. `pipefail` makes a failed detector exit non-zero instead of printing an empty list. Done when you have the range list, which may be empty.

4. **Review mistakes.** `node FE/find-cut-candidates.mjs <transcriptPath> --out-dir <pass-dir>`, then review with [references/mistakes.md](references/mistakes.md). Done when the person has decided every candidate.

5. **Cut.** With no ranges from steps 3 and 4, this pass is the last: skip to step 6. Otherwise:

   ```bash
   node MU/transcript-cut.mjs --input <input> --transcript <pass-dir>/cut-input.json --remove "<pause ranges>,<approved cuts>" --plan > <pass-dir>/plan.json
   node MU/transcript-cut.mjs --input <input> --transcript <pass-dir>/cut-input.json --remove "<same ranges>" --out <pass-dir>/cut.mp4 --json
   ```

   Read `plan.json`, the kept segments, before encoding. Overlapping ranges merge. Then look at every splice, since `HF snapshot` treats the whole clip as one scene and never shows them:

   ```bash
   for t in $(jq -r '[foreach .[] as $s (0; . + $s.end - $s.start)] | .[:-1][] | . - 0.2 | if . < 0 then 0 else . end | (. * 1000 | round) / 1000' <pass-dir>/plan.json); do
     ffmpeg -v error -y -ss "$t" -i <pass-dir>/cut.mp4 -t 0.4 -vf fps=10,scale=480:-1,tile=4x1 -frames:v 1 "<pass-dir>/splice-$t.jpg"
   done
   ```

   Done when the cut's `ffprobe` duration is within one frame per kept segment of the reported `kept_s` (each segment rounds to whole frames) and no strip shows a black or frozen frame.

   Run the next pass on `<pass-dir>/cut.mp4`. With the pauses gone, Parakeet often hears stutters it smoothed over in the full recording.

   Once that pass has transcribed `cut.mp4`, check this pass's splices against the words it meant to keep. For each splice, take the last word of `cut-input.json` that starts inside the kept segment before it and the first word that starts inside the segment after it. Both should be in the new transcript within about 0.5 s of the splice, which is each strip time above plus 0.2 s. A missing word was clipped by the cut. An extra short word there can be a click, which the person should listen for.

6. **Point the project at the final cut.** The final cut is the last pass's input, and its transcript is the caption source. In `index.html`, set the `a-roll` video's `src` to that file and set `data-duration` on it and on `#root` to its duration.

7. **Build.** Follow /hyperframes for the composition:
   - plain subtitles for speech: `node FE/subtitles.mjs <final transcript> > subtitles.html` writes one timed clip per short phrase. Paste them after the `a-roll` video and add this CSS; lint's `timeline_track_too_dense` warning on them is expected. In a portrait project, keep them inside the safe zone in /hyperframes `references/types/vertical.md`.

     ```css
     .sub { position: absolute; left: 0; right: 0; bottom: 100px; text-align: center; }
     .sub span { display: inline-block; padding: 6px 22px 10px; border-radius: 10px; background: rgba(0, 0, 0, 0.38); color: #fff; font: 700 60px/1.2 Inter, sans-serif; }
     ```

   - styled or animated captions instead, when the person asks, per /hyperframes `references/captions.md`
   - titles, lower thirds and transitions from /hyperframes-registry
   - B-roll from the person's own clips and screen recordings, copied into `assets/`
   - music and sound effects from [references/music.md](references/music.md)
   - optionally, painted or handwritten treatments of their photos and clips from /p5-paint-animation

8. **Render and review.** Run `HF check`, then `HF render --sdr --quality draft -o renders/draft.mp4`. `--sdr` stops one HDR phone clip from turning the whole render into 10-bit HDR, which renders several times slower. Review the draft with `HF snapshot --review` for the overlays and scenes.

   Run `HF transcribe renders/draft.mp4 --dir renders --json` and check that the last three words of `renders/transcript.json` match the final transcript's; a missing one means the render or a cut lost the ending. A second transcription hears some words differently, so don't compare the rest word for word. Step 5's splice check covers the cuts.

   Render the final with `HF render --sdr -o renders/final.mp4` and measure it with `HF audio renders/final.mp4 --json`. With or without music, aim for about −16 LUFS (−18 to −14 is fine) with a true peak at or below −1 dBTP; [references/music.md](references/music.md) covers balancing music under speech. When it misses, normalize the finished file in two passes, which copies the picture untouched:

   ```bash
   set -o pipefail
   m=$(ffmpeg -hide_banner -i renders/final.mp4 -af loudnorm=I=-16:TP=-2:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p') \
     && jq -e '[.input_i, .input_tp, .input_lra, .input_thresh, .target_offset] | map(tonumber? // null) | all(. != null and isinfinite == false and isnan == false)' <<<"$m" > /dev/null \
     && ffmpeg -v error -y -i renders/final.mp4 -c:v copy -af "loudnorm=I=-16:TP=-2:LRA=11:measured_I=$(jq -r .input_i <<<"$m"):measured_TP=$(jq -r .input_tp <<<"$m"):measured_LRA=$(jq -r .input_lra <<<"$m"):measured_thresh=$(jq -r .input_thresh <<<"$m"):offset=$(jq -r .target_offset <<<"$m")" -ar 48000 -c:a aac -b:a 192k renders/final-loud.mp4 \
     || echo "loudness normalization failed: renders/final.mp4 is missing, silent, or unreadable" >&2
   ```

   The middle check stops it when the measurement is missing or infinite, as it is for silent audio. Measure `renders/final-loud.mp4` again with `HF audio`; the AAC encode moves the result slightly. In testing it took a −23 LUFS interview to −17.1 LUFS at −1.3 dBTP. Done when `check` passes, the last words match, and the delivered file's loudness is in range.

9. **Deliver.** Give the absolute path of the final MP4 (`final-loud.mp4` when step 8 normalized it), and `credits.md` when music, sound effects or other licensed media are in it. Say which checks were measured (loudness, transcript, frames) and that nothing was listened to.

For a thumbnail or other still from the footage, use [references/stills.md](references/stills.md).
