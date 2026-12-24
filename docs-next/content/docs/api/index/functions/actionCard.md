---
title: actionCard
---

# Function: actionCard()

## Call Signature

> **actionCard**\<`Id`\>(`id`, `facts`): [`ActionCard`](/api/index/type-aliases/ActionCard)\<`Id`, `"none"`\>

Defined in: [src/card/card.ts:73](https://github.com/footprintjs/hcifootprint/blob/main/src/card/card.ts#L73)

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

Defined in: [src/card/card.ts:77](https://github.com/footprintjs/hcifootprint/blob/main/src/card/card.ts#L77)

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

Defined in: [src/card/card.ts:81](https://github.com/footprintjs/hcifootprint/blob/main/src/card/card.ts#L81)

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

Defined in: [src/card/card.ts:86](https://github.com/footprintjs/hcifootprint/blob/main/src/card/card.ts#L86)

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
