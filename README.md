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
