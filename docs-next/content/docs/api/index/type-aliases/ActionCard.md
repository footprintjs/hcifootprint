---
title: ActionCard<Id, Input>
---

# Type Alias: ActionCard\<Id, Input\>

> **ActionCard**\<`Id`, `Input`\> = `Readonly`\<[`ActionCardFacts`](/api/index/interfaces/ActionCardFacts)\> & `object`

Defined in: [src/card/types.ts:230](https://github.com/footprintjs/hcifootprint/blob/main/src/card/types.ts#L230)

One action, described once. Made by `actionCard()`, listed by a map under
`cards:`, and given a function by `defineAction()`. A copy of a card is not a
card: both sides hold the same one, which is how they cannot disagree.

## Type Declaration

### \[ACTION\_CARD\_INPUT\]

> `readonly` **\[ACTION\_CARD\_INPUT\]**: `Input`

Type-only: what the card's `input` said, so its function can be checked against it.

### id

> `readonly` **id**: `Id`

## Type Parameters

### Id

`Id` *extends* `string` = `string`

### Input

`Input` *extends* [`ActionCardInput`](/api/index/type-aliases/ActionCardInput) = [`ActionCardInput`](/api/index/type-aliases/ActionCardInput)
