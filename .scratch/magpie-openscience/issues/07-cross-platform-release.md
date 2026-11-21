# 07: Verify cross-platform compatibility and release evidence

**What to build:** The Open Science agent package has a bounded compatibility matrix and repeatable evidence for installation, connection, model use, conflict handling and restoration across declared local runtime profiles.

**Blocked by:** 05: Synchronize managed Magpie models; 06: Disconnect with ownership-aware recovery.

**Status:** ready-for-agent

- [ ] Record supported Magpie and Open Science Desktop/server version ranges.
- [ ] Verify only declared Windows, macOS and Linux profile fixtures.
- [ ] Verify default runtime roots and explicit server state directories.
- [ ] Verify install, connect, model update, in-app model selection, disconnect and reconnect.
- [ ] Verify multiple candidates, malformed/unsupported config, gateway/model unavailability, concurrent edits and journal recovery.
- [ ] Confirm vendor credentials never enter Open Science config, logs, workspace, provenance, recovery exports or test snapshots.
- [ ] Document local-only scope, restart/reopen notice, manual recovery and fail-closed behavior.
- [ ] Publish accurate community package metadata and support caveats.
