import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { cutRanges, parseSilences } from './silence-cuts.mjs';

const FFMPEG_LOG = `
[silencedetect @ 0x1] silence_start: -0.0123
[silencedetect @ 0x1] silence_end: 0.840417 | silence_duration: 0.840417
[silencedetect @ 0x1] silence_start: 4.136708
[silencedetect @ 0x1] silence_end: 5.889792 | silence_duration: 1.753083
[silencedetect @ 0x1] silence_start: 11.439167
[silencedetect @ 0x1] silence_end: 11.864875 | silence_duration: 0.425708
[silencedetect @ 0x1] silence_start: 27.796333
`;

test('parseSilences pairs starts with ends and leaves an open silence at the end of the file', () => {
  assert.deepEqual(parseSilences(FFMPEG_LOG), [
    { start: 0, end: 0.840417 },
    { start: 4.136708, end: 5.889792 },
    { start: 11.439167, end: 11.864875 },
    { start: 27.796333, end: null },
  ]);
});

test('cutRanges keeps a breath around speech, trims the lead-in and tail, and skips short pauses', () => {
  const ranges = cutRanges(parseSilences(FFMPEG_LOG), 30.933, { min: 0.7, keep: 0.25 });

  assert.deepEqual(ranges, [
    { start: 0, end: 0.59 },
    { start: 4.387, end: 5.64 },
    { start: 28.046, end: 30.933 },
  ]);
});

test('it runs through a symlink, as sessions call it from ~/.claude/skills', () => {
  const dir = mkdtempSync(join(tmpdir(), 'silence-cuts-'));
  const link = join(dir, 'silence-cuts.mjs');
  symlinkSync(fileURLToPath(new URL('./silence-cuts.mjs', import.meta.url)), link);

  try {
    const run = spawnSync(process.execPath, [link], { encoding: 'utf8' });

    assert.equal(run.status, 1);
    assert.match(run.stderr, /usage: silence-cuts\.mjs/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
