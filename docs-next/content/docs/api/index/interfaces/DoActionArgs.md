---
title: DoActionArgs
---

# Interface: DoActionArgs

Defined in: [src/serve/modes.ts:156](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L156)

## Properties

### acknowledgementId?

> `optional` **acknowledgementId?**: `string`

Defined in: [src/serve/modes.ts:180](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L180)

The acknowledgement this call performs, for a `'require-ack'` axis — the id
`session.acknowledgeStale()` handed back. It proves the protocol step was
PERFORMED and says nothing about anything being understood.

***

### action

> **action**: `string`

Defined in: [src/serve/modes.ts:157](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L157)

***

### confirm?

> `optional` **confirm?**: `boolean`

Defined in: [src/serve/modes.ts:159](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L159)

***

### decline?

> `optional` **decline?**: `boolean`

Defined in: [src/serve/modes.ts:165](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L165)

Record the human's refusal of a high-effect action (they said no) — closes
the ask, does not fire. Under `requireHumanApproval` it is recorded as the
caller's REPORT and closes nothing, so the person's card stays live.

***

### input?

> `optional` **input?**: `unknown`

Defined in: [src/serve/modes.ts:158](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L158)

***

### instance?

> `optional` **instance?**: `string`

Defined in: [src/serve/modes.ts:166](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L166)

***

### offerId?

> `optional` **offerId?**: `string`

Defined in: [src/serve/modes.ts:174](https://github.com/footprintjs/hcifootprint/blob/main/src/serve/modes.ts#L174)

The served row this call was planned against — the `offerId` a `whats_here`
row carried. A CITATION to a session record, never a secret and never a
capability: holding one authorizes nothing, and every gate runs exactly as
it did. Required only where the app's freshness policy enforces an axis
([FreshnessPolicy](/api/index/interfaces/FreshnessPolicy)); ignored otherwise, beyond being recorded.
