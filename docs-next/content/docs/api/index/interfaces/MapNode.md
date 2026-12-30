---
title: MapNode
---

# Interface: MapNode

Defined in: [src/tree/types.ts:413](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L413)

## Properties

### children

> **children**: `string`[]

Defined in: [src/tree/types.ts:424](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L424)

Child NODE paths (actions are not children — see NavigationGraph.actionNodes).

***

### description?

> `optional` **description?**: `string`

Defined in: [src/tree/types.ts:430](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L430)

***

### guard?

> `optional` **guard?**: [`WhereFilter`](/api/index/type-aliases/WhereFilter)\<`Record`\<`string`, `unknown`\>\>

Defined in: [src/tree/types.ts:429](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L429)

The node's OWN `when` (action guards already carry the composed chain).

***

### id

> **id**: `string`

Defined in: [src/tree/types.ts:417](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L417)

Last path segment.

***

### instances?

> `optional` **instances?**: (`state`) => `string`[]

Defined in: [src/tree/types.ts:431](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L431)

#### Parameters

##### state

`Record`\<`string`, `unknown`\>

#### Returns

`string`[]

***

### kind

> **kind**: [`NodeKind`](/api/index/type-aliases/NodeKind)

Defined in: [src/tree/types.ts:418](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L418)

***

### overlay

> **overlay**: `boolean`

Defined in: [src/tree/types.ts:426](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L426)

True for a blocking modal (kind 'modal' with blocks !== false).

***

### page

> **page**: `string`

Defined in: [src/tree/types.ts:422](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L422)

Owning page id (== path's first segment).

***

### parent

> **parent**: `string` \| `null`

Defined in: [src/tree/types.ts:420](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L420)

Parent path; null for pages.

***

### path

> **path**: `string`

Defined in: [src/tree/types.ts:415](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L415)

Dot path — the node's identity ('checkout.confirm-order').

***

### repeats

> **repeats**: `boolean`

Defined in: [src/tree/types.ts:427](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L427)
