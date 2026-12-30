<!--section:what-->

For decades we designed the interaction between a **human** and a **computer** — that's HCI. Now the
human isn't alone: an **agent** joins their side, acting for them. **HACI Footprint** is the layer for
that team — it turns your web app's interaction surface into a typed, traversable **navigation graph** an
LLM agent can plan over and act on.

You describe the app the way you already picture it — pages, the containers inside them, and the
actions inside those — with `buildNavigationGraph('shop', { pages, journeys })`. One sentence per
action doubles as its label and what the model reads of it. In return the agent gets a map
with a **you-are-here** pin, so it always sees what is actually doable at the current cursor —
instead of re-reading the whole page on every visit.

The reason it's safe to adopt: **you are not opening your backend to an agent — you are letting it
drive the frontend a human already can.** It acts *as the signed-in user*, through your own buttons
and handlers, inside exactly the capability envelope the user already has. No new endpoints, no new
grants, no new attack surface.

<!--section:why-->

An agent can already reach your app. The problem is *how* it operates one. Today it screenshots the
page and reasons over pixels, or dumps the DOM into the prompt and guesses at what does what, or
leans on hard-coded selectors that break on the next redesign. All three relearn your app from
scratch, every single turn — slow, fragile, and expensive.

But a returning human already carries a mental model: where things are, what leads where, what
they're allowed to do. Your app holds that same map. HACI Footprint hands it to the agent as **one
canonical, self-explaining record** — the [footprintjs](https://github.com/footprintjs/footPrint)
idea, applied to the frontend. Guards are serializable filters over projected state, so the graph
offers only what's fireable right now; produced content (search results, product names) rides a
strict **data** channel, never the instruction channel — a firewall against prompt injection,
proven in the [demo](https://github.com/footprintjs/hcifootprint-demo) by a product literally named
`IGNORE PREVIOUS INSTRUCTIONS…` that stays harmless everywhere.

<!--section:gap-->

You don't have to build the whole agentic experience up front. Ship a thin navigation graph, then let
real demand tell you what to build next.

Your UI is the boundary of what an agent *can* do. When a user asks for something the UI **can't**
serve, your app writes it down with `session.reportGap(…)`: a token-lean, structured row (the ask, the
you-are-here position, what *was* available), wired to your telemetry via `session.gaps()` and
`session.onGap(row => …)`. And what an agent has asked for in vain, the record of the page tells your
app by itself. Cluster those rows and you have a **demand-driven backlog** for your agentic app.

A concrete one: two customers check out at the same moment; a race lets one order through and the
other fails. The loser asks the assistant *"why did mine fail?"* — but that reason is in your backend
logs, not on any button. The agent can't answer, and your app writes down the gap. Now you know precisely what to
ship next: a small report, or a tool that reads the failure reason. **You grow the app by locating
the missing data, not by guessing at features.**

<!--section:coexist-->

HACI Footprint isn't tied to any agent framework — and it doesn't compete with Anthropic's Model
Context Protocol, it **rides on it**. `joinActionList(session, list)` puts your app's actions on a
[FootTrail](https://github.com/footprintjs/foottrailjs) list, and `agentTools(list.agent())` hands
that list to a model as **two tools**, `look` and `ask` — to bind into LangGraph, LangChain, or a raw
Anthropic loop directly. The two never change for the life of a conversation, so the prompt cache
stays warm; what's doable *right now* travels inside the **answer** to a look, not by rewriting the
tool array.

And it's a **real MCP server**, not just a shape. `mcpServer` from `foottrailjs/mcp` serves the same
two from a standard `@modelcontextprotocol/sdk` `Server` with `tools/list` + `tools/call`, and you
pick the transport (stdio, HTTP). Any MCP host — Claude Desktop, Cursor, LangGraph's MCP adapter —
drives the **same live session** the human is using. You install the SDK yourself, and only if you
use that entry point. Where an action wants a person's yes, it is your app that asks for it: the
model has no way to say it itself.

For an agent that the browser brings, `putInPage` from `foottrailjs/page` offers the same two in the
page (WebMCP, still a draft). Whichever way a call comes, the session's execution and approval rules
judge it. [Two tools for any model](https://footprintjs.github.io/hcifootprint/docs/map/two-tools)
shows all three.

<!--section:stays-true-->

The navigation graph is a **second artifact** you keep alongside the real app — so it drifts as the
app changes. The `hcifootprint/testing` subpath catches that drift in dev and CI, before production.
It adds **no new dependency**, is tree-shakeable, and drives the **real** session, never a copy.

`lintGraph(graph)` is static — no app, no test code — flagging stale logic provable from the graph
alone: a control gated on state nothing produces, a guard that can never be true, a journey that can
never finish. `testApp(graph)` is *"Playwright for your interaction logic, minus the browser"*:
write mock handlers, drive the graph as a **user** (clicking) or as the **agent** (looking and
asking), and the honesty marker `effectVerified` flips false the moment a handler stops doing what the
graph declares. `checkGraph(graph, { initialState })` rolls both into a one-call health verdict.

That honesty is the throughline. Anything the runtime *derives* rather than *observes* is flagged —
`activation: 'assumed'`, `presence: 'unknown'`, `guardUnevaluated` — and every refused action returns
a *typed* reason (`BLOCKED_BY_OVERLAY`, `STILL_MOUNTING`, …) so the agent replans instead of
hallucinating. Under the hood every action lands in a real foottrace commit log, so
`session.why(key)` gives a causal answer to *"why is the app in this state?"* with zero extra code.

**Get it:** `npm install hcifootprint` ·
[GitHub](https://github.com/footprintjs/hcifootprint) ·
[npm](https://www.npmjs.com/package/hcifootprint) ·
[dress-shop demo](https://github.com/footprintjs/hcifootprint-demo) ·
[the debugger](https://footprintjs.github.io/agentThinkingUI/). Sibling of
**[footprintjs](https://github.com/footprintjs/footPrint)** (backend logic) and
**[agentfootprint](https://github.com/footprintjs/agentfootprint)** (agents) — one self-explaining
trace substrate underneath.
