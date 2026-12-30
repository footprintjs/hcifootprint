---
title: Affordance
---

# Interface: Affordance

Defined in: [src/atom/types.ts:659](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L659)

## Properties

### binding?

> `optional` **binding?**: [`Binding`](/api/index/type-aliases/Binding)

Defined in: [src/atom/types.ts:668](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L668)

Optional since D18: a spine tool may exist with only its description
(plannable/tour-able) and gain a binding or handler at mount time.
The v1 fluent builder still requires it at authoring.

***

### blockedBecause?

> `optional` **blockedBecause?**: [`BlockedBecause`](/api/index/interfaces/BlockedBecause) \| (() => [`BlockedBecause`](/api/index/interfaces/BlockedBecause) \| `undefined`)

Defined in: [src/atom/types.ts:702](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L702)

The app's own reason this control is off, compiled from
`ActionDef.blockedBecause` at either authoring door. The OBJECT form is
owned by the graph (cloned, frozen); the FUNCTION form stays by reference,
because it is code — like a validator, and like the value reader `holds`
takes — and is called fresh at every row assembly.

Served ONLY while the row is `enabled: false` (see
[AvailableEdge.blockedBecause](/api/index/interfaces/AvailableEdge#blockedbecause)). Declaring it changes nothing about a
live control.

***

### concurrency?

> `optional` **concurrency?**: [`ConcurrencyPolicy`](/api/index/interfaces/ConcurrencyPolicy)

Defined in: [src/atom/types.ts:729](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L729)

Whether a second fire may overlap an unresolved first, compiled verbatim
from `ActionDef.concurrency`. Absent means `'parallel'`.
See [ConcurrencyPolicy](/api/index/interfaces/ConcurrencyPolicy).

***

### description

> **description**: `string`

Defined in: [src/atom/types.ts:662](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L662)

***

### descriptionSource?

> `optional` **descriptionSource?**: `"declared"` \| `"registration"`

Defined in: [src/atom/types.ts:737](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L737)

Where the planner-facing description came from. Both classes are
developer-AUTHORED source-code literals (the firewall holds either way);
the marker keeps the origin auditable. Default 'declared'.

***

### effect?

> `optional` **effect?**: [`Effect`](/api/index/interfaces/Effect)

Defined in: [src/atom/types.ts:670](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L670)

***

### enabledWhen?

> `optional` **enabledWhen?**: [`WhereFilter`](/api/index/type-aliases/WhereFilter)\<`Record`\<`string`, `unknown`\>\>

Defined in: [src/atom/types.ts:690](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L690)

Declarative DISABLEDNESS — distinct from `guard`, which decides whether the
edge exists here at all. A failed guard HIDES the edge; a false
`enabledWhen` SERVES it carrying `enabled: false` (a greyed button an agent
can see) and refuses an execution fire as TOOL_DISABLED. Authored via
`ActionDef.enabledWhen`, ideally from the same expression that renders
`<button disabled={…}>`. Keys it cannot evaluate never disable anything:
the library does not guess a control greyed out.

***

### guard?

> `optional` **guard?**: [`WhereFilter`](/api/index/type-aliases/WhereFilter)\<`Record`\<`string`, `unknown`\>\>

Defined in: [src/atom/types.ts:669](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L669)

***

### highEffect

> **highEffect**: `boolean`

Defined in: [src/atom/types.ts:730](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L730)

***

### humanDecides?

> `optional` **humanDecides?**: [`HumanDecides`](/api/index/interfaces/HumanDecides)

Defined in: [src/atom/types.ts:709](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L709)

The app's declaration that this control's DECISION belongs to a person,
compiled verbatim from `ActionDef.humanDecides` at either authoring door.
See [HumanDecides](/api/index/interfaces/HumanDecides). Absent means no ownership was declared — never
"the agent's to make", which the library cannot know.

***

### id

> **id**: `string`

Defined in: [src/atom/types.ts:660](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L660)

***

### noInput?

> `optional` **noInput?**: `true`

Defined in: [src/atom/types.ts:678](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L678)

True when the author declared `'none'`: this action takes NO input, and a
caller sending one is refused. Compiled as a FLAG with `schema` left
undefined — deliberately not a synthetic empty schema: whoever asks this
action for a schema hears that it has none.

***

### observability?

> `optional` **observability?**: [`Observability`](/api/index/type-aliases/Observability)

Defined in: [src/atom/types.ts:723](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L723)

How this action's effect can be SEEN, compiled verbatim from
`ActionDef.observability` at either authoring door. See
[Observability](/api/index/type-aliases/Observability). Absent means the app did not say — and under
[EffectPolicy](/api/index/interfaces/EffectPolicy) that absence is what a high-effect fire is refused for.

***

### on

> **on**: `string`[]

Defined in: [src/atom/types.ts:661](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L661)

***

### principalPolicy?

> `optional` **principalPolicy?**: [`PrincipalPolicy`](/api/index/interfaces/PrincipalPolicy)

Defined in: [src/atom/types.ts:716](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L716)

The app's declaration about WHO may perform this and whose choice it is,
compiled verbatim from `ActionDef.principalPolicy` at either authoring door.
See [PrincipalPolicy](/api/index/interfaces/PrincipalPolicy). Absent means nothing was declared — never
"anyone may", which the library cannot know.

***

### role

> **role**: [`CanonicalRole`](/api/index/type-aliases/CanonicalRole)

Defined in: [src/atom/types.ts:731](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L731)

***

### schema?

> `optional` **schema?**: `unknown`

Defined in: [src/atom/types.ts:671](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L671)

***

### verify?

> `optional` **verify?**: [`VerifyContract`](/api/index/type-aliases/VerifyContract)

Defined in: [src/atom/types.ts:680](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L680)

The app's own post-settlement check that this action really happened.
