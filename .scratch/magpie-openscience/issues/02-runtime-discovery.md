# 02: Discover verified Open Science runtime profiles

**What to build:** The adapter identifies exactly one supported local Open Science Desktop or `osd server` runtime and reports whether it is ready to connect, without creating guessed directories or modifying unrelated OpenCode installations.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Resolve the Desktop default platform data directory and local server `--state-dir` / `OSD_STATE_DIR` roots.
- [ ] Treat Desktop and local server as separate compatibility profiles with independent identity, version, schema and reload checks.
- [ ] Require an initialized Open Science runtime and reject directory-name-only matches.
- [ ] Validate every configuration file consumed by the target runtime when `opencode.json` and `opencode.jsonc` coexist.
- [ ] Report missing, unsupported, malformed and multiple-candidate states distinctly; never auto-select among multiple candidates.
- [ ] Do not scan the whole home directory or read Open Science auth files.
- [ ] Verify behavior with temporary-directory fixtures for each declared platform/runtime shape.
