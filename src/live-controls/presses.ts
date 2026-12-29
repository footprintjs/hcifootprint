/** Every press, whoever does it. One job: it runs at once and as it always did, and is a step of the list too. */
import type { ActorInput, Step } from 'foottrailjs';
import type { Made, Press as RuntimePress } from '../action/inside.js';
import type { ActionBindingRef, ActionOffer, ActionOfferRef, ActionRuntime } from '../action/types.js';
import type { ActionListPort } from '../action-list/types.js';
import { createAtWork } from './at-work.js';
import { createEnds, type Says } from './ends.js';
import { attempt, type OnFault } from './faults.js';
import { pressOf, type Press } from './press.js';
import type { Control, LiveControlsOptions } from './types.js';
import type { Values } from './values.js';

export interface Around extends Pick<LiveControlsOptions, 'noted'> {
  readonly list: Pick<ActionListPort, 'begin'>;
  readonly runtime: Pick<ActionRuntime, 'transitionFor'>;
  readonly values: Values;
  readonly find: (binding: ActionBindingRef) => Control;
  readonly onFault: OnFault;
}
const LEFT = 'The live controls have left the list, so nobody here follows it any more.';
const NOT_NOW = 'It cannot be pressed any more as it was offered.';

export function createPresses({ list, runtime, values, find, noted, onFault }: Around) {
  const atWork = createAtWork(list, values, onFault);
  const { endOf, follow } = createEnds(runtime, atWork, onFault);
  /** The offer that an agent of the list takes just now. Its step is there already. */
  let taken: ActionOfferRef | undefined;

  function begin(control: Control, by: ActorInput, [input]: readonly unknown[]): Press {
    const { name, contract, binding, reads, writes } = control;
    const written = attempt(() => (input === undefined ? undefined : noted?.(input, binding)), onFault);
    const { bindingId, node, instance } = binding;
    return pressOf(control, list.begin(name, { by, does: contract.does, reads, writes, input: written, about: { bindingId, node, instance } }));
  }
  function end(press: Press, says: Says): void {
    if (!atWork.hasLeft()) press.ends(says());
  }
  return {
    tell: atWork.tell,
    /** The list has an agent press it. It waits for what comes back here, and writes down by itself how it ended. */
    asked(control: Control, offer: ActionOffer, step: Step, invoke: () => Made): Says | Promise<Says> {
      const press = pressOf(control, step, true);
      let made: Made;
      taken = offer.ref;
      try {
        made = atWork.during(press, invoke);
      } catch (error) {
        onFault(error); // its text can hold what nobody else may see
        const told = endOf(press, { ended: 'refused', why: NOT_NOW }); // before anything ran
        return () => told;
      } finally {
        taken = undefined;
      }
      return follow(press, made);
    },
    /** Somebody has pressed it, in the runtime. The answer comes back at once and as it is, whatever goes wrong in here. */
    pressed<Answer extends Made>({ control, by, offer, input }: RuntimePress, go: () => Answer): Answer {
      if (offer && offer === taken) {
        taken = undefined;
        return go();
      }
      // Who acts inside of a press is whoever asked for that one.
      const press = attempt(() => begin(find(control.binding), atWork.running()?.by ?? by, input), onFault);
      if (!press) return go();
      const made = atWork.during(press, go);
      attempt(() => {
        const says = follow(press, made);
        if (says instanceof Promise) says.then((each) => end(press, each)).catch(onFault);
        else end(press, says);
      }, onFault);
      return made;
    },
    /** What is at work goes on without the list. An agent that waits for it still hears how it ends. */
    leave: (): void => atWork.leave().forEach(({ isAwaited, ends }) => void (isAwaited || ends({ noAnswer: LEFT }))),
  };
}
export type Presses = ReturnType<typeof createPresses>;
