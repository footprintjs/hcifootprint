---
title: ActionHandle
---

# Interface: ActionHandle

Defined in: [src/atom/types.ts:1208](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1208)

The handle returned by registerAction — a single-action ActionGroup.

## Properties

### actionId

> `readonly` **actionId**: `string`

Defined in: [src/atom/types.ts:1211](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1211)

***

### id

> `readonly` **id**: `string`

Defined in: [src/atom/types.ts:1209](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1209)

***

### node?

> `readonly` `optional` **node?**: `string`

Defined in: [src/atom/types.ts:1210](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1210)

## Methods

### setBusy()

> **setBusy**(`busy`): `void`

Defined in: [src/atom/types.ts:1215](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1215)

Say this action is working right now, in your own words — `undefined` stops saying it.

#### Parameters

##### busy

`string` \| `undefined`

#### Returns

`void`

***

### setEnabled()

> **setEnabled**(`enabled`): `void`

Defined in: [src/atom/types.ts:1213](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1213)

Grey out / re-enable this action.

#### Parameters

##### enabled

`boolean`

#### Returns

`void`

***

### unregister()

> **unregister**(): `void`

Defined in: [src/atom/types.ts:1216](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1216)

#### Returns

`void`
