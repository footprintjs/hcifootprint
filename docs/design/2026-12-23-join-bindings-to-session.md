# Join action bindings to the Session

Status: **DRAFT — built on branch `feat/join-bindings-to-session`, not released.** Written against
5.4.0. Every "today" line below was read off the code or run. "What building changed" near the end
records where the first design was wrong.

> [One card per action](2026-12-24-one-card-per-action.md) replaces the first half of rule 6 and the last
> point of "What building changed". A button now brings the map's own card, so there are no two names to
> match, and whether an action takes input is said once, on the card.

## The problem, in one example

A page has two **Invite** buttons: one in the toolbar, one in a menu. Both are connected with
`connectAction`. A person presses the toolbar button. Then the menu closes.

The binding knows everything about that press: which button, who pressed it, when it finished,
whether it failed. The agent's Session knows **nothing**: it has no row. So the agent looks, sees no
invite, and sends a second one — even when the map says `concurrency: { mode: 'once' }`.

The page watcher does not fill the hole. When a binding owns an element the watcher deliberately
stands down for it (`projectBinding`), so today the Session's record of that press is empty. The
Session's own registration door does not fill it either: it keeps one handler per action, so when
the newest copy closes, the older button that is still on screen is forgotten.

## The change

One option:

```ts
const session = graph.createSession({ node: 'team' });
const runtime = createActionRuntime({ session });
const invite = defineAction(inviteCard, { mutate: sendInvite }); // the card the map lists

connectAction(runtime, invite, { node: 'team', instance: 'toolbar', invokedBy: 'user', coverage: 'executable' });
connectAction(runtime, invite, { node: 'team', instance: 'menu',    invokedBy: 'user', coverage: 'executable' });
```

Every connection made on that runtime is **joined**: one press is one act, written in both books.
Without the option nothing changes.

## The rules

1. **A person's press is a report.** `invoke()`, `invokeContinuation()` and the `user`/`system` ports
   run the app's function exactly as before and write one Session row, settled by how the function
   ends (finished, failed, or lost its reply). If the Session refuses to file the row, the app's
   function still runs and the refusal is on the gap record. This is the path `contextful()` already
   uses for a direct call.
2. **The agent has one door.** It acts through the Session (`fire()`, `do_action`), where `once`,
   single-flight, guards and approval are checked. The Session then runs the exact live button, so
   the binding's record gets a row too, filed under the agent. On a joined runtime
   `forPrincipal('agent')` and `invokedBy: 'agent'` are refused with a sentence naming that door. This
   is the existing law, "an agent has exactly one door into this library and it is `fire()`".
3. **Who pressed is declared, never guessed.** No `invokedBy` is filed as `unknown`. It counts as an
   act, but it does not reopen a `once` action, because only a person does that.
4. **Closing one copy never loses another.** The Session holds every live copy.
5. **Never guess between copies.**
   - A control connected with a name (`instance`) is called by its name. The row lists the names, and
     a call without one is refused `INSTANCE_REQUIRED`, exactly as for a list row today.
   - Copies with the same name, or none, are interchangeable only when they would do the same work.
     A copy that brings its own `input` is read, and if two copies would send different input, the
     call is refused `PAYLOAD_INVALID`. A caller may send the input of the one it means.
   - Copies that are switched off are left out. If all are off, the call is refused `TOOL_DISABLED`.
6. **The button brings the map's own card**, and `node` must be a place on the map that lists it.
   Anything else is refused at `connectAction`, not discovered later. A list row must be connected with
   its `instance`. Nothing splits or completes an id.
7. **The card's own limits still hold.** An action whose card says `mayInvoke: ['human']` is refused to
   the agent (`PRINCIPAL_NOT_ALLOWED`) even though the Session is the one asking.
8. **The two rows name each other.** `runtime.transitionFor(ref).sessionTransitionId` is the Session
   row for the same act. The Session row is the authority on the outcome.
9. **A control's own input is not copied into the Session record.** The app never chose to disclose
   it. When a host listener's input is unknown, the row does not claim one, and a repeat check that
   compares input treats "unknown" as "could be the same".

React: `useActionBinding` gains `invokedBy`, passed straight through to `connectAction`.

## Where the code goes

| file | job |
|---|---|
| `src/traverse/joined-actions.ts` (new) | the Session's list of live copies, and the one function that chooses a copy or refuses |
| `src/action/session-seat.ts` (new) | the binding's side: describe one live control to the Session, and wrap a run so it is reported |
| `connection-builder.ts` | takes the seat at connect, runs a copy the Session admitted, leaves at disconnect |
| `nav-session.ts` | `joinAction()`; `fire()` asks the chooser |
| `session.ts` | the direct-call path takes a principal and an unknown input |

The two sides meet in one small typed interface, `ActionSession`. It is not exported: an app passes the
session that `createSession()` returned.

To make room under the file-size limits, code moved without changing: `instances.ts`,
`mount-options.ts`, `registry-key.ts`, `held-value.ts` and `direct-call.ts` out of the two session
files, and
`runtime-options.ts` out of the action types.

## What building changed

- **A blank is nothing.** The first draft refused any input sent to a control that takes none. The
  library already treats `{}`, `''` and `null` as "nothing" for such an action, and a model often
  sends one, so the same rule is used here. A real value is still refused.
- **A page listener's input is always unknown**, unless the action takes none. The control's own
  reader may be one render behind the event the listener is handling, so reading it would be a guess.
- **One action, one function.** A handler registered on the Session and a connected control for the
  same action are refused together, whichever comes first. Two functions under one name could do
  different work.
- **A press inside the run is the same act.** When the Session runs a control and that function
  presses the same control, there is one row. Another list row, or an input known to be different, is
  another act and gets its own.
- **Who acts inside a run is whoever asked for it.** The first build filed a button pressed by the
  agent's own act under the button's `invokedBy`, a person. That opened `once` again, and the agent
  could repeat the work. The Session now files it under whoever asked for the running act. The
  binding's record does too, except for a press through a `user` or `system` port, which keeps the
  port's own word there.
- **A made-up name is refused.** Where no copy has a name, a call that gives one is refused
  `INSTANCE_UNKNOWN`. Otherwise each new name counted as a new copy under `once` with
  `scope: 'instance'`.
- **An action offered on several pages means the copy on this page.** Pages can be kept alive while
  hidden, and the first build could run a copy on a page the person had left.
- **A named copy beside an unnamed one is warned about.** A caller picks by name, so nobody can call
  the one without.
- **A result that starts its work when awaited is started once.** Two records wait on it, and such a
  result would otherwise have run twice.
- **A refusal never quotes a control's own input.** A schema's message can contain the value it
  refused; when that value came from the control, the caller is told only whose input it was.
- **The React hook stores the new render before it announces it.** Announced first, the agent's row
  showed the state of the render before.
- **`once` opens again only after the work has ended.** Anything filed as a person's used to open it,
  also while the action's own function was running. A person's Save whose function pressed Filter opened
  Save again, and the agent repeated it. This changes the rule for every session, not only a joined one,
  and the owner decided it: a person who really acts meanwhile has to act once more afterwards.
- **Everything one press sets off is one piece of work.** "Invite and close" pressed two buttons, and
  the second one opened the first again. Functions started inside a running one now share its ending, and
  an ending is read only when the code running at that moment is done, which covers a plain click handler
  that presses two buttons. The owner decided this too.
- **One place says that an action takes no input.** The fire turned a blank into nothing and the
  approval card kept it, so an approved call was refused every time. The approval card, the approval
  check and the fire now all read it from the action's own description.

## Not in this version

- **Later proof does not travel by itself.** If a binding settles its effect after the function
  returned, the app can hand it over with `session.observeEffect(sessionTransitionId, …)`. Doing it
  automatically could close a row before the app's own state report arrives, and lose that evidence.
- Each part saying what it shows right now (the next idea worth borrowing from vizfootprint).
- Agent plans (`beginWalk`) on a joined runtime: they use the agent port, which rule 2 closes.
- Stopping a person's own quick double press. The app's function runs both times, as today.
- A button nobody connected. It is still only what the page watcher can make of it.
- A press on a page listener blocks more than it must. Its input is unknown, so with `once` counted
  per input the agent is refused every input until a person acts again. `connection.invoke()` knows
  its input and does not have this limit.
- A press made after an `await`, or from a timer. Only a press made before the first `await` can be
  recognised as part of the same act. A later one is filed under that button's own `invokedBy`. If that
  is a person, it opens every `once` action whose work had already ended.
- A definition called directly (`invite()`) files nothing, so `once` does not count it.
- A `once` action described in place whose button only the page watcher sees. Another connected button
  the same click presses opens it again, because the Session did not run the first and cannot know that
  the two belong together.
- A press the Session refuses to file (rule 1) does not close `once`. `contextful()` has the same limit.
- A control in a closed dialog that stays mounted counts as on screen until the app calls
  `session.setVisible(node, false)`, as with `registerActions`. A press in a part still marked hidden is
  refused, so the app says `true` again when it opens.
- With `once` counted per instance or per input, each named copy counts on its own.
- An action that needs a recorded approval, on a control that brings its own input: refused unless the
  agent sends that same input, because the person must see what they approve.

## How we will know it works

Each line is a test that fails without the change:

1. The example above: older button pressed, newer closed, the agent is refused `DUPLICATE_EXECUTION`
   and the work ran once.
2. The agent acts through the Session: one Session row, one binding row, both `agent`.
3. A failure and a lost reply reach the Session from a person's press.
4. Two copies with different input: the agent is refused, then names one and that one runs.
5. The agent cannot reach a joined control by the binding port.
6. The page watcher and a joined button write one act for one press, not two.
7. A runtime without `session` behaves exactly as in 5.4.0.

The tests are `test/joined-bindings.test.ts` and `test/joined-react.test.ts`.
