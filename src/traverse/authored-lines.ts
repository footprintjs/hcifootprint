/**
 * What a session says in fixed words: the lines of its facts block, and the ends of its warnings. One job: the sentences.
 * Which of them is said, and when, is up to `session.ts`.
 */

/**
 * The one sentence that makes the facts block a FLOOR rather than another
 * opinion. A model weighs everything in its context; without being told which
 * source wins, its own earlier prose competes with the app's record — and the
 * field watched that competition be lost.
 */
export const FACTS_HEADER =
  "FACTS FROM THE APP (authoritative). Every line below is the app’s own record of what happened. " +
  "Where anything said in this conversation disagrees with it — including anything you or the user " +
  "stated was done — these lines are what actually happened; the conversation is a claim about them.";

/** Said outright, because a silence here is exactly what a model fills with invention. */
export const NOTHING_ATTEMPTED =
  "No actions have been performed in this app this session.";

/**
 * THE DEV WARNING FOR A SWITCH-OFF NOBODY EXPLAINED — authored, and it names
 * BOTH doors, because they answer different halves and a reader picking one
 * should know the other exists.
 *
 * Only the action id is interpolated. What the app is waiting for is exactly
 * what this warning is complaining it was never told.
 */
export const NO_DECLARED_CAUSE =
  "was switched off with nothing declared about why — no enabledWhen and no blockedBecause — so a " +
  "caller that reaches for it is refused with the state and no evidence at all: told no, and taught " +
  "nothing. Declare enabledWhen for derived evidence, or blockedBecause for your own sentence.";

/**
 * The facts-block line for work the app opened without tying it to any action
 * ({@link Session.beginWork}, home 3).
 *
 * AUTHORED, and it ignores the row's own `label` — that is the app's runtime
 * text, and this is the block a model is told to trust above its own account
 * (the same refusal `by` and `note` get on the ask lines). What it says is the
 * fact and the whole fact: something is running, and nothing named what.
 */
export const WORK_NOT_TIED_TO_AN_ACTION =
  "The app is still working on something it did not tie to an action here.";

/**
 * THE FACTS-BLOCK LINE FOR A DECISION THAT BELONGS TO A PERSON.
 *
 * It asserts OWNERSHIP and nothing else. That is why `false` and `'unknown'`
 * print the same true sentence and nothing collapses: whether the decision has
 * been made is a state reading, and state readings ride the data channel
 * ({@link Session.decisions}, the `withTheHuman` rows) where the asymmetry
 * between "not yet" and "nobody could tell" survives intact. A line that claimed
 * a made-state would have to pick one of them.
 *
 * The action id is the only interpolation, through `#actionLabel` like every
 * other line here. `about` never enters it — that is the app's own runtime text,
 * and this is the one block a model is told to weigh above its own account.
 * There is no id suffix either, because a decision mints no card and there is no
 * id to name.
 */
export const DECISION_WITH_THE_HUMAN = (what: string): string =>
  `A decision is with the human: ${what} — the agent presents options and does not make it.`;

/**
 * The facts-block line for a row that reported the served action list could not
 * be refreshed ({@link ReportGapOptions.actionsMayBeStale}).
 *
 * AUTHORED, and it ignores the row's own `request`: that field is caller text,
 * and this block is the one a model is told to trust above its own account. What
 * it says is a FACT ABOUT A MOMENT — the read failed here — and the consequence
 * is hedged, because stale bindings may well still be correct and the library
 * cannot tell.
 */
export const READ_FAILED_LINE =
  "the app could not re-read its own list of actions here — anything listed after this may be from " +
  "before that.";

/**
 * HOW TO OPEN A CARD — the second half of the refused-crossing warning.
 *
 * The first half names the GATE ("only an approval it recorded from a person can
 * cross"). An integration read that, kept firing its own `confirm: true`, and got
 * the same refusal every time: the message named the wall and not the door, so
 * the loop it produced looked like the library refusing to work. The mechanism
 * had shipped whole — this sentence is the part that says where it is.
 *
 * AUTHORED and interpolation-free, unlike the half it joins (which names the
 * action and the reason word). It is the same three calls in every app, so it is
 * the same bytes in every app.
 */
export const HOW_TO_OPEN_A_CARD =
  " To put the decision in front of a person, call session.confirmAsk(affordanceId): it hands back the " +
  "receipts to show them, their yes goes in through session.approveAsk(askId, { by }) (their no through " +
  "session.declineAsk), and the fire then carries that askId.";
