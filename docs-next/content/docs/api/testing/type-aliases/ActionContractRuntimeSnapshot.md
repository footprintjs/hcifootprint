---
title: ActionContractRuntimeSnapshot
---

# Type Alias: ActionContractRuntimeSnapshot

> **ActionContractRuntimeSnapshot** = \{ `complete`: `true`; `predicateVerification`: `boolean`; `principalEnforcement`: `boolean`; \} \| \{ `complete`: `false`; `predicateVerification?`: `boolean`; `principalEnforcement?`: `boolean`; \}

Defined in: [src/action/contracts.ts:129](https://github.com/footprintjs/hcifootprint/blob/main/src/action/contracts.ts#L129)

Normalized runtime switches. A complete snapshot carries every effective
boolean; a partial snapshot may omit facts the caller cannot currently know.

## Union Members

### Type Literal

\{ `complete`: `true`; `predicateVerification`: `boolean`; `principalEnforcement`: `boolean`; \}

#### complete

> `readonly` **complete**: `true`

#### predicateVerification

> `readonly` **predicateVerification**: `boolean`

Whether this environment will execute function-valued settle.verify clauses.

#### principalEnforcement

> `readonly` **principalEnforcement**: `boolean`

***

### Type Literal

\{ `complete`: `false`; `predicateVerification?`: `boolean`; `principalEnforcement?`: `boolean`; \}

#### complete

> `readonly` **complete**: `false`

#### predicateVerification?

> `readonly` `optional` **predicateVerification?**: `boolean`

Omitted when predicate-executor activation is not yet known.

#### principalEnforcement?

> `readonly` `optional` **principalEnforcement?**: `boolean`
