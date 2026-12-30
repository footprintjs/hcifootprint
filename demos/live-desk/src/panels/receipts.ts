/** WHAT HAS HAPPENED on the desk, whoever has done it. One job: a step of the trail as a row that a person reads. */
import type { StepRow } from 'foottrailjs';

export interface Receipt {
  readonly id: string;
  /** 'user', 'agent', 'system', or 'unknown' when nobody has said who. */
  readonly who: string;
  readonly what: string;
  readonly ended: string;
  /** What else the trail says of it. What it does not say is not here. */
  readonly notes: readonly string[];
}

export function receiptOf({ id, action, input, by, approved, ended, why, changed, incomplete }: StepRow): Receipt {
  const { instance: row } = Object(input) as { instance?: unknown };
  return {
    id,
    who: by.kind,
    what: row === undefined ? action : `${action}[${String(row)}]`,
    ended,
    notes: [
      ...(approved ? [`yes: ${approved.kind}`] : []),
      ...(changed.length > 0 ? [`changed: ${changed.join(', ')}`] : []),
      ...(incomplete?.includes('changed') ? ['not all that changed is known'] : []),
      ...(why !== undefined ? [`why: ${why}`] : []),
    ],
  };
}
