# Onboarding wizard — the graph grows from what the app already had

A five-page signup wizard. Its navigation graph is not typed out by hand: it is **grown** from the two
descriptions the app already owned — a route table and a journey list — and its navigation has
**no handlers at all**.

```bash
# From the repository root; both demos share its install and lock.
npm ci
npm run dev --workspace onboarding-wizard-demo     # http://localhost:5173, no key needed
npm run verify --workspace onboarding-wizard-demo  # typecheck + tests + production build
```

Everything runs on a deterministic scripted model by default. `npm run dev` and `npm test` need no
API key, no network, and behave identically every time. A key flips the same code path to a live
model — see [Bring your own key](#bring-your-own-key).

## What this demo is for

Three claims, each demonstrated live rather than described:

**1. The graph reads the app's truth instead of copying it.**
[`src/app/routes.ts`](src/app/routes.ts) is an ordinary route table; the app's router navigates by
it. [`src/app/journeys.ts`](src/app/journeys.ts) is an ordinary list of onboarding funnels.
[`src/app/graph.ts`](src/app/graph.ts) hands both to the compiler:

```ts
buildNavigationGraph('onboarding', {
  sources: [fromRoutes(ROUTES), fromJourneys(JOURNEYS)],
  pages: HAND_PAGES,   // what the route table cannot know: which actions live where
});
```

The merge order is one sentence, printed in the docs and enforced in code:

> Pages first (routes then hand-authored, hand-authored wins), journeys overlay second and may only
> add, live actions attach last and only bind — nothing later in the order may remove anything
> earlier. Routes may also contribute link actions; hand-authored actions win.

The **sources panel** shows what that produced as a set difference over the compiled graph, and then
proves the sources are load-bearing by compiling two throwaway graphs on the spot: the same
hand-authored blocks with no sources (it refuses — `done` is a page only the route table knows
about), and one page declared at two addresses (it refuses — drift made visible). Both refusals are
printed in the library's own words.

**2. Navigation needs no handlers, so there are none.**
Every `goTo`-only tool in [`src/app/pages.ts`](src/app/pages.ts) — `to-profile`, `to-plan`,
`to-review`, and the three `back-to-*` — has no handler anywhere. They work because the session was
handed the app's own router:

```ts
graph.createSession({ node: 'welcome', state, navigate: (href) => router.push(href) });
```

The session derives a literal address from the target page's route and performs the gesture through
that function. The category of glue this deletes is the fake do-nothing handler, registered purely
to get a navigation past `NOT_MATERIALIZED`.
[`test/no-fake-handlers.test.ts`](test/no-fake-handlers.test.ts) proves it both ways: the app
registers handlers for exactly the four tools that change something, and withholding the `navigate`
option refuses the identical ask.

A click is not an address, and the library never pretends otherwise: `welcome.import-from-google`
declares an element gesture, nothing is wired to it, and whoever asks for it hears `not now` with
the reason `NOT_MATERIALIZED`. The demand backlog keeps which gesture is missing: a click on an
element, not "nothing is bound".

**3. A journey that could never act is never opened.**
`import-signup` starts with that unwired click. Press **Try to commit as the agent** on it and the
gate refuses `ENTRY_NOT_MATERIALIZED`, naming the step and the missing wiring, opening no frame,
touching no state, and landing exactly one row in the demand backlog. Meanwhile page actions stay
reachable while a journey IS open — including the way back — so the traveler is never trapped.

## Watch the agent do it

Press a starter prompt. The assistant looks at the page, looks up the journey, walks the wizard page
by page, and fills the profile from your own words in the shape the app advertised. Before the
account is created, **the app asks you**, in a card in the chat. The model has no way to say yes,
whatever it writes. Say no, and nothing has changed.

It works on [one list](https://github.com/footprintjs/foottrailjs) that has all the actions of the
wizard ([`src/app/one-list.ts`](src/app/one-list.ts)), and it gets two tools for it, `look` and
`ask`. They stay the same on every page and for the whole conversation. What is possible where it
stands comes with the answers. The journeys are one more thing it can look up, in the words of
[`src/app/journeys.ts`](src/app/journeys.ts).

Two details worth knowing, because they are the ones that bite:

**A press is over when the app reports.** The store calls nobody when nothing is different, as when
the email is verified once more. So each function says at its end that it is through, and a press
that still waits then gets its report. Without that, an assistant would wait for ever.

**A yes stands for what the person has seen.** `confirm-signup` says what it `reads`: the profile
and the plan. When one of these changes before the yes, the yes no longer counts, and no account is
created. Without `reads`, any change on the page would take the yes away.

## No panel states a fact the session did not return

Every number, marker, refusal and receipt on the right is read off a live return value, and each
panel carries a chip naming the call it came from:

| Panel | Rendered from |
| --- | --- |
| What the sources contributed | `graph.spec.pages` / `graph.spec.journeys`, diffed against the app's literals |
| What is possible here | `session.available()` |
| Journeys, and whether they can start | `session.availableJourneys()` + `session.available()` |
| Receipts | `session.transitions()` + `session.commitLog()` |
| Demand backlog | `session.gaps()` + the trail of the one list |
| URL round-trip | `matchRoute(graph.spec.pages, path) ?? path` |

The receipts panel keeps three truths apart because the library does: whether the record committed,
whether the **declared writes were actually observed**, and whether a cursor move is still only a
claim. The URL panel lets you type any path and shows exactly what the app would do with it —
including the `??` arm, where a path the matcher cannot place is handed to `sync()` raw and recorded
off-graph rather than resolved to the nearest-looking page.

## How it is put together

Everything with behaviour is DOM-free and lives under `src/app` and `src/panels`; React is a view
over it. That is why the whole suite runs in plain node and why a browser can never disagree with a
test — both drive the same object.

| File | One job |
| --- | --- |
| `src/app/routes.ts` | the route table, the single owner of every address |
| `src/app/journeys.ts` | the journey list, in the library's own `does`/`steps`/`when` vocabulary |
| `src/app/pages.ts` | the hand-authored blocks: which actions live on which page |
| `src/app/graph.ts` | the three-line compile |
| `src/app/store.ts` | the app's data, and the lean projection guards read |
| `src/app/router.ts` | twenty lines, no dependencies — this is what `navigate` calls |
| `src/app/mounts.ts` | one page's handlers at a time |
| `src/app/one-list.ts` | the wizard's actions and journeys on the one list, and what was asked for in vain |
| `src/app/wizard.ts` | the five connections that make it an app |
| `src/panels/*` | pure projections of live return values |
| `src/agent/assistant.ts` | an agentfootprint Agent with the two tools of the list |
| `src/agent/script/` | the scripted model: it makes each sentence of a real answer |
| `src/agent/providers.ts` | which model answers |
| `src/keys/keyStore.ts` | the only module that touches a key |

## Bring your own key

Pick Anthropic or OpenAI in the Model dropdown and paste a key. It goes into
`sessionStorage` for this tab only, is read once at provider construction, and is sent directly to
the provider's host — it reaches no backend, because this app has none. **Forget my keys** wipes
every slot from both storages. No `VITE_*` environment variable is ever read: Vite would inline one
into the built bundle and publish it to every visitor.

The live model gets the same two tools, the same list and the same panels. Only who answers changes.
