---
name: hcifootprint-adoption
description: Add hcifootprint to an existing web app so agents can discover and execute declared UI actions through two tools, in the app's own loop, over MCP, or in the page (WebMCP). Use for app integration rather than changes to the library itself.
---

Use the application's existing routes, controls, handlers and permissions.

Before coding, inspect the installed package version and exports. Read the
[maintained API guide](https://github.com/footprintjs/hcifootprint/blob/main/llms.txt).
Its version and import inventory are generated from the repository's package.json;
installed declarations take precedence when the application uses an older release.
Do not upgrade the application's dependencies unless the task calls for it.

Start with the [quick start](https://footprintjs.github.io/hcifootprint/docs/get-started/quick-start)
and [adoption ladder](https://footprintjs.github.io/hcifootprint/docs/get-started/adoption-ladder).

## Connect the app

Reuse route, journey and live-action sources where available. For a Session,
connect existing handlers with `registerActions` or `fromLiveStore`. Report actual
page and state changes through `sync` and `updateState`.

Callable `defineAction`/`ActionRuntime` bindings are a separate surface: they do
not automatically become Session affordances. Read the
[action-binding guide](https://footprintjs.github.io/hcifootprint/docs/actions/live-bindings)
when the task needs those bindings.

Retain each native invocation immediately and return its broker handle with the
observed state. Deliver actual progress and settlement events through the host;
keep transport cancellation/deadlines outside business settlement. Do not hide
the handle behind an indefinite effect wait or infer completion from a timer.

For a continuing task, choose the existing layer:

- [Session journeys](https://footprintjs.github.io/hcifootprint/docs/map/journeys) describe
  named flows across pages. The app says where one begins (`commitJourney`) and where it is over
  (`leaveJourney`), as only one is open at a time. `journeyPlan` and `journeyStanding` say where one
  stands; a journey is not an automatic batch executor.
- For progress within one callable action, declare `settle.progress`, report actual stages
  with `reportProgress`, and subscribe through `invocation.progress`. Progress is not effect
  verification.

Nothing here runs several actions by itself: an agent does one after the other on the list. The app's own plan goes through
`runtime.forPrincipal('system')`, step by step, and not through `connection.invoke()`, which asks nobody and counts as whoever
`invokedBy` names.
Let it go on only after `performed`, as `whenInvoked` does not throw when a function has failed. `node` is a binding
label, and proves no visibility. The app must disconnect unmounted controls, or report
enabledness for the active page when hidden controls remain mounted.

## Give it to the agent

An agent gets two tools that never change, `look` and `ask`, from an action list of `foottrailjs`
that the app shares with its other libraries. Put the actions of the session there with
`joinActionList(session, list)` from `hcifootprint/action-list` (experimental), and the live controls
of an action runtime with `joinLiveControls`. Then choose the host boundary the application needs:

- Own loop: `agentTools(list.agent(), confirm)` from `foottrailjs/tools`. `confirm` asks a person of the app, and gives back
  `'user'` only when they have agreed. Hand over a signal (`turn(calls, until)`) for when the chat is stopped or closed.
- MCP: `mcpServer` from `foottrailjs/mcp`; the app installs `@modelcontextprotocol/sdk` itself, 1.32 or newer, as older
  ones have known security holes. Over HTTP that is not enough. Which computer and which page may reach the server, whose
  token it is, and how much a request may hold are the app's to set:
  [FootTrail's guide](https://github.com/footprintjs/foottrailjs/blob/main/docs/guide.md#over-mcp) says how.
- In the page, for an agent that the browser brings (WebMCP): `putInPage` from `foottrailjs/page`.

Through the last two the calls can come one by one, so a step can run after one that did not work. What must be true before a
step, its function has to check by itself, as it runs, in the app's store, or in a ref that is written where the state is changed.
A ref that each redraw brings up to date is one press behind, and what the function had when it was connected is old. A
`when` is no such check, as it goes by what the app has reported last.

Say what each action `reads` and `writes`, with `writes: []` for one that changes nothing, and report all
that it writes in one go, before its function is through. For an action with `confirm: true` that matters most: without
`reads`, any change of the page takes the yes of the person away. `checkGraph` from `hcifootprint/testing/lint` names each one.

**The model reads all that the app reports with `updateState`, and what people send with a press.** Before real people use it, look
at one `agent.look()` yourself, and keep private names out with `createTrail({ redact: [...] })`. Of an `Error` that a function
throws, an agent then reads only the kind, so give back what it has to know: `{ ok: false, error: '…' }`. A plain text that is
thrown goes through whole. The state goes out whole at each look: keep long tables out of it, and give lists in the place of a
`Set` or a `Map`, which no agent can read.

Read [two tools for any model](https://footprintjs.github.io/hcifootprint/docs/map/two-tools)
and [one list for the whole page](https://footprintjs.github.io/hcifootprint/docs/actions/one-list-for-the-page)
before connecting, especially from a React effect.

## Preserve the application's meaning

Use a separate runtime or session for each user, and a separate agent of the list
(`list.agent()`) for each conversation. Keep input validation and execution in the existing Session. Callable
bindings use their own principal port and validation; strict contract activation refuses
state or approval clauses that runtime cannot enforce. Do not switch to disclosure mode
merely to make a blocked flow run. Let a model act through the list only, so that its presses are
noted as `agent`; do not fire as `user` to bypass a refusal.
An action with `confirm: true` needs a person's yes when an agent asks for it on the list. Never give
that yes because the model says so, and keep a "Yes" button of the application away from agents. Code of
the application that fires as `agent` past the list is refused (`LIST_REQUIRED`).

A pending result is not completion. `ask` answers when a press is over; after `no answer` or a stopped
turn, read the next `look` rather than repeating the action. For callable invocations, distinguish `whenInvoked` from
`whenEffectSettled`; a handler return or closed progress stream is not a verified effect.
For Session results, `alreadyTrue` records declared verify conditions that held before firing.
It is not completion, proof of no change, or proof that a requested input was applied; the handler
may still write or fail. Read `effectStatus`, `outcome` and any error.
`outcomeUnknown` is neither success nor failure: the app lost the reply. Do not repeat the action.
In a Session handler, return `{ ok: 'unknown', error }` when the request was sent and no reply came
back, or only a 5xx or 408. Later, answer each row of `session.unknownOutcomes()` by its id. Throwing says that nothing ran, and
it lets a `mode: 'once'` action run a second time. So once such a handler has done its work, such as a payment, catch what
breaks after that.
Keep typed refusals and unknown evidence visible. Browser observations may supply authoritative
adapter evidence when the app defines that contract; a click or visible change alone is not
automatically proof of business success.

## Validate the integration

Type-check actual imports against the installed release. Use
[`hcifootprint/testing`](https://footprintjs.github.io/hcifootprint/docs/reference/testing)
to exercise discovery, execution, refusal and settlement through the real
session and an agent of the list. Check unmount and disposal for React integrations and for tools in the page.
Import record types and readers from `foottrace`, their owner.
