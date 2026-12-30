# traverse — the driver (layer 2)

**Job:** the `traverse()` counterpart to footprintjs's `run()`. A `Session` is a traversal moved **one edge at a time from outside** — `fire()` (a press, whoever makes it), `sync()` (the world) — all into ONE footprint commit log with provenance.

**Depends on:** `atom/`, `registry/`, and foottrace's record — written through `foottrace/write` and read through `foottrace`. Guard evaluation and schema helpers still come from `footprintjs/advanced`; its executor, frame and scope are not used.

The commit discipline that makes foottrace's toolchain work unchanged on UI sessions:

```
one settled transition → one fresh RecordFrame at the root address (under the session's ONE encoding)
  → noted reads (guard keys, as they stood when the action was fired) + staged writes (the settled delta)
  → commit() → one CommitBundle
```

so `causalChain` / `sliceForKey` / `arrayProvenance` answer "why is the app in this state?" with zero new query code (`session.why(key)`).

Also lives here: guard re-evaluation at fire time · settlement/attribution (transitionId-precise > explicit-stimulus > FIFO) · tier-2 effect-signature inference (exactly-one match, `inferred` flag) · journey frames (commit/leave/demote, derived dependency DAG).

Longevity rules (from the footprint execution-model adjudication): a fresh frame per transition (nothing holds it after its commit), every write at the root address, monotonic `runtimeStageId` counter.

**One record per session, written through `foottrace/write`.** It has three parts: the heap (`SharedMemory`), the log (`EventLog`) and one step's frame (`RecordFrame`). The session holds the heap, the log and ONE frozen encoding, and builds a fresh frame per transition (`session.ts · #state`, `#log`, `#encoding`, `#frameReading`, `#commitDelta`). A fire's frame is built when its guard is read, and waits with it. So an answer that comes after another commit says when the guard was read (`beganAt`), and `why()` does not take that other commit for what the guard has read.

```ts
import { EventLog, RecordFrame, SharedMemory } from 'foottrace/write';

// once per session — SessionOptions.commitValues (default 'delta'); read provenance always on, for why()
const state = new SharedMemory(undefined, initial);
const log = new EventLog(state.getState());
const encoding = Object.freeze({ commitValues, writeProvenance: 'reads-prefix' });
// every transition; for a fire, these lines run when it is fired
const frame = new RecordFrame(state, log);
frame.useEncoding(encoding);
for (const key of guardKeys) {
  frame.readLive(key); // dates the read
  frame.noteRead([], key);
}
// … and these when the answer is there
for (const [key, value] of Object.entries(delta)) {
  frame.write(frame.at([], key), value, 'set', redactedKeys.has(key) ? { whole: true } : undefined);
}
frame.commit(() => ({ stage: stageName, stageId: stageName, runtimeStageId }));
```

Each dial leaves a mark in the log — `'delta'` commits a grown array as an `append` of its tail, `'reads-prefix'` puts `readKeys` on every row — and `test/trace.test.ts` reads both marks back, so a frame that slips back to foottrace's defaults fails there. A `redactedKeys` write carries the whole-value scrub, so the log holds foottrace's `'REDACTED'` and the heap the value; the redaction test in the same file reads both.

`Session.commitLog()` returns `CommitBundle[]`. Import that type directly from `foottrace`. The engine is `footprintjs`, a required peer that the host supplies; record writing and reading use `foottrace`. `package.json` names the versions of both.

## settlement.ts + handler-result.ts — "was it actually done?"

`fire()` is synchronous, but the handler it invokes is always deferred, so the
result carries **two** answers: `effectStatus` (what is known at return time —
never `'performed'`, by construction) and `whenSettled` (a promise resolved
ONCE with the final truth, which never rejects; refusals arrive as data).

`settlement.ts` is that promise's machinery — one latch per fired record, first
settlement wins. `handler-result.ts` holds the one narrow test that decides
whether a handler's return value is a REFUSAL (`{ok:false}` — routed exactly
like a throw), an UNKNOWN (`{ok:'unknown'}` — the app lost contact) or DATA
(kept as `produced`). What the session itself has answered to a report is no
data: a function that hands that on has given nothing back. `unknown-outcomes.ts` holds the unknown ones until the app
names each with an answer; they never sit in the pending queue, where they could
take a neighbour's report. "Unknown" overrules a receipt that some state report
closed while the handler ran, and only an explicit answer (`reject`,
`observeEffect`) stands against it. `error-text.ts` puts an app's error into a
short text, for a warning and for the reason on a row.

`guard-eval.ts` answers a declared condition over the state it is handed, and
`record-copy.ts` makes the detached copies that leave the session.

Kept deliberately apart: `effectStatus` is the INVOCATION axis (did our side
run?) while `TransitionRecord.effectVerified` is the STATE axis (were the
declared writes observed?). They disagree honestly — a tapless handler
completes `'performed'` with `effectVerified: 'unobservable'` — and neither is
averaged into the other.

## already-true.ts — verify conditions that held before firing

Five conditions, one exported function, no state. It answers ONE question at
fire time: do the declared verify conditions hold and cover every declared
write? When they do, `fire()` uses its handler path instead of the state-report
queue and records the condition evidence as `alreadyTrue`. The handler still
runs and can write or fail. The marker does not establish success, no change,
or the conditions after execution.

Condition values come from declarative `verify`; `Effect.writes` contributes
key names, not intended values. A broad invariant can already hold without a
requested input having been applied. An action declaring `writes` and no
declarative verify behaves exactly as it always did. Settlement and any later
live outcome remain separate from this fire-time evidence.

The evaluator is passed IN — the session's own `#evalGuard`, so this can never
answer a question differently from the guard that offered the control.

## agent-rules.ts + given-with.ts — a rule stays with its function

A mounted part can bring a function to an action that is declared already, in the
map or by another part. The declaration stays the one that is served. What the
part said beside the function to hold back an agent, `confirm` and
`principalPolicy`, is kept in `agent-rules.ts` for as long as the part is mounted.

- All of them count together, and with the declaration: a yes is needed as soon as
  one part asks for it, and an agent is let in only where every part lets it in.
- Only an agent, or somebody unknown, is held to them. A person and the app itself
  go by the declaration alone.
- Nothing here throws, because a mount that fails would take the button away from
  the person too. What cannot be read lets no agent in, with one warning for each
  action.
- `fire()` reads them at the moment it picks the function, and `available()` shows
  them on the row.

`given-with.ts` is how they travel: under a shared symbol beside `handlers`, and in
the handle, for a live store's row that says a rule later. A rule is added and never
taken back, for the function it came with stays connected too. It is no public option.

What it does not do: the input, the conditions and the address stay those of the
declaration, and so do the words that an agent reads.

## app-listeners.ts — a broken log is no reason for a button to do nothing

The app's own listeners and its `onWarn` run in the middle of a press.
`tellListeners` calls them one by one, and what one throws is a warning.
`safeSink` holds the log: what that throws reaches the app as an unhandled
rejection. Every call of the app's listeners goes through these two.

## An agent presses through a list

`fire()` runs a press that says `source: 'agent'` only when an action list brings it
(`inside.ts · viaList`), and else refuses `LIST_REQUIRED`. That is one condition, before
anything is looked up. The list knows what the agent has seen, judges what it hands
over, and asks a person for the yes.

- What an agent has already done is reported with `invoke: false`, and written down.
- A press that does not say whose it is stands as `unknown`. It can be the click of a
  person, so it runs. And it is held to all that an agent is held to
  (`principal-policy.ts · answersForItself`).

## The yes of a person

Where the app wants one (`confirm: true`, or a policy with `requiresHumanApproval`),
`fire()` refuses `APPROVAL_REQUIRED`, unless an action list brings the yes. That is
one condition in `session.ts · fire`, behind all that is about the button and behind
who may do it at all.

- The list asks the person, and has the very copy run that was asked about
  (`../action-list/action.ts`, `validate-payload.ts · tidied`). What cannot be copied
  cannot be approved.
- It brings the yes under a symbol that no door of the package hands out
  (`inside.ts · VIA_LIST`). So no option and no word of a caller can pass for it.
- A person (`source: 'user'`) and the app itself (`'system'`) answer for themselves.
  What is only reported (`invoke: false`) is written down, whoever did it.
- A press that does not say whose it is needs a yes too, and has no way to bring one.
  The first refusal of each action tells the app what to do.

## same-input.ts — is it the same input again?

One text for an input, or none where this library cannot render it faithfully: a
`Map`, a `Date`, a cycle, anything past the caps. `single-flight.ts` compares by it.
It declines toward **REFUSE**: an input that cannot be told from the first one counts as
the same, for the other mistake is the second payment.

## validate-payload.ts and no-input.ts — what `fire()` holds a payload against

Two things, and both for every source, the record-only sensor included:

- **A checker of the app's own** (`safeParse` or `parse`, such as Zod). It is the
  app's code at its own door and the only judge of its input, so what it turns away
  is drift worth a ledger row, whoever made it.
- **`input: 'none'`.** A real payload is refused with the shape it sent. A blank one
  (`undefined`, `''`, `{}`) becomes nothing at all, so that it cannot override the
  app's own default.

A plain **JSON Schema** describes a payload and turns nothing away here. A page often
takes more than its description says, and a click of a person that works must not be
refused by it. An agent reads the description before it presses (`expects.ts`), and the
action list holds it to that before anybody is asked for a yes
(`../action-list/input.ts`).

What `no-input.ts` says is built from KEY NAMES and TYPE NAMES only — never values —
and both the count and the length of the names shown are capped, because a received
shape renders what the CALLER sent. `issues` rides `FireResult` to the caller; the gap
ledger stores the rejection reason alone, never this string.

## named-row.ts — the row that a press names

On a node with rows a press has to say which one it means. This file says what
stands against it: none was named, or it is not there. It looks among ALL rows,
and an answer names fifty of them at most. Only the app's own list of rows can
prove that one does not exist; rows that are merely mounted cannot.

## repeats.ts, with single-flight.ts + once.ts — one law at two ranges

`repeats.ts` is the law: what a second press is told. It only looks, so `fire()`
goes by it, and an action list hears the same before it asks a person for a yes.
The other two keep the books it reads.

Both answer "what counts as the same fire again", through ONE shared matcher
(`sameFire`) and one declaration door (`ActionDef.concurrency`), so the two
suppressions can never disagree about identity. They differ only in window:

- **`mode: 'single-flight'`** refuses a repeat while the first occurrence is
  UNRESOLVED (`PRIOR_FIRE_PENDING`); the window closes on real settlement,
  through any of four doors, and on nothing else — no clock, no look.
- **`mode: 'once'`** keeps the window open PAST settlement: one EXECUTED
  occurrence per scope for the session (`DUPLICATE_EXECUTION`, receipt in
  hand). It reopens only when a **person acts on the screen** after the
  receipt — and the repeat then FIRES carrying `FireResult.repeated` (report,
  don't refuse: the field lesson a consumer's hand-rolled version paid for).
  A REFUSED first occurrence minted nothing (but a function that hands on how
  another press has failed has run itself, and keeps it); an `'unobservable'` one counts,
  because on a repeat-suppression boundary an unprovable non-execution is not
  a non-execution — the same decline-toward-refuse stance as the payload rule.

Scopes are shared words (`action` | `instance` | `payload`), the payload
identity is the text of `same-input.ts`, a row that an agent
names where there are none makes no other fire of it, and both verdicts ride
the served row (`heldByPriorFire` / `alreadyPerformed`, action scope only) so
nobody sends a person to approve a fire about to be turned away.

## Answering with a value: `tryJourneyPlan()`

`commitJourney()` returns `{ok:false, reason:'UNKNOWN_JOURNEY', known}` while
`journeyPlan()` threw, so a caller holding a model-supplied id handled the same
question two ways. `tryJourneyPlan()` is the second door, returning that identical
failure shape; `journeyPlan()` keeps throwing for the internal callers that pass
an id the spec just yielded, where an unknown one is a bug that should stop.
Membership is `Object.hasOwn` — the ids arriving here are untrusted, and
`journeys['constructor']` is truthy on a plain object.

## declared-here.ts — which declared action a name means

A function registered on a node names its action in a word. `declared-here.ts` is
where that word is turned into an id: an action on that node first, then a
root-level action offered on its page. Where only other pages offer it, the
function is not connected and the app is warned, because nothing says whether it
meant that action or one of its own. A whole dotted id is taken at its word.

## said-by-parts.ts + mounted-action.ts — an action that only mounted parts declare

Of an action that the map does not have, more than one part can say what it does:
a part that is mounted twice, or the rows of a list. `said-by-parts.ts` keeps what
each of them says, for as long as it is mounted, and answers two questions.

- **Who speaks for the action?** The newest declaration. A part that brought its
  function to an action which another one had declared, and said for itself what it
  does, waits (`given-with.ts`: the rows of a live store, `registerAction()`). When
  the one who speaks leaves, the newest of the others does. So a button never goes
  because the part of something else has. What such a part says is only then judged:
  what is no declaration is passed over, with one warning, and its own button goes on
  as long as somebody speaks.
- **What does this very row say?** Its newest words, or else those for all rows.
  What only another row has said never counts for it, because a person who is asked
  would say yes to something else.

`mounted-action.ts` makes the action of what a part says, by the laws of the
compiler and in its words.

## nav-session.ts — the D18 composition layer

`InteractionSession extends Session` and is where the independent layers meet: the
authored tree (`tree/`) × the presence sensor (`presence/`) × this driver.
The fused priority stack: **router sync owns the page level → authored
semantics own meaning (modal overlay, tab prior, repeats) → mount handles own
presence below the router-confirmed page → explicit visibility signals own
shown/hidden**. Focus is set ONLY by sync()/fire() evidence, with
nearest-active-ancestor fallback (modal-close auto-resume for free).

Honesty rules: derived facts carry markers (`activation: 'assumed'`,
`presence: 'unknown'`, `enumeration: 'mounted-window'`); refused fires are
typed, retriable where true (`STILL_MOUNTING`), and always gap-ledger rows;
multi-mounted tabs serve a flagged union — never a guessed winner.

World-motion scoping (the version split): node presence/visibility flips
flush ONE microtask-coalesced `structure-swap` transition and bump
`version` + `structureVersion`; instance churn inside `repeats` containers
bumps nothing global. StrictMode/HMR mount flicker cancels to nothing.
