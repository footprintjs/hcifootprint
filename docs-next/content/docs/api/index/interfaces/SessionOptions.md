---
title: SessionOptions
---

# Interface: SessionOptions

Defined in: [src/atom/types.ts:817](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L817)

## Properties

### allowUnmaterializedFires?

> `optional` **allowUnmaterializedFires?**: `boolean`

Defined in: [src/atom/types.ts:858](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L858)

Let AGENT fires of declared-but-unbound tools proceed as honest no-ops
(executed: false, materialized: false on the result) instead of the
default NOT_MATERIALIZED rejection. For guide/tour/plan flows — the
Phase-0 rung walking the graph without touching the app. Navigation
claims still move the cursor (that is the tour); re-sync() before
trusting position. Default false (fail-closed).

***

### attributionPolicy?

> `optional` **attributionPolicy?**: [`AttributionPolicy`](/api/index/type-aliases/AttributionPolicy)

Defined in: [src/atom/types.ts:890](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L890)

HOW HARD THIS SESSION IS ALLOWED TO GUESS when a state report does not say
which fire it is about. Default `'default'` — today's ladder, byte for byte.

`'strict'` turns off the two rungs that are guesses:
- FIFO (`'queue-order'`) is never used. Arrival order is not evidence.
- a signature match must be UNAMBIGUOUS — nothing else pending may even
  partly explain the delta (traverse/attribution.ts, THE SIGNATURE RULE).

An unplaceable delta is then recorded as an `'unknown'` stimulus and the
fire STAYS PENDING rather than being falsely closed. That is the trade, and
it is the whole reason this is opt-in: a fire that never gets its report
waits forever, visibly ([Session.pending](/api/index/classes/Session#pending),
[Session.awaitingSettlement](/api/index/classes/Session#awaitingsettlement)), instead of quietly borrowing somebody
else's report. Apps whose taps pass `transitionId` lose nothing at all.

The STAMP is not affected by this option: every transition carries its
[Attribution](/api/index/interfaces/Attribution) in both modes, because disclosure is never a policy.

***

### captureProduced?

> `optional` **captureProduced?**: `boolean`

Defined in: [src/atom/types.ts:849](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L849)

Capture each handler's RETURN value onto its transition (sanitized+capped)
as the "act → get data back" channel — TransitionRecord.produced. Default
true. Set false to opt a session out entirely (handlers whose returns are
internal and should never reach the agent).

***

### commitValues?

> `optional` **commitValues?**: `"full"` \| `"delta"`

Defined in: [src/atom/types.ts:840](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L840)

Commit-log value encoding (footprintjs dial). Default 'delta'.

***

### effectPolicy?

> `optional` **effectPolicy?**: [`EffectPolicy`](/api/index/interfaces/EffectPolicy)

Defined in: [src/atom/types.ts:908](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L908)

REQUIRE THAT A HIGH-EFFECT ACTION CAN BE CHECKED. Off by default. See
[EffectPolicy](/api/index/interfaces/EffectPolicy) — and note the thing it deliberately does not do:
`'state-delta'` does not satisfy it, because key presence is not value
correctness.

***

### enforcePrincipalPolicy?

> `optional` **enforcePrincipalPolicy?**: `boolean`

Defined in: [src/atom/types.ts:901](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L901)

ENFORCE `mayInvoke`, as actions declare it in [PrincipalPolicy](/api/index/interfaces/PrincipalPolicy). Off by
default, and with it off that list is disclosure exactly as `humanDecides`
is. On, a fire from a principal outside of it is refused
(`PRINCIPAL_NOT_ALLOWED`, naming the kinds required).

The rest of a policy does not go by this switch. `requiresHumanApproval`
counts in every session. `decisionOwner` is NEVER enforced: an owner is not a
permission; an app that wants the agent kept out says `mayInvoke: ['human']`.

***

### navigate?

> `optional` **navigate?**: (`href`) => `void` \| `Promise`\<`void`\>

Defined in: [src/atom/types.ts:870](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L870)

The caller's OWN router navigation (e.g. `(href) => router.push(href)`).
PRESENCE of this option is the opt-in: with it, an edge whose gesture
yields a literal href — an explicit `url` binding, else the fully-literal
route of the page it claims to navigate to — materialises through this
function, so a pure URL navigation needs no fake do-nothing
handler to get past NOT_MATERIALIZED. Registered handlers still win, and
the synthesized navigation rides the SAME invocation machinery: resolve →
effectStatus 'performed'; throw → 'refused' with the honest rollback.
Without this option such an edge stays NOT_MATERIALIZED: fail-closed.

#### Parameters

##### href

`string`

#### Returns

`void` \| `Promise`\<`void`\>

***

### node

> **node**: `string`

Defined in: [src/atom/types.ts:819](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L819)

Starting page id.

***

### now?

> `optional` **now?**: () => `number`

Defined in: [src/atom/types.ts:916](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L916)

The clock for the times that the session itself writes down (epoch ms): when
work began and ended, when a report from outside came in. Defaults to
`Date.now`. Inject one to hold it still in a test — the same option name and
default the tree layer uses for its grace timers (traverse/nav-session.ts), so
the two never disagree.

#### Returns

`number`

***

### onWarn?

> `optional` **onWarn?**: (`message`) => `void`

Defined in: [src/atom/types.ts:842](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L842)

Dev-warning sink (StrictMode re-registrations, handler errors). Default console.warn.

#### Parameters

##### message

`string`

#### Returns

`void`

***

### redactedFields?

> `optional` **redactedFields?**: [`RedactedFields`](/api/index/interfaces/RedactedFields)

Defined in: [src/atom/types.ts:838](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L838)

Fields to hide INSIDE the data a transition carries — a fire's payload, a
handler's return. The sibling of `redactedKeys` (which governs state keys and
never touched a payload), aimed per channel and opt-in: absent, nothing
changes. See [RedactedFields](/api/index/interfaces/RedactedFields).

***

### redactedKeys?

> `optional` **redactedKeys?**: `string`[]

Defined in: [src/atom/types.ts:831](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L831)

Keys stored as 'REDACTED' in the commit log while live state keeps raw values.

***

### state?

> `optional` **state?**: `Record`\<`string`, `unknown`\>

Defined in: [src/atom/types.ts:821](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L821)

Initial projected state (the lean snapshot guards read — not the whole app).

***

### stateTap?

> `optional` **stateTap?**: `boolean`

Defined in: [src/atom/types.ts:829](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L829)

Whether this session receives updateState() reports (a router/store tap).
Default: true when `state` was provided, false otherwise. Without a tap,
declared-writes fires settle on handler completion (or immediately when
nothing executes) with effectVerified 'unobservable' — instead of staying
pending forever (the D18 rung-killer fix).
