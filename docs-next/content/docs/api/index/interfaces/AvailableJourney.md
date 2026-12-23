---
title: AvailableJourney
---

# Interface: AvailableJourney

Defined in: [src/atom/types.ts:1914](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1914)

## Properties

### description

> **description**: `string`

Defined in: [src/atom/types.ts:1916](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1916)

***

### entryAvailable

> **entryAvailable**: `boolean`

Defined in: [src/atom/types.ts:1923](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1923)

Whether the journey's first step is available right now (on-node + guard).

***

### evidence

> **evidence**: `FilterCondition`[]

Defined in: [src/atom/types.ts:1919](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1919)

***

### id

> **id**: `string`

Defined in: [src/atom/types.ts:1915](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1915)

***

### preconditionPassed

> **preconditionPassed**: `boolean`

Defined in: [src/atom/types.ts:1918](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1918)

***

### preconditionUnevaluable?

> `optional` **preconditionUnevaluable?**: `string`[]

Defined in: [src/atom/types.ts:1921](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1921)

Precondition keys absent from the state view — feasibility unknown, said so.

***

### steps

> **steps**: `string`[]

Defined in: [src/atom/types.ts:1917](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1917)
