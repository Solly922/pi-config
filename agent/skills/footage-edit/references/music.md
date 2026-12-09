# Music and sound effects

Music and sound effects are found recordings whose license allows putting them under video, credited in the project.

## Licenses

- Use CC0 and CC BY.
- Use CC BY-SA only when the person agrees to release the whole video under BY-SA, which that license requires.
- Leave out ND: Creative Commons counts syncing audio to video as an adaptation, which ND forbids. Leave out NC when the video earns money.
- For any other library, read its license page before downloading. Some libraries allow sound effects in uses their music license excludes.

## Search Openverse

Openverse needs no account. Use `category=music` for a track and `category=sound_effect` for an effect:

```bash
curl -s 'https://api.openverse.org/v1/audio/?q=<words>&category=music&license=cc0,by&page_size=10' \
  | jq '.results[] | {title, creator, license, license_version, duration, url, foreign_landing_url, attribution}'
```

`duration` is in milliseconds. For music, prefer instrumental tracks at least as long as the video. The pool is small, so widen the words when a search returns only a few results. Offer two or three music tracks with their `foreign_landing_url` so the person can listen, since you cannot judge mood by ear. Done when the person picks one or says no music.

For a common effect (a click, a whoosh), media-use's bundled sounds also work: `HF media-use resolve --type sfx --intent "<what>" --project . --local-only`. They come from Pixabay under the Pixabay Content License, which needs no attribution; record them in `credits.md` as "Pixabay sound effect, Pixabay Content License" instead of a CC license and attribution line.

## Bring it in

```bash
mkdir -p assets/music assets/sfx
curl -L --fail -o assets/music/<slug>.mp3 '<url>'
```

Add each recording to `credits.md` in the project: title, creator, source page, license with version, and the `attribution` line verbatim. The video's published description needs those attribution lines too. A CC track can still draw a YouTube Content ID claim, and `credits.md` is the evidence for disputing it.

## Mix

Place the track as an audio clip and duck it under speech as media-use's `references/mixing.md` describes. Check the render with `HF audio <render> --json` against the loudness target in SKILL.md's step 8, which also normalizes a final that misses it.
