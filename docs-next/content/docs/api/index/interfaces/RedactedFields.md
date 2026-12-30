---
title: RedactedFields
---

# Interface: RedactedFields

Defined in: [src/atom/types.ts:799](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L799)

WHICH FIELDS TO HIDE INSIDE THE DATA A TRANSITION CARRIES — the redaction
`redactedKeys` never did.

`redactedKeys` governs state keys and never governed a payload. These govern
the values that ride the record: a fire's payload and a handler's return. Dot
paths, exactly footprintjs's `RedactionPolicy.fields` grammar
(`'payment.token'`), and a named field that is present is replaced by the
literal `'[REDACTED]'` — a marker, never a drop, so a reader can tell hidden
from empty.

OPT-IN, AND YOU AIM IT. Two lists rather than one, because the two channels
have opposite duties. `produced` is data the app hands back and no human
decision rests on it. `payload` is what a person says yes to, and a field
hidden there is hidden in the question that the person reads too. Naming a
field must therefore be a separate, deliberate act per channel; one list would
let "hide the token the API returned" quietly blank the amount in somebody's
question.

THE AUDIENCES ARE NOT SEPARABLE HERE, said plainly. An action list gets ONE
question, whoever reads it, so there is no per-audience redaction to offer:
redact a field and it is gone for the model, for the person who is asked, and
for every export alike. An app that puts the question before the person itself
can still show it there: the list hands it the real input beside the text.

WHAT STAYS UNREDACTED, ON PURPOSE: what runs. The app's function gets the real
values, and so do the rules of the session. A yes is bound to a copy of the
real input that nobody outside can reach, and that very copy is what runs, so
hiding a field can never let another value through.

## Properties

### payload?

> `optional` **payload?**: `string`[]

Defined in: [src/atom/types.ts:807](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L807)

Paths inside the value a fire CARRIES. Governs every rendering of it at once
— `TransitionRecord.payload`, the question that an action list asks a person,
and [AvailableEdge.holds](/api/index/interfaces/AvailableEdge#holds), which is that same value one turn EARLY —
because a field hidden from the log that still stands in the question (or on
the action row the model reads before it fires) is not hidden.

***

### produced?

> `optional` **produced?**: `string`[]

Defined in: [src/atom/types.ts:814](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L814)

Paths inside the value a handler RETURNS
([TransitionRecord.produced](/api/index/interfaces/TransitionRecord#produced)): the act → get-data-back channel, which
reaches the model through `producedFor()`, the settlement, and any export.
`captureProduced: false` remains the switch for "capture none of it".
