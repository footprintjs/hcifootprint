---
title: ActionBindingRef<Id>
---

# Interface: ActionBindingRef\<Id\>

Defined in: [src/action/types.ts:37](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L37)

Where, and for which live instance, is the definition connected?

## Type Parameters

### Id

`Id` *extends* `string` = `string`

## Properties

### bindingId

> `readonly` **bindingId**: `string`

Defined in: [src/action/types.ts:39](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L39)

***

### definition

> `readonly` **definition**: [`ActionDefinitionRef`](/api/index/interfaces/ActionDefinitionRef)\<`Id`\>

Defined in: [src/action/types.ts:40](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L40)

***

### instance?

> `readonly` `optional` **instance?**: `string`

Defined in: [src/action/types.ts:43](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L43)

Opaque application data. It is never encoded into or recovered from another id.

***

### kind

> `readonly` **kind**: `"action-binding"`

Defined in: [src/action/types.ts:38](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L38)

***

### node

> `readonly` **node**: `string`

Defined in: [src/action/types.ts:41](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L41)
