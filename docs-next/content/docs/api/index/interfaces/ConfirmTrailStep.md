---
title: ConfirmTrailStep
---

# Interface: ConfirmTrailStep

Defined in: [src/atom/types.ts:2766](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2766)

One compact row of the run-so-far trail — authored/structural facts only.

## Properties

### outcome

> **outcome**: [`Settlement`](/api/index/type-aliases/Settlement)

Defined in: [src/atom/types.ts:2772](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2772)

Its settlement outcome.

***

### principal

> **principal**: [`Principal`](/api/index/type-aliases/Principal)

Defined in: [src/atom/types.ts:2770](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2770)

Who did it.

***

### what

> **what**: `string`

Defined in: [src/atom/types.ts:2768](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2768)

The affordance id (fired rows) or a `stimulus:<kind>` label — never runtime text.
