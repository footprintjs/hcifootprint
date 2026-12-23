---
title: ContextBrief
---

# Interface: ContextBrief

Defined in: [src/atom/types.ts:3277](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3277)

Token-lean, prompt-ready session context. `text` is built from AUTHORED
strings and structural facts only — state values and payloads never enter
it (the two-string-class invariant extends to history).

## Properties

### frame

> **frame**: [`JourneyFrame`](/api/index/interfaces/JourneyFrame) \| `null`

Defined in: [src/atom/types.ts:3280](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3280)

***

### node

> **node**: `string`

Defined in: [src/atom/types.ts:3278](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3278)

***

### text

> **text**: `string`

Defined in: [src/atom/types.ts:3281](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3281)

***

### version

> **version**: `number`

Defined in: [src/atom/types.ts:3279](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3279)
