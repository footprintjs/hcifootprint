---
title: UpdateOptions
---

# Interface: UpdateOptions

Defined in: [src/atom/types.ts:2444](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2444)

## Properties

### principal?

> `optional` **principal?**: [`Principal`](/api/index/type-aliases/Principal)

Defined in: [src/atom/types.ts:2452](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2452)

***

### stimulus?

> `optional` **stimulus?**: [`StimulusKind`](/api/index/type-aliases/StimulusKind)

Defined in: [src/atom/types.ts:2451](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2451)

Mark the delta as world-initiated. When set, the delta is NEVER
attributed to a pending fired transition — explicit attribution wins.

***

### transitionId?

> `optional` **transitionId?**: `string`

Defined in: [src/atom/types.ts:2446](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2446)

Settle THIS pending transition (precise attribution — preferred over FIFO).
