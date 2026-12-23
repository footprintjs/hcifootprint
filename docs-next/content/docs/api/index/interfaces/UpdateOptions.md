---
title: UpdateOptions
---

# Interface: UpdateOptions

Defined in: [src/atom/types.ts:2442](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2442)

## Properties

### principal?

> `optional` **principal?**: [`Principal`](/api/index/type-aliases/Principal)

Defined in: [src/atom/types.ts:2450](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2450)

***

### stimulus?

> `optional` **stimulus?**: [`StimulusKind`](/api/index/type-aliases/StimulusKind)

Defined in: [src/atom/types.ts:2449](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2449)

Mark the delta as world-initiated. When set, the delta is NEVER
attributed to a pending fired transition — explicit attribution wins.

***

### transitionId?

> `optional` **transitionId?**: `string`

Defined in: [src/atom/types.ts:2444](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2444)

Settle THIS pending transition (precise attribution — preferred over FIFO).
