---
title: ActionDefinitionRecord<Id, Mode>
---

# Interface: ActionDefinitionRecord\<Id, Mode\>

Defined in: [src/action/types.ts:304](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L304)

The immutable metadata carried under the callable definition's Symbol.for brand.

## Type Parameters

### Id

`Id` *extends* `string` = `string`

### Mode

`Mode` *extends* [`ActionInvocationMode`](/api/index/type-aliases/ActionInvocationMode) = [`ActionInvocationMode`](/api/index/type-aliases/ActionInvocationMode)

## Properties

### contract

> `readonly` **contract**: [`ReadonlyActionDefinitionContract`](/api/index/type-aliases/ReadonlyActionDefinitionContract) & `object`

Defined in: [src/action/types.ts:309](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L309)

#### Type Declaration

##### invocation

> `readonly` **invocation**: `Mode`

***

### ref

> `readonly` **ref**: [`ActionDefinitionRef`](/api/index/interfaces/ActionDefinitionRef)\<`Id`\>

Defined in: [src/action/types.ts:308](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L308)
