---
title: DirectPrincipal
---

# Type Alias: DirectPrincipal

> **DirectPrincipal** = `"user"` \| `"system"`

Defined in: [src/contextful/types.ts:47](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L47)

Who a DIRECT call is filed under — a call the APP made itself, through its
own button, rather than one that arrived through `fire()`.

'agent' is deliberately not expressible: an agent presses through an action
list, so a wrapped function invoked directly is by construction the app's own
code acting. Say 'system' when the caller is a timer or a subscription rather
than a person at the keyboard. Without a name it is 'user', except inside the
function of another press of the same session: there it counts for whoever has
made that press. The session cannot see that once this function has waited for
something, nor when it was a live control that was pressed, an action of another
session, or one that the app has put on the list itself. So call the plain
function there, and not the wrapped one.
