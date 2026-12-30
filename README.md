<h1 align="center">HACI&nbsp;Footprint</h1>

<p align="center"><b>Human &amp; Agent · Computer Interaction</b></p>

<p align="center">A TypeScript library. Your web app says what can be done on its screens, people and agents use the same actions,<br/>
and each press goes into one record.</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/haci-hero-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/haci-hero-light.svg">
    <img alt="HACI Footprint — the classic term HCI becomes HACI as a yellow A (Agent) joins the Human's side; a person and an AI act on the app as a team." src="docs/assets/haci-hero-light.svg" width="100%">
  </picture>
</p>

<p align="center">
  <img src="https://img.shields.io/npm/v/hcifootprint?style=flat&color=e0a400" alt="npm version">
  <img src="https://img.shields.io/badge/tests-3758%20passing-f5b301?style=flat" alt="3758 tests passing">
  <img src="https://img.shields.io/badge/needs-footprintjs%20and%20foottrailjs-f5b301?style=flat" alt="needs footprintjs and foottrailjs">
  <a href="https://github.com/footprintjs/hcifootprint/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT"></a>
</p>

<p align="center">
  <strong>🌐 <a href="https://footprintjs.github.io/hcifootprint/">footprintjs.github.io/hcifootprint</a></strong> ·
  <a href="https://footprintjs.github.io/hcifootprint/docs/">Docs</a> ·
  <a href="https://footprintjs.github.io/hcifootprint/docs/get-started/quick-start">Quick start</a>
</p>

```bash
npm install hcifootprint foottrailjs
```

The package is called `hcifootprint`. [FootTrail](https://github.com/footprintjs/foottrailjs) (`foottrailjs`) stands beside it, as
your app uses both. npm brings [footprintjs](https://github.com/footprintjs/footPrint) and
[foottrace](https://github.com/footprintjs/foottrace) along.

**Coming from 5.x?** Version 6 has no bridge. Read the [first entry of the changelog](https://github.com/footprintjs/hcifootprint/blob/main/CHANGELOG.md) before you
update.

---

## Who does what

| | |
|---|---|
| **Your app** | keeps its pages, buttons, functions and rules |
| **hcifootprint** | says what the open page offers, runs your functions, and writes down each press with who made it |
| **[FootTrail](https://github.com/footprintjs/foottrailjs)** | is the one place where an agent looks, asks, and waits for the yes of a person |

**You do not open your backend. An agent uses the screens that a person already has:** as the user who is signed in, through
your own buttons and functions, and with exactly their rights.

For an app that is not yours, an agent has to work with pictures and markup. For your own, the app itself can say what a
button means, whether it can be pressed now, and what came of it.

## A page, an agent, and the yes of a person

A whole program. It needs no key, as it calls the tools itself, where your model would.

```ts
import { createActions, createTrail } from 'foottrailjs';
import { agentTools } from 'foottrailjs/tools';
import { buildNavigationGraph } from 'hcifootprint';
import { joinActionList } from 'hcifootprint/action-list';

// Your app, as it is.
const shop = { inCart: 0 };

// 1. Say what can be done on the page.
const map = buildNavigationGraph('shop', {
  pages: {
    shop: {
      actions: {
        add: { does: 'Put the red dress into the cart', input: 'none', reads: ['inCart'], writes: ['inCart'] },
        order: {
          does: 'Order what is in the cart',
          input: 'none',
          reads: ['inCart'], // a yes counts only while nothing of this has changed
          writes: ['inCart'],
          enabledWhen: { inCart: { gt: 0 } }, // when the button is live
          confirm: true, // an agent needs the yes of a person
        },
      },
    },
  },
});

// 2. Connect your functions, and say what stands there now.
const session = map.createSession({ node: 'shop', state: { inCart: 0 } });
const set = (inCart: number) => {
  shop.inCart = inCart;
  session.updateState({ inCart }); // after each change, whoever made it
};
session.registerActions('shop', {
  handlers: { add: () => set(shop.inCart + 1), order: () => set(0) },
});

// 3. Give an agent two tools. Where you want a yes, a person is asked.
const list = createActions(createTrail());
joinActionList(session, list);
const agent = agentTools(list.agent(), async (question) => {
  console.log('A person reads:', question);
  return 'user' as const; // in your app: what they have clicked on
});

// Your model gets `agent.system` and `agent.tools`. Whatever it calls, you give to `agent.turn`:
await agent.turn([{ name: 'look' }]);
for (const action of ['shop.order', 'shop.add', 'shop.order']) {
  const [answer] = await agent.turn([{ name: 'ask', input: { action } }]);
  console.log(action, JSON.stringify(answer));
}
```

It prints this. (An answer after which something is different also brings `now`, a new look. That is left out here.)

```text
shop.order {"refused":"not now","why":[{"reason":"TOOL_DISABLED","evidence":[{"inCart":{"gt":0,"is":"0"}}]}]}
shop.add {"ended":"done","step":"shop.add#1","changes":{"inCart":1}}
A person reads: [ 'Order what is in the cart' ]
shop.order {"ended":"done","step":"shop.order#3","changes":{"inCart":0}}
```

- **The two tools, `look` and `ask`, are the same for every app and never change.** They work
  [in your own loop, over MCP, and in the page](https://footprintjs.github.io/hcifootprint/docs/map/two-tools) for an agent
  that the browser brings.
- **A person presses the same action,** from your own button: `session.fire('shop.add', { source: 'user' })`. The agent sees it
  at its next look.
- **In a session, an agent has no way around the list.** `session.fire()` refuses its press.
- **The list is young.** `hcifootprint/action-list` and FootTrail (0.3) are marked as experimental: they can still change in a minor
  release. So name exact versions of both in your `package.json`.

→ [Quick start](https://footprintjs.github.io/hcifootprint/docs/get-started/quick-start) ·
[Adoption ladder](https://footprintjs.github.io/hcifootprint/docs/get-started/adoption-ladder): begin with an agent that can only
describe what is possible

## What the agent reads

Only what is true here and now. Its first look at that page, with the cart still empty:

```json
{
  "offers": [{ "action": "shop.add", "does": "Put the red dress into the cart", "takes": { "type": "object", "additionalProperties": false, "properties": {} } }],
  "notNow": [{ "why": [{ "reason": "TOOL_DISABLED", "evidence": [{ "inCart": { "gt": 0, "is": "0" } }] }], "actions": ["shop.order"] }],
  "state": { "inCart": 0, "youAreOn": "shop" }
}
```

It also has `happened`, each step since the agent looked last, and one offer more: `hci.why` says why a value is as it is.

**So your model gets the whole `state` that your app reports, and what people have sent with a press.**
[What is hidden](https://footprintjs.github.io/hcifootprint/docs/actions/one-list-for-the-page#what-is-hidden) says how to keep
something out, such as `createTrail({ redact: ['card'] })`. Keep a long table out of the state as well: it goes out at each look.

So the agent does not guess which page is open, whether a button can be pressed, or whether its last press has worked. It is
told, and also what stands in the way. In one real app an agent heard only that a button was disabled. It pressed again, and
then told its person that the app was broken. An upload was still running. So say what a button is busy with (`setBusy`), or switch
it off and say why, on its action in the map: `blockedBecause: { says: 'An upload is still running', clearedBy: 'app' }`. The
agent reads both.

**Measured on a page of one small app:** its markup has 2,027 tokens, and such a look has 534. That is **3.8× less** for each
turn. The two tools with their words are 1,065 tokens, once. It is no promise for your app: the script is in the repo
(`node bench/token-cost/token-cost.mjs`).

---

## The three contexts

An agent asks three questions. You answer each in the same way: something that you declare, and something that you wire.

| | You declare | You wire | The agent gets |
|---|---|---|---|
| **The map.** What can this app do? | pages, actions and journeys, or [the routes that you already have](https://footprintjs.github.io/hcifootprint/docs/map/graph-sources) | nothing | what can be done here, and by name what cannot, with the reason |
| **Traversal.** Where am I, and how do I get there? | `route` on a page, `goTo` on an action | `session.sync()`, where your router changes the page | where it is, and which button leads on, when one only leads there and changes nothing |
| **Actions.** What is possible here? | `does`, `reads`, `writes`, `enabledWhen`, `confirm`, `verify`, `input` | your functions, `setEnabled`, `updateState` | what each one does, where it leads, and what it takes |

**Can this fact change while the page is open?** If not, declare it. If so, wire it.

**What lies between the actions is worked out, and never written by you.** `add` writes `inCart`, and `order` waits for it. So:

```ts
session.whatUnblocks('shop.order'); // [{ affordanceId: 'shop.add', viaKeys: ['inCart'] }]
session.howToReach('checkout'); //     with more pages: [{ action: 'shop.open-cart', to: 'cart' }, …]
```

→ [The three contexts](https://footprintjs.github.io/hcifootprint/docs/get-started/three-contexts) ·
[What would free it](https://footprintjs.github.io/hcifootprint/docs/actions/what-would-free-it) ·
[How to reach a page](https://footprintjs.github.io/hcifootprint/docs/traversal/how-to-reach)

## What your app does for it

- **Say what each action `reads` and `writes`,** with `[]` where there is nothing. An agent has to have seen the last change of
  that, and so has the person who says yes. Without it, every change counts, such as a letter in a search field.
- **Report all that an action writes in one go, before its function is through,** also when nothing is different. The agent waits
  for that. A store that speaks only of changes says nothing when somebody opens what is open already. Then say with the action
  what holds when it is done: `verify: { view: { eq: 'billing' } }`. A press that finds it so
  [is over at once](https://footprintjs.github.io/hcifootprint/docs/actions/already-true).
- **Connect a part of the page once,** and keep it connected while it is there. What is connected anew is another button, and a yes
  for the old one does not count for it.

→ [One list for the whole page](https://footprintjs.github.io/hcifootprint/docs/actions/one-list-for-the-page)

---

## What you can rely on

- **A person's yes is asked for, never claimed.** Where you want one, the list puts the question to a person. What they have
  read is what runs, once. An agent that says "the user has agreed" opens nothing.
  → [The yes of a person](https://footprintjs.github.io/hcifootprint/docs/actions/receipts)
- **Some choices are a person's own.** `humanDecides` says so, and the agent reads it. It holds nobody back.
  → [Whose decision it is](https://footprintjs.github.io/hcifootprint/docs/actions/whose-decision-it-is)
- **It says what it cannot see.** What is worked out is marked as that. What nobody has reported is `not known`, and no timer makes a
  yes or a no of it.
- **Each press is written down,** with who made it and what it has changed. What the session has refused stands in the
  [gap ledger](https://footprintjs.github.io/hcifootprint/docs/traversal/sessions#the-gap-ledger).

| Who acts | How | In the record |
|---|---|---|
| **a person** | a click on your own button | `kind: 'fired'`, `principal: 'user'` |
| **an agent** | `ask`, on the list | `kind: 'fired'`, `principal: 'agent'` |
| **the world** | the back button, a push from the server | `kind: 'stimulus'` |

That is the record of the session. The one of FootTrail (`createTrail()`) says beside that who has said yes, and why something
has failed. What was refused it tells only to whoever listens.

## More than one step

- **An agent can ask for several things in one turn.** They are done one after the other. `turn(calls)` stops where one did not
  work, or where the page is no longer as the agent has seen it. Its own press can be what has changed it: of `add`, `add` and
  `order` in one turn, the program above does the first `add`. Then the agent has to read what came of it. Over MCP and in the
  page [a step can run after one that did not work](https://footprintjs.github.io/hcifootprint/docs/map/two-tools#over-mcp).
  So let each function check by itself, as it runs, what must be true before it.
- **A [journey](https://footprintjs.github.io/hcifootprint/docs/map/journeys) names a flow across pages,** such as buying a
  dress. Your app can follow how far one is, once it has said that it begins (`commitJourney`), and later that it is over
  (`leaveJourney`).
- **Controls without a map:** `connectAction`, or `useActionBinding` in React, connects one function to one live control.
  [`joinLiveControls`](https://footprintjs.github.io/hcifootprint/docs/actions/live-controls-in-the-list) brings those into the
  same list.

## More

| | |
|---|---|
| **Pages, tabs and pop-ups** — which of them moves what is offered, and how your app says where a person is | [Map & Walker](https://footprintjs.github.io/hcifootprint/docs/map/map-and-walker) |
| **Async** — the promise says when it is done, and the app says in its own words what it is doing | [Going async](https://footprintjs.github.io/hcifootprint/docs/actions/going-async) · [Waiting for the app](https://footprintjs.github.io/hcifootprint/docs/actions/waiting-for-the-app) |
| **A click that nobody has wired** — the page itself is watched, and the click is written down | [The human sensor](https://footprintjs.github.io/hcifootprint/docs/actions/human-sensor) |
| **Keep the map true** — tests that fail when the app and its map no longer agree | [Testing](https://footprintjs.github.io/hcifootprint/docs/reference/testing) |
| **React** — one hook for each control, and a five-line port for any other framework | [React binding](https://footprintjs.github.io/hcifootprint/docs/actions/react-binding) |
| **Small** — you ship only what you import | [Tree-shaking](https://footprintjs.github.io/hcifootprint/docs/reference/tree-shaking) |

## What it needs

Node 22 or a browser, and ES modules. Beside it stand `footprintjs` (14 to 17), `foottrailjs` (0.3) and `foottrace` (2.1, 3.3.1 or
4), with one copy of each. `npm ls footprintjs foottrace foottrailjs --all` shows that.
[Which versions go together](https://footprintjs.github.io/hcifootprint/docs/reference/design-lineage#the-shared-record).

**Coding agents** start with the portable [adoption skill](https://github.com/footprintjs/hcifootprint/blob/main/skills/hcifootprint-adoption/SKILL.md),
and [`llms.txt`](https://github.com/footprintjs/hcifootprint/blob/main/llms.txt) is the guide to the API. Who works on the library
itself reads [Development](https://github.com/footprintjs/hcifootprint/blob/main/docs/development.md).

## Built on

[footprintjs](https://github.com/footprintjs/footPrint) for guard evaluation and schema normalization ·
[foottrace](https://github.com/footprintjs/foottrace) for the commit log and its readers ·
[FootTrail](https://github.com/footprintjs/foottrailjs) for the list, its two tools and the question to a person ·
[agentfootprint](https://github.com/footprintjs/agentfootprint) if you want the agent loop too.

## Citing

See [`CITATION.cff`](https://github.com/footprintjs/hcifootprint/blob/main/CITATION.cff), or use GitHub's **Cite this repository**.

## License

MIT — see [LICENSE](LICENSE).
