// language.js — content-based language identity for `.rt`.
//
// `.rt` is shared by Rattle, React Templates and raytracer scenes, so the
// extension alone cannot name the language. This module applies the same
// disambiguation rules as the Rattle-enabled Linguist fork
// (github.com/lewis-root/linguist), copied into linguist-rt.json by
// scripts/sync-linguist-rt.mjs and pinned there to a commit.
//
// Buddy cannot load the Ruby gem: it is zero-dependency Node with no native
// extensions. The table keeps the fork as the single source of truth and
// test/language.test.js compares this module's answers with the real gem when
// LINGUIST_PATH points at a checkout. Rules run in order and the first match
// wins, exactly as Linguist::Heuristics does; only the first 50 KB are read,
// as in Linguist::Heuristics::HEURISTICS_CONSIDER_BYTES.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TABLE = JSON.parse(
  fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'linguist-rt.json'), 'utf8'),
);

/** Provenance of the copied rules (checked by the tests). */
export const RT_TABLE = Object.freeze({
  source: TABLE.source,
  commit: TABLE.commit,
  considerBytes: TABLE.consider_bytes,
  rules: Object.freeze([...TABLE.rules]),
});

// Linguist compiles these without flags; Ruby anchors ^ at every line, so the
// JS equivalent needs the m flag. Nothing else differs for this rule set.
const RULES = RT_TABLE.rules.map((source) => new RegExp(source, 'm'));

// Shell shebangs, as Linguist's interpreter detection reads them.
const SHELL_SHEBANG = /^#![ \t]*\/(?:usr\/)?bin\/(?:env[ \t]+)?(?:ba|da|k|z)?sh\b/;

/** Extension of a path, lower-cased, never throwing on hostile values. */
export function extOf(rel) {
  try {
    return path.extname(String(rel || '')).slice(1).toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Language of a `.rt` file's content: "Rattle", "Shell" (shebang), or null when
 * the file belongs to another `.rt` format. Mirrors Linguist at RT_TABLE.commit.
 */
export function rattleLanguage(content) {
  const text = String(content ?? '');
  // The window is 50 KB of bytes, as in Linguist. Slicing the JS string would
  // count UTF-16 units and read past the limit on non-ASCII files.
  const data = Buffer.byteLength(text, 'utf8') <= RT_TABLE.considerBytes
    ? text
    : Buffer.from(text, 'utf8').subarray(0, RT_TABLE.considerBytes).toString('utf8');
  if (SHELL_SHEBANG.test(data)) return 'Shell';
  for (const re of RULES) if (re.test(data)) return 'Rattle';
  return null;
}

/** True when the file should be treated as Rattle source. */
export function isRattle(rel, content) {
  return extOf(rel) === 'rt' && rattleLanguage(content) === 'Rattle';
}

/** Fence tag for an attached `.rt` file ('' = untagged). */
export function rtFenceTag(content) {
  const language = rattleLanguage(content);
  if (language === 'Rattle') return 'rattle';
  if (language === 'Shell') return 'bash';
  return '';
}
