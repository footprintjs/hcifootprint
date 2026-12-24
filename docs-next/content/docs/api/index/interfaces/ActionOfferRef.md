---
title: ActionOfferRef<Id, P>
---

# Interface: ActionOfferRef\<Id, P\>

Defined in: [src/action/types.ts:47](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L47)

Under which application facts was one exact binding exposed?

## Type Parameters

### Id

`Id` *extends* `string` = `string`

### P

`P` *extends* [`Principal`](/api/index/type-aliases/Principal) = [`Principal`](/api/index/type-aliases/Principal)

## Properties

### binding

> `readonly` **binding**: [`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)\<`Id`\>

Defined in: [src/action/types.ts:53](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L53)

***

### input?

> `readonly` `optional` **input?**: [`ActionInputRef`](/api/index/interfaces/ActionInputRef)\<`"bound"`\>

Defined in: [src/action/types.ts:59](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L59)

Opaque identity for an input captured as part of this exact offer.

***

### kind

> `readonly` **kind**: `"action-offer"`

Defined in: [src/action/types.ts:51](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L51)

***

### offerId

> `readonly` **offerId**: `string`

Defined in: [src/action/types.ts:52](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L52)

***

### principal

> `readonly` **principal**: `P`

Defined in: [src/action/types.ts:55](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L55)

The reader authority under which this exact capability was exposed.

***

### revision

> `readonly` **revision**: `number`

Defined in: [src/action/types.ts:57](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L57)

The committed binding-fact generation this offer describes.
