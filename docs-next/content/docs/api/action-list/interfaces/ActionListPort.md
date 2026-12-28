---
title: ActionListPort
---

# Interface: ActionListPort

Defined in: [src/action-list/types.ts:65](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L65)

## Methods

### add()

> **add**(`name`, `action`): `object`

Defined in: [src/action-list/types.ts:66](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L66)

#### Parameters

##### name

`string`

##### action

[`ListAction`](/api/action-list/interfaces/ListAction)

#### Returns

`object`

##### remove()

> **remove**(): `void`

###### Returns

`void`

***

### begin()

> **begin**(`name`, `options`): [`ListStep`](/api/action-list/interfaces/ListStep)

Defined in: [src/action-list/types.ts:67](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L67)

#### Parameters

##### name

`string`

##### options

[`ListBeginning`](/api/action-list/interfaces/ListBeginning)

#### Returns

[`ListStep`](/api/action-list/interfaces/ListStep)

***

### listen()

> **listen**(`look`): `object`

Defined in: [src/action-list/types.ts:69](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L69)

`look` is called before the list goes on. `heard` makes it look now.

#### Parameters

##### look

() => `void`

#### Returns

`object`

##### heard()

> **heard**(): `void`

###### Returns

`void`

##### stop()

> **stop**(): `void`

###### Returns

`void`
