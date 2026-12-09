#!/usr/bin/env node
// Finds pauses in a recording from its audio, not its transcript, and prints them as removal
// ranges for media-use's transcript-cut.mjs (--remove "a-b,c-d"). Parakeet stretches each word's
// end across the pause after it, so transcript gaps (--cut-silence) miss most real pauses.
//
// Usage: node silence-cuts.mjs <media> [--min 0.7] [--keep 0.25] [--noise=-35] [--json]

import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

// Sessions run this through ~/.claude/skills symlinks; a plain argv[1] comparison never matched there.
import { isMainModule } from '../../hyperframes/scripts/lib/main-module.mjs';

// The cutter's own guard: read the file as one local container, never as a playlist or list naming others.
import { selfContainedInput } from '../../media-use/scripts/lib/literal-media-input.mjs';

const USAGE = 'usage: silence-cuts.mjs <media> [--min 0.7] [--keep 0.25] [--noise=-35] [--json]';

export function parseSilences(ffmpegLog) {
  const silences = [];

  for (const line of ffmpegLog.split('\n')) {
    const start = line.match(/silence_start: (-?[\d.]+)/);
    if (start) silences.push({ start: Math.max(0, Number(start[1])), end: null });

    const end = line.match(/silence_end: ([\d.]+)/);
    if (end && silences.length > 0) silences.at(-1).end = Number(end[1]);
  }

  return silences;
}

export function cutRanges(silences, duration, { min, keep }) {
  const ranges = [];

  for (const silence of silences) {
    // ffmpeg leaves silence_end out when the file ends inside the silence.
    const end = silence.end ?? duration;
    if (end - silence.start < min) continue;

    // Lead-in and tail keep one breath of silence; a pause between words keeps one on each side.
    const cutStart = silence.start <= 0.01 ? 0 : silence.start + keep;
    const cutEnd = end >= duration - 0.01 ? duration : end - keep;
    if (cutEnd - cutStart > 0.05) ranges.push({ start: round(cutStart), end: round(cutEnd) });
  }

  return ranges;
}

const round = (seconds) => Math.round(seconds * 1000) / 1000;

function run(command, args, file) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.error) throw new Error(`${command} could not start for ${file}: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${command} failed on ${file}: ${result.stderr.trim().split('\n').at(-1)}`);

  return result;
}

function probeDuration(file) {
  const probe = run('ffprobe', ['-v', 'error', ...selfContainedInput(file), '-show_entries', 'format=duration', '-of', 'csv=p=0', file], file);
  const duration = Number(probe.stdout.trim());
  if (!Number.isFinite(duration) || duration <= 0) throw new Error(`ffprobe found no duration in ${file}`);

  return duration;
}

function detectSilences(file, { min, noise }) {
  const filter = `silencedetect=noise=${noise}dB:d=${min}`;
  const detect = run('ffmpeg', ['-hide_banner', '-nostats', ...selfContainedInput(file), '-i', file, '-af', filter, '-f', 'null', '-'], file);

  return parseSilences(detect.stderr);
}

function positiveNumber(name, value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw new Error(`--${name} must be a positive number, got ${value}`);
  return number;
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      min: { type: 'string', default: '0.7' },
      keep: { type: 'string', default: '0.25' },
      noise: { type: 'string', default: '-35' },
      json: { type: 'boolean', default: false },
    },
  });
  if (positionals.length !== 1) throw new Error(USAGE);

  const file = resolve(positionals[0]);
  const min = positiveNumber('min', values.min);
  const keep = positiveNumber('keep', values.keep);
  const noise = Number(values.noise);
  if (!Number.isFinite(noise) || noise >= 0) throw new Error(`--noise must be a negative dB level, got ${values.noise}`);
  if (keep * 2 >= min) throw new Error(`--keep ${keep} leaves nothing to cut from a ${min}s pause; keep it under half of --min`);

  const duration = probeDuration(file);
  const ranges = cutRanges(detectSilences(file, { min, noise }), duration, { min, keep });
  const removed = ranges.reduce((total, range) => total + range.end - range.start, 0);

  if (values.json) console.log(JSON.stringify({ file, duration, removedSeconds: round(removed), ranges }, null, 2));
  else console.log(ranges.map((range) => `${range.start}-${range.end}`).join(','));
}

if (isMainModule(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`silence-cuts: ${error.message}`);
    process.exitCode = 1;
  }
}
