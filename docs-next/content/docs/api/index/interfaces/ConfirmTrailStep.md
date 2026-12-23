---
title: ConfirmTrailStep
---

# Interface: ConfirmTrailStep

Defined in: [src/atom/types.ts:2767](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2767)

One compact row of the run-so-far trail — authored/structural facts only.

## Properties

### outcome

> **outcome**: [`Settlement`](/api/index/type-aliases/Settlement)

Defined in: [src/atom/types.ts:2773](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2773)

Its settlement outcome.

***

### outcomeUnknown?

> `optional` **outcomeUnknown?**: `true`

Defined in: [src/atom/types.ts:2775](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2775)

The app does not know whether it happened — see [TransitionRecord.outcomeUnknown](/api/index/interfaces/TransitionRecord#outcomeunknown).

***

### principal

> **principal**: [`Principal`](/api/index/type-aliases/Principal)

Defined in: [src/atom/types.ts:2771](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2771)

Who did it.

***

### what

> **what**: `string`

Defined in: [src/atom/types.ts:2769](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2769)

The affordance id (fired rows) or a `stimulus:<kind>` label — never runtime text.
