import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { subtitleClips } from './subtitles.mjs';

const SCRIPT = fileURLToPath(new URL('./subtitles.mjs', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'subtitles-'));
after(() => rmSync(dir, { recursive: true, force: true }));

const word = (text, start, end) => ({ text, start, end });
const parse = (clip) => ({
  text: clip.match(/<span>(.*)<\/span>/)[1],
  start: Number(clip.match(/data-start="([^"]+)"/)[1]),
  duration: Number(clip.match(/data-duration="([^"]+)"/)[1]),
});

test('phrases break at punctuation and the word limit, and never overlap the next phrase', () => {
  const clips = subtitleClips(
    [word('Hello', 0, 0.3), word('there.', 0.3, 2.9), word('This', 3, 3.2), word('is', 3.2, 3.3), word('fine', 3.3, 3.6)],
    { maxWords: 2 },
  );

  assert.deepEqual(clips, [
    '<div id="sub-0" class="clip sub" data-start="0" data-duration="1.5" data-track-index="1"><span>Hello there.</span></div>',
    '<div id="sub-1" class="clip sub" data-start="3" data-duration="0.3" data-track-index="1"><span>This is</span></div>',
    '<div id="sub-2" class="clip sub" data-start="3.3" data-duration="0.4" data-track-index="1"><span>fine</span></div>',
  ]);
});

test('a full phrase takes one more word when that word ends it, so it never stands alone', () => {
  const texts = subtitleClips(
    [word('standing', 0, 0.3), word('shot', 0.3, 0.5), word('put,', 0.5, 0.8), word('then', 0.8, 1)],
    { maxWords: 2 },
  ).map((clip) => parse(clip).text);

  assert.deepEqual(texts, ['standing shot put,', 'then']);
});

test('a word stretched over a long pause neither holds its subtitle nor pulls in the next word early', () => {
  const [first, second] = subtitleClips([word('Well', 0, 7.99), word('anyway', 8, 8.4)]).map(parse);

  assert.deepEqual(first, { text: 'Well', start: 0, duration: 1.2 });
  assert.deepEqual(second, { text: 'anyway', start: 8, duration: 0.4 });
});

test('phrases sharing a start show as one, and rounded clips never overlap or run zero-length', () => {
  const merged = subtitleClips([word('Go.', 1, 1), word('Now.', 1, 1.3)]).map(parse);
  assert.deepEqual(merged, [{ text: 'Go. Now.', start: 1, duration: 0.4 }]);

  const clips = subtitleClips([word('a.', 0.0004, 0.2), word('b.', 0.3006, 0.5), word('c.', 0.6004, 0.9)]).map(parse);
  for (const [index, clip] of clips.entries()) {
    assert.ok(clip.duration > 0, JSON.stringify(clip));
    if (clips[index + 1]) assert.ok(round3(clip.start + clip.duration) <= clips[index + 1].start, JSON.stringify(clips));
  }
});

test('words are escaped and the cutter end marker is not a subtitle', () => {
  const [clip, ...rest] = subtitleClips([word('<b>&', 0, 0.5), word(' [end] ', 9, 9)]);

  assert.equal(rest.length, 0);
  assert.match(clip, /<span>&lt;b&gt;&amp;<\/span>/);
});

test('a transcript with missing or out-of-order times fails with the file and word named', () => {
  const file = join(dir, 'bad.json');

  for (const words of [[{ text: 'a', start: null, end: 1 }], [word('a', 2, 2.2), word('b', 1, 1.2)]]) {
    writeFileSync(file, JSON.stringify(words));
    const run = spawnSync(process.execPath, [SCRIPT, file], { encoding: 'utf8' });

    assert.equal(run.status, 1);
    assert.match(run.stderr, /bad\.json: word \d has no text, or missing, reversed or out-of-order times/);
  }
});

function round3(seconds) {
  return Math.round(seconds * 1000) / 1000;
}
