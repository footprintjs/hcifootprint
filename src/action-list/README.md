# action-list/ — the session's actions in a list that the whole page shares

**Experimental.** What is here may still change in a minor release.

One job: put the actions of a session into an action list, and tell that list what happens. An app that also uses another
library with actions of its own, such as charts, then gives an agent one set of actions and one record.

```ts
import { joinActionList } from 'hcifootprint/action-list';

const screen = joinActionList(session, list);
screen.leave();
```

The list is the one of [FootTrail](https://github.com/footprintjs/foottrailjs), and its shapes are used as they are:
`Action`, `Step`, `Told`. This package needs it as a peer, so the page and each library on it share one copy. Beside its
types, only the judge of an input is loaded here (`foottrailjs/takes`): the page makes the list.
`test/action-list/with-foottrail.test.ts` runs with the real one. What `connectAction` binds belongs to a runtime of its own
and to no session. `../live-controls/` brings that into the list, and the door of this folder gives it out too.

| File           | One job                                                             |
| -------------- | ------------------------------------------------------------------- |
| `join.ts`      | The door: puts the parts together, and takes them apart             |
| `entries.ts`   | Which actions stand in the list: those of the session, each once    |
| `action.ts`    | One action of the session as one action of the list                 |
| `labels.ts`    | The same once more, with what the app is doing with the button      |
| `does.ts`      | What is read of it: the app's words, where it leads, whose choice   |
| `needs.ts`     | What an action waits for before anybody can do it                   |
| `refusal.ts`   | The session's no in the words of the list                           |
| `way.ts`       | Which button leads to another page                                  |
| `uses.ts`      | Which names of the state it uses                                    |
| `input.ts`     | The form of what an agent hands over, and what of it does not fit   |
| `look-ups.ts`  | What an agent can ask without doing anything                        |
| `rows.ts`      | Goes through the session's log, and has each row told               |
| `log.ts`       | What is new in that log                                             |
| `telling.ts`   | What the list has been told of one row                              |
| `beginning.ts` | Who did what, read from a row                                       |
| `word.ts`      | How a press has ended, read from its row                            |
| `pop-up.ts`    | Whether a press of an agent has ended, or waits behind a pop-up     |
| `question.ts`  | What a person is asked: what it does, which one, and with what      |
| `legible.ts`   | A value as a person can read it: no sign in it that nobody sees     |
| `once.ts`      | Who stands in which list, each of them once                         |
| `whose.ts`     | Whether a change is surely the one of this press                    |
| `changes.ts`   | What one commit has changed, as whole values                        |

Nothing in here takes part in what the session does. It reads the log and compares. What it needs beyond the public part
of a session stands in `../traverse/inside.ts`.

## What stays the same

The session checks, refuses, runs and records as before. A person goes on with `session.fire()`, and nothing here can stop
that. For an agent, `session.fire()` runs only what the list brings.

## What an agent through the list is asked for

- **The yes of a person,** for an action with `confirm` or with a policy that wants one, in every session. It stands on the
  step in the list, and not on the row of the session. The question is what the action `does`, the row, and the input, with
  what your checker has changed in place: `Pays the order back "A-17": {"euros":5}`. Where each row brings the whole action, it
  is what that very row says, and just the name of the action where only another row has said something. Signs that nobody sees,
  or that turn the writing around, are spelled. The function gets a copy of just that,
  which the checker does not see again. Only the yes of a person counts. `does` is a fixed text, as everywhere in this library, so let the input say what it is about,
  such as the number of the order. A row is named by its `instance`, so let that be a name of its own, and never its place
  in the table. Where there are no rows, an `instance` is refused: a person would read it, and it would not count. Who may
  do it (`mayInvoke`) counts as in the session, so only with `enforcePrincipalPolicy`.
- **To have seen the last changes.** The list judges that by what an action `reads` and `writes`, and by the names in its
  conditions (`when`, `enabledWhen`). An action that does not say what it reads and what it writes is stopped by every
  change. So say both, with `writes: []` for one that changes nothing. **It can name what another library keeps in the
  list,** such as `shown` for what a chart shows. Then an agent that has not seen the last click on the chart has to look
  again.
- **To press the very button that it was offered,** so to look first. What is put on the page anew is another button under
  the same name: the function of another part, such as a second window, a pop-up that opens again, a page that is entered
  again. An action at the root of the map is another one when any of its pages is entered. Then the agent has to look again,
  and a yes for the one does not count for the other. So let a part stay connected while it is there. Where it is connected
  at each redraw, no yes ever counts. Nor does one for a row, once another row has come that brings the whole action again.
  So let a row bring only its function. **Such a row is known by its `instance` alone:** connected anew under the same name,
  it is the same button, and a yes for it still counts.
- **One part, or one page, that shows one order after the other stays the same button.** So let the state say which one it
  shows, and name that in `reads`. Or connect the part anew for each order. In React that is an effect that names the
  order, and nothing that is new at each redraw.

## What the list hears

- **One step for each row.** When the app takes it back later with `reject()`, that stands on the same step. What comes in
  with `observeEffect()` counts as its end only while the press is not over.
- **Whose change it is, when that is sure:** the report names its press (`updateState(changes, { transitionId })`), it is
  the first one from inside the function of an action that says what it `writes`, before that waits for anything, or it has
  a new value for all that this press `writes`, and no other press at work can have written any of that. One that does not
  say what it `writes` can have written anything. Else the change is told as `unknown`.
- **Who is at work:** a press until its function is through and the session has taken a report for its answer. So is one
  that lost contact, or that the app does not follow any more.
- **That a press is over, as the session sees it:** when one report holds all that it `writes`, also with the old values.
  With the first report that its function makes before it waits for anything, whatever that holds. And once its function is
  through, any report that names no press and is no push ends the oldest press that still waits. So the end can come too
  early, and then an agent hears `done` and not the no that comes after it. Or it comes one report too late. What an app
  can do about that: `docs-next/content/docs/actions/one-list-for-the-page.mdx`, under "What the list hears".
- **That nothing more has changed,** only for a press that went well, and only where the session has seen all that its
  action `writes`.
- **What an agent has handed over,** as it was before your checker had it. With a yes, it stands there as the checker leaves it.
- **What a function gives back,** for the answer to an agent, also when it has reported its change first. One that still
  waits for something after that is not waited for: the press is over by then. What the session has answered itself is left
  out, as in `() => session.updateState({ … })`. Handed on with `whenSettled`, the end of another press is the end of this one,
  but this one has run: under `mode: 'once'` it stays closed.
- **That a press goes on behind a pop-up.** An agent waits for the end of its press. When a pop-up opens before that, it hears
  so at once, `no answer` with the pop-up's buttons in `now`: maybe only its next press can go on. The step says by itself how
  the first one ends. A press that is over in the moment when the pop-up opens is `done`, as that was all it had to do. A
  function that waits for another button without any new pop-up is not seen, so its press stays open: let the function end,
  and let the other button do the rest. When both buttons say that they write the same, nobody can tell whose change it is, and
  one of the steps can stay open, also after later reports. So let only the one in the pop-up say it, and the first one `[]`.
- **What a change is, never what is hidden.** `redactedKeys` stand covered in the state, and `redactedFields` in an input
  (`payload`) and in what a function gives back (`produced`). They cover no error of your functions, nothing that your
  checker says, and not the name of a row (`instance`): the list has to cover those. What the list hides by its name is
  covered in the question for a yes too. The rules of the session know the real values as before. A rule of somebody
  else's action in the same list does not: it cannot tell, and lets no agent through.
- **First of all what the session holds,** as one step `joined` by nobody known. So it can come late. Do not begin the
  record of the list with `session.state()`: that has the hidden values in clear.

## What an agent learns of the page

- **Which page is open:** `youAreOn` in the state, with the step that led there. An app that has this name for something of its
  own keeps it, and then nobody says which page is open.
- **The way to another one:** the no of an action on another page names the button to press now, as `goBy`. It is none that
  says that it writes something, and none that needs a yes. One that does more and does not say so can be named. Nobody looks
  whether it can be pressed just now. After it comes a new look, with the next step of the way.
- **What the app has said of a button,** behind its `does`: the page to which it leads, that a person decides, and that it is not
  meant for an agent. And what it is doing with it just now (`busy`): `Save the draft (now: Saving…)`. Nobody is stopped by these
  words. A new label is another action of the list, so an agent has to look again. When it has gone, the one from before speaks
  again. A button that is off says the app's own reason (`blockedBecause`).
- **Why a value is as it is:** `hci.why` with the name of a value gives what `session.why()` gives. It only looks something up, so it
  leaves no step. For a name that the session does not hold, such as `youAreOn`, it says so.

## What an offer does not know

It names no row, and not what a single row says of its button, as all rows are one action. An action of a row needs `instance`,
and the refusal of a press without one names those there are.

## An input that does not fit

An agent hears first what does not fit, by the names that it has sent: `` `input.payload.euros` has to be number. `` Nothing has
happened then, and nobody was asked. An `input` that is a plain JSON Schema is judged by the very form that the agent reads. A
checker of the app's own is the only judge of its input, as it can take more than its JSON Schema says. The session asks it.

**A person is not held by that.** A page often takes more than its description says, so a click never comes to this judge.
`session.fire()` lets everything through for a plain JSON Schema.

Nobody is asked for a yes to a press that the session would turn away. The list asks it first, about this very press: its row,
the button of that row, an input where none is taken, and a second press under `concurrency`. It gets the words of
`session.fire()`, from the same code. Only a condition stands otherwise: under the name that it is about, `{ card: { eq: …, is: … } }`,
and only when it does not hold. So the list, which hides by name, hides its values too. What the list refuses by itself never comes to `fire()`, so it is not in `session.gaps()`.
The trail tells it to its listeners: `trail.subscribe()`, with `type: 'refused'`.

The signs `#`, `/` and `~` mean something in a record, so they become `-` in a name. Of two actions that get the same name
by that, only the last one is offered. So it is with two sessions of the same map in one list: the newer one covers the
older one until it leaves, or until something of the older one is put on the page anew, or says what it is busy with. And do not call an action at the
root of the map `navigation`, `push`, `timeout`, `unknown` or `left`. Steps that nobody has pressed go by these names, and
they would say what that action `does`.

## Leaving

Nobody tells of the session any more when it has left. So the last thing is one step `left` by nobody known, which says
that all it held is gone, and `youAreOn` too. Two sessions can hold the same name: let the old one leave before the next
one joins, or it takes away what the new one has said.

A press of the list that is still at work goes on, and its step says how it ended and not what it changed. Any other
press at work ends in the list without an answer. A session that comes back begins a new step for a row that says
something new; `about.transitionId` is the same. A press of the list does not have that on its first step, so nobody can
tell that the two are one.

Tests: `test/action-list/`.
