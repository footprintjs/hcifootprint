# traverse — the driver (layer 2)

**Job:** the `traverse()` counterpart to footprintjs's `run()`. A `Session` is a traversal moved **one edge at a time from outside** — `fire()` (agent), wrapped triggers / the future DOM sensor (user), `sync()` (world) — all into ONE footprint commit log with provenance.

**Depends on:** `atom/`, `registry/`, `serve/`, and foottrace's record — written through `foottrace/write` and read through `foottrace`. Guard evaluation and schema helpers still come from `footprintjs/advanced`; its executor, frame and scope are not used.

The commit discipline that makes foottrace's toolchain work unchanged on UI sessions:

```
one settled transition → one fresh RecordFrame at the root address (under the session's ONE encoding)
  → noted reads (guard keys, as they stood when the action was fired) + staged writes (the settled delta)
  → commit() → one CommitBundle
```

so `causalChain` / `sliceForKey` / `arrayProvenance` answer "why is the app in this state?" with zero new query code (`session.why(key)`).

Also lives here: CAS on `cursorVersion` + guard re-evaluation at fire time · settlement/attribution (transitionId-precise > explicit-stimulus > FIFO) · tier-2 effect-signature inference (exactly-one match, `inferred` flag) · journey frames (commit/leave/demote, derived dependency DAG) · `contextBrief()` (the traverse-path delta, authored strings only).

Longevity rules (from the footprint execution-model adjudication): a fresh frame per transition (nothing holds it after its commit), every write at the root address, monotonic `runtimeStageId` counter.

**One record per session, written through `foottrace/write`.** The record layer introduced in footprintjs 9.47.0 now lives in foottrace 1.0.0: the heap (`SharedMemory`), the log (`EventLog`) and one step's frame (`RecordFrame`). The session holds the heap, the log and ONE frozen encoding, and builds a fresh frame per transition (`session.ts · #state`, `#log`, `#encoding`, `#frameReading`, `#commitDelta`). A fire's frame is built when its guard is read, and waits with it. So an answer that comes after another commit says when the guard was read (`beganAt`), and `why()` does not take that other commit for what the guard has read. Before 2.7.0 it borrowed the engine's frame for this (`ExecutionRuntime` + `newRoot` + a `ScopeFacade` with a read tap); the record is byte-identical across both moves:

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

`Session.commitLog()` returns `CommitBundle[]`. Import that type directly from `foottrace`; hcifootprint no longer re-exports it. The runtime API and record bytes are unchanged. The supported engine is the host-supplied `footprintjs ^14.0.0` required peer; record writing and reading use `foottrace ^2.1.0`.

## settlement.ts + handler-result.ts — "was it actually done?"

`fire()` is synchronous, but the handler it invokes is always deferred, so the
result carries **two** answers: `effectStatus` (what is known at return time —
never `'performed'`, by construction) and `whenSettled` (a promise resolved
ONCE with the final truth, which never rejects; refusals arrive as data).

`settlement.ts` is that promise's machinery — one latch per fired record, first
settlement wins. `handler-result.ts` holds the one narrow test that decides
whether a handler's return value is a REFUSAL (`{ok:false}` — routed exactly
like a throw), an UNKNOWN (`{ok:'unknown'}` — the app lost contact) or DATA
(kept as `produced`). `unknown-outcomes.ts` holds the unknown ones until the app
names each with an answer; they never sit in the pending queue, where they could
take a neighbour's report. "Unknown" overrules a receipt that some state report
closed while the handler ran, and only an explicit answer (`reject`,
`observeEffect`) stands against it. `attempt-verdict.ts`
is the one place an attempt's fate becomes the words `groundTruth()` prints.

`guard-eval.ts` answers a declared condition over the state it is handed,
`record-copy.ts` makes the detached copies that leave the session, and
`brief-line.ts` words one row of `contextBrief()`.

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
  go by the declaration alone, and so does a port that speaks for them
  (`serve/asks-first.ts`).
- Nothing here throws, because a mount that fails would take the button away from
  the person too. What cannot be read lets no agent in, with one warning for each
  action.
- `fire()` reads them at the moment it picks the function, and `available()` shows
  them on the row.

`given-with.ts` is how they travel: under a shared symbol beside `handlers`, and in
the handle, for a live store's row that says a rule later. A rule is added and never
taken back, for the function it came with stays connected too. It is no public option.

What it does not do: the words, the input, the conditions and the address stay
those of the declaration.

## app-listeners.ts — a broken log is no reason for a button to do nothing

The app's own listeners and its `onWarn` run in the middle of a press.
`tellListeners` calls them one by one, and what one throws is a warning.
`safeSink` holds the log: what that throws reaches the app as an unhandled
rejection. Every call of the app's listeners goes through these two.

## approval-gate.ts + same-input.ts + bound-input.ts — an approval we cannot prove is not an approval

`confirm: true` was the AGENT asserting that a human approved: a boolean in the
model's own tool arguments, tied to no recorded decision, so a model that never
asked was indistinguishable from one that got a yes. Worse, nothing in the
library could RECORD a human approval — the only writer of an `'approved'` row
was `fire()` itself, stamping the firing principal on the row that claimed to
authorize it.

`SessionOptions.requireHumanApproval` (opt-in, absent by default) closes it in
two halves. The missing half first: `approveAsk` / `declineAsk` /
`alwaysApprove` / `revokeAlwaysApprove` are human-side doors that stamp
`principal: 'user'` with **no argument to override it**, and require `by`. Then
the gate — one insertion in base `fire()`, after the capability refusals and
before the tour arm, keyed on the PRINCIPAL rather than the door, so a direct
in-process agent fire is gated while the app-self-report tier is not.

`approval-gate.ts` is a PURE function taking the open asks, a row lookup, the
standing grants, the clock and the policy — no `Session` import — because the
verdict has ten branches and every one is something somebody will try; testing
it without a session is what makes each mutation proof three lines.
`pastTheNo` in it is asked for every press of an agent, also where no yes is
needed: a no is a no. Once the person has said no to anything about that button,
the input is copied, and the copy is what is compared and what runs. What cannot
be compared, or not be copied, counts as the one declined, and never as the one a
yes was given to. Nor does a row count that an agent names where there are none:
it gets nobody past a no. To send nothing, `{}`, `''` or `null` is all the same. A yes that the person took back counts as never given: the no
before it holds again.

`same-input.ts` answers "is this the input the human was shown?" and is the one
module in the library that declines toward **REFUSE**: `payload-shape.ts` passes
what it cannot judge because a wrong rejection has no appeal, while an
unprovable match on a security boundary is not a match. Same stance, opposite
default; the reason is which mistake is unrecoverable. Values the receipts
snapshot cannot hold faithfully — a `Map`, a `Date`, a cycle, anything past the
caps — are `'cannot-judge'`, and the gate refuses rather than guessing.

`bound-input.ts` is the reason that comparison means anything. The ask used to
hold the CALLER'S OBJECT, so a caller keeping its reference could change the
payload after the human's yes and the gate compared one object against itself —
verdict `'same'`. The ask now binds a detached copy, and a value that cannot be
copied faithfully binds to a symbol stand-in that can never match, rather than
falling back to the reference (a `Proxy` over a plain object renders faithfully
and refuses to clone — exactly the shape a swap would use).

## payload-shape.ts — the input contract, enforced

A declared schema reached the model but not the door: `.safeParse`/`.parse`
validators ran, a plain **JSON Schema** did not — it only described the payload,
so a planner's guessed key arrived at the handler as `undefined`. This module is
the structural check that closes it, and `expects` on every served action row
(`serve/modes.ts`) is the other half: the shape is visible BEFORE the fire, and
a wrong one comes back as `PAYLOAD_INVALID` carrying what was expected.

**Teachable, not complete** — and the name (`SessionOptions.checkPayloadShape`,
default true) says so. It judges required keys, declared primitive types, closed
objects, one level of nesting; `$ref`/`allOf`/`anyOf`/`oneOf`/`enum`/`format`/
`pattern` it DECLINES to judge and passes, and `patternProperties` stands the
closed-object rule down (it allows keys by regex, which this checker does not
evaluate). Declining is the same stance `#evalGuard` takes on an unevaluable
key: what cannot be evaluated is never reported as false, because a wrong
rejection blocks an action the app would have accepted and the caller has no
appeal.

Messages are built from KEY NAMES and TYPE NAMES only — never values — and both
the count and the length of the names shown are capped, because a received shape
renders what the CALLER sent. `issues` rides `FireResult` to the caller and into
the Mode B rejection a model reads; the gap ledger stores the rejection reason
alone, never this string.

The gate is source-blind: an agent fire, a `user`/`system` fire and the
record-only sensor fire all answer for the payload. That is where zod already
sat in 0.3.0 — a schema is the app's statement about its own door, and a fire
that disagrees with it is drift worth a ledger row whoever made it.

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
  A REFUSED first occurrence minted nothing; an `'unobservable'` one counts,
  because on a repeat-suppression boundary an unprovable non-execution is not
  a non-execution — the same decline-toward-refuse stance as the payload rule.

Scopes are shared words (`action` | `instance` | `payload`), the payload
identity is the approval gate's own canonical rendering, a row that an agent
names where there are none makes no other fire of it, and both verdicts ride
the served row (`heldByPriorFire` / `alreadyPerformed`, action scope only) so a
serving layer never sends a person to approve a fire about to be turned away.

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
