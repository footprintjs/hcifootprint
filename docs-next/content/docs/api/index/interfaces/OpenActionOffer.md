---
title: OpenActionOffer<Id, F, P>
---

# Interface: OpenActionOffer\<Id, F, P\>

Defined in: [src/action/types.ts:509](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L509)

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

Defined in: [src/action/types.ts:520](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L520)

Whether enforceable clauses were active or carried only for disclosure.

***

### coverage

> `readonly` **coverage**: [`BindingCoverage`](/api/index/type-aliases/BindingCoverage)

Defined in: [src/action/types.ts:518](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L518)

***

### definition

> `readonly` **definition**: [`ActionDefinitionRecord`](/api/index/interfaces/ActionDefinitionRecord)\<`Id`, `"scalar"`\>

Defined in: [src/action/types.ts:516](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L516)

Immutable authored meaning and payload schema for an in-process consumer.

***

### inputMode

> `readonly` **inputMode**: `"open"`

Defined in: [src/action/types.ts:522](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L522)

***

### inputRequired

> `readonly` **inputRequired**: `true`

Defined in: [src/action/types.ts:524](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L524)

Open offers always require exactly one deliberate caller payload slot.

***

### inputValidation

> `readonly` **inputValidation**: `"disclosure"` \| `"not-declared"` \| `"active"`

Defined in: [src/action/types.ts:521](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L521)

***

### locators

> `readonly` **locators**: readonly [`Binding`](/api/index/type-aliases/Binding)[]

Defined in: [src/action/types.ts:517](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L517)

***

### ref

> `readonly` **ref**: [`ActionOfferRef`](/api/index/interfaces/ActionOfferRef)\<`Id`, `P`\> & `object`

Defined in: [src/action/types.ts:514](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L514)

#### Type Declaration

##### input?

> `readonly` `optional` **input?**: `undefined`
