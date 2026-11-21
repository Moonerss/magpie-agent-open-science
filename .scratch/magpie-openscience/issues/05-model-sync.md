# 05: Synchronize managed Magpie models

**What to build:** Open Science exposes the Magpie model catalog through its native picker, preserves exact route IDs, and lets users switch among managed Magpie models without false drift.

**Blocked by:** 04: Connect Open Science through Magpie.

**Status:** ready-for-agent

- [ ] Prefer catalog and selected model values supplied by the supported Agent contract; `/v1/models` polling is not a required path.
- [ ] Preserve complete model IDs, including provider/model and routing-group identifiers.
- [ ] Map known display name, context/output limits, reasoning variants, input/output modalities and pricing; omit unknown values.
- [ ] Magpie Agents-page model changes update the Open Science default only when the supported contract exposes that control and no conflicting in-app choice would be overwritten.
- [ ] A valid model selection inside Open Science under the managed provider is accepted as normal behavior.
- [ ] Managed provider endpoint, protocol, credential ownership or identity changes are reported as drift/conflict.
- [ ] Removed catalog models remain unavailable or non-selectable; no silent substitution occurs.
- [ ] Test catalog updates, model switching in both control surfaces, routing groups, removals and managed-provider drift.
