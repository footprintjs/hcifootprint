---
title: defineAction
---

# Function: defineAction()

## Call Signature

> **defineAction**\<`Id`, `Stages`, `Output`\>(`card`, `options`): [`DefinedAction`](/api/index/type-aliases/DefinedAction)\<() => `Output`, `Id`, `"inputless"`\>

Defined in: [src/action/definition.ts:207](https://github.com/footprintjs/hcifootprint/blob/main/src/action/definition.ts#L207)

Give an action's card the application function that performs it, keeping that
function an ordinary callable. Where it is on screen, whether it is switched
on, and which row it belongs to stay with each live button (`connectAction`).

### Type Parameters

#### Id

`Id` *extends* `string`

#### Stages

`Stages` *extends* readonly `string`[]

#### Output

`Output`

### Parameters

#### card

[`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `"none"`\>

What `actionCard()` returned. It says everything about the action.

#### options

[`DefineActionOptions`](/api/index/type-aliases/DefineActionOptions)\<`"inputless"`, `true`, () => `Output`, `Id`, `Stages`\>

The exact application `mutate`, and how it proves it worked.

### Returns

[`DefinedAction`](/api/index/type-aliases/DefinedAction)\<() => `Output`, `Id`, `"inputless"`\>

## Call Signature

> **defineAction**\<`Id`, `Stages`, `Input`, `Output`, `F`\>(`card`, `options`): [`DefinedAction`](/api/index/type-aliases/DefinedAction)\<(`input`) => `ReturnType`\<`F`\>, `Id`, `"scalar"`\>

Defined in: [src/action/definition.ts:215](https://github.com/footprintjs/hcifootprint/blob/main/src/action/definition.ts#L215)

Give an action's card the application function that performs it, keeping that
function an ordinary callable. Where it is on screen, whether it is switched
on, and which row it belongs to stay with each live button (`connectAction`).

### Type Parameters

#### Id

`Id` *extends* `string`

#### Stages

`Stages` *extends* readonly `string`[]

#### Input

`Input`

#### Output

`Output`

#### F

`F` *extends* (`input`, `lifecycle?`) => `Output`

### Parameters

#### card

[`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `PayloadInput`\>

What `actionCard()` returned. It says everything about the action.

#### options

[`DefineActionOptions`](/api/index/type-aliases/DefineActionOptions)\<`"scalar"`, `true`, `F`, `Id`, `Stages`, `Input`, `Output`\>

The exact application `mutate`, and how it proves it worked.

### Returns

[`DefinedAction`](/api/index/type-aliases/DefinedAction)\<(`input`) => `ReturnType`\<`F`\>, `Id`, `"scalar"`\>

## Call Signature

> **defineAction**\<`Id`, `F`\>(`card`, `options`): [`DefinedAction`](/api/index/type-aliases/DefinedAction)\<`F`, `Id`, `"inputless"`\>

Defined in: [src/action/definition.ts:228](https://github.com/footprintjs/hcifootprint/blob/main/src/action/definition.ts#L228)

Give an action's card the application function that performs it, keeping that
function an ordinary callable. Where it is on screen, whether it is switched
on, and which row it belongs to stay with each live button (`connectAction`).

### Type Parameters

#### Id

`Id` *extends* `string`

#### F

`F` *extends* (...`args`) => `any`

### Parameters

#### card

[`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `"none"`\>

What `actionCard()` returned. It says everything about the action.

#### options

[`DefineActionOptions`](/api/index/type-aliases/DefineActionOptions)\<`"inputless"`, `false`, `F`, `Id`\>

The exact application `mutate`, and how it proves it worked.

### Returns

[`DefinedAction`](/api/index/type-aliases/DefinedAction)\<`F`, `Id`, `"inputless"`\>

## Call Signature

> **defineAction**\<`Id`, `F`\>(`card`, `options`): [`DefinedAction`](/api/index/type-aliases/DefinedAction)\<`F`, `Id`, `"scalar"`\>

Defined in: [src/action/definition.ts:235](https://github.com/footprintjs/hcifootprint/blob/main/src/action/definition.ts#L235)

Give an action's card the application function that performs it, keeping that
function an ordinary callable. Where it is on screen, whether it is switched
on, and which row it belongs to stay with each live button (`connectAction`).

### Type Parameters

#### Id

`Id` *extends* `string`

#### F

`F` *extends* (...`args`) => `any`

### Parameters

#### card

[`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `PayloadInput`\>

What `actionCard()` returned. It says everything about the action.

#### options

[`DefineActionOptions`](/api/index/type-aliases/DefineActionOptions)\<`"scalar"`, `false`, `F`, `Id`\>

The exact application `mutate`, and how it proves it worked.

### Returns

[`DefinedAction`](/api/index/type-aliases/DefinedAction)\<`F`, `Id`, `"scalar"`\>

## Call Signature

> **defineAction**\<`Id`, `F`\>(`card`, `options`): [`DefinedAction`](/api/index/type-aliases/DefinedAction)\<`F`, `Id`, `"host"`\>

Defined in: [src/action/definition.ts:242](https://github.com/footprintjs/hcifootprint/blob/main/src/action/definition.ts#L242)

Give an action's card the application function that performs it, keeping that
function an ordinary callable. Where it is on screen, whether it is switched
on, and which row it belongs to stay with each live button (`connectAction`).

### Type Parameters

#### Id

`Id` *extends* `string`

#### F

`F` *extends* (...`args`) => `any`

### Parameters

#### card

[`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `"none"` \| `undefined`\>

What `actionCard()` returned. It says everything about the action.

#### options

[`DefineActionOptions`](/api/index/type-aliases/DefineActionOptions)\<`"host"`, `false`, `F`, `Id`\>

The exact application `mutate`, and how it proves it worked.

### Returns

[`DefinedAction`](/api/index/type-aliases/DefinedAction)\<`F`, `Id`, `"host"`\>
