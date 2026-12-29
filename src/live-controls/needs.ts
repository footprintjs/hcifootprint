/** Why an agent cannot have a control now. One job: words for it. Whether it can, the runtime alone says. */
import type { NotOffered } from '../action/inside.js';
import type { ActionOffer, ReadonlyActionDefinitionContract } from '../action/types.js';
import type { Own } from './own-input.js';

const WORDS: Readonly<Record<NotOffered, string>> = {
  'for others': 'The app does not let an agent do this.',
  off: 'It is switched off just now.',
  'not executable': 'The app lets nobody press it from here.',
  'host only': 'Only the control itself can do this.',
  'not described': 'The app has not said what it takes.',
  'gone on': 'It is just changing.',
};

/** What the runtime offers to an agent, why there is nothing, or what broke when it was asked. */
export type Standing = { readonly offer: ActionOffer; /** Where it brings its own input. */ readonly own?: Own } | { readonly why: NotOffered } | { readonly fault: unknown };

/** @returns `false` when nothing stands in the way. */
export function whyNot({ guard }: Pick<ReadonlyActionDefinitionContract, 'guard'>, standing: Standing): unknown {
  if ('offer' in standing) return false;
  if ('why' in standing) {
    const said = standing.why === 'off' ? guard?.blockedBecause : undefined;
    return (typeof said === 'function' ? said() : said) ?? WORDS[standing.why];
  }
  throw standing.fault; // the list says then that nobody can tell, and the app hears why
}
