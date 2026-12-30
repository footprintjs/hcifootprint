/**
 * A LIVE CONTROL THAT NEEDS THE YES OF A PERSON IS NOT OFFERED PAST THE LIST.
 *
 * The runtime of the live controls asks nobody. So it offers such a control only to a person and to the app itself. An
 * agent gets it from an action list, which asks the person. One that does not say who it is gets it nowhere.
 */
import { createActions, createTrail } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { joinLiveControls } from '../src/action-list/index.js';
import { connectAction, createActionRuntime, defineAction, type ActionOffer } from '../src/index.js';

/** A till with something that anybody may do, and with two things that need a yes. */
function till() {
  const ran: string[] = [];
  let reads = 0;
  const note = defineAction('till.note', { does: 'Write a note', invocation: 'inputless', mutate: () => void ran.push('note') });
  const pay = defineAction('till.pay', {
    does: 'Pay the bill',
    invocation: 'inputless',
    principal: { requiresHumanApproval: true },
    mutate: () => void ran.push('pay'),
  });
  const refund = defineAction('till.refund', {
    does: 'Give the money back',
    invocation: 'scalar',
    inputSchema: { type: 'object', properties: { euros: { type: 'number' } }, required: ['euros'] },
    principal: { mayInvoke: ['human', 'agent', 'system'], requiresHumanApproval: true },
    mutate: ({ euros }: { euros: number }) => void ran.push(`refund ${euros}`),
  });
  const runtime = createActionRuntime({ contractActivation: 'disclosure' });
  connectAction(runtime, note, { node: 'till' });
  const enabled = () => ++reads > 0;
  for (const action of [pay, refund]) connectAction(runtime, action as never, { node: 'till', enabled } as never);
  return { runtime, ran, reads: () => reads, note, pay, refund };
}
const idsOf = (offers: readonly ActionOffer[]) => offers.map(({ definition }) => definition.ref.definitionId);

describe('a live control that needs the yes of a person', () => {
  it.each(['agent', 'unknown'] as const)('is not offered to %s past the list, however it is asked for', (who) => {
    const { runtime, reads, note, pay, refund } = till();
    const port = runtime.forPrincipal(who);
    expect(idsOf(port.offers())).toEqual(['till.note']);
    for (const action of [pay, refund]) expect(port.offers(action)).toEqual([]);
    expect(reads()).toBe(0); // and whoever asks learns nothing of the page by it
    for (const { ref } of runtime.bindings().slice(1)) expect(port.offers(ref.definition)).toEqual([]);
    expect(port.offers(note)).toHaveLength(1);
  });

  it.each(['user', 'system'] as const)('is offered to %s, and runs', async (who) => {
    const { runtime, ran, pay } = till();
    const port = runtime.forPrincipal(who);
    expect(idsOf(port.offers())).toEqual(['till.note', 'till.pay', 'till.refund']);
    await port.invoke(port.offers(pay)[0]!).whenInvoked;
    expect(ran).toEqual(['pay']);
  });

  it('is asked for through the list: a person reads the question, and it runs with the yes', async () => {
    const { runtime, ran } = till();
    const list = createActions(createTrail());
    joinLiveControls(runtime, list, {});
    const agent = list.agent();
    const pay = agent.look().offers.find(({ does }) => does === 'Pay the bill')!.action;

    expect(await agent.ask(pay)).toMatchObject({ refused: 'needs a yes', why: ['Pay the bill'] });
    await agent.turn([{ ask: pay }], () => false);
    expect(ran).toEqual([]);

    agent.look();
    await agent.turn([{ ask: pay }], () => 'user');
    expect(ran).toEqual(['pay']);
  });
});
