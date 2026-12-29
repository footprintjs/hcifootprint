/** Whose change it was. One job: find the press that has said it changes this, or say that nobody can be sure. */
import type { Control } from './types.js';

interface AtWork {
  readonly control: Pick<Control, 'writes'>;
}

/** It has to be the only one at work that can have done it. One that has not said what it changes can have done anything. */
export function onlyOneFor<Press extends AtWork>(name: string, atWork: Iterable<Press>): Press | undefined {
  const able = [...atWork].filter(({ control }) => control.writes?.includes(name) ?? true);
  return able.length === 1 && able[0]!.control.writes ? able[0] : undefined;
}
