/** channels — the laws of `needs` and `produces`: named kinds, and nothing else. @internal */
import { GraphValidationError } from '../graph/guards.js';
import { captureAuthoredRecord, defineFrozenField } from './authored.js';

const CHANNEL_FIELDS = new Set(['kind', 'schema']);
const NEED_FIELDS = new Set([...CHANNEL_FIELDS, 'from']);

/** A frozen copy. A channel's schema is the app's own object, so it is kept as it is. */
export function freezeNeeds(value: unknown, owner: string): unknown {
  const captured = captureAuthoredRecord(`${owner}: needs`, value);
  const copy: Record<string, unknown> = {};
  for (const name of Object.keys(captured)) {
    defineFrozenField(copy, name, captureAuthoredRecord(`${owner}: needs.${name}`, captured[name], NEED_FIELDS));
  }
  return Object.freeze(copy);
}

export function freezeProduces(value: unknown, owner: string): unknown {
  return captureAuthoredRecord(`${owner}: produces`, value, CHANNEL_FIELDS);
}

export function validateChannels(owner: string, needs: unknown, produces: unknown): void {
  if (needs !== undefined) {
    const entries = Object.entries(needs as Record<string, { kind?: unknown; from?: unknown }>);
    if (entries.length === 0) {
      throw new GraphValidationError(`${owner}: needs must name at least one input; omit it when the action needs none.`);
    }
    for (const [name, need] of entries) {
      if (name.trim() === '') throw new GraphValidationError(`${owner}: needs keys must be non-empty names.`);
      requireWord(owner, `needs.${name}.kind`, need.kind);
      if (need.from !== undefined) requireWord(owner, `needs.${name}.from`, need.from);
    }
  }
  if (produces !== undefined) requireWord(owner, 'produces.kind', (produces as { kind?: unknown }).kind);
}

function requireWord(owner: string, field: string, value: unknown): void {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new GraphValidationError(`${owner}: ${field} must be a non-empty string.`);
  }
}
