---
title: MapNode
---

# Interface: MapNode

Defined in: [src/tree/types.ts:254](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L254)

## Properties

### children

> **children**: `string`[]

Defined in: [src/tree/types.ts:265](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L265)

Child NODE paths (actions are not children — see NavigationGraph.actionNodes).

***

### description?

> `optional` **description?**: `string`

Defined in: [src/tree/types.ts:271](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L271)

***

### guard?

> `optional` **guard?**: [`WhereFilter`](/api/index/type-aliases/WhereFilter)\<`Record`\<`string`, `unknown`\>\>

Defined in: [src/tree/types.ts:270](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L270)

The node's OWN `when` (action guards already carry the composed chain).

***

### id

> **id**: `string`

Defined in: [src/tree/types.ts:258](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L258)

Last path segment.

***

### instances?

> `optional` **instances?**: (`state`) => `string`[]

Defined in: [src/tree/types.ts:272](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L272)

#### Parameters

##### state

`Record`\<`string`, `unknown`\>

#### Returns

`string`[]

***

### kind

> **kind**: [`NodeKind`](/api/index/type-aliases/NodeKind)

Defined in: [src/tree/types.ts:259](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L259)

***

### overlay

> **overlay**: `boolean`

Defined in: [src/tree/types.ts:267](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L267)

True for a blocking modal (kind 'modal' with blocks !== false).

***

### page

> **page**: `string`

Defined in: [src/tree/types.ts:263](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L263)

Owning page id (== path's first segment).

***

### parent

> **parent**: `string` \| `null`

Defined in: [src/tree/types.ts:261](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L261)

Parent path; null for pages.

***

### path

> **path**: `string`

Defined in: [src/tree/types.ts:256](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L256)

Dot path — the node's identity ('checkout.confirm-order').

***

### repeats

> **repeats**: `boolean`

Defined in: [src/tree/types.ts:268](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L268)
