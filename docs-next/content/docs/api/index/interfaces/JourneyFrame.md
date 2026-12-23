---
title: JourneyFrame
---

# Interface: JourneyFrame

Defined in: [src/atom/types.ts:3206](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3206)

One committed pass at a journey. 'demoted' = the journey's precondition broke mid-flow.

## Properties

### closedAtVersion?

> `optional` **closedAtVersion?**: `number`

Defined in: [src/atom/types.ts:3221](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3221)

***

### firedSteps

> **firedSteps**: `string`[]

Defined in: [src/atom/types.ts:3214](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3214)

Steps committed while this frame was open (observed fires).

***

### inferredSteps

> **inferredSteps**: `string`[]

Defined in: [src/atom/types.ts:3220](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3220)

Steps attributed by effect-signature INFERENCE while this frame was open
— guesses, kept separate from observed fires. journeyPlan shows them as
'inferred-done' so an agent re-executes only as a visible choice.

***

### journeyId

> **journeyId**: `string`

Defined in: [src/atom/types.ts:3208](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3208)

The journey this frame is open on.

***

### openedAt

> **openedAt**: `number`

Defined in: [src/atom/types.ts:3211](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3211)

***

### openedAtVersion

> **openedAtVersion**: `number`

Defined in: [src/atom/types.ts:3212](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3212)

***

### principal

> **principal**: [`Principal`](/api/index/type-aliases/Principal)

Defined in: [src/atom/types.ts:3210](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3210)

***

### status

> **status**: [`FrameStatus`](/api/index/type-aliases/FrameStatus)

Defined in: [src/atom/types.ts:3209](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3209)
