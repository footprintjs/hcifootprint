---
title: defineAction
---

# Function: defineAction()

## Call Signature

> **defineAction**\<`Id`, `Stages`, `Output`\>(`card`, `options`): [`DefinedAction`](/api/index/type-aliases/DefinedAction)\<() => `Output`, `Id`, `"inputless"`\>

Defined in: [src/action/definition.ts:213](https://github.com/footprintjs/hcifootprint/blob/main/src/action/definition.ts#L213)

Give an action's card the application function that performs it, keeping that
function an ordinary callable. Where it is on screen, whether it is switched
on, and which row it belongs to stay with each live button (`connectAction`).

### Type Parameters

#### Id

`Id` *extends* `string`

#### Stages

`Stages` *extends* readonly `string`[]

#### Output

`Output`

### Parameters

#### card

[`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `"none"`\>

What `actionCard()` returned. It says everything about the action.

#### options

The exact application `mutate`, and how it proves it worked.

##### invocation?

`undefined`

##### mutate

(`lifecycle?`) => `Output`

##### settle

`Omit`\<[`ActionProof`](/api/index/type-aliases/ActionProof)\<readonly `string`[], `Awaited`\<`Output`\>\>, `"progress"`\> & `object`

### Returns

[`DefinedAction`](/api/index/type-aliases/DefinedAction)\<() => `Output`, `Id`, `"inputless"`\>

## Call Signature

> **defineAction**\<`Id`, `Stages`, `Input`, `Output`, `F`\>(`card`, `options`): [`DefinedAction`](/api/index/type-aliases/DefinedAction)\<(`input`) => `ReturnType`\<`F`\>, `Id`, `"scalar"`\>

Defined in: [src/action/definition.ts:221](https://github.com/footprintjs/hcifootprint/blob/main/src/action/definition.ts#L221)

Give an action's card the application function that performs it, keeping that
function an ordinary callable. Where it is on screen, whether it is switched
on, and which row it belongs to stay with each live button (`connectAction`).

### Type Parameters

#### Id

`Id` *extends* `string`

#### Stages

`Stages` *extends* readonly `string`[]

#### Input

`Input`

#### Output

`Output`

#### F

`F` *extends* (`input`, `lifecycle?`) => `Output`

### Parameters

#### card

[`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `PayloadInput`\>

What `actionCard()` returned. It says everything about the action.

#### options

The exact application `mutate`, and how it proves it worked.

##### invocation?

`undefined`

##### mutate

`F` & (`input`, `lifecycle?`) => `Output` & (`input`, `lifecycle?`) => `Output` & `Parameters`\<`F`\> *extends* \[`unknown`\] \| \[`unknown`, `unknown`?\] ? `unknown` : `never`

##### settle

`Omit`\<[`ActionProof`](/api/index/type-aliases/ActionProof)\<readonly `string`[], `Awaited`\<`Output`\>\>, `"progress"`\> & `object`

### Returns

[`DefinedAction`](/api/index/type-aliases/DefinedAction)\<(`input`) => `ReturnType`\<`F`\>, `Id`, `"scalar"`\>

## Call Signature

> **defineAction**\<`Id`, `F`\>(`card`, `options`): [`DefinedAction`](/api/index/type-aliases/DefinedAction)\<`F`, `Id`, `"inputless"`\>

Defined in: [src/action/definition.ts:234](https://github.com/footprintjs/hcifootprint/blob/main/src/action/definition.ts#L234)

Give an action's card the application function that performs it, keeping that
function an ordinary callable. Where it is on screen, whether it is switched
on, and which row it belongs to stay with each live button (`connectAction`).

### Type Parameters

#### Id

`Id` *extends* `string`

#### F

`F` *extends* (...`args`) => `any`

### Parameters

#### card

[`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `"none"`\>

What `actionCard()` returned. It says everything about the action.

#### options

The exact application `mutate`, and how it proves it worked.

##### invocation?

`undefined`

##### mutate

`F` & (...`args`) => `any`

##### settle?

`Pick`\<\{ `evidence?`: [`ActionEvidenceDeclaration`](/api/index/interfaces/ActionEvidenceDeclaration); `goTo?`: `string`; `observability?`: Observability \| undefined; `onReturn?`: ActionEffectSettlementInput \| undefined; `progress?`: [`ActionProgressDeclaration`](/api/index/interfaces/ActionProgressDeclaration)\<readonly `string`[]\>; `reads?`: readonly `string`[]; `verify?`: VerifyContract \| undefined; `writes?`: readonly `string`[]; \}, `"progress"` \| `"evidence"` \| `"onReturn"`\> & `object` & `object` \| `never` \| `Pick`\<\{ `evidence?`: [`ActionEvidenceDeclaration`](/api/index/interfaces/ActionEvidenceDeclaration); `goTo?`: `string`; `observability?`: Observability \| undefined; `onReturn?`: ActionEffectSettlementInput \| undefined; `progress?`: [`ActionProgressDeclaration`](/api/index/interfaces/ActionProgressDeclaration)\<readonly `string`[]\>; `reads?`: readonly `string`[]; `verify?`: VerifyContract \| undefined; `writes?`: readonly `string`[]; \}, `"progress"` \| `"evidence"` \| `"onReturn"`\> & `object` & `object`

### Returns

[`DefinedAction`](/api/index/type-aliases/DefinedAction)\<`F`, `Id`, `"inputless"`\>

## Call Signature

> **defineAction**\<`Id`, `F`\>(`card`, `options`): [`DefinedAction`](/api/index/type-aliases/DefinedAction)\<`F`, `Id`, `"scalar"`\>

Defined in: [src/action/definition.ts:241](https://github.com/footprintjs/hcifootprint/blob/main/src/action/definition.ts#L241)

Give an action's card the application function that performs it, keeping that
function an ordinary callable. Where it is on screen, whether it is switched
on, and which row it belongs to stay with each live button (`connectAction`).

### Type Parameters

#### Id

`Id` *extends* `string`

#### F

`F` *extends* (...`args`) => `any`

### Parameters

#### card

[`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `PayloadInput`\>

What `actionCard()` returned. It says everything about the action.

#### options

The exact application `mutate`, and how it proves it worked.

##### invocation?

`undefined`

##### mutate

`F` & (...`args`) => `any`

##### settle?

`Pick`\<\{ `evidence?`: [`ActionEvidenceDeclaration`](/api/index/interfaces/ActionEvidenceDeclaration); `goTo?`: `string`; `observability?`: Observability \| undefined; `onReturn?`: ActionEffectSettlementInput \| undefined; `progress?`: [`ActionProgressDeclaration`](/api/index/interfaces/ActionProgressDeclaration)\<readonly `string`[]\>; `reads?`: readonly `string`[]; `verify?`: VerifyContract \| undefined; `writes?`: readonly `string`[]; \}, `"progress"` \| `"evidence"` \| `"onReturn"`\> & `object` & `object` \| `never` \| `Pick`\<\{ `evidence?`: [`ActionEvidenceDeclaration`](/api/index/interfaces/ActionEvidenceDeclaration); `goTo?`: `string`; `observability?`: Observability \| undefined; `onReturn?`: ActionEffectSettlementInput \| undefined; `progress?`: [`ActionProgressDeclaration`](/api/index/interfaces/ActionProgressDeclaration)\<readonly `string`[]\>; `reads?`: readonly `string`[]; `verify?`: VerifyContract \| undefined; `writes?`: readonly `string`[]; \}, `"progress"` \| `"evidence"` \| `"onReturn"`\> & `object` & `object`

### Returns

[`DefinedAction`](/api/index/type-aliases/DefinedAction)\<`F`, `Id`, `"scalar"`\>

## Call Signature

> **defineAction**\<`Id`, `F`\>(`card`, `options`): [`DefinedAction`](/api/index/type-aliases/DefinedAction)\<`F`, `Id`, `"host"`\>

Defined in: [src/action/definition.ts:248](https://github.com/footprintjs/hcifootprint/blob/main/src/action/definition.ts#L248)

Give an action's card the application function that performs it, keeping that
function an ordinary callable. Where it is on screen, whether it is switched
on, and which row it belongs to stay with each live button (`connectAction`).

### Type Parameters

#### Id

`Id` *extends* `string`

#### F

`F` *extends* (...`args`) => `any`

### Parameters

#### card

[`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `"none"` \| `undefined`\>

What `actionCard()` returned. It says everything about the action.

#### options

The exact application `mutate`, and how it proves it worked.

##### invocation

`"host"`

The function takes the listener's own arguments, as the page passes them.

##### mutate

`F`

##### settle?

((Pick\<ActionSettleFields\<readonly string\[\], any\>, "progress" \| "evidence" \| "onReturn"\> & \{ readonly evidence: ActionEvidenceDeclaration; \} & \{ ...; \}) \| (Pick\<...\> & ... 1 more ... & \{ ...; \})) & \{ ...; \}

### Returns

[`DefinedAction`](/api/index/type-aliases/DefinedAction)\<`F`, `Id`, `"host"`\>
