# One card per action

Status: **DRAFT — built on branch `feat/one-card-per-action`, on top of
[joining bindings to the Session](2026-12-23-join-bindings-to-session.md). Not released.**
No timer is used anywhere in this design.

## The problem

An action was described in two places: on the map of pages, and again on its button (`defineAction`).
Seven facts could be written twice: what it does, its input, what it changes, when it is there, when it
is switched off, why, and who may do it.

Nothing noticed when the two disagreed. A map could say "Delete the note for ever" while the button said
"Archive the note, can be undone". Both were accepted, and the agent was told only the first.

## The change

An action is written once, on a card. The map lists the card. The definition gives it a function.

```ts
const remove = actionCard('notes.remove', { does: 'Delete the note for ever', input: 'none', confirm: true });

const graph = buildNavigationGraph('app', { pages: { notes: { cards: [remove] } } });
const removeNote = defineAction(remove, { mutate: deleteNote });
connectAction(createActionRuntime({ session }), removeNote, { node: 'notes', invokedBy: 'user', coverage: 'executable' });
```

## The rules

1. **A fact is written on the card or on the button, never on both.** The card says what is true of the
   action wherever it appears. The definition adds the function, and how that function proves it worked.
   The connection adds what is true right now: where, which row, switched on or off, busy.
2. **A card has no function.** A button exists only while its page is open, but the map must know about
   pages nobody has opened. So the map cannot be built from the buttons, and the card stands on its own.
3. **The button brings the card itself.** A joined runtime compares the two objects. Another card under
   the same name is refused, and so is a button for an action the map describes in place.
4. **A card is frozen, and a copy is not a card.** What the author passed is copied, so editing it later
   changes nothing. A card made by a second installed copy of the package is judged again by the same laws,
   except its `input`: that is the app's own validator or schema, and the map judges it when it lists the card.
5. **The name is the whole name.** `cards:` adds no page in front of it. One card has one name everywhere,
   and two cards may not share one. A function registered under a short name means a card only where that
   card is listed. Anywhere else it is refused, or is an action of its own. A whole name the app wrote, such
   as `'notes.save'`, is taken at its word, as it is for an action described in place.
6. **One card may be on several pages, and it is one action.** It sits directly on each page, and none of
   them may have a `when`: one action has one answer to whether it is available. Inside an area, tab, or
   modal it can be in one place only.
7. **The card's `input` says how the function is called.** `'none'`: it takes nothing. Anything else: one
   payload. Only a function that takes a page listener's own arguments says so, with `invocation: 'host'`.
8. **A limit nobody enforces is not accepted in silence.** A runtime without a session refuses a card that
   asks for state, an approval, or a limit on repeats. A joined runtime leaves those to its session, which
   reads them off the same card. It refuses the two that session would let an agent past:
   `requiresHumanApproval`, unless the session has both `enforcePrincipalPolicy` and `requireHumanApproval`,
   and a plain JSON Schema that says more than a session checks. A session checks keys and simple types two
   levels deep, not `enum`, `maximum`, `pattern`, or what is inside a list. The rest needs an
   `inputSchemaAdapter`, or a card whose `input` can validate itself. Either kind of runtime accepts them when
   it is made for disclosure only. This is a rule about buttons. A function that arrives through
   `registerActions` or a live store gets the session's check of keys and simple types and no more, whether
   its action is on a card or described in place. `confirm` works as it does for an action described in place: `do_action` asks first,
   and `fire()` does when the session has `requireHumanApproval`.

An app may use cards with only a map, with only buttons, or with both.

## What stays in place

`actions:` on a map is not deprecated. It is also one description, for an action whose function arrives
through `registerActions` or a live store. Two kinds of action have to stay there, because a card does not
say where a control is (`binding`): one the agent reaches by following a link, and one the page watcher
should recognise by itself. What is refused is describing an action in place **and** on a card.

## What went away

- Everything `defineAction` used to repeat: `does`, `inputSchema`, `guard`, `principal`, `needs`,
  `produces`, `role`, and the `writes`/`reads`/`goTo`/`verify`/`observability` of `settle`. Each is refused
  by name, with a sentence that says it goes on the card. There is no compatibility form: keeping both
  would keep the problem.
- The rule that a definition's id must match the map's action id exactly. There is no second id to match.
- The rule that a button taking no input says so for its action. The card says it, for every caller.

`definition.contract` on an offer or a snapshot keeps its shape. It is now worked out from the card and
the proof, in one place (`card-contract.ts`).

## Known limits

- The page watcher cannot recognise a card's button that nobody connected.
- `isActionCard` is a marker for honest mistakes, not a security boundary.
- A card that is listed on a map but has no button yet is served like any other declared action: refused
  as not ready until something runs it.

## How we know it works

`test/action-card.test.ts` states the rules. `test/coverage-action-card.test.ts` holds a card to each law,
at both doors. `test/joined-bindings.test.ts` runs every rule of a joined runtime with cards.

It was also tried on throwaway copies, with scripted clicks, which are not checked in:

- a small React app in a real browser, plain and in strict mode: one card on two pages, a name that starts
  with neither page, list rows, and an action only a person may do;
- a demo shop whose map and buttons had described the same actions in different words and with different
  inputs. Moved to cards, its page was clicked in a real browser and an agent's acts were made beside it;
- an app with buttons and no map, and an app with a map and no cards. Their own tests gave the same result
  before and after.

## Parked, and not decided here

When an action marked "only once" opens again. It belongs to the design this one is stacked on, and it must
not be settled by a timer.
