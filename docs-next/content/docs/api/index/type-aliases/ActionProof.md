---
title: ActionProof<Stages, Output>
---

# Type Alias: ActionProof\<Stages, Output\>

> **ActionProof**\<`Stages`, `Output`\> = `Pick`\<`ActionSettleFields`\<`Stages`, `Output`\>, `"progress"` \| `"evidence"` \| `"onReturn"`\> & \{ `progress`: [`ActionProgressDeclaration`](/api/index/interfaces/ActionProgressDeclaration)\<`Stages`\>; \} \| \{ `evidence`: [`ActionEvidenceDeclaration`](/api/index/interfaces/ActionEvidenceDeclaration); \} \| \{ `onReturn`: [`ActionEffectSettlementInput`](/api/index/type-aliases/ActionEffectSettlementInput) \| `undefined`; \}

Defined in: [src/action/settle-types.ts:69](https://github.com/footprintjs/hcifootprint/blob/main/src/action/settle-types.ts#L69)

What a definition says about its own function. The rest of `settle` is on the card.

## Type Parameters

### Stages

`Stages` *extends* readonly `string`[] = readonly `string`[]

### Output

`Output` = `any`
