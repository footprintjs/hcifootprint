/** How a control and its keys are called in the list. One job: names that say where it stands. */
import type { ActionBindingRef } from '../action/types.js';

/** These mean something in a record. `%` goes too, so that two different names stay different. */
const SIGNS = /[%#/~]/g;
/** Words of the trail itself. */
const TAKEN = /^(joined|outside)$/;

/** Two tables can both have a `sort`. So each name begins with a place, also when the app gives no instance. An instance is enough to say it. */
const placeOf = ({ instance, node }: ActionBindingRef): string => instance ?? node;

/** No part of a session's map may hold `[`, so none of its actions can have such a name. */
export const actionNameOf = (binding: ActionBindingRef): string => `${binding.definition.definitionId}[${placeOf(binding)}]`;

/** With a dot, as what an app hides by the name `card` has to stay hidden in `orders.form.card` too. */
export const stateNameOf = (key: string, binding: ActionBindingRef): string => `${placeOf(binding)}.${key}`;

/** What the list takes as the name of an action. */
export const written = (name: string): string =>
  name.replace(SIGNS, (sign) => `%${sign.charCodeAt(0).toString(16)}`).replace(TAKEN, '$1-') || '-';
