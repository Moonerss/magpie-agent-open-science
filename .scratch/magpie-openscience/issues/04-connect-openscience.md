# 04: Connect Open Science through Magpie

**What to build:** After a descriptor and verified runtime are available, selecting Open Science and a Magpie model in Magpie writes a valid connection to the local Open Science runtime and reports actionable status without stopping running processes.

**Blocked by:** 01: Register Open Science Agent Descriptor; 02: Discover verified Open Science runtime profiles; 03: Build reversible OpenCode configuration bridge.

**Status:** ready-for-agent

- [ ] The descriptor and companion complete an end-to-end connect flow.
- [ ] Gateway URL, gateway credential, selected model and catalog values come from the supported Magpie contract.
- [ ] The bridge writes the target OpenCode custom provider schema and preserves unrelated configuration.
- [ ] The adapter does not hardcode a default gateway port or require `/v1/models` polling.
- [ ] Gateway-unavailable, unsupported-profile, schema-mismatch, malformed-config, ambiguous-discovery and write-conflict states are distinct.
- [ ] Connect/update reports whether Open Science must be reopened or restarted.
- [ ] Running Open Science and OpenCode processes are never force-stopped.
- [ ] End-to-end tests prove connection intent, persisted config, status and credential boundaries.
