---
title: ActionTransitionSnapshot
---

# Interface: ActionTransitionSnapshot

Defined in: [src/action/types.ts:698](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L698)

## Properties

### attribution

> `readonly` **attribution**: [`Attribution`](/api/index/interfaces/Attribution)

Defined in: [src/action/types.ts:735](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L735)

Who this invocation is filed under, and what that claim is worth. Present
on every snapshot — "nobody claimed it" is information. A principal port
or a connection's `invokedBy` gives `'caller-asserted'` (the library
watched the call come through its own door; who stood behind it is the
integrator's word); neither gives basis and principal `'unknown'`.

***

### authority?

> `readonly` `optional` **authority?**: [`ActionAbandonmentAuthority`](/api/index/type-aliases/ActionAbandonmentAuthority)

Defined in: [src/action/types.ts:722](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L722)

***

### captureFailure?

> `readonly` `optional` **captureFailure?**: `"produced"` \| `"error"`

Defined in: [src/action/types.ts:716](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L716)

This historical field could not be captured and is omitted. The actual
capture error is routed to `onInvocationError`; application status and the
original `whenInvoked` outcome are unchanged. No mutable fallback is stored.

***

### coverage

> `readonly` **coverage**: [`BindingCoverage`](/api/index/type-aliases/BindingCoverage)

Defined in: [src/action/types.ts:701](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L701)

***

### effectStatus

> `readonly` **effectStatus**: `"refused"` \| `"verified"` \| `"abandoned"` \| `"unverified"`

Defined in: [src/action/types.ts:703](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L703)

***

### error?

> `readonly` `optional` **error?**: `unknown`

Defined in: [src/action/types.ts:710](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L710)

Plain data is captured like `produced`; opaque errors retain identity.

***

### evidence?

> `readonly` `optional` **evidence?**: `unknown`

Defined in: [src/action/types.ts:717](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L717)

***

### evidenceKind?

> `readonly` `optional` **evidenceKind?**: `string`

Defined in: [src/action/types.ts:720](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L720)

Present exactly when the definition declared `settle.evidence` and the
 effect verified: the governed kind `evidence` is a value of.

***

### input

> `readonly` **input**: [`ActionInvocationInput`](/api/index/type-aliases/ActionInvocationInput)

Defined in: [src/action/types.ts:700](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L700)

***

### invocationStatus

> `readonly` **invocationStatus**: `"performed"` \| `"failed"` \| `"refused"` \| `"pending"`

Defined in: [src/action/types.ts:702](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L702)

***

### lateSettlements?

> `readonly` `optional` **lateSettlements?**: readonly [`ActionLateSettlement`](/api/index/interfaces/ActionLateSettlement)[]

Defined in: [src/action/types.ts:727](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L727)

Settlements that arrived after the terminal, in arrival order. Absent
 when none did — an empty list would claim "we watched and none came",
 which this snapshot cannot know.

***

### produced?

> `readonly` `optional` **produced?**: `unknown`

Defined in: [src/action/types.ts:708](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L708)

Plain records/arrays captured at completion; opaque values retain identity.
Execution's original value remains on `whenInvoked`, not this historical view.

***

### progress?

> `readonly` `optional` **progress?**: [`ActionProgressSnapshot`](/api/index/type-aliases/ActionProgressSnapshot)

Defined in: [src/action/types.ts:723](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L723)

***

### reason?

> `readonly` `optional` **reason?**: `unknown`

Defined in: [src/action/types.ts:721](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L721)

***

### ref

> `readonly` **ref**: [`ActionTransitionRef`](/api/index/interfaces/ActionTransitionRef)

Defined in: [src/action/types.ts:699](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L699)

***

### sessionTransitionId?

> `readonly` `optional` **sessionTransitionId?**: `string`

Defined in: [src/action/types.ts:741](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L741)

The Session's row for this same act: `session.settlementOf(id)` is the
authority on how it ended. Absent on a runtime made without `session`, and
where the Session refused to file the act.
