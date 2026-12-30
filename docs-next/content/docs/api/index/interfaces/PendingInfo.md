---
title: PendingInfo
---

# Interface: PendingInfo

Defined in: [src/atom/types.ts:1890](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1890)

A fired transition still awaiting its state report.

## Properties

### affordanceId

> **affordanceId**: `string`

Defined in: [src/atom/types.ts:1892](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1892)

***

### does?

> `optional` **does?**: `string`

Defined in: [src/atom/types.ts:1899](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1899)

What the app said this action does, frozen when the fire was recorded —
see [Cause.does](/api/index/interfaces/Cause#does). Carried here so a fire still awaiting its report can
be NAMED after the component that declared it has gone: the row a reader
sees is the one the session minted, not a fresh look at a spec that moved.

***

### firedAt

> **firedAt**: `number`

Defined in: [src/atom/types.ts:1900](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1900)

***

### id

> **id**: `string`

Defined in: [src/atom/types.ts:1891](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1891)
