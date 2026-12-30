---
title: ActionHandle
---

# Interface: ActionHandle

Defined in: [src/atom/types.ts:980](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L980)

The handle returned by registerAction — a single-action ActionGroup.

## Properties

### actionId

> `readonly` **actionId**: `string`

Defined in: [src/atom/types.ts:983](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L983)

***

### id

> `readonly` **id**: `string`

Defined in: [src/atom/types.ts:981](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L981)

***

### node?

> `readonly` `optional` **node?**: `string`

Defined in: [src/atom/types.ts:982](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L982)

## Methods

### setBusy()

> **setBusy**(`busy`): `void`

Defined in: [src/atom/types.ts:987](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L987)

Say this action is working right now, in your own words — `undefined` stops saying it.

#### Parameters

##### busy

`string` \| `undefined`

#### Returns

`void`

***

### setEnabled()

> **setEnabled**(`enabled`): `void`

Defined in: [src/atom/types.ts:985](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L985)

Grey out / re-enable this action.

#### Parameters

##### enabled

`boolean`

#### Returns

`void`

***

### unregister()

> **unregister**(): `void`

Defined in: [src/atom/types.ts:988](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L988)

#### Returns

`void`
