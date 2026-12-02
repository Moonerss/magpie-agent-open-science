# 01: Register Open Science Agent Descriptor

**What to build:** Installing the community package adds Open Science to Magpie's Agents page. The descriptor follows the supported Magpie version's actual contract and emits connection intent for the companion when filesystem/runtime work is required.

**Blocked by:** None (can start immediately).

**Status:** resolved (repository fixtures cover the implemented descriptor contract shape; the pinned upstream Magpie release contract has not been independently validated against a live release).

- [x] Package metadata registers `magpie.agent` and the community `kind: "agent"` classification.
- [x] The descriptor consumes only gateway, selected model, catalog or agent metadata represented by this package's supported-contract fixture.
- [x] The descriptor does not probe Magpie endpoints or assume a universal `gateway/model/models/agent` input shape beyond its pinned package-specific adapter contract.
- [x] The restricted descriptor runs without Node APIs, arbitrary imports, filesystem access or timers.
- [x] The descriptor emits a versioned connection intent consumed by the companion.
- [x] Fixtures cover package-specific descriptor inputs/outputs and omission behavior; the companion lifecycle is covered by separate companion tests. Live upstream Magpie contract validation remains release evidence.
