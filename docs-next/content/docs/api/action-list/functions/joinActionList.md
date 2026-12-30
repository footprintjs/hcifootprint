---
title: joinActionList
---

# Function: joinActionList()

> **joinActionList**(`session`, `list`): [`JoinedActionList`](/api/action-list/interfaces/JoinedActionList)

Defined in: [src/action-list/join.ts:28](https://github.com/footprintjs/hcifootprint/blob/main/src/action-list/join.ts#L28)

Puts the session's actions into an action list, and tells the list of whatever happens without it. First it tells what
the state of the session is by now, as its own log would write it.

The session stays as it is: it checks, refuses, runs and records as before. Only the yes of a person is asked for by
the list, and whether an agent knows of the last changes.

## Parameters

### session

[`InteractionSession`](/api/index/classes/InteractionSession)

### list

[`ActionListPort`](/api/action-list/type-aliases/ActionListPort)

## Returns

[`JoinedActionList`](/api/action-list/interfaces/JoinedActionList)
