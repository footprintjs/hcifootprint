import { createActions, createTrail } from 'foottrailjs';
import { expect, it } from 'vitest';
import { joinLiveControls } from '../../src/action-list/index.js';
import { connectAction, createActionRuntime, defineAction } from '../../src/index.js';

/** A form that the app reads by itself, and that never says when somebody types. */
function page(parts: object = {}) {
  const form: Record<string, unknown> = { name: 'Ann' };
  const sent: unknown[] = [];
  const faults: unknown[] = [];
  const runtime = createActionRuntime({ contractActivation: 'disclosure' });
  const send = defineAction('send', { does: 'Send it', invocation: 'scalar', settle: { writes: ['sent'] }, mutate: (input: object) => void sent.push(input), ...parts } as never);
  let read = () => ({ ...form });
  connectAction(runtime, send as never, { node: 'form', input: () => read(), invokedBy: 'user' } as never);
  const list = createActions(createTrail({ onFault: (fault) => void faults.push(fault) }));
  const join = () => joinLiveControls(runtime, list, { valueFor: () => sent.length });
  const agent = list.agent();
  return { form, sent, faults, runtime, join, agent, ask: () => agent.ask('send[form]'), reads: (next: () => object) => void (read = next as never) };
}

it('an agent sends what stands in it, and looks again when somebody has typed', async () => {
  const { form, sent, join, agent, ask } = page();
  join();
  agent.look();
  form.name = 'Bob';
  expect((await ask()).refused).toBe('gone on');
  agent.look();
  await ask();
  expect(sent).toEqual([{ name: 'Bob' }]);
});

it('so it is with another file', async () => {
  const { form, sent, join, agent, ask } = page();
  form.file = new File(['1'], 'a.txt');
  join();
  agent.look();
  form.file = new File(['1'], 'a.txt');
  expect((await ask()).refused).toBe('gone on');
  agent.look();
  await ask();
  expect((sent[0] as typeof form).file).toBe(form.file);
});

it('a file field with nothing in it keeps nobody out, and a yes for that does not count for a file', async () => {
  const { form, sent, join, agent, ask, reads } = page({ principal: { requiresHumanApproval: true } });
  const none = () => new File([], '', { lastModified: Math.random() });
  reads(() => ({ file: form.file ?? none() })); // as a form in a browser gives it, another one at each reading
  join();
  agent.look();
  const { yes } = await ask();
  form.file = new File(['1'], 'a.txt');
  expect((await yes!()).refused).toBe('gone on');
  form.file = undefined;
  agent.look();
  await (await ask()).yes!();
  expect(sent).toMatchObject([{ file: { name: '', size: 0 } }]);
});

it('what the runtime has offered to somebody else before does not count', async () => {
  const { form, sent, join, runtime, agent, ask } = page();
  runtime.forPrincipal('agent').offers();
  form.name = 'Bob';
  join();
  agent.look();
  await ask();
  expect(sent).toEqual([{ name: 'Bob' }]);
});

it('when it cannot be read for a moment, nobody can tell, and after that the old one is not sent', async () => {
  const { form, sent, join, agent, ask, reads } = page();
  join();
  agent.look();
  const read = () => ({ ...form });
  reads(() => {
    throw new Error('no form');
  });
  expect(agent.look().notNow[0]!.why[0]).toMatch(/broke/);
  form.name = 'Bob';
  reads(read);
  agent.look();
  await ask();
  expect(sent).toEqual([{ name: 'Bob' }]);
});

it('one that is never the same twice is no form, and the app hears why', () => {
  const { faults, join, agent, reads } = page();
  reads(() => ({ id: Symbol('mine') }));
  join();
  expect(agent.look().notNow).toMatchObject([{ actions: ['send[form]'] }]);
  expect(String(faults[0])).toMatch(/the same at each reading/);
});

it('a yes goes to what stood in it when the person was asked', async () => {
  const { form, sent, join, agent, ask } = page({ principal: { requiresHumanApproval: true } });
  join();
  agent.look();
  const { yes, why } = await ask();
  expect(why).toEqual(['Send it (sends what stands in the control)']);
  form.name = 'Bob';
  expect((await yes!()).refused).toBe('gone on');
  expect(sent).toEqual([]);
});

it('a control that hands over the form itself, and not what stands in it, is for no agent, and the app hears why', async () => {
  const { faults, sent, join, agent, ask, reads } = page({ principal: { requiresHumanApproval: true } });
  const form = new (class Form {
    euros = 5;
  })();
  reads(() => ({ form }));
  join();
  expect(agent.look()).toMatchObject({ offers: [], notNow: [{ actions: ['send[form]'] }] });
  expect(await ask()).toMatchObject({ refused: 'cannot tell' });
  expect([String(faults[0]), sent]).toEqual([expect.stringMatching(/not the form itself/), []]);
});
