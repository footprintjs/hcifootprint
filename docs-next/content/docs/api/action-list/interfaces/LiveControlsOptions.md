---
title: LiveControlsOptions
---

# Interface: LiveControlsOptions

Defined in: [src/live-controls/types.ts:5](https://github.com/footprintjs/hcifootprint/blob/main/src/live-controls/types.ts#L5)

## Properties

### actionName?

> `readonly` `optional` **actionName?**: (`binding`) => `string` \| `undefined`

Defined in: [src/live-controls/types.ts:16](https://github.com/footprintjs/hcifootprint/blob/main/src/live-controls/types.ts#L16)

The name of the action for this control. Without it, or for `undefined`: `table.sort[orders]`, with the same place.

#### Parameters

##### binding

[`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)

#### Returns

`string` \| `undefined`

***

### noted?

> `readonly` `optional` **noted?**: (`input`, `binding`) => `unknown`

Defined in: [src/live-controls/types.ts:19](https://github.com/footprintjs/hcifootprint/blob/main/src/live-controls/types.ts#L19)

What of an input may be written down. Without it: nothing, as the runtime does not write it down either. It must not
change the input, as a person's press sends that very object: to leave something out, give back a new one.

#### Parameters

##### input

`unknown`

##### binding

[`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)

#### Returns

`unknown`

***

### onFault?

> `readonly` `optional` **onFault?**: (`fault`) => `void`

Defined in: [src/live-controls/types.ts:21](https://github.com/footprintjs/hcifootprint/blob/main/src/live-controls/types.ts#L21)

Hears of what goes wrong beside the work of the app, such as a `valueFor` that breaks. Without it: the console.

#### Parameters

##### fault

`unknown`

#### Returns

`void`

***

### stateName?

> `readonly` `optional` **stateName?**: (`key`, `binding`) => `string` \| `undefined`

Defined in: [src/live-controls/types.ts:14](https://github.com/footprintjs/hcifootprint/blob/main/src/live-controls/types.ts#L14)

The name in the state for such a key. Without it, or for `undefined`, it begins with the instance, or with the node where
there is none: `orders.table.sort`. What several places share, such as a theme, needs one name for all of them.

#### Parameters

##### key

`string`

##### binding

[`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)

#### Returns

`string` \| `undefined`

***

### valueFor?

> `readonly` `optional` **valueFor?**: (`key`, `binding`) => `unknown`

Defined in: [src/live-controls/types.ts:11](https://github.com/footprintjs/hcifootprint/blob/main/src/live-controls/types.ts#L11)

What stands under a key now, for this control: `undefined` when there is nothing. Give plain data, so a `Set` as a list.
The runtime holds no state. So without this, the list knows only that a press has changed something, and not what stands
there now. What the app changes by itself, it does not notice then.

#### Parameters

##### key

`string`

##### binding

[`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)

#### Returns

`unknown`
