---
title: AvailableJourney
---

# Interface: AvailableJourney

Defined in: [src/atom/types.ts:1913](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1913)

## Properties

### description

> **description**: `string`

Defined in: [src/atom/types.ts:1915](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1915)

***

### entryAvailable

> **entryAvailable**: `boolean`

Defined in: [src/atom/types.ts:1922](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1922)

Whether the journey's first step is available right now (on-node + guard).

***

### evidence

> **evidence**: `FilterCondition`[]

Defined in: [src/atom/types.ts:1918](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1918)

***

### id

> **id**: `string`

Defined in: [src/atom/types.ts:1914](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1914)

***

### preconditionPassed

> **preconditionPassed**: `boolean`

Defined in: [src/atom/types.ts:1917](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1917)

***

### preconditionUnevaluable?

> `optional` **preconditionUnevaluable?**: `string`[]

Defined in: [src/atom/types.ts:1920](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1920)

Precondition keys absent from the state view — feasibility unknown, said so.

***

### steps

> **steps**: `string`[]

Defined in: [src/atom/types.ts:1916](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1916)
