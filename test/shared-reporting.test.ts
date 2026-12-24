/**
 * TWO COMPONENTS, ONE CONTROL: WHO HEARS THE PERSON — a person can press either
 * button while both are on screen, and the older one after the newer has gone.
 * Every one of those presses is recorded. If one were not, `once` would not know
 * of it, and an agent could do the same work a second time.
 *
 * WHAT THIS FILE PINS, for each way a press is noticed:
 *
 * 1. a `contextful` function that both components registered,
 * 2. the element a `watch: true` handler lives at,
 * 3. a `sense()` declaration.
 */
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildNavigationGraph, contextful } from '../src/index.js';
import { readContextful } from '../src/contextful/contextful.js';
import type { ContextfulBrand } from '../src/contextful/contextful.js';
import { FakeAnchor, humanClick, humanClickInside } from './contextful-fixture.js';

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
    ['finds something that is not an element', {}, { focus: () => {} } as unknown as FakeAnchor],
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

  it('does not go back to a session that let go of it while it was covered', () => {
    const [one, two, three] = [team(), team(), team()];
    const invite = contextful(one.send);
    const first = one.mount(invite);
    two.mount(invite);
    const third = three.mount(invite);
    first.unregister();
    third.unregister();
    invite();
    expect([one, two, three].map(({ byAPerson }) => byAPerson())).toEqual([0, 1, 0]);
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

  it('is watched for as long as its component holds it, whatever covers it', async () => {
    const { mount, send, session } = team();
    const [page, dialog] = [new FakeAnchor(), new FakeAnchor()];
    const invite = at(page, send);
    mount(invite);
    const newer = mount(at(dialog, send));
    expect([page.listenerCount > 0, dialog.listenerCount > 0]).toEqual([true, true]);
    newer.unregister();
    expect([page.listenerCount > 0, dialog.listenerCount]).toEqual([true, 0]);
    humanClick(page);
    invite();
    await tick();
    expect(session.transitions()[0]?.captured?.sensed?.trail).toMatchObject({ events: [{ type: 'click' }] });
  });

  it('is the one a press on it is recorded at, not the newest', async () => {
    const { mount, send, session } = team();
    const [page, dialog] = [new FakeAnchor(), new FakeAnchor()];
    const unclaimed: string[] = [];
    const onStimulus = ({ type }: { type: string }): void => void unclaimed.push(type);
    const invite = contextful(send, { watch: true, anchor: page, onStimulus });
    mount(invite);
    mount(at(dialog, send));
    humanClick(page);
    invite();
    await tick();
    expect(session.transitions()[0]?.captured?.sensed?.trail).toMatchObject({ events: [{ type: 'click' }] });
    expect(unclaimed).toEqual([]);
  });

  it("an agent's action is recorded at is the newest one, until the newest leaves", async () => {
    const { mount, session } = team();
    const [page, dialog] = [new FakeAnchor(), new FakeAnchor()];
    let done = (): void => {};
    const slow = (): Promise<void> => new Promise((resolve) => (done = resolve));
    mount(at(page, slow));
    mount(at(dialog, slow));
    mount(at(page, slow)).unregister();
    session.fire('people.invite', { source: 'agent' });
    await tick();
    page.dispatch({ type: 'input' });
    dialog.dispatch({ type: 'change' });
    done();
    await tick();
    expect(session.transitions()[0]?.captured?.sensed?.trail).toMatchObject({ events: [{ type: 'change' }] });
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

  it('keeps what it saw when a newer component mounts in the middle of an action', async () => {
    const { mount, session } = team();
    const page = new FakeAnchor();
    let done = (): void => {};
    mount(at(page, () => new Promise<void>((resolve) => (done = resolve))));
    session.fire('people.invite', { source: 'agent' });
    await tick();
    page.dispatch({ type: 'input' });
    mount(at(new FakeAnchor(), () => {}));
    done();
    await tick();
    expect(session.transitions()[0]?.captured?.sensed?.trail).toMatchObject({ events: [{ type: 'input' }] });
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
  const page = (): FakeAnchor => new FakeAnchor();

  it.each([
    ['sensed too', (dialog: FakeAnchor, { session, send, mount }: ReturnType<typeof team>) => {
      const newer = mount(send);
      const release = session.sense('people.invite', contextful.sense(dialog));
      return (): void => (newer.unregister(), release());
    }],
    ['a watched handler', (anchor: FakeAnchor, { send, mount }: ReturnType<typeof team>) =>
      mount(contextful(send, { watch: true, anchor })).unregister],
  ])('is heard while a newer one covers it: %s', async (_, cover) => {
    const app = team();
    const older = page();
    app.mount(app.send);
    app.session.sense('people.invite', contextful.sense(older));
    const uncover = cover(page(), app);
    humanClick(older);
    app.send();
    await tick();
    expect(app.byAPerson()).toBe(1);
    expect(await app.agent()).toBe('DUPLICATE_EXECUTION');
    uncover();
    expect(await app.agent()).toBe('DUPLICATE_EXECUTION');
    expect(app.sent()).toBe(1);
  });

  it.each([
    ['is not an element', () => ({ focus: () => {} }) as unknown as FakeAnchor],
    ['throws', () => { throw new Error('no element'); }],
  ])('is still heard after a newer one that %s, which leaves no trace', async (_, find) => {
    const { mount, send, session, byAPerson, agent } = team();
    const older = page();
    mount(send);
    expect(() => session.sense('people.invite', contextful.sense(find))).toThrow();
    expect(await agent()).toBe('ran');
    expect(session.transitions()[0]?.captured).toBeUndefined();
    const other = team();
    other.session.sense('people.invite', contextful.sense(older));
    expect(() => other.session.sense('people.invite', contextful.sense(find))).toThrow();
    humanClick(older);
    expect([byAPerson(), other.byAPerson()]).toEqual([0, 1]);
  });

  it.each([
    ['the outer one is newer', true],
    ['the inner one is newer', false],
  ])('inside another one counts a press once: %s', async (_, outerIsNewer) => {
    const { session, byAPerson } = team();
    const [outer, inner] = [page(), page()];
    for (const element of outerIsNewer ? [inner, outer] : [outer, inner]) {
      session.sense('people.invite', contextful.sense(element));
    }
    humanClickInside(outer, inner);
    await tick();
    expect(byAPerson()).toBe(1);
  });

  it('inside another one counts a press once, even if the press closes the outer one', () => {
    const { session, byAPerson } = team();
    const [outer, inner] = [page(), page()];
    session.sense('people.invite', contextful.sense(inner));
    const release = session.sense('people.invite', contextful.sense(outer));
    session.on('transition', release);
    humanClickInside(outer, inner);
    expect(byAPerson()).toBe(1);
  });

  it("inside another one leaves a press to the agent's action running at the newer, inner one", async () => {
    const { session, mount, byAPerson } = team();
    const [outer, inner] = [page(), page()];
    let done = (): void => {};
    mount(() => new Promise<void>((resolve) => (done = resolve)));
    for (const element of [outer, inner]) session.sense('people.invite', contextful.sense(element));
    session.fire('people.invite', { source: 'agent' });
    await tick();
    humanClickInside(outer, inner);
    done();
    await tick();
    expect(byAPerson()).toBe(0);
    expect(session.transitions()[0]?.captured?.sensed?.trail).toMatchObject({ events: [{ type: 'click' }] });
  });

  it('that comes back over another one is still one button', () => {
    const { session, byAPerson } = team();
    const older = page();
    for (const element of [older, page(), older]) session.sense('people.invite', contextful.sense(element));
    humanClick(older);
    expect(byAPerson()).toBe(1);
  });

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

describe('sessions that were dropped without unregistering', () => {
  afterEach(() => void vi.unstubAllGlobals());

  /** A WeakRef whose target the test collects, instead of the garbage collector. */
  function collectable() {
    const gone = new Set<unknown>();
    let asked = 0;
    vi.stubGlobal('WeakRef', class {
      constructor(readonly target: object) {}
      deref(): object | undefined {
        asked += 1;
        return gone.has(this.target) ? undefined : this.target;
      }
    });
    return { collect: (target: unknown) => gone.add(target), asked: () => asked };
  }

  it('are passed over when a function is handed back', () => {
    const { collect } = collectable();
    const [first, kept, dropped, newest] = [team(), team(), team(), team()];
    const invite = contextful(kept.send);
    for (const { mount } of [first, kept, dropped]) mount(invite);
    collect(readContextful(invite)?.site);
    newest.mount(invite).unregister();
    invite();
    expect([first, kept, dropped].map(({ byAPerson }) => byAPerson())).toEqual([0, 1, 0]);
  });

  it('are forgotten, however many there were', () => {
    const { collect, asked } = collectable();
    const invite = contextful(() => {});
    for (let i = 0; i < 500; i += 1) {
      team().mount(invite);
      collect(readContextful(invite)?.site);
    }
    const last = team().mount(invite);
    const before = asked();
    last.unregister();
    expect(asked() - before).toBeLessThan(10);
  });
});

describe('what is kept in memory', () => {
  setFlagsFromString('--expose-gc');
  const collectGarbage = runInNewContext('gc') as () => void;

  /** Whether each thing is still there once nothing but the library can hold it. */
  async function kept(...things: Array<WeakRef<object>>): Promise<boolean[]> {
    await tick();
    collectGarbage();
    return things.map((thing) => thing.deref() !== undefined);
  }

  it('a recording does not keep the button it was made at, settled or not', async () => {
    const { mount, session } = team();
    const press = async (invite: () => unknown): Promise<WeakRef<object>> => {
      let button: FakeAnchor | null = new FakeAnchor();
      const handle = mount(contextful(invite, { watch: true, anchor: () => button as FakeAnchor }));
      expect(session.fire('people.invite', { source: 'agent' }).ok).toBe(true);
      await tick();
      handle.unregister();
      const ref = new WeakRef(button);
      button = null;
      return ref;
    };
    const failed = await press(() => ({ ok: false }));
    const neverDone = await press(() => new Promise(() => {}));
    expect(await kept(failed, neverDone)).toEqual([false, false]);
  });

  it('a function keeps only the newest of the sessions that were dropped with it', async () => {
    const invite = contextful(() => {});
    const drop = (): WeakRef<object> => {
      const { session, mount } = team();
      mount(invite);
      return new WeakRef(session);
    };
    expect(await kept(drop(), drop(), drop())).toEqual([false, false, true]);
  });
});
