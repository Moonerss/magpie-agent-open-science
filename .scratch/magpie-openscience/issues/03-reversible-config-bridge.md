# 03: Build reversible OpenCode configuration bridge

**What to build:** After a verified runtime is selected, the adapter can connect, update and disconnect a Magpie provider while changing only owned OpenCode settings, preserving unrelated edits, and retaining recovery data.

**Blocked by:** 02: Discover verified Open Science runtime profiles.

**Status:** in progress (bridge and unit coverage implemented; mutation-path fingerprint coverage, preservation of all possible user-managed model fields, and genuine concurrent-write testing remain open).

- [x] Parse and validate JSON and JSONC configs, including comments, trailing commas, UTF-8 BOM and validating both config files when both are present (runtime discovery handles the two-file validation).
- [x] Write the repository's documented OpenCode custom provider/model/default schema; live target-version confirmation remains a release limitation.
- [x] Before first connection, preserve complete original config bytes in the explicitly supplied external state directory and create an ownership manifest.
- [x] Merge adapter-owned provider, model and default fields without replacing unrelated settings; disconnect restores owned values while preserving safe unrelated edits.
- [x] Serialize bridge operations with a lock and journal; use same-directory temporary replacement and file fsync (portable directory-sync/power-loss guarantees are not claimed).
- [ ] Re-read and fingerprint config before each config replacement; real concurrent edit races and all artifact/recovery mutation paths are not yet demonstrated.
- [x] Disconnect restores original adapter-owned values, preserves unrelated current edits, accepts valid in-app managed-model selections, and restores overlapping pre-existing model IDs.
- [x] On managed identity/endpoint/protocol/credential conflicts or unsafe recovery states, retain recovery material and stop without overwriting.
- [x] Reject malformed configs, symlink/non-regular config targets and unsupported schema markers.
- [ ] Test connect/update/disconnect and simulated journal recovery, malformed config, drift, symlinks and model restoration with temporary files. Tests do not yet cover accepted edits to managed model fields or every interruption point; true simultaneous writer races remain unverified.
