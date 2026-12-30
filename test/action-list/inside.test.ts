/** What the rest of this library can see of a session, and nobody else. Each window says what `fire()` would say. */
import { expect, it, vi } from 'vitest';
import { InteractionSession, Session, contextful, defineJourneyMap } from '../../src/index.js';
import { insideOf, viaList } from '../../src/traverse/inside.js';
import { agentPress } from '../agent-press.js';

const map = defineJourneyMap('desk', {
  actions: { logout: { does: 'Leave', on: ['desk'] } },
  pages: {
    desk: {
      actions: {
        open: { does: 'Open', confirm: true },
        pay: { does: 'Pay', enabledWhen: { order: { ne: '' } }, principalPolicy: { requiresHumanApproval: true } },
        sign: { does: 'Sign', principalPolicy: { mayInvoke: ['human'] } },
      },
      areas: { row: { repeats: true, actions: { refund: { does: 'Refund' } } } },
      modals: { pop: { actions: { yes: { does: 'Yes' } } } },
    },
  },
} as never);
const later = () => new Promise<void>((resolve) => setImmediate(resolve));
function open(options: object = {}) {
  const session = map.createSession({ node: 'desk', state: { order: '', card: '4111' }, onWarn: vi.fn(), ...options } as never) as InteractionSession;
  return { session, inside: insideOf(session) };
}
const reasonOf = (answer: object) => (answer as { reason?: string }).reason;

it('the state as the log would write it, and as a copy', () => {
  const { session, inside } = open({ redactedKeys: ['card'] });
  const state = inside.state();
  expect(state).toEqual({ order: '', card: 'REDACTED' });
  state['order'] = 'mine';
  expect(session.state()).toMatchObject({ order: '', card: '4111' });
});

it('an input as a row writes it', () => {
  const { inside } = open({ redactedFields: { payload: ['card'] } });
  expect(inside.covered({ card: '4111', id: 'A' })).toEqual({ card: '[REDACTED]', id: 'A' });
});

it('the rows and the commits, and how a press came to rest', async () => {
  const { session, inside } = open();
  session.registerActions('desk', { handlers: { open: () => session.updateState({ order: 'A' }) } } as never);
  session.fire('desk.open', { source: 'user' });
  const { id } = inside.rows().at(-1)!;
  expect([inside.atRest(id), inside.commitCount()]).toEqual([undefined, inside.commits().length]);
  await later();
  expect(inside.atRest(id)?.effectStatus).toBe('performed');
  expect(inside.atRest('nobody#9')).toBeUndefined();
});

it('whether the function of a press is still at work, however it ends and whoever has called it', async () => {
  const { session, inside } = open();
  let end = (_how: () => unknown): void => {};
  const slow = contextful(() => new Promise((resolve) => (end = (how) => resolve(Promise.resolve().then(how)))));
  session.registerActions('desk', { handlers: { open: slow } } as never);
  await later();
  const byTheSession = () => void session.fire('desk.open', { source: 'user' });
  const byTheApp = () => void slow().catch(() => {});
  const no = () => { throw new Error('no'); }; // prettier-ignore
  for (const press of [byTheSession, byTheApp])
    for (const how of [() => 'yes', () => ({ ok: false }), () => ({ ok: 'unknown' }), no]) {
      press();
      await later();
      const { id } = inside.rows().at(-1)!;
      expect(inside.isRunning(id)).toBe(true);
      end(how);
      await later();
      expect(inside.isRunning(id)).toBe(false);
    }
  session.fire('desk.open', { source: 'user', invoke: false }); // somebody else runs it, so nobody here can say
  expect(inside.isRunning(inside.rows().at(-1)!.id)).toBe(false);
});

it('which actions belong to rows, also those of a part that was mounted', async () => {
  const { session, inside } = open();
  session.registerActions('desk.row', { instance: 'A', actions: { print: { does: 'Print' } } } as never);
  session.registerActions('desk', { actions: { more: { does: 'More' } } } as never);
  expect(['desk.row.refund', 'desk.row.print', 'desk.open', 'desk.more', 'logout'].map((id) => inside.hasRows(id))).toEqual([true, true, false, false, false]);
});

it('a session without a tree has neither rows nor pop-ups nor anything in front of an action', () => {
  const inside = insideOf(new Session(map.spec, { node: 'desk', state: {} }));
  expect([inside.hasRows('desk.row.refund'), inside.popUps(), inside.heldByTree('desk.pop.yes')]).toEqual([false, [], undefined]);
});

it('says nothing to a press of what is not there, as the list takes it out', () => {
  expect(open().inside.refusalOf('no.such', 'agent', {})).toBeUndefined();
});

it('what the tree says against it', () => {
  const { session, inside } = open();
  expect(inside.heldByTree('desk.pop.yes')).toMatchObject({ reason: reasonOf(agentPress(session, 'desk.pop.yes')) });
  expect([inside.heldByTree('desk.open'), inside.heldByTree('no.such')]).toEqual([undefined, undefined]);
  session.registerActions('desk.pop', { visible: true } as never);
  expect(inside.heldByTree('desk.open')).toMatchObject({ reason: 'BLOCKED_BY_OVERLAY' });
});

it('that a button is off, with the condition that does not hold where the app has named one', () => {
  const { session, inside } = open();
  const part = session.registerActions('desk', { handlers: { open: () => {}, pay: () => {} } } as never);
  expect(inside.isOff('desk.pay', 'agent')).toEqual({ reason: 'TOOL_DISABLED', evidence: [expect.objectContaining({ key: 'order' })] });
  expect(inside.isOff('desk.open', 'agent')).toBeUndefined();
  part.setEnabled('open' as never, false);
  expect(inside.isOff('desk.open', 'agent')).toEqual({ reason: 'TOOL_DISABLED' });
});

it('a button that is off comes with the reason that the app has for it', () => {
  const { session, inside } = open();
  const wait = { says: 'The order is being saved', clearedBy: 'app' };
  let blockedBecause: unknown = wait;
  const print = { does: 'Print', blockedBecause: () => blockedBecause, handler: () => undefined };
  session.registerActions('desk', { actions: { print } } as never).setEnabled('print' as never, false);
  const off = () => inside.isOff('desk.print', 'agent');
  expect(off()).toEqual({ reason: 'TOOL_DISABLED', blockedBecause: wait });
  blockedBecause = 'no reason at all';
  expect(off()).toEqual({ reason: 'TOOL_DISABLED' });
});

it('whom the session lets in, and what waits for a yes', () => {
  const [open_, enforced] = [open().inside, open({ enforcePrincipalPolicy: true }).inside];
  expect([open_.closedTo('desk.sign', 'agent'), enforced.closedTo('desk.sign', 'user'), enforced.closedTo('no.such', 'agent')]).toEqual([undefined, undefined, undefined]);
  expect(enforced.closedTo('desk.sign', 'agent')).toEqual({ ok: false, reason: 'PRINCIPAL_NOT_ALLOWED', affordanceId: 'desk.sign', required: ['human'], attempted: 'agent' });
  expect(['desk.open', 'desk.pay', 'desk.sign', 'no.such'].map((id) => open_.wantsYes(id))).toEqual([true, true, false, false]);
});

it('a part whose policy cannot be read wants a yes, as nobody knows what it says', () => {
  const { session, inside } = open();
  expect(inside.wantsYes('desk.pop.yes')).toBe(false);
  const yes = { does: 'Yes', principalPolicy: { requiresHumanApproval: 'of course' }, handler: () => undefined };
  session.registerActions('desk.pop', { actions: { yes } } as never);
  expect(inside.wantsYes('desk.pop.yes')).toBe(true);
});

it('goes by the strictest of all parts that have brought the action, for as long as they are there', () => {
  const { session, inside } = open({ enforcePrincipalPolicy: true });
  const part = (more: object) => session.registerActions('desk.pop', { actions: { yes: { does: 'Yes', handler: () => undefined, ...more } } } as never);
  const strict = part({ confirm: true, principalPolicy: { mayInvoke: ['human'] } });
  part({ confirm: false, principalPolicy: { mayInvoke: ['human', 'agent'] } });
  expect([inside.wantsYes('desk.pop.yes'), inside.closedTo('desk.pop.yes', 'agent')?.reason]).toEqual([true, 'PRINCIPAL_NOT_ALLOWED']);
  expect(inside.policyOf('desk.pop.yes')?.mayInvoke).not.toContain('agent');
  strict.unregister();
  expect([inside.wantsYes('desk.pop.yes'), inside.closedTo('desk.pop.yes', 'agent')?.reason]).toEqual([false, undefined]);
  expect(inside.policyOf('desk.pop.yes')?.mayInvoke).toContain('agent');
  expect(inside.policyOf('no.such')).toBeUndefined();
});

it('an input as its function would get it, and nothing where it does not fit or cannot be copied', () => {
  const { session, inside } = open();
  const input = { parse: (form: { id?: string; at?: string }) => { if (form.id === undefined) throw new Error('id'); form.at = 'noon'; } }; // prettier-ignore
  session.registerActions('desk', { actions: { call: { does: 'Call', input } } } as never);
  const given = { id: 'A' };
  expect(inside.tidied('desk.call', given)).toEqual({ payload: { id: 'A', at: 'noon' } });
  expect(given).toEqual({ id: 'A' });
  expect([inside.tidied('desk.call', {}), inside.tidied('desk.call', { id: 'A', run: () => {} })]).toEqual([undefined, undefined]);
  expect(inside.tidied('desk.open', { run: () => {} })).toBeUndefined();
  expect([inside.tidied('desk.open', undefined), inside.tidied('no.such', 5)]).toEqual([{ payload: undefined }, { payload: 5 }]);
});

it('shows the checker nothing that it could not copy, and takes nothing back that cannot be copied', () => {
  const { session, inside } = open();
  const seen: object[] = [];
  const input = { parse: (form: object) => void seen.push(Object.assign(form, { run: () => {} })) };
  session.registerActions('desk', { actions: { call: { does: 'Call', input } } } as never);
  expect([inside.tidied('desk.call', { id: 'A' }), seen.length]).toEqual([undefined, 1]);
  expect([inside.tidied('desk.call', { run: () => {} }), seen.length]).toEqual([undefined, 1]);
});

it('whether something would run for an agent', () => {
  const { session, inside } = open();
  expect(inside.couldRun('desk.open')).toBe(false);
  expect(open({ allowUnmaterializedFires: true }).inside.couldRun('desk.open')).toBe(true);
  session.registerActions('desk', { handlers: { open: () => {} } } as never);
  expect(inside.couldRun('desk.open')).toBe(true);
});

it('an app has no way to say that a list brings the press', () => {
  expect(viaList({ source: 'agent', isApproved: true, viaList: {} } as never)).toBeUndefined();
});

it('at work from its first part on, and one that throws frees nobody else', async () => {
  const { session, inside } = open();
  const ends: ((how: Promise<void>) => void)[] = [];
  const seen: boolean[] = [];
  const slow = contextful(() => {
    seen.push(inside.isRunning(inside.rows().at(-1)!.id));
    return new Promise<void>((resolve) => ends.push(resolve));
  });
  session.registerActions('desk', { handlers: { open: slow } } as never);
  await later();
  for (let i = 0; i < 2; i++) slow().catch(() => {});
  expect(seen).toEqual([true, true]);
  ends[0](Promise.reject(new Error('no')));
  await later();
  expect(inside.rows().slice(-2).map(({ id }) => inside.isRunning(id))).toEqual([false, true]);
});
