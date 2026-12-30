---
title: SensedEvent
---

# Interface: SensedEvent

Defined in: [src/contextful/types.ts:118](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L118)

One DOM event the anchor saw. Type and name-class only — never content.

## Properties

### at

> **at**: `number`

Defined in: [src/contextful/types.ts:126](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L126)

Epoch ms.

***

### targetRole?

> `optional` **targetRole?**: `string`

Defined in: [src/contextful/types.ts:122](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L122)

The target's own `role` attribute, when it has one.

***

### targetTag?

> `optional` **targetTag?**: `string`

Defined in: [src/contextful/types.ts:124](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L124)

The target's tag name, lowercased — the raw fact behind an absent role.

***

### type

> **type**: `string`

Defined in: [src/contextful/types.ts:120](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L120)

'click' | 'input' | 'change' — the event class, never its data.
