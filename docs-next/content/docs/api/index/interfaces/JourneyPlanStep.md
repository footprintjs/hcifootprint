---
title: JourneyPlanStep
---

# Interface: JourneyPlanStep

Defined in: [src/atom/types.ts:2172](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2172)

## Properties

### affordanceId

> **affordanceId**: `string`

Defined in: [src/atom/types.ts:2173](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2173)

***

### blockedOn?

> `optional` **blockedOn?**: `FilterCondition`[]

Defined in: [src/atom/types.ts:2184](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2184)

***

### dependsOn

> **dependsOn**: [`DependencyEdge`](/api/index/interfaces/DependencyEdge)[]

Defined in: [src/atom/types.ts:2182](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2182)

***

### description

> **description**: `string`

Defined in: [src/atom/types.ts:2174](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2174)

***

### guardUnevaluated?

> `optional` **guardUnevaluated?**: `string`[]

Defined in: [src/atom/types.ts:2186](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2186)

Guard keys absent from the state view — the step shows 'ready', taken on faith.

***

### humanDecides?

> `optional` **humanDecides?**: `true`

Defined in: [src/atom/types.ts:2195](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2195)

THE DECISION AT THIS STEP IS A PERSON'S — the presence stamp
[AvailableEdge.humanDecides](/api/index/interfaces/AvailableEdge#humandecides) carries, on the plan row, beside
`blockedOn` and `guardUnevaluated`.

Presence-only, and [StepStatus](/api/index/type-aliases/StepStatus) does NOT grow for it: whose decision it
is says nothing of how far the step has come.

***

### onNodes

> **onNodes**: `string`[]

Defined in: [src/atom/types.ts:2183](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2183)

***

### status

> **status**: [`StepStatus`](/api/index/type-aliases/StepStatus)

Defined in: [src/atom/types.ts:2181](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2181)

'done' = a fire in the current frame has a successful retained settlement
and its live record is still committed; 'blocked' = guard
fails (see blockedOn); 'ready' = fireable here and now; 'off-node' =
guard passes but the step lives on another page (navigate first).
