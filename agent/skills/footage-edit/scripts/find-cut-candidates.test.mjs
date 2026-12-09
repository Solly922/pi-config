import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./find-cut-candidates.mjs', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'footage-edit-candidates-'));
after(() => rmSync(dir, { recursive: true, force: true }));

// HyperFrames' flat word array, timed the way Parakeet times words: no gaps between sentences.
function transcript(text) {
  return text.split(' ').map((word, index) => ({ id: `w${index}`, text: word, start: index * 0.4, end: index * 0.4 + 0.4 }));
}

function runFinder(content) {
  const file = join(dir, 'transcript.json');
  writeFileSync(file, content);

  return spawnSync(process.execPath, [SCRIPT, file, '--out-dir', dir], { encoding: 'utf8' });
}

function candidatesFor(text) {
  const run = runFinder(JSON.stringify(transcript(text)));
  assert.equal(run.status, 0, run.stderr);

  return JSON.parse(readFileSync(join(dir, 'cut-candidates.json'), 'utf8')).candidates;
}

test('an abandoned sentence repeated as the opening of the next one is a false start', () => {
  const [candidate, ...rest] = candidatesFor(
    'Here is my video. The first thing I do is. The first thing I do is cut every long pause.',
  );

  assert.equal(rest.length, 0);
  assert.equal(candidate.type, 'false_start');
  assert.equal(candidate.removes, 'The first thing I do is.');
  assert.deepEqual(candidate.cut, { start: 1.6, end: 4 });
});

test('a repeat with other speech in between never cuts that speech', () => {
  const candidates = candidatesFor('I can see. The camera battery is nearly empty. I can see all the mountains from here.');
  const batteryStart = 3 * 0.4;

  for (const candidate of candidates) assert.ok(candidate.cut.end <= batteryStart, JSON.stringify(candidate));
});

test('a doubled word is a stutter and a clean transcript has no candidates', () => {
  const [stutter] = candidatesFor('Then I I look for mistakes.');
  assert.equal(stutter.type, 'stutter');
  assert.equal(stutter.removes, 'I');

  assert.deepEqual(candidatesFor('Today I edit my own videos. Then I add captions.'), []);
});

test('without --out-dir the candidates land next to the transcript', () => {
  const own = mkdtempSync(join(dir, 'pass-'));
  writeFileSync(join(own, 'transcript.json'), JSON.stringify(transcript('Then I I look.')));

  const run = spawnSync(process.execPath, [SCRIPT, join(own, 'transcript.json')], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(JSON.parse(readFileSync(join(own, 'cut-candidates.json'), 'utf8')).candidates.length, 1);
});

test('malformed transcripts fail with the file and entry named', () => {
  const outOfOrder = runFinder(JSON.stringify([{ text: 'a', start: 2, end: 2.4 }, { text: 'b', start: 1, end: 1.2 }]));
  assert.equal(outOfOrder.status, 1);
  assert.match(outOfOrder.stderr, /transcript\.json: entry 1 has .*out-of-order times/);

  const empty = runFinder('null');
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /has no word array/);

  const nullStart = runFinder(JSON.stringify([{ text: 'a', start: null, end: 0.4 }]));
  assert.equal(nullStart.status, 1);
  assert.match(nullStart.stderr, /entry 0 has missing/);
});
