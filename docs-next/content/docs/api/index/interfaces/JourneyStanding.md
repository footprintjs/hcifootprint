---
title: JourneyStanding
---

# Interface: JourneyStanding

Defined in: [src/atom/types.ts:2119](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2119)

WHERE ONE JOURNEY STANDS — [Session.journeyStanding](/api/index/classes/Session#journeystanding)'s answer, folded
fresh from the plan, the decisions book, retained settlements and frame
history every time you ask.

Its `standing` strings are data on THIS type alone.

## Properties

### evidence

> **evidence**: `object`

Defined in: [src/atom/types.ts:2139](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2139)

Why that word, in facts — pointers and structural evidence.

#### about?

> `optional` **about?**: `string`

`'with-the-human'` — the app's own words for what is being decided (DATA).

#### blockedOn?

> `optional` **blockedOn?**: `FilterCondition`[]

`'blocked'` — the conditions that did not hold.

#### guardUnevaluated?

> `optional` **guardUnevaluated?**: `string`[]

Guard keys taken on faith — carried, never resolved. Taken-on-faith is not blocked.

#### made?

> `optional` **made?**: `boolean` \| `"unknown"`

`'with-the-human'` — whether the app's own `doneWhen` holds (see [DecisionStatus.made](/api/index/interfaces/DecisionStatus#made)).

#### madeBy?

> `optional` **madeBy?**: [`Principal`](/api/index/type-aliases/Principal)

`'with-the-human'` — who made it, from the decisions book. Absent unless identity carried it.

#### step?

> `optional` **step?**: `string`

The governing step (the first not-done step in chain order), where one exists.

#### stepsDone

> **stepsDone**: `number`

#### stepsTotal

> **stepsTotal**: `number`

#### transitionId?

> `optional` **transitionId?**: `string`

`'failed'` — a POINTER to the settled fire. The receipt itself is [Session.settlementOf](/api/index/classes/Session#settlementof)'s to give.

***

### journeyId

> **journeyId**: `string`

Defined in: [src/atom/types.ts:2120](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2120)

***

### standing

> **standing**: `"failed"` \| `"done"` \| `"blocked"` \| `"in-progress"` \| `"with-the-human"`

Defined in: [src/atom/types.ts:2132](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L2132)

- `'done'` — every step is done, or a completed frame closed it.
- `'in-progress'` — open, and nothing is holding it (including a journey
  nobody has started: `stepsDone: 0` says plainly that nothing has fired).
- `'with-the-human'` — the governing step's decision belongs to a person and
  nothing was fired: the human answers through the app's own control.
- `'blocked'` — the governing step's guard was evaluated and failed.
- `'failed'` — the governing step's LAST attempt came to rest badly. NEVER
  minted from any pause: a refusal is not an execution, so nothing ran and
  nothing failed.
