# Open Science Magpie agent

This package registers Open Science on Magpie's Agents page. Its restricted
descriptor translates only values supplied by the supported Magpie agent
contract into a versioned `connectionIntent`. A companion adapter consumes that
intent to discover and update Open Science's app-private OpenCode runtime.

Supported Magpie range: `>=0.1.4637 <0.2.0`.

The descriptor does not probe Magpie endpoints, read files, start processes, or
assume fields that the contract did not provide. Gateway URLs, gateway keys,
selected model IDs, catalog IDs, and known catalog metadata are preserved as
received. Upstream vendor credentials are never accepted as descriptor input.
The companion runtime resolver accepts only the verified Open Science profile
layout. Desktop uses the platform app-data root; `osd server` uses explicit
`--state-dir` before `OSD_STATE_DIR`. It requires the bundled `osd-plugin` marker,
the app-private runtime directory structure, and valid OpenCode JSON/JSONC
configuration. It does not create directories, scan the home directory, or read
auth files.

## Compatibility and support boundary

| Surface | Declared target | Evidence and limitation |
| --- | --- | --- |
| Magpie | `>=0.1.4637 <0.2.0` | Package contract target; not a certification of every release in the range. |
| Open Science Desktop | `>=0.7.0 <0.8.0` | Package target; portable fixtures exercise Windows (`APPDATA`), macOS (Library/Application Support), and Linux (`XDG_DATA_HOME` or `~/.local/share`) root construction and a synthetic 0.7.x runtime marker. No native app installation was tested. |
| Open Science server | `>=0.7.0 <0.8.0` | Package target; fixture covers explicit state directory precedence over `OSD_STATE_DIR`. This is local state only; remote servers are unsupported. |
| OpenCode configuration bridge | JSON/JSONC with OpenCode schema | Temporary-file tests cover preservation, simulated connect/update/disconnect, malformed config, drift, symlink rejection, and journal conflict. They are unit fixtures, not a live Open Science integration. |

The tested Windows/macOS/Linux values are portable path/schema fixtures, not
validation on those operating systems. The current repository does not prove
installation or an end-to-end Magpie descriptor-to-companion flow, gateway or
model availability, in-app model switching, process restart behavior, disconnect
and reconnect, or real concurrent-write recovery. Issues 04, 05, and 06 remain
open; do not treat this package as having those release guarantees.

The supported scope is a local Open Science Desktop instance or local `osd
server`. Connecting does not stop or restart a running process. Reopen Desktop
after a connection change; restart a local server. If a write is interrupted,
the bridge requires explicit `recover()` before further mutation. On malformed,
unsupported, symlinked, ambiguous, drifted, or concurrently changed targets, it
refuses the unsafe mutation and retains available backup/journal recovery
material. Inspect and preserve the original backup and ownership/journal files;
resolve the conflict manually rather than deleting artifacts or forcing a
whole-file restore. Upstream vendor credentials are not descriptor inputs, but
their absence from every end-to-end log, workspace, provenance, and recovery
export has not been validated.

## Development

Requires Node.js 20 or later; no Bun installation is needed for this package's
tests. Run the test suite with npm:

```sh
npm test
```

The test script uses Node.js's built-in `node:test` runner and has no additional
test dependencies.
