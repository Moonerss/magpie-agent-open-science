# 07: Verify cross-platform compatibility and release evidence

**What to build:** The Open Science agent package has a bounded compatibility matrix and repeatable evidence for installation, connection, model use, conflict handling and restoration across declared local runtime profiles.

**Blocked by:** 05: Synchronize managed Magpie models; 06: Disconnect with ownership-aware recovery.

**Status:** in progress — tickets 05 and 06 are resolved and ticket 04 remains in progress as recorded there; this ticket's live/native release evidence remains open. Portable Node fixtures and package declarations are not vendor certification or native platform validation.

- [x] Record declared Magpie and Open Science Desktop/server version ranges (package metadata; not independently validated against vendor releases).
- [x] Verify declared Windows, macOS and Linux profile path fixtures only; no native platform installation/runtime validation was performed.
- [x] Verify default Desktop roots and explicit server state directory precedence/path handling in fixtures.
- [ ] Verify installation and live descriptor-to-companion connect, model update/in-app selection, disconnect and reconnect. Current unit tests call the descriptor and companion APIs directly over synthetic runtime fixtures, so Magpie-to-companion invocation remains unproven; native installations are also untested.
- [ ] Verify gateway/model unavailability and native concurrent-edit/journal recovery behavior across supported platforms. The bridge can surface config conflicts but has no contract-provided gateway health signal; concurrency tests simulate journal/drift states rather than an actual simultaneous writer.
- [ ] Confirm vendor credentials are excluded from logs, workspace, provenance, recovery exports and test snapshots. The descriptor contract excludes upstream credentials; broader end-to-end sinks are not present/verified.
- [x] Document local-only scope, reopen/restart notice, manual recovery and fail-closed behavior within the current implementation boundary.
- [x] Publish package version/support ranges and support caveats in package metadata and README; ranges are declared compatibility targets, not certification.
