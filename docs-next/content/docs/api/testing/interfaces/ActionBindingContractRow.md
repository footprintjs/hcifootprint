---
title: ActionBindingContractRow<Id>
---

# Interface: ActionBindingContractRow\<Id\>

Defined in: [src/action/contracts.ts:78](https://github.com/footprintjs/hcifootprint/blob/main/src/action/contracts.ts#L78)

One row from the canonical live-binding inventory.

## Type Parameters

### Id

`Id` *extends* `string` = `string`

## Properties

### coverage

> `readonly` **coverage**: [`BindingCoverage`](/api/index/type-aliases/BindingCoverage)

Defined in: [src/action/contracts.ts:80](https://github.com/footprintjs/hcifootprint/blob/main/src/action/contracts.ts#L80)

***

### interactiveHost?

> `readonly` `optional` **interactiveHost?**: [`InteractiveHostResolution`](/api/testing/type-aliases/InteractiveHostResolution)

Defined in: [src/action/contracts.ts:85](https://github.com/footprintjs/hcifootprint/blob/main/src/action/contracts.ts#L85)

The adapter's committed resolution result, never inferred from a locator.

***

### ref

> `readonly` **ref**: [`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)\<`Id`\>

Defined in: [src/action/contracts.ts:79](https://github.com/footprintjs/hcifootprint/blob/main/src/action/contracts.ts#L79)

***

### requestedCapabilities?

> `readonly` `optional` **requestedCapabilities?**: readonly [`ActionBindingCapability`](/api/testing/type-aliases/ActionBindingCapability)[]

Defined in: [src/action/contracts.ts:81](https://github.com/footprintjs/hcifootprint/blob/main/src/action/contracts.ts#L81)

***

### requiresInteractiveHost?

> `readonly` `optional` **requiresInteractiveHost?**: `boolean`

Defined in: [src/action/contracts.ts:83](https://github.com/footprintjs/hcifootprint/blob/main/src/action/contracts.ts#L83)

Whether this adapter must resolve a real interactive descendant.
