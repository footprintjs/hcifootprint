/** One control as an action of the list. One job: say it in the words of the list, for one offer of the runtime. */
import type { Action } from 'foottrailjs';
import type { Made, RuntimeInside } from '../action/inside.js';
import { needsYes } from '../action/principals.js';
import type { ActionOffer, ActionRuntime } from '../action/types.js';
import { questionOf, toldOf } from '../action-list/question.js';
import { doesOf, OWN_INPUT } from './does.js';
import type { Says } from './ends.js';
import { whyNot, type Standing } from './needs.js';
import type { Presses } from './presses.js';
import { asItRuns, flawOf, shapeOf } from './takes.js';
import type { Control, LiveControlsOptions } from './types.js';

export interface Around extends Pick<LiveControlsOptions, 'noted'> {
  readonly runtime: Pick<ActionRuntime, 'bindingFor'>;
  readonly inside: Pick<RuntimeInside, 'validate'>;
  readonly presses: Pick<Presses, 'asked'>;
  /** Takes an offer of the runtime. */
  invoke(offer: ActionOffer, ...input: unknown[]): Made;
}

/** The app can also name itself, for a rule of its own. Where it wants the yes of a person, that is none. */
const NO_PERSON = 'Only the yes of a person counts here.';

/** @param offer What the runtime hands to an agent. Another offer is another action, so an agent has to look again. */
export function actionFor(control: Control, offer: ActionOffer | undefined, standing: () => Standing, { runtime, inside, presses, noted, invoke }: Around) {
  const { contract, binding, reads, writes } = control;
  const isOpen = offer?.inputMode === 'open';
  const bringsInput = offer?.inputMode === 'bound';
  /** Whoever says yes reads all that the function would get. What stands in the control is on the screen, and no agent has seen it. */
  function toApprove(input: unknown, covered: (input: unknown) => unknown): string {
    const payload = isOpen ? toldOf(asItRuns(inside, control, input), covered) : undefined;
    const question = questionOf(contract.does, { instance: binding.instance, payload });
    return bringsInput ? `${question} (${OWN_INPUT})` : question;
  }
  return {
    does: doesOf(contract, { bringsInput, busy: offer && runtime.bindingFor(binding)?.busy }),
    ...(isOpen && { takes: shapeOf(contract.inputSchema) }),
    ...(reads && { reads }),
    ...(writes && { writes }),
    needs: () => whyNot(contract, standing()) as never,
    check: ({ input }) => flawOf(inside, control, offer, input),
    ...(contract.principal?.requiresHumanApproval && { confirm: ({ input, covered }) => toApprove(input, covered) }),
    // Without `noted` the list writes down all of it.
    noted: (input) => (isOpen && input !== undefined ? noted?.(asItRuns(inside, control, input), binding) : undefined),
    run(input, step) {
      if (needsYes(contract, step.by.kind) && step.approved?.kind !== 'user') return () => ({ refused: [NO_PERSON] });
      return presses.asked(control, offer!, step, () => (isOpen ? invoke(offer, input) : invoke(offer!)));
    },
    tells: (says) => says(),
  } satisfies Action<unknown, Says | Promise<Says>>;
}
