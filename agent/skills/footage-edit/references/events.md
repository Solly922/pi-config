# Event clips

Clips from one event, such as a track meet or a tournament, arrive in batches all day. The person copies each batch in and says so. From them come a highlight reel, a funny or high-energy cut, interview clips, and quick posts during the day. Each output is its own HyperFrames project, and every project plays the same shared clips.

Quote every path in a command: phones and other people's devices name files with spaces. Double quotes still run `$(...)` and backticks, so a name containing `$`, a backtick, `"` or `\` goes in single quotes, with any `'` in it written as `'\''`.

## Set up once

```bash
mkdir -p "<event>/incoming" "<event>/review"
[ -f "<event>/moments.md" ] || printf '# Moments\n' > "<event>/moments.md"
```

The person copies clips into `<event>/incoming/`. Never rename, move or change them, because every output plays them in place. `review/` holds the frame sheets, audio reports and transcripts you make while looking. Setup is safe to run again; it never touches an existing `moments.md`.

Start an output when the person asks for one, named for what it is (`highlights`, `funny`, `post-100m-final`). From `<event>`:

```bash
HF init "<name>" --resolution landscape --skip-skills --skill=hyperframes --non-interactive
ln -s ../incoming "<name>/incoming"
```

Then delete init's placeholder `#title` clip from `<name>/index.html`. `check`, preview and render all follow the symlink, while a `../incoming/` path fails lint. Use `--resolution portrait` for a vertical output.

## Each batch

When the person says new clips are in, run these from `<event>`.

1. **Find the new clips.** Every reviewed clip has a `## <file>` heading in `moments.md`, so the new ones are:

   ```bash
   for f in incoming/*; do [ -f "$f" ] || continue; grep -qxF "## ${f##*/}" moments.md || printf '%s\n' "$f"; done
   ```

2. **Look at each new clip**, one at a time.
   - `ffprobe` it for duration, size, frame rate and audio streams.
   - Make a sheet of 24 frames, each stamped with its second in the source, and look at it:

     ```bash
     d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "incoming/<file>")
     ffmpeg -v error -y -i "incoming/<file>" -vf "fps=24/$d,drawtext=text='%{eif\:t\:d}.%{eif\:mod(t*10\,10)\:d}s':fontsize=w/10:fontcolor=white:box=1:boxcolor=black@0.6,scale='if(gt(iw,ih),320,-2)':'if(gt(iw,ih),-2,320)',tile=6x4" -frames:v 1 "review/<file>.jpg"
     ```

   - For a clip with sound, run `HF audio "incoming/<file>" --json > "review/<file>.audio.json"`. Never pass `--quality best`, which uploads the audio to HeyGen. The three loudest seconds at least 3 s apart, often a crowd at a finish:

     ```bash
     jq -r '.items[0].envelope as $e | ($e.hopMs/1000) as $h | [$e.values | to_entries[] | {s: ((.key*$h)|floor), v: .value}] | group_by(.s) | map({s: .[0].s, db: (map(.v)|add/length)}) | sort_by(-.db) | reduce .[] as $x ([]; if length < 3 and all(.[]; (.s - $x.s | fabs) >= 3) then . + [$x] else . end) | map("\(.s)s \(.db|round)dB") | join(", ")' "review/<file>.audio.json"
     ```

   - Transcribe every clip with sound, since the report's `kind` guess called a seated interview `music` in testing. It takes about a quarter of the clip's length, and a clip with no speech gives an empty list. `transcribe` always writes `review/transcript.json`, so run one at a time and rename it before the next:

     ```bash
     HF transcribe "incoming/<file>" --dir review --json && mv review/transcript.json "review/<file>.words.json"
     ```

3. **Log the moments.** Add a section per clip to `moments.md`:

   ```markdown
   ## IMG_0412.MOV
   20 s, portrait, 30 fps, no sound
   - 3.0-5.5 two runners lean at the line · race, hype
   - 9.0-11.0 lane 1 finishes alone · race
   ```

   Times are seconds in the source clip. Tag each moment race, interview, funny or hype, and add a tag only when the person wants to pick by it. A clip with nothing usable gets its heading and `- nothing usable`, so the next batch skips it.

   A soundbite quotes its words and starts just before its first word's `start`. It ends 0.3 s after its last word's `end`, unless that word lasts over about 0.8 s: Parakeet stretches a word's end across the pause after it, as SKILL.md's step 2 says. Then end it 0.6 s after that word's `start`. That is quicker than finding the pause in noisy event audio, which needs SKILL.md's step 3 with a raised noise floor; keep that for whole interviews.

   Show the person the new sections. Done when they confirm or correct them.

4. **Update the outputs** the person wants updated, as the next section describes, then render the ones they want to watch.

## Moments in an output

A moment is one `<video>` on lane 0 of the output's `index.html`, trimmed from its source and starting where the previous moment ends:

```html
<video id="m-relay-finish" class="clip" src="incoming/relay.mp4"
  data-start="m-sprint-lean + 0" data-media-start="44" data-duration="4.5"
  data-track-index="0" playsinline data-has-audio="true"
  style="position:absolute;left:0;top:0;width:1920px;height:1080px;object-fit:contain"></video>
```

- `data-start="<id> + 0"` starts the moment when clip `<id>` ends; the first moment has `data-start="0"`. A misspelled id silently resolves to 0, which the check below catches.
- `data-media-start` is where the moment starts in the source, and `data-duration` its length. A clip with no sound gets `muted` in place of `data-has-audio="true"`.
- The width and height are the canvas: 1920×1080 here, 1080×1920 in a portrait output. `object-fit: contain` shows the whole frame, so a portrait clip in a landscape output gets side bars. To fill the frame, use `cover` with an `object-position` that keeps the action in view.
- Slow motion is `data-playback-rate="0.5"` with the duration doubled. It is smooth only on 50 or 60 fps clips.
- A caption over a moment, such as a name or the event, is a `<div>` with id `<moment id>-cap` on lane 1. Its `data-start` is its moment's `data-start` plus a delay: `m-sprint-lean + 0.3` under a moment that starts at `m-sprint-lean + 0`, and `0.3` under the first moment. It must end inside its moment.

Edits change `data-start` references. **Whenever a moment's `data-start` changes, give its caption the same reference with its delay.**

- **Add** a moment after moment A: the new one starts at `A + 0`, and the moment that followed A, with its caption, now starts from the new one. To add a moment first, give it `0`, and the old first moment and its caption start from the new one.
- **Remove** a moment and its caption: its follower and the follower's caption take over its reference.
- **Move** a moment: remove it, then add it after its new predecessor.
- **Trim** a moment: change its `data-media-start` and `data-duration`, then shorten its caption to end inside it. Later moments follow.
- Make these edits in `index.html` by hand. `HF timeline trim` replaces the moment's reference with a fixed time, which breaks the chain at the next edit, and `HF timeline move` refuses to move a clip into a neighbour's slot.

After every edit, check the output from its folder:

```bash
HF timeline --json | jq -f FE/reel-check.jq
```

It lists the moments in order and flags a late first moment, gaps or overlaps, captions outside their moment, music that ends before or after the reel, and a `#root` duration that doesn't match. Set `data-duration` on `#root`, and on the music bed, to its `end`, the last moment's end; no command changes them, and a clip past the root's end never plays. Done when it prints `"ok": true` with the moments in the intended order.

## The outputs

- **Highlight reel.** Moments in event order unless the person picks another, mostly 2 to 6 s each, with music under CC0 or CC BY from [music.md](music.md).
- **Funny or high-energy cut.** Moments tagged funny or hype. Choose a CC0 or CC BY track with [music.md](music.md), get its beat times with `HF beats assets/music/<track> --json`, and set each moment's duration so its cut lands on a beat.
- **Interview.** A soundbite is a moment like any other, with a name caption. A whole interview is a project of its own, `<event>/interview-<name>`, made by SKILL.md's steps 1 to 9 with `incoming/<file>` as the source, which cuts its pauses and flubs. Its `## <file>` heading in `moments.md` gets the line `- whole interview: interview-<name>`; the heading is what keeps the next batch from listing it as new.
- **Quick post.** A small output with one event's moments or one soundbite.

## Watch, render and deliver

- In an output's folder, `HF preview --background` opens Studio, which reloads after every edit. The person can click a clip and say what to change; `HF preview --selection --json` tells you which clip they mean. Studio can stall while scrubbing a clip whose keyframes are far apart, but the render is unaffected. Stop it with `HF preview --stop` when done.
- Pass `--sdr` to every render unless the person asks for HDR. Otherwise one HDR phone clip turns the whole render into 10-bit HEVC HDR, which took 4.7 times as long in testing. `--sdr` converts HDR clips for ordinary screens.
- Draft: `HF check`, then `HF render --sdr --quality draft -o renders/draft-<n>.mp4`, numbering each batch's draft (`draft-1.mp4`, `draft-2.mp4`) so earlier ones stay for comparison. In testing a draft took roughly as long as the video: 11 s for a 4.5 s post, 30 s for a 34 s reel. Re-rendering the whole reel after every batch gets slower as it grows, so between batches let the person watch in Studio, and render when they want a file.
- Review the draft with `HF snapshot --review` for the captions. Look at the frame on each side of every cut. When the output has soundbites, run `HF transcribe renders/draft-<n>.mp4 --dir renders --json` and confirm each quote's last three words are in `renders/transcript.json`; a missing last word means its out point clipped it. A second pass often hears the middle of a quote differently, so compare only the ending. Done when `check` passes, every quote is whole, and the person approves the draft.
- Final: `HF render --sdr -o renders/final.mp4`. Measure its loudness and normalize it when it misses, as SKILL.md's step 8 says, then deliver as step 9 says.
- A clip that renders stretched or sideways carries an unusual rotation flag. From the output's folder, make an upright copy with `mkdir -p assets && ffmpeg -i "incoming/<file>" -c:a copy "assets/<file>-upright.mp4"`, and point its moments at `assets/<file>-upright.mp4`.
