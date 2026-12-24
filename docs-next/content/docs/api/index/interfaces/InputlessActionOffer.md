---
title: InputlessActionOffer<Id, F, P>
---

# Interface: InputlessActionOffer\<Id, F, P\>

Defined in: [src/action/types.ts:634](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L634)

An offer for a callable that takes no direct payload.

## Type Parameters

### Id

`Id` *extends* `string` = `string`

### F

`F` *extends* (...`args`) => `any` = (...`args`) => `any`

### P

`P` *extends* [`Principal`](/api/index/type-aliases/Principal) = [`Principal`](/api/index/type-aliases/Principal)

## Properties

### contractActivation

> `readonly` **contractActivation**: [`ActionContractActivation`](/api/index/type-aliases/ActionContractActivation)

Defined in: [src/action/types.ts:645](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L645)

Whether enforceable clauses were active or carried only for disclosure.

***

### coverage

> `readonly` **coverage**: [`BindingCoverage`](/api/index/type-aliases/BindingCoverage)

Defined in: [src/action/types.ts:643](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L643)

***

### definition

> `readonly` **definition**: [`ActionDefinitionRecord`](/api/index/interfaces/ActionDefinitionRecord)\<`Id`, `"inputless"`\>

Defined in: [src/action/types.ts:641](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L641)

Immutable authored meaning and payload schema for an in-process consumer.

***

### inputMode

> `readonly` **inputMode**: `"none"`

Defined in: [src/action/types.ts:647](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L647)

***

### inputValidation

> `readonly` **inputValidation**: `"disclosure"` \| `"not-declared"` \| `"active"`

Defined in: [src/action/types.ts:646](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L646)

***

### locators

> `readonly` **locators**: readonly [`Binding`](/api/index/type-aliases/Binding)[]

Defined in: [src/action/types.ts:642](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L642)

***

### ref

> `readonly` **ref**: [`ActionOfferRef`](/api/index/interfaces/ActionOfferRef)\<`Id`, `P`\> & `object`

Defined in: [src/action/types.ts:639](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L639)

#### Type Declaration

##### input?

> `readonly` `optional` **input?**: `undefined`
