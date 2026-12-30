---
title: JourneyFrame
---

# Interface: JourneyFrame

Defined in: [src/atom/types.ts:2209](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2209)

One committed pass at a journey. 'demoted' = the journey's precondition broke mid-flow.

## Properties

### closedAtVersion?

> `optional` **closedAtVersion?**: `number`

Defined in: [src/atom/types.ts:2224](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2224)

***

### firedSteps

> **firedSteps**: `string`[]

Defined in: [src/atom/types.ts:2217](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2217)

Steps committed while this frame was open (observed fires).

***

### inferredSteps

> **inferredSteps**: `string`[]

Defined in: [src/atom/types.ts:2223](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2223)

Steps attributed by effect-signature INFERENCE while this frame was open
— guesses, kept separate from observed fires. journeyPlan shows them as
'inferred-done' so an agent re-executes only as a visible choice.

***

### journeyId

> **journeyId**: `string`

Defined in: [src/atom/types.ts:2211](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2211)

The journey this frame is open on.

***

### openedAt

> **openedAt**: `number`

Defined in: [src/atom/types.ts:2214](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2214)

***

### openedAtVersion

> **openedAtVersion**: `number`

Defined in: [src/atom/types.ts:2215](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2215)

***

### principal

> **principal**: [`Principal`](/api/index/type-aliases/Principal)

Defined in: [src/atom/types.ts:2213](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2213)

***

### status

> **status**: [`FrameStatus`](/api/index/type-aliases/FrameStatus)

Defined in: [src/atom/types.ts:2212](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2212)
