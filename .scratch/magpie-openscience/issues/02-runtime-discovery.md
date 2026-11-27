# 02: Discover verified Open Science runtime profiles

**What to build:** The adapter identifies exactly one supported local Open Science Desktop or `osd server` runtime and reports whether it is ready to connect, without creating guessed directories or modifying unrelated OpenCode installations.

**Blocked by:** None (can start immediately).

**Status:** resolved (portable path/runtime fixtures only; not native validation on Windows, macOS or Linux).

- [x] Resolve the Desktop default platform data directory and local server `--state-dir` / `OSD_STATE_DIR` roots in portable fixtures.
- [x] Treat Desktop and local server as separate compatibility profiles with independent identity, version, schema and reload checks.
- [x] Require an initialized runtime marker and expected structure; reject directory-name-only matches.
- [x] Validate both JSON and JSONC files when both are present, matching the documented target behavior.
- [x] Report missing, unsupported, malformed and multiple-candidate states distinctly; never auto-select among multiple valid candidates.
- [x] Do not scan the whole home directory or read Open Science auth files.
- [x] Verify declared platform root construction and runtime shapes with temporary fixtures; native OS/app validation remains outside this issue's completed evidence.
