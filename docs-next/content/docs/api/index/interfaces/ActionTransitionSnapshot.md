---
title: ActionTransitionSnapshot
---

# Interface: ActionTransitionSnapshot

Defined in: [src/action/types.ts:687](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L687)

## Properties

### attribution

> `readonly` **attribution**: [`Attribution`](/api/index/interfaces/Attribution)

Defined in: [src/action/types.ts:724](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L724)

Who this invocation is filed under, and what that claim is worth. Present
on every snapshot — "nobody claimed it" is information. A principal port
or a connection's `invokedBy` gives `'caller-asserted'` (the library
watched the call come through its own door; who stood behind it is the
integrator's word); neither gives basis and principal `'unknown'`.

***

### authority?

> `readonly` `optional` **authority?**: [`ActionAbandonmentAuthority`](/api/index/type-aliases/ActionAbandonmentAuthority)

Defined in: [src/action/types.ts:711](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L711)

***

### captureFailure?

> `readonly` `optional` **captureFailure?**: `"produced"` \| `"error"`

Defined in: [src/action/types.ts:705](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L705)

This historical field could not be captured and is omitted. The actual
capture error is routed to `onInvocationError`; application status and the
original `whenInvoked` outcome are unchanged. No mutable fallback is stored.

***

### coverage

> `readonly` **coverage**: [`BindingCoverage`](/api/index/type-aliases/BindingCoverage)

Defined in: [src/action/types.ts:690](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L690)

***

### effectStatus

> `readonly` **effectStatus**: `"refused"` \| `"verified"` \| `"abandoned"` \| `"unverified"`

Defined in: [src/action/types.ts:692](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L692)

***

### error?

> `readonly` `optional` **error?**: `unknown`

Defined in: [src/action/types.ts:699](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L699)

Plain data is captured like `produced`; opaque errors retain identity.

***

### evidence?

> `readonly` `optional` **evidence?**: `unknown`

Defined in: [src/action/types.ts:706](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L706)

***

### evidenceKind?

> `readonly` `optional` **evidenceKind?**: `string`

Defined in: [src/action/types.ts:709](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L709)

Present exactly when the definition declared `settle.evidence` and the
 effect verified: the governed kind `evidence` is a value of.

***

### input

> `readonly` **input**: [`ActionInvocationInput`](/api/index/type-aliases/ActionInvocationInput)

Defined in: [src/action/types.ts:689](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L689)

***

### invocationStatus

> `readonly` **invocationStatus**: `"performed"` \| `"failed"` \| `"refused"` \| `"pending"`

Defined in: [src/action/types.ts:691](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L691)

***

### lateSettlements?

> `readonly` `optional` **lateSettlements?**: readonly [`ActionLateSettlement`](/api/index/interfaces/ActionLateSettlement)[]

Defined in: [src/action/types.ts:716](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L716)

Settlements that arrived after the terminal, in arrival order. Absent
 when none did — an empty list would claim "we watched and none came",
 which this snapshot cannot know.

***

### produced?

> `readonly` `optional` **produced?**: `unknown`

Defined in: [src/action/types.ts:697](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L697)

Plain records/arrays captured at completion; opaque values retain identity.
Execution's original value remains on `whenInvoked`, not this historical view.

***

### progress?

> `readonly` `optional` **progress?**: [`ActionProgressSnapshot`](/api/index/type-aliases/ActionProgressSnapshot)

Defined in: [src/action/types.ts:712](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L712)

***

### reason?

> `readonly` `optional` **reason?**: `unknown`

Defined in: [src/action/types.ts:710](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L710)

***

### ref

> `readonly` **ref**: [`ActionTransitionRef`](/api/index/interfaces/ActionTransitionRef)

Defined in: [src/action/types.ts:688](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L688)
