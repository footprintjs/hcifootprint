---
title: ActionTransitionRef<Id>
---

# Interface: ActionTransitionRef\<Id\>

Defined in: [src/action/types.ts:81](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L81)

Which particular invocation of one exact binding occurred?

## Type Parameters

### Id

`Id` *extends* `string` = `string`

## Properties

### binding

> `readonly` **binding**: [`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)\<`Id`\>

Defined in: [src/action/types.ts:84](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L84)

***

### input?

> `readonly` `optional` **input?**: [`ActionInputRef`](/api/index/interfaces/ActionInputRef)\<`"bound"` \| `"caller"`\>

Defined in: [src/action/types.ts:89](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L89)

The exact payload receipt used by this invocation, when it had one.

***

### kind

> `readonly` **kind**: `"action-transition"`

Defined in: [src/action/types.ts:82](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L82)

***

### offer?

> `readonly` `optional` **offer?**: [`ActionOfferRef`](/api/index/interfaces/ActionOfferRef)\<`Id`, [`Principal`](/api/index/type-aliases/Principal)\>

Defined in: [src/action/types.ts:87](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L87)

***

### principal

> `readonly` **principal**: [`Principal`](/api/index/type-aliases/Principal)

Defined in: [src/action/types.ts:86](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L86)

Who requested this invocation, or `unknown` for an unscoped/direct occurrence.

***

### transitionId

> `readonly` **transitionId**: `string`

Defined in: [src/action/types.ts:83](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L83)
