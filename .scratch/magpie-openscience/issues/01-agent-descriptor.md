# 01: Register Open Science Agent Descriptor

**What to build:** Installing the community package adds Open Science to Magpie's Agents page. The descriptor follows the supported Magpie version's actual contract and emits connection intent for the companion when filesystem/runtime work is required.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Package metadata registers `magpie.agent` and the community `kind: "agent"` classification.
- [ ] The descriptor consumes only gateway, selected model, catalog or agent metadata actually provided by the supported Magpie contract.
- [ ] The descriptor does not probe Magpie endpoints or assume a universal `gateway/model/models/agent` input shape.
- [ ] The restricted descriptor runs without Node APIs, arbitrary imports, filesystem access or timers.
- [ ] The descriptor emits a versioned connection intent that the companion can consume.
- [ ] Contract fixtures cover actual supported inputs, outputs and lifecycle behavior.
