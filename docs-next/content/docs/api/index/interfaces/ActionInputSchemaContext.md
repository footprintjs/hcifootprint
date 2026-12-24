---
title: ActionInputSchemaContext<Id>
---

# Interface: ActionInputSchemaContext\<Id\>

Defined in: [src/action/runtime-options.ts:13](https://github.com/footprintjs/hcifootprint/blob/main/src/action/runtime-options.ts#L13)

Context handed to an application-owned synchronous schema validator.

## Type Parameters

### Id

`Id` *extends* `string` = `string`

## Properties

### binding

> `readonly` **binding**: [`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)\<`Id`\>

Defined in: [src/action/runtime-options.ts:15](https://github.com/footprintjs/hcifootprint/blob/main/src/action/runtime-options.ts#L15)

***

### definition

> `readonly` **definition**: [`ActionDefinitionRef`](/api/index/interfaces/ActionDefinitionRef)\<`Id`\>

Defined in: [src/action/runtime-options.ts:14](https://github.com/footprintjs/hcifootprint/blob/main/src/action/runtime-options.ts#L14)

***

### source

> `readonly` **source**: `"evidence"` \| `"bound"` \| `"caller"`

Defined in: [src/action/runtime-options.ts:18](https://github.com/footprintjs/hcifootprint/blob/main/src/action/runtime-options.ts#L18)

`'evidence'` (2.6.0): the value is a verified settlement's evidence,
 checked against its governed kind's catalog schema.
