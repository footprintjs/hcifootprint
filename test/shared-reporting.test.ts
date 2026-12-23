/**
 * TWO COMPONENTS, ONE CONTROL: WHO HEARS THE PERSON — when the newer component
 * leaves, the older one does not only serve the agent again. A person's press on
 * it is recorded again too. If it were not, `once` would not know of that press,
 * and an agent could do the same work a second time.
 *
 * WHAT THIS FILE PINS, for each way a press is noticed:
 *
 * 1. a `contextful` function that both components registered,
 * 2. the element a `watch: true` handler lives at,
 * 3. a `sense()` declaration.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph, contextful } from '../src/index.js';
import { readContextful } from '../src/contextful/contextful.js';
import type { ContextfulBrand } from '../src/contextful/contextful.js';
import { FakeAnchor, humanClick } from './contextful-fixture.js';

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function team() {
  const session = buildNavigationGraph('team', {
    pages: { people: { actions: { invite: { does: 'Send the invitation', concurrency: { mode: 'once' } } } } },
  }).createSession({ node: 'people', onWarn: () => {} });
  let sent = 0;
  const send = (): void => void (sent += 1);
  return {
    session,
    send,
    sent: () => sent,
    mount: (invite: () => unknown, more: object = {}) =>
      session.registerActions('people', { handlers: { invite, ...more } }),
    byAPerson: () => session.transitions().filter(({ cause }) => cause.kind === 'fired' && cause.principal === 'user').length,
    agent: async () => {
      const fired = session.fire('people.invite', { source: 'agent' });
      await tick();
      return fired.ok ? 'ran' : fired.reason;
    },
  };
}

describe('one function that several components registered', () => {
  it('reports for the component still on screen, so the agent does not send it twice', async () => {
    const { mount, send, sent, byAPerson, agent } = team();
    const invite = contextful(send);
    mount(invite);
    mount(invite).unregister();
    invite();
    await tick();
    expect(byAPerson()).toBe(1);
    expect(await agent()).toBe('DUPLICATE_EXECUTION');
    expect(sent()).toBe(1);
  });

  it('in whatever order they leave, and for nobody once all are gone', async () => {
    const { mount, send, sent, byAPerson } = team();
    const invite = contextful(send);
    const [first, second, third] = [mount(invite), mount(invite), mount(invite)];
    second.unregister();
    third.unregister();
    invite();
    expect(byAPerson()).toBe(1);
    first.unregister();
    invite();
    expect(byAPerson()).toBe(1);
    expect(sent()).toBe(2);
  });

  it.each([
    ['names an action that is not there', { nope: () => {} }, new FakeAnchor()],
    ['cannot find its element', {}, undefined],
  ])('a component that failed to mount takes nothing with it: it %s', async (_, more, later) => {
    const { mount, send, sent, byAPerson, agent } = team();
    let element: FakeAnchor | undefined = new FakeAnchor();
    const find = (): FakeAnchor => {
      if (element === undefined) throw new Error('no element');
      return element;
    };
    const invite = contextful(send, { watch: true, anchor: find });
    mount(invite);
    element = later;
    expect(() => mount(invite, more)).toThrow();
    invite();
    await tick();
    expect(byAPerson()).toBe(1);
    expect(await agent()).toBe('DUPLICATE_EXECUTION');
    expect(sent()).toBe(1);
  });

  it('a function that failed to mount reports to nobody', () => {
    const { mount, send, byAPerson } = team();
    let element: FakeAnchor | undefined;
    const find = (): FakeAnchor => {
      if (element === undefined) throw new Error('no element');
      return element;
    };
    const invite = contextful(send, { watch: true, anchor: find });
    expect(() => mount(invite)).toThrow('no element');
    invite();
    expect(byAPerson()).toBe(0);
    element = new FakeAnchor();
    mount(invite);
    invite();
    expect(byAPerson()).toBe(1);
  });

  it('goes back to the session that held it just before', () => {
    const [one, two, three] = [team(), team(), team()];
    const heard = (): number[] => [one, two, three].map(({ byAPerson }) => byAPerson());
    const invite = contextful(one.send);
    one.mount(invite);
    const second = two.mount(invite);
    const third = three.mount(invite);
    invite();
    expect(heard()).toEqual([0, 0, 1]);
    third.unregister();
    invite();
    expect(heard()).toEqual([0, 1, 1]);
    second.unregister();
    invite();
    expect(heard()).toEqual([1, 1, 1]);
  });

  it('is left alone while another copy of the library holds it', () => {
    const { mount, send, byAPerson } = team();
    const invite = contextful(send);
    mount(invite);
    const newer = mount(invite);
    const elsewhere = { invoking: () => true, direct: () => undefined };
    const brand = readContextful(invite) as ContextfulBrand;
    brand.site = elsewhere;
    newer.unregister();
    expect(brand.site).toBe(elsewhere);
    expect(byAPerson()).toBe(0);
  });
});

describe('the element an action lives at', () => {
  const at = (anchor: FakeAnchor, send: () => unknown) => contextful(send, { watch: true, anchor });

  it('is watched again when the newer component leaves', async () => {
    const { mount, send, session } = team();
    const [page, dialog] = [new FakeAnchor(), new FakeAnchor()];
    const invite = at(page, send);
    mount(invite);
    const newer = mount(at(dialog, send));
    expect([page.listenerCount, dialog.listenerCount > 0]).toEqual([0, true]);
    newer.unregister();
    expect([page.listenerCount > 0, dialog.listenerCount]).toEqual([true, 0]);
    humanClick(page);
    invite();
    await tick();
    expect(session.transitions()[0]?.captured?.sensed?.trail).toMatchObject({ events: [{ type: 'click' }] });
  });

  it('is watched once, and by nobody once every component is gone', () => {
    const { mount, send } = team();
    const alone = new FakeAnchor();
    team().mount(at(alone, send));
    const [page, dialog] = [new FakeAnchor(), new FakeAnchor()];
    const [first, second] = [mount(at(page, send)), mount(at(page, send))];
    const newer = mount(at(dialog, send));
    first.unregister();
    newer.unregister();
    expect(page.listenerCount).toBe(alone.listenerCount);
    second.unregister();
    expect([page.listenerCount, dialog.listenerCount]).toEqual([0, 0]);
  });

  it('keeps what it saw when the same component mounts again in the middle of an action', async () => {
    const { mount, session } = team();
    const page = new FakeAnchor();
    let done = (): void => {};
    const invite = at(page, () => new Promise<void>((resolve) => (done = resolve)));
    const first = mount(invite);
    session.fire('people.invite', { source: 'agent' });
    await tick();
    humanClick(page);
    mount(invite);
    first.unregister();
    done();
    await tick();
    expect(session.transitions()[0]?.captured?.sensed?.trail).toMatchObject({ events: [{ type: 'click' }] });
  });

  it('is not watched again for a component that left while it was covered', () => {
    const { mount, send } = team();
    const [page, dialog] = [new FakeAnchor(), new FakeAnchor()];
    const older = mount(at(page, send));
    const newer = mount(at(dialog, send));
    older.unregister();
    expect(dialog.listenerCount).toBeGreaterThan(0);
    newer.unregister();
    expect([page.listenerCount, dialog.listenerCount]).toEqual([0, 0]);
  });
});

describe('a sensed button', () => {
  it('is heard again when the newer one goes, so the agent does not send it twice', async () => {
    const { mount, send, sent, session, byAPerson, agent } = team();
    const [page, dialog] = [new FakeAnchor(), new FakeAnchor()];
    mount(send);
    session.sense('people.invite', contextful.sense(page));
    const release = session.sense('people.invite', contextful.sense(dialog));
    release();
    release();
    humanClick(page);
    send();
    await tick();
    expect(byAPerson()).toBe(1);
    expect(session.transitions()[0]?.captured).toBeDefined();
    expect(await agent()).toBe('DUPLICATE_EXECUTION');
    expect(sent()).toBe(1);
  });

  it('that is gone leaves no trace on later presses', async () => {
    const { mount, send, session, agent } = team();
    mount(send);
    session.sense('people.invite', contextful.sense(new FakeAnchor()))();
    expect(await agent()).toBe('ran');
    expect(session.transitions()[0]?.captured).toBeUndefined();
  });

  it('that leaves first does not silence the newer one', () => {
    const { session, byAPerson } = team();
    const [page, dialog] = [new FakeAnchor(), new FakeAnchor()];
    const older = session.sense('people.invite', contextful.sense(page));
    session.sense('people.invite', contextful.sense(dialog));
    older();
    humanClick(page);
    humanClick(dialog);
    expect(byAPerson()).toBe(1);
  });
});
