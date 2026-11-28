# Capability registry (initial metadata-only foundation)

`buddy capabilities` prints a versioned JSON list of three curated built-in worker/verification entries. `buddy capabilities --category worker` filters the list. This first increment does **not** discover all Buddy capabilities, inspect installations, determine readiness or evaluate authorization. It does not start workers, run commands, connect to MCP servers or change existing permission behavior.

Every returned entry explicitly says `readiness: "not-evaluated"` and `authorization: "not-evaluated"`. Metadata such as `permissions` describes what an operator should examine; it is **not** a policy decision or a grant. Existing tool permission checks, SDK action approvals, worker preflights and operator consent remain necessary. In particular, listing the experimental isolated worker does not prove Bubblewrap is installed or that the worker is secure.

`src/capabilities/registry.js` validates a closed metadata shape, bounded text/lists and categories, rejects unknown/executable fields and duplicate IDs, and returns copies so callers cannot mutate stored entries. `test/capability-registry.test.js` covers validation, mutation resistance and the read-only CLI path. This is an in-memory API; it has no persistence, dynamic probe, schema migration, activation, policy engine or TUI integration yet. Those are separate planned work, not implied by the list.

Phase 0 evidence is in `docs/capability-inventory.md` and `docs/capability-baseline.json`; reproduce the baseline with `node scripts/capability-baseline.mjs --output docs/capability-baseline.json`. Runtime availability and safety must be established separately on the target machine.
