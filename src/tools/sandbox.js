// sandbox.js — policy for model-driven child processes.
//
// Modes: off · workspace-read · workspace-write · danger-full-access.
// bubblewrap is preferred (host read-only, workspace/extra roots bound by
// mode, network off). Without bwrap the honest fallback is `unshare -rn`
// (network off, restricted HOME) and the status says filesystem writes are
// NOT confined. danger-full-access is explicit and never silent.
//
// What sandbox does NOT cover (said out loud, not buried): the approval-gated
// tools (fs_write, git_write, http, web_*) have their own gates and policy
// paths; the user's own `!` shell passthrough is deliberately NEVER sandboxed
// (the human typed it); other operating systems get a degraded, clearly
// labelled mode (restricted HOME only) because unshare is Linux-only.
// For a hard boundary the docs ship a docker/podman profile — containers are
// the strong option; this namespace sandbox is the zero-dep everyday one.
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const UNSHARE_PREFIX = 'unshare -rn';

export const SANDBOX_MODES = ['off', 'workspace-read', 'workspace-write', 'danger-full-access'];

/** Accept the old boolean setting as well as the explicit policy names. */
export function normalizeSandboxMode(value) {
  if (value === true || value === 'on') return 'workspace-write';
  if (value === false || value === null || value === undefined || value === '' || value === 'off') return 'off';
  const v = String(value).trim().toLowerCase();
  if (['workspace-read', 'read-only', 'readonly', 'ro'].includes(v)) return 'workspace-read';
  if (['workspace-write', 'read-write', 'readwrite', 'rw'].includes(v)) return 'workspace-write';
  if (['danger-full-access', 'danger', 'full', 'full-access'].includes(v)) return 'danger-full-access';
  return null;
}

/** The persisted setting → a mode; junk degrades to off with a named note. */
export function resolveSandboxMode(value) {
  return normalizeSandboxMode(value) || 'off';
}

/** Shell prefix that turns the network off. Linux-only; null elsewhere. */
export function sandboxPrefix(platform = process.platform) {
  return platform === 'linux' ? UNSHARE_PREFIX : null;
}

/**
 * Environment for a sandboxed run: HOME swapped to an empty sandbox dir so
 * dotfile secrets (~/.ssh, ~/.aws, ~/.netrc, ~/.gitcredentials) are absent.
 * Everything else the base spawn env already carries is preserved.
 * @returns {{HOME: string, SANDBOX: string}} overrides merged over the base env
 */
export function sandboxEnvOverrides(sandboxHome) {
  return { HOME: sandboxHome, SANDBOX: '1' };
}

/**
 * Probe whether THIS machine can actually run the namespace sandbox:
 * `unshare -rn true` must exit 0. Unprivileged user namespaces are a kernel
 * setting on some distros — probing beats assuming. The runner is injectable
 * for tests.
 * @param {{run?: (cmd: string) => {status: number|null, error?: object}}} opts
 * @returns {{ok: boolean, kind: 'unshare'|'none', detail: string}}
 */
export function detectSandboxCapability({ run, platform = process.platform } = {}) {
  if (platform !== 'linux') {
    return { ok: false, kind: 'none', detail: `namespace sandbox is Linux-only (this is ${platform}) — restricted HOME still applies` };
  }
  const runner = run || ((cmd) => {
    try {
      return spawnSync(cmd, { shell: true, timeout: 5000 });
    } catch (e) {
      return { status: null, error: e };
    }
  });
  let r;
  try {
    r = runner(`${UNSHARE_PREFIX} true`);
  } catch (e) {
    return { ok: false, kind: 'none', detail: `probe failed: ${e.message}` };
  }
  if (r && r.status === 0) return { ok: true, kind: 'unshare', detail: 'unshare -rn verified on this machine' };
  const why = r && r.error ? r.error.message : r && r.status != null ? `exit ${r.status}` : 'no result';
  return { ok: false, kind: 'none', detail: `unshare -rn unusable here (${why}) — user namespaces may be disabled; restricted HOME still applies` };
}

/** Probe bubblewrap — the stronger, filesystem-confining backend. It is not a
 *  dependency: absent means we fall back to unshare (network only) and say so. */
export function detectBubblewrap({ run, platform = process.platform } = {}) {
  if (platform !== 'linux') return { ok: false, kind: 'none', detail: 'bubblewrap is Linux-only' };
  const runner = run || ((cmd) => {
    try { return spawnSync(cmd, { shell: true, timeout: 5000 }); } catch (e) { return { status: null, error: e }; }
  });
  let r;
  try {
    r = runner('bwrap --unshare-net --ro-bind / / --dev /dev --proc /proc true');
  } catch (e) {
    return { ok: false, kind: 'none', detail: `bwrap probe failed: ${e.message}` };
  }
  if (r && r.status === 0) return { ok: true, kind: 'bwrap', detail: 'bubblewrap verified: read-only host, writable workspace, no network' };
  const why = r && r.error ? r.error.message : r && r.status != null ? `exit ${r.status}` : 'no result';
  return { ok: false, kind: 'none', detail: `bwrap unusable here (${why})` };
}

const shQuote = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

/** Build a bubblewrap command prefix. The host is mounted read-only; the
 *  workspace root and each mounted root are re-bound with their own mode. */
export function bwrapPrefix({ root, cwd = root, home, roots = [], mode = 'workspace-write' } = {}) {
  const binds = [];
  const seen = new Set();
  const readOnly = mode === 'workspace-read';
  for (const r of [{ path: root, mode: readOnly ? 'ro' : 'rw' }, ...roots]) {
    if (!r?.path) continue;
    const abs = path.resolve(String(r.path));
    if (seen.has(abs)) continue;
    seen.add(abs);
    const bindMode = readOnly ? 'ro' : r.mode;
    binds.push(`${bindMode === 'ro' ? '--ro-bind' : '--bind'} ${shQuote(abs)} ${shQuote(abs)}`);
  }
  if (home) {
    const absHome = path.resolve(home);
    if (!seen.has(absHome)) binds.push(`--bind ${shQuote(absHome)} ${shQuote(absHome)}`);
  }
  return [
    'bwrap --die-with-parent --unshare-net',
    '--ro-bind / / --dev /dev --proc /proc --tmpfs /tmp',
    ...binds,
    `--chdir ${shQuote(path.resolve(cwd || root))}`,
    '--',
  ].join(' ');
}

/** Create (once) and return the sandbox HOME for a project root. */
export function ensureSandboxHome(root) {
  const home = path.join(root, '.buddy', 'sandbox', 'home');
  mkdirSync(home, { recursive: true });
  return home;
}

/**
 * The live sandbox context: one object, created at REPL startup (state read
 * from settings), threaded into buildLocalTools, mutated by /sandbox.
 * The bash tool reads `enabled` on every call — no rebuild needed.
 */
export function makeSandboxContext(root, { platform = process.platform, probe, mode = 'off' } = {}) {
  const cap = detectSandboxCapability({ platform, ...(probe ? { run: probe } : {}) });
  // A real filesystem boundary needs bubblewrap. Do not silently substitute
  // it when a caller injected an unshare probe (tests pin that contract).
  const bwrap = probe ? { ok: false, kind: 'none', detail: 'bwrap probe skipped (injected probe)' } : detectBubblewrap({ platform });
  const home = ensureSandboxHome(root);
  const prefix = sandboxPrefix(platform);
  const ctx = {
    mode: resolveSandboxMode(mode),
    platform,
    root: path.resolve(root),
    home,
    capability: bwrap.ok ? bwrap : cap,
    backend: bwrap.ok ? 'bwrap' : cap.ok ? 'unshare' : 'home-only',
    fsRestricted: bwrap.ok,
    bindRoots: [{ path: path.resolve(root), mode: 'rw' }],
    get enabled() {
      return this.mode === 'workspace-read' || this.mode === 'workspace-write';
    },
    set enabled(value) {
      this.mode = value ? 'workspace-write' : 'off';
    },
    /** Full spawn-time overrides for runBash, or null when sandbox cannot bind. */
    spawnOverrides(cwd = this.root) {
      if (!this.enabled) return null;
      if (bwrap.ok) {
        return {
          env: sandboxEnvOverrides(this.home),
          prefix: bwrapPrefix({ root: this.root, cwd, home: this.home, roots: this.bindRoots, mode: this.mode }),
          mode: this.mode,
          filesystemRestricted: true,
        };
      }
      return {
        env: sandboxEnvOverrides(this.home),
        prefix: cap.ok ? prefix : null,
        mode: this.mode,
        filesystemRestricted: false,
      };
    },
  };
  return ctx;
}

/** /sandbox argument grammar: nothing | on | off | profile | a policy mode. */
export function parseSandboxArgs(args) {
  const a = String(args || '').trim().toLowerCase();
  if (!a) return { action: 'status' };
  if (a === 'on' || a === 'off' || a === 'profile') return { action: a };
  const mode = normalizeSandboxMode(a);
  if (mode) return { action: 'mode', mode };
  return { action: 'status', error: `unknown argument "${a}" — /sandbox · /sandbox on · /sandbox off · /sandbox workspace-read · /sandbox workspace-write · /sandbox danger-full-access · /sandbox profile` };
}

/** Status block for /sandbox and /status. */
export function renderSandboxStatus(ctx, { colored = (s) => s } = {}) {
  const lines = [];
  if (ctx.mode === 'danger-full-access') {
    lines.push(`  sandbox: ${colored('DANGER — full access')} — no filesystem or network confinement`);
    lines.push('  this mode is explicit; every model-driven command can write anywhere the user can');
    return lines.join('\n');
  }
  if (ctx.enabled) {
    const net = ctx.capability.ok
      ? ctx.backend === 'bwrap'
        ? 'off (bwrap --unshare-net)'
        : 'off (netns: unshare -rn)'
      : 'UNAVAILABLE — network NOT isolated';
    const fs = ctx.fsRestricted
      ? ctx.mode === 'workspace-read'
        ? 'filesystem confined: host and workspace read-only'
        : 'filesystem confined: host read-only, workspace writable'
      : 'filesystem NOT confined (HOME is still empty)';
    lines.push(`  sandbox: ${colored(`ON (${ctx.mode})`)} — bash network ${net}; ${fs}`);
    lines.push(`  HOME: ${ctx.home} (empty sandbox dir, secrets absent)`);
    if (!ctx.capability.ok) lines.push(`  ${ctx.capability.detail}`);
    if (!ctx.fsRestricted) lines.push('  for a real filesystem boundary install bubblewrap (bwrap) or use /sandbox profile (docker/podman)');
  } else {
    lines.push('  sandbox: off — bash runs with the usual blocklist + gates only (/sandbox on)');
  }
  return lines.join('\n');
}

/**
 * The strong option, documented in text: an actual container boundary.
 * Print via `/sandbox profile` — never auto-launched (zero-dep, keyless core
 * stays out of docker orchestration).
 */
export function dockerProfile({ root = '.', image = 'node:22-bookworm-slim' } = {}) {
  return [
    '  Strong option — run Buddy inside a container (hard boundary, not just namespaces):',
    '',
    '  docker:',
    `    docker run --rm -it --network none \\`,
    `      -v ${root}:/work -w /work \\`,
    `      -e HOME=/tmp/sandbox-home \\`,
    `      ${image} \\`,
    `      node src/index.js`,
    '',
    '  podman (rootless by default):',
    `    podman run --rm -it --network none \\`,
    `      -v ${root}:/work -w /work \\`,
    `      -e HOME=/tmp/sandbox-home \\`,
    `      ${image} \\`,
    `      node src/index.js`,
    '',
    '  Notes:',
    '    --network none = no interfaces at all (stronger than the netns sandbox, which keeps a DOWN loopback).',
    '    Mount ONLY the project (-v <root>:/work) — the host HOME never enters the container.',
    '    Brain gateways need network; run the container profile with ollama (offline fallback) or fetch tasks in a second, non-sandboxed session.',
    '    git_write push and web tools intentionally fail under --network none — that is the point of the boundary.',
  ].join('\n');
}
