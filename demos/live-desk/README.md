# Live Desk

A support inbox whose actions do not exist in the graph.

The graph in this demo declares **places** — two pages, two tabs, a blocking compose
modal, a repeating ticket row — and not a single tool. Every action arrives at runtime
from the app's own action store, read in by `fromLiveStore`. Hide a control and its
action stops existing. Ask for one that nobody has wired, and the wall says which
gesture is missing. Nothing in the right-hand column is written by hand: every number,
marker, refusal and receipt is rendered from a live API return value, and each panel
header names the call it came from.

```bash
# From the repository root; both demos share its install and lock.
npm ci
npm run dev --workspace live-desk      # http://localhost:5173
npm test --workspace live-desk         # the demo's own suite
npm run verify --workspace live-desk   # typecheck + tests + production build
```

The assistant works on [one list](https://github.com/footprintjs/foottrailjs) that has all
the actions of the desk. It gets two tools for it, `look` and `ask`, whatever the desk
can do.

No key is needed. The assistant runs a scripted model whose sentences are made of the
desk's real answers, so `npm run dev` and `npm test` behave identically every time and
nothing leaves the tab. Paste an Anthropic or OpenAI key in the chat panel and the same
two tools, the same list and the same panels are driven by a real model instead.

## What to try

1. **"Reply to Priya's ticket about the refund."** The desk renders 12 rows, and Priya's
   ticket `t-51` is not one of them. The assistant asks the desk which ticket that is,
   asks for that row by its id, and it works: the screen limits what is *shown*, never
   what can be *done*. Send the same message once more. The reply goes out again, and
   the assistant hears that nothing is different now.
2. **"Switch to the archive tab."** The desk has tabs. Nobody wired a function to flip
   them. The assistant hears `not now` with the reason `NOT_MATERIALIZED`, and *What is
   missing* on the wall shows it as *gesture: tab · NOT_MATERIALIZED*, a work item for
   whoever owns that control.
3. **Settings → Tab switch wired.** Now the same ask performs, the tab really flips,
   and the page cursor does not move: flipping a tab is not going somewhere. The app's
   own wiring reports the result with `show()`; `fire()` never writes presence.
4. **Settings → Compose button off.** The action disappears from the graph, because the
   control that performs it stopped rendering.
5. **`detachSources()`** empties the surface; the button beside it re-attaches the same
   source through the direct door, `fromLiveStore(store).attach(session)`.
6. **Reply to a ticket, then archive it.** Before the reply, the row's archive button is
   greyed, and an assistant that asks for it hears `TOOL_DISABLED`. Per-row truth has no
   home in projected state, so it rides the channel built for it: `enabled`.
7. **Open the Archive tab, then: "Clear the archive."** While it is empty, the button is off
   for you and for the assistant, which hears the app's own words for the reason. With a
   ticket in it, the list asks *you* first, in a card in the chat, as that cannot be taken
   back. The model has no way to say yes. *What happened* shows whose yes it was.

## How it is put together

| file | what it is |
|---|---|
| `src/app/tickets.ts` | 60 deterministic tickets; `t-51` is the one past the render cap |
| `src/app/state.ts` | the desk's state and command vocabulary — no hcifootprint import |
| `src/app/actions.ts` | the action catalogue: a pure function of *what is on screen right now* |
| `src/app/store.ts` | `DeskStore` — subscribe + read-current, the shape React itself blesses |
| `src/desk/graph.ts` | `buildNavigationGraph` — places only, `sources: [fromLiveStore(store)]` |
| `src/desk/projection.ts` | the lean state the guards and the instance selector read |
| `src/desk/wiring.ts` | the whole seam: sync / show / setVisible / updateState |
| `src/desk/one-list.ts` | the session's actions on the one list, its trail, and what was asked for in vain |
| `src/desk/words.ts` | what the list says, as a person reads it |
| `src/agent/assistant.ts` | an agentfootprint Agent with the two tools of the list |
| `src/agent/script/` | the scripted model: it makes each sentence of a real answer |
| `src/panels/*.ts` | pure derivations: the rack, what is missing, the receipts |
| `src/ui/*` | the app surface and the panel wall |

Four details worth knowing, because they are the ones that bite:

**A press is over when the app reports.** So `desk/wiring.ts` reports everything while a
press waits, and else only what is different. A reply that goes out twice is over twice,
the second time with nothing changed. Were it only the difference, the second one would
wait for a change that never comes. It works here as each command sets the state in one
go.

**A handler is bound at first sight and stays bound.** `fromLiveStore` reconciles by
identity key (`node.name[instance]`) and never re-registers an unchanged one — that is
what keeps a chatty store from spamming the registry. So every handler in
`app/actions.ts` closes over the stable `commands` object and reads live state through
it, and changing an action's *wiring* (the Settings toggle) publishes two snapshots:
gone, then back. `store.ts` calls that the rebind protocol, and `store.test.ts` pins it.

**An action's existence follows its control.** `useControl` is one line per component,
and it is the only registration anywhere in this app.

**Markers describe the action id.** A ticket row is wired per instance
(`…reply-to-ticket[t-51]`), which the bare id knows nothing about — so a rows-only
action reads `materialized: false` on the rack while its rows fire perfectly. The demo
prints that unimproved and lets per-row truth arrive where it is actually known: in the
answer to whoever asks for that row. Dressing it up would be the app asserting something
the session never returned, which is the one thing this demo may not do.

## The suite

`npm test` — 8 files. The load-bearing ones:

- `app/store.test.ts` — chatty reads, control-driven publication, per-row `enabled`, the
  rebind protocol, and that a captured handler acts on the desk *as it is now*.
- `desk/wiring.test.ts` — the chatty store moves nothing (no warnings, no structure
  bumps); a real change moves it exactly once; `TOOL_DISABLED` → answered → performs;
  the tab gesture refused, then wired, then performed with the cursor unmoved; the fire
  past the render cap; detach / re-attach; the modal masking; the guard refusal with its
  evidence.
- `desk/one-list.test.ts` — what an agent hears: each press is over, with just what it has
  changed; what a person types is in no record; what was asked for in vain is kept.
- `panels/panels.test.ts` — a marker whose field was absent is not rendered.
- `agent/assistant.test.ts` — the scripted assistant end to end: it replies to the ticket
  the screen never showed, reports a refusal as a refusal, performs once the app wires
  the gesture, and clears the archive only when a person says yes.
