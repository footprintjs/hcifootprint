---
title: AvailableJourney
---

# Interface: AvailableJourney

Defined in: [src/atom/types.ts:1480](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1480)

## Properties

### description

> **description**: `string`

Defined in: [src/atom/types.ts:1482](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1482)

***

### entryAvailable

> **entryAvailable**: `boolean`

Defined in: [src/atom/types.ts:1489](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1489)

Whether the journey's first step is available right now (on-node + guard).

***

### evidence

> **evidence**: `FilterCondition`[]

Defined in: [src/atom/types.ts:1485](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1485)

***

### id

> **id**: `string`

Defined in: [src/atom/types.ts:1481](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1481)

***

### preconditionPassed

> **preconditionPassed**: `boolean`

Defined in: [src/atom/types.ts:1484](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1484)

***

### preconditionUnevaluable?

> `optional` **preconditionUnevaluable?**: `string`[]

Defined in: [src/atom/types.ts:1487](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1487)

Precondition keys absent from the state view — feasibility unknown, said so.

***

### steps

> **steps**: `string`[]

Defined in: [src/atom/types.ts:1483](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1483)
