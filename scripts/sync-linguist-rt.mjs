// sync-linguist-rt.mjs — regenerate src/agent/linguist-rt.json from a Linguist checkout.
//
// Usage: node scripts/sync-linguist-rt.mjs [path-to-linguist]
//        (or LINGUIST_PATH=... node scripts/sync-linguist-rt.mjs)
//
// Buddy is zero-dependency Node, so it cannot load the Ruby gem at runtime. The
// `.rt` disambiguation rules are therefore copied verbatim from the fork's
// lib/linguist/heuristics.yml into a small JSON table, together with the commit
// they came from. test/language.test.js checks the table against this file's
// provenance and, when LINGUIST_PATH is set, against the fork itself.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const checkout = path.resolve(process.argv[2] || process.env.LINGUIST_PATH || path.join(root, '..', 'linguist'));
const heuristics = path.join(checkout, 'lib', 'linguist', 'heuristics.yml');

if (!fs.existsSync(heuristics)) {
  console.error(`no heuristics.yml under ${checkout} — pass the Linguist checkout as the first argument or LINGUIST_PATH`);
  process.exit(1);
}

const lines = fs.readFileSync(heuristics, 'utf8').split('\n');
const start = lines.findIndex((l) => l.trim() === "- extensions: ['.rt']");
if (start === -1) {
  console.error("the .rt block is missing from heuristics.yml — is this the Rattle-enabled fork?");
  process.exit(1);
}

const rules = [];
let end = start + 1;
for (; end < lines.length; end++) {
  const line = lines[end];
  if (/^\s*- extensions:/.test(line) && !line.includes("'.rt'")) break;
  const m = /^\s+pattern: '(.*)'\s*$/.exec(line);
  if (m) rules.push(m[1].replace(/''/g, "'"));
}
if (!rules.length) {
  console.error('the .rt block has no patterns');
  process.exit(1);
}

let commit = 'unknown';
try {
  commit = execFileSync('git', ['-C', checkout, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
} catch { /* a source tarball has no git metadata */ }

let source = process.env.LINGUIST_SOURCE || 'https://github.com/lewis-root/linguist';
if (!process.env.LINGUIST_SOURCE) {
  try {
    const origin = execFileSync('git', ['-C', checkout, 'remote', 'get-url', 'origin'], { encoding: 'utf8' })
      .trim().replace(/^git@github\.com:/, 'https://github.com/').replace(/\.git$/, '');
    if (/lewis-root\/linguist$/.test(origin)) source = origin;
  } catch { /* keep the default */ }
}

const table = {
  source,
  commit,
  heuristics_file: 'lib/linguist/heuristics.yml',
  consider_bytes: 50 * 1024,
  rules,
};
fs.writeFileSync(path.join(root, 'src', 'agent', 'linguist-rt.json'), `${JSON.stringify(table, null, 2)}\n`);
console.log(`wrote src/agent/linguist-rt.json: ${rules.length} rules from ${source}@${commit.slice(0, 8)}`);
