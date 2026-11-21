# 06: Disconnect with ownership-aware recovery

**What to build:** Disconnecting Open Science restores adapter-owned provider/model/default values while retaining unrelated edits made during the connection and preserving recovery artifacts on conflict.

**Blocked by:** 03: Build reversible OpenCode configuration bridge; 04: Connect Open Science through Magpie.

**Status:** ready-for-agent

- [ ] Restore original adapter-owned values using the ownership manifest.
- [ ] Preserve MCP, skills, permissions, workspace, unrelated providers and unrelated current edits.
- [ ] Accept valid in-app changes within the managed Magpie provider as normal user behavior.
- [ ] Detect endpoint, provider identity, protocol, credential ownership and schema conflicts.
- [ ] Stop without overwriting on unsafe conflicts and retain backup, manifest and journal data.
- [ ] Reconnect is idempotent and does not duplicate managed entries or remove unmanaged data.
- [ ] Recovery artifacts and logs contain no upstream vendor credentials.
- [ ] Test disconnect, conflict, interrupted recovery and reconnect behavior.
