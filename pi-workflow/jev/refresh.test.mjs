import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { refresh } from './refresh.mjs';

function createFixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'jev-refresh-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, 'config.json');
  const source = JSON.stringify({
    timeoutMs: 1000,
    notes: ['Benchmarks use Artificial Analysis Intelligence Index v5.0.2. Keep this note.'],
    agents: [{ name: 'Explore', builtin: true, description: 'Explore' }],
    models: ['demo-1.2', 'demo-1'].map(name => ({
      id: 'openai-codex/' + name, tier: 'expert', strengths: [], weaknesses: [],
      thinking: { supported: ['medium', 'high'], default: 'medium' },
      routing: { preferWhen: ['ui'], avoidWhen: [] },
      benchmarks: { artificialAnalysis: { intelligenceIndex: 10, costPerTask: 1, minutesPerTask: 1 } },
      fast: true,
    })),
  }, null, 2).replace('"timeoutMs": 1000', '"timeoutMs":    1000') + '\n';
  writeFileSync(path, source, { mode: 0o600 });

  return { path, directory, source };
}

function variant(level, slug = 'demo-1-2') {
  return {
    id: slug + level, shortName: `Demo (${level})`,
    release: { slug, name: 'Demo' }, effort: { slug: level },
    intelligenceIndex: level === 'medium' ? 55.678 : 60,
    intelligenceIndexCostPerTask: { cost: { total: 1.204 } },
    intelligenceIndexTimePerTask: level === 'medium' ? null : 125,
  };
}

function page(rows, version = 'v5.0.2') {
  const flight = '7f:' + JSON.stringify(['$', {
    title: 'Announcing Artificial Analysis Intelligence Index v5.0.2',
    intelligenceIndexDescription: `Artificial Analysis Intelligence Index ${version} incorporates 9 evaluations`,
    initialModels: [null, '$f:props', variant('high', 'unrelated'), ...rows],
  }]) + '\n';

  const split = flight.indexOf('initialModels') + 3;
  return [flight.slice(0, split), flight.slice(split)].map(chunk =>
    `<script>self.__next_f.push([1,${JSON.stringify(chunk)}])</script>`).join('');
}

const medium = variant('medium');
const high = variant('high');
const secondPage = page([variant('medium', 'demo-1'), variant('high', 'demo-1')]);

function fetchPages(firstPage = page([high, medium])) {
  return url => {
    if (url === 'https://artificialanalysis.ai/models/releases/demo-1') return new Response(secondPage);

    assert.equal(url, 'https://artificialanalysis.ai/models/releases/demo-1-2');
    return new Response(firstPage);
  };
}

test('dry run and atomic refresh keep model decisions, spacing and missing times intact', async t => {
  const { path, source, directory } = createFixture(t);
  const fetcher = fetchPages();
  const report = await refresh(path, { fetcher });
  assert.match(report, /Dry run.*Would update/);
  assert.match(report, /demo-1.2 medium.*55\.7.*1\.20/);
  assert.equal(readFileSync(path, 'utf8'), source);

  chmodSync(path, 0o664);
  const before = statSync(path);
  await refresh(path, { fetcher, write: true });
  const updated = readFileSync(path, 'utf8');
  assert.notEqual(statSync(path).ino, before.ino);
  assert.equal(statSync(path).mode, before.mode);
  assert.deepEqual(readdirSync(directory), ['config.json']);

  const expected = `"artificialAnalysis": {
          "intelligenceIndex": 55.7, "costPerTask": 1.20,
          "byThinking": {
            "medium": { "intelligenceIndex": 55.7, "costPerTask": 1.20 },
            "high": { "intelligenceIndex": 60.0, "costPerTask": 1.20, "minutesPerTask": 2.1 }
          }
        }`;
  assert.equal(updated, source.replaceAll(/"artificialAnalysis": \{.*?\}/gs, expected));
  assert.match(await refresh(path, { fetcher, write: true }), /No changes/);
});

test('small measured costs and times stay positive after rounding', async t => {
  const { path } = createFixture(t);
  const quick = { ...medium, intelligenceIndexCostPerTask: { cost: { total: 0.004 } }, intelligenceIndexTimePerTask: 2 };
  await refresh(path, { fetcher: fetchPages(page([quick, high])), write: true });

  const { artificialAnalysis } = JSON.parse(readFileSync(path, 'utf8')).models[0].benchmarks;
  assert.equal(artificialAnalysis.costPerTask, 0.004);
  assert.ok(artificialAnalysis.minutesPerTask > 0);
});

test('an unscored release can stay unknown without a version but cannot import unversioned scores', async t => {
  const { path, source } = createFixture(t);
  const unknown = { intelligenceIndex: null, costPerTask: null };
  const config = JSON.parse(source);
  config.models[0].benchmarks.artificialAnalysis = { ...unknown, byThinking: { medium: unknown, high: unknown } };
  const unversioned = rows => fetchPages(page(rows).replace('intelligenceIndexDescription', 'absent'));
  const rows = [medium, high].map(({ id, shortName, release, effort }) =>
    ({ id, shortName, release, effort, intelligenceIndex: null }));

  await assert.rejects(refresh(path, { fetcher: unversioned(rows) }), /no version/);
  writeFileSync(path, JSON.stringify(config, null, 2));
  await assert.rejects(refresh(path, { fetcher: unversioned([medium, high]) }), /no version/);
  await refresh(path, { fetcher: unversioned(rows), write: true });

  const [first, second] = JSON.parse(readFileSync(path)).models;
  assert.deepEqual(first.benchmarks, config.models[0].benchmarks);
  assert.equal(second.benchmarks.artificialAnalysis.intelligenceIndex, 55.7);
});

test('a bad release or effort blocks the entire write', async t => {
  const { path, source } = createFixture(t);
  for (const [html, reason] of [
    ['<html>blocked</html>', /no version/],
    [page([high, medium], 'v5.0.20'), /found v5.0.20/],
    [page([high, variant('medium', 'demo-1')]), /Missing or ambiguous medium/],
    [page([medium, high, { ...high, id: 'another' }]), /ambiguous high/],
    [page([medium, { ...high, shortName: 'Demo (low)' }]), /Mismatched high/],
    [page([high, { ...medium, intelligenceIndex: null }]), /Invalid medium/],
    [page([high, { ...medium, intelligenceIndexCostPerTask: {} }]), /Invalid medium/],
    [page([high, { ...medium, intelligenceIndexTimePerTask: -1 }]), /Invalid medium/],
  ]) {
    await assert.rejects(refresh(path, { fetcher: fetchPages(html), write: true }), reason);
    assert.equal(readFileSync(path, 'utf8'), source);
  }
});

test('the refresh requires a pinned Index version and successful HTTP responses', async t => {
  const { path, source } = createFixture(t);
  const fetcher = () => new Response('', { status: 503 });
  await assert.rejects(refresh(path, { fetcher, write: true }), /openai-codex\/demo-1.2: HTTP 503/);
  assert.equal(readFileSync(path, 'utf8'), source);

  const unpinned = source.replace(' v5.0.2', '');
  writeFileSync(path, unpinned);
  await assert.rejects(refresh(path, { fetcher, write: true }), /version in config notes/);
  assert.equal(readFileSync(path, 'utf8'), unpinned);
});

test('router validation and concurrent edits prevent replacement', async t => {
  const { path, source, directory } = createFixture(t);
  const invalid = source.replace('1000', '10');
  writeFileSync(path, invalid);
  await assert.rejects(refresh(path, { fetcher: fetchPages(), write: true }), /timeoutMs/);
  assert.equal(readFileSync(path, 'utf8'), invalid);

  writeFileSync(path, source);
  const fetcher = url => {
    writeFileSync(path, source + '\n');
    return fetchPages()(url);
  };
  await assert.rejects(refresh(path, { fetcher, write: true }), /changed during refresh/);
  assert.equal(readFileSync(path, 'utf8'), source + '\n');
  assert.deepEqual(readdirSync(directory), ['config.json']);
});
