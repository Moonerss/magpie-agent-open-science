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
validation on those operating systems. The repository does not certify every
version in the declared ranges or verify native Open Science installations,
gateway/model availability, process reload behavior, or crash/power-loss
behavior on all platforms. The companion does not probe or health-check Magpie.

The supported scope is a local Open Science Desktop instance or local `osd
server`. Connecting does not stop or restart a running process. Reopen Desktop
after a connection change; restart a local server. If a write is interrupted,
the bridge requires explicit `recover()` before further mutation. On malformed,
unsupported, symlinked, ambiguous, drifted, or concurrently changed targets, it
refuses the unsafe mutation and retains available backup/journal recovery
material. Inspect and preserve the original backup and ownership/journal files;
resolve conflicts manually rather than deleting artifacts or forcing a
whole-file restore. Gateway keys are persisted as the OpenCode custom provider
credential; upstream vendor credentials are not accepted as descriptor input.

## Companion API

Import `connectOpenScience(intent, options)` from `companion.js` and pass the
versioned object returned by the descriptor's `connect(input)` method. This
companion API performs no gateway request or health check.

```js
import { connect } from "./openscience.agent.js";
import { connectOpenScience } from "./companion.js";

const intent = connect(magpieInjectedInput);
const result = connectOpenScience(intent, {
  profile: "desktop", // or "server"
  // For osd server, provide the actual explicit state directory, or rely on
  // OSD_STATE_DIR from the process environment.
});
```

Desktop discovery uses platform app data; server discovery uses explicit
`stateDir` before `OSD_STATE_DIR` and never falls back to Desktop paths.
Optional `candidateRoots` are caller-provided candidate sets; multiple verified
candidates return `ambiguous` rather than choosing one. An optional `stateDir`
selects the companion's durable bridge metadata location. The API returns
`connected` or `updated` with the profile, reload requirement, and an action to
reopen Desktop or restart the local server. Failures return explicit `missing`,
`unsupported`, `malformed`, `ambiguous`, `conflict`, or `write-failed` statuses
with a next step. It never starts/stops processes. Reconnection errors including
a held bridge lock map to `conflict`; resolve ownership/write issues before
retrying. Do not serialize the connection intent or gateway key to logs.

The intent schema is version 1 and consists only of `agent: "openscience"`,
`gateway: { v1, key }`, and optional `model`, `models`, and `agentMetadata` from
the installed Magpie contract. The bridge persists the Magpie gateway key as
OpenCode's provider credential, never an upstream vendor credential.

## Development

Requires Node.js 20 or later; no Bun installation is needed for this package's
tests. Run the test suite with npm:

```sh
npm test
```

The test script uses Node.js's built-in `node:test` runner and has no additional
test dependencies.
