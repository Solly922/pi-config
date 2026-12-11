import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { staleReferences } from './check-migration.mjs';

function createHome(t) {
  const root = mkdtempSync(join(tmpdir(), 'jev-migration-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test('migration checks source and native routing files without reading session history', t => {
  const root = createHome(t);
  const files = {
    'agent/jev-router/config.json': '"Prefer GPT-2.5 Demo"',
    'agent/models.json': '"gpt-2.5-demo"',
    'agent/agents/architect.md': 'model: openai-codex/gpt-2.5-demo',
    'agent/skills/council/SKILL.md': '| GPT-2.5 Demo |',
    'agent/extensions/example/index.ts': "const model = 'gpt-2.5-demo';",
    'pi-workflow/rules/model-routing.md': 'Claude Demo 5.5',
    '.codex/AGENTS.md': 'gpt-2.5-demo',
    '.codex/agents/architect.toml': 'model = "gpt-2.5-demo"',
    '.claude/agents/architect.md': 'model: claude-demo-5-5',
    '.claude/CLAUDE.md': 'gpt-2.5-demo',
  };

  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), '\n' + text);
  }

  writeFileSync(join(root, 'agent/settings.json'), '"gpt-2.5-demo-mini gpt-2X5-demo gpt-2.5-demo2"');
  writeFileSync(join(root, '.codex/history.jsonl'), 'gpt-2.5-demo');

  const matches = staleReferences(['gpt-2.5-demo', 'claude-demo-5-5'], root, join(root, '.claude'), join(root, '.codex'));
  assert.deepEqual(matches.sort(), Object.keys(files).map(file => join(root, file) + ':2').sort());
});

test('the CLI flags a stale native default without editing it or exposing other settings', t => {
  const root = createHome(t);
  const file = join(root, '.codex/config.toml');
  mkdirSync(dirname(file));
  const run = (...args) => spawnSync(process.execPath, [
    new URL('./check-migration.mjs', import.meta.url).pathname, ...args, 'gpt-2.5-demo',
  ], { encoding: 'utf8' });

  const source = "# private\nmodel = 'gpt-2.5-demo' # private\n[notice.model_migrations]\n'gpt-2.5-demo' = 'current'\n";
  writeFileSync(file, source);
  const stale = run('--root', root);
  assert.equal(stale.status, 1);
  assert.equal(stale.stderr.trim().split('\n').at(-1), file + ':2');
  assert.doesNotMatch(stale.stderr, /private/);
  assert.equal(run(`--root=${root}`).stderr, stale.stderr);
  assert.equal(readFileSync(file, 'utf8'), source);

  writeFileSync(file, source.replace("'gpt-2.5-demo' # private", '"current" # was gpt-2.5-demo'));
  const clean = run('--root', root);
  assert.equal(clean.status, 0, clean.stderr);
});
