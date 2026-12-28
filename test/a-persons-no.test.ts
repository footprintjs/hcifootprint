/** What a person has said no to, no agent does: also where the action does not ask for a yes, or no longer. */
import { describe, expect, it } from 'vitest';
import { defineJourneyMap, serveToAgent } from '../src/index.js';
import type { SessionOptions } from '../src/index.js';

const later = () => new Promise((resolve) => setImmediate(resolve));
const BY = { by: 'Dana' };
const NOTE = 'desk.row.note';

/** A list whose rows bring their own action. `press` says what the session answers and what ran. */
function page(options: Partial<SessionOptions> = { requireHumanApproval: {} }) {
  const row = { repeats: true, instances: () => ['A', 'B'] };
  const told: string[] = [];
  const session = defineJourneyMap('shop', {
    pages: { desk: { actions: { save: { does: 'Saves' } }, areas: { row } } },
  }).createSession({ node: 'desk', state: {}, onWarn: (message) => void told.push(message), ...options });
  let ran: string[] = [];
  const said = async (answer: { ok: boolean; reason?: string }) => {
    await later();
    const did = ran.join() || 'nothing';
    ran = [];
    return `${answer.ok ? 'ok' : answer.reason}, ran ${did}`;
  };
  session.registerActions('desk', { handlers: { save: () => void ran.push('save') } });
  return {
    session,
    said,
    told,
    show: (instance: string, more = {}) =>
      session.registerActions('desk.row', { instance, actions: { note: { does: 'Notes', ...more, handler: () => void ran.push(instance) } } } as never),
    press: (action: string, more: object) => said(session.fire(action, { source: 'agent', ...more } as never) as never),
    ask: (action: string, more: object = {}) => (session.confirmAsk(action, more as never) as { askId: string }).askId,
  };
}

describe("a person's no", () => {
  it('holds for an action that never asks', async () => {
    const { session, press, ask } = page();
    expect(await press('desk.save', {})).toBe('ok, ran save');
    const askId = ask('desk.save');
    session.declineAsk(askId, BY);
    expect(await press('desk.save', {})).toBe('APPROVAL_DECLINED, ran nothing');
    expect(session.confirms().at(-1)).toMatchObject({ kind: 'refused', affordanceId: 'desk.save', askId });
    expect(session.gaps().at(-1)).toMatchObject({ kind: 'fire-rejected' });
  });

  it('holds when the row that asked for a yes has left', async () => {
    const { session, show, press, ask } = page();
    const asks = show('A', { confirm: true });
    show('B');
    session.declineAsk(ask(NOTE, { instance: 'B' }), BY);
    asks.unregister();
    expect(await press(NOTE, { instance: 'B' })).toBe('APPROVAL_DECLINED, ran nothing');
  });

  it('is about that row and that input, and nothing else', async () => {
    const { session, show, press, ask } = page();
    for (const instance of ['A', 'B']) show(instance);
    session.declineAsk(ask(NOTE, { instance: 'A', input: { text: 'one' } }), BY);
    expect(await press(NOTE, { instance: 'A', payload: { text: 'one' } })).toBe('APPROVAL_DECLINED, ran nothing');
    expect(await press(NOTE, { instance: 'A', payload: { text: 'two' } })).toBe('ok, ran A');
    expect(await press(NOTE, { instance: 'A' })).toBe('ok, ran A');
    expect(await press(NOTE, { instance: 'B', payload: { text: 'one' } })).toBe('ok, ran B');
  });

  it.each([[undefined, {}], [undefined, ''], [undefined, null], [{}, undefined], ['', {}], [null, undefined]])('to an empty input (%j) is about each way to send nothing (%j)', async (input, payload) => {
    const { session, press, ask } = page();
    session.declineAsk(ask('desk.save', { input }), BY);
    expect(await press('desk.save', { payload })).toBe('APPROVAL_DECLINED, ran nothing');
    expect(await press('desk.save', { payload: { text: '' } })).toBe('ok, ran save');
  });

  it('stays when the person is asked about another input, and says yes to that', async () => {
    const { session, press, ask } = page();
    session.declineAsk(ask('desk.save', { input: { text: 'one' } }), BY);
    const isHeld = () => press('desk.save', { payload: { text: 'one' } });
    for (const other of ['two', 'a long letter '.repeat(20), new Date()]) {
      const card = ask('desk.save', { input: { text: other } });
      expect(await isHeld()).toBe('APPROVAL_DECLINED, ran nothing');
      session.approveAsk(card, BY);
      expect(await isHeld()).toBe('APPROVAL_DECLINED, ran nothing');
    }
  });

  it('counts for an input with a part that nobody can read', async () => {
    const { session, press, ask } = page();
    session.declineAsk(ask('desk.save', { input: { text: 'one' } }), BY);
    const payload = { get text() { throw new Error('gone'); } };
    expect(await press('desk.save', { payload })).toBe('APPROVAL_DECLINED, ran nothing');
  });

  it.each([[undefined, 'x'], ['x', undefined], ['x', 'y']])('holds for a button without rows, whatever row an agent makes up (asked with %s, pressed with %s)', async (asked, pressed) => {
    const { session, press, ask } = page();
    const input = { to: 'Rome' };
    session.declineAsk(ask('desk.save', { input, instance: asked }), BY);
    expect(await press('desk.save', { payload: input, instance: pressed })).toBe('APPROVAL_DECLINED, ran nothing');
    expect(await press('desk.save', { payload: { to: 'Oslo' }, instance: pressed })).toBe('ok, ran save');
    expect(await press('desk.save', { payload: input, instance: pressed, source: 'user' })).toBe('ok, ran save');
  });

  it('is compared with what runs, and not with what the agent held a moment before', async () => {
    const { session, press, ask } = page();
    const got: unknown[] = [];
    session.registerActions('desk', { handlers: { save: (input) => void got.push(input) } });
    session.declineAsk(ask('desk.save', { input: { to: 'Rome' } }), BY);
    const payload = { to: 'Oslo' };
    const answer = press('desk.save', { payload });
    payload.to = 'Rome';
    const row = session.transitions().find(({ cause }) => cause.kind === 'fired');
    expect([await answer, got, row?.payload]).toEqual(['ok, ran nothing', [{ to: 'Oslo' }], { to: 'Oslo' }]);
  });

  it('counts for an input that nobody can copy. Where nobody has said no, it goes on as it is', async () => {
    const { session, press, ask } = page();
    const got: unknown[] = [];
    session.registerActions('desk', { handlers: { save: (input) => void got.push(input) } });
    const payload = new Proxy({ to: 'Oslo' }, {});
    expect(await press('desk.save', { payload })).toBe('ok, ran nothing');
    expect(got[0]).toBe(payload);
    session.declineAsk(ask('desk.save', { input: { to: 'Rome' } }), BY);
    expect(await press('desk.save', { payload })).toBe('APPROVAL_DECLINED, ran nothing');
  });

  it('counts again when the person takes back a later yes', async () => {
    const { session, press, ask } = page();
    session.declineAsk(ask('desk.save'), BY);
    const yes = ask('desk.save');
    session.approveAsk(yes, BY);
    session.revokeAsk(yes, BY);
    expect(await press('desk.save', {})).toBe('APPROVAL_DECLINED, ran nothing');
  });

  it('ends with a later yes of the person', async () => {
    const { session, press, ask } = page();
    session.declineAsk(ask('desk.save'), BY);
    session.approveAsk(ask('desk.save'), BY);
    expect(await press('desk.save', {})).toBe('ok, ran save');
  });

  it('that only an agent reports is no answer', async () => {
    const { session, press, ask } = page();
    ask('desk.save');
    session.declineConfirm('desk.save');
    expect(await press('desk.save', {})).toBe('ok, ran save');
  });

  it('holds back no person, no record of what has run already, and nobody where the app requires no yes', async () => {
    const { session, press, ask } = page();
    session.declineAsk(ask('desk.save'), BY);
    expect(await press('desk.save', { source: 'user' })).toBe('ok, ran save');
    expect(await press('desk.save', { invoke: false })).toBe('ok, ran nothing');
    const free = page({});
    free.session.declineAsk(free.ask('desk.save'), BY);
    expect(await free.press('desk.save', {})).toBe('ok, ran save');
  });

  it('reaches the agent at its port, in the words it knows', async () => {
    const { session, said, ask, told } = page();
    session.declineAsk(ask('desk.save'), BY);
    const heard = serveToAgent(session).call('shop.do_action', { action: 'desk.save' }) as { ok: boolean; reason?: string; why?: string };
    expect(await said(heard)).toBe('APPROVAL_DECLINED, ran nothing');
    expect(heard.why).toMatch(/declined|said no/i);
    expect(told.join('\n')).toContain('A person has said no to this');
  });
});
