import { randomUUID } from 'node:crypto';
import { chmodSync, lstatSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';

import { validateJev } from './validate.mjs';

function releaseVariants(html, version) {
  const chunks = html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g);
  const flight = Array.from(chunks, match => JSON.parse(match[1])).join('');

  // The same page links to announcements for older Index versions.
  const descriptions = flight.matchAll(/"intelligenceIndexDescription":\s*"Artificial Analysis Intelligence Index (v[\d.]+)(?=\s|")/g);
  const versions = new Set(Array.from(descriptions, match => match[1]));
  if (versions.size && (versions.size !== 1 || !versions.has(version))) {
    throw new Error(`Expected Intelligence Index ${version}, found ${[...versions].join(', ')}`);
  }

  const variants = [];

  for (const line of flight.split('\n')) {
    if (!line.includes('"initialModels"')) continue;

    // Flight records have a hexadecimal ID followed by a JSON value.
    JSON.parse(line.replace(/^[\da-f]+:/i, ''), (key, value) => {
      if (key === 'initialModels' && Array.isArray(value)) variants.push(...value);
      return value;
    });
  }

  return { variants, versioned: versions.has(version) };
}

function rounded(value, decimals) {
  const result = value.toFixed(decimals);
  return value > 0 && Number(result) === 0 ? value.toPrecision(2) : result;
}

function metrics({ variants, versioned }, slug, level, current) {
  const matches = variants.filter(v => v?.release?.slug === slug && v.effort?.slug === level);
  const [variant] = matches;

  // AA omits the Index description for unscored releases. Keep only confirmed unknowns.
  const unscored = variant?.intelligenceIndex === null && variant.intelligenceIndexCostPerTask == null &&
    variant.intelligenceIndexTimePerTask == null && current?.intelligenceIndex === null &&
    current.costPerTask === null && current.minutesPerTask == null;
  if (!versioned && !unscored) throw new Error('Expected Intelligence Index description, found no version');

  if (typeof variant?.id !== 'string' || !variant.id || matches.some(v => !isDeepStrictEqual(v, variant))) {
    throw new Error(`Missing or ambiguous ${level} variant`);
  }

  if (!variant.release.name || variant.shortName !== `${variant.release.name} (${level})`) {
    throw new Error(`Mismatched ${level} variant name`);
  }

  if (unscored) return '"intelligenceIndex": null, "costPerTask": null';

  const { intelligenceIndex, intelligenceIndexTimePerTask: seconds } = variant;
  const cost = variant.intelligenceIndexCostPerTask?.cost?.total;
  if (!Number.isFinite(intelligenceIndex) || intelligenceIndex < 0 || intelligenceIndex > 100 ||
      !Number.isFinite(cost) || cost < 0 || (seconds != null && (!Number.isFinite(seconds) || seconds <= 0))) {
    throw new Error(`Invalid ${level} Index, cost or time`);
  }

  let row = `"intelligenceIndex": ${rounded(intelligenceIndex, 1)}, "costPerTask": ${rounded(cost, 2)}`;
  if (seconds != null) row += `, "minutesPerTask": ${rounded(seconds / 60, 1)}`;

  return row;
}

async function fetchRows({ id, thinking, benchmarks }, version, fetcher) {
  if (!/^[^/\s]+\/[a-z0-9.-]+$/.test(id)) throw new Error(`Invalid model ID ${id}`);
  const slug = id.split('/')[1].replaceAll('.', '-');

  try {
    const response = await fetcher(`https://artificialanalysis.ai/models/releases/${slug}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const release = releaseVariants(await response.text(), version);
    const current = benchmarks.artificialAnalysis.byThinking;

    return Object.fromEntries(thinking.supported.map(level => [level, metrics(release, slug, level, current?.[level])]));
  } catch (error) {
    throw new Error(`${id}: ${error.message}`, { cause: error });
  }
}

function replaceBlocks(source, config, rows) {
  let index = 0;
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const updated = source.replace(/^([ \t]*)"artificialAnalysis": (\{.*?^\1\})/gms, (original, indent, block) => {
    const model = config.models[index];
    const levels = rows[index++];
    if (!model || !isDeepStrictEqual(JSON.parse(block), model.benchmarks.artificialAnalysis)) {
      throw new Error('Unexpected artificialAnalysis block');
    }

    const entries = Object.entries(levels).map(([level, row]) => `    ${JSON.stringify(level)}: { ${row} }`);
    const formatted = [
      '{', `  ${levels[model.thinking.default]},`, '  "byThinking": {',
      entries.join(',' + newline + indent), '  }', '}',
    ].join(newline + indent);

    return isDeepStrictEqual(JSON.parse(formatted), model.benchmarks.artificialAnalysis)
      ? original : `${indent}"artificialAnalysis": ${formatted}`;
  });
  if (index !== config.models.length) throw new Error('Expected one artificialAnalysis block per model');

  return updated;
}

function writeConfig(path, source, updated) {
  const file = lstatSync(path);
  if (!file.isFile()) throw new Error(`Expected a regular file at ${path}`);

  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, updated, { flag: 'wx', mode: 0o600, flush: true });
    chmodSync(temporary, file.mode & 0o777);

    if (readFileSync(path, 'utf8') !== source) throw new Error('Config changed during refresh. Retry.');

    renameSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
}

export async function refresh(path, { write = false, fetcher = fetch } = {}) {
  const source = readFileSync(path, 'utf8');
  const config = JSON.parse(source);
  const versions = (config.notes ?? []).join('\n').matchAll(/Artificial Analysis Intelligence Index (v\d+(?:\.\d+)*)(?=\.?(?:\s|$))/g);
  const [match, duplicate] = versions;
  if (!match || duplicate) throw new Error('Expected one Artificial Analysis Intelligence Index version in config notes');

  const version = match[1];
  const rows = await Promise.all(config.models.map(model => fetchRows(model, version, fetcher)));
  const updated = replaceBlocks(source, config, rows);
  await validateJev(JSON.parse(updated));

  if (write && updated !== source) writeConfig(path, source, updated);

  const status = updated === source ? 'No changes' : write ? 'Updated' : 'Would update';
  const lines = config.models.flatMap(({ id }, i) =>
    Object.entries(rows[i]).map(([level, row]) => `${id} ${level}  { ${row} }`));

  return [`${write ? '' : 'Dry run. '}${status}. Intelligence Index ${version}`, ...lines].join('\n');
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { write: { type: 'boolean' } } });
    console.log(await refresh(fileURLToPath(new URL('../../agent/jev-router/config.json', import.meta.url)), values));
  } catch (error) {
    console.error(`Jev benchmark refresh failed: ${error.message}`);
    process.exitCode = 1;
  }
}
