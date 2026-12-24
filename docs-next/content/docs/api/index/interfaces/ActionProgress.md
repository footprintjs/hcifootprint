---
title: ActionProgress
---

# Interface: ActionProgress

Defined in: [src/action/types.ts:389](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L389)

Retained and live progress for one exact transition.

## Methods

### snapshot()

> **snapshot**(): [`ActionProgressSnapshot`](/api/index/type-aliases/ActionProgressSnapshot)

Defined in: [src/action/types.ts:390](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L390)

#### Returns

[`ActionProgressSnapshot`](/api/index/type-aliases/ActionProgressSnapshot)

***

### subscribe()

> **subscribe**(`listener`): () => `void`

Defined in: [src/action/types.ts:392](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L392)

Immediately replays the current snapshot, then streams changes until closed.

#### Parameters

##### listener

(`snapshot`) => `void`

#### Returns

() => `void`
