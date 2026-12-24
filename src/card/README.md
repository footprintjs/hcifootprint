# card — one action, described once

**Job:** hold everything true of an action wherever it appears: what it does, takes and changes, and
who may do it. A map lists the card, a definition gives it a function, and an agent reads it.

**Depends on:** `graph/` (the shared refusals), `traverse/` (the freshness and concurrency vocabularies), `footprintjs` (schema detection).
**Used by:** `tree/` (`cards:` on a page), `action/` (`defineAction(card, …)`), `traverse/` (a joined button must bring the map's own card).

```ts
const invite = actionCard('team.invite', {
  does: 'Invite a teammate',
  input: inviteSchema,
  concurrency: { mode: 'once' },
});

buildNavigationGraph('app', { pages: { team: { cards: [invite] } } });
const sendInvite = defineAction(invite, { mutate: (who) => send(who) });
```

| file | owns | the reason it exists |
|---|---|---|
| `card.ts` | `actionCard`, `isActionCard` | the one place an action's facts are written |
| `laws.ts` | what every description of an action must obey | one owner for two doors: `actions:` on a map, and a card |
| `channels.ts` | the laws of `needs` and `produces` | named kinds, and nothing else |
| `authored.ts` | taking a declaration out of its author's hands | data is copied and frozen, code keeps its identity, no accessor is ever run |
| `types.ts` | `ActionCard`, `ActionCardFacts` | the facts and what they mean; the map's `ActionDef` is these plus where the control is |

Laws every file upholds (design: `docs/design/2026-12-24-one-card-per-action.md`):

- **A card has no function.** A button exists only while its page is open, and a map must know about
  pages nobody has opened.
- **A card is compared by identity.** A copy could be changed, so a copy is not the card.
- **Both doors judge alike.** A card made by another installed copy of this package goes through the
  same function as one made here. The marker alone proves nothing.
- **What belongs to one button is not on the card:** where it is, whether it is switched on, which row
  it is. That is `connectAction()`.

Tests: `test/action-card.test.ts`, `test/coverage-action-card.test.ts`.
