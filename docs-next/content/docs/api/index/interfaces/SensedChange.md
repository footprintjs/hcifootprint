---
title: SensedChange
---

# Interface: SensedChange

Defined in: [src/contextful/types.ts:130](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L130)

One change the anchor's observer saw, reduced to its name-class.

## Properties

### at

> **at**: `number`

Defined in: [src/contextful/types.ts:136](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L136)

***

### attribute?

> `optional` **attribute?**: `string`

Defined in: [src/contextful/types.ts:133](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L133)

The attribute that changed, for `kind: 'attribute'`. A NAME; never its value.

***

### kind

> **kind**: `"added"` \| `"removed"` \| `"attribute"` \| `"text"`

Defined in: [src/contextful/types.ts:131](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L131)

***

### targetRole?

> `optional` **targetRole?**: `string`

Defined in: [src/contextful/types.ts:134](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L134)

***

### targetTag?

> `optional` **targetTag?**: `string`

Defined in: [src/contextful/types.ts:135](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L135)
