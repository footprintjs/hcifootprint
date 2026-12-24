---
title: ActionBindingUpdate<Input>
---

# Interface: ActionBindingUpdate\<Input\>

Defined in: [src/action/types.ts:240](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L240)

Mutable committed facts for one stable connection identity.

## Extended by

- [`ConnectActionOptions`](/api/index/interfaces/ConnectActionOptions)

## Type Parameters

### Input

`Input`

## Properties

### busy?

> `readonly` `optional` **busy?**: () => `string` \| `undefined`

Defined in: [src/action/types.ts:249](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L249)

#### Returns

`string` \| `undefined`

***

### coverage?

> `readonly` `optional` **coverage?**: [`BindingCoverage`](/api/index/type-aliases/BindingCoverage)

Defined in: [src/action/types.ts:250](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L250)

***

### enabled?

> `readonly` `optional` **enabled?**: () => `boolean` \| `undefined`

Defined in: [src/action/types.ts:248](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L248)

#### Returns

`boolean` \| `undefined`

***

### humanReporting?

> `readonly` `optional` **humanReporting?**: [`HumanReporting`](/api/index/type-aliases/HumanReporting)

Defined in: [src/action/types.ts:252](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L252)

***

### input?

> `readonly` `optional` **input?**: () => `Input`

Defined in: [src/action/types.ts:247](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L247)

Live value reader. Direct connection invocation reads it at invocation;
a principal port's `offers()` reads and retains it while minting an exact
bound offer.
The definition-side payload shape is `inputSchema`.

#### Returns

`Input`

***

### locators?

> `readonly` `optional` **locators?**: readonly [`Binding`](/api/index/type-aliases/Binding)[]

Defined in: [src/action/types.ts:251](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L251)
