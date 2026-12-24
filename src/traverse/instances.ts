/**
 * INSTANCES — which of several like things a call can name, and how sure the
 * list is.
 *
 * The set is FULL here and never capped: membership is judged against all of it
 * (instance #51 is real), and a serving layer caps only what it renders.
 */
import type { FireResult } from '../atom/types.js';
import type { MapNode } from '../tree/types.js';

export interface InstanceExistence {
  keys: string[];
  /** `'selector'` came from the app's own list; `'mounted-window'` is only what is on screen. */
  enumeration: 'selector' | 'mounted-window';
}

/** An instance key as it is served, and so as it must be compared: no control characters, bounded. */
export function instanceKey(key: unknown): string {
  // eslint-disable-next-line no-control-regex
  return String(key).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120);
}

/** What is on screen — an absence from it proves nothing about the world past its edge. */
export function mountedWindow(keys: readonly unknown[]): InstanceExistence {
  return { keys: keys.map(instanceKey), enumeration: 'mounted-window' };
}

/** The rows of one repeats container: the app's declared list, else what is mounted. */
export function rowsOf(
  node: MapNode,
  state: () => Record<string, unknown>,
  mounted: readonly unknown[],
  warn: (message: string) => void,
): InstanceExistence {
  if (node.instances) {
    try {
      const keys = node.instances(state());
      if (Array.isArray(keys)) return { keys: keys.map(instanceKey), enumeration: 'selector' };
      warn(`hcifootprint: instances source for '${node.path}' returned a non-array — using the mounted window.`);
    } catch (error) {
      warn(`hcifootprint: instances source for '${node.path}' threw: ${String(error)} — using the mounted window.`);
    }
  }
  return mountedWindow(mounted);
}

/** How many names a refusal spells out. The total says how many there are. */
const NAMES_SHOWN = 50;

/** Why this call names nothing here — or nothing to refuse, when the name it gave is one of these. */
export function instanceRefusal(
  existence: InstanceExistence,
  instance: string | undefined,
): Extract<FireResult, { reason: 'INSTANCE_REQUIRED' | 'INSTANCE_UNKNOWN' }> | undefined {
  if (instance !== undefined && existence.keys.includes(instance)) return undefined;
  const named = { instances: existence.keys.slice(0, NAMES_SHOWN), instancesTotal: existence.keys.length };
  if (instance === undefined) return { ok: false, reason: 'INSTANCE_REQUIRED', ...named };
  return {
    ok: false,
    reason: 'INSTANCE_UNKNOWN',
    ...named,
    // Only the app's own list can prove a row never existed. A mounted window is
    // partial knowledge, and absence from it is never proof.
    verdict: existence.enumeration === 'selector' ? 'never-existed' : 'unsupported',
  };
}
