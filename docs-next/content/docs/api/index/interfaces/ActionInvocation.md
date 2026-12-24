---
title: ActionInvocation<Output, Id, Behavior>
---

# Interface: ActionInvocation\<Output, Id, Behavior\>

Defined in: [src/action/types.ts:425](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L425)

## Type Parameters

### Output

`Output`

### Id

`Id` *extends* `string` = `string`

### Behavior

`Behavior` *extends* `"mutation"` \| `"host-continuation"` = `"mutation"` \| `"host-continuation"`

## Properties

### behavior

> `readonly` **behavior**: `Behavior`

Defined in: [src/action/types.ts:434](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L434)

Which application behavior this occurrence executed.

***

### input

> `readonly` **input**: `Behavior` *extends* `"host-continuation"` ? `object` : `Behavior` *extends* `"mutation"` ? \{ `provided`: `false`; `source`: `"none"`; \} \| \{ `provided`: `true`; `ref`: [`ActionInputRef`](/api/index/interfaces/ActionInputRef)\<`"bound"`\>; `source`: `"bound"`; \} \| \{ `provided`: `false`; `source`: `"bound"`; \} \| \{ `provided`: `true`; `ref`: [`ActionInputRef`](/api/index/interfaces/ActionInputRef)\<`"caller"`\>; `source`: `"caller"`; \} \| \{ `provided`: `false`; `source`: `"caller"`; \} : [`ActionInvocationInput`](/api/index/type-aliases/ActionInvocationInput)

Defined in: [src/action/types.ts:436](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L436)

Auditable input origin; the payload value itself is deliberately not disclosed.

***

### progress?

> `readonly` `optional` **progress?**: `Behavior` *extends* `"host-continuation"` ? `never` : [`ActionProgress`](/api/index/interfaces/ActionProgress)

Defined in: [src/action/types.ts:446](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L446)

Present only for a mutation whose definition declared progress stages.

***

### transition

> `readonly` **transition**: [`ActionTransitionRef`](/api/index/interfaces/ActionTransitionRef)\<`Id`\>

Defined in: [src/action/types.ts:432](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L432)

***

### whenEffectSettled

> `readonly` **whenEffectSettled**: `Promise`\<[`ActionEffectSettlement`](/api/index/type-aliases/ActionEffectSettlement)\<`Id`\>\>

Defined in: [src/action/types.ts:444](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L444)

Authoritative effect observation. Handler completion never settles it.

***

### whenInvoked

> `readonly` **whenInvoked**: `Promise`\<[`ActionInvocationSettlement`](/api/index/type-aliases/ActionInvocationSettlement)\<`Output`, `Id`\>\>

Defined in: [src/action/types.ts:442](https://github.com/footprintjs/hcifootprint/blob/main/src/action/types.ts#L442)

Invocation outcome. This promise always resolves; refusal/failure are data.
