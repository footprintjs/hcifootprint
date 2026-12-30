---
title: ReportGapOptions
---

# Interface: ReportGapOptions

Defined in: [src/atom/types.ts:2037](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2037)

## Properties

### actionsMayBeStale?

> `optional` **actionsMayBeStale?**: `boolean`

Defined in: [src/atom/types.ts:2055](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2055)

This row also says the ACTIONS ON OFFER may be out of date — the source they
come from could not be re-read, so what is being served is from before that.

Every other 'reported' row is triage for the app (unmet demand, read from
[Session.gaps](/api/index/classes/Session#gaps) / [Session.onGap](/api/index/classes/Session#ongap)); this one is a fact about the
actions on the screen: a broken read, after which the session goes on with the
list from before it.

Use it for exactly that: a row that marks itself this way while the list is
fine spends the one word the library keeps for saying the room may have moved.

***

### note?

> `optional` **note?**: `string`

Defined in: [src/atom/types.ts:2041](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2041)

***

### principal?

> `optional` **principal?**: [`Principal`](/api/index/type-aliases/Principal)

Defined in: [src/atom/types.ts:2042](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2042)

***

### reason?

> `optional` **reason?**: [`GapReason`](/api/index/type-aliases/GapReason)

Defined in: [src/atom/types.ts:2040](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2040)

***

### request

> **request**: `string`

Defined in: [src/atom/types.ts:2039](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2039)

The ask that could not be served (length-capped to stay token-lean).
