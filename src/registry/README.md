# registry — the live-binding layer

**Job:** hold what is actually wired *right now*: `affordanceId → the app's real handler`, registered in **groups** (one per component/section) so unmount cleanup is one call.

**Also here:** `registry-key.ts` makes and reads the key a function is registered under (an action, or one row of it), `registration-mark.ts` writes a registration into the structure fingerprint, and `renewals.ts` remembers what was put on the page anew: a function, a pop-up, a page.

**Depends on:** nothing (pure data structure — tests in isolation).
**Used by:** `traverse/` (the session invokes handlers on `fire()`, flags `materialized`, and runs effect-signature inference only over registered ids).

Rules this layer enforces:

- **Last registration wins** per affordance, with a dev warning (React StrictMode double-mounts are expected; real duplicates become visible).
- **A part that stays keeps its function.** While a newer part has one for the same action, the earlier one waits. It is back when the newer one leaves, with what its own part has said of it meanwhile (switched off, busy). A part is known by its group: two that use the same one replace each other, and nothing waits. What a control `holds` is read from the newest part only.
- **`unregisterGroup` only removes what the group currently owns** — a stale unmount can't tear down another component's live binding.
- **No planner-facing strings.** Descriptions, guards, effects, schemas live in the declared graph (`graph/`); registration is `id → function`, keeping runtime code out of the LLM's instruction channel.

See `test/registry.test.ts` — this layer's tests import only this file.
