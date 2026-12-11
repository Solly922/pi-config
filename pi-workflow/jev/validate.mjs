import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

import { route, validateConfig } from '../../agent/git/github.com/Solly922/pi-jev-router/router.ts';
import { parseAgent } from '../sync/agents.mjs';

function readCheckout(file) {
  return readFileSync(join(import.meta.dirname, '../..', file), 'utf8');
}

export async function validateJev(config, read = readCheckout) {
  const { models } = validateConfig(config);
  const agents = config.agents.map(entry => {
    if (entry.builtin) return entry;

    const file = posix.join('agent/jev-router', entry.definition);
    assert.equal(posix.dirname(file), 'agent/agents', `Unexpected definition for ${entry.name}: ${file}`);

    const { fields, name } = parseAgent(file, read(file));
    assert.equal(fields.name || name, entry.name, `Wrong agent in ${file}`);
    assert.ok(fields.enabled !== false && fields.description.trim(), `Disabled or undescribed agent in ${file}`);
    return { name: entry.name, description: fields.description };
  });
  const expected = new Map();

  for (const { id, thinking, benchmarks } of models) {
    const { byThinking, ...wide } = benchmarks.artificialAnalysis;
    assert.deepEqual(Object.keys(byThinking ?? {}).sort(), [...thinking.supported].sort(), `${id} has mismatched benchmark levels`);
    assert.deepEqual(wide, byThinking[thinking.default], `${id} benchmarks differ from the default effort`);

    for (const level of thinking.supported) expected.set(`${id} ${level}`, byThinking[level]);
  }

  // Capture the actual router request offline. A single possible execution skips inference.
  if (expected.size === 1) return;

  const agent = agents[0].name;
  const task = { agent, prompt: 'Check benchmarks', description: 'Check benchmarks' };
  let criteria;
  await route(config, task, agents, undefined, async (_, init) => {
    criteria = JSON.parse(init.body).questions.execution.criteria;
    return Response.json({ answers: { execution: { type: 'choice', choice: 'option_0' } } });
  }, 'offline');

  for (const [key, option] of Object.entries(criteria)) {
    if (key === 'none') continue;

    const name = `${option.id} ${option.selectedThinking}`;
    assert.ok(!('usage' in option || 'fast' in option), `${name} exposes local settings`);
    assert.deepEqual(option.benchmarks.artificialAnalysis, expected.get(name), `${name} has incorrect benchmarks`);
    expected.delete(name);
  }

  assert.equal(expected.size, 0, `Missing Jev candidates: ${[...expected.keys()].join(', ')}`);
}

if (import.meta.main) {
  try {
    const tip = process.argv[2];
    const read = tip
      ? file => execFileSync('git', ['show', '--end-of-options', `${tip}:${file}`], { encoding: 'utf8', stdio: 'pipe' })
      : readCheckout;
    await validateJev(JSON.parse(read('agent/jev-router/config.json')), read);
  } catch (error) {
    console.error(`Jev config validation failed: ${error.message}`);
    process.exitCode = 1;
  }
}
