---
title: ActionListPort
---

# Type Alias: ActionListPort

> **ActionListPort** = `Pick`\<`Actions`, `"begin"` \| `"listen"`\> & `object`

Defined in: [src/action-list/types.ts:7](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L7)

A part of FootTrail's list, so a page can put rules of its own in front: `{ ...list, add }`.

## Type Declaration

### add()

> **add**(`name`, `action`): `object`

#### Parameters

##### name

`string`

##### action

`Action`

#### Returns

`object`

##### remove()

> **remove**(): `void`

###### Returns

`void`
