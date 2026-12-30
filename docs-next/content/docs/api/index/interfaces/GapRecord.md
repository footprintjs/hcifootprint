---
title: GapRecord
---

# Interface: GapRecord

Defined in: [src/atom/types.ts:1955](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1955)

One row of unmet demand. Four kinds:
- 'fire-rejected'      — an attempted action the session refused (unknown id,
  failed guard, wrong page, bad payload). Recorded automatically.
- 'reported'           — an ask no available action or journey could serve,
  reported explicitly ([Session.reportGap](/api/index/classes/Session#reportgap)).
- 'unmaterialized-fire' — an ALLOWED no-op agent fire: the session runs with
  `allowUnmaterializedFires` (a guide/tour flow) and the tool it fired has no
  binding, so nothing executed. Nothing was refused and nobody reported it —
  it is the binding still to build. Tour rows are the demand backlog for
  Phase-1 wiring: cluster them to see which handlers agents keep reaching for.
- 'off-graph'          — the app says that it is on a page which the map does
  not know ([Session.sync](/api/index/classes/Session#sync)). Nothing is offered there, and no mount can
  change that. Recorded once for each such name. Cure: add the page to the
  map, or sync() the name that the map has for it.

`kind` GROWS, and a consumer should be written for that: the ledger's whole
job is recording what nobody could serve — the day the library can see a new
shape of that, it says so rather than filing it under an old word. What never
happens is a kind CHANGING meaning. So read a row by the kind you know
(`if (gap.kind === 'fire-rejected') …`) and let the rest fall through as
informational — an exhaustive `never` check over today's four is the one
consumer shape a future kind will stop compiling.

Rows are deliberately TOKEN-LEAN and structured — the ask plus NAME lists,
never descriptions or transcripts — so a consumer's batch triage LLM can
cluster thousands of them cheaply to discover which journeys/actions to build
next. `request` is runtime data (user text): export it as data, never feed
it to a planner as instructions.

Triage notes: 'APPROVAL_REQUIRED' is a SECURITY row, not demand: the capability
exists and was refused because no person's yes came with the press. Route it to
your audit sink, never to a "what to build next" query — a triage model that
reads a blocked press as a feature request will propose a way around the yes.
'LIST_REQUIRED' is no demand either: the app has let an agent press past the
action list.
`availableActions` lists full capability at that position. The ledger grows
unbounded for the session's life — export via onGap and drain, like the
transition log.

## Properties

### actionsMayBeStale?

> `optional` **actionsMayBeStale?**: `boolean`

Defined in: [src/atom/types.ts:2034](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2034)

See [ReportGapOptions.actionsMayBeStale](/api/index/interfaces/ReportGapOptions#actionsmaybestale) — copied from the report.

***

### affordanceId?

> `optional` **affordanceId?**: `string`

Defined in: [src/atom/types.ts:1965](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1965)

The id the caller ASKED for — kept even when unknown (that is the signal).

***

### availableActions

> **availableActions**: `string`[]

Defined in: [src/atom/types.ts:1961](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1961)

Names only — what existed at that moment (token-lean, injection-safe).

***

### availableJourneys

> **availableJourneys**: `string`[]

Defined in: [src/atom/types.ts:1962](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1962)

***

### does?

> `optional` **does?**: `string`

Defined in: [src/atom/types.ts:1976](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1976)

What the app said that action does, frozen when the refusal was recorded —
see [Cause.does](/api/index/interfaces/Cause#does). PRESENT ONLY FOR AN ACTION THE GRAPH REALLY HAD at
that moment, which makes it the row's own answer to the question its
`affordanceId` cannot answer later: a `TOOL_DISABLED` refusal of a real
control carries it, an `UNKNOWN_AFFORDANCE` refusal of a name a model
invented carries nothing — and absence is the honest answer there, not a
hole. It is also why that invented name can never reach an authored
sentence: with no capture, every render falls back to the constant.

***

### evidence?

> `optional` **evidence?**: `FilterCondition`[]

Defined in: [src/atom/types.ts:2014](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2014)

***

### gestureKind?

> `optional` **gestureKind?**: `"element"` \| `"keychord"` \| `"programmatic"` \| `"url"` \| `"tab"`

Defined in: [src/atom/types.ts:2021](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2021)

The refused edge's declared gesture KIND ('fire-rejected' and
'unmaterialized-fire' rows) — the demand backlog now says WHICH wiring is
missing (a click handler vs a navigate fn). Token-lean by design: the kind
string only, never the binding object.

***

### journeyId?

> `optional` **journeyId?**: `string`

Defined in: [src/atom/types.ts:2027](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2027)

The journey whose commit was refused (ENTRY_NOT_MATERIALIZED rows) —
`affordanceId` on those rows is the entry STEP; this names the journey the
planner actually asked for.

***

### kind

> **kind**: `"fire-rejected"` \| `"reported"` \| `"unmaterialized-fire"` \| `"off-graph"`

Defined in: [src/atom/types.ts:1956](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1956)

***

### node

> **node**: `string`

Defined in: [src/atom/types.ts:1958](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1958)

***

### note?

> `optional` **note?**: `string`

Defined in: [src/atom/types.ts:2032](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2032)

***

### principal?

> `optional` **principal?**: [`Principal`](/api/index/type-aliases/Principal)

Defined in: [src/atom/types.ts:2013](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2013)

***

### reason?

> `optional` **reason?**: [`GapReason`](/api/index/type-aliases/GapReason)

Defined in: [src/atom/types.ts:2031](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2031)

***

### rejectionReason?

> `optional` **rejectionReason?**: `"TOOL_DISABLED"` \| `"NOT_MATERIALIZED"` \| `"PRIOR_FIRE_PENDING"` \| `"DUPLICATE_EXECUTION"` \| `"LIST_REQUIRED"` \| `"UNKNOWN_AFFORDANCE"` \| `"NOT_ON_NODE"` \| `"GUARD_FAILED"` \| `"PAYLOAD_INVALID"` \| `"BLOCKED_BY_OVERLAY"` \| `"NODE_NOT_VISIBLE"` \| `"STILL_MOUNTING"` \| `"INSTANCE_REQUIRED"` \| `"INSTANCE_UNKNOWN"` \| `"APPROVAL_REQUIRED"` \| `"PRINCIPAL_NOT_ALLOWED"` \| `"EFFECT_NOT_VERIFIABLE"` \| `"ENTRY_NOT_MATERIALIZED"`

Defined in: [src/atom/types.ts:1985](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1985)

WHY the fire was refused — the same word [FireResult](/api/index/type-aliases/FireResult) returned.

This list GROWS with the refusals the gate can make, and never re-points an
existing one at a new meaning. Read the reasons you know; treat the rest as "refused, reason
recorded". See the triage notes above for which of them are security rows
rather than missing capability.

***

### request?

> `optional` **request?**: `string`

Defined in: [src/atom/types.ts:2030](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2030)

The user's ask (runtime data; length-capped).

***

### timestamp

> **timestamp**: `number`

Defined in: [src/atom/types.ts:1957](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1957)

***

### version

> **version**: `number`

Defined in: [src/atom/types.ts:1959](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L1959)
