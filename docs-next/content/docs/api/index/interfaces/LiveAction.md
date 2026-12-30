---
title: LiveAction
---

# Interface: LiveAction

Defined in: [src/graph/sources/types.ts:82](https://github.com/footprintjs/hcifootprint/blob/main/src/graph/sources/types.ts#L82)

One action a live store publishes: WHERE it lives (node, plus instance for a
repeats card), WHAT it is (the RegisteredActionDef vocabulary mounts already
speak — does/handler/when/writes/goTo/…), and whether it is currently
clickable. `${node}.${name}` (+instance) is the action's IDENTITY across
snapshots — same key means same action.

## Extends

- [`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef)

## Properties

### binding?

> `optional` **binding?**: [`Binding`](/api/index/type-aliases/Binding)

Defined in: [src/tree/types.ts:46](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L46)

How to reach it on screen (optional — L0b actuation; handlers don't need it).

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`binding`](/api/index/interfaces/RegisteredActionDef#binding)

***

### blockedBecause?

> `optional` **blockedBecause?**: [`BlockedBecause`](/api/index/interfaces/BlockedBecause) \| (() => [`BlockedBecause`](/api/index/interfaces/BlockedBecause) \| `undefined`)

Defined in: [src/tree/types.ts:96](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L96)

YOUR OWN REASON THIS CONTROL IS OFF, and who clears it — served only while
the control is off, and only ever as data.

`enabledWhen` proves a control is greyed and hands the reader the conjuncts
that failed; that is EVIDENCE, and it is derived. This is the other half:
the sentence your component already knows ("waiting for the upload to
finish") and the one fact no evidence carries — WHO can clear it. See
[BlockedBecause](/api/index/interfaces/BlockedBecause).

```ts
next: {
  does: 'Continue to review',
  blockedBecause: { says: 'Waiting for the receipt to finish uploading', clearedBy: 'app' },
}
```

The FUNCTION form is for a reason that changes while the page is open. It
is a READER, declared like `holds`: it runs at the moment a row is
assembled, never cached, and returning `undefined` says nothing at all.
Keep it a read — it runs on a hot path, and a reader that throws costs the
row its sentence and nothing else.

```ts
blockedBecause: () => (upload.pending
  ? { says: `Uploading ${upload.name}…`, clearedBy: 'app' }
  : undefined),
```

It never disables anything: declaring it on a control nothing has switched
off changes not one byte of what is served. Say WHY here; say WHETHER with
`enabledWhen`, `enabled:`, `setEnabled`, or a live store row.

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`blockedBecause`](/api/index/interfaces/RegisteredActionDef#blockedbecause)

***

### busy?

> `optional` **busy?**: `string`

Defined in: [src/graph/sources/types.ts:96](https://github.com/footprintjs/hcifootprint/blob/main/src/graph/sources/types.ts#L96)

The store's own label for "this one is working right now" ('Saving…') — the
served row's `busy`, on the wire your app already has. Absent says NOTHING
about the control, never "idle", and there is no boolean form.

***

### concurrency?

> `optional` **concurrency?**: [`ConcurrencyPolicy`](/api/index/interfaces/ConcurrencyPolicy)

Defined in: [src/tree/types.ts:218](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L218)

MAY A SECOND FIRE OVERLAP AN UNRESOLVED FIRST? Default `'parallel'`: yes.

```ts
'pay-invoice': {
  does: 'Pay the invoice', confirm: true, writes: ['invoice.paid'],
  concurrency: { mode: 'single-flight', scope: 'payload' },
}
```

Under `'single-flight'` a fire made while a prior occurrence is still
unresolved is refused `PRIOR_FIRE_PENDING`, carrying that fire's id and the
doors that can settle it. It clears on settlement and on nothing else — no
timeout, no second look, and not the caller reporting it done. See
[ConcurrencyPolicy](/api/index/interfaces/ConcurrencyPolicy).

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`concurrency`](/api/index/interfaces/RegisteredActionDef#concurrency)

***

### confirm?

> `optional` **confirm?**: `boolean`

Defined in: [src/tree/types.ts:115](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L115)

Requires explicit confirmation (the high-effect gate).

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`confirm`](/api/index/interfaces/RegisteredActionDef#confirm)

***

### does

> **does**: `string`

Defined in: [src/tree/types.ts:44](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L44)

AUTHORED intent, one string two readers (the label of the app = what an agent reads of the action).

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`does`](/api/index/interfaces/RegisteredActionDef#does)

***

### enabled?

> `optional` **enabled?**: `boolean`

Defined in: [src/graph/sources/types.ts:90](https://github.com/footprintjs/hcifootprint/blob/main/src/graph/sources/types.ts#L90)

False = on screen but greyed out (flows to TOOL_DISABLED). Default true.

***

### enabledWhen?

> `optional` **enabledWhen?**: [`WhereFilter`](/api/index/type-aliases/WhereFilter)\<`Record`\<`string`, `unknown`\>\>

Defined in: [src/tree/types.ts:62](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L62)

Is this control currently CLICKABLE? Declarative disabledness — a different
question from `when`, which decides whether the control is here at all. A
failed `when` HIDES the action; a false `enabledWhen` SERVES it as a greyed
button (`enabled: false` on the edge) and refuses a fire as TOOL_DISABLED.

Declare it from the same expression that renders `<button disabled={…}>` and
an agent stops discovering the answer by clicking. Keys it cannot evaluate
never disable anything — the library does not guess a control greyed out.

NOT composed with ancestor `when`s: this is the control's own state, not
its position in the tree.

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`enabledWhen`](/api/index/interfaces/RegisteredActionDef#enabledwhen)

***

### goTo?

> `optional` **goTo?**: `string`

Defined in: [src/tree/types.ts:113](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L113)

Page this action claims to navigate to (a top-level page id).

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`goTo`](/api/index/interfaces/RegisteredActionDef#goto)

***

### handler?

> `optional` **handler?**: [`ActionHandler`](/api/index/type-aliases/ActionHandler)

Defined in: [src/traverse/action-group.ts:8](https://github.com/footprintjs/hcifootprint/blob/main/src/traverse/action-group.ts#L8)

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`handler`](/api/index/interfaces/RegisteredActionDef#handler)

***

### humanDecides?

> `optional` **humanDecides?**: [`HumanDecides`](/api/index/interfaces/HumanDecides)

Defined in: [src/tree/types.ts:163](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L163)

THIS CHOICE IS THE PERSON'S TO MAKE — not a gate on the agent acting, but a
statement that the decision itself belongs to a human.

`confirm` asks whether the agent may ACT after a human's yes. This says the
agent's correct move is to PRESENT options and stop: the human answers
through this control in the app, and the flow moves because the world moved.

```ts
'choose-shipping-speed': {
  does: 'Choose a shipping speed',
  writes: ['checkout.shipping'],
  humanDecides: {
    about: 'which shipping speed',
    doneWhen: { 'checkout.shipping': { ne: '' } },
  },
}
```

It is a fact about the CONTROL, declared once and inherited by every journey
that names it — a per-journey split would let two lists disagree about one
control's owner. It is DISCLOSURE: nothing is refused, and no refusal word
exists for it. See [HumanDecides](/api/index/interfaces/HumanDecides).

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`humanDecides`](/api/index/interfaces/RegisteredActionDef#humandecides)

***

### input?

> `optional` **input?**: `unknown`

Defined in: [src/tree/types.ts:130](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L130)

Payload contract: Zod, JSON Schema, any `.safeParse`/`.parse` validator —
or the literal `'none'`, meaning "this control takes NO input". A caller
that sends one anyway is refused with the shape it sent, and a blank
payload is erased before it can reach the handler and override the app's
own defaults.

A validator judges every press, whoever presses. A plain JSON Schema tells
an agent what to send, and the action list holds the agent to it. It never
stops a person: a page often takes more than its description says.

OMITTING `input` says something different: the library does not know the
shape, so it advertises nothing rather than inventing an empty contract.

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`input`](/api/index/interfaces/RegisteredActionDef#input)

***

### instance?

> `optional` **instance?**: `string`

Defined in: [src/graph/sources/types.ts:88](https://github.com/footprintjs/hcifootprint/blob/main/src/graph/sources/types.ts#L88)

Instance key when the action belongs to one card of a repeats container.

***

### name

> **name**: `string`

Defined in: [src/graph/sources/types.ts:86](https://github.com/footprintjs/hcifootprint/blob/main/src/graph/sources/types.ts#L86)

Leaf action name (same segment law as every authored name).

***

### node

> **node**: `string`

Defined in: [src/graph/sources/types.ts:84](https://github.com/footprintjs/hcifootprint/blob/main/src/graph/sources/types.ts#L84)

Node path the action lives on (a page or declared container).

***

### observability?

> `optional` **observability?**: [`Observability`](/api/index/type-aliases/Observability)

Defined in: [src/tree/types.ts:201](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L201)

HOW WOULD ANYONE SEE THAT THIS HAPPENED — `'state-delta'`,
`'postcondition'`, `'navigation'`, `'external'` or `'unobservable'`.

Declared, never inferred, and it refuses nothing on its own. A session
created with `effectPolicy: { highEffectRequiresVerify: true }` reads it and
refuses a high-effect action whose effect nobody could check — where
`'state-delta'` deliberately does NOT count, because key presence is not
value correctness. See [Observability](/api/index/type-aliases/Observability).

Two coherence rules are refused HERE, at authoring, whether or not any
session enforces anything: `'postcondition'` needs a `verify`, and
`'navigation'` needs a `goTo`.

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`observability`](/api/index/interfaces/RegisteredActionDef#observability)

***

### principalPolicy?

> `optional` **principalPolicy?**: [`PrincipalPolicy`](/api/index/interfaces/PrincipalPolicy)

Defined in: [src/tree/types.ts:186](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L186)

WHO MAY PERFORM THIS, WHOSE CHOICE IT IS, AND WHETHER A PERSON'S YES IS
NEEDED — three separate facts, three fields, never one word.

`humanDecides` above is disclosure and stays disclosure. This is its
enforceable neighbour. `requiresHumanApproval` counts in every session,
exactly as `confirm: true` does. `mayInvoke` enforces NOTHING until the
session is created with `enforcePrincipalPolicy: true`.

```ts
'transfer-funds': {
  does: 'Transfer the balance',
  confirm: true,
  principalPolicy: { mayInvoke: ['human'], requiresHumanApproval: true },
}
```

Note the vocabulary: a policy names an ACTOR (`'human'`), while a record
files an act under a principal (`'user'`). Writing `mayInvoke: ['user']` is
refused at this door with the correction, rather than silently locking a
person out of their own control. See [PrincipalPolicy](/api/index/interfaces/PrincipalPolicy).

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`principalPolicy`](/api/index/interfaces/RegisteredActionDef#principalpolicy)

***

### reads?

> `optional` **reads?**: `string`[]

Defined in: [src/tree/types.ts:111](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L111)

State keys this action's OUTCOME DEPENDS ON — the read side of `writes`,
and the one an app is asked for so a reader can be told that something it
depends on moved.

```ts
settle: { does: 'Settle the claim', writes: ['purse.left'], reads: ['claim.total'] },
```

Not `when`: that decides whether the control is HERE. This says what the
outcome is computed FROM. Declared, never inferred — see [Effect.reads](/api/index/interfaces/Effect#reads).

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`reads`](/api/index/interfaces/RegisteredActionDef#reads)

***

### role?

> `optional` **role?**: [`CanonicalRole`](/api/index/type-aliases/CanonicalRole)

Defined in: [src/tree/types.ts:219](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L219)

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`role`](/api/index/interfaces/RegisteredActionDef#role)

***

### verify?

> `optional` **verify?**: [`VerifyContract`](/api/index/type-aliases/VerifyContract)

Defined in: [src/tree/types.ts:138](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L138)

The app's OWN check that firing this really did something — evaluated once,
at settlement, and the only thing that can turn a handler that merely RAN
into an honest refusal. Either a filter over projected state
(`{ 'wizard.recipe': { ne: '' } }`) or a synchronous predicate whose closure
may read whatever the app can see, the DOM included.

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`verify`](/api/index/interfaces/RegisteredActionDef#verify)

***

### when?

> `optional` **when?**: [`WhereFilter`](/api/index/type-aliases/WhereFilter)\<`Record`\<`string`, `unknown`\>\>

Defined in: [src/tree/types.ts:48](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L48)

Availability guard over projected state (AND-composed with every ancestor `when`).

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`when`](/api/index/interfaces/RegisteredActionDef#when)

***

### writes?

> `optional` **writes?**: `string`[]

Defined in: [src/tree/types.ts:98](https://github.com/footprintjs/hcifootprint/blob/main/src/tree/types.ts#L98)

State keys this action claims to change.

#### Inherited from

[`RegisteredActionDef`](/api/index/interfaces/RegisteredActionDef).[`writes`](/api/index/interfaces/RegisteredActionDef#writes)
