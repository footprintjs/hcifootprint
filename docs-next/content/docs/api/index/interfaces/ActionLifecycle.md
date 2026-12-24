---
title: ActionLifecycle<Id, Stage>
---

# Interface: ActionLifecycle\<Id, Stage\>

Defined in: [src/action/types.ts:500](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L500)

Narrow, transition-owned capability optionally passed to an opted-in handler.

## Type Parameters

### Id

`Id` *extends* `string` = `string`

### Stage

`Stage` *extends* `string` = `string`

## Properties

### transition

> `readonly` **transition**: [`ActionTransitionRef`](/api/index/interfaces/ActionTransitionRef)\<`Id`\>

Defined in: [src/action/types.ts:504](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L504)

## Methods

### reportProgress()

> **reportProgress**(`stage`, `detail?`): `void`

Defined in: [src/action/types.ts:506](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L506)

Report one declared stage. Instrumentation failures never replace app behavior.

#### Parameters

##### stage

`Stage`

##### detail?

`unknown`

#### Returns

`void`
