---
title: actionCard
---

# Function: actionCard()

## Call Signature

> **actionCard**\<`Id`\>(`id`, `facts`): [`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `"none"`\>

Defined in: [src/card/card.ts:74](https://github.com/footprintjs/hcifootprint/blob/main/src/card/card.ts#L74)

Describe one action, once.

```ts
const invite = actionCard('team.invite', {
  does: 'Invite a teammate',
  input: inviteSchema,
  concurrency: { mode: 'once' },
});

buildNavigationGraph('app', { pages: { team: { cards: [invite] } } });     // the map lists it
const sendInvite = defineAction(invite, { mutate: (who) => send(who) });   // a button runs it
```

### Type Parameters

#### Id

`Id` *extends* `string`

### Parameters

#### id

`Id`

The action's name everywhere: on the map, in the record, and to an agent.

#### facts

[`ActionCardFacts`](/api/index/interfaces/ActionCardFacts) & `object`

What it does, takes and changes, and who may do it.

### Returns

[`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `"none"`\>

## Call Signature

> **actionCard**\<`Id`\>(`id`, `facts`): [`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `object`\>

Defined in: [src/card/card.ts:78](https://github.com/footprintjs/hcifootprint/blob/main/src/card/card.ts#L78)

Describe one action, once.

```ts
const invite = actionCard('team.invite', {
  does: 'Invite a teammate',
  input: inviteSchema,
  concurrency: { mode: 'once' },
});

buildNavigationGraph('app', { pages: { team: { cards: [invite] } } });     // the map lists it
const sendInvite = defineAction(invite, { mutate: (who) => send(who) });   // a button runs it
```

### Type Parameters

#### Id

`Id` *extends* `string`

### Parameters

#### id

`Id`

The action's name everywhere: on the map, in the record, and to an agent.

#### facts

[`ActionCardFacts`](/api/index/interfaces/ActionCardFacts) & `object`

What it does, takes and changes, and who may do it.

### Returns

[`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `object`\>

## Call Signature

> **actionCard**\<`Id`\>(`id`, `facts`): [`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `undefined`\>

Defined in: [src/card/card.ts:82](https://github.com/footprintjs/hcifootprint/blob/main/src/card/card.ts#L82)

Describe one action, once.

```ts
const invite = actionCard('team.invite', {
  does: 'Invite a teammate',
  input: inviteSchema,
  concurrency: { mode: 'once' },
});

buildNavigationGraph('app', { pages: { team: { cards: [invite] } } });     // the map lists it
const sendInvite = defineAction(invite, { mutate: (who) => send(who) });   // a button runs it
```

### Type Parameters

#### Id

`Id` *extends* `string`

### Parameters

#### id

`Id`

The action's name everywhere: on the map, in the record, and to an agent.

#### facts

[`ActionCardFacts`](/api/index/interfaces/ActionCardFacts) & `object`

What it does, takes and changes, and who may do it.

### Returns

[`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `undefined`\>

## Call Signature

> **actionCard**\<`Id`\>(`id`, `facts`): [`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`\>

Defined in: [src/card/card.ts:87](https://github.com/footprintjs/hcifootprint/blob/main/src/card/card.ts#L87)

Facts read from data, where the code cannot see what the action takes.

### Type Parameters

#### Id

`Id` *extends* `string`

### Parameters

#### id

`Id`

#### facts

[`ActionCardFacts`](/api/index/interfaces/ActionCardFacts)

### Returns

[`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`\>
