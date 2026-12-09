#!/usr/bin/env node
// Adapted from herk-edit-kit's cut-mistakes skill at commit 10511e5af86fc47756ea89803b397422e2d89284
// (https://github.com/nateherkai/herk-edit-kit), under the notice in LICENSE-herk-edit-kit.txt.
// Changed: reads HyperFrames' flat word array, validates every entry, splits sentences at punctuation,
// adds the opening-repeat false start, keeps retake cuts from spanning other speech, writes JSON only.
//
// Proposes cuts for stutters, false starts and retakes in a word transcript. It decides nothing:
// the person reviews every candidate before a cut is applied.
//
// Usage: node find-cut-candidates.mjs <transcript.json> [--out-dir dir]
// Writes <out-dir>/cut-candidates.json (default out-dir: the transcript's folder).

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

const STOP_WORDS = new Set(
  "a an and are as at be but by for from i if in is it of on or so that this to was we with you your they their there what when where why how like um uh".split(" "),
);

function cleanToken(text) {
  return text.toLowerCase().replace(/^[^a-z0-9$%]+|[^a-z0-9$%]+$/g, "");
}

function displayText(ws) {
  return ws.map((w) => w.text).join(" ").replace(/\s+([,.!?;:])/g, "$1");
}

// Number(null) is 0 and Number(true) is 1, so only numbers and numeric strings count as times.
function toSeconds(value) {
  const numeric = typeof value === "number" || (typeof value === "string" && value.trim() !== "");
  return numeric ? Number(value) : NaN;
}

function readWords(path) {
  let transcript;
  try {
    transcript = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`cannot read transcript ${path}: ${error.message}`);
  }

  const entries = Array.isArray(transcript) ? transcript : transcript?.words;
  if (!Array.isArray(entries)) throw new Error(`${path} has no word array; expected [...] or { "words": [...] }`);

  const words = [];
  let previousStart = 0;
  for (const [entryIndex, entry] of entries.entries()) {
    // Scribe-style transcripts interleave spacing and audio-event entries with the words.
    if (entry?.type !== undefined && entry.type !== "word") continue;

    const start = toSeconds(entry?.start);
    const end = toSeconds(entry?.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || start < previousStart) {
      throw new Error(`${path}: entry ${entryIndex} has missing, negative, reversed or out-of-order times: ${JSON.stringify(entry)}`);
    }

    previousStart = start;
    const text = String(entry.text ?? "");
    words.push({ index: words.length, text, token: cleanToken(text), start, end });
  }

  if (words.length === 0) throw new Error(`${path} has no timed words`);
  return words;
}

function findStutters(words, nextId) {
  const candidates = [];
  const context = (i) => displayText(words.slice(Math.max(0, i - 6), Math.min(words.length, i + 6)));

  for (let i = 1; i < words.length; i++) {
    const a = words[i - 1];
    const b = words[i];
    if (!b.token || a.token !== b.token || b.start - a.end >= 0.5) continue;

    candidates.push({
      id: nextId(),
      type: "stutter",
      confidence: "high",
      recommend: "cut",
      cut: { start: Number(a.start.toFixed(3)), end: Number(b.start.toFixed(3)) },
      removes: a.text,
      keeps: b.text,
      context: context(i),
      note: `repeated "${a.token}"`,
    });
  }

  return candidates;
}

function buildSegments(words) {
  const segments = [];
  let segStart = 0;
  const close = (endIndex) =>
    segments.push({
      id: segments.length + 1,
      wordStart: segStart,
      wordEnd: endIndex,
      start: words[segStart].start,
      end: words[endIndex].end,
      text: displayText(words.slice(segStart, endIndex + 1)),
    });

  for (let i = 1; i < words.length; i++) {
    const prev = words[i - 1];
    const gap = words[i].start - prev.end;
    const elapsed = words[i].end - words[segStart].start;
    // Parakeet stretches each word's end across the pause after it, so gaps rarely show up;
    // sentence punctuation is the boundary that survives every ASR engine.
    if (gap > 0.85 || /[.!?]$/.test(prev.text) || elapsed >= 16) {
      close(i - 1);
      segStart = i;
    }
  }

  close(words.length - 1);
  return segments;
}

function signature(seg) {
  return seg.text
    .toLowerCase()
    .replace(/[^a-z0-9\s$%]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t))
    .slice(0, 18);
}

function jaccard(a, b) {
  const as = new Set(a);
  const bs = new Set(b);
  let overlap = 0;
  for (const x of as) if (bs.has(x)) overlap++;

  return overlap / Math.max(1, new Set([...as, ...bs]).size);
}

function findRetakes(words, segments, nextId) {
  const candidates = [];
  const sigs = segments.map(signature);
  const segTokens = segments.map((seg) => words.slice(seg.wordStart, seg.wordEnd + 1).map((w) => w.token).filter(Boolean));
  const isOpeningOf = (a, b) => a.length >= 2 && a.length < b.length && a.every((t, idx) => t === b[idx]);

  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < Math.min(segments.length, i + 9); j++) {
      const earlier = segments[i];
      const later = segments[j];
      if (later.start - earlier.end > 75) break;

      // A cut to the restart is only safe when nothing was said between the two takes; otherwise
      // it ends with the earlier take so the speech in between stays.
      const adjacent = j === i + 1;
      const cut = { start: Number(earlier.start.toFixed(3)), end: Number((adjacent ? later.start : earlier.end).toFixed(3)) };
      const shared = {
        cut,
        removes: earlier.text,
        keeps: later.text,
        gapBetween: Number((later.start - earlier.end).toFixed(2)),
      };

      // An abandoned sentence the very next take repeats word for word and then finishes.
      // Its few distinct words score too low on jaccard to be caught below.
      if (adjacent && isOpeningOf(segTokens[i], segTokens[j]) && later.start - earlier.end < 12) {
        candidates.push({ id: nextId(), type: "false_start", confidence: "high", recommend: "cut", ...shared, note: `seg ${earlier.id} is the opening of seg ${later.id}` });
        continue;
      }

      const score = jaccard(sigs[i], sigs[j]);
      const sameOpening = sigs[i].slice(0, 4).filter((t, idx) => t === sigs[j][idx]).length >= 2;
      if (score < 0.34 && !(score >= 0.24 && sameOpening)) continue;

      // A short first take that restarts soon after reads as a false start.
      const isFalseStart = sameOpening && earlier.end - earlier.start < 6 && later.start - earlier.end < 12;
      candidates.push({
        id: nextId(),
        type: isFalseStart ? "false_start" : "retake",
        confidence: score >= 0.45 ? "high" : score >= 0.34 ? "medium" : "low",
        recommend: score >= 0.34 ? "cut" : "review",
        score: Number(score.toFixed(3)),
        ...shared,
        note: `seg ${earlier.id} ~ seg ${later.id} (jaccard ${score.toFixed(2)}${sameOpening ? ", same opening" : ""}${adjacent ? "" : ", speech between kept"})`,
      });
    }
  }

  return candidates;
}

function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { "out-dir": { type: "string" } } });
  if (positionals.length !== 1) throw new Error("usage: find-cut-candidates.mjs <transcript.json> [--out-dir dir]");

  const transcriptPath = resolve(positionals[0]);
  const words = readWords(transcriptPath);
  const segments = buildSegments(words);

  let lastId = 0;
  const nextId = () => `c${String(++lastId).padStart(3, "0")}`;
  const candidates = [...findStutters(words, nextId), ...findRetakes(words, segments, nextId)].sort((a, b) => a.cut.start - b.cut.start);

  const counts = candidates.reduce((m, c) => ((m[c.type] = (m[c.type] || 0) + 1), m), {});
  const proposed = candidates.filter((c) => c.recommend === "cut").reduce((s, c) => s + (c.cut.end - c.cut.start), 0);

  const outDir = values["out-dir"] ? resolve(values["out-dir"]) : dirname(transcriptPath);
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "cut-candidates.json");
  writeFileSync(
    outPath,
    JSON.stringify(
      { source_transcript: transcriptPath, word_count: words.length, segment_count: segments.length, counts, proposed_cut_seconds: Number(proposed.toFixed(2)), candidates },
      null,
      2,
    ),
  );

  console.log(JSON.stringify({ candidates: candidates.length, counts, proposedCutSeconds: Number(proposed.toFixed(2)), output: outPath }));
}

try {
  main();
} catch (error) {
  console.error(`find-cut-candidates: ${error.message}`);
  process.exitCode = 1;
}
