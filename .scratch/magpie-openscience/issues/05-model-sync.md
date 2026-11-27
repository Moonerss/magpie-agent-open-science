# 05: Synchronize managed Magpie models

**What to build:** Open Science exposes the Magpie model catalog through its native picker, preserves exact route IDs, and lets users switch among managed Magpie models without false drift.

**Blocked by:** 04: Connect Open Science through Magpie.

**Status:** resolved (output limits, reasoning variants, modalities and pricing remain unmapped because the supported descriptor contract does not supply them).

- [x] Prefer catalog and selected model values supplied by the supported Agent contract; `/v1/models` polling is not a required path.
- [x] Preserve complete model IDs, including provider/model and routing-group identifiers.
- [x] Map only contract-confirmed display name, context, ref and rate fields; omit unknown values.
- [x] Magpie-selected model updates do not overwrite a conflicting in-app default; a valid managed-provider model choice is accepted.
- [x] Managed provider endpoint, protocol, credential ownership or identity changes are reported as drift/conflict.
- [x] Removed catalog models remain disabled/non-selectable; no silent substitution occurs.
- [x] Test catalog updates, model switching in both control surfaces, routing groups, removals and managed-provider drift.
