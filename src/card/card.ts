/**
 * actionCard — the one place an action's facts are written.
 *
 * A map lists the card and a definition gives it a function. Neither has a way
 * to say the facts again, so an agent reading the map and a person pressing the
 * button can never be told two different things about one action.
 */
import { GraphValidationError, checkSegment } from '../graph/guards.js';
import type { ActionDef } from '../tree/types.js';
import { captureAuthoredRecord, freezeAuthoredTree, isOpaqueInputValidator } from './authored.js';
import { freezeNeeds, freezeProduces, validateChannels } from './channels.js';
import { validateActionFacts } from './laws.js';
import type { ActionCard, ActionCardFacts } from './types.js';

// Recognised across two installed copies of this package, like a definition's
// brand. It is not enumerable, so a spread copy of a card is not a card. A
// marker for honest mistakes, not a security boundary.
const ACTION_CARD = Symbol.for('hcifootprint.action-card.v1');

const FACTS = Object.keys({
  does: true,
  input: true,
  when: true,
  enabledWhen: true,
  blockedBecause: true,
  writes: true,
  reads: true,
  goTo: true,
  verify: true,
  observability: true,
  confirm: true,
  humanDecides: true,
  principalPolicy: true,
  freshness: true,
  concurrency: true,
  role: true,
  needs: true,
  produces: true,
} satisfies Record<keyof ActionCardFacts, true>) as Array<keyof ActionCardFacts>;
const CARD_FIELDS: ReadonlySet<PropertyKey> = new Set(FACTS);
const FINISHED_FIELDS: ReadonlySet<PropertyKey> = new Set(['id', ...FACTS]);
const REASON_FIELDS = new Set(['says', 'clearedBy']);
const POLICY_FIELDS = new Set(['mayInvoke', 'decisionOwner', 'requiresHumanApproval']);
const ROLES = new Set(
  Object.keys({
    next: true,
    prev: true,
    submit: true,
    cancel: true,
    back: true,
    open: true,
    close: true,
    action: true,
  } satisfies Record<NonNullable<ActionCardFacts['role']>, true>),
);

/**
 * Describe one action, once.
 *
 * ```ts
 * const invite = actionCard('team.invite', {
 *   does: 'Invite a teammate',
 *   input: inviteSchema,
 *   concurrency: { mode: 'once' },
 * });
 *
 * buildNavigationGraph('app', { pages: { team: { cards: [invite] } } });     // the map lists it
 * const sendInvite = defineAction(invite, { mutate: (who) => send(who) });   // a button runs it
 * ```
 *
 * @param id The action's name everywhere: on the map, in the record, and to an agent.
 * @param facts What it does, takes and changes, and who may do it.
 */
export function actionCard<const Id extends string>(
  id: Id,
  facts: ActionCardFacts & { input: 'none' },
): ActionCard<Id, 'none'>;
export function actionCard<const Id extends string>(
  id: Id,
  facts: ActionCardFacts & { input: object },
): ActionCard<Id, object>;
export function actionCard<const Id extends string>(
  id: Id,
  facts: ActionCardFacts & { input?: undefined },
): ActionCard<Id, undefined>;
/** Facts read from data, where the code cannot see what the action takes. */
export function actionCard<const Id extends string>(id: Id, facts: ActionCardFacts): ActionCard<Id>;
export function actionCard(id: string, facts: ActionCardFacts): ActionCard {
  if (typeof id !== 'string' || id.trim() === '') {
    throw new TypeError('hcifootprint: actionCard() needs a name, for example actionCard(\'team.invite\', { … }).');
  }
  const owner = `card '${id}'`;
  for (const segment of id.split('.')) checkSegment(owner, segment);
  refuseWhatAButtonOwns(owner, facts);
  const card = { id, ...judged(owner, captureAuthoredRecord(owner, facts, CARD_FIELDS)) };
  Object.defineProperty(card, ACTION_CARD, { value: true, enumerable: false, configurable: false, writable: false });
  return Object.freeze(card) as unknown as ActionCard;
}

/** Is this the frozen card `actionCard()` made, here or in another copy of this package? */
export function isActionCard(value: unknown): value is ActionCard {
  if (typeof value !== 'object' || value === null) return false;
  try {
    const { [ACTION_CARD]: marker, ...fields } = Object.getOwnPropertyDescriptors(value) as Record<PropertyKey, PropertyDescriptor>;
    if (marker?.value !== true || !Object.isFrozen(value)) return false;
    // The marker cannot bless malformed facts, or a fact that is worked out
    // afresh on every read. The app's own validator is left alone: it was
    // judged when the card was made, and may have changed since.
    const { input, ...facts } = captureAuthoredRecord('card', Object.create(Object.getPrototypeOf(value), fields), FINISHED_FIELDS);
    if (typeof facts.id !== 'string') return false;
    judged(`card '${facts.id}'`, input === 'none' ? { ...facts, input } : facts);
    return true;
  } catch {
    return false;
  }
}

/** Two mistakes with one better answer each than "unknown field". */
function refuseWhatAButtonOwns(owner: string, facts: unknown): void {
  if (typeof facts !== 'object' || facts === null) return;
  if (Object.hasOwn(facts, 'binding')) {
    throw new GraphValidationError(
      `${owner} declares 'binding'. A card says what the action is; where it is on screen belongs to each ` +
        `button: connectAction(…, { locators: […] }).`,
    );
  }
  if (Object.hasOwn(facts, 'mutate')) {
    throw new GraphValidationError(
      `${owner} declares 'mutate'. A card has no function, so a map can hold it before its page is open. ` +
        `Give it one with defineAction(card, { mutate }).`,
    );
  }
}

/** The facts as the card keeps them: copied, frozen and held to every law. Both doors come through here. */
function judged(owner: string, captured: Record<string, unknown>): Record<string, unknown> {
  const facts: Record<string, unknown> = {};
  for (const field of FACTS) {
    if (captured[field] !== undefined) facts[field] = freezeFact(owner, field, captured[field]);
  }
  validateCard(owner, facts);
  return facts;
}

function freezeFact(owner: string, field: keyof ActionCardFacts, value: unknown): unknown {
  switch (field) {
    case 'input':
      return isOpaqueInputValidator(value) ? value : freezeAuthoredTree(value, `${owner}: input`);
    case 'needs':
      return freezeNeeds(value, owner);
    case 'produces':
      return freezeProduces(value, owner);
    case 'blockedBecause':
      return typeof value === 'function' ? value : captureAuthoredRecord(`${owner}: blockedBecause`, value, REASON_FIELDS);
    case 'principalPolicy':
      return freezeAuthoredTree(captureAuthoredRecord(`${owner}: principalPolicy`, value, POLICY_FIELDS), owner);
    default:
      return freezeAuthoredTree(value, `${owner}: ${field}`);
  }
}

function validateCard(owner: string, card: Record<string, unknown>): void {
  if (typeof card.does !== 'string') throw new GraphValidationError(`${owner} needs a 'does': one sentence an agent and a person both read.`);
  for (const field of ['when', 'enabledWhen'] as const) requireFilter(owner, field, card[field]);
  if (typeof card.verify !== 'function') requireFilter(owner, 'verify', card.verify);
  validateActionFacts(owner, card as unknown as ActionDef);
  requireKeys(owner, 'writes', card.writes);
  requireKeys(owner, 'reads', card.reads);
  if (card.goTo !== undefined && (typeof card.goTo !== 'string' || card.goTo.trim() === '')) {
    throw new GraphValidationError(`${owner}: goTo must be a non-empty page id string.`);
  }
  if (card.confirm !== undefined && typeof card.confirm !== 'boolean') {
    throw new GraphValidationError(`${owner}: confirm must be true or false.`);
  }
  if (card.principalPolicy !== undefined && Object.values(card.principalPolicy as object).every((clause) => clause === undefined)) {
    throw new GraphValidationError(`${owner}: principalPolicy must declare at least one clause; omit it when it has none.`);
  }
  if (card.role !== undefined && !ROLES.has(card.role as string)) {
    throw new GraphValidationError(`${owner}: role must be one of ${[...ROLES].join(', ')}.`);
  }
  validateChannels(owner, card.needs, card.produces);
}

function requireFilter(owner: string, field: string, value: unknown): void {
  if (value === undefined) return;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new GraphValidationError(`${owner}: ${field} must be a filter object over projected state.`);
  }
}

function requireKeys(owner: string, field: 'writes' | 'reads', value: unknown): void {
  if (value === undefined) return;
  const keys: unknown[] = Array.isArray(value) ? value : [];
  if (keys.length === 0 || keys.some((key) => typeof key !== 'string' || key.trim() === '') || new Set(keys).size !== keys.length) {
    throw new GraphValidationError(`${owner}: ${field} must be a non-empty array of unique, non-blank state-key strings.`);
  }
}
