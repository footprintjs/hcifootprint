/**
 * JSON WRITES `null` ALSO FOR WHAT IS NOT NOTHING, such as `Infinity`. The app's own checker can make such a value out of a
 * text. The function gets it, so a person who says yes has to read it, and not `null`.
 */
import { createActions, createTrail } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { joinActionList } from '../src/action-list/index.js';
import { buildNavigationGraph, connectAction, createActionRuntime, defineAction } from '../src/index.js';
import { joinLiveControls } from '../src/live-controls/index.js';

/** A button that pays, behind a checker which puts `made` into what it checks. */
const shops = {
  session(checker: object, pay: (given: unknown) => void, list: ReturnType<typeof createActions>) {
    const map = buildNavigationGraph('shop', { pages: { shop: { actions: { pay: { does: 'Pay', confirm: true, reads: [], writes: [], input: checker } } } } } as never);
    const session = map.createSession({ node: 'shop' as never, state: {}, onWarn: () => {} });
    session.registerActions('shop' as never, { handlers: { pay } });
    joinActionList(session, list);
    return (payload: object): object => ({ payload });
  },
  'live control'(checker: object, pay: (given: unknown) => void, list: ReturnType<typeof createActions>) {
    const runtime = createActionRuntime({ contractActivation: 'disclosure' });
    const definition = defineAction('pay', { does: 'Pay', invocation: 'scalar', inputSchema: checker, principal: { requiresHumanApproval: true }, mutate: pay } as never);
    connectAction(runtime, definition as never, { node: 'shop' } as never);
    joinLiveControls(runtime, list);
    return (payload: object): object => payload;
  },
};

describe.each(Object.keys(shops) as Array<keyof typeof shops>)('an action of a %s', (kind) => {
  async function ask(made: object, redact: string[] = []) {
    const got: unknown[] = [];
    const fill = (given: object) => Object.assign(given, made);
    const checker = { safeParse: (given: object) => ({ success: true, data: fill(given) }), parse: fill };
    const list = createActions(createTrail({ redact }));
    const inputOf = shops[kind](checker, (given) => void got.push(given), list);
    const agent = list.agent();
    const [offer] = agent.look('pay').offers;
    const answer = await agent.ask(offer!.action, inputOf({}));
    expect((await answer.yes?.())?.ended).toBe('done');
    return { read: answer.why?.[0], got: got[0] };
  }

  it.each([
    ['a number without an end', { euros: -Infinity }, '{"euros":"-Infinity"}'],
    ['what is no number, deep in a list', { orders: [{ euros: 5 }, { euros: Number.NaN }] }, '{"orders":[{"euros":5},{"euros":"NaN"}]}'],
    ['a date that is none', { on: new Date(Number.NaN) }, '{"on":"Invalid Date"}'],
  ])('%s is read as what it is', async (_, made, read) => {
    expect(await ask(made)).toEqual({ read: `Pay: ${read}`, got: made });
  });

  it('nothing is still nothing, and all else stays as it was', async () => {
    const made = { note: null, list: [null, undefined], on: new Date(0), tip: 0, gift: false, to: '' };
    expect((await ask(made)).read).toBe('Pay: {"note":null,"list":[null,null],"on":"1970-01-01T00:00:00.000Z","tip":0,"gift":false,"to":""}');
  });

  it('what is hidden stays hidden', async () => {
    expect((await ask({ euros: Infinity, tip: Infinity }, ['euros'])).read).toBe('Pay: {"euros":"REDACTED","tip":"Infinity"}');
  });
});
