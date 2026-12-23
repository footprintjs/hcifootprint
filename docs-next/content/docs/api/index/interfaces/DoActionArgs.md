---
title: DoActionArgs
---

# Interface: DoActionArgs

Defined in: [src/serve/modes.ts:154](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L154)

## Properties

### acknowledgementId?

> `optional` **acknowledgementId?**: `string`

Defined in: [src/serve/modes.ts:178](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L178)

The acknowledgement this call performs, for a `'require-ack'` axis — the id
`session.acknowledgeStale()` handed back. It proves the protocol step was
PERFORMED and says nothing about anything being understood.

***

### action

> **action**: `string`

Defined in: [src/serve/modes.ts:155](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L155)

***

### confirm?

> `optional` **confirm?**: `boolean`

Defined in: [src/serve/modes.ts:157](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L157)

***

### decline?

> `optional` **decline?**: `boolean`

Defined in: [src/serve/modes.ts:163](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L163)

Record the human's refusal of a high-effect action (they said no) — closes
the ask, does not fire. Under `requireHumanApproval` it is recorded as the
caller's REPORT and closes nothing, so the person's card stays live.

***

### input?

> `optional` **input?**: `unknown`

Defined in: [src/serve/modes.ts:156](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L156)

***

### instance?

> `optional` **instance?**: `string`

Defined in: [src/serve/modes.ts:164](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L164)

***

### offerId?

> `optional` **offerId?**: `string`

Defined in: [src/serve/modes.ts:172](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L172)

The served row this call was planned against — the `offerId` a `whats_here`
row carried. A CITATION to a session record, never a secret and never a
capability: holding one authorizes nothing, and every gate runs exactly as
it did. Required only where the app's freshness policy enforces an axis
([FreshnessPolicy](/api/index/interfaces/FreshnessPolicy)); ignored otherwise, beyond being recorded.
