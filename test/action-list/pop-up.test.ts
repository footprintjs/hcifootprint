/** An agent waits for the end of its press. With a pop-up in between it would wait for ever, as only its next press can go on. */
import { createActions, createTrail, type Answer, type Call } from 'foottrailjs';
import { expect, it, vi } from 'vitest';
import { joinActionList } from '../../src/action-list/index.js';
import { endOrPopUp } from '../../src/action-list/pop-up.js';
import { defineJourneyMap, type InteractionSession } from '../../src/index.js';

const later = () => new Promise<void>((resolve) => setImmediate(resolve));
const none = { reads: [], writes: [] };
type Part = Parameters<InteractionSession['registerActions']>[1];
type Page = { readonly session: InteractionSession; ask(popUp: 'sure' | 'last', first?: () => Promise<void>, then?: () => Promise<void>): Promise<void> };

/** Orders and two pop-ups. `ask` opens one of them, and ends when somebody has pressed the button in it and all is through: `first` with the pop-up still open, `then` after it. */
function page(handlersOf: (page: Page) => Record<string, () => unknown>, draw: (mount: () => void) => void = (mount) => mount()) {
  const map = defineJourneyMap('shop', {
    pages: {
      home: {
        actions: { delete: { does: 'Delete the orders', reads: [], writes: ['orders'] }, settings: { does: 'Open the settings', ...none } },
        modals: { sure: { actions: { yes: { does: 'Say yes', ...none } } }, last: { actions: { yes: { does: 'Say yes again', ...none } } } },
      },
    },
  });
  const session = map.createSession({ node: 'home', state: { orders: 'A' }, onWarn: vi.fn() });
  const ask: Page['ask'] = (popUp, first, then) =>
    new Promise((through) => {
      draw(() => {
        const yes = async () => {
          await first?.();
          shown.unregister();
          await then?.();
          through();
        };
        const shown = session.registerActions(`home.${popUp}`, { handlers: { yes } } as Part);
      });
    });
  session.registerActions('home', { handlers: handlersOf({ session, ask }) } as Part);
  const trail = createTrail();
  const list = createActions(trail);
  joinActionList(session, list);
  const agent = list.agent();
  agent.look();
  /** What the agent has heard by the time when the page is quiet again. */
  async function press(action: string): Promise<Answer | 'nothing yet'> {
    const all = agent.turn([{ ask: action }] as Call[]).then(([answer]) => answer as Answer);
    for (let task = 0; task < 5; task += 1) await later();
    return Promise.race([all, Promise.resolve('nothing yet' as const)]);
  }
  const endsOf = (action: string) => trail.steps().filter((step) => step.action === action).map(({ ended, changed }) => [ended, ...changed]);
  return { press, endsOf };
}
/** It has not ended, and the agent can go on in this pop-up. */
const behind = (popUp: string) => ({ ended: 'no answer', why: expect.stringContaining('pop-up'), now: { offers: [{ action: `home.${popUp}.yes` }] } });

it('a function waits in a pop-up: the agent hears so and presses there, and the first step says by itself how it ends', async () => {
  const { press, endsOf } = page(({ ask, session }) => ({
    delete: async () => {
      await ask('sure');
      session.updateState({ orders: 'none' });
    },
  }));
  expect(await press('home.delete')).toMatchObject(behind('sure'));
  expect(endsOf('home.delete')).toEqual([['no answer']]);
  expect(await press('home.sure.yes')).toMatchObject({ ended: 'done' });
  expect(endsOf('home.delete')).toEqual([['done', 'orders']]);
});

it('so it is when the function only opens the pop-up, and what the action writes comes from the button in it', async () => {
  const { press, endsOf } = page(({ ask, session }) => ({
    delete: () => void ask('sure', async () => void session.updateState({ orders: 'none' })),
  }));
  expect(await press('home.delete')).toMatchObject(behind('sure'));
  expect(await press('home.sure.yes')).toMatchObject({ ended: 'done' });
  expect(endsOf('home.delete')).toEqual([['done', 'orders']]);
});

it('a pop-up over a pop-up, and one that comes back with another question, are news too', async () => {
  const { press, endsOf } = page(({ ask, session }) => ({
    delete: async () => {
      await ask('sure', () => ask('last'));
      await ask('last');
      session.updateState({ orders: 'none' });
    },
  }));
  expect(await press('home.delete')).toMatchObject(behind('sure'));
  expect(await press('home.sure.yes')).toMatchObject(behind('last'));
  await press('home.last.yes');
  expect(endsOf('home.sure.yes')).toEqual([['done']]);
  expect(endsOf('home.delete')).toEqual([['no answer']]);
  await press('home.last.yes'); // it has come back, so it is another button now, and the agent has to look first
  await press('home.last.yes');
  expect(endsOf('home.delete')).toEqual([['done', 'orders']]);
});

it('so is one that takes the place of another in the same moment, or that closes and is there again a little later', async () => {
  const backAgain = (ask: Page['ask']) => async () => {
    await later();
    await ask('sure');
  };
  const nexts: ['sure' | 'last', (ask: Page['ask']) => () => Promise<void>][] = [['last', (ask) => () => ask('last')], ['sure', backAgain]];
  for (const [popUp, next] of nexts) {
    const { press } = page(({ ask }) => ({ delete: () => ask('sure', undefined, next(ask)) }));
    await press('home.delete');
    expect(await press('home.sure.yes')).toMatchObject(behind(popUp));
  }
});

it('what breaks after the pop-up stands on the same step', async () => {
  const { press, endsOf } = page(({ ask }) => ({
    delete: async () => {
      await ask('sure');
      throw new Error('no connection');
    },
  }));
  await press('home.delete');
  await press('home.sure.yes');
  expect(endsOf('home.delete')).toEqual([['failed']]);
});

it('a button that only opens a pop-up is done, however the page draws', async () => {
  const soon = async (mount: () => void) => {
    await null;
    mount();
  };
  const draws = [(mount: () => void) => mount(), (mount: () => void) => void soon(mount), (mount: () => void) => void setImmediate(mount)];
  const opens = [
    ({ ask }: Page) => () => void ask('sure'),
    ({ ask }: Page) => async () => void ask('sure'),
    ({ ask }: Page) => async () => {
      await later();
      void ask('sure');
      await null;
    },
  ];
  for (const draw of draws) for (const open of opens) expect(await page((home) => ({ settings: open(home) }), draw).press('home.settings')).toMatchObject({ ended: 'done' });
});

it('hears nothing more of the session once it has its answer', async () => {
  const [stop, atRest] = [vi.fn(), { effectStatus: 'performed' }];
  const on = vi.fn((_event: string, _listener: () => void) => stop);
  const press = { ok: true, transition: { id: 'a#1' }, whenSettled: Promise.resolve(atRest) } as never;
  expect(await endOrPopUp({ on } as never, { popUps: () => [], atRest: () => undefined }, press)).toBe(atRest);
  expect([on.mock.calls.length, stop.mock.calls.length]).toEqual([1, 1]);
});
