---
title: ActionDefinitionRecord<Id, Mode>
---

# Interface: ActionDefinitionRecord\<Id, Mode\>

Defined in: [src/action/types.ts:197](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L197)

The immutable metadata carried under the callable definition's Symbol.for brand.

## Type Parameters

### Id

`Id` *extends* `string` = `string`

### Mode

`Mode` *extends* [`ActionInvocationMode`](/api/index/type-aliases/ActionInvocationMode) = [`ActionInvocationMode`](/api/index/type-aliases/ActionInvocationMode)

## Properties

### card

> `readonly` **card**: [`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`\>

Defined in: [src/action/types.ts:203](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L203)

The card this definition gave a function to.

***

### contract

> `readonly` **contract**: [`ReadonlyActionDefinitionContract`](/api/index/type-aliases/ReadonlyActionDefinitionContract) & `object`

Defined in: [src/action/types.ts:205](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L205)

The card and the definition's own proof, read together.

#### Type Declaration

##### invocation

> `readonly` **invocation**: `Mode`

***

### ref

> `readonly` **ref**: [`ActionDefinitionRef`](/api/index/interfaces/ActionDefinitionRef)\<`Id`\>

Defined in: [src/action/types.ts:201](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L201)
