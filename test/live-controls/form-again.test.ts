/** An agent's press of a form does what a person's press does: what stands in it is read then, checked once, and sent. */
import { createActions, createTrail } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { joinLiveControls } from '../../src/action-list/index.js';
import { connectAction, createActionRuntime, defineAction } from '../../src/index.js';

/** An order of the app's own kind, which says by itself what stands in it. */
class Order {
  constructor(public euros: unknown) {}
  toJSON = () => ({ euros: this.euros });
}
type Form = { euros: unknown } | Map<string, unknown> | FormData;
const read = (form: Form): unknown => ('get' in form ? form.get('euros') : form.euros);
const write = (form: Form, euros: unknown) => void ('get' in form ? form.set('euros', String(euros)) : (form.euros = euros));
function formData(): FormData {
  const form = new FormData();
  form.set('euros', '5');
  return form;
}
/** What `input` can give: the same one each time, or a new one. */
const FORMS: Record<string, () => () => Form> = {
  'a copy of the form': () => () => ({ euros: '5' }),
  'the form itself': () => ((form) => () => form)({ euros: '5' }),
  'the FormData of the page': () => formData,
  'a Map of the app': () => ((form) => () => form)(new Map<string, unknown>([['euros', '5']])),
  'a new Map each time': () => () => new Map<string, unknown>([['euros', '5']]),
  'an order of the app': () => ((form) => () => form)(new Order('5')),
};

/** The app's checker makes cents of the euros, in the very thing that it gets, and counts how often it is asked. */
function page(input: () => Form, { asksForAYes = false, breaks = 0 } = {}) {
  const sent: unknown[] = [];
  let checks = 0;
  let left = breaks;
  const runtime = createActionRuntime({ contractActivation: 'disclosure' });
  const pay = defineAction('pay', {
    does: 'Pay',
    invocation: 'scalar',
    inputSchema: { parse: (form: Form) => void ((checks += 1), write(form, Number(read(form)) * 100)) },
    ...(asksForAYes && { principal: { requiresHumanApproval: true } }),
    settle: { writes: ['paid'] },
    mutate(form: Form) {
      sent.push(Number(read(form)));
      if ((left -= 1) >= 0) throw new Error('The bank does not answer.');
    },
  } as never);
  const control = connectAction(runtime, pay as never, { node: 'order', input, invokedBy: 'user' } as never);
  const list = createActions(createTrail());
  const join = () => joinLiveControls(runtime, list, { valueFor: () => sent.length });
  const agent = list.agent();
  const press = async () => {
    agent.look();
    const answer = await agent.ask('pay[order]');
    return answer.yes ? answer.yes('user') : answer;
  };
  return { runtime, control, join, agent, press, sent, checks: () => checks };
}
const THREE_TIMES = [1, 2, 3];
async function byAPerson(input: () => Form, isJoined: boolean): Promise<unknown[]> {
  const { control, join, sent } = page(input);
  if (isJoined) join();
  for (const _ of THREE_TIMES) await control.invoke().whenInvoked;
  return sent;
}
async function byAnAgent(input: () => Form, parts?: Parameters<typeof page>[1]): Promise<unknown[]> {
  const { join, press, sent } = page(input, parts);
  join();
  for (const _ of THREE_TIMES) await press();
  return sent;
}

describe.each(Object.entries(FORMS))('%s', (_name, open) => {
  it('three presses of an agent send what three presses of a person send', async () => {
    const asEver = await byAPerson(open(), false);
    expect(asEver[0]).toBe(500);
    expect(await byAPerson(open(), true)).toEqual(asEver);
    expect(await byAnAgent(open())).toEqual(asEver);
    expect(await byAnAgent(open(), { asksForAYes: true })).toEqual(asEver);
    expect(await byAnAgent(open(), { breaks: 2 })).toEqual(asEver); // it tries again
  });

  it('to look at it asks nothing of the checker, and writes nothing into it', () => {
    const input = open();
    const { join, agent, checks } = page(input);
    const { heard } = join();
    for (const _ of THREE_TIMES) (agent.look(), heard());
    expect([checks(), read(input())]).toEqual([0, '5']);
  });
});

it('a copy of the form is sent as it stands on the page, also at the second press', async () => {
  expect(await byAnAgent(FORMS['a copy of the form']!())).toEqual([500, 500, 500]);
});

it('when another form takes its place, that one is sent, also when the same stands in it', async () => {
  let form = { euros: '1' };
  const { join, agent, sent } = page(() => form);
  join();
  agent.look();
  form.euros = '100'; // somebody types
  form = { euros: '1' }; // and takes it back: the page puts a new form there
  await agent.ask('pay[order]');
  expect(sent).toEqual([100]); // one euro, in cents
});

it('a yes for an empty number does not count for one without an end, though JSON writes both alike', async () => {
  const form = { euros: NaN };
  const { join, agent, sent } = page(() => ({ ...form }), { asksForAYes: true });
  join();
  agent.look();
  const asked = await agent.ask('pay[order]');
  form.euros = Infinity; // somebody chooses "as much as you like"
  expect((await asked.yes!('user')).refused).toBe('gone on');
  expect(sent).toEqual([]);
});

it('what the app itself was offered still counts, whatever a list looks at meanwhile', async () => {
  const play = (isJoined: boolean) => {
    const form = { euros: '5' };
    const { runtime, control, join, agent, sent } = page(() => ({ ...form }));
    const [user, own] = [runtime.forPrincipal('user'), runtime.forPrincipal('agent')];
    const offers = [user.offers()[0]!, own.offers()[0]!];
    if (isJoined) join();
    let isOff = false;
    control.update({ enabled: () => !isOff });
    const [later] = user.offers();
    for (const euros of ['7', '9']) {
      form.euros = euros;
      agent.look();
      isOff = !isOff;
      agent.look();
    }
    for (const offer of [later!, own.offers()[0]!]) runtime.forPrincipal(offer.ref.principal).invoke(offer as never);
    return [sent, offers.length];
  };
  expect(play(true)).toEqual(play(false));
});
