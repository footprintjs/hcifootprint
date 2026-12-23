---
title: ContextBriefOptions
---

# Interface: ContextBriefOptions

Defined in: [src/atom/types.ts:3264](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3264)

## Properties

### maxTransitions?

> `optional` **maxTransitions?**: `number`

Defined in: [src/atom/types.ts:3268](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3268)

Cap on rendered transitions (default 20); older ones collapse into an omitted count.

***

### sinceVersion?

> `optional` **sinceVersion?**: `number`

Defined in: [src/atom/types.ts:3266](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3266)

Only include transitions created at or after this cursor version (the "since your last turn" cursor).
