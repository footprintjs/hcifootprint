---
title: ActionRuntimeOptions
---

# Interface: ActionRuntimeOptions

Defined in: [src/action/types.ts:847](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L847)

## Properties

### contractActivation?

> `readonly` `optional` **contractActivation?**: [`ActionContractActivation`](/api/index/type-aliases/ActionContractActivation)

Defined in: [src/action/types.ts:854](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L854)

`require-active` (default) rejects clauses this small runtime cannot
enforce. Self-validating and adapter-supported input schemas are enforced;
unsupported formats are rejected in strict mode or disclosure-only when
`disclosure` is selected explicitly.

***

### history?

> `readonly` `optional` **history?**: [`ActionHistoryPolicy`](/api/index/interfaces/ActionHistoryPolicy)

Defined in: [src/action/types.ts:867](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L867)

Bound the settled history. Absent: every transition is kept until
 `forgetTransition` releases it.

***

### inputSchemaAdapter?

> `readonly` `optional` **inputSchemaAdapter?**: [`ActionInputSchemaAdapter`](/api/index/interfaces/ActionInputSchemaAdapter)

Defined in: [src/action/types.ts:856](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L856)

Optional validator for schema formats that are otherwise disclosure-only.

***

### kinds?

> `readonly` `optional` **kinds?**: [`KindCatalog`](/api/index/interfaces/KindCatalog)

Defined in: [src/action/types.ts:864](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L864)

The kind vocabulary this runtime is governed by — `declareKinds()` builds
the default; any object with synchronous `has()`/`describe()` serves.
Unmounted is a CHOICE the runtime keeps visible: declarations are then
accepted and reported ungoverned by `kindGovernance()`, never silently
unchecked. A mounted catalog must be immutable — answers are memoized.
