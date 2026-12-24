---
title: ActionInputRef<Source>
---

# Interface: ActionInputRef\<Source\>

Defined in: [src/action/types.ts:72](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L72)

Auditable identity for one invocation payload without disclosing its value.
A bound offer and every transition invoked from it carry the same ref.

## Type Parameters

### Source

`Source` *extends* `"bound"` \| `"caller"` = `"bound"` \| `"caller"`

## Properties

### inputId

> `readonly` **inputId**: `string`

Defined in: [src/action/types.ts:76](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L76)

***

### kind

> `readonly` **kind**: `"action-input"`

Defined in: [src/action/types.ts:75](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L75)

***

### source

> `readonly` **source**: `Source`

Defined in: [src/action/types.ts:77](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L77)
