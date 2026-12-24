---
title: DefineActionOptions<Mode, HasProgress, F, Id, Stages, Input, Output>
---

# Type Alias: DefineActionOptions\<Mode, HasProgress, F, Id, Stages, Input, Output\>

> **DefineActionOptions**\<`Mode`, `HasProgress`, `F`, `Id`, `Stages`, `Input`, `Output`\> = `Mode` *extends* `"inputless"` ? `HasProgress` *extends* `true` ? `object` : `object` : `Mode` *extends* `"scalar"` ? `HasProgress` *extends* `true` ? `object` : `object` : `Mode` *extends* `"host"` ? `HasProgress` *extends* `true` ? `never` : `object` : `never`

Defined in: [src/action/definition.ts:162](https://github.com/footprintjs/hcifootprint/blob/main/src/action/definition.ts#L162)

What `defineAction()` takes beside the card. `Mode` is how the function is
called and `HasProgress` whether it receives the lifecycle capability.

## Type Parameters

### Mode

`Mode` *extends* [`ActionInvocationMode`](/api/index/type-aliases/ActionInvocationMode)

### HasProgress

`HasProgress` *extends* `boolean`

### F

`F` *extends* (...`args`) => `any`

### Id

`Id` *extends* `string` = `string`

### Stages

`Stages` *extends* readonly `string`[] = readonly `string`[]

### Input

`Input` = `unknown`

### Output

`Output` = `ReturnType`\<`F`\>
