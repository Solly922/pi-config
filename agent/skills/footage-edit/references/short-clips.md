# Short clips

A short is one moment from a longer recording, cut to stand alone at 1080×1920. Read the hyperframes skill's `references/types/vertical.md` before building: it holds the safe zone, first-frame and pacing rules, and `HF check` enforces the safe zone.

## Choose the moment

You arrive here from step 2 of SKILL.md with the project video's transcript and `edits/pass-1/cut-input.json`.

1. From the transcript, list two to four candidate ranges of 15 to 60 seconds. Each makes one point and has its own opening and payoff in the person's words.
2. For each, write the opening line, the payoff line, and the reason a viewer who hears the first three seconds would stay. The opening promises only what the range delivers.
3. Give the person the list with your pick. Done when they choose a range.

## Cut it

Extract the chosen range into its own folder:

```bash
mkdir -p edits/short
node <SKILLS>/media-use/scripts/transcript-cut.mjs --input <video> --transcript edits/pass-1/cut-input.json --keep "<start>-<end>" --out edits/short/source.mp4
```

Run the passes of SKILL.md (steps 2 to 5) with `edits/short/source.mp4` as the first input and `edits/short/pass-<N>` as `<pass-dir>`, using `silence-cuts.mjs --min 0.5 --keep 0.15` for the tighter pace. The final cut is the last pass's input. Start a portrait project from it beside the current project, never inside it, and transcribe its video there for the captions:

```bash
HF init ../<project>-short --video <final cut> --resolution portrait --skip-skills --skip-transcribe --skill=hyperframes --non-interactive
```

## Open strong

- The first frame is the person mid-thought or the clearest image of the subject.
- Captions run from the first word, because many people watch muted.
- A later line can open the clip as a cold open only when the meaning stays true.

## Frame

Landscape footage is recomposed for 9:16, never squeezed. Crop the speaker with `object-fit: cover` and an `object-position` that keeps the face inside the safe zone, then check with `HF check` and `HF snapshot`. A screen recording used as B-roll stays whole, so the action it shows stays visible; scale it to fit rather than cropping it.

Then continue with steps 7 to 9 of SKILL.md in the portrait project.
