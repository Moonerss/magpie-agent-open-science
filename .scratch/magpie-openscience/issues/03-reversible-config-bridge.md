# 03: Build reversible OpenCode configuration bridge

**What to build:** After a verified runtime is selected, the adapter can connect, update and disconnect a Magpie provider while changing only owned OpenCode settings, preserving unrelated edits, and retaining recovery data.

**Blocked by:** 02: Discover verified Open Science runtime profiles.

**Status:** ready-for-agent

- [ ] Parse and validate JSON and JSONC configs, including comments, trailing commas, UTF-8 BOM and both config files present.
- [ ] Write the current supported OpenCode provider/model/default schema confirmed by fixtures.
- [ ] Before the first connection write, preserve complete original bytes outside the workspace and create an ownership manifest.
- [ ] Atomically merge adapter-owned provider, model and default fields without replacing unrelated settings.
- [ ] Serialize bridge operations with a lock and use a durable journal for interrupted writes.
- [ ] Re-read and fingerprint the target before every mutation; detect concurrent edits.
- [ ] On disconnect, restore original adapter-owned values while retaining unrelated current changes.
- [ ] If managed fields changed incompatibly or a safe merge is impossible, retain recovery artifacts and stop without overwriting.
- [ ] Reject malformed files, symlink/non-regular config targets and unsupported schemas.
- [ ] Test connect, update, merged disconnect, concurrent edits and interrupted recovery using temporary files.
