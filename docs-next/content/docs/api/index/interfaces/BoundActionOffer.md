---
title: BoundActionOffer<Id, F, P>
---

# Interface: BoundActionOffer\<Id, F, P\>

Defined in: [src/action/types.ts:591](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L591)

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

Defined in: [src/action/types.ts:604](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L604)

Whether enforceable clauses were active or carried only for disclosure.

***

### coverage

> `readonly` **coverage**: [`BindingCoverage`](/api/index/type-aliases/BindingCoverage)

Defined in: [src/action/types.ts:602](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L602)

***

### definition

> `readonly` **definition**: [`ActionDefinitionRecord`](/api/index/interfaces/ActionDefinitionRecord)\<`Id`, `"scalar"`\>

Defined in: [src/action/types.ts:600](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L600)

Immutable authored meaning and payload schema for an in-process consumer.

***

### input

> `readonly` **input**: [`ActionInputRef`](/api/index/interfaces/ActionInputRef)\<`"bound"`\>

Defined in: [src/action/types.ts:607](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L607)

***

### inputMode

> `readonly` **inputMode**: `"bound"`

Defined in: [src/action/types.ts:606](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L606)

***

### inputValidation

> `readonly` **inputValidation**: `"disclosure"` \| `"not-declared"` \| `"active"`

Defined in: [src/action/types.ts:605](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L605)

***

### locators

> `readonly` **locators**: readonly [`Binding`](/api/index/type-aliases/Binding)[]

Defined in: [src/action/types.ts:601](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L601)

***

### ref

> `readonly` **ref**: [`ActionOfferRef`](/api/index/interfaces/ActionOfferRef)\<`Id`, `P`\> & `object`

Defined in: [src/action/types.ts:596](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L596)

#### Type Declaration

##### input

> `readonly` **input**: [`ActionInputRef`](/api/index/interfaces/ActionInputRef)\<`"bound"`\>
