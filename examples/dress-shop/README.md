# dress-shop — the end-to-end example (and the X2 study instrument)

A mock e-commerce app (browse → search → filter → open a dress → add to cart → checkout →
place order → track order) wired to HCIFootprint through the same three additive lines a real
app would use: `registerHandlers` per mounted page, `sync` on navigation, `updateState` as the tap.

| File | What it is |
|---|---|
| `data.ts` | Mock catalog (includes a hostile-named dress to prove the injection firewall) |
| `graph.ts` | The DECLARED navigation graph: 6 pages, 11 affordances, 3 journeys |
| `store.ts` | The mock APP: its own state + handlers, page groups mount/unmount as it navigates |
| `list.ts` | The shop's one list: `joinActionList` puts the session's actions there, and beside them the dresses in the results to look up |
| `journey.test.ts` | The scripted mixed-initiative journey — user finds a dress by hand, the agent buys it through the list with the user's yes, the user asks about the order; asserts provenance, guards, lazy actions, trace integrity, and the firewall end-to-end |
| `sources.test.ts` | The growable-sources before/after: the hand-re-typed build (routes + journeys duplicated, fake no-op nav handlers) vs `sources: [fromRoutes, fromJourneys, fromLiveStore]` + `navigate` — equivalent surfaces, the fake-handler category deleted |
| `chatbot.ts` | A live Claude chatbot (Opus 4.8) driving the app with the two tools of the list, `look` and `ask`. The order waits for your yes at the prompt; `!affordance-id` simulates manual user clicks between questions |

Run the journey (no API key needed): `npx vitest run examples/dress-shop/journey.test.ts`

Run the chatbot (needs credentials — `ANTHROPIC_API_KEY` or `ant auth login`):

```bash
npm run demo:chat
# you> find me a red dress under $150
# you> !view-dress {"dressId":"d3"}     ← simulate a manual click; Claude's next look tells it
# you> buy it
```
