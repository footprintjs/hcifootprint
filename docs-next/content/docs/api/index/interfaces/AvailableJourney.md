---
title: AvailableJourney
---

# Interface: AvailableJourney

Defined in: [src/atom/types.ts:1915](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1915)

## Properties

### description

> **description**: `string`

Defined in: [src/atom/types.ts:1917](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1917)

***

### entryAvailable

> **entryAvailable**: `boolean`

Defined in: [src/atom/types.ts:1924](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1924)

Whether the journey's first step is available right now (on-node + guard).

***

### evidence

> **evidence**: `FilterCondition`[]

Defined in: [src/atom/types.ts:1920](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1920)

***

### id

> **id**: `string`

Defined in: [src/atom/types.ts:1916](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1916)

***

### preconditionPassed

> **preconditionPassed**: `boolean`

Defined in: [src/atom/types.ts:1919](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1919)

***

### preconditionUnevaluable?

> `optional` **preconditionUnevaluable?**: `string`[]

Defined in: [src/atom/types.ts:1922](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1922)

Precondition keys absent from the state view — feasibility unknown, said so.

***

### steps

> **steps**: `string`[]

Defined in: [src/atom/types.ts:1918](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1918)
