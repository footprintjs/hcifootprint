---
title: ActionRuntimeOptions
---

# Interface: ActionRuntimeOptions

Defined in: [src/action/runtime-options.ts:49](https://github.com/footprintjs/hcifootprint/blob/main/src/action/runtime-options.ts#L49)

## Properties

### contractActivation?

> `readonly` `optional` **contractActivation?**: [`ActionContractActivation`](/api/index/type-aliases/ActionContractActivation)

Defined in: [src/action/runtime-options.ts:56](https://github.com/footprintjs/hcifootprint/blob/main/src/action/runtime-options.ts#L56)

`require-active` (default) rejects clauses this small runtime cannot
enforce. Self-validating and adapter-supported input schemas are enforced;
unsupported formats are rejected in strict mode or disclosure-only when
`disclosure` is selected explicitly.

***

### history?

> `readonly` `optional` **history?**: [`ActionHistoryPolicy`](/api/index/interfaces/ActionHistoryPolicy)

Defined in: [src/action/runtime-options.ts:69](https://github.com/footprintjs/hcifootprint/blob/main/src/action/runtime-options.ts#L69)

Bound the settled history. Absent: every transition is kept until
 `forgetTransition` releases it (the pre-2.6 behaviour).

***

### inputSchemaAdapter?

> `readonly` `optional` **inputSchemaAdapter?**: [`ActionInputSchemaAdapter`](/api/index/interfaces/ActionInputSchemaAdapter)

Defined in: [src/action/runtime-options.ts:58](https://github.com/footprintjs/hcifootprint/blob/main/src/action/runtime-options.ts#L58)

Optional validator for schema formats that are otherwise disclosure-only.

***

### kinds?

> `readonly` `optional` **kinds?**: [`KindCatalog`](/api/index/interfaces/KindCatalog)

Defined in: [src/action/runtime-options.ts:66](https://github.com/footprintjs/hcifootprint/blob/main/src/action/runtime-options.ts#L66)

The kind vocabulary this runtime is governed by — `declareKinds()` builds
the default; any object with synchronous `has()`/`describe()` serves.
Unmounted is a CHOICE the runtime keeps visible: declarations are then
accepted and reported ungoverned by `kindGovernance()`, never silently
unchecked. A mounted catalog must be immutable — answers are memoized.

***

### session?

> `readonly` `optional` **session?**: `ActionSession`

Defined in: [src/action/runtime-options.ts:80](https://github.com/footprintjs/hcifootprint/blob/main/src/action/runtime-options.ts#L80)

Join every connection to this session, so one press is one act in both
records. A person's press is filed on the session as it happens, with how it
ended; an agent acts through the session, which runs the live control.

Pass the session `createSession()` returned. Each definition's id must be the
map's own action id and each `node` a place the map offers it — anything else
is refused at `connectAction()`. Absent: the runtime keeps its own record and
no session hears about it.
