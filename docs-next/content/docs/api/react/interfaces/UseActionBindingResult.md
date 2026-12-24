---
title: UseActionBindingResult<Host, ComposedProps, Id>
---

# Interface: UseActionBindingResult\<Host, ComposedProps, Id\>

Defined in: [src/react/use-action-binding.ts:109](https://github.com/footprintjs/hcifootprint/blob/main/src/react/use-action-binding.ts#L109)

Render output plus a read-only accessor for the currently committed identity.

## Type Parameters

### Host

`Host`

### ComposedProps

`ComposedProps`

### Id

`Id` *extends* `string` = `string`

## Properties

### getBinding

> `readonly` **getBinding**: () => [`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)\<`Id`\> \| `undefined`

Defined in: [src/react/use-action-binding.ts:120](https://github.com/footprintjs/hcifootprint/blob/main/src/react/use-action-binding.ts#L120)

The last committed identity. Undefined before the first host commit, on
SSR, after teardown, or when resolution is an honest failure.

#### Returns

[`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)\<`Id`\> \| `undefined`

***

### hostProps

> `readonly` **hostProps**: `ComposedProps`

Defined in: [src/react/use-action-binding.ts:115](https://github.com/footprintjs/hcifootprint/blob/main/src/react/use-action-binding.ts#L115)

***

### ref

> `readonly` **ref**: [`ActionBindingRefCallback`](/api/react/type-aliases/ActionBindingRefCallback)\<`Host`\>

Defined in: [src/react/use-action-binding.ts:114](https://github.com/footprintjs/hcifootprint/blob/main/src/react/use-action-binding.ts#L114)
