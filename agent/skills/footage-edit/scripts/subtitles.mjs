#!/usr/bin/env node
// Turns a word transcript into plain subtitles: one timed HyperFrames clip per short phrase, no animation,
// since a clip only shows during its own data-start/data-duration window. SKILL.md step 7 has the CSS.
//
// Usage: node subtitles.mjs <transcript.json> [--max-words 5] [--lane 1] > subtitles.html
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { isMainModule } from '../../hyperframes/scripts/lib/main-module.mjs';

const USAGE = 'usage: subtitles.mjs <transcript.json> [--max-words 5] [--lane 1]';
const MIN_SECONDS = 0.4;
// Parakeet stretches a word's end across the pause after it, so a phrase holds at most this long past
// its last word's start, and a longer gap between word starts means a pause began a new phrase.
const MAX_WORD_HOLD = 1.2;
const PAUSE_BETWEEN_STARTS = 1.5;

const escapeHtml = (text) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const round = (seconds) => Math.round(seconds * 1000) / 1000;
const endsPhrase = (word) => /[.!?,;:]$/.test(word?.text ?? '');

function readWords(path) {
  let transcript;

  try {
    transcript = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`cannot read transcript ${path}: ${error.message}`);
  }

  const entries = Array.isArray(transcript) ? transcript : transcript?.words;
  if (!Array.isArray(entries)) throw new Error(`${path} has no word array; expected [...] or { "words": [...] }`);

  const words = entries.filter((entry) => entry?.type === undefined || entry.type === 'word');
  let previousStart = 0;
  for (const [index, word] of words.entries()) {
    const valid =
      typeof word.text === 'string' && Number.isFinite(word.start) && Number.isFinite(word.end) && word.start >= previousStart && word.end >= word.start;
    if (!valid) throw new Error(`${path}: word ${index} has no text, or missing, reversed or out-of-order times: ${JSON.stringify(word)}`);
    previousStart = word.start;
  }

  return words;
}

function groupWords(words, maxWords) {
  const spoken = words.filter((word) => word.text.trim() !== '' && word.text.trim() !== '[end]');
  const groups = [];
  let current = [];

  for (const [index, word] of spoken.entries()) {
    if (current.length && word.start - current.at(-1).start > PAUSE_BETWEEN_STARTS) {
      groups.push(current);
      current = [];
    }

    current.push(word);

    // A full phrase still takes the next word when that word ends it, so "shot put," never leaves "put," alone.
    const full = current.length > maxWords || (current.length === maxWords && !endsPhrase(spoken[index + 1]));
    if (full || endsPhrase(word)) {
      groups.push(current);
      current = [];
    }
  }

  if (current.length) groups.push(current);
  return groups;
}

export function subtitleClips(words, { maxWords = 5, lane = 1 } = {}) {
  const groups = [];
  for (const group of groupWords(words, maxWords)) {
    const previous = groups.at(-1);

    // Phrases that round to the same start would get a zero-length clip, so they show as one.
    if (previous && round(group[0].start) <= round(previous[0].start)) previous.push(...group);
    else groups.push(group);
  }

  return groups.map((group, index) => {
    const start = round(group[0].start);
    const last = group.at(-1);
    const spokenEnd = Math.min(last.end, last.start + MAX_WORD_HOLD);
    const nextStart = groups[index + 1] ? round(groups[index + 1][0].start) : Infinity;
    const end = Math.min(round(Math.max(spokenEnd, start + MIN_SECONDS)), nextStart);
    const text = escapeHtml(group.map((word) => word.text.trim()).join(' '));

    return `<div id="sub-${index}" class="clip sub" data-start="${start}" data-duration="${round(end - start)}" data-track-index="${lane}"><span>${text}</span></div>`;
  });
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { 'max-words': { type: 'string', default: '5' }, lane: { type: 'string', default: '1' } },
  });
  if (positionals.length !== 1) throw new Error(USAGE);

  const maxWords = Number(values['max-words']);
  const lane = Number(values.lane);
  if (!Number.isInteger(maxWords) || maxWords < 1) throw new Error(`--max-words must be a whole number of 1 or more, got ${values['max-words']}`);
  if (!Number.isInteger(lane) || lane < 0) throw new Error(`--lane must be a whole number of 0 or more, got ${values.lane}`);

  console.log(subtitleClips(readWords(positionals[0]), { maxWords, lane }).join('\n'));
}

if (isMainModule(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`subtitles: ${error.message}`);
    process.exitCode = 1;
  }
}
