# Mistake review

A spoken mistake is a judgment call. "Never, never" can be emphasis and "the piece is, is this" can be rhetoric, so the finder proposes and the person decides.

## Candidates

`find-cut-candidates.mjs` writes `cut-candidates.json` into the pass folder. Each candidate has a `type`, a `recommend` of `cut` or `review`, a `cut` range in the transcript's own timeline, the `removes` and `keeps` text, and a `note`:

- `stutter`: the same word twice in a row. The cut removes the first one.
- `false_start`: a sentence abandoned and then restarted. The cut removes the abandoned sentence.
- `retake`: a sentence said again with similar words. The cut removes the earlier take; the later take is usually the clean one, so check that it is.

When other speech sits between the two takes, the note says "speech between kept" and the cut covers only the earlier take.

## Read past the finder

The transcript hides mistakes the finder cannot see. Read the whole transcript for:

- a sentence that trails off without finishing its thought
- the same idea said twice in different words
- the person dropping a take out loud ("let me do that again", "cut that")
- a word that is far longer than it should be, which can be a smoothed-over stutter

Add each one as a candidate with your reason and a cut range.

## Review with the person

Show every candidate in one message, one line each: time range, the transcript words inside that range, what stays, your recommendation and why. Widening a cut is fine, for example from the start of a botched take to the start of the clean restart, as long as the line lists every word the wider range removes. When the person has already said to cut without asking, apply only the `recommend: "cut"` candidates and list what you cut.

Write the approved cuts as `start-end` seconds in the timeline of the transcript the finder read, ready for `--remove`. A clean recording can produce zero cuts; leave natural speech alone.

Done when every candidate has the person's yes or no.
