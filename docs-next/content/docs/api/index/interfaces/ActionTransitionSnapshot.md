---
title: ActionTransitionSnapshot
---

# Interface: ActionTransitionSnapshot

Defined in: [src/action/types.ts:594](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L594)

## Properties

### attribution

> `readonly` **attribution**: [`Attribution`](/api/index/interfaces/Attribution)

Defined in: [src/action/types.ts:631](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L631)

Who this invocation is filed under, and what that claim is worth. Present
on every snapshot — "nobody claimed it" is information. A principal port
or a connection's `invokedBy` gives `'caller-asserted'` (the library
watched the call come through its own door; who stood behind it is the
integrator's word); neither gives basis and principal `'unknown'`.

***

### authority?

> `readonly` `optional` **authority?**: [`ActionAbandonmentAuthority`](/api/index/type-aliases/ActionAbandonmentAuthority)

Defined in: [src/action/types.ts:618](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L618)

***

### captureFailure?

> `readonly` `optional` **captureFailure?**: `"produced"` \| `"error"`

Defined in: [src/action/types.ts:612](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L612)

This historical field could not be captured and is omitted. The actual
capture error is routed to `onInvocationError`; application status and the
original `whenInvoked` outcome are unchanged. No mutable fallback is stored.

***

### coverage

> `readonly` **coverage**: [`BindingCoverage`](/api/index/type-aliases/BindingCoverage)

Defined in: [src/action/types.ts:597](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L597)

***

### effectStatus

> `readonly` **effectStatus**: `"refused"` \| `"verified"` \| `"abandoned"` \| `"unverified"`

Defined in: [src/action/types.ts:599](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L599)

***

### error?

> `readonly` `optional` **error?**: `unknown`

Defined in: [src/action/types.ts:606](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L606)

Plain data is captured like `produced`; opaque errors retain identity.

***

### evidence?

> `readonly` `optional` **evidence?**: `unknown`

Defined in: [src/action/types.ts:613](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L613)

***

### evidenceKind?

> `readonly` `optional` **evidenceKind?**: `string`

Defined in: [src/action/types.ts:616](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L616)

Present exactly when the definition declared `settle.evidence` and the
 effect verified: the governed kind `evidence` is a value of.

***

### input

> `readonly` **input**: [`ActionInvocationInput`](/api/index/type-aliases/ActionInvocationInput)

Defined in: [src/action/types.ts:596](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L596)

***

### invocationStatus

> `readonly` **invocationStatus**: `"performed"` \| `"failed"` \| `"refused"` \| `"pending"`

Defined in: [src/action/types.ts:598](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L598)

***

### lateSettlements?

> `readonly` `optional` **lateSettlements?**: readonly [`ActionLateSettlement`](/api/index/interfaces/ActionLateSettlement)[]

Defined in: [src/action/types.ts:623](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L623)

Settlements that arrived after the terminal, in arrival order. Absent
 when none did — an empty list would claim "we watched and none came",
 which this snapshot cannot know.

***

### produced?

> `readonly` `optional` **produced?**: `unknown`

Defined in: [src/action/types.ts:604](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L604)

Plain records/arrays captured at completion; opaque values retain identity.
Execution's original value remains on `whenInvoked`, not this historical view.

***

### progress?

> `readonly` `optional` **progress?**: [`ActionProgressSnapshot`](/api/index/type-aliases/ActionProgressSnapshot)

Defined in: [src/action/types.ts:619](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L619)

***

### reason?

> `readonly` `optional` **reason?**: `unknown`

Defined in: [src/action/types.ts:617](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L617)

***

### ref

> `readonly` **ref**: [`ActionTransitionRef`](/api/index/interfaces/ActionTransitionRef)

Defined in: [src/action/types.ts:595](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L595)

***

### sessionTransitionId?

> `readonly` `optional` **sessionTransitionId?**: `string`

Defined in: [src/action/types.ts:637](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L637)

The Session's row for this same act: `session.settlementOf(id)` is the
authority on how it ended. Absent on a runtime made without `session`, and
where the Session refused to file the act.
