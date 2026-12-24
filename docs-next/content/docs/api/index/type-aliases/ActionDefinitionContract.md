---
title: ActionDefinitionContract
---

# Type Alias: ActionDefinitionContract

> **ActionDefinitionContract** = `object` & \{ `inputSchema?`: `"none"`; `invocation`: `"inputless"`; `settle?`: [`ActionSettleContract`](/api/index/type-aliases/ActionSettleContract); \} \| \{ `inputSchema?`: `object`; `invocation`: `"scalar"`; `settle?`: [`ActionSettleContract`](/api/index/type-aliases/ActionSettleContract); \} \| \{ `inputSchema?`: `never`; `invocation`: `"host"`; `settle?`: `ActionSettleWithoutProgress`; \}

Defined in: [src/action/types.ts:150](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L150)

Authored semantics carried by a definition. Reachability belongs to a live
binding, and each invocation branch states its payload/progress laws.

## Type Declaration

### does

> `readonly` **does**: `string`

Stable, app-authored sentence describing the action's meaning.

### guard?

> `readonly` `optional` **guard?**: [`ActionGuardContract`](/api/index/type-aliases/ActionGuardContract)

### needs?

> `readonly` `optional` **needs?**: `Readonly`\<`Record`\<`string`, [`ActionChannel`](/api/index/interfaces/ActionChannel) & `object`\>\>

### principal?

> `readonly` `optional` **principal?**: [`PrincipalPolicy`](/api/index/interfaces/PrincipalPolicy) & `object` \| [`PrincipalPolicy`](/api/index/interfaces/PrincipalPolicy) & `object` \| [`PrincipalPolicy`](/api/index/interfaces/PrincipalPolicy) & `object`

Invocation authority and decision ownership.

### produces?

> `readonly` `optional` **produces?**: [`ActionChannel`](/api/index/interfaces/ActionChannel)

### role?

> `readonly` `optional` **role?**: [`CanonicalRole`](/api/index/type-aliases/CanonicalRole)
