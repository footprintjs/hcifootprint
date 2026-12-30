---
title: ContextfulOptions
---

# Interface: ContextfulOptions

Defined in: [src/contextful/types.ts:78](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L78)

What `contextful(fn, opts)` takes. Everything is optional; the defaults are the honest minimum.

## Properties

### anchor?

> `optional` **anchor?**: [`AnchorSource`](/api/index/type-aliases/AnchorSource)

Defined in: [src/contextful/types.ts:89](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L89)

The element this action lives at. Required for [watch](/api/index/interfaces/ContextfulOptions#watch); a getter is
the SSR-safe form (nothing reads the DOM until the session attaches).

***

### expect?

> `optional` **expect?**: [`ActionExpectation`](/api/index/interfaces/ActionExpectation)

Defined in: [src/contextful/types.ts:105](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L105)

What the app expects to SEE at the anchor when this action really happens.

***

### include?

> `optional` **include?**: readonly `string`[]

Defined in: [src/contextful/types.ts:96](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L96)

THE VALUE ALLOWLIST — payload key names that may be captured BY VALUE, plus
the reserved [ERROR\_MESSAGE](/api/index/variables/ERROR_MESSAGE). Nothing outside it ever carries a value
into the record through this wrapper (law 1). Absent means: no values at
all, which is the honest minimum.

***

### onStimulus?

> `optional` **onStimulus?**: (`event`) => `void`

Defined in: [src/contextful/types.ts:114](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L114)

Anchor events NO invocation claimed — the human moving around the control
without performing the action (law 3: outside the window is stimulus, never
part of the action). Isolated: a listener that throws never reaches the
app's own event dispatch.

#### Parameters

##### event

[`SensedEvent`](/api/index/interfaces/SensedEvent)

#### Returns

`void`

***

### principal?

> `optional` **principal?**: [`DirectPrincipal`](/api/index/type-aliases/DirectPrincipal)

Defined in: [src/contextful/types.ts:107](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L107)

Who a direct (app-initiated) call is filed under. Default 'user'.

***

### redact?

> `optional` **redact?**: (`value`, `key`) => `unknown`

Defined in: [src/contextful/types.ts:103](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L103)

The app's own redactor, run over every allowlisted value before it is
recorded. The library never invents a redaction policy — it only promises
that yours is the last word. Return whatever should stand in the record; a
redactor that throws costs the value its slot and nothing else.

#### Parameters

##### value

`unknown`

##### key

`string`

#### Returns

`unknown`

***

### watch?

> `optional` **watch?**: `boolean`

Defined in: [src/contextful/types.ts:84](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L84)

Attach anchor-scoped listeners and one observer at [anchor](/api/index/interfaces/ContextfulOptions#anchor). Off by
default — sensing is the half that touches the DOM, so it is the half an
app opts into.
