/**
 * AN AGENT PRESSES THROUGH A LIST, and no other way. The list knows what the agent has seen, judges what it hands over,
 * and asks a person where the app wants a yes. So a press that says `source: 'agent'`, and that no list brings, runs
 * nothing of the app.
 *
 * What is open on purpose stands here too, so that it can neither grow nor go away unseen: what an agent has already done
 * is written down, and a press that does not say whose it is runs, as it can be the click of a person.
 */
import { createActions, createTrail } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { joinActionList } from '../src/action-list/index.js';
import { Session, buildNavigationGraph } from '../src/index.js';
import type { FireOptions, SessionOptions } from '../src/index.js';
import { agentPress } from './agent-press.js';

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

const text = { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] };
const EVERYBODY = ['human', 'agent', 'system'] as const;
const map = buildNavigationGraph('desk', {
  pages: {
    desk: {
      actions: {
        ping: { does: 'Ping', input: 'none' },
        note: { does: 'Write a note', input: text },
        pay: { does: 'Pay', confirm: true },
        print: { does: 'Print the note', enabledWhen: { hasPaper: { eq: true } } },
        lock: { does: 'Lock the desk', principalPolicy: { mayInvoke: [...EVERYBODY] } },
      },
      modals: { help: { does: 'How it works', actions: { close: { does: 'Close it' } } } },
    },
  },
});
const HANDLED = ['desk.ping', 'desk.note', 'desk.pay', 'desk.print', 'desk.lock', 'desk.help.close'];

type Opened = (options: SessionOptions) => Session;
const SESSIONS: [string, Opened][] = [
  ['the plain session', (options) => new Session(map.spec, options)],
  ['the session with the tree', (options) => map.createSession(options as never)],
];

function open(make: Opened) {
  const ran: [string, unknown][] = [];
  const warned: string[] = [];
  const session = make({
    node: 'desk',
    state: { hasPaper: false },
    enforcePrincipalPolicy: true,
    onWarn: (said) => void warned.push(said),
  });
  const handlers = Object.fromEntries(HANDLED.map((id) => [id, (input: unknown) => void ran.push([id, input])]));
  session.registerHandlers({ group: 'desk', handlers });
  /** The presses on the record, and who made them. */
  const pressed = () => session.transitions().flatMap(({ cause }) => (cause.kind === 'fired' ? [[cause.affordanceId, cause.principal]] : []));
  return { session, ran, warned, pressed };
}

const PAST_THE_LIST: [what: string, id: string, press: object][] = [
  ['an action that needs no yes', 'desk.ping', {}],
  ['an action that needs one', 'desk.pay', {}],
  ['an input that fits', 'desk.note', { payload: { text: 'Call Ann' } }],
  ['an input that does not fit', 'desk.note', { payload: { text: 5 } }],
  ['an input for an action that takes none', 'desk.ping', { payload: { text: 'Call Ann' } }],
  ['an action that is off', 'desk.print', {}],
  ['an action that is not there', 'desk.fly', {}],
  ['`invoke: true`', 'desk.ping', { invoke: true }],
];

describe.each(SESSIONS)('%s', (_name, make) => {
  it.each(PAST_THE_LIST)('runs nothing for an agent that presses past the list: %s', async (_what, id, press) => {
    const { session, ran, pressed } = open(make);
    const refused = session.fire(id, { ...press, source: 'agent' } as never);
    expect(refused).toEqual({ ok: false, reason: 'LIST_REQUIRED', affordanceId: id });
    await tick();
    expect([ran, pressed()]).toEqual([[], []]);
    expect(session.gaps()).toMatchObject([
      { kind: 'fire-rejected', affordanceId: id, rejectionReason: 'LIST_REQUIRED', principal: 'agent' },
    ]);
  });

  it('tells the app once, and says what to do', () => {
    const { session, warned } = open(make);
    for (const id of ['desk.ping', 'desk.pay', 'desk.ping']) session.fire(id, { source: 'agent' } as never);
    expect(warned).toEqual([
      `hcifootprint: fire('desk.ping') was refused, because an agent presses through an action list (joinActionList). ` +
        `What an agent has already done is reported with invoke: false.`,
    ]);
  });

  it('writes down what an agent has already done, and does not do it again', async () => {
    const { session, ran, warned, pressed } = open(make);
    for (const id of ['desk.ping', 'desk.pay']) expect(session.fire(id, { source: 'agent', invoke: false }).ok).toBe(true);
    await tick();
    expect(pressed()).toEqual([['desk.ping', 'agent'], ['desk.pay', 'agent']]);
    expect([ran, session.gaps(), warned]).toEqual([[], [], []]);
  });

  it('runs the press that a list brings', async () => {
    const { session, ran, warned, pressed } = open(make);
    expect(agentPress(session, 'desk.note', { payload: { text: 'Call Ann' } }).ok).toBe(true);
    await tick();
    expect([ran, pressed(), warned]).toEqual([[['desk.note', { text: 'Call Ann' }]], [['desk.note', 'agent']], []]);
  });

  it.each([
    ['without a word', undefined],
    ['with an input only', { payload: '' }],
    ["with source: 'unknown'", { source: 'unknown' }],
  ])('runs a press that does not say whose it is, and holds it to all that an agent is held to: %s', async (_how, press) => {
    const { session, ran, pressed } = open(make);
    const fire = (id: string) => session.fire(id, press as FireOptions);
    expect(fire('desk.ping').ok).toBe(true);
    expect(fire('desk.pay')).toMatchObject({ ok: false, reason: 'APPROVAL_REQUIRED' });
    expect(fire('desk.lock')).toMatchObject({ ok: false, reason: 'PRINCIPAL_NOT_ALLOWED', required: EVERYBODY, attempted: 'unknown' });
    await tick();
    expect([ran, pressed()]).toEqual([[['desk.ping', undefined]], [['desk.ping', 'unknown']]]);
    expect(session.gaps().map(({ principal }) => principal)).toEqual(['unknown', 'unknown']);
  });
});

describe('the session with the tree', () => {
  const [, [, make]] = SESSIONS;

  it('can say first what stands in front of the action, and runs nothing then either', async () => {
    const { session, ran } = open(make);
    for (const id of ['desk.help.close', 'desk.ping']) {
      expect(session.fire(id, { source: 'agent' } as never)).toMatchObject({ ok: false });
    }
    await tick();
    expect(ran).toEqual([]);
  });

  it('runs what an agent asks for on the real list', async () => {
    const { session, ran, warned, pressed } = open(make);
    const list = createActions(createTrail());
    joinActionList(session as never, list);
    const agent = list.agent();
    agent.look();
    expect(await agent.ask('desk.ping')).toMatchObject({ ended: 'done' });
    expect([ran, pressed(), warned]).toEqual([[['desk.ping', undefined]], [['desk.ping', 'agent']], []]);
  });
});
