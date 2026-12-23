---
title: JourneyCallArgs
---

# Interface: JourneyCallArgs

Defined in: [src/serve/modes.ts:137](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L137)

## Properties

### acknowledgementId?

> `optional` **acknowledgementId?**: `string`

Defined in: [src/serve/modes.ts:152](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L152)

The acknowledgement this step performs — see [DoActionArgs.acknowledgementId](/api/index/interfaces/DoActionArgs#acknowledgementid).

***

### confirm?

> `optional` **confirm?**: `boolean`

Defined in: [src/serve/modes.ts:140](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L140)

***

### decline?

> `optional` **decline?**: `boolean`

Defined in: [src/serve/modes.ts:146](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L146)

Record the human's refusal of a high-effect step (they said no) — closes the
ask, does not fire. Under `requireHumanApproval` it is recorded as the
caller's REPORT and closes nothing, so the person's card stays live.

***

### input?

> `optional` **input?**: `unknown`

Defined in: [src/serve/modes.ts:139](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L139)

***

### instance?

> `optional` **instance?**: `string`

Defined in: [src/serve/modes.ts:148](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L148)

Instance key for steps on repeats containers (from `instances` in results).

***

### offerId?

> `optional` **offerId?**: `string`

Defined in: [src/serve/modes.ts:150](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L150)

The served row this step was planned against — see [DoActionArgs.offerId](/api/index/interfaces/DoActionArgs#offerid).

***

### step?

> `optional` **step?**: `string`

Defined in: [src/serve/modes.ts:138](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L138)
