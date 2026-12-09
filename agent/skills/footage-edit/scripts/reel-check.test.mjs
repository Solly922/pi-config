import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const FILTER = fileURLToPath(new URL('./reel-check.jq', import.meta.url));

const video = (id, absStart, absEnd) => ({ id, kind: 'video', trackIndex: 0, absStart, absEnd });
const caption = (id, absStart, absEnd) => ({ id, kind: 'div', trackIndex: 1, absStart, absEnd });

// `duration` is #root's data-duration; by default it matches the last moment.
function check(videos, graphics = [], audio = [], duration = Math.max(0, ...videos.map((row) => row.absEnd))) {
  const timeline = { timeline: { duration, tracks: [{ kind: 'video', rows: videos }, { kind: 'graphics', rows: graphics }, { kind: 'audio', rows: audio }] } };
  const run = spawnSync('jq', ['-f', FILTER], { input: JSON.stringify(timeline), encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);

  return JSON.parse(run.stdout);
}

test('a clean chain is ok and ends at the last moment, not the last caption', () => {
  const report = check([video('m-a', 0, 3.9), video('m-b', 3.9, 6.4000001)], [caption('m-b-cap', 4.2, 6.1)]);

  assert.equal(report.ok, true);
  assert.equal(report.end, 6.4000001);
  assert.deepEqual(report.order, ['m-a 0-3.9', 'm-b 3.9-6.4000001']);
});

test('a misspelled reference that resolves to 0 shows as a gap', () => {
  const report = check([video('m-a', 0, 3), video('m-b', 0, 2.5), video('m-c', 2.5, 5)]);

  assert.equal(report.ok, false);
  assert.deepEqual(report.gaps, ['m-a ends 3, m-b starts 0']);
});

test('a reel whose first moment starts late opens on black', () => {
  const report = check([video('m-a', 2, 5), video('m-b', 5, 7)]);

  assert.deepEqual(report.gaps, ['m-a starts at 2, not 0']);
});

test('a caption left behind by a reorder, or orphaned, is flagged', () => {
  const report = check(
    [video('m-a', 0, 3), video('m-b', 3, 6)],
    [caption('m-b-cap', 0.3, 2.8), caption('m-gone-cap', 0, 2)],
  );

  assert.equal(report.ok, false);
  assert.match(report.captions[0], /m-b-cap 0.3-2.8 is outside m-b 3-6/);
  assert.match(report.captions[1], /a missing moment/);
});

test('a #root duration the edit left stale is flagged', () => {
  const report = check([video('m-a', 0, 3), video('m-b', 3, 6)], [], [], 5);

  assert.equal(report.ok, false);
  assert.deepEqual(report.root, ['#root lasts 5, the reel ends 6']);
});

test('B-roll on another lane is not a moment, and any audio bed must end with the reel', () => {
  const broll = { ...video('b-roll', 1, 2), trackIndex: 2 };
  const bed = { id: 'bed', kind: 'audio', absStart: 0, absEnd: 8 };
  const report = check([video('m-music-tent', 0, 3), broll], [], [bed]);

  assert.deepEqual(report.gaps, []);
  assert.deepEqual(report.music, ['bed ends 8, the reel ends 3']);
});
