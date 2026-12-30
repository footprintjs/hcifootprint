import type { GapRecord } from 'hcifootprint';

import type { Refusal } from '../app/one-list.js';

/**
 * THE DEMAND BACKLOG — what was asked for that nothing could serve.
 *
 * What a person did not get, and what the journey gate has refused, stands in the session's `gaps()`. What an agent did
 * not get, the trail of the one list tells (app/one-list.ts). Both are token-lean by design (names and kinds, never
 * descriptions or transcripts) precisely so they can be clustered cheaply. This panel does the two clusterings that
 * answer a product question:
 *
 *   by gesture — WHICH WIRING is missing. A pile of 'element' rows says the
 *                team owes a click handler; a pile with no gesture at all says
 *                that no wiring is missing, or that nobody declared how it is done.
 *   by reason  — what kind of refusal it was, so that a rule of the app does not
 *                read as missing capability.
 *
 * Ordering is count-desc then label-asc: a panel that reshuffles on every
 * render because two clusters tie is a panel nobody can read.
 */
export interface GapCluster {
  label: string;
  count: number;
}

export interface GapRow {
  /** The session's own word, or 'refused' for what the one list has turned away. */
  kind: GapRecord['kind'] | 'refused';
  affordanceId?: string;
  rejectionReason?: string;
  /** Which gesture nothing was wired to perform. */
  gestureKind?: string;
  /** The journey a refused commit was reaching for (entry-gate rows). */
  journeyId?: string;
  principal?: string;
  request?: string;
}

export interface GapBacklog {
  from: string;
  total: number;
  byGesture: GapCluster[];
  byReason: GapCluster[];
  rows: GapRow[];
}

/** No gesture to wire is a REAL answer, not a missing one — it gets a label. */
const NO_GESTURE = '(no gesture to wire)';
const UNWIRED = 'NOT_MATERIALIZED';

function cluster(labels: string[]): GapCluster[] {
  const counts = new Map<string, number>();
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => (b.count === a.count ? a.label.localeCompare(b.label) : b.count - a.count));
}

const ofSession = (gap: GapRecord): GapRow => ({
  kind: gap.kind,
  ...(gap.affordanceId !== undefined ? { affordanceId: gap.affordanceId } : {}),
  ...(gap.rejectionReason !== undefined ? { rejectionReason: gap.rejectionReason } : {}),
  ...(gap.gestureKind !== undefined ? { gestureKind: gap.gestureKind } : {}),
  ...(gap.journeyId !== undefined ? { journeyId: gap.journeyId } : {}),
  ...(gap.principal !== undefined ? { principal: gap.principal } : {}),
  ...(gap.request !== undefined ? { request: gap.request } : {}),
});

/** The rule of the session is the better word when there is one: 'not now' alone does not say what is missing. */
function ofAgent({ action, refused, why, gesture }: Refusal): GapRow {
  const { reason: rule } = Object(why[0]) as { reason?: string };
  return {
    kind: 'refused',
    affordanceId: action,
    rejectionReason: rule ?? refused,
    ...(rule === UNWIRED && gesture !== undefined ? { gestureKind: gesture } : {}),
    principal: 'agent',
  };
}

export function readGapBacklog(gaps: readonly GapRecord[], refusals: readonly Refusal[]): GapBacklog {
  const rows = [...gaps.map(ofSession), ...refusals.map(ofAgent)];
  return {
    from: 'session.gaps() + the trail of the one list',
    total: rows.length,
    byGesture: cluster(rows.map(({ gestureKind }) => gestureKind ?? NO_GESTURE)),
    // A 'reported' or 'unmaterialized-fire' row has no rejectionReason; its
    // KIND is the honest label there.
    byReason: cluster(rows.map(({ rejectionReason, kind }) => rejectionReason ?? kind)),
    rows,
  };
}
