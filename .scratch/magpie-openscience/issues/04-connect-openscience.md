# 04: Connect Open Science through Magpie

**What to build:** After a descriptor and verified runtime are available, selecting Open Science and a Magpie model in Magpie writes a valid connection to the local Open Science runtime and reports actionable status without stopping running processes.

**Blocked by:** 01: Register Open Science Agent Descriptor; 02: Discover verified Open Science runtime profiles; 03: Build reversible OpenCode configuration bridge.

**Status:** in-progress (gateway availability is not observable without an unsupported probe)

- [ ] The installed Magpie Agent lifecycle invokes the companion or otherwise applies the intent to Open Science. Current tests call `connect()` and `connectOpenScience()` directly; they do not prove Magpie invokes the companion.
- [ ] Gateway URL, gateway credential, selected model and catalog values are verified against the installed Magpie contract. Repository fixtures currently model the expected input but are not upstream contract evidence.
- [x] The standalone bridge writes the target OpenCode custom provider schema and preserves unrelated configuration.
- [x] The standalone adapter does not hardcode a default gateway port or require `/v1/models` polling.
- [ ] Live status distinguishes gateway-unavailable, unsupported-profile, schema-mismatch, malformed-config, ambiguous-discovery and write-conflict. Unit coverage exists for several local discovery/write outcomes; gateway availability has no confirmed contract-supported health signal.
- [x] The standalone connect/update API reports whether Open Science must be reopened or restarted.
- [x] The adapter code never force-stops Open Science or OpenCode processes.
- [ ] Live Magpie-to-Open-Science tests prove intent delivery, persisted config, status and credential boundaries. Current tests invoke both modules directly over synthetic fixtures.
