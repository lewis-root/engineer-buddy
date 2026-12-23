// language.test.js — `.rt` identity comes from content, not the extension.
//
// The rules are copied from the Rattle-enabled Linguist fork; when
// LINGUIST_PATH points at a built checkout, the answers are compared with the
// real gem so the copy cannot drift unnoticed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { rattleLanguage, isRattle, rtFenceTag, extOf, RT_TABLE } from '../src/agent/language.js';
import { expandMentions } from '../src/terminal/mentions.js';
import { extractDefs, findRefsIn } from '../src/agent/symbols.js';
import { extractSymbols } from '../src/agent/repomap.js';

const PROOF = '#[total]\npub fn max(x: u8, y: u8) -> u8\n    ensures { result >= x }\n{ if x > y { x } else { y } }\n';
const CONTRACTS = 'fn clamp(x: i32, lo: i32, hi: i32) -> i32\n    requires lo <= hi\n    ensures result >= lo\n{ x }\n';
const ATTRS = '#![dialect(Rust)]\n\n#[never_panics]\npub fn add(x: u32, y: u32) -> u32 { x + y }\n';
const RUST = 'use std::fmt;\n\npub(crate) struct Options {\n    pub(crate) requires: Vec<String>,\n}\n\npub fn helper() {}\n';
const REACT = '<div class="fiddle">\n  <p>{name}</p>\n</div>\n';
const SCENE = 'C 0,0,-5 0,0,1 70\nsp 0,0,0 1 255,0,0\n';
const SHELL = '#!/bin/sh\nmged -c cube.g\n';

const CASES = [
  { name: 'proof.rt', content: PROOF, want: 'Rattle' },
  { name: 'contracts.rt', content: CONTRACTS, want: 'Rattle' },
  { name: 'attrs.rt', content: ATTRS, want: 'Rattle' },
  { name: 'renamed.rt', content: RUST, want: null },
  { name: 'view.rt', content: REACT, want: null },
  { name: 'scene.rt', content: SCENE, want: null },
  { name: 'script.sh', content: SHELL, want: 'Shell' },
  { name: 'cube.rt', content: SHELL, want: 'Shell' },
];

function tmpRoot(prefix = 'buddy-lang-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('rattle: proof attributes, contract clauses and dialect attributes are Rattle', () => {
  for (const sample of [PROOF, CONTRACTS, ATTRS]) {
    assert.equal(rattleLanguage(sample), 'Rattle');
    assert.equal(isRattle('a.rt', sample), true);
    assert.equal(rtFenceTag(sample), 'rattle');
  }
});

test('rattle: other .rt formats stay unnamed', () => {
  for (const sample of [RUST, REACT, SCENE]) {
    assert.equal(rattleLanguage(sample), null);
    assert.equal(isRattle('a.rt', sample), false);
    assert.equal(rtFenceTag(sample), '');
  }
});

test('rattle: a shell shebang in .rt is Shell, as Linguist reports it', () => {
  assert.equal(rattleLanguage(SHELL), 'Shell');
  assert.equal(isRattle('cube.rt', SHELL), false);
  assert.equal(rtFenceTag(SHELL), 'bash');
});

test('rattle: the .rt rules never touch .rs', () => {
  assert.equal(isRattle('main.rs', PROOF), false);
  assert.deepEqual(extractDefs('main.rs', RUST).map((d) => d.name), ['Options', 'helper']);
  assert.deepEqual(extractDefs('lib.rs', '#[total]\npub fn max() {}\n').map((d) => d.name), ['max'], 'Rust still indexes its own attributes');
});

test('rattle: only the first 50 KB are considered, like Linguist', () => {
  const padded = `${'x'.repeat(RT_TABLE.considerBytes)}#[total]\npub fn late() {}\n`;
  assert.equal(rattleLanguage(padded), null);
  const inside = `${'x'.repeat(RT_TABLE.considerBytes - 20)}#[total]\n`;
  assert.equal(rattleLanguage(inside), 'Rattle');
});

test('rattle: the copied table names its source and commit', () => {
  assert.match(RT_TABLE.source, /lewis-root\/linguist$/);
  assert.match(RT_TABLE.commit, /^[0-9a-f]{40}$/);
  assert.equal(RT_TABLE.rules.length, 9);
  for (const rule of RT_TABLE.rules) assert.doesNotThrow(() => new RegExp(rule, 'm'));
  assert.equal(extOf('dir/A.RT'), 'rt');
  assert.equal(extOf({ toString() { throw new Error('hostile'); } }), '');
});

test('rattle: @mentions tag genuine Rattle only', () => {
  const root = tmpRoot();
  fs.writeFileSync(path.join(root, 'real.rt'), PROOF);
  fs.writeFileSync(path.join(root, 'view.rt'), REACT);
  fs.writeFileSync(path.join(root, 'renamed.rt'), RUST);
  fs.writeFileSync(path.join(root, 'cube.rt'), SHELL);

  assert.match(expandMentions('@real.rt', { root }).block, /````rattle/);
  assert.doesNotMatch(expandMentions('@view.rt', { root }).block, /````\w/);
  assert.doesNotMatch(expandMentions('@renamed.rt', { root }).block, /````\w/);
  assert.match(expandMentions('@cube.rt', { root }).block, /````bash/);
});

test('rattle: the repo map and symbol index gate .rt by content', () => {
  const defs = 'pub fn build(root: &str) -> String {\n}\npub struct Map {}\n';
  assert.deepEqual(extractSymbols('a.rt', `${PROOF}\n${defs}`), ['max', 'build', 'Map']);
  assert.deepEqual(extractSymbols('a.rt', `${RUST}\n${defs}`), []);
  assert.deepEqual(extractDefs('a.rt', `${PROOF}\n${defs}`).map((d) => d.name), ['max', 'build', 'Map']);
  assert.deepEqual(extractDefs('a.rt', RUST), []);
});

test('rattle: find_refs ignores words in non-Rattle .rt files', () => {
  const root = tmpRoot();
  fs.writeFileSync(path.join(root, 'map.rt'), '#[total]\npub fn build() {}\n');
  fs.writeFileSync(path.join(root, 'view.rt'), '<div>{build}</div>\n');
  const { hits } = findRefsIn(['map.rt', 'view.rt'], root, 'build');
  assert.deepEqual(hits.map((h) => h.file), ['map.rt']);
});

test('rattle: answers match the Linguist fork itself', { skip: process.env.LINGUIST_PATH ? false : 'set LINGUIST_PATH to a built linguist checkout' }, () => {
  const script = [
    'require "json"',
    'require "linguist"',
    'cases = JSON.parse(STDIN.read)',
    'puts JSON.generate(cases.map { |c| Linguist::Blob.new(c["name"], c["content"]).language&.name })',
  ].join('; ');
  const out = execFileSync('ruby', ['-I', path.join(process.env.LINGUIST_PATH, 'lib'), '-e', script], {
    input: JSON.stringify(CASES),
    encoding: 'utf8',
  });
  assert.deepEqual(JSON.parse(out), CASES.map((c) => c.want));
  for (const c of CASES) assert.equal(rattleLanguage(c.content), c.want, c.name);
});
