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
`Action`, `Step`, `Told`. This package needs it as a peer, so the page and each library on it share one copy. Only its types
are imported, and nothing of it is loaded here: the page makes the list. `test/action-list/with-foottrail.test.ts` runs with
the real one. What `connectAction` binds belongs to a runtime of its own and to no session, so it is not in the list.

| File           | One job                                                             |
| -------------- | ------------------------------------------------------------------- |
| `join.ts`      | The door: puts the parts together, and takes them apart             |
| `entries.ts`   | Which actions stand in the list: those of the session, each once    |
| `action.ts`    | One action of the session as one action of the list                 |
| `needs.ts`     | What an action waits for before anybody can do it                   |
| `uses.ts`      | Which names of the state it uses                                    |
| `input.ts`     | The form of what an agent hands over: `payload` and `instance`      |
| `rows.ts`      | Goes through the session's log, and has each row told               |
| `log.ts`       | What is new in that log                                             |
| `telling.ts`   | What the list has been told of one row                              |
| `beginning.ts` | Who did what, read from a row                                       |
| `word.ts`      | How a press has ended, read from its row                            |
| `whose.ts`     | Whether a change is surely the one of this press                    |
| `changes.ts`   | What one commit has changed, as whole values                        |

Nothing in here takes part in what the session does. It reads the log and compares. What it needs beyond the public part
of a session stands in `../traverse/inside.ts`.

## What stays the same

The session checks, refuses, runs and records as before. A person goes on with `session.fire()`, and nothing here can stop
that. An agent that calls `session.fire()` past the list is judged as ever.

## What an agent through the list is asked for

- **The yes of a person,** for an action with `confirm` or with a policy that wants one, in every session. It is the
  list's yes, and one is enough: a session with `requireHumanApproval` does not ask for a second one. It stands on the
  step in the list, and not on the row of the session. The question is what the action `does`, the row, and the input as
  your checker leaves it: `Pays the order back "A-17": {"euros":5}`. The function gets a copy of just that, which the
  checker does not see again. `does` is a fixed text, as everywhere in this library, so let the input say what it is about,
  such as the number of the order. A row is named by its `instance`, so let that be a name of its own, and never its place
  in the table. Where there are no rows, an `instance` is refused: a person would read it, and it would not count. Who may
  do it (`mayInvoke`) counts as in the session, so only with `enforcePrincipalPolicy`.
- **To have seen the last changes.** The list judges that by what an action `reads` and `writes`, and by the names in its
  conditions (`when`, `enabledWhen`). The session's own `freshness` policy is not asked. An action that does not say what it
  reads and what it writes is stopped by every change. So say both, with `writes: []` for one that changes nothing. **It can
  name what another library keeps in the list,** such as `shown` for what a chart shows. Then an agent that has not seen
  the last click on the chart has to look again.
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
- **What a function gives back,** for the answer to an agent, unless the change is reported before the function is through.
  The press is over then. Nobody waits for the function: it can wait for somebody itself, such as in a pop-up that asks.
- **What a change is, never what is hidden.** `redactedKeys` stand covered in the state, and `redactedFields` in an input
  (`payload`) and in what a function gives back (`produced`). They cover no error of your functions, nothing that your
  checker says, and not the name of a row (`instance`): the list has to cover those. The rules of the session know the real values as before. A rule of somebody
  else's action in the same list does not: it cannot tell, and lets no agent through.
- **First of all what the session holds,** as one step `joined` by nobody known. So it can come late. Do not begin the
  record of the list with `session.state()`: that has the hidden values in clear.

## What an offer does not know

It names no row. An action of a row needs `instance`, and the refusal of a press without one names those there are. Nor
does it say that a button is busy, where it leads, or that a person should decide (`humanDecides`). And a person can be
asked for a press that the session then refuses, such as a second one with `mode: 'once'`. Nothing runs then.

The signs `#`, `/` and `~` mean something in a record, so they become `-` in a name. Of two actions that get the same name
by that, only the last one is offered. So it is with two sessions of the same map in one list: the newer one covers the
older one until it leaves, or until something of the older one is put on the page anew. And do not call an action at the
root of the map `navigation`, `push`, `timeout` or `unknown`. Steps that nobody has pressed go by these names, and they
would say what that action `does`.

## Leaving

A press of the list that is still at work goes on, and its step says how it ended and not what it changed. Any other
press at work ends in the list without an answer. A session that comes back begins a new step for a row that says
something new; `about.transitionId` is the same. A press of the list does not have that on its first step, so nobody can
tell that the two are one.

Tests: `test/action-list/`.
