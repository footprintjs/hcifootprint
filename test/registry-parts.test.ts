/** Layer test: registry/ alone. Several parts of an app bring a function for the same action, and leave again. */
import { describe, expect, it } from 'vitest';
import { baseActionId, rowOfKey } from '../src/registry/registry-key.js';
import { ActionRegistry } from '../src/registry/registry.js';

/** A book in which each part brings a function that says its name. */
function book() {
  const registry = new ActionRegistry(() => {});
  const join = (part: string, enabled = true, busy?: string) => registry.register(part, 'save', () => part, enabled, busy);
  const runs = () => registry.handlerFor('save')?.();
  return { registry, join, runs, leave: (part: string) => registry.unregisterGroup(part) };
}

describe('the function of a part that stays', () => {
  it('is back when the newer part leaves', () => {
    const { registry, join, runs, leave } = book();
    join('top');
    join('foot');
    expect(runs()).toBe('foot');
    expect(leave('foot')).toEqual(['save']);
    expect(runs()).toBe('top');
    expect(leave('top')).toEqual(['save']);
    expect([runs(), registry.isRegistered('save'), registry.hasAny()]).toEqual([undefined, false, false]);
  });

  it('is not back when that part has left before', () => {
    const { registry, join, runs, leave } = book();
    for (const part of ['a', 'b', 'c']) join(part);
    expect(leave('b')).toEqual([]); // it ran nothing at that time, so nothing has changed
    expect(runs()).toBe('c');
    leave('c');
    expect(runs()).toBe('a');
    leave('a');
    expect(registry.hasAny()).toBe(false);
  });

  it('that joins again replaces its own, and does not come back twice', () => {
    const { registry, join, runs, leave } = book();
    for (const part of ['top', 'foot', 'top', 'top']) join(part);
    expect(runs()).toBe('top');
    expect(registry.registrations().map(({ group }) => group)).toEqual(['top']);
    leave('top');
    expect(runs()).toBe('foot');
    leave('foot');
    expect(registry.hasAny()).toBe(false);
  });

  it('is known by the function itself, also while it waits, until its part brings another one or leaves', () => {
    const registry = new ActionRegistry(() => {});
    const [one, other] = [() => 1, () => 2];
    registry.register('top', 'save', one);
    registry.register('foot', 'save', other);
    expect([registry.brings('save', one), registry.brings('save', other), registry.brings('send', one)]).toEqual([true, true, false]);
    registry.register('top', 'save', other);
    expect(registry.brings('save', one)).toBe(false);
    registry.unregisterGroup('top');
    expect(registry.brings('save', other)).toBe(true);
    registry.unregisterGroup('foot');
    expect(registry.brings('save', other)).toBe(false);
  });

  it('is not listed while it waits', () => {
    const { registry, join, leave } = book();
    join('top');
    const alone = registry.registrations();
    join('foot');
    expect(registry.registrations().map(({ group }) => group)).toEqual(['foot']);
    leave('foot');
    expect(registry.registrations()).toEqual(alone);
  });

  it('comes back as it was: switched off, and with its own words', () => {
    const { registry, join, leave } = book();
    join('top', false, 'Saving…');
    join('foot');
    expect([registry.isEnabled('save'), registry.busyOf('save')]).toEqual([true, undefined]);
    leave('foot');
    expect([registry.isEnabled('save'), registry.busyOf('save')]).toEqual([false, 'Saving…']);
  });

  it('comes back with what its own part has said of it meanwhile, and not with what the other one said of itself', () => {
    const { registry, join, leave } = book();
    join('top');
    join('foot');
    // As before: what a part says shows at once, whichever of them says it.
    expect(registry.setEnabled('save', false, 'top')).toBe(true);
    expect(registry.setBusy('save', 'Saving…', 'top')).toBe(true);
    expect([registry.isEnabled('save'), registry.busyOf('save')]).toEqual([false, 'Saving…']);
    registry.setEnabled('save', true, 'foot');
    registry.setBusy('save', undefined, 'foot');
    leave('foot');
    expect([registry.isEnabled('save'), registry.busyOf('save')]).toEqual([false, 'Saving…']);
    join('foot');
    registry.setBusy('save', undefined, 'top');
    registry.setEnabled('save', true, 'top');
    leave('foot');
    expect([registry.isEnabled('save'), 'busy' in registry.registrations()[0]]).toEqual([true, false]);
  });

  it('keeps its place behind a connection that came after it', () => {
    const { registry, join, runs, leave } = book();
    const binding = { bindingId: 'b1', definition: { definitionId: 'save' } } as never;
    join('top');
    registry.registerBinding('row', binding, () => 'row');
    join('foot');
    leave('foot');
    expect(runs()).toBe('row');
    registry.unregisterBinding(binding);
    expect(runs()).toBe('top');
  });
});

it('a key says which action it is for, and which row, if any', () => {
  const said = ['orders.cancel', 'orders.cancel[o-57]', 'orders.cancel[]'].map((key) => [baseActionId(key), rowOfKey(key)]);
  expect(said).toEqual([['orders.cancel', undefined], ['orders.cancel', 'o-57'], ['orders.cancel', '']]);
});
