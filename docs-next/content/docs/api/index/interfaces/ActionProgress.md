---
title: ActionProgress
---

# Interface: ActionProgress

Defined in: [src/action/types.ts:493](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L493)

Retained and live progress for one exact transition.

## Methods

### snapshot()

> **snapshot**(): [`ActionProgressSnapshot`](/api/index/type-aliases/ActionProgressSnapshot)

Defined in: [src/action/types.ts:494](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L494)

#### Returns

[`ActionProgressSnapshot`](/api/index/type-aliases/ActionProgressSnapshot)

***

### subscribe()

> **subscribe**(`listener`): () => `void`

Defined in: [src/action/types.ts:496](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L496)

Immediately replays the current snapshot, then streams changes until closed.

#### Parameters

##### listener

(`snapshot`) => `void`

#### Returns

() => `void`
