---
title: ContextBriefOptions
---

# Interface: ContextBriefOptions

Defined in: [src/atom/types.ts:3265](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3265)

## Properties

### maxTransitions?

> `optional` **maxTransitions?**: `number`

Defined in: [src/atom/types.ts:3269](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3269)

Cap on rendered transitions (default 20); older ones collapse into an omitted count.

***

### sinceVersion?

> `optional` **sinceVersion?**: `number`

Defined in: [src/atom/types.ts:3267](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3267)

Only include transitions created at or after this cursor version (the "since your last turn" cursor).
