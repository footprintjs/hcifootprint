---
title: JourneyPlanStep
---

# Interface: JourneyPlanStep

Defined in: [src/atom/types.ts:3170](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3170)

## Properties

### affordanceId

> **affordanceId**: `string`

Defined in: [src/atom/types.ts:3171](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3171)

***

### blockedOn?

> `optional` **blockedOn?**: `FilterCondition`[]

Defined in: [src/atom/types.ts:3182](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3182)

***

### dependsOn

> **dependsOn**: [`DependencyEdge`](/api/index/interfaces/DependencyEdge)[]

Defined in: [src/atom/types.ts:3180](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3180)

***

### description

> **description**: `string`

Defined in: [src/atom/types.ts:3172](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3172)

***

### guardUnevaluated?

> `optional` **guardUnevaluated?**: `string`[]

Defined in: [src/atom/types.ts:3184](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3184)

Guard keys absent from the state view — the step shows 'ready', taken on faith.

***

### humanDecides?

> `optional` **humanDecides?**: `true`

Defined in: [src/atom/types.ts:3195](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3195)

THE DECISION AT THIS STEP IS A PERSON'S — the presence stamp
[AvailableEdge.humanDecides](/api/index/interfaces/AvailableEdge#humandecides) carries, on the plan row, so a serving
layer reads it off the plan instead of re-deriving it per row. Per-step
conditional facts already live here, beside `blockedOn` and
`guardUnevaluated`.

Presence-only, and [StepStatus](/api/index/type-aliases/StepStatus) does NOT grow for it: the hold is a
list membership in a frame result, not a status word.

***

### onNodes

> **onNodes**: `string`[]

Defined in: [src/atom/types.ts:3181](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3181)

***

### status

> **status**: [`StepStatus`](/api/index/type-aliases/StepStatus)

Defined in: [src/atom/types.ts:3179](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3179)

'done' = a fire in the current frame has a successful retained settlement
and its live record is still committed; 'blocked' = guard
fails (see blockedOn); 'ready' = fireable here and now; 'off-node' =
guard passes but the step lives on another page (navigate first).
