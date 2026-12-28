---
title: Registration
---

# Interface: Registration

Defined in: [src/registry/registry.ts:39](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L39)

## Extended by

- [`BindingRegistration`](/api/index/interfaces/BindingRegistration)

## Properties

### affordanceId

> **affordanceId**: `string`

Defined in: [src/registry/registry.ts:40](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L40)

***

### binding?

> `optional` **binding?**: [`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)\<`string`\>

Defined in: [src/registry/registry.ts:61](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L61)

Structured identity for registrations made through the Action Binding
Protocol. Absent on the legacy flat registration door, which was never
handed a node or instance and must not invent either one.

***

### busy?

> `optional` **busy?**: `string`

Defined in: [src/registry/registry.ts:55](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L55)

The app's own label for "this control is working right now" (the spinner in
the button). Absent means the app has not said — never "not busy". Purely a
carried fact: this layer neither reads it nor times it out.

***

### enabled

> **enabled**: `boolean`

Defined in: [src/registry/registry.ts:49](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L49)

False when the control is on screen but not currently clickable (a greyed
button). The tool is still SERVED to the agent — with an honesty marker —
but firing it is refused as TOOL_DISABLED. Default true.

***

### group

> **group**: `string`

Defined in: [src/registry/registry.ts:41](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L41)

***

### handler

> **handler**: [`ActionHandler`](/api/index/type-aliases/ActionHandler)

Defined in: [src/registry/registry.ts:42](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L42)

***

### registeredAt

> **registeredAt**: `number`

Defined in: [src/registry/registry.ts:43](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L43)
