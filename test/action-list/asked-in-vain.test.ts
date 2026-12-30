/** Nobody is asked for a yes to something that the session turns away right after. Whatever `fire()` would say comes before the question. */
import { createActions, createTrail } from 'foottrailjs';
import { expect, it, vi } from 'vitest';
import { joinActionList } from '../../src/action-list/index.js';
import { defineJourneyMap, type InteractionSession } from '../../src/index.js';
import { agentPress } from '../agent-press.js';

type Part = Parameters<InteractionSession['registerActions']>[1];
type Options = Parameters<ReturnType<typeof defineJourneyMap>['createSession']>[0];
type Input = { readonly instance?: string; readonly payload?: unknown };
const [till, row] = ['till.pay', 'till.row.pay'];

/** One button that wants a yes, by itself and in two rows. */
function page(button: object, options: object = {}) {
  const pay = { does: 'Pay', writes: ['paid'], confirm: true, ...button };
  const map = defineJourneyMap('till', { pages: { till: { actions: { pay }, areas: { row: { repeats: true, actions: { pay } } } } } } as never);
  const session = map.createSession({ node: 'till', state: { paid: 0 }, onWarn: vi.fn(), ...options } as Options) as InteractionSession;
  const ran: unknown[] = [];
  const pays = (what: string) => ({ pay: () => (ran.push(what), session.updateState({ paid: ran.length })) });
  const put = (place: string, part: object) => session.registerActions(place, part as Part);
  put('till', { handlers: pays('till') });
  const ofRow = put('till.row', { instance: 'A-1', handlers: pays('A-1') });
  const list = createActions(createTrail());
  joinActionList(session, list);
  const agent = list.agent();
  const press = (action: string, input?: Input) => (agent.look(), agent.ask(action, input));
  const pressAndSayYes = async (action: string, input?: Input) => (await press(action, input)).yes?.();
  return { session, ran, put, ofRow, press, pressAndSayYes };
}
type Page = ReturnType<typeof page>;

it('where nothing stands in the way a person is asked, and then it runs', async () => {
  const { pressAndSayYes, ran } = page({});
  expect(await pressAndSayYes(till)).toMatchObject({ ended: 'done' });
  expect(await pressAndSayYes(row, { instance: 'A-1' })).toMatchObject({ ended: 'done' });
  expect(ran).toEqual(['till', 'A-1']);
});

const [once, oneAtATime] = ['once', 'single-flight'].map((mode) => (scope: string) => ({ concurrency: { mode, scope } })) as [(scope: string) => object, (scope: string) => object];
const [first, five] = [{ instance: 'A-1' }, { payload: { sum: 5 } }];
const before = (action: string, input?: Input) => ({ pressAndSayYes }: Page) => pressAndSayYes(action, input);
/** A person has pressed it, and its function never ends. */
const atWork = (action: string, input?: Input) => ({ session, put }: Page) => {
  put('till', { handlers: { pay: () => new Promise(() => {}) } });
  put('till.row', { ...first, handlers: { pay: () => new Promise(() => {}) } });
  session.fire(action, { source: 'user', ...input });
};
type Case = [reason: string, button: object, action: string, input?: Input, first?: (page: Page) => unknown, options?: object];
it.each<Case>([
  ['INSTANCE_REQUIRED', {}, row],
  ['INSTANCE_UNKNOWN', {}, row, { instance: 'B-9' }],
  ['TOOL_DISABLED', {}, row, first, ({ ofRow }) => ofRow.setEnabled('pay' as never, false)],
  ['STILL_MOUNTING', {}, row, { instance: 'A-2' }, ({ put }) => put('till.row', { instance: 'A-2' })],
  ['NOT_MATERIALIZED', {}, row, { instance: 'A-2' }, ({ put }) => put('till.row', { instance: 'A-2', visible: true })],
  ['PAYLOAD_INVALID', { input: 'none' }, till, five],
  ['DUPLICATE_EXECUTION', once('action'), till, undefined, before(till)],
  ['DUPLICATE_EXECUTION', once('instance'), row, first, before(row, first)],
  ['DUPLICATE_EXECUTION', once('payload'), till, five, before(till, five)],
  ['PRIOR_FIRE_PENDING', oneAtATime('action'), till, undefined, atWork(till)],
  ['PRIOR_FIRE_PENDING', oneAtATime('instance'), row, first, atWork(row, first)],
  ['EFFECT_NOT_VERIFIABLE', {}, till, undefined, undefined, { effectPolicy: { highEffectRequiresVerify: true } }],
])('%s %j %s %j', async (reason, button, action, input, prepare, options) => {
  const here = page(button, options);
  await prepare?.(here);
  const ran = here.ran.length;
  const answer = await here.press(action, input);
  expect(answer.yes).toBeUndefined();
  expect(answer).toMatchObject({ refused: expect.stringMatching(/^(not now|does not fit)$/), why: [{ reason }] });
  expect(agentPress(here.session, action, { ...input })).toMatchObject({ ok: false, reason });
  expect(here.ran).toHaveLength(ran);
});

it('once for each row, or for each input: another one is asked about', async () => {
  const [rows, inputs] = [page(once('instance')), page(once('payload'))];
  await rows.pressAndSayYes(row, first);
  rows.put('till.row', { instance: 'A-2', handlers: { pay: () => {} } });
  expect((await rows.press(row, { instance: 'A-2' })).yes).toBeDefined();
  await inputs.pressAndSayYes(till);
  expect((await inputs.press(till, five)).yes).toBeDefined();
});

it('goes by the input as it would run: the app can add to it, and then the same input is there a second time', async () => {
  const fillsIn = { parse: (form: { at?: string }) => void (form.at ??= 'noon') };
  const { press, pressAndSayYes, ran } = page({ ...once('payload'), input: fillsIn });
  expect(await pressAndSayYes(till, five)).toMatchObject({ ended: 'done' });
  expect(await press(till, five)).toMatchObject({ refused: 'does not fit', why: [{ reason: 'DUPLICATE_EXECUTION', scope: 'payload' }] });
  expect(ran).toHaveLength(1);
});
