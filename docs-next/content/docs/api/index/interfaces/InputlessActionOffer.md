---
title: InputlessActionOffer<Id, F, P>
---

# Interface: InputlessActionOffer\<Id, F, P\>

Defined in: [src/action/types.ts:530](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L530)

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

Defined in: [src/action/types.ts:541](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L541)

Whether enforceable clauses were active or carried only for disclosure.

***

### coverage

> `readonly` **coverage**: [`BindingCoverage`](/api/index/type-aliases/BindingCoverage)

Defined in: [src/action/types.ts:539](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L539)

***

### definition

> `readonly` **definition**: [`ActionDefinitionRecord`](/api/index/interfaces/ActionDefinitionRecord)\<`Id`, `"inputless"`\>

Defined in: [src/action/types.ts:537](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L537)

Immutable authored meaning and payload schema for an in-process consumer.

***

### inputMode

> `readonly` **inputMode**: `"none"`

Defined in: [src/action/types.ts:543](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L543)

***

### inputValidation

> `readonly` **inputValidation**: `"disclosure"` \| `"not-declared"` \| `"active"`

Defined in: [src/action/types.ts:542](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L542)

***

### locators

> `readonly` **locators**: readonly [`Binding`](/api/index/type-aliases/Binding)[]

Defined in: [src/action/types.ts:538](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L538)

***

### ref

> `readonly` **ref**: [`ActionOfferRef`](/api/index/interfaces/ActionOfferRef)\<`Id`, `P`\> & `object`

Defined in: [src/action/types.ts:535](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L535)

#### Type Declaration

##### input?

> `readonly` `optional` **input?**: `undefined`
