# Magpie Open Science Agent Adapter

## Problem Statement

Open Science Desktop and local `osd server` run a bundled OpenCode runtime with app-private state. Open Science does not automatically discover a local or shared Magpie gateway, while Magpie's standard provider plugins do not provide the external-application discovery, configuration ownership, or disconnect behavior needed here.

Users need to install one Magpie community agent package, select Open Science from Magpie's Agents page, and route Open Science model requests through Magpie without modifying Open Science source code or changing an unrelated OpenCode installation. The integration must remain bounded by the actual Magpie Agent descriptor contract and the verified Open Science runtime/config behavior for each supported version.

## Solution

Publish a cross-platform Magpie `kind: "agent"` package with a `magpie.agent` descriptor for Open Science. The descriptor follows the supported Magpie version's real input, output, and lifecycle contract. Where the restricted descriptor environment cannot safely perform filesystem work, a companion adapter receives connection intent and manages a verified local Open Science runtime.

The adapter discovers exactly one supported Desktop or local `osd server` profile, merges only its owned Magpie provider/model/default fields into the effective OpenCode configuration, records recovery data and ownership metadata, and applies atomic conflict-aware writes. Open Science may independently select any available model under the managed Magpie provider. Disconnect restores only adapter-owned values and preserves unrelated current edits. Running Open Science processes are left alive; the adapter reports when a reopen or restart is required.

## User Stories

1. As a Magpie user, I want Open Science to appear on the Agents page after installing the package, so that I can use the normal Magpie connection workflow.
2. As an Open Science user, I want to select a Magpie model and configure my local Open Science runtime, so that Open Science requests use Magpie routing and provider accounts.
3. As an Open Science user, I want Desktop and local `osd server` support to be stated separately, so that I know which runtime profile is being changed.
4. As a user running `osd server` with an explicit state directory, I want the adapter to resolve that state directory, so that it does not modify the default Desktop runtime.
5. As a user with several possible Open Science runtimes, I want ambiguous discovery to stop and ask for an explicit choice, so that the wrong research environment cannot be changed.
6. As a user, I want the adapter to require an initialized and recognizable Open Science runtime, so that it never creates guessed configuration directories.
7. As a user, I want the adapter to validate the Open Science version, runtime identity, and config schema, so that unsupported installations fail closed.
8. As a user, I want JSON and JSONC configuration supported, including comments, trailing commas, BOMs, and the case where both config files exist, so that valid Open Science configurations are not rejected or partially read.
9. As a user, I want a complete pre-connection configuration backup outside my workspace, so that recovery remains possible after an interrupted or incompatible update.
10. As a user, I want connection writes to be atomic and durable, so that a crash or power loss cannot leave a truncated OpenCode configuration.
11. As a user, I want concurrent edits detected before the adapter writes, so that Open Science or another editor's latest configuration is not silently overwritten.
12. As a user, I want the adapter to manage only its provider, model entries, default model, manifest, and recovery records, so that MCP servers, skills, permissions, workspaces, and unrelated providers remain intact.
13. As a user, I want disconnect to restore adapter-owned values while retaining unrelated edits made during the connection, so that disconnect is reversible without rolling back the whole file.
14. As a user, I want ownership conflicts to stop restoration and preserve recovery data, so that the adapter never overwrites an incompatible user change.
15. As an Open Science user, I want the Magpie models shown in the native model picker, so that I can switch models inside Open Science.
16. As an Open Science user, I want complete Magpie model IDs, including provider and routing-group identifiers, preserved, so that requests reach the intended Magpie route.
17. As an Open Science user, I want model metadata mapped only when supplied and understood, so that unknown context, pricing, modality, and reasoning values are not fabricated.
18. As an Open Science user, I want a model removed from Magpie to become unavailable rather than silently replaced, so that a request never changes upstream meaning without consent.
19. As a user, I want Magpie's selected model to update Open Science's default only when the supported descriptor contract exposes that control and no conflicting in-app choice would be overwritten.
20. As a user, I want a valid model selection made inside Open Science to be treated as normal behavior rather than configuration drift.
21. As a user, I want the descriptor to consume only Magpie-injected values actually present in the supported contract, so that the adapter does not duplicate gateway discovery or depend on invented fields.
22. As a user, I want gateway credentials stored only as Magpie gateway credentials, so that upstream vendor credentials never enter Open Science config, logs, workspace, provenance, or exports.
23. As a user, I want connection status to report missing gateway, unsupported profile, unavailable model, and write conflict distinctly, so that I know whether retrying can help.
24. As a user, I want connecting or updating models to leave running Open Science processes alive, so that active research sessions are not killed.
25. As a maintainer, I want Desktop and server compatibility fixtures on Windows, macOS, and Linux where declared supported, so that releases have evidence rather than an unbounded compatibility claim.
26. As a maintainer, I want a tested Magpie and Open Science version range recorded with the package, so that upgrades can be rejected until the adapter is revalidated.

## Implementation Decisions

- Deliver one Magpie community package classified as `kind: "agent"` and registered through `magpie.agent`. A standard provider plugin is not the integration surface for Open Science configuration.
- Pin the descriptor to one supported Magpie version range and its actual Agent contract. Do not define a universal `gateway/model/models/agent` input shape. Do not make the descriptor depend on Node APIs, arbitrary package imports, filesystem access, or timers.
- Use a companion adapter when the descriptor cannot safely perform runtime discovery, JSON/JSONC parsing, atomic writes, conflict detection, or recovery. The companion is an Open Science implementation choice, not a general Magpie requirement.
- Support only verified local Desktop and local `osd server` profiles in the first release. Treat them as separate profiles with independent root resolution, identity checks, schema checks, and reload/reopen behavior. Remote Open Science backends are out of scope.
- Resolve the default runtime root from the platform data directory. For `osd server`, also support the explicitly selected `--state-dir` or `OSD_STATE_DIR`. Require a prior initialized runtime and never create a candidate merely because a directory name matches.
- Discover at most one candidate. A candidate must have the expected Open Science runtime structure, an OpenCode config that the target version can parse, and a verified profile marker. Multiple valid candidates fail closed until the user explicitly selects one.
- Treat the OpenCode configuration as versioned JSON/JSONC. The write target follows the supported Open Science `effective_config_file` rule, while discovery and validation account for every config file the runtime consumes when both files exist.
- Use one high-level runtime resolver seam, one config bridge seam, and one descriptor/intent seam. Keep path resolution, config ownership, and Magpie contract translation behind those boundaries.
- Write the current target schema confirmed by source fixtures: a custom provider under the provider config with its endpoint credential/options, compatibility package, and explicit model entries. Do not assume a schema variant that the supported fixture does not accept.
- Preserve Magpie gateway URL, gateway credential, selected model, and catalog IDs exactly as provided by the supported descriptor contract. Do not hardcode a default gateway port or independently poll `/v1/models` unless that contract explicitly requires it.
- Preserve only adapter-owned provider/model/default keys. Store an ownership manifest, complete pre-connection bytes as recovery data, and a durable pending journal outside the workspace and provenance.
- Before every mutation, reread the target configuration and compare the recorded ownership/base fingerprint. Use a lock, temporary sibling file, flush/sync, and same-directory atomic replacement. Reject symlinked, non-regular, malformed, or unexpectedly changed targets.
- Disconnect by field-level ownership merge. Restore original values only where ownership is intact; preserve unrelated current edits; retain recovery artifacts and stop on conflicts or unsafe merge conditions.
- Treat a valid Open Science model selection within the managed provider as allowed user behavior. Treat endpoint identity, protocol, credential ownership, provider identity, or unmanaged schema changes as drift/conflict.
- Map only known model metadata: ID, display name, context/output limits, reasoning variants, modalities, and pricing. Omit unknown values rather than writing guessed zeroes or limits.
- Keep removed Magpie models unavailable or non-selectable. Never silently substitute another model.
- Never start, stop, force-restart, or force-close Open Science or its OpenCode sidecar. Report that a reopen or restart may be required and that active sessions may retain their current model.
- Keep adapter status and error states explicit: discovered, ambiguous, unsupported, malformed, conflicted, connected, stale, gateway-unavailable, and model-unavailable.
- Never write upstream vendor credentials to Open Science or adapter logs, workspace, provenance, backups intended for export, or test snapshots.

## Testing Decisions

- Test consumer-visible behavior at the three seams: profile discovery, owned configuration bridge, and descriptor/connection intent. Prefer temporary directories, injected platform/state inputs, and real serialized fixtures over implementation-name assertions.
- Runtime resolver tests cover default platform roots, explicit server state roots, initialized versus guessed directories, identity/schema mismatch, multiple candidates, symlinks, and profile-specific reload status.
- Config bridge tests cover JSON, JSONC comments, trailing commas, BOM, both config files present, provider/model/default merge, unrelated configuration preservation, atomic replacement, lock behavior, interrupted journal recovery, malformed files, concurrent edits, ownership conflicts, disconnect, and reconnect.
- Descriptor tests use fixtures from the supported Magpie version's real inputs, outputs, and lifecycle. They prove that injected values are consumed when present and that no unsupported gateway discovery or filesystem assumption is made.
- Model tests cover exact IDs, routing-group IDs, optional metadata, unknown metadata omission, catalog updates/removals, valid in-app selection, Magpie default updates, and conflicting defaults.
- End-to-end tests cover install/registration, discovery, connect, model use configuration, status reporting, disconnect, and recovery for each declared Desktop/server profile.
- Cross-platform fixtures cover only Windows, macOS, and Linux profiles explicitly declared supported. Each fixture records the Open Science and Magpie version range it represents.
- Tests must assert preservation of unrelated user data and absence of vendor secrets from every persisted artifact. Do not test source wording, incidental defaults, or merely that a function does not throw.

## Out of Scope

- Any Open Science source-code, UI, or bundled runtime changes.
- Remote Open Science server discovery, remote credential transport, and automatic network ACL/TLS provisioning.
- Automatic selection among multiple Open Science installations.
- Starting, stopping, force-restarting, or killing Open Science or its backend.
- Managing Open Science MCP servers, skills, workspace layout, approval policy, or provenance.
- Exposing Magpie tools, pages, provider plugins, or middleware as Open Science MCP/Skill integrations.
- Copying vendor credentials, subscription tokens, or upstream auth files into Open Science.
- Silent fallback to another gateway, provider, route, or model.
- Broad compatibility with unverified Open Science or Magpie versions.

## Further Notes

The Open Science runtime root, config schema, effective-file behavior, and reload semantics are private implementation details and may change. Every release must publish its tested compatibility matrix and fail closed on unknown layouts. The first release should remain an unofficial community agent until cross-platform validation demonstrates installation, connection, model routing, conflict handling, and restoration.
