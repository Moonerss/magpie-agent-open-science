# 04: Connect Open Science through Magpie

**What to build:** After a descriptor and verified runtime are available, selecting Open Science and a Magpie model in Magpie writes a valid connection to the local Open Science runtime and reports actionable status without stopping running processes.

**Blocked by:** 01: Register Open Science Agent Descriptor; 02: Discover verified Open Science runtime profiles; 03: Build reversible OpenCode configuration bridge.

**Status:** in-progress (gateway availability is not observable without an unsupported probe)

- [x] The descriptor and companion complete an end-to-end connect flow.
- [x] Gateway URL, gateway credential, selected model and catalog values come from the supported Magpie contract.
- [x] The bridge writes the target OpenCode custom provider schema and preserves unrelated configuration.
- [x] The adapter does not hardcode a default gateway port or require `/v1/models` polling.
- [ ] Gateway-unavailable, unsupported-profile, schema-mismatch, malformed-config, ambiguous-discovery and write-conflict states are distinct. (Gateway unavailability cannot be established without a contract-provided health signal; the other listed states are surfaced.)
- [x] Connect/update reports whether Open Science must be reopened or restarted.
- [x] Running Open Science and OpenCode processes are never force-stopped.
- [x] End-to-end tests prove connection intent, persisted config, status and credential boundaries.
