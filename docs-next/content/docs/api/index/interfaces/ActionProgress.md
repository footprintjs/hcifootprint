---
title: ActionProgress
---

# Interface: ActionProgress

Defined in: [src/action/types.ts:482](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L482)

Retained and live progress for one exact transition.

## Methods

### snapshot()

> **snapshot**(): [`ActionProgressSnapshot`](/api/index/type-aliases/ActionProgressSnapshot)

Defined in: [src/action/types.ts:483](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L483)

#### Returns

[`ActionProgressSnapshot`](/api/index/type-aliases/ActionProgressSnapshot)

***

### subscribe()

> **subscribe**(`listener`): () => `void`

Defined in: [src/action/types.ts:485](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L485)

Immediately replays the current snapshot, then streams changes until closed.

#### Parameters

##### listener

(`snapshot`) => `void`

#### Returns

() => `void`
