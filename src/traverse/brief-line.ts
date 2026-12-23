/**
 * NAMES AND LINES FOR THE BRIEF — how a page, an action and one transition read
 * in text a model is told to trust. Pure: the spec and the row are handed in.
 */
import type { NavigationGraphSpec, TransitionRecord } from '../atom/types.js';

/** An id the graph does not have — caller-supplied text, kept out of the authored channel. */
const UNKNOWN_ACTION = "(an action this app does not have)";

/**
 * The brief's TEXT channel only carries authored strings. A page id is
 * authored; an OFF-GRAPH observed node name is runtime router text (an
 * attacker-influencable URL segment) — it renders as a constant label here
 * and stays available verbatim only in structured data fields.
 */
export function nodeLabel(spec: NavigationGraphSpec, name: string): string {
  return Object.hasOwn(spec.pages, name)
    ? name
    : "(an unmapped location, off the authored graph)";
}

/**
 * The same discipline for an ACTION id. A refused fire's id is whatever the
 * caller sent — a model's guess, a relay's string — so an id this graph does
 * not have renders as a constant instead of entering the authored channel.
 * `hasOwn`, because 'constructor' is truthy on any plain object and would sail
 * straight through a lookup.
 *
 * THE ROW'S OWN EVIDENCE OUTRANKS THE SPEC, and that ordering is the fix this
 * guard needed: `hasOwn` asks whether the app has the action WHEN YOU READ,
 * and history is a question about when it HAPPENED. A component that
 * mount-declared an action and unmounted took the id out of the merged spec,
 * and a genuinely-fired action then rendered as *(an action this app does not
 * have)* — the library calling the app a liar about the app's own record. A
 * row carrying a captured `does` was declared at its moment; that is proof
 * enough to print the name, and no fresh lookup can take it back.
 *
 * The spec lookup stays for a row that captured nothing, so an id that was
 * never authored reads exactly as it always has.
 */
export function actionLabel(
  spec: NavigationGraphSpec,
  id: string | undefined,
  captured?: string,
): string {
  return id !== undefined &&
    (captured !== undefined || Object.hasOwn(spec.affordances, id))
    ? id
    : UNKNOWN_ACTION;
}

/** One authored-strings-only line per transition for contextBrief(). */
export function briefLine(
  spec: NavigationGraphSpec,
  t: TransitionRecord,
  changedKeysById: ReadonlyMap<string, string[]>,
  /** Whether it still waits for the app's state, whatever its row says so far. */
  awaitingState: boolean,
): string {
  if (t.cause.kind === "fired") {
    // THIS LINE USED TO BYPASS THE GUARD ENTIRELY — it printed the raw id and
    // looked the description up in the spec as it stands right now, so after
    // an unmount it rendered a real action's sentence as ''. Both halves come
    // off the ROW now: the name through actionLabel, the sentence from the
    // capture beside it.
    const what = actionLabel(spec, t.cause.affordanceId, t.cause.does);
    // Still a live read, and deliberately: the flags below are facts about the
    // action AS IT STANDS, not about the moment. An action nothing declares
    // any more contributes none of them, which is the honest floor.
    const aff = Object.hasOwn(spec.affordances, what)
      ? spec.affordances[what]
      : undefined;
    const moved =
      t.toNode && t.toNode !== t.fromNode
        ? ` (${nodeLabel(spec, t.fromNode)} → ${nodeLabel(spec, t.toNode)})`
        : "";
    const flags: string[] = [];
    if (t.cause.inferred) flags.push("inferred, not observed");
    if (aff?.highEffect) flags.push("high-effect");
    if (t.materialized === false)
      flags.push("not materialized — nothing executed");
    if (t.toNodeClaimed) flags.push("navigation claimed, unconfirmed");
    if (t.outcomeUnknown) flags.push("outcome unknown");
    else if (awaitingState) flags.push("awaiting app state");
    if (
      t.outcome === "rejected" ||
      t.outcome === "rolled-back" ||
      t.outcome === "superseded"
    ) {
      flags.push(t.outcome);
    }
    if (t.effectVerified === false && !awaitingState)
      flags.push("declared effect not observed");
    const suffix = flags.length > 0 ? ` [${flags.join("; ")}]` : "";
    /* v8 ignore next -- both fallbacks are unreachable: every fired row captures its `does` at fire time, and there is no door that mints one for an id the spec did not have (an unknown id is refused into the gap ledger instead). They keep this line printable, in today's bytes, if a future mint path forgets to capture. */
    const does = t.cause.does ?? aff?.description ?? "";
    return `${t.cause.principal} fired ${what} — ${does}${moved}${suffix}`;
  }
  if (t.toNode && t.toNode !== t.fromNode) {
    return `${t.cause.principal} ${t.cause.stimulus}: cursor moved ${nodeLabel(spec, t.fromNode)} → ${nodeLabel(spec, t.toNode)} (unverified edge)`;
  }
  if (t.cause.stimulus === "structure-swap") {
    return "the served tool surface changed (something mounted, unmounted, or changed visibility)";
  }
  // Key NAMES are the designed disclosure (values never enter text) — but a
  // tap could relay hostile keys, so they are hardened before rendering.
  /* v8 ignore next -- the `?? []` arm is unreachable: every stimulus row that reaches this line committed a bundle under its own id (an empty one still counts — that is the cursor stop the sentence below is about). */
  const keys = (changedKeysById.get(t.id) ?? []).map(
    // eslint-disable-next-line no-control-regex
    (key) => key.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 60),
  );
  // An empty key list is not a lost report, and '(nothing)' read like one —
  // a reader (human or model) sees a row that changed nothing and goes
  // looking for the bug. There isn't one: footprint commits NET changes, so a
  // report whose values the state already holds commits no keys, and so does
  // a report of undefined-valued keys, which this session reads as absent.
  //
  // The wording names no dial. `commitValues` looked like the culprit and is
  // not: 'full' and 'delta' both produce an empty bundle here (they encode a
  // commit, they do not decide what nets out), so blaming one of them would
  // send the reader to the wrong knob — this brief is read to be believed.
  const changed =
    keys.length > 0
      ? keys.join(", ")
      : "(no observable change — same-value writes and undefined-valued keys net out before the commit)";
  return `${t.cause.principal} ${t.cause.stimulus} changed: ${changed}`;
}
