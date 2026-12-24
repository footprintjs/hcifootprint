/**
 * ONE PRESS, BOTH BOOKS — `createActionRuntime({ session })`.
 *
 * A binding knows which button was pressed, by whom, and when it finished. The
 * Session is where an agent looks. Before this option the two never met: a press
 * the binding watched from start to end left the agent's record empty, so a
 * `once` action a person had just performed was still open to the agent.
 *
 * The rules under test are numbered in
 * docs/design/2026-12-23-join-bindings-to-session.md.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  beginWalk,
  buildNavigationGraph,
  connectAction,
  createActionRuntime,
  actionCard,
  defineAction,
  serveToAgent,
} from '../src/index.js';
import type { ActionCard, FireResult, InteractionSessionOptions } from '../src/index.js';
import { watchPage } from '../src/sensor/index.js';
import { desk, el, humanClick, mountDesk, settle } from './sensor-fixture.js';

const tick = (ms = 3): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Every action in these tests, described once. The `-by` ones take a payload nobody has described. */
const text = { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] };
const none = { input: 'none' } as const;
const CARDS = {
  'team.invite': actionCard('team.invite', { does: 'Invite a teammate', ...none, concurrency: { mode: 'once' } }),
  'team.filter': actionCard('team.filter', { does: 'Filter the list', ...none }),
  'team.archive': actionCard('team.archive', { does: 'Archive everything', ...none, confirm: true }),
  'team.sort': actionCard('team.sort', { does: 'Sort the list', ...none, writes: ['order'] }),
  'team.group': actionCard('team.group', { does: 'Group the list', ...none, writes: ['order'] }),
  'team.open-settings': actionCard('team.open-settings', { does: 'Open the settings', ...none, goTo: 'settings' }),
  'team.export': actionCard('team.export', { does: 'Export the list', ...none, concurrency: { mode: 'once', scope: 'instance' } }),
  'team.rows.remove': actionCard('team.rows.remove', { does: 'Remove this teammate', ...none }),
  'team.dialog.close': actionCard('team.dialog.close', { does: 'Close the dialog', ...none }),
  'settings.reset': actionCard('settings.reset', { does: 'Reset the settings', ...none }),
} as const;
const PAYLOAD_CARDS = {
  'team.save-note': actionCard('team.save-note', { does: 'Save the note', input: text, concurrency: { mode: 'once', scope: 'payload' } }),
  'team.filter-by': actionCard('team.filter-by', { does: 'Filter the list by one word' }),
  'team.archive-as': actionCard('team.archive-as', { does: 'Archive everything under a name', confirm: true }),
  'team.rows.remove-by': actionCard('team.rows.remove-by', { does: 'Remove the teammate you name' }),
  refresh: actionCard('refresh', { does: 'Refresh this page' }),
} as const;

/** One page of ordinary controls, and one list whose rows repeat. `instead` lists other cards under the same names. */
function team(options: InteractionSessionOptions = {}, instead: readonly ActionCard[] = []) {
  const warnings: string[] = [];
  const cards = (...ids: string[]): ActionCard[] =>
    ids.map((id) => instead.find((card) => card.id === id) ?? ({ ...CARDS, ...PAYLOAD_CARDS } as Record<string, ActionCard>)[id]!);
  const session = buildNavigationGraph('team', {
    pages: {
      team: {
        cards: cards('team.invite', 'team.save-note', 'team.filter', 'team.filter-by', 'team.archive', 'team.archive-as',
          'team.sort', 'team.group', 'team.open-settings', 'team.export', 'refresh'),
        areas: { rows: { repeats: true, does: 'One row per teammate', cards: cards('team.rows.remove', 'team.rows.remove-by') } },
        modals: { dialog: { does: 'A dialog over the page', cards: cards('team.dialog.close') } },
      },
      settings: { cards: cards('settings.reset', 'refresh') },
    },
  }).createSession({ node: 'team', onWarn: (message) => warnings.push(message), ...options });
  const fired = () => session.transitions().filter((row) => row.cause.kind === 'fired');
  const agent = async (id: string, extra: object = {}): Promise<FireResult> => {
    const result = session.fire(id, { source: 'agent', ...extra });
    if (result.ok) await result.whenSettled;
    return result;
  };
  return { session, runtime: createActionRuntime({ session }), warnings, fired, agent };
}

const word = (result: FireResult): string => (result.ok ? 'RAN' : result.reason);
const pressed = { node: 'team', coverage: 'executable', invokedBy: 'user' } as const;
const inputless = (id: keyof typeof CARDS, mutate: () => unknown) => defineAction(CARDS[id], { mutate });
const scalar = <T,>(id: keyof typeof PAYLOAD_CARDS, mutate: (input: T) => unknown) =>
  defineAction(PAYLOAD_CARDS[id], { mutate });

describe('a person’s press reaches the agent’s record', () => {
  it('the older button is pressed and the newer one closes: the agent does not repeat the work', async () => {
    const { runtime, fired, agent } = team();
    let sent = 0;
    const invite = inputless('team.invite', () => void (sent += 1));
    const older = connectAction(runtime, invite, pressed);
    const newer = connectAction(runtime, invite, pressed);

    await older.invoke().whenInvoked;
    newer.disconnect();

    expect(fired()).toHaveLength(1);
    expect(fired()[0]?.attribution).toEqual({ principal: 'user', basis: 'direct-call', certainty: 'observed' });
    expect(word(await agent('team.invite'))).toBe('DUPLICATE_EXECUTION');
    expect(sent).toBe(1);
  });

  it('works for a listener the app already has, and returns exactly what it returned', async () => {
    const { runtime, fired } = team();
    const connection = connectAction(runtime, inputless('team.invite', () => 'unused'), pressed);
    let returned: unknown;
    connection.invokeContinuation(() => (returned = 'from the listener'));
    await tick();
    expect(returned).toBe('from the listener');
    expect(fired()).toHaveLength(1);
  });

  it('the two rows name each other', async () => {
    const { session, runtime, fired } = team();
    const connection = connectAction(runtime, inputless('team.invite', () => undefined), pressed);
    const invocation = connection.invoke();
    await invocation.whenInvoked;
    const id = runtime.transitionFor(invocation.transition)?.sessionTransitionId;
    expect(id).toBe(fired()[0]?.id);
    expect((await session.settlementOf(id as string)).effectStatus).toBe('performed');
  });

  it('a failure reaches the Session, and the app still gets its own error', async () => {
    const { session, runtime, fired } = team();
    const broken = connectAction(runtime, inputless('team.invite', () => { throw new Error('offline'); }), pressed);
    const outcome = await broken.invoke().whenInvoked;
    expect(outcome).toMatchObject({ status: 'failed', error: new Error('offline') });
    expect((await session.settlementOf(fired()[0]!.id)).effectStatus).toBe('refused');
  });

  it('a lost reply stays "nobody knows", so the agent does not try again', async () => {
    const { runtime, fired, agent } = team();
    const lost = connectAction(runtime, inputless('team.invite', async () => ({ ok: 'unknown' })), pressed);
    await lost.invoke().whenInvoked;
    await tick();
    expect(fired()[0]?.outcomeUnknown).toBe(true);
    expect(word(await agent('team.invite'))).toBe('DUPLICATE_EXECUTION');
  });

  it('the app’s function runs even where the Session refuses to file the press', async () => {
    const { session, runtime, fired } = team();
    let ran = 0;
    const connection = connectAction(runtime, inputless('team.invite', () => void (ran += 1)), pressed);
    session.sync('settings');
    const invocation = connection.invoke();
    await invocation.whenInvoked;
    expect(ran).toBe(1);
    expect(fired()).toHaveLength(0);
    expect(session.gaps().some((gap) => gap.rejectionReason === 'NOT_ON_NODE')).toBe(true);
    expect(runtime.transitionFor(invocation.transition)).not.toHaveProperty('sessionTransitionId');
  });

  it('a press nobody claimed counts as an act, and never as a person acting', async () => {
    const { runtime, fired, agent } = team();
    const { invokedBy: _said, ...unsaid } = pressed;
    const connection = connectAction(runtime, inputless('team.invite', () => undefined), unsaid);
    await connection.invoke().whenInvoked;
    await connection.invoke().whenInvoked;
    expect(fired().map((row) => row.attribution.principal)).toEqual(['unknown', 'unknown']);
    expect(word(await agent('team.invite'))).toBe('DUPLICATE_EXECUTION');
  });

  it('a timer declared as system is filed as system', async () => {
    const { runtime, fired } = team();
    const connection = connectAction(runtime, inputless('team.filter', () => undefined), { ...pressed, invokedBy: 'system' });
    await connection.invoke().whenInvoked;
    expect(fired()[0]?.attribution.principal).toBe('system');
  });

  it('an act through the system port is the system’s, whoever the button is for', async () => {
    const { runtime, fired, agent } = team();
    const invite = inputless('team.invite', () => undefined);
    const filter = inputless('team.filter', () => undefined);
    const button = connectAction(runtime, invite, pressed);
    connectAction(runtime, filter, pressed);
    await button.invoke().whenInvoked;
    const port = runtime.forPrincipal('system');
    await port.invoke(port.offers(filter)[0]!).whenInvoked;
    expect(fired().map((row) => row.attribution.principal)).toEqual(['user', 'system']);
    expect(word(await agent('team.invite'))).toBe('DUPLICATE_EXECUTION');
  });

  it('a press on a list row is filed where the row’s own name needed cleaning', async () => {
    const { session, runtime, fired } = team();
    const row = connectAction(runtime, inputless('team.rows.remove', () => undefined), {
      ...pressed, node: 'team.rows', instance: 'a\nda',
    });
    await row.invoke().whenInvoked;
    expect(fired()).toHaveLength(1);
    expect(session.gaps()).toEqual([]);
  });

  it('an offer taken by a person through their own port is a report too', async () => {
    const { runtime, fired } = team();
    const invite = inputless('team.invite', () => undefined);
    connectAction(runtime, invite, pressed);
    const port = runtime.forPrincipal('user');
    await port.invoke(port.offers(invite)[0]!).whenInvoked;
    expect(fired().map((row) => row.attribution.principal)).toEqual(['user']);
  });

  it('a press made by another press’s function hands the row back when it returns', async () => {
    const { session, runtime, fired } = team();
    // An earlier act still waiting on the same state: what a lost place in line would be given to.
    connectAction(runtime, inputless('team.group', () => new Promise(() => undefined)), pressed).invoke();
    const filter = connectAction(runtime, inputless('team.filter', () => undefined), pressed);
    const sort = connectAction(
      runtime,
      inputless('team.sort', () => {
        filter.invoke();
        session.updateState({ order: 'name' });
      }),
      pressed,
    );
    await sort.invoke().whenInvoked;
    expect(fired().map((row) => [row.cause.affordanceId, row.effectVerified])).toEqual([
      ['team.group', undefined],
      ['team.sort', true],
      ['team.filter', 'unobservable'],
    ]);
  });

  it('a result that starts its work when awaited starts it once', async () => {
    const { runtime, fired } = team();
    let started = 0;
    const lazy = { then: (done: (value: string) => void) => { started += 1; done('saved'); } };
    const connection = connectAction(runtime, inputless('team.filter', () => lazy), pressed);
    expect(await connection.invoke().whenInvoked).toMatchObject({ status: 'performed', produced: 'saved' });
    expect(started).toBe(1);
    // What the app's own function handed back to the app is not disclosed to an agent.
    expect(fired()[0]).not.toHaveProperty('produced');
  });

  it('a call refused before the function started is not an act', async () => {
    const { runtime, fired } = team();
    const connection = connectAction(runtime, scalar<string>('team.filter-by', () => undefined), {
      ...pressed,
      input: () => { throw new Error('not ready'); },
    });
    expect((await connection.invoke().whenInvoked).status).toBe('refused');
    expect(fired()).toHaveLength(0);
  });
});

describe('the agent has one door, and it runs the live button', () => {
  it('one act by the agent is one row in each book, both filed under the agent', async () => {
    const { runtime, fired, agent } = team();
    let sent = 0;
    connectAction(runtime, inputless('team.invite', () => { sent += 1; return { invited: 'Ada' }; }), pressed);
    const result = await agent('team.invite');
    expect(word(result)).toBe('RAN');
    expect(sent).toBe(1);
    expect(fired().map((row) => row.attribution.principal)).toEqual(['agent']);
    expect(fired()[0]?.produced).toEqual({ invited: 'Ada' });
    expect(runtime.transitions()).toHaveLength(1);
    expect(runtime.transitions()[0]).toMatchObject({
      invocationStatus: 'performed',
      attribution: { principal: 'agent', basis: 'caller-asserted' },
      sessionTransitionId: fired()[0]!.id,
    });
  });

  it('a state report made while the button’s function runs lands on the agent’s own row', async () => {
    const { session, runtime, fired } = team();
    connectAction(runtime, inputless('team.sort', () => session.updateState({ order: 'name' })), pressed);
    session.fire('team.sort', { source: 'agent' });
    await tick();
    expect(fired()).toHaveLength(1);
    expect(fired()[0]).toMatchObject({ attribution: { principal: 'agent' }, effectVerified: true });
  });

  it('an action whose function presses its own button is still one act', async () => {
    const { runtime, fired, agent } = team();
    let sent = 0;
    const button = { press: (): unknown => undefined };
    const connection = connectAction(runtime, inputless('team.invite', () => button.press()), pressed);
    button.press = () => connection.invokeContinuation(() => void (sent += 1));
    expect(word(await agent('team.invite'))).toBe('RAN');
    expect(sent).toBe(1);
    expect(fired().map((row) => row.attribution.principal)).toEqual(['agent']);
    expect(runtime.transitions().map((row) => row.sessionTransitionId)).toEqual([fired()[0]!.id, fired()[0]!.id]);
  });

  it('removing one row whose function removes another is two acts, one for each row', async () => {
    const { runtime, fired, agent } = team();
    const live: Record<string, { invoke(): unknown }> = {};
    let both = false;
    const remove = inputless('team.rows.remove', () => { if (!both) { both = true; live['bo']!.invoke(); } });
    for (const who of ['ada', 'bo']) {
      live[who] = connectAction(runtime, remove, { ...pressed, node: 'team.rows', instance: who });
    }
    expect(word(await agent('team.rows.remove', { instance: 'ada' }))).toBe('RAN');
    expect(fired().map((row) => [row.instance, row.attribution.principal])).toEqual([['ada', 'agent'], ['bo', 'agent']]);
  });

  it('a listener that hands the press on to its own control is one act', async () => {
    const { runtime, fired } = team();
    const saved: string[] = [];
    const live = connectAction(runtime, scalar<{ text: string }>('team.save-note', ({ text }) => void saved.push(text)), pressed);
    await live.invokeContinuation(() => live.invoke({ text: 'mine' }).whenInvoked).whenInvoked;
    expect([saved, fired().length]).toEqual([['mine'], 1]);
  });

  it('a function that sets off its own control’s listener is one act', async () => {
    const { runtime, fired, agent } = team();
    const saved: string[] = [];
    const live = connectAction(runtime, scalar<{ text: string }>('team.save-note', ({ text }) => {
      live.invokeContinuation(() => void saved.push(text));
    }), pressed);
    expect(word(await agent('team.save-note', { payload: { text: 'mine' } }))).toBe('RAN');
    expect([saved, fired().length]).toEqual([['mine'], 1]);
  });

  it('a function that presses its own control with another input is two acts, one for each input', async () => {
    const { runtime, fired, agent } = team();
    const saved: string[] = [];
    const note = scalar<{ text: string }>('team.save-note', ({ text }) => {
      saved.push(text);
      if (text === 'first') live.invoke({ text: 'second' });
      if (text === 'again' && saved.at(-2) !== 'again') live.invoke({ text: 'again' });
    });
    const live = connectAction(runtime, note, pressed);
    expect(word(await agent('team.save-note', { payload: { text: 'first' } }))).toBe('RAN');
    expect(word(await agent('team.save-note', { payload: { text: 'second' } }))).toBe('DUPLICATE_EXECUTION');
    expect([saved, fired().length]).toEqual([['first', 'second'], 2]);
    // The same input is the same act, as it is for a control that takes none.
    expect(word(await agent('team.save-note', { payload: { text: 'again' } }))).toBe('RAN');
    expect([saved.length, fired().length]).toEqual([4, 3]);
  });

  it('a name nobody gave a control is refused, so made-up names cannot repeat the work', async () => {
    const { session, runtime, fired, agent } = team();
    let ran = 0;
    connectAction(runtime, inputless('team.export', () => void (ran += 1)), pressed);
    expect(word(await agent('team.export'))).toBe('RAN');
    expect(await agent('team.export', { instance: 'another' })).toEqual({
      ok: false, reason: 'INSTANCE_UNKNOWN', instances: [], instancesTotal: 0, verdict: 'unsupported',
    });
    expect(session.gaps().at(-1)).toMatchObject({ affordanceId: 'team.export', rejectionReason: 'INSTANCE_UNKNOWN' });
    expect(word(await agent('team.export'))).toBe('DUPLICATE_EXECUTION');
    expect([ran, fired().length]).toEqual([1, 1]);
  });

  it('a button the agent’s own act presses is not a person’s press, and does not open "once" again', async () => {
    const { runtime, fired, agent } = team();
    let sent = 0;
    const filter = connectAction(runtime, inputless('team.filter', () => undefined), pressed);
    connectAction(runtime, inputless('team.invite', () => { sent += 1; filter.invoke(); }), pressed);
    expect(word(await agent('team.invite'))).toBe('RAN');
    expect(word(await agent('team.invite'))).toBe('DUPLICATE_EXECUTION');
    expect(sent).toBe(1);
    expect(fired().map((row) => row.attribution.principal)).toEqual(['agent', 'agent']);
    expect(runtime.transitions().map((row) => row.attribution.principal)).toEqual(['agent', 'agent']);
    // The person pressing it themselves is still a person.
    await filter.invoke().whenInvoked;
    expect([fired().at(-1), runtime.transitions().at(-1)].map((row) => row?.attribution.principal)).toEqual(['user', 'user']);
    expect(word(await agent('team.invite'))).toBe('RAN');
  });

  it('the list follows the page when an action is what moved it', async () => {
    const { session, runtime, agent } = team();
    const refresh = scalar<string>('refresh', (page) => page);
    connectAction(runtime, refresh, { ...pressed, node: 'settings', input: () => 'settings' });
    connectAction(runtime, inputless('team.open-settings', () => undefined), pressed);
    expect(word(await agent('team.open-settings'))).toBe('RAN');
    expect(session.node).toBe('settings');
    expect(session.available().edges.find((e) => e.affordanceId === 'refresh')?.materialized).toBe(true);
  });

  it('a control kept alive on a page the person left does not make the page look changed', async () => {
    const { session, runtime } = team();
    connectAction(runtime, inputless('settings.reset', () => undefined), { ...pressed, node: 'settings' });
    await tick();
    const swaps = () => session.transitions().filter((t) => t.cause.kind === 'stimulus' && t.cause.stimulus === 'structure-swap').length;
    const before = swaps();
    for (const page of ['settings', 'team', 'settings']) { session.sync(page); await tick(); }
    expect(swaps()).toBe(before);
  });

  it('a list row whose button is not on screen is refused, beside one whose button is', async () => {
    const session = buildNavigationGraph('team', {
      pages: { team: { areas: { rows: {
        repeats: true, does: 'One row per teammate', instances: (state: { people?: string[] }) => state.people ?? [],
        cards: [PAYLOAD_CARDS['team.rows.remove-by']],
      } } } },
    }).createSession({ node: 'team', onWarn: () => undefined });
    session.updateState({ people: ['ada', 'bo'] });
    connectAction(createActionRuntime({ session }), scalar<string>('team.rows.remove-by', (who) => who), {
      ...pressed, node: 'team.rows', instance: 'ada', input: () => 'ada',
    });
    expect(word(session.fire('team.rows.remove-by', { source: 'agent', instance: 'bo' }))).toBe('STILL_MOUNTING');
    expect(word(session.fire('team.rows.remove-by', { source: 'agent', instance: 'ada' }))).toBe('RAN');
  });

  it('an action offered on two pages is answered by the page the person is on', async () => {
    const { session, runtime, agent } = team();
    const refresh = scalar<string>('refresh', (page) => page);
    const row = () => session.available().edges.find((e) => e.affordanceId === 'refresh');
    const kept = connectAction(runtime, refresh, { ...pressed, node: 'settings', input: () => 'settings' });
    expect(row()?.materialized).not.toBe(true);
    expect(word(await agent('refresh'))).toBe('NOT_MATERIALIZED');

    let on = false;
    connectAction(runtime, refresh, { ...pressed, input: () => 'team', enabled: () => on });
    expect(row()).toMatchObject({ materialized: true, enabled: false });
    expect(word(await agent('refresh'))).toBe('TOOL_DISABLED');
    on = true;
    expect(await agent('refresh')).toMatchObject({ ok: true, transition: { produced: 'team' } });
    on = false;
    expect(word(await agent('refresh'))).toBe('TOOL_DISABLED');
    expect(row()?.enabled).toBe(false);

    session.sync('settings');
    expect(row()?.enabled).not.toBe(false);
    expect(await agent('refresh')).toMatchObject({ ok: true, transition: { produced: 'settings' } });
    kept.disconnect();
    expect(word(await agent('refresh'))).toBe('NOT_MATERIALIZED');
  });

  it('a caller nobody named stays unnamed in both books', async () => {
    const { session, runtime, fired } = team();
    connectAction(runtime, inputless('team.filter', () => undefined), pressed);
    session.fire('team.filter', { source: 'unknown' });
    await tick();
    expect(fired()[0]?.attribution.principal).toBe('unknown');
    expect(runtime.transitions()[0]?.attribution).toEqual({ principal: 'unknown', basis: 'unknown', certainty: 'unknown' });
  });

  it('what the button’s function throws is the agent’s settlement', async () => {
    const { session, runtime } = team();
    connectAction(runtime, inputless('team.filter', async () => { throw new Error('offline'); }), pressed);
    const result = session.fire('team.filter', { source: 'agent' });
    if (!result.ok) throw new Error(result.reason);
    await expect(result.whenSettled).resolves.toMatchObject({ effectStatus: 'refused', error: new Error('offline') });
    expect(runtime.transitions()[0]?.invocationStatus).toBe('failed');
  });

  it('refuses the agent port and an agent-declared connection, naming the door', () => {
    const { runtime } = team();
    expect(() => runtime.forPrincipal('agent')).toThrow(/session\.fire\(\)/);
    expect(() => beginWalk(runtime, 'agent')).toThrow(/session\.fire\(\)/);
    expect(() =>
      connectAction(runtime, inputless('team.invite', () => undefined), { ...pressed, invokedBy: 'agent' }),
    ).toThrow(/session\.fire\(\)/);
    expect(runtime.bindings()).toHaveLength(0);
  });

  it('names the row even where history keeps nothing', async () => {
    const card = actionCard('team.invite', { does: 'Invite', input: 'none', writes: ['invites'] });
    const { session, fired } = team({}, [card]);
    const runtime = createActionRuntime({ session, history: { keep: 0 } });
    const invite = defineAction(card, { mutate: () => undefined, settle: { onReturn: () => ({ status: 'verified', evidence: 'sent' }) } });
    await connectAction(runtime, invite, { ...pressed, coverage: 'verifiable' }).invoke().whenInvoked;
    expect(runtime.transitions()).toHaveLength(0);
    expect(fired()).toHaveLength(1);
  });

  it('keeps the card’s word on who may press, whether or not the session enforces it', async () => {
    const card = actionCard('team.invite', { does: 'Invite', input: 'none', principalPolicy: { mayInvoke: ['human'] } });
    const { runtime, fired, agent } = team({}, [card]);
    const invite = defineAction(card, { mutate: () => undefined });
    connectAction(runtime, invite, pressed);
    expect(await agent('team.invite')).toMatchObject({
      ok: false, reason: 'PRINCIPAL_NOT_ALLOWED', required: ['human'], attempted: 'agent',
    });
    expect(fired()).toHaveLength(0);
  });

  it('the button goes away between the yes and the run: nothing runs, and the row says so', async () => {
    const { session, runtime } = team();
    let sent = 0;
    const connection = connectAction(runtime, inputless('team.invite', () => void (sent += 1)), pressed);
    const result = session.fire('team.invite', { source: 'agent' });
    connection.disconnect();
    if (!result.ok) throw new Error(result.reason);
    expect((await result.whenSettled).effectStatus).toBe('refused');
    expect(sent).toBe(0);
  });

  it('a validator that changes its mind between the two checks settles the agent’s row as refused', async () => {
    let checks = 0;
    const card = actionCard('team.filter', {
      does: 'Filter',
      input: { parse: (value: unknown) => { if ((checks += 1) > 1) throw new Error('unknown filter'); return value; } },
    });
    const { session, runtime } = team({}, [card]);
    const filter = defineAction(card, { mutate: (_input: string) => undefined });
    connectAction(runtime, filter, pressed);
    const result = session.fire('team.filter', { source: 'agent', payload: 'theirs' });
    if (!result.ok) throw new Error(result.reason);
    expect((await result.whenSettled).effectStatus).toBe('refused');
    expect(runtime.transitions()[0]?.invocationStatus).toBe('refused');
  });
});

describe('a button that presses another button', () => {
  it.each([['at once', false], ['after a wait', true]])(
    'a person’s press does not open its own action again by pressing a second button %s',
    async (_when, wait) => {
      const { runtime, fired, agent } = team();
      let sent = 0;
      const filter = connectAction(runtime, inputless('team.filter', () => undefined), pressed);
      const invite = connectAction(runtime, inputless('team.invite', async () => {
        sent += 1;
        if (wait) await tick();
        filter.invoke();
      }), pressed);
      await invite.invoke().whenInvoked;
      await tick();
      expect(fired().map((row) => [row.cause.affordanceId, row.attribution.principal])).toEqual([
        ['team.invite', 'user'],
        ['team.filter', 'user'],
      ]);
      expect([word(await agent('team.invite')), sent]).toEqual(['DUPLICATE_EXECUTION', 1]);
      // A press the person makes afterwards is theirs, and opens it as it always did.
      await filter.invoke().whenInvoked;
      expect(word(await agent('team.invite'))).toBe('RAN');
    },
  );

  it('one press that invites and then filters is one piece of work', async () => {
    const { runtime, agent } = team();
    let sent = 0;
    const invite = connectAction(runtime, inputless('team.invite', () => void (sent += 1)), pressed);
    const filter = connectAction(runtime, inputless('team.filter', () => undefined), pressed);
    const both = connectAction(runtime, inputless('team.sort', () => {
      invite.invoke();
      filter.invoke();
    }), pressed);
    await both.invoke().whenInvoked;
    await tick();
    expect([word(await agent('team.invite')), sent]).toEqual(['DUPLICATE_EXECUTION', 1]);
    await filter.invoke().whenInvoked;
    expect(word(await agent('team.invite'))).toBe('RAN');
  });

  it('calling a definition directly is the app’s own work: no session hears of it', async () => {
    const { runtime, fired, agent } = team();
    let sent = 0;
    const invite = inputless('team.invite', () => void (sent += 1));
    connectAction(runtime, invite, pressed);
    invite();
    await tick();
    expect(fired()).toEqual([]);
    expect([word(await agent('team.invite')), sent]).toEqual(['RAN', 2]);
  });

  it('the agent’s own act does not open itself again by pressing a person’s button after a wait', async () => {
    const { runtime, agent } = team();
    let sent = 0;
    const filter = connectAction(runtime, inputless('team.filter', () => undefined), pressed);
    connectAction(runtime, inputless('team.invite', async () => {
      sent += 1;
      await tick();
      filter.invoke();
    }), pressed);
    expect(word(await agent('team.invite'))).toBe('RAN');
    await tick();
    expect([word(await agent('team.invite')), sent]).toEqual(['DUPLICATE_EXECUTION', 1]);
  });

  it('a person’s press whose function sends the same button another input is two acts', async () => {
    const { runtime, fired, agent } = team();
    let nested = false;
    const live = connectAction(runtime, scalar<{ text: string }>('team.save-note', () => {
      if (nested) return;
      nested = true;
      filter.invoke(); // Another button in between does not make the running press forget its input.
      live.invoke({ text: 'first' }); // The same input is the same act, and gets no row of its own.
      live.invoke({ text: 'second' });
    }), pressed);
    const filter = connectAction(runtime, inputless('team.filter', () => undefined), pressed);
    await live.invoke({ text: 'first' }).whenInvoked;
    expect(fired().map((row) => row.cause.affordanceId)).toEqual(['team.save-note', 'team.filter', 'team.save-note']);
    expect(word(await agent('team.save-note', { payload: { text: 'second' } }))).toBe('DUPLICATE_EXECUTION');
  });
});

describe('several live copies: never lost, never guessed between', () => {
  it('the newest closes and the agent still has the older one', async () => {
    const { session, runtime, agent } = team();
    const ran: string[] = [];
    const filter = inputless('team.filter', () => void ran.push('ran'));
    connectAction(runtime, filter, pressed);
    connectAction(runtime, filter, pressed).disconnect();
    expect(session.available().edges.find((e) => e.affordanceId === 'team.filter')?.materialized).toBe(true);
    expect(word(await agent('team.filter'))).toBe('RAN');
    expect(ran).toHaveLength(1);
  });

  it('the last one closes and the agent is told nothing is there', async () => {
    const { runtime, agent } = team();
    connectAction(runtime, inputless('team.filter', () => undefined), pressed).disconnect();
    expect(word(await agent('team.filter'))).toBe('NOT_MATERIALIZED');
  });

  it('named copies are listed on the row and called by name', async () => {
    const { session, runtime, agent } = team();
    const filter = scalar<string>('team.filter-by', (which) => which);
    connectAction(runtime, filter, { ...pressed, instance: 'mine', input: () => 'mine' });
    connectAction(runtime, filter, { ...pressed, instance: 'late', input: () => 'late' });

    const row = session.available().edges.find((e) => e.affordanceId === 'team.filter-by');
    expect(row).toMatchObject({ instances: ['mine', 'late'], instancesTotal: 2, enumeration: 'mounted-window' });
    expect(await agent('team.filter-by')).toMatchObject({
      ok: false, reason: 'INSTANCE_REQUIRED', instances: ['mine', 'late'], instancesTotal: 2,
    });
    expect(await agent('team.filter-by', { instance: 'old' })).toMatchObject({
      ok: false, reason: 'INSTANCE_UNKNOWN', verdict: 'unsupported',
    });
    expect(await agent('team.filter-by', { instance: 'mine' })).toMatchObject({ ok: true, transition: { produced: 'mine' } });
  });

  it('unnamed copies that would do different work are refused, not picked', async () => {
    const { runtime, agent, fired } = team();
    const filter = scalar<string>('team.filter-by', (which) => which);
    connectAction(runtime, filter, { ...pressed, input: () => 'mine' });
    connectAction(runtime, filter, { ...pressed, input: () => 'late' });
    const refused = await agent('team.filter-by');
    expect(refused).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    expect(refused).toMatchObject({ issues: expect.stringContaining('2 live controls') });
    expect(JSON.stringify(refused)).not.toContain('late');
    expect(fired()).toHaveLength(0);
    // Sending the input of the one it means is not a guess.
    expect(await agent('team.filter-by', { payload: 'late' })).toMatchObject({ ok: true, transition: { produced: 'late' } });
  });

  it('unnamed copies that would send the same input are one control', async () => {
    const { runtime, agent } = team();
    const filter = scalar<{ by: string }>('team.filter-by', (which) => which.by);
    connectAction(runtime, filter, { ...pressed, input: () => ({ by: 'name' }) });
    connectAction(runtime, filter, { ...pressed, input: () => ({ by: 'name' }) });
    expect(await agent('team.filter-by')).toMatchObject({ ok: true, transition: { produced: 'name' } });
  });

  it('copies are one control only when that can be proved', async () => {
    const long = 'a note longer than a comparison reads. '.repeat(10);
    const cases: Array<[unknown, unknown, string]> = [
      [long, long, 'RAN'], // one value is itself, however long
      [new Date(1), new Date(2), 'PAYLOAD_INVALID'], // two that cannot be compared are not "the same"
    ];
    for (const [one, other, expected] of cases) {
      const { runtime, agent } = team();
      const filter = scalar<unknown>('team.filter-by', () => undefined);
      for (const input of [one, other]) connectAction(runtime, filter, { ...pressed, input: () => input });
      expect(word(await agent('team.filter-by'))).toBe(expected);
    }
  });

  it('a copy that cannot be read keeps the question open, even beside one that can', async () => {
    const { session, runtime, agent } = team();
    const filter = scalar<string>('team.filter-by', (which) => which);
    connectAction(runtime, filter, { ...pressed, input: () => { throw new Error('not ready'); } });
    connectAction(runtime, filter, { ...pressed, input: () => 'mine' });
    expect(word(await agent('team.filter-by'))).toBe('PAYLOAD_INVALID');
    expect(session.gaps().at(-1)).toMatchObject({ affordanceId: 'team.filter-by', rejectionReason: 'PAYLOAD_INVALID' });
    expect(await agent('team.filter-by', { payload: 'mine' })).toMatchObject({ ok: true, transition: { produced: 'mine' } });
  });

  it('a control that brings its own input refuses a different one', async () => {
    const { runtime, agent } = team();
    let ran = 0;
    connectAction(runtime, scalar<string>('team.filter-by', () => void (ran += 1)), { ...pressed, input: () => 'mine' });
    expect(await agent('team.filter-by', { payload: 'theirs' })).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    expect(ran).toBe(0);
  });

  it('a control that takes no input reads a blank as nothing, as the map’s own rule does', async () => {
    const { runtime, agent } = team();
    let ran = 0;
    connectAction(runtime, inputless('team.filter', (...sent: unknown[]) => void (ran += sent.length + 1)), pressed);
    for (const blank of ['', {}]) expect(word(await agent('team.filter', { payload: blank }))).toBe('RAN');
    expect(ran).toBe(2);
  });

  it('a control that takes no input refuses one', async () => {
    const { runtime, agent } = team();
    connectAction(runtime, inputless('team.filter', () => undefined), pressed);
    expect(await agent('team.filter', { payload: 'mine' })).toMatchObject({
      ok: false, reason: 'PAYLOAD_INVALID', issues: expect.stringContaining('takes no input'),
    });
  });

  it('a control whose own input cannot be read is refused, never run without it', async () => {
    const { runtime, agent } = team();
    let ran = 0;
    const heard: unknown[] = [];
    connectAction(runtime, scalar<string>('team.filter-by', () => void (ran += 1)), {
      ...pressed,
      input: () => { throw new Error('not ready'); },
      onInvocationError: (error) => void heard.push(error),
    });
    expect(await agent('team.filter-by')).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    expect(ran).toBe(0);
    expect(heard).toEqual([new Error('not ready')]);
  });

  it('runs the exact input it was allowed with, even if the control changes first', async () => {
    const { session, runtime } = team();
    let text = 'first';
    const ran: string[] = [];
    connectAction(runtime, scalar<string>('team.filter-by', (input) => void ran.push(input)), { ...pressed, input: () => text });
    const result = session.fire('team.filter-by', { source: 'agent' });
    text = 'second';
    if (!result.ok) throw new Error(result.reason);
    await result.whenSettled;
    expect(ran).toEqual(['first']);
  });

  it('a list row is called by its key, and runs that row', async () => {
    const { session, runtime, agent } = team();
    const remove = scalar<string>('team.rows.remove-by', (who) => who);
    const rows = ['ada', 'bo'].map((who) =>
      connectAction(runtime, remove, { ...pressed, node: 'team.rows', instance: who, input: () => who }),
    );
    expect(session.available().edges.find((e) => e.affordanceId === 'team.rows.remove-by')?.instances).toEqual(['ada', 'bo']);
    expect(word(await agent('team.rows.remove-by'))).toBe('INSTANCE_REQUIRED');
    expect(await agent('team.rows.remove-by', { instance: 'ada' })).toMatchObject({ ok: true, transition: { produced: 'ada' } });
    rows[0]!.disconnect();
    expect(session.available().edges.find((e) => e.affordanceId === 'team.rows.remove-by')?.instances).toEqual(['bo']);
  });

  it('a named copy beside an unnamed one is said out loud: nobody can call the unnamed one', () => {
    const { runtime, warnings } = team();
    const filter = inputless('team.filter', () => undefined);
    connectAction(runtime, filter, pressed);
    expect(warnings).toEqual([]);
    connectAction(runtime, filter, { ...pressed, instance: 'menu' });
    expect(warnings).toEqual([expect.stringContaining('no instance beside named ones')]);
  });

  it('a registered handler and a connected control cannot both own one action, in either order', () => {
    const first = team();
    first.session.registerActions('team' as never, { handlers: { filter: () => undefined } } as never);
    expect(() => connectAction(first.runtime, inputless('team.filter', () => undefined), pressed)).toThrow(/One action has one function/);
    const second = team();
    connectAction(second.runtime, inputless('team.filter', () => undefined), pressed);
    expect(() => second.session.registerActions('team' as never, { handlers: { filter: () => undefined } })).toThrow(/One action has one function/);
  });

  it('is called by the name the row shows, where the app’s own name needed cleaning', async () => {
    const { session, runtime, agent } = team();
    let on = true;
    const remove = scalar<string>('team.rows.remove-by', (who) => who);
    connectAction(runtime, remove, { ...pressed, node: 'team.rows', instance: 'a\nda', input: () => 'ada', enabled: () => on });
    const [shown] = session.available().edges.find((e) => e.affordanceId === 'team.rows.remove-by')?.instances ?? [];
    expect(shown).toBe('ada');
    expect(await agent('team.rows.remove-by', { instance: shown })).toMatchObject({ ok: true, transition: { produced: 'ada' } });
    on = false;
    expect(word(await agent('team.rows.remove-by', { instance: shown }))).toBe('TOOL_DISABLED');
  });

  it('a person’s press is filed whether or not its control has a name', async () => {
    const { runtime, fired } = team();
    const filter = inputless('team.filter', () => undefined);
    const unnamed = connectAction(runtime, filter, pressed);
    const menu = connectAction(runtime, filter, { ...pressed, instance: 'menu' });
    await unnamed.invoke().whenInvoked;
    await menu.invoke().whenInvoked;
    expect(fired().map((row) => row.instance)).toEqual([undefined, 'menu']);
  });

  it('when the last control is gone, the action can be given a handler again', async () => {
    const { session, runtime, agent } = team();
    connectAction(runtime, inputless('team.filter', () => undefined), pressed).disconnect();
    let ran = 0;
    session.registerActions('team' as never, { handlers: { filter: () => void (ran += 1) } } as never);
    expect([word(await agent('team.filter')), ran]).toEqual(['RAN', 1]);
  });

  it('the agent gets the button it asked for, beside another action’s button', async () => {
    const { runtime, agent } = team();
    const ran: string[] = [];
    for (const id of ['team.filter', 'team.sort', 'team.group'] as const) {
      connectAction(runtime, inputless(id, () => void ran.push(id)), pressed);
    }
    for (const id of ['team.filter', 'team.group', 'team.sort']) await agent(id);
    expect(ran).toEqual(['team.filter', 'team.group', 'team.sort']);
  });

  it('two different functions for one action are refused where the developer is looking', () => {
    const { session, runtime } = team();
    connectAction(runtime, inputless('team.filter', () => 'one'), pressed);
    const other = createActionRuntime({ session });
    expect(() => connectAction(other, inputless('team.filter', () => 'two'), pressed)).toThrow(/another definition/);
    expect(other.bindings()).toHaveLength(0);
  });
});

describe('on, off and busy come from the live controls', () => {
  it('one copy off: the agent gets the one that is on', async () => {
    const { runtime, agent } = team();
    const ran: string[] = [];
    const filter = inputless('team.filter', () => void ran.push('ran'));
    connectAction(runtime, filter, pressed);
    connectAction(runtime, filter, { ...pressed, enabled: () => false });
    expect(word(await agent('team.filter'))).toBe('RAN');
    expect(runtime.transitions()[0]?.ref.binding.bindingId).toBe(runtime.bindings()[0]?.ref.bindingId);
  });

  it('every copy off: the row says so and the call is refused', async () => {
    const { session, runtime, agent } = team();
    let on = false;
    const connection = connectAction(runtime, inputless('team.filter', () => undefined), { ...pressed, enabled: () => on });
    const row = () => session.available().edges.find((e) => e.affordanceId === 'team.filter');
    expect(row()?.enabled).toBe(false);
    expect(word(await agent('team.filter'))).toBe('TOOL_DISABLED');
    on = true;
    connection.touch();
    expect(row()).not.toHaveProperty('enabled');
    expect(word(await agent('team.filter'))).toBe('RAN');
  });

  it('asks the live control at the moment of the call, not the last published answer', async () => {
    const { runtime, agent } = team();
    let on = false;
    connectAction(runtime, inputless('team.filter', () => undefined), { ...pressed, enabled: () => on });
    on = true;
    expect(word(await agent('team.filter'))).toBe('RAN');
    on = false;
    expect(word(await agent('team.filter'))).toBe('TOOL_DISABLED');
    on = true;
    expect(word(await agent('team.filter'))).toBe('RAN');
  });

  it('a reader that throws is reported, and an unreadable control is not offered as on', async () => {
    const { runtime, agent } = team();
    const heard: string[] = [];
    connectAction(runtime, inputless('team.filter', () => undefined), {
      ...pressed,
      enabled: () => { throw new Error('enabled broke'); },
      busy: () => { throw new Error('busy broke'); },
      onInvocationError: (error) => void heard.push((error as Error).message),
    });
    expect(word(await agent('team.filter'))).toBe('TOOL_DISABLED');
    expect(new Set(heard)).toEqual(new Set(['enabled broke', 'busy broke']));
  });

  it('an on/off answer that is neither is reported, as the binding’s own door reports it', async () => {
    const { runtime, agent } = team();
    const heard: string[] = [];
    connectAction(runtime, inputless('team.filter', () => undefined), {
      ...pressed, enabled: (() => 'yes') as never, onInvocationError: (error) => void heard.push((error as Error).message),
    });
    expect(word(await agent('team.filter'))).toBe('TOOL_DISABLED');
    expect(heard[0]).toContain('expected boolean or undefined');
  });

  it('is offered while its host is attached, and not before or after', async () => {
    const { session, runtime, agent } = team();
    const connection = connectAction(runtime, inputless('team.filter', () => undefined), { ...pressed, coverage: 'semantic' });
    const live = () => session.available().edges.find((e) => e.affordanceId === 'team.filter')?.materialized === true;
    expect(live()).toBe(false);
    const host = connection.attach({ interactive: {}, coverage: 'executable' });
    expect(live()).toBe(true);
    host.detach();
    expect(word(await agent('team.filter'))).toBe('NOT_MATERIALIZED');
    expect(live()).toBe(false);
  });

  it('a busy label shows on the row and goes away', () => {
    const { session, runtime } = team();
    let label: string | undefined = 'Filtering…';
    const connection = connectAction(runtime, inputless('team.filter', () => undefined), { ...pressed, busy: () => label });
    const row = () => session.available().edges.find((e) => e.affordanceId === 'team.filter');
    expect(row()?.busy).toBe('Filtering…');
    label = undefined;
    connection.touch();
    connection.touch();
    expect(row()).not.toHaveProperty('busy');
  });

  it('a control only a listener can run is recorded for the person and closed to the agent', async () => {
    const { runtime, fired, agent } = team();
    const filter = defineAction(CARDS['team.filter'], { invocation: 'host', mutate: (_a: string, _b: string) => undefined });
    const connection = connectAction(runtime, filter, pressed);
    connection.invokeContinuation(() => undefined);
    await tick();
    expect(fired()).toHaveLength(1);
    expect(word(await agent('team.filter'))).toBe('NOT_MATERIALIZED');
  });
});

describe('input is never claimed or disclosed beyond what is known', () => {
  it('a listener whose input is unknown is still an act, and could be the same note', async () => {
    const { runtime, fired, agent } = team();
    const save = scalar<{ text: string }>('team.save-note', () => undefined);
    const connection = connectAction(runtime, save, pressed);
    connection.invokeContinuation(() => undefined);
    await tick();
    expect(fired()).toHaveLength(1);
    expect(fired()[0]?.payload).toBeUndefined();
    expect(word(await agent('team.save-note', { payload: { text: 'hello' } }))).toBe('DUPLICATE_EXECUTION');
  });

  it('a listener is not said to use the control’s own input, which may be a render behind it', async () => {
    const { runtime, agent } = team();
    let text = 'first';
    const save = scalar<{ text: string }>('team.save-note', () => undefined);
    const connection = connectAction(runtime, save, { ...pressed, input: () => ({ text }) });
    // The listener saved 'second'; the reader still answers 'first' at that moment.
    connection.invokeContinuation(() => undefined);
    text = 'second';
    expect(word(await agent('team.save-note'))).toBe('DUPLICATE_EXECUTION');
  });

  it('a schema that refuses a control’s own input does not quote it to the caller', async () => {
    const { runtime, agent } = team();
    connectAction(runtime, scalar<{ text: string }>('team.save-note', () => undefined), {
      ...pressed, input: () => ({ txet: 'private words' }) as never,
    });
    const refused = await agent('team.save-note');
    expect(refused).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID', issues: expect.stringContaining('brings its own input') });
    expect(JSON.stringify(refused)).not.toMatch(/txet|private/);
  });

  it('a control’s own input tells two notes apart without copying either into the record', async () => {
    const { runtime, fired, agent } = team();
    let text = 'first';
    const save = scalar<{ text: string }>('team.save-note', () => undefined);
    const connection = connectAction(runtime, save, { ...pressed, input: () => ({ text }) });
    await connection.invoke().whenInvoked;
    expect(word(await agent('team.save-note'))).toBe('DUPLICATE_EXECUTION');
    text = 'second';
    expect(word(await agent('team.save-note'))).toBe('RAN');
    expect(fired().map((row) => row.payload)).toEqual([undefined, undefined]);
  });

  it('input the agent sent is on its own row, as it always was', async () => {
    const { runtime, fired, agent } = team();
    connectAction(runtime, scalar<{ text: string }>('team.save-note', () => undefined), pressed);
    await agent('team.save-note', { payload: { text: 'hello' } });
    expect(fired()[0]?.payload).toEqual({ text: 'hello' });
  });

  it('a person approving an action sees its input: a control’s own input the agent did not send stays closed', async () => {
    const { session, runtime } = team({ requireHumanApproval: true });
    let ran = 0;
    connectAction(runtime, scalar<string>('team.archive-as', () => void (ran += 1)), { ...pressed, input: () => 'everything' });
    const { askId } = session.confirmAsk('team.archive-as', { source: 'agent', input: undefined });
    session.approveAsk(askId, { by: 'ada' });
    expect(session.fire('team.archive-as', { source: 'agent', askId })).toMatchObject({ ok: false, reason: 'APPROVAL_MISMATCH' });
    const seen = session.confirmAsk('team.archive-as', { source: 'agent', input: 'everything' });
    session.approveAsk(seen.askId, { by: 'ada' });
    const result = session.fire('team.archive-as', { source: 'agent', askId: seen.askId, payload: 'everything' });
    expect(word(result)).toBe('RAN');
    await tick();
    expect(ran).toBe(1);
  });
});

describe('a person’s yes is about the input that runs', () => {
  it.each([[undefined], [{}], ['']])('a button that takes no input runs after the yes when the agent sent %j', async (input) => {
    const { session, runtime } = team({ requireHumanApproval: true });
    let ran = 0;
    connectAction(runtime, inputless('team.archive', () => void (ran += 1)), pressed);
    const port = serveToAgent(session);
    const call = { action: 'team.archive', ...(input === undefined ? {} : { input }) };
    const asked = port.call('team.do_action', call) as { judgment?: string; askId: string };
    expect(asked.judgment).toBe('needs-confirm');
    session.approveAsk(asked.askId, { by: 'ada' });
    expect(port.call('team.do_action', { ...call, confirm: true })).toMatchObject({ ok: true });
    await tick();
    expect(ran).toBe(1);
    // One yes, one run.
    expect(port.call('team.do_action', { ...call, confirm: true })).not.toMatchObject({ ok: true });
    await tick();
    expect(ran).toBe(1);
  });

  it('a button called by its name takes no input either', async () => {
    const { runtime, agent } = team();
    let sorted = 0;
    connectAction(runtime, inputless('team.sort', () => void (sorted += 1)), { ...pressed, instance: 'toolbar' });
    expect(word(await agent('team.sort', { instance: 'toolbar', payload: 'top' }))).toBe('PAYLOAD_INVALID');
    expect(word(await agent('team.sort', { instance: 'toolbar' }))).toBe('RAN');
    expect(sorted).toBe(1);
  });
});

describe('a button inside something that is closed', () => {
  it('counts as on screen until the app says the part is hidden', async () => {
    const { session, runtime, fired, agent } = team();
    const invite = connectAction(runtime, inputless('team.invite', () => undefined), pressed);
    connectAction(runtime, inputless('team.dialog.close', () => undefined), { ...pressed, node: 'team.dialog' });
    await invite.invoke().whenInvoked;
    expect([fired().length, session.gaps().at(-1)?.rejectionReason]).toEqual([0, 'BLOCKED_BY_OVERLAY']);
    session.setVisible('team.dialog' as never, false);
    await invite.invoke().whenInvoked;
    expect(fired()).toHaveLength(1);
    expect(word(await agent('team.invite'))).toBe('DUPLICATE_EXECUTION');
  });
});

describe('names match exactly, and a mistake is refused at connect', () => {
  const nothing = () => undefined;
  it.each([
    ['an action the map does not have', 'team.invit', { node: 'team' }, /no action 'team\.invit'/],
    ['another card under the same name', 'team.invite', { node: 'team' }, /another card named 'team\.invite'/],
    ['a place the map does not have', 'team.invite', { node: 'tem' }, /unknown node 'tem'/],
    ['a place that does not offer it', 'team.invite', { node: 'settings' }, /'settings' does not offer/],
    ['a list row without its key', 'team.rows.remove', { node: 'team.rows' }, /needs an instance/],
  ])('%s', (name, id, where, says) => {
    const { session, runtime } = team();
    const listed = (CARDS as Record<string, ActionCard<string, 'none'>>)[id];
    const card = listed === undefined || name.startsWith('another card') ? actionCard(id, { does: id, input: 'none' }) : listed;
    expect(() => connectAction(runtime, defineAction(card, { mutate: nothing }), { ...pressed, ...where })).toThrow(says);
    expect(runtime.bindings()).toHaveLength(0);
    expect(session.available().edges.some((edge) => edge.materialized)).toBe(false);
  });

  it('refuses something that is not a session', () => {
    expect(() => createActionRuntime({ session: {} as never })).toThrow(/createSession/);
  });
});

describe('one act, one row — with the page watcher running', () => {
  const sendCard = actionCard('inbox.send', { does: 'Send', input: 'none', concurrency: { mode: 'once' } });
  /** The desk's page, with its Send button described on a card. */
  const deskOnCards = () =>
    buildNavigationGraph('desk', { pages: { inbox: { cards: [sendCard] } } }).createSession({ node: 'inbox', onWarn: () => undefined });

  it('the watcher stands down for a joined button, and the join writes the row', async () => {
    const { surface } = mountDesk();
    const session = deskOnCards();
    const button = el('button', { text: 'Send' });
    surface.mount(button);
    const watch = watchPage(session, { root: surface });
    const runtime = createActionRuntime({ session });
    const connection = connectAction(
      runtime,
      defineAction(sendCard, { mutate: () => undefined }),
      { node: 'inbox', coverage: 'executable', invokedBy: 'user' },
    );
    watch.projectBinding({ binding: connection.binding, element: button });
    button.addEventListener('click', () => void connection.invoke());

    humanClick(button);
    await settle();

    const rows = session.transitions().filter((row) => row.cause.affordanceId === desk.send);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.attribution.basis).toBe('direct-call');
    watch.stop();
  });

  it('a button the watcher was not told about still writes one row', async () => {
    const { surface } = mountDesk();
    const session = deskOnCards();
    const button = el('button', { text: 'Send' });
    surface.mount(button);
    const watch = watchPage(session, { root: surface });
    const send = defineAction(sendCard, { mutate: () => undefined });
    const connection = connectAction(createActionRuntime({ session }), send, { ...pressed, node: 'inbox' });
    button.addEventListener('click', () => void connection.invoke());
    humanClick(button);
    await settle();
    expect(session.transitions().filter((row) => row.cause.affordanceId === 'inbox.send')).toHaveLength(1);
    expect(word(session.fire('inbox.send', { source: 'agent' }))).toBe('DUPLICATE_EXECUTION');
    watch.stop();
  });
});

describe('through the agent’s own tools', () => {
  it('whats_here shows the names, and do_action takes one', async () => {
    const { session, runtime } = team();
    const filter = scalar<string>('team.filter-by', (which) => which);
    connectAction(runtime, filter, { ...pressed, instance: 'mine', input: () => 'mine' });
    connectAction(runtime, filter, { ...pressed, instance: 'late', input: () => 'late' });
    const port = serveToAgent(session);
    expect(JSON.stringify(port.call('team.whats_here', {}))).toContain('"instances":["mine","late"]');
    const done = port.call('team.do_action', { action: 'team.filter-by', instance: 'late' });
    expect(done).toMatchObject({ ok: true });
    await tick();
    expect(runtime.transitions().map((row) => row.ref.binding.instance)).toEqual(['late']);
  });
});

describe('without the option nothing changes', () => {
  it('a runtime of its own writes nothing in any session, takes any name, and serves the agent port', async () => {
    const { session, fired } = team();
    const warn = vi.fn();
    const runtime = createActionRuntime();
    const invite = defineAction(actionCard('any-name', { does: 'Anything', input: 'none' }), { mutate: () => 1 });
    const connection = connectAction(runtime, invite, { ...pressed, node: 'anywhere' });
    await connection.invoke().whenInvoked;
    const port = runtime.forPrincipal('agent');
    await port.invoke(port.offers(invite)[0]!).whenInvoked;
    expect(runtime.transitions()).toHaveLength(2);
    expect(runtime.transitions()[0]).not.toHaveProperty('sessionTransitionId');
    expect(fired()).toHaveLength(0);
    expect(session.available().edges.some((edge) => edge.materialized)).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });
});
