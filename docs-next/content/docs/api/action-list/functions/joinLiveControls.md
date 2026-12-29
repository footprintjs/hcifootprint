---
title: joinLiveControls
---

# Function: joinLiveControls()

> **joinLiveControls**(`runtime`, `list`, `options?`): [`JoinedLiveControls`](/api/action-list/interfaces/JoinedLiveControls)

Defined in: [src/live-controls/join.ts:29](https://github.com/footprintjs/hcifootprint/blob/main/src/live-controls/join.ts#L29)

Puts what `connectAction` has connected into an action list, and all that comes later. Each press of a person becomes a
step there, and an agent can ask for what the runtime offers to it.

The runtime checks, refuses, runs and records as before, and nothing changes for a person, nor for an offer that the app
has taken itself. The list adds what has changed, whether an agent has seen it, and the yes of a person.

## Parameters

### runtime

[`ActionRuntime`](/api/index/interfaces/ActionRuntime)

### list

[`ActionListPort`](/api/action-list/type-aliases/ActionListPort)

### options?

[`LiveControlsOptions`](/api/action-list/interfaces/LiveControlsOptions) = `{}`

## Returns

[`JoinedLiveControls`](/api/action-list/interfaces/JoinedLiveControls)
