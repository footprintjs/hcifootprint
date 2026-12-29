/** The one door of this folder. It only puts the parts together. */
import type { Changes } from 'foottrailjs';
import { insideOf, type RuntimeInside } from '../action/inside.js';
import type { ActionBindingRef, ActionRuntime } from '../action/types.js';
import { placeIn } from '../action-list/once.js';
import type { ActionListPort } from '../action-list/types.js';
import { actionFor, type Around } from './action.js';
import { controlFor } from './control.js';
import { createControls } from './controls.js';
import { attempt, faultsTo } from './faults.js';
import { createPresses } from './presses.js';
import type { LiveControlsOptions } from './types.js';
import { createValues } from './values.js';

export interface JoinedLiveControls {
  /** Something has changed in the app. Say it for each change, and the record is never behind. */
  heard(): void;
  /** Takes the controls out of the list again. The runtime goes on as before. */
  leave(): void;
}

/**
 * Puts what `connectAction` has connected into an action list, and all that comes later. Each press of a person becomes a
 * step there, and an agent can ask for what the runtime offers to it.
 *
 * The runtime checks, refuses, runs and records as before, and nothing changes for a person, nor for an offer that the app
 * has taken itself. The list adds what has changed, whether an agent has seen it, and the yes of a person.
 */
export function joinLiveControls(runtime: ActionRuntime, list: ActionListPort, options: LiveControlsOptions = {}): JoinedLiveControls {
  const inside: RuntimeInside = insideOf(runtime);
  const place = placeIn(list, runtime, 'runtime');
  const { noted } = options;
  const onFault = faultsTo(options.onFault);
  const values = createValues(options.valueFor, onFault);
  // A press can open and close controls, and only what is there has its values.
  const news = () => (controls.comeAndGo(), values.news());
  const find = (binding: ActionBindingRef) => controls.find(binding);
  const presses = createPresses({ list, runtime, values: { ...values, news }, find, noted, onFault });
  // The types of the runtime tell an app what it may hand over. In here it is only handed on, as it is.
  const invoke = runtime.forPrincipal('agent').invoke as Around['invoke'];
  const controls = createControls(inside, {
    comes(live) {
      const control = controlFor(live, options, onFault);
      values.follow(control);
      return control;
    },
    goes: values.letGo,
    put(control, offer, standing) {
      const entry = attempt(() => list.add(control.name, actionFor(control, offer, standing, { runtime, inside, presses, noted, invoke })), onFault);
      return () => entry?.remove();
    },
  });
  const say = (action: string, changes: Changes) => {
    if (Object.keys(changes).length > 0) list.begin(action, { by: 'unknown' }).done(changes);
  };
  const listening = list.listen(() => {
    controls.refresh();
    presses.tell();
    say('joined', values.firsts());
  });
  const unfollow = inside.follow(presses.pressed);
  listening.heard();
  place.take();
  let hasLeft = false;
  return Object.freeze({
    heard: listening.heard,
    leave() {
      if (hasLeft) return;
      hasLeft = true;
      unfollow();
      listening.stop();
      presses.leave();
      controls.takeAllOut();
      say('left', values.close());
      place.leave();
    },
  });
}
