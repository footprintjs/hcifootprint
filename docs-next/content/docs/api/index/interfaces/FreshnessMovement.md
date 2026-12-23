---
title: FreshnessMovement
---

# Interface: FreshnessMovement

Defined in: [src/atom/types.ts:1553](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1553)

ONE THING THAT MOVED UNDER A SERVED ROW — what a freshness refusal names, so a
reader is told the FIELD rather than a conclusion (the shape `GUARD_FAILED`'s
evidence and `TOOL_DISABLED`'s evidence already take).

Key names and page ids only. No value crosses on this wire, and nothing here
is compared against anything: it says a key moved, never that its value is now
wrong.

## Properties

### axis

> **axis**: `"guard"` \| `"writes"` \| `"reads"` \| `"position"`

Defined in: [src/atom/types.ts:1555](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1555)

Which declaration this movement is about.

***

### from?

> `optional` **from?**: `string`

Defined in: [src/atom/types.ts:1561](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1561)

`'position'` only: the page the row was served on.

***

### keys?

> `optional` **keys?**: `string`[]

Defined in: [src/atom/types.ts:1559](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1559)

The state keys that moved, by name. Absent on the `'position'` axis, which has none.

***

### response

> **response**: `"require-ack"` \| `"refuse"`

Defined in: [src/atom/types.ts:1557](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1557)

What this session's policy does about it — the reason the fire was refused.

***

### to?

> `optional` **to?**: `string`

Defined in: [src/atom/types.ts:1563](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1563)

`'position'` only: the page the cursor is on now.
