---
title: ListAction
---

# Interface: ListAction

Defined in: [src/action-list/types.ts:41](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L41)

## Properties

### check

> `readonly` **check**: (`question`) => `string` \| `false`

Defined in: [src/action-list/types.ts:47](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L47)

#### Parameters

##### question

###### input

`unknown`

#### Returns

`string` \| `false`

***

### confirm

> `readonly` **confirm**: (`question`) => `string` \| `false`

Defined in: [src/action-list/types.ts:48](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L48)

#### Parameters

##### question

###### input

`unknown`

#### Returns

`string` \| `false`

***

### does

> `readonly` **does**: `string`

Defined in: [src/action-list/types.ts:42](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L42)

***

### needs

> `readonly` **needs**: (`question`) => readonly `object`[]

Defined in: [src/action-list/types.ts:46](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L46)

#### Parameters

##### question

###### by

[`ListActor`](/api/action-list/interfaces/ListActor)

#### Returns

readonly `object`[]

***

### noted

> `readonly` **noted**: (`input`) => `unknown`

Defined in: [src/action-list/types.ts:49](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L49)

#### Parameters

##### input

`unknown`

#### Returns

`unknown`

***

### reads?

> `readonly` `optional` **reads?**: `Names`

Defined in: [src/action-list/types.ts:44](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L44)

***

### run

> `readonly` **run**: (`input`, `step`) => [`PressAnswer`](/api/action-list/type-aliases/PressAnswer) \| `Promise`\<[`PressAnswer`](/api/action-list/type-aliases/PressAnswer)\>

Defined in: [src/action-list/types.ts:50](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L50)

#### Parameters

##### input

`unknown`

##### step

[`ListStep`](/api/action-list/interfaces/ListStep)

#### Returns

[`PressAnswer`](/api/action-list/type-aliases/PressAnswer) \| `Promise`\<[`PressAnswer`](/api/action-list/type-aliases/PressAnswer)\>

***

### takes

> `readonly` **takes**: `unknown`

Defined in: [src/action-list/types.ts:43](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L43)

***

### tells

> `readonly` **tells**: (`answer`) => [`ListEnding`](/api/action-list/interfaces/ListEnding)

Defined in: [src/action-list/types.ts:51](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L51)

#### Parameters

##### answer

[`PressAnswer`](/api/action-list/type-aliases/PressAnswer)

#### Returns

[`ListEnding`](/api/action-list/interfaces/ListEnding)

***

### writes?

> `readonly` `optional` **writes?**: `Names`

Defined in: [src/action-list/types.ts:45](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L45)
