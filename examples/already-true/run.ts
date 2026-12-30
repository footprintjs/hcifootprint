/**
 * THE TRANSCRIPT — an agent presses a control whose effect is already true, and
 * gets an answer instead of waiting for ever.
 *
 * `npm run example:already-true`. Deterministic by construction: no clock, no
 * network, no model. The only moving part is the app.
 *
 * The archived run this reproduces: an agent asked to open a domain view while
 * it was already inside that domain, the app's store published nothing because
 * nothing changed, and the fire waited for a state report that was never coming.
 * The model waited, re-checked, waited, and spent fifteen of its thirty steps on
 * it.
 */
import { createActions, createTrail } from 'foottrailjs';
import type { Heard } from 'foottrailjs';
import { joinActionList } from '../../src/action-list/index.js';
import { wireDesk } from './app.js';

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** What the agent has heard a moment after its press, and what the session has written down about it. */
export async function pressed(startingDomain: string, action: string) {
  const session = wireDesk(startingDomain);
  const list = createActions(createTrail());
  joinActionList(session, list);
  const agent = list.agent();
  agent.look();
  let heard: Heard | 'nothing yet' = 'nothing yet';
  void agent.ask(action).then((answer) => (heard = answer));
  await flush();
  const { id, alreadyTrue, effectVerified } = session.transitions().find(({ cause }) => cause.kind === 'fired')!;
  const { effectStatus, verifyHeld } = session.settlementIfKnown(id) ?? {};
  return { heard, record: { alreadyTrue, effectStatus, effectVerified, verifyHeld, stillWaiting: session.awaitingSettlement() } };
}

export async function main(): Promise<void> {
  const print = async (title: string, startingDomain: string, action: string): Promise<void> => {
    console.log(`\n── ${title} ${'─'.repeat(Math.max(0, 74 - title.length))}`);
    const { heard, record } = await pressed(startingDomain, action);
    console.log('the agent hears:', JSON.stringify(heard, null, 2));
    console.log('the record says:', JSON.stringify(record, null, 2));
  };
  await print('ALREADY TRUE — we are on billing, and the agent asks for billing', 'billing', 'workspace.open-billing');
  await print('THE ORDINARY CASE — we are on claims, and the agent asks for billing', 'claims', 'workspace.open-billing');
  await print('THE HONEST LIMIT — the same press, on an action that declares no verify', 'claims', 'workspace.open-claims');
  console.log(
    '\n  `writes` is key NAMES only, so nothing here can know the value this handler\n' +
      '  would set. Declaring verify beside it is the whole cure — one line.',
  );
}

/* v8 ignore next 3 -- the CLI arm: the suite imports main() and calls it directly, so this branch is only taken by `npm run example:already-true`. */
if (process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '')) {
  void main();
}
