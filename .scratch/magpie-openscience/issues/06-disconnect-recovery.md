# 06: Disconnect with ownership-aware recovery

**What to build:** Disconnecting Open Science restores adapter-owned provider/model/default values while retaining unrelated edits made during the connection and preserving recovery artifacts on conflict.

**Blocked by:** 03: Build reversible OpenCode configuration bridge; 04: Connect Open Science through Magpie.

**Status:** resolved for ownership-aware disconnect and the tested config-replacement interruption window; native concurrent-write/power-loss guarantees remain outside current evidence.

- [x] Restore original adapter-owned values using the ownership manifest.
- [x] Preserve MCP, skills, permissions, workspace, unrelated providers and unrelated current edits.
- [x] Accept valid in-app changes within the managed Magpie provider as normal user behavior.
- [x] Detect endpoint, provider identity, protocol, credential ownership and schema conflicts.
- [x] Stop without overwriting on unsafe conflicts and retain backup, manifest and journal data.
- [x] Reconnect is idempotent and does not duplicate managed entries or remove unmanaged data.
- [x] Recovery artifacts and logs contain no upstream vendor credentials.
- [x] Preserve safe user edits to supported managed-model fields while restoring original overlapping model entries and removing adapter-owned fields.
- [x] Recover interrupted disconnect before and after config replacement, with journal and manifest finalization verified by regression tests.
- [x] Test disconnect, ownership conflicts, both tested config-replacement interruption windows, managed-model edit preservation and reconnect behavior with temporary files. Native concurrent-writer and power-loss recovery remain unverified.
