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

## Development

Requires Node.js 20 or later; no Bun installation is needed for this package's
tests. Run the test suite with npm:

```sh
npm test
```

The test script uses Node.js's built-in `node:test` runner and has no additional
test dependencies.
