---
title: JourneyFrame
---

# Interface: JourneyFrame

Defined in: [src/atom/types.ts:3210](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3210)

One committed pass at a journey. 'demoted' = the journey's precondition broke mid-flow.

## Properties

### closedAtVersion?

> `optional` **closedAtVersion?**: `number`

Defined in: [src/atom/types.ts:3225](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3225)

***

### firedSteps

> **firedSteps**: `string`[]

Defined in: [src/atom/types.ts:3218](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3218)

Steps committed while this frame was open (observed fires).

***

### inferredSteps

> **inferredSteps**: `string`[]

Defined in: [src/atom/types.ts:3224](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3224)

Steps attributed by effect-signature INFERENCE while this frame was open
— guesses, kept separate from observed fires. journeyPlan shows them as
'inferred-done' so an agent re-executes only as a visible choice.

***

### journeyId

> **journeyId**: `string`

Defined in: [src/atom/types.ts:3212](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3212)

The journey this frame is open on.

***

### openedAt

> **openedAt**: `number`

Defined in: [src/atom/types.ts:3215](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3215)

***

### openedAtVersion

> **openedAtVersion**: `number`

Defined in: [src/atom/types.ts:3216](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3216)

***

### principal

> **principal**: [`Principal`](/api/index/type-aliases/Principal)

Defined in: [src/atom/types.ts:3214](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3214)

***

### status

> **status**: [`FrameStatus`](/api/index/type-aliases/FrameStatus)

Defined in: [src/atom/types.ts:3213](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L3213)
