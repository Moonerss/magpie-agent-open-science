# Open Science Magpie agent

This package registers Open Science on Magpie's Agents page and directly wires
Magpie's gateway into the Open Science Desktop bundled OpenCode configuration.
Magpie writes the provider, selected model, and catalog entries into the target
config and uses its own ownership stash to restore those fields on disconnect.

## Support boundary

The direct descriptor targets **Open Science Desktop on Windows**. Magpie's
agent plugin contract expands `$APPDATA` and edits JSON/JSONC config files, so
this descriptor points to the Desktop app's private runtime config. It does not
support macOS/Linux Desktop, `osd server` with a custom state directory, remote
Open Science, or other app versions/layouts. Do not use it with a regular
OpenCode installation. Reopen Open Science after connecting or changing models.

Magpie's descriptor runs in a restricted embedded runtime; it cannot discover
Open Science installations, inspect both configs, validate the runtime marker,
or run `companion.js`. Therefore this package relies on Magpie's file editing and
restore behavior for its supported Desktop path. The agent icon is bundled from
Open Science Desktop's `favicon-32x32.png` as a PNG data URI, so Magpie stores and
displays it locally without depending on a separate icon URL. The standalone
Node companion API remains available for explicit integrations but is not
invoked by Magpie's Agents page.

## Development

Requires Node.js 20 or later; no Bun installation is needed for this package's
tests. Run the test suite with npm:

```sh
npm test
```

The test script uses Node.js's built-in `node:test` runner and has no additional
test dependencies.
