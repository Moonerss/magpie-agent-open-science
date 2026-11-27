# 07: Verify cross-platform compatibility and release evidence

**What to build:** The Open Science agent package has a bounded compatibility matrix and repeatable evidence for installation, connection, model use, conflict handling and restoration across declared local runtime profiles.

**Blocked by:** 05: Synchronize managed Magpie models; 06: Disconnect with ownership-aware recovery.

**Status:** in progress — release evidence is limited to package metadata and portable Node fixture tests. Issues 04, 05 and 06 remain unverified/open; this issue does not claim their end-to-end behavior.

- [x] Record declared Magpie and Open Science Desktop/server version ranges (package metadata; not independently validated against vendor releases).
- [x] Verify declared Windows, macOS and Linux profile path fixtures only; no native platform installation/runtime validation was performed.
- [x] Verify default Desktop roots and explicit server state directory precedence/path handling in fixtures.
- [ ] Verify installation and real descriptor-to-companion connect, model update/in-app selection, disconnect and reconnect. Blocked by incomplete 04–06 end-to-end implementation/evidence.
- [ ] Verify runtime gateway/model unavailability and real concurrent edits/journal recovery across platforms. Existing bridge unit fixtures cover malformed config, managed drift, simulated journal conflict and symlink target only; no gateway or cross-platform process tests.
- [ ] Confirm vendor credentials are excluded from logs, workspace, provenance, recovery exports and test snapshots. The descriptor contract excludes upstream credentials; broader end-to-end sinks are not present/verified.
- [x] Document local-only scope, reopen/restart notice, manual recovery and fail-closed behavior within the current implementation boundary.
- [x] Publish package version/support ranges and support caveats in package metadata and README; ranges are declared compatibility targets, not certification.
