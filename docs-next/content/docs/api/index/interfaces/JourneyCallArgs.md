---
title: JourneyCallArgs
---

# Interface: JourneyCallArgs

Defined in: [src/serve/modes.ts:136](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L136)

## Properties

### acknowledgementId?

> `optional` **acknowledgementId?**: `string`

Defined in: [src/serve/modes.ts:151](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L151)

The acknowledgement this step performs — see [DoActionArgs.acknowledgementId](/api/index/interfaces/DoActionArgs#acknowledgementid).

***

### confirm?

> `optional` **confirm?**: `boolean`

Defined in: [src/serve/modes.ts:139](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L139)

***

### decline?

> `optional` **decline?**: `boolean`

Defined in: [src/serve/modes.ts:145](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L145)

Record the human's refusal of a high-effect step (they said no) — closes the
ask, does not fire. Under `requireHumanApproval` it is recorded as the
caller's REPORT and closes nothing, so the person's card stays live.

***

### input?

> `optional` **input?**: `unknown`

Defined in: [src/serve/modes.ts:138](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L138)

***

### instance?

> `optional` **instance?**: `string`

Defined in: [src/serve/modes.ts:147](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L147)

Instance key for steps on repeats containers (from `instances` in results).

***

### offerId?

> `optional` **offerId?**: `string`

Defined in: [src/serve/modes.ts:149](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L149)

The served row this step was planned against — see [DoActionArgs.offerId](/api/index/interfaces/DoActionArgs#offerid).

***

### step?

> `optional` **step?**: `string`

Defined in: [src/serve/modes.ts:137](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L137)
