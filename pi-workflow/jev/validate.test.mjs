import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { validateJev } from './validate.mjs';

const config = JSON.parse(readFileSync(new URL('../../agent/jev-router/config.json', import.meta.url), 'utf8'));

test('the installed Jev router gets the correct metrics for each effort', () => validateJev(config));

test('validation rejects an unreadable file-backed agent even if it is not the first agent', async () => {
  const changed = structuredClone(config);
  changed.agents.push({ name: 'missing', definition: '../agents/missing.md' });
  await assert.rejects(validateJev(changed), /missing\.md/);
});

test('a missing effort or stale model-wide benchmark fails validation', async () => {
  const changed = structuredClone(config);
  const { thinking, benchmarks } = changed.models[0];
  benchmarks.artificialAnalysis.intelligenceIndex = 999;
  await assert.rejects(validateJev(changed), /differ from the default effort/);

  delete benchmarks.artificialAnalysis.byThinking[thinking.default];
  await assert.rejects(validateJev(changed), /mismatched benchmark levels/);
});
