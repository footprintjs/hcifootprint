/** What is known of one control when it comes. One job: its names, from what the app has said of it. */
import type { LiveControl } from '../action/inside.js';
import { attempt, type OnFault } from './faults.js';
import { actionNameOf, stateNameOf, written } from './names.js';
import type { Control, LiveControlsOptions } from './types.js';

type Names = Pick<LiveControlsOptions, 'actionName' | 'stateName'>;

/** Where a name of the app breaks, it goes by the one that it would have without it. */
export function controlFor({ binding, contract }: LiveControl, { actionName, stateName }: Names, onFault: OnFault): Control {
  const nameFor = (key: string) => attempt(() => stateName?.(key, binding), onFault) ?? stateNameOf(key, binding);
  const { reads = [], writes = [] } = contract.settle ?? {};
  const names = new Map([...reads, ...writes].map((key) => [key, nameFor(key)]));
  const named = (keys: readonly string[] | undefined) => keys?.map((key) => names.get(key)!);
  return {
    binding,
    contract,
    name: written(attempt(() => actionName?.(binding), onFault) ?? actionNameOf(binding)),
    reads: named(contract.settle?.reads),
    writes: named(contract.settle?.writes),
    keys: new Map([...names].map(([key, name]) => [name, key])),
  };
}
