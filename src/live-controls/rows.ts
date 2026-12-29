/** How a press stands in the runtime. One job: say it in the very moment when it is known. There is no clock in here. */
import type { ActionEffectSettlement, ActionRuntime } from '../action/types.js';
import type { Made } from '../action/inside.js';
import type { Row } from './types.js';

const settled = ({ status, transition: _, ...more }: ActionEffectSettlement): Partial<Row> => ({ effectStatus: status, ...more });

/** Its function is through. At once, where the runtime knows it at once: what comes next must not be taken for its work. */
export function whenThrough(runtime: Pick<ActionRuntime, 'transitionFor'>, made: Made): Row | Promise<Row> {
  const row = runtime.transitionFor(made.transition);
  if (row && row.invocationStatus !== 'pending') return row;
  // By then the row can be gone, as an app may keep only the last ones. So it goes by what was promised.
  return made.whenInvoked.then(async ({ status, transition: _, ...more }) => {
    const effect = await Promise.race([made.whenEffectSettled, undefined]); // what is not there by now comes later
    return { invocationStatus: status, effectStatus: 'unverified', ...more, ...(effect && settled(effect)) };
  });
}

/** What turns out later, once. It may never come. */
export const whenSettled = async (row: Row, made: Made): Promise<Row> => ({ ...row, ...settled(await made.whenEffectSettled) });
