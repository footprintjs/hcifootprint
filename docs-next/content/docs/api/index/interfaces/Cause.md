---
title: Cause
---

# Interface: Cause

Defined in: [src/atom/types.ts:51](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L51)

Why a transition exists.
- `fired`   — an affordance was fired through the driver (guard-checked).
- `stimulus`— the world moved without an offered edge (back button, server
              push, session expiry). Recorded, never silent.

## Properties

### affordanceId?

> `optional` **affordanceId?**: `string`

Defined in: [src/atom/types.ts:55](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L55)

Set when kind === 'fired'.

***

### does?

> `optional` **does?**: `string`

Defined in: [src/atom/types.ts:75](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L75)

THE AUTHORED SENTENCE FOR THAT ACTION, FROZEN AT THIS MOMENT — the
affordance's own `does`, copied off the spec as this row was minted.

A NAME IS EVIDENCE CAPTURED AT ITS MOMENT, and this field is that law
written down. To look the id up in the spec AS IT STANDS WHEN YOU READ is a
different question, and it has a different answer the instant a component
unmounts. THE FIELD FAILURE: a compose pane mount-declares `send`, an agent
fires it, the pane unmounts; the merged spec drops the id, and the history
then calls a genuinely-fired action one that this app does not have.

PRESENCE-ONLY, and absence is a fact rather than a gap: this row's action was NOT declared at the moment the row was
made — which is exactly what a refused fire of an id the graph never had should say — or it was a press on one row of
a list, and only another row has said what it does.

IT COMES FROM THE SPEC AND NOWHERE ELSE. Never from a fire's arguments,
never from a payload, never from a caller's string: this is the authored
channel, and caller text has no way into it.

***

### inferred?

> `optional` **inferred?**: `boolean`

Defined in: [src/atom/types.ts:83](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L83)

True when the attribution was GUESSED rather than observed: an unattributed delta matched exactly one registered
affordance's declared writes, or the app called one contextful function that stands for several actions, and the
newest one is named. Honesty marker — never laundered as fact.

***

### kind

> **kind**: `"fired"` \| `"stimulus"`

Defined in: [src/atom/types.ts:52](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L52)

***

### principal

> **principal**: [`Principal`](/api/index/type-aliases/Principal)

Defined in: [src/atom/types.ts:53](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L53)

***

### stimulus?

> `optional` **stimulus?**: [`StimulusKind`](/api/index/type-aliases/StimulusKind)

Defined in: [src/atom/types.ts:77](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L77)

Set when kind === 'stimulus'.
