#!/usr/bin/env node
// compare.mjs — run both implementations and emit one markdown report.
//
//   node bench/compare.mjs [iterations]
//
// The original is measured through bench/bench_original.mjs; the Rattle build is
// measured through `buddy bench` (the same corpus and rules, in-process). If the
// Rattle binary is missing the report says so instead of inventing numbers.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const iterations = Number(process.argv[2] || 2000);
const rattleBin = process.env.BUDDY_RATTLE_BIN || path.join(root, 'build', 'buddy');
const repo = [
  process.env.BUDDY_ORIG,
  path.resolve(root, 'original'),
  path.resolve(root, '..', 'buddy-original'),
].filter(Boolean).find((candidate) => fs.existsSync(path.join(candidate, 'src', 'index.js')));

function run(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { status: result.status, stdout: result.stdout || '', stderr: result.stderr || '' };
}

function parseJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

// Timing on a shared machine is noisy, so every in-process benchmark runs
// REPEATS times and each metric keeps its best sample: the least-contaminated
// estimate of what the code costs.
const REPEATS = Number(process.env.BENCH_REPEATS || 3);
const TIMED_KEYS = [
  'protocol_ms', 'policy_ms', 'glob_ms', 'diff_ms', 'edit_ms', 'fs_ms', 'shell_ms',
  'plan_ms', 'tokens_ms',
];

function bestOf(reports, keys) {
  const merged = { ...reports[0] };
  for (const key of keys) {
    const values = reports.map((r) => r[key]).filter((v) => typeof v === 'number');
    if (values.length) merged[key] = Math.min(...values);
  }
  return merged;
}

const nodeRuns = [];
for (let i = 0; i < REPEATS; i++) {
  const node = run(process.execPath, [path.join(here, 'bench_original.mjs'), String(iterations)]);
  const report = parseJson(node.stdout);
  if (!report) {
    console.error('original benchmark failed:\n', node.stderr.slice(0, 2000));
    process.exit(1);
  }
  nodeRuns.push(report);
}
const nodeReport = bestOf(nodeRuns, TIMED_KEYS);

const peakScript = path.join(here, 'peak_rss.py');

function measure(extra, binary, args) {
  const result = spawnSync('python3', [peakScript, ...extra, '--', binary, ...args], { encoding: 'utf8' });
  const report = parseJson(result.stdout || '');
  if (!report) {
    console.error(`measurement failed for ${binary}:\n`, (result.stderr || '').slice(0, 500));
    return null;
  }
  return report;
}

function measureStartup(binary, args) {
  return measure(['--runs', '7'], binary, args);
}

function measureRss(binary, args) {
  return measure(['--rss'], binary, args);
}

const nodeStartup = measureStartup(process.execPath, [path.join(repo, 'src/index.js'), '--version']);
if (nodeStartup) {
  nodeReport.startup_ms_median = nodeStartup.startup_ms_median;
  nodeReport.startup_ms_min = nodeStartup.startup_ms_min;
  nodeReport.startup_ms_max = nodeStartup.startup_ms_max;
}
const nodeRss = measureRss(process.execPath, [path.join(here, 'bench_original.mjs'), '200']);
if (nodeRss) nodeReport.peak_rss_kb = nodeRss.peak_rss_kb;

let rattleReport = null;
if (fs.existsSync(rattleBin)) {
  const rattleRuns = [];
  for (let i = 0; i < REPEATS; i++) {
    const report = parseJson(run(rattleBin, ['bench', String(iterations)]).stdout);
    if (report) rattleRuns.push(report);
  }
  rattleReport = rattleRuns.length ? bestOf(rattleRuns, TIMED_KEYS) : null;
  if (!rattleReport) {
    console.error('rattle benchmark failed');
  } else {
    const startup = measureStartup(rattleBin, ['--version']);
    if (startup) {
      rattleReport.startup_ms_median = startup.startup_ms_median;
      rattleReport.startup_ms_min = startup.startup_ms_min;
      rattleReport.startup_ms_max = startup.startup_ms_max;
    }
    const rss = measureRss(rattleBin, ['bench', '200']);
    if (rss) rattleReport.peak_rss_kb = rss.peak_rss_kb;
  }
} else {
  console.error(`rattle binary not found at ${rattleBin}`);
}

const rows = [
  ['protocol parse', 'protocol_ms'],
  ['policy decide', 'policy_ms'],
  ['glob match', 'glob_ms'],
  ['diff parse+apply', 'diff_ms'],
  ['edit tool (read+write)', 'edit_ms'],
  ['file write+read', 'fs_ms'],
  ['shell spawn', 'shell_ms'],
  ['startup (median)', 'startup_ms_median'],
];

function cell(value) {
  return value === undefined || value === null ? '—' : String(value);
}

let markdown = '';
markdown += '# Benchmark report\n\n';
markdown += `Generated ${new Date().toISOString()} on ${process.platform}/${process.arch}, `;
markdown += `${(await import('node:os')).cpus().length} vCPU, `;
markdown += `${Math.round((await import('node:os')).totalmem() / 1024 / 1024)} MiB RAM.\n\n`;
markdown += `Iterations per benchmark: ${iterations}. Node: ${nodeReport.node}. `;
markdown += `Each timed metric is the best of ${REPEATS} runs. `;
const load = (await import('node:os')).loadavg().map((v) => v.toFixed(2)).join(' ');
markdown += `Load average at measurement: ${load}.\n\n`;
markdown += 'Both columns ran under the same load, in the same minute, on the same\n';
markdown += 'machine, so the ratio is meaningful even where the absolute numbers are\n';
markdown += 'not: a busy host inflates both sides, and process-spawning benchmarks\n';
markdown += '(`shell spawn`, `startup`) suffer most.\n\n';
markdown += '| measurement | original (Node) ms | rattle ms | ratio (rattle/node) |\n';
markdown += '|---|---|---|---|\n';
for (const [label, key] of rows) {
  const a = nodeReport[key];
  const b = rattleReport ? rattleReport[key] : undefined;
  const ratio = a && b ? (b / a).toFixed(2) : '—';
  markdown += `| ${label} | ${cell(a)} | ${cell(b)} | ${ratio} |\n`;
}
markdown += `| peak RSS (bench run) | ${nodeReport.peak_rss_kb} kB | ${rattleReport ? cell(rattleReport.peak_rss_kb) : '—'} | — |\n`;
markdown += '\n';

markdown += 'Ratio below 1 means the Rattle implementation is faster.\n\n';

markdown += '## How each number is produced\n\n';
markdown += 'Both sides run the same workloads, in-process, with no shell in between:\n\n';
markdown += '| measurement | original | rattle |\n|---|---|---|\n';
markdown += '| protocol parse | `extractJson` over a 6-item corpus x iterations | `protocol::extract_json` over the same corpus |\n';
markdown += '| policy decide | `evaluatePermission` twice per iteration | `Policy::decide` twice per iteration |\n';
markdown += '| glob match | `globMatch("docs/**", "docs/a/b.md")` | `policy::glob_match` on the same pair |\n';
markdown += '| diff parse+apply | `parseUnifiedDiff` + `renderDiffDigest` on a fixed 10-line patch | `parse_hunks` + `apply_hunks` on the same patch |\n';
markdown += '| edit tool | `LocalScope.replace` on an 80-line file, alternating find/replace | `fs_replace` through the dispatcher, same file and alternation |\n';
markdown += '| file write+read | 300 files of 256 bytes | the same 300 files |\n';
markdown += '| shell spawn | 3 x `git status` in a throwaway `git init` repo | the same |\n';
markdown += '| startup | 7 x `node src/index.js --version`, median | 7 x `buddy --version`, median |\n';
markdown += '| peak RSS | `VmHWM` of `bench_original.mjs 200` | `VmHWM` of `buddy bench 200` |\n\n';

markdown += 'The protocol corpus ends with a prose reply that must fail cleanly; a\n';
markdown += 'clean failure counts as a pass on both sides, so `protocol_ok` means the\n';
markdown += 'same thing in both columns.\n\n';

markdown += '## Provenance of the rattle column\n\n';
markdown += `Binary measured: \`${rattleBin}\`.\n\n`;
const fromToolchain = /build[\\/]buddy$/.test(rattleBin);
if (fromToolchain) {
  markdown += 'That is the Rattle compiler\'s own codegen, so the column is the\n';
  markdown += 'toolchain as shipped.\n\n';
} else {
  markdown += '**This report did not use the Rattle compiler.** The binary is the\n';
  markdown += 'host-Rust mirror of the same sources (`scripts/rustc-check.sh`, `cargo\n';
  markdown += 'build --release`): identical application logic, compiled by `rustc -O`\n';
  markdown += 'against the host standard library. It measures the design — the\n';
  markdown += 'allocation strategy, the parsers, the tool layer — and says nothing\n';
  markdown += 'about the quality of Rattle\'s code generation. Re-run with\n';
  markdown += '`build/buddy` once the toolchain bootstrap finishes to replace this\n';
  markdown += 'column with the real thing.\n\n';
}

markdown += '## What the numbers do not say\n\n';
markdown += '- Compilation speed is not in this table. The Rattle bootstrap takes tens\n';
markdown += '  of minutes; `node` needs none. Nothing here supports a claim that\n';
markdown += '  Rattle compiles faster than anything.\n';
markdown += '- `edit tool` is dominated by file I/O on both sides; the difference is the\n';
markdown += '  freshness hashing the original does on every edit, not string work.\n';
markdown += '- These are microbenchmarks of the tool layer. They do not measure a\n';
markdown += '  coding task end to end, which is dominated by model latency.\n';

markdown += '## Raw reports\n\n';
markdown += '```json\n' + JSON.stringify({ node: nodeReport, rattle: rattleReport }, null, 2) + '\n```\n';

const out = path.join(root, 'docs', '08-benchmarks.md');
fs.writeFileSync(out, markdown);
process.stdout.write(markdown);
console.error(`\nwrote ${out}`);
