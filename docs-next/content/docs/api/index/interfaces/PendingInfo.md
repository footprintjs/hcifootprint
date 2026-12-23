---
title: PendingInfo
---

# Interface: PendingInfo

Defined in: [src/atom/types.ts:2481](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2481)

A fired transition still awaiting its state report.

## Properties

### affordanceId

> **affordanceId**: `string`

Defined in: [src/atom/types.ts:2483](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2483)

***

### does?

> `optional` **does?**: `string`

Defined in: [src/atom/types.ts:2490](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2490)

What the app said this action does, frozen when the fire was recorded —
see [Cause.does](/api/index/interfaces/Cause#does). Carried here so a fire still awaiting its report can
be NAMED after the component that declared it has gone: the row a reader
sees is the one the session minted, not a fresh look at a spec that moved.

***

### firedAt

> **firedAt**: `number`

Defined in: [src/atom/types.ts:2491](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2491)

***

### id

> **id**: `string`

Defined in: [src/atom/types.ts:2482](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2482)
