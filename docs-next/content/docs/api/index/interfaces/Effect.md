---
title: Effect
---

# Interface: Effect

Defined in: [src/atom/types.ts:222](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L222)

## Properties

### navigatesTo?

> `optional` **navigatesTo?**: `string`

Defined in: [src/atom/types.ts:249](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L249)

Page this affordance claims to move to. Reconciled by sync().

***

### reads?

> `optional` **reads?**: `string`[]

Defined in: [src/atom/types.ts:247](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L247)

State keys this affordance's OUTCOME DEPENDS ON — the read side of the same
declaration, and the half that was missing.

An app could always say what a control CHANGES and never what it is ABOUT.
Declare it and the row carries it ([AvailableEdge.reads](/api/index/interfaces/AvailableEdge#reads)), and an
action list knows by it which changes an agent has to have seen before it
presses this control.

NOT the guard. `guard` keys are the PRECONDITION read set — whether the
control is on offer at all — and they are already served as `evidence`.
These are the keys whose values the outcome is computed FROM: a "settle the
claim" button guarded on `claim.stage` may compute its amount from
`order.total`, and it is the second one that nobody could guess.

DECLARED, NEVER INFERRED. The library does not read your handler, guess
from co-occurrence, or promote a guard key. Which keys matter is meaning,
and meaning stays on the app's side of the seam — the same law `writes`
lives under. An app that declares nothing here serves rows without it.

Key NAMES only. No value crosses on this wire.

***

### writes?

> `optional` **writes?**: `string`[]

Defined in: [src/atom/types.ts:224](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L224)

State keys this affordance claims to change. Verified at settlement.
