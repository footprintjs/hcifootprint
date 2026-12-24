---
title: BoundActionOffer<Id, F, P>
---

# Interface: BoundActionOffer\<Id, F, P\>

Defined in: [src/action/types.ts:487](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L487)

An offer whose invocation payload was captured from its live binding.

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

Defined in: [src/action/types.ts:500](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L500)

Whether enforceable clauses were active or carried only for disclosure.

***

### coverage

> `readonly` **coverage**: [`BindingCoverage`](/api/index/type-aliases/BindingCoverage)

Defined in: [src/action/types.ts:498](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L498)

***

### definition

> `readonly` **definition**: [`ActionDefinitionRecord`](/api/index/interfaces/ActionDefinitionRecord)\<`Id`, `"scalar"`\>

Defined in: [src/action/types.ts:496](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L496)

Immutable authored meaning and payload schema for an in-process consumer.

***

### input

> `readonly` **input**: [`ActionInputRef`](/api/index/interfaces/ActionInputRef)\<`"bound"`\>

Defined in: [src/action/types.ts:503](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L503)

***

### inputMode

> `readonly` **inputMode**: `"bound"`

Defined in: [src/action/types.ts:502](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L502)

***

### inputValidation

> `readonly` **inputValidation**: `"disclosure"` \| `"not-declared"` \| `"active"`

Defined in: [src/action/types.ts:501](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L501)

***

### locators

> `readonly` **locators**: readonly [`Binding`](/api/index/type-aliases/Binding)[]

Defined in: [src/action/types.ts:497](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L497)

***

### ref

> `readonly` **ref**: [`ActionOfferRef`](/api/index/interfaces/ActionOfferRef)\<`Id`, `P`\> & `object`

Defined in: [src/action/types.ts:492](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L492)

#### Type Declaration

##### input

> `readonly` **input**: [`ActionInputRef`](/api/index/interfaces/ActionInputRef)\<`"bound"`\>
