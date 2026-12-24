---
title: ActionEvidenceDeclaration
---

# Interface: ActionEvidenceDeclaration

Defined in: [src/action/settle-types.ts:23](https://github.com/footprintjs/hcifootprint/blob/main/src/action/settle-types.ts#L23)

"A verified settlement's evidence is a value of this governed kind." The
proof of an effect that makes a NEW thing (a dataset, a receipt, a created
record) — distinct from the top-level `produces`, which is what the
handler RETURNS (the value a walk carries to the next step).

## Properties

### kind

> `readonly` **kind**: `string`

Defined in: [src/action/settle-types.ts:24](https://github.com/footprintjs/hcifootprint/blob/main/src/action/settle-types.ts#L24)
