---
title: SessionEvents
---

# Interface: SessionEvents

Defined in: [src/atom/types.ts:933](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L933)

## Properties

### gap

> **gap**: [`GapRecord`](/api/index/interfaces/GapRecord)

Defined in: [src/atom/types.ts:947](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L947)

A new unmet-demand row was recorded (a deep copy).

***

### state

> **state**: `object`

Defined in: [src/atom/types.ts:943](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L943)

A committed state delta landed (the `state` version moved).

#### stateVersion

> **stateVersion**: `number`

#### version

> **version**: `number`

***

### structure

> **structure**: `object`

Defined in: [src/atom/types.ts:945](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L945)

What is on offer changed — a mount or an enable flip — or a journey frame opened or closed.

#### structureVersion

> **structureVersion**: `number`

#### version

> **version**: `number`

***

### transition

> **transition**: [`TransitionRecord`](/api/index/interfaces/TransitionRecord)

Defined in: [src/atom/types.ts:941](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L941)

A new, newly-settled, or newly-corroborated occurrence (a snapshot of the
record). The third case is [TransitionRecord.arrival](/api/index/interfaces/TransitionRecord#arrival) turning
'observed': the record did not change otherwise and the version did not
move, so a consumer counting events per fire sees one more for a fire whose
edge declares `navigatesTo`.
