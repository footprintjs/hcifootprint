/** The checker of an app can write into what it checks: make a number of a text, fill in what is missing, take the rest away. */
import { createActions, createTrail } from 'foottrailjs';
import { expect, it } from 'vitest';
import { joinLiveControls, type LiveControlsOptions } from '../../src/action-list/index.js';
import { connectAction, createActionRuntime, defineAction } from '../../src/index.js';

type Order = Record<string, unknown>;
/** As Ajv does with `coerceTypes`, `useDefaults` and `removeAdditional`. */
const converts = {
  parse(order: Order) {
    order.euros = Number(order.euros ?? 500);
    delete order.remark;
    if (Number.isNaN(order.euros)) throw new Error('`euros` has to be a number.');
  },
};
const inCents = { parse: (order: Order) => void (order.euros = Number(order.euros) * 100) };

interface Parts extends Pick<LiveControlsOptions, 'noted'> {
  readonly schema?: object;
  readonly input?: () => unknown;
  readonly asksForAYes?: boolean;
  readonly redact?: string[];
}
function page({ schema = converts, input, noted, redact = [], asksForAYes }: Parts) {
  const sent: Order[] = [];
  const runtime = createActionRuntime({ contractActivation: 'disclosure' });
  const pay = defineAction('pay', {
    does: 'Pay',
    invocation: 'scalar',
    inputSchema: schema,
    ...(asksForAYes && { principal: { requiresHumanApproval: true } }),
    settle: { writes: ['paid'] },
    mutate: (order: Order) => void sent.push({ ...order }),
  } as never);
  const control = connectAction(runtime, pay as never, { node: 'order', input, invokedBy: 'user' } as never);
  const faults: unknown[] = [];
  const trail = createTrail({ redact, onFault: (fault) => void faults.push(fault) });
  const list = createActions(trail);
  const agent = list.agent();
  const join = () => joinLiveControls(runtime, list, { valueFor: () => sent.length, noted });
  return { sent, faults, runtime, control, trail, join, agent, ask: (order?: Order) => agent.ask('pay[order]', order) };
}

it('while somebody types, the form of the app stays as it was typed', () => {
  const form: Order = { euros: '' };
  const { sent, control, join, agent } = page({ input: () => form });
  const { heard } = join();
  for (const key of ['1', '.', '0', '5']) {
    form.euros = `${String(form.euros)}${key}`; // the key goes to the end of what the field shows
    heard();
    agent.look();
  }
  expect(form).toEqual({ euros: '1.05' });
  control.invoke();
  expect(sent).toEqual([{ euros: 1.05 }]);
});

it('at a press it writes into the form itself, once, whoever presses', async () => {
  const press = async (go: (parts: ReturnType<typeof page>) => unknown, isJoined = true) => {
    const form: Order = { euros: '5' };
    const parts = page({ schema: inCents, input: () => form });
    if (isJoined) parts.join();
    parts.agent.look();
    await go(parts);
    return [form, parts.sent];
  };
  const byAnOffer = ({ runtime }: ReturnType<typeof page>) => runtime.forPrincipal('user').invoke(runtime.forPrincipal('user').offers()[0]! as never);
  const once = [{ euros: 500 }, [{ euros: 500 }]];
  expect(await press(({ control }) => control.invoke(), false)).toEqual(once);
  expect(await press(({ control }) => control.invoke())).toEqual(once);
  expect(await press(byAnOffer, false)).toEqual(once);
  expect(await press(byAnOffer)).toEqual(once);
  expect(await press(({ ask }) => ask())).toEqual(once);
});

it('a form that does not fit is not sent, and an agent hears so at its press, and not what stands there', async () => {
  const { sent, faults, join, agent, ask } = page({ input: () => ({ euros: 'five' }) });
  join();
  expect(agent.look().offers).toMatchObject([{ action: 'pay[order]' }]);
  expect(await ask()).toEqual({ refused: 'by the app', why: ['What stands in the control does not fit yet.'] });
  expect([sent, faults]).toEqual([[], []]);
});

it('whoever says yes reads what the function gets, and so it is written down', async () => {
  const asked = async (order: Order, parts: Parts = {}) => {
    const { sent, trail, join, agent, ask } = page({ asksForAYes: true, noted: (input) => input, ...parts });
    join();
    agent.look();
    const { why, yes } = await ask(order);
    await yes?.();
    return [why, sent, trail.steps().at(-1)!.input];
  };
  expect(await asked({ id: 7 })).toEqual([['Pay: {"id":7,"euros":500}'], [{ id: 7, euros: 500 }], { id: 7, euros: 500 }]);
  expect(await asked({ euros: '5', remark: 'soon' })).toEqual([['Pay: {"euros":5}'], [{ euros: 5 }], { euros: 5 }]);
  expect(await asked({ euros: 5 }, { schema: inCents })).toEqual([['Pay: {"euros":500}'], [{ euros: 500 }], { euros: 500 }]);
  expect(await asked({ id: 7 }, { redact: ['euros'] })).toEqual([['Pay: {"id":7,"euros":"REDACTED"}'], [{ id: 7, euros: 500 }], { id: 7, euros: 'REDACTED' }]);
});
