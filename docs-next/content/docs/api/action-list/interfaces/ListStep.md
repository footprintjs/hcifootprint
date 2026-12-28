---
title: ListStep
---

# Interface: ListStep

Defined in: [src/action-list/types.ts:18](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L18)

What somebody does, as it stands in the list. It can say another end later, and the last one counts.

## Properties

### approved?

> `readonly` `optional` **approved?**: [`ListActor`](/api/action-list/interfaces/ListActor)

Defined in: [src/action-list/types.ts:21](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L21)

Who said yes to it, by the word of the page and never of a model.

***

### by

> `readonly` **by**: [`ListActor`](/api/action-list/interfaces/ListActor)

Defined in: [src/action-list/types.ts:19](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L19)

## Methods

### done()

> **done**(`changes?`): `void`

Defined in: [src/action-list/types.ts:24](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L24)

Without `changes`, nobody said what changed. `{}` says: nothing more.

#### Parameters

##### changes?

`Readonly`\<`Record`\<`string`, `unknown`\>\>

#### Returns

`void`

***

### failed()

> **failed**(`error`, `changes?`): `void`

Defined in: [src/action-list/types.ts:25](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L25)

#### Parameters

##### error

`unknown`

##### changes?

`Readonly`\<`Record`\<`string`, `unknown`\>\>

#### Returns

`void`

***

### landed()

> **landed**(`changes`): `void`

Defined in: [src/action-list/types.ts:22](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L22)

#### Parameters

##### changes

[`Changes`](/api/action-list/type-aliases/Changes)

#### Returns

`void`

***

### noAnswer()

> **noAnswer**(`why`, `changes?`): `void`

Defined in: [src/action-list/types.ts:26](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/types.ts#L26)

#### Parameters

##### why

`string`

##### changes?

`Readonly`\<`Record`\<`string`, `unknown`\>\>

#### Returns

`void`
