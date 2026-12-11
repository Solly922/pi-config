import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { CLAUDE_HOME, CODEX_HOME, WORKFLOW_DIR } from '../sync/context.mjs';

const sources = [
  'agent/APPEND_SYSTEM.md', 'agent/agents/*.md', 'agent/jev-router/config.json',
  'agent/{models,settings,hermes-memory-config,subagents}.json',
  'agent/extensions/*.{json,ts,js}', 'agent/extensions/*/*.{json,ts,js}', 'agent/skills/*/SKILL.md',
  'pi-openai-fast-mode/config.json',
  'pi-workflow/README.md', 'pi-workflow/rules/*.md', 'pi-workflow/sync/agents.mjs',
];

function modelPattern(id) {
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(id)) throw new Error(`Expected a bare model ID, got ${JSON.stringify(id)}`);

  // Routing notes use display names such as "GPT-6.3 Astra" and "Claude Opus 5.5".
  const name = id.replace(/[.-]/g, (separator, i) => {
    if (separator === '.') return '[.]';
    return /\d/.test(id[i - 1]) && /\d/.test(id[i + 1]) ? '[-.]' : '[- ]';
  });

  return new RegExp(`(?<![\\w-])${name}(?![\\w-]|\\.\\d)`, 'i');
}

export function staleReferences(ids, repo, claudeHome, codexHome) {
  const patterns = ids.map(modelPattern);
  const paths = [
    ...globSync(sources, { cwd: repo }).map(file => join(repo, file)),
    ...globSync(['CLAUDE.md', 'settings.json', 'agents/*.md'], { cwd: claudeHome }).map(file => join(claudeHome, file)),
    ...globSync(['AGENTS.md', 'config.toml', 'agents/*.toml'], { cwd: codexHome }).map(file => join(codexHome, file)),
  ];
  const matches = [];

  for (const path of paths) {
    const lines = readFileSync(path, 'utf8').split('\n');
    const codexConfig = path === join(codexHome, 'config.toml');

    for (const [index, line] of lines.entries()) {
      // Skip profile overrides and historical IDs in [notice.model_migrations].
      if (codexConfig && /^\s*\[/.test(line)) break;
      const text = codexConfig ? line.match(/^\s*(?:model|"model"|'model')\s*=\s*(["'])(.*?)\1/)?.[2] : line;
      if (text && patterns.some(pattern => pattern.test(text))) matches.push(`${path}:${index + 1}`);
    }
  }

  return matches;
}

if (import.meta.main) {
  const { positionals } = parseArgs({ options: { root: { type: 'string' } }, allowPositionals: true });
  if (!positionals.length) throw new Error('Usage: node check-migration.mjs [--root HOME] RETIRED_MODEL_ID ...');

  const matches = staleReferences(positionals, join(WORKFLOW_DIR, '..'), CLAUDE_HOME, CODEX_HOME);
  if (matches.length) {
    console.error(`Retired model references (read-only check):\n${matches.join('\n')}`);
    process.exitCode = 1;
  } else {
    console.log(`No remaining references to ${positionals.join(', ')}.`);
  }
}
