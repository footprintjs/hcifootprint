/** The scripted model, tested as the plain function it is. */
import type { LLMRequest } from 'agentfootprint';
import { describe, expect, it } from 'vitest';

import { inputFor } from '../src/agent/script/input.js';
import { wizardRespond } from '../src/agent/script/index.js';
import { STARTERS } from '../src/agent/starters.js';

const [ADA, GRACE] = STARTERS;

describe('filling in what an action takes', () => {
  const PROFILE = {
    properties: { payload: { properties: { name: { type: 'string' }, role: { type: 'string' } }, required: ['name', 'role'] } },
  };
  const PLAN = { properties: { payload: { properties: { plan: { enum: ['free', 'pro', 'team'] } }, required: ['plan'] } } };

  it('takes the names from the app, and the values from the words of the person', () => {
    expect(inputFor(PROFILE, ADA)).toEqual({ input: { payload: { name: 'Ada Lovelace', role: 'engineer' } }, missing: [] });
    expect(inputFor(PROFILE, GRACE)).toEqual({ input: { payload: { name: 'Grace Hopper', role: 'Rear Admiral' } }, missing: [] });
  });

  it.each([
    ['on the pro plan', 'pro'],
    ['plan: team', 'team'],
    ['as Bo, a pro golfer in a team, on the free plan', 'free'],
  ])('takes the choice that the person has named, and no word that only looks like it: %s', (words, plan) => {
    expect(inputFor(PLAN, words)).toEqual({ input: { payload: { plan } }, missing: [] });
  });

  it('says what is missing, with the choices when there are some, and makes nothing up', () => {
    expect(inputFor(PROFILE, 'Sign me up please').missing).toEqual(['name', 'role']);
    expect(inputFor(PLAN, 'Sign me up please').missing).toEqual(['plan (free, pro, team)']);
  });

  it('sends nothing to an action that wants nothing', () => {
    expect(inputFor({ properties: { payload: {} } }, ADA)).toEqual({ input: {}, missing: [] });
    expect(inputFor(undefined, ADA)).toEqual({ input: {}, missing: [] });
  });
});

describe('the steps', () => {
  type Said = readonly [args: object, answer: object];
  /** What a model gets: the words, and for each call so far what the app has answered. */
  const after = (words: string, ...said: readonly Said[]): LLMRequest => ({
    model: 'mock',
    messages: [
      { role: 'user', content: words },
      ...said.flatMap(([args, answer], at) => [
        { role: 'assistant' as const, content: '', toolCalls: [{ id: `call-${at + 1}`, name: 'ask', args: args as Record<string, unknown> }] },
        { role: 'tool' as const, content: JSON.stringify(answer), toolCallId: `call-${at + 1}` },
      ]),
    ],
  });
  const offer = (action: string) => ({ action, does: `Does ${action}.` });
  const page = (offers: readonly string[], notNow: readonly object[] = [], state: object = { emailVerified: true }) => ({
    offers: offers.map(offer),
    notNow,
    happened: [],
    state: { youAreOn: 'here', ...state },
  });
  const journey = (...steps: readonly string[]): Said => [
    { about: 'app.journeys', input: {} },
    { ended: 'done', say: [{ journey: 'signup', does: '', before: [], steps }], changes: {} },
  ];
  const elsewhere = (action: string, goBy?: string) => ({ why: [{ reason: 'NOT_ON_NODE', ...(goBy && { goBy }) }], actions: [action] });

  it('looks before it does anything, and gives the same answer to the same talk', () => {
    expect(wizardRespond(after(ADA)).toolCalls).toEqual([{ id: 'call-1', name: 'look', args: {} }]);
    expect(wizardRespond(after(ADA))).toEqual(wizardRespond(after(ADA)));
  });

  it('walks the journey that the app tells, whatever its steps are', () => {
    const here: Said = [{}, page(['b.second', 'a.first'])];
    const steps = journey('a.first', 'b.second');
    expect(wizardRespond(after(ADA, here, steps)).toolCalls).toMatchObject([{ name: 'ask', args: { action: 'a.first', input: {} } }]);
    const one: Said = [{ action: 'a.first' }, { ended: 'done', step: 'a.first#1', changes: { x: 1 } }];
    expect(wizardRespond(after(ADA, here, steps, one)).toolCalls).toMatchObject([{ args: { action: 'b.second' } }]);
    const two: Said = [{ action: 'b.second' }, { ended: 'done', step: 'b.second#2', changes: 'not known' }];
    expect(wizardRespond(after(ADA, here, steps, one, two))).toEqual({ content: 'Done, in this order:\n  • a.first: x is 1\n  • b.second' });
  });

  it('verifies the email first, and only when that has not been done', () => {
    const unverified: Said = [{}, page(['welcome.verify-email', 'a.first'], [], { emailVerified: false })];
    expect(wizardRespond(after(ADA, unverified, journey('a.first'))).toolCalls).toMatchObject([{ args: { action: 'welcome.verify-email' } }]);
  });

  it('takes the button that leads on, and goes by what the app has said last', () => {
    const here: Said = [{}, page(['a.to-b'], [elsewhere('b.first', 'a.to-b')])];
    expect(wizardRespond(after(ADA, here, journey('b.first'))).toolCalls).toMatchObject([{ args: { action: 'a.to-b' } }]);
    const moved: Said = [{ action: 'a.to-b' }, { ended: 'done', changes: 'not known', now: page(['b.first']) }];
    expect(wizardRespond(after(ADA, here, journey('b.first'), moved)).toolCalls).toMatchObject([{ args: { action: 'b.first' } }]);
  });

  it('stops when that button does not lead there, and does not press it for ever', () => {
    const here: Said = [{}, page(['a.to-b'], [elsewhere('b.first', 'a.to-b')])];
    const inVain: Said = [{ action: 'a.to-b' }, { ended: 'done', changes: {} }];
    const { content, toolCalls } = wizardRespond(after(ADA, here, journey('b.first'), inVain));
    expect(toolCalls).toBeUndefined();
    expect(content).toBe('I cannot do b.first now, so I have stopped. The app says "not now": NOT_ON_NODE');
  });

  it.each([
    [{ refused: 'not now', why: [{ reason: 'GUARD_FAILED' }] }, 'I could not do a.first, and it has changed nothing. The app says "not now": GUARD_FAILED'],
    [{ refused: 'not done', why: ['A person has said no.'] }, 'I could not do a.first, and it has changed nothing. The app says "not done": A person has said no.'],
    [{ ended: 'failed', why: 'The app is on fire', changes: 'not known' }, 'I tried a.first. It ended with "failed": The app is on fire'],
    [{ ended: 'no answer', changes: 'not known' }, 'I tried a.first. It ended with "no answer": the app gives no reason'],
  ])('stops where something went wrong, and says no more than the app has told: %j', (answer, content) => {
    const talk = after(ADA, [{}, page(['a.first'])], journey('a.first', 'b.second'), [{ action: 'a.first' }, answer]);
    expect(wizardRespond(talk)).toEqual({ content });
  });

  it('says so when the app has never spoken of a step', () => {
    expect(wizardRespond(after(ADA, [{}, page([])], journey('a.first'))).content).toContain('it has not told me of it');
  });
});
