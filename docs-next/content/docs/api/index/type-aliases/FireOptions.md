---
title: FireOptions
---

# Type Alias: FireOptions

> **FireOptions** = `object` & \{ `invoke?`: `boolean`; `source`: `Exclude`\<[`Principal`](/api/index/type-aliases/Principal), `"agent"`\>; \} \| \{ `invoke`: `false`; `source`: `"agent"`; \}

Defined in: [src/atom/types.ts:1503](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1503)

## Type Declaration

### instance?

> `optional` **instance?**: `string`

Instance key for a tool on a repeats container (e.g. an order-card id).

### payload?

> `optional` **payload?**: `unknown`
