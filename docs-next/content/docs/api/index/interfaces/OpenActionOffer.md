---
title: OpenActionOffer<Id, F, P>
---

# Interface: OpenActionOffer\<Id, F, P\>

Defined in: [src/action/types.ts:613](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L613)

An offer waiting for its caller (for example, a rendered HITL form) to supply input.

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

Defined in: [src/action/types.ts:624](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L624)

Whether enforceable clauses were active or carried only for disclosure.

***

### coverage

> `readonly` **coverage**: [`BindingCoverage`](/api/index/type-aliases/BindingCoverage)

Defined in: [src/action/types.ts:622](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L622)

***

### definition

> `readonly` **definition**: [`ActionDefinitionRecord`](/api/index/interfaces/ActionDefinitionRecord)\<`Id`, `"scalar"`\>

Defined in: [src/action/types.ts:620](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L620)

Immutable authored meaning and payload schema for an in-process consumer.

***

### inputMode

> `readonly` **inputMode**: `"open"`

Defined in: [src/action/types.ts:626](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L626)

***

### inputRequired

> `readonly` **inputRequired**: `true`

Defined in: [src/action/types.ts:628](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L628)

Open offers always require exactly one deliberate caller payload slot.

***

### inputValidation

> `readonly` **inputValidation**: `"disclosure"` \| `"not-declared"` \| `"active"`

Defined in: [src/action/types.ts:625](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L625)

***

### locators

> `readonly` **locators**: readonly [`Binding`](/api/index/type-aliases/Binding)[]

Defined in: [src/action/types.ts:621](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L621)

***

### ref

> `readonly` **ref**: [`ActionOfferRef`](/api/index/interfaces/ActionOfferRef)\<`Id`, `P`\> & `object`

Defined in: [src/action/types.ts:618](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L618)

#### Type Declaration

##### input?

> `readonly` `optional` **input?**: `undefined`
