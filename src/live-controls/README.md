# live-controls/ — what is connected on the page, in the list that the whole page shares

**Experimental.** What is here may still change in a minor release.

One job: put each control of an action runtime into an action list, and tell that list what people do with it. It is the same
list as in `../action-list/`, and the door of that folder gives this out:

```ts
import { joinLiveControls } from 'hcifootprint/action-list';

const controls = joinLiveControls(runtime, list, { valueFor });
controls.heard(); // after each change
controls.leave();
```

How to use it: `docs-next/content/docs/actions/live-controls-in-the-list.mdx`.

| File           | One job                                                                  |
| -------------- | ------------------------------------------------------------------------ |
| `join.ts`      | The door: puts the parts together, and takes them apart                  |
| `types.ts`     | What an app may say, and what is known of one control                    |
| `controls.ts`  | Which controls stand in the list, each as the runtime offers it just now |
| `control.ts`   | One control: what it is called, and what it uses                         |
| `names.ts`     | Names that say where it stands                                           |
| `action.ts`    | One control as one action of the list                                    |
| `does.ts`      | What is read of it                                                       |
| `needs.ts`     | Why an agent cannot have it now                                          |
| `takes.ts`     | What an agent hands over: its form, its flaws, and what is made of it    |
| `own-input.ts` | Whether something else stands in a form than before                      |
| `presses.ts`   | Every press runs as it always did, and is a step too                     |
| `press.ts`     | One step: what it has changed is told once                               |
| `at-work.ts`   | What changes goes to the press that has changed it                       |
| `whose.ts`     | Whether a change is surely the one of this press                         |
| `ends.ts`      | How a press went: at once, and once more when more turns out later       |
| `rows.ts`      | When that is known, and what the runtime has for it                      |
| `word.ts`      | The same in the words of the list                                        |
| `values.ts`    | What the app has under each name, and what of it is new                  |
| `plain.ts`     | Whether a value is still the same                                        |
| `faults.ts`    | What goes wrong in here stops nobody, and is told                        |

Nothing in here takes part in what the runtime does. What it needs beyond the public part of a runtime stands in
`../action/inside.ts`: the controls, the offer for an agent, the check of an input, and to stand around each press.

## What it holds to

- **A person's press always runs, and at once.** What is done around it can break. That stops nobody, and the app hears of it.
- **No clock.** A press is over when the runtime says so, and what it cannot say is told as not known.
- **A change belongs to a press only when that is sure:** what changes while its function runs, before it waits for anything,
  or a name that only this press can have written of all that are at work. Everything else was `unknown`.
- **An offer is another action.** When the runtime makes a new one, the agent has to look again, and an old yes does not count.
  The runtime keeps an offer while somebody types into a form. So what stands in a form is compared too.
- **To look changes nothing, and to press is what it always was.** The app's checker can write into what it checks. So a look
  only compares what stands in a form, and uses up no offer that the app was given. An agent's press has the form read, checked
  once and sent, in one moment, as a person's press has.
- **A person says yes to what the function gets:** to what the app's checker makes of an input, and not to what the agent has
  sent. Of a form they read only that it sends what stands there. They have it on the screen. A yes in another name than a
  person's runs nothing.
- **What an agent hears are the words of the app:** what it says of a control, what its checker says of an input, and the text
  of an error that its function throws. Where the trail hides anything, only which kind of `Error` it was. A plain text that is
  thrown goes through whole.
- **What nobody can look into is for no agent.** The list has to see when somebody types. So a control that hands over the form
  itself, or an object of a class, cannot be asked for.

## What it cannot do

- A press that was at work before joining is not in the list. Nor is what the runtime itself has turned away.
- A press that a function makes after it has waited counts as its connection says. Nobody can see that it came of the first.
- Of two controls with one name only the one that has changed last is offered.
- An instance is enough for a name. So two instances of one name on two nodes share it, and an app has to give each its own.
- Nobody sees that a function waits for another control, such as "Yes" in a dialog. So an agent that has asked for it waits too.
- What stands in a form has to be the same at each reading. If not, no agent can have it, and the app hears why.
- Whether a form fits, only the press can tell. So a person can say yes in vain, unless the app keeps the control off until then.
- The question for a yes holds all that an agent hands over. Only what the list hides by its name is covered in it.

Tests: `test/live-controls/`. The app in `test/live-controls/app/` is played at random, and its own books say what is true.
