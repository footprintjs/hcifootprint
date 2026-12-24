/**
 * ONE CARD PER ACTION — `actionCard()`.
 *
 * An action used to be described twice: on the map and again where its button
 * was defined. The map could say "Delete the note for ever" while the button
 * said "Archive the note, can be undone", and both were accepted. A card is the
 * one place those facts are written. The map lists it, a definition gives it a
 * function, and a joined button must bring the very card its map lists.
 *
 * The rules under test are in docs/design/2026-12-24-one-card-per-action.md.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  actionCard,
  actionDefinitionOf,
  buildNavigationGraph,
  connectAction,
  createActionRuntime,
  defineAction,
  fromLiveStore,
  fromRoutes,
  isActionCard,
  serveToAgent,
} from '../src/index.js';
import type { ActionCard, FireResult, InteractionSessionOptions, NavigationGraphDef } from '../src/index.js';

const tick = (ms = 3): Promise<void> => new Promise((done) => setTimeout(done, ms));
const word = (result: FireResult): string => (result.ok ? 'RAN' : result.reason);
const pressed = { node: 'notes', coverage: 'executable', invokedBy: 'user' } as const;

const name = {
  safeParse: (value: unknown) =>
    typeof value === 'string' && value !== ''
      ? { success: true as const, data: value }
      : { success: false as const, error: new Error('a name is needed') },
};

const remove = actionCard('notes.remove', {
  does: 'Delete the note for ever',
  input: 'none',
  writes: ['notes.count'],
  concurrency: { mode: 'once' },
});
const invite = actionCard('team.invite', { does: 'Invite a teammate', input: name });

function notes(cards: readonly ActionCard[], options: InteractionSessionOptions = {}, more: object = {}) {
  const graph = buildNavigationGraph('app', { pages: { notes: { cards }, team: { cards: [invite] }, ...more } });
  const session = graph.createSession({ node: 'notes', onWarn: () => undefined, ...options });
  return { graph, session, runtime: createActionRuntime({ session }) };
}
const served = (session: Parameters<typeof serveToAgent>[0], action: string) =>
  (serveToAgent(session).call('app.whats_here', {}) as { actions: Array<{ action: string; does: string }> }).actions.find(
    (row) => row.action === action,
  );

describe('one description, read by everybody', () => {
  it('the agent, the map and the button all read the card', async () => {
    const { session, runtime } = notes([remove]);
    let removed = 0;
    const definition = defineAction(remove, { mutate: () => void (removed += 1) });
    connectAction(runtime, definition, pressed).invoke();
    await tick();

    expect(removed).toBe(1);
    expect(served(session, 'notes.remove')?.does).toBe('Delete the note for ever');
    expect(actionDefinitionOf(definition)?.contract.does).toBe('Delete the note for ever');
    expect(word(session.fire('notes.remove', { source: 'agent' }))).toBe('DUPLICATE_EXECUTION');
    expect(removed).toBe(1);
  });

  it('a definition has nowhere to describe the action again', () => {
    for (const fact of ['does', 'invocation', 'inputSchema', 'guard', 'principal', 'needs', 'produces', 'role']) {
      expect(() => defineAction(remove, { mutate: () => undefined, [fact]: 'again' } as never), fact).toThrow(
        fact === 'invocation' ? /invocation/ : new RegExp(`'${fact}'.*card`, 's'),
      );
    }
    for (const fact of ['writes', 'reads', 'goTo', 'verify', 'observability']) {
      expect(() => defineAction(remove, { mutate: () => undefined, settle: { [fact]: ['x'] } } as never), fact).toThrow(
        new RegExp(`'${fact}'.*card`, 's'),
      );
    }
  });

  it('a name in place of a card is refused, with the way to write one', () => {
    expect(() => defineAction('notes.remove' as never, { mutate: () => undefined } as never)).toThrow(/actionCard\(/);
  });

  it('the map knows a card on a page nobody has opened', () => {
    const { graph } = notes([remove]);
    expect(graph.spec.affordances['team.invite'].description).toBe('Invite a teammate');
  });

  it('every fact on the card reaches the map', () => {
    const verify = () => true;
    const card = actionCard('notes.publish', {
      does: 'Publish the note',
      input: name,
      when: { ready: { eq: true } },
      enabledWhen: { online: { eq: true } },
      blockedBecause: { says: 'You are offline', clearedBy: 'app' },
      writes: ['notes.public'],
      reads: ['notes.text'],
      goTo: 'team',
      confirm: true,
      verify,
      humanDecides: { about: 'whether to publish', doneWhen: { ready: { eq: true } } },
      principalPolicy: { mayInvoke: ['human', 'agent'] },
      observability: 'postcondition',
      freshness: { guardChanges: 'refuse' },
      concurrency: { mode: 'single-flight' },
      role: 'submit',
    });
    const inPlace: NavigationGraphDef = {
      pages: { notes: { actions: { publish: Object.fromEntries(Object.entries(card).filter(([key]) => key !== 'id')) as never } }, team: {} },
    };
    const listed = buildNavigationGraph('app', { pages: { notes: { cards: [card] }, team: {} } });
    expect(listed.spec.affordances['notes.publish']).toEqual(
      buildNavigationGraph('app', inPlace).spec.affordances['notes.publish'],
    );
  });
});

describe('a joined button brings the card its map lists', () => {
  it('another card under the same name is refused', () => {
    const { runtime } = notes([remove]);
    const other = actionCard('notes.remove', { does: 'Archive the note, can be undone', input: 'none' });
    expect(() => connectAction(runtime, defineAction(other, { mutate: () => undefined }), pressed)).toThrow(
      /another card.*notes\.remove/s,
    );
  });

  it('an action the map describes in place is refused, with the way out', () => {
    const session = buildNavigationGraph('app', {
      pages: { notes: { actions: { remove: { does: 'Archive the note' } } } },
    }).createSession({ node: 'notes', onWarn: () => undefined });
    const runtime = createActionRuntime({ session });
    expect(() => connectAction(runtime, defineAction(remove, { mutate: () => undefined }), pressed)).toThrow(/cards:/);
  });

  it('a card the map does not list is refused', () => {
    const { runtime } = notes([]);
    expect(() => connectAction(runtime, defineAction(remove, { mutate: () => undefined }), pressed)).toThrow(
      /no action 'notes\.remove'/,
    );
  });

  it('facts only a session can hold to do not stop a joined button', async () => {
    const guarded = actionCard('notes.share', {
      does: 'Share the note',
      input: { type: 'object', properties: { to: { type: 'string' } }, required: ['to'] },
      when: { ready: { eq: true } },
      enabledWhen: { online: { eq: true } },
      verify: { shared: { eq: true } },
      confirm: true,
    });
    const { session, runtime } = notes([guarded], { state: { ready: false, online: true, shared: false } });
    let shared: unknown;
    connectAction(runtime, defineAction(guarded, { mutate: (input: { to: string }) => void (shared = input) }), pressed);
    expect(word(session.fire('notes.share', { source: 'agent', payload: { to: 'Ana' } }))).not.toBe('RAN');
    session.updateState({ ready: true });
    expect(word(session.fire('notes.share', { source: 'agent', payload: { wrong: 1 } }))).toBe('PAYLOAD_INVALID');
    expect(shared).toBeUndefined();
  });
});

describe('a function registered on another page', () => {
  const ran: string[] = [];
  const cancel = {
    does: 'Cancel every invitation',
    principalPolicy: { mayInvoke: ['human' as const], requiresHumanApproval: true },
    handler: () => void ran.push('cancel'),
  };
  const live = (rows: () => readonly object[], listen: (emit: () => void) => void = () => undefined) =>
    fromLiveStore({ actions: rows as never, subscribe: (emit) => (listen(emit), () => undefined) });
  // One name with a page in it, and one without.
  const cards = [actionCard('team.invite', { does: 'Invite a teammate' }), actionCard('invite', { does: 'Invite a teammate' })];
  const open = (card: ActionCard, said: string[] = []) =>
    buildNavigationGraph('app', { pages: { notes: { cards: [card] }, team: {} } }).createSession({
      node: 'notes', enforcePrincipalPolicy: true, requireHumanApproval: true, onWarn: (message) => said.push(message),
    });

  it('never runs under a card listed elsewhere, whichever way it arrives', async () => {
    const [dotted, bare] = cards as [ActionCard, ActionCard];
    const taken = /'team\.invite' .*listed on notes, not on 'team'/;
    const session = open(dotted);
    expect(() => session.registerActions('team', { actions: { invite: cancel } })).toThrow(taken);
    expect(() => session.registerActions('team', { handlers: { invite: cancel.handler } })).toThrow(taken);
    expect(() => session.registerAction('team', 'invite', cancel)).toThrow(taken);
    expect(() => live(() => [{ node: 'team', name: 'invite', ...cancel }]).attach(session)).toThrow(taken);
    expect(word(session.fire('team.invite', { source: 'agent' }))).toBe('NOT_MATERIALIZED');

    // Nothing is taken here: the page's own action is simply another action.
    const other = open(bare);
    expect(() => other.registerActions('team', { handlers: { invite: cancel.handler } })).toThrow(/unknown action 'invite'/);
    live(() => [{ node: 'team', name: 'invite', ...cancel }]).attach(other);
    expect(word(other.fire('invite', { source: 'agent' }))).toBe('NOT_MATERIALIZED');
    other.sync('team');
    expect(word(other.fire('team.invite', { source: 'agent' }))).toBe('PRINCIPAL_NOT_ALLOWED');
    await tick();
    expect(ran).toEqual([]);
  });

  it('nor under a card in another part of the same page, whatever part that is', async () => {
    const [, bare] = cards as [ActionCard, ActionCard];
    const places = ['notes', 'notes.members', 'notes.members.inner', 'notes.files', 'notes.log', 'notes.ask', 'team'] as const;
    const at = (home: string, path: string) => (home === path ? { cards: [bare] } : {});
    for (const home of places) {
      const pages = {
        notes: {
          ...at(home, 'notes'),
          areas: { members: { ...at(home, 'notes.members'), areas: { inner: at(home, 'notes.members.inner') } }, files: at(home, 'notes.files') },
          tabs: { log: at(home, 'notes.log') },
          modals: { ask: at(home, 'notes.ask') },
        },
        team: at(home, 'team'),
      };
      for (const other of places) {
        if (other === home) continue;
        const start = () => buildNavigationGraph('app', { pages }).createSession({ node: home.split('.')[0], onWarn: () => undefined } as never);
        const byRow = start();
        live(() => [{ node: other, name: 'invite', ...cancel }]).attach(byRow);
        const byHand = start();
        byHand.registerAction(other as never, 'invite', cancel);
        for (const session of [byRow, byHand]) {
          expect(word(session.fire('invite', { source: 'agent' })), `card on ${home}, function on ${other}`).not.toBe('RAN');
        }
        expect(() => start().registerActions(other as never, { handlers: { invite: cancel.handler } })).toThrow(/unknown action 'invite'/);
      }
    }
    await tick();
    expect(ran).toEqual([]);
  });

  it('an action the map describes for a page is still reached from an area of that page', () => {
    const session = buildNavigationGraph('app', {
      pages: { notes: { areas: { bar: {} } }, team: {} },
      actions: { print: { does: 'Print the page', on: ['notes', 'team'] } },
    }).createSession({ node: 'notes', onWarn: () => undefined });
    session.registerActions('notes.bar', { handlers: { print: () => undefined } });
    expect(word(session.fire('print', { source: 'agent' }))).toBe('RAN');
  });

  it('and a mistyped name is answered with the names that do work there', () => {
    const session = buildNavigationGraph('app', { pages: { notes: { cards }, team: { actions: { leave: { does: 'Leave' } } } } })
      .createSession({ node: 'notes', onWarn: () => undefined });
    const typo = (path: 'notes' | 'team') => () => session.registerActions(path, { handlers: { invte: () => undefined } });
    expect(typo('team')).toThrow(/unknown action 'invte'.*Known here: team\.leave\.$/);
    expect(typo('notes')).toThrow(/unknown action 'invte'.*Known here: team\.invite, invite\.$/);
  });

  it('nor when the clash appears after the session has started', async () => {
    const said: string[] = [];
    const session = open(cards[0] as ActionCard, said);
    let rows: object[] = [];
    let emit = (): void => undefined;
    live(() => rows, (told) => (emit = told)).attach(session, (message) => said.push(message));
    rows = [{ node: 'team', name: 'invite', ...cancel }];
    emit();
    expect(word(session.fire('team.invite', { source: 'agent' }))).toBe('NOT_MATERIALIZED');
    await tick();
    expect(ran).toEqual([]);
    expect(said.join()).toMatch(/listed on notes, not on 'team'/);
  });

  it('still reaches a card on its own page, by its whole name or its last word', async () => {
    const save = actionCard('notes.save', { does: 'Save the note' });
    const wipe = actionCard('wipe', { does: 'Wipe the note' });
    const session = buildNavigationGraph('app', { pages: { notes: { cards: [save], areas: { bar: { cards: [wipe] } } }, team: {} } })
      .createSession({ node: 'notes', onWarn: () => undefined });
    const did: string[] = [];
    session.registerActions('notes', { handlers: { save: () => void did.push('save') } });
    session.registerActions('notes.bar', { handlers: { wipe: () => void did.push('wipe') } });
    for (const id of ['notes.save', 'wipe']) expect(word(session.fire(id, { source: 'agent' }))).toBe('RAN');
    await tick();
    expect(did).toEqual(['save', 'wipe']);
  });

  it('takes a whole name, or a longer one, at its word as it does for an action in place', async () => {
    const invite = cards[0] as ActionCard;
    const session = buildNavigationGraph('app', {
      pages: { notes: { areas: { bar: { actions: { tidy: { does: 'Tidy up' } } } } }, team: { cards: [invite] } },
    }).createSession({ node: 'notes', onWarn: () => undefined });
    const did: string[] = [];
    session.registerActions('notes', { handlers: { 'team.invite': () => void did.push('invite'), 'bar.tidy': () => void did.push('tidy') } });
    session.registerActions('notes.bar');
    expect(word(session.fire('notes.bar.tidy', { source: 'agent' }))).toBe('RAN');
    session.sync('team');
    expect(word(session.fire('team.invite', { source: 'agent' }))).toBe('RAN');
    await tick();
    expect(did).toEqual(['tidy', 'invite']);
  });
});

describe('a session that was not told to enforce a limit', () => {
  const both = { enforcePrincipalPolicy: true, requireHumanApproval: true } as const;
  const join = (card: ActionCard, opts: Partial<InteractionSessionOptions>, activation?: 'disclosure') => {
    const session = buildNavigationGraph('app', { pages: { notes: { cards: [card] } } }).createSession({
      node: 'notes', onWarn: () => undefined, ...opts,
    });
    let ran = 0;
    const runtime = createActionRuntime({ session, ...(activation === undefined ? {} : { contractActivation: activation }) });
    connectAction(runtime, defineAction(card as ActionCard<string, undefined>, { mutate: (_: unknown) => void ran++ }), pressed);
    return { session, ran: () => ran };
  };

  it('does not get the button of an action a person must approve', async () => {
    const card = actionCard('notes.remove', { does: 'Delete the note', principalPolicy: { requiresHumanApproval: true } });
    for (const opts of [{}, { enforcePrincipalPolicy: true }, { requireHumanApproval: true }]) {
      expect(() => join(card, opts), JSON.stringify(opts)).toThrow(
        /asks for principalPolicy\.requiresHumanApproval, which its session does not enforce/,
      );
    }
    const held = join(card, both);
    expect(word(held.session.fire('notes.remove', { source: 'agent' }))).toBe('APPROVAL_REQUIRED');
    // An app may still say, in the open, that the limit is only information.
    const told = join(card, {}, 'disclosure');
    expect(word(told.session.fire('notes.remove', { source: 'agent' }))).toBe('RAN');
    await tick();
    expect([held.ran(), told.ran()]).toEqual([0, 1]);
  });

  it('does not get the button of an action whose input is only half checked', async () => {
    const input = { type: 'object', properties: { role: { enum: ['viewer'] }, n: { type: 'number', maximum: 5 } }, required: ['role'] };
    const card = actionCard('notes.share', { does: 'Share the note', input });
    expect(() => join(card, {})).toThrow(/asks for input \(role\.enum, n\.maximum\), which its session does not enforce.*inputSchemaAdapter/);
    expect(() => join(card, {}, 'disclosure')).not.toThrow();

    // With an adapter the runtime checks all of it.
    const { session } = notes([card]);
    const got: unknown[] = [];
    const inputSchemaAdapter = {
      supports: () => true,
      validate: (_: unknown, value: unknown) =>
        (value as { role: string }).role === 'viewer' ? { valid: true as const } : { valid: false as const, issues: 'role' },
    };
    const runtime = createActionRuntime({ session, inputSchemaAdapter });
    connectAction(runtime, defineAction(card, { mutate: (value: object) => void got.push(value) }), pressed);
    session.fire('notes.share', { source: 'agent', payload: { role: 'owner', n: 1 } });
    session.fire('notes.share', { source: 'agent', payload: { role: 'viewer', n: 1 } });
    await tick();
    expect(got).toEqual([{ role: 'viewer', n: 1 }]);
  });

  it('does not get the button of an action whose input nothing would check', () => {
    const input = { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] };
    const card = actionCard('notes.open', { does: 'Open a note', input });
    expect(() => join(card, { checkPayloadShape: false })).toThrow(/asks for input \(checkPayloadShape is off\), which/);
    expect(word(join(card, {}).session.fire('notes.open', { source: 'agent', payload: {} }))).toBe('PAYLOAD_INVALID');
    // A validator of its own is run whatever the session was told.
    const own = actionCard('notes.open', { does: 'Open a note', input: { safeParse: () => ({ success: false as const, error: 'no' }) } });
    expect(word(join(own, { checkPayloadShape: false }).session.fire('notes.open', { source: 'agent', payload: {} }))).toBe('PAYLOAD_INVALID');
  });
});

describe('a runtime with no session', () => {
  it('runs a card’s function with no map at all', async () => {
    let who: unknown;
    const connection = connectAction(createActionRuntime(), defineAction(invite, { mutate: (input: string) => void (who = input) }), {
      ...pressed,
      node: 'team',
    });
    connection.invoke('Ana');
    await tick();
    expect(who).toBe('Ana');
  });

  it('says so when a card asks for something only a session does', () => {
    for (const [fact, value] of [
      ['confirm', true],
      ['concurrency', { mode: 'once' }],
      ['freshness', { guardChanges: 'refuse' }],
      ['when', { ready: { eq: true } }],
    ] as const) {
      const card = actionCard('notes.x', { does: 'X', input: 'none', [fact]: value } as never);
      const definition = defineAction(card as ActionCard<'notes.x', 'none'>, { mutate: () => undefined });
      expect(() => connectAction(createActionRuntime(), definition, pressed), fact).toThrow(new RegExp(fact));
      expect(() => connectAction(createActionRuntime({ contractActivation: 'disclosure' }), definition, pressed)).not.toThrow();
    }
  });
});

describe('a card is an action like any other', () => {
  it('a journey names it as a step', () => {
    const graph = buildNavigationGraph('app', {
      pages: { notes: { cards: [remove] }, team: { cards: [invite] } },
      journeys: { onboard: { does: 'Bring somebody in', steps: ['invite', 'notes.remove'] } },
    });
    expect(graph.spec.journeys.onboard.steps).toEqual(['team.invite', 'notes.remove']);
  });

  it('a map with a live source keeps the very same card', () => {
    const graph = buildNavigationGraph('app', {
      pages: { notes: { cards: [remove] } },
      sources: [fromLiveStore({ actions: () => [], onChange: () => () => undefined } as never)],
    });
    expect(graph.cards['notes.remove']).toBe(remove);
  });

  it('a page’s own condition covers its cards', () => {
    const closed = actionCard('team.close', { does: 'Close the team', input: 'none', when: { open: { eq: true } } });
    const session = buildNavigationGraph('app', {
      pages: { notes: {}, team: { when: { member: { eq: true } }, cards: [closed] } },
    }).createSession({ node: 'team', state: { member: false, open: true }, onWarn: () => undefined });
    expect(word(session.fire('team.close', { source: 'agent' }))).toBe('GUARD_FAILED');
    session.updateState({ member: true });
    expect(word(session.fire('team.close', { source: 'agent' }))).not.toBe('GUARD_FAILED');
  });

  it('one that goes to a page the map does not have is refused', () => {
    const lost = actionCard('notes.leave', { does: 'Leave', input: 'none', goTo: 'nowhere' });
    expect(() => buildNavigationGraph('app', { pages: { notes: { cards: [lost] } } })).toThrow(/unknown page 'nowhere'/);
  });

  it('takes nothing when it says so, for every caller', async () => {
    const { session, runtime } = notes([remove]);
    let ran = 0;
    connectAction(runtime, defineAction(remove, { mutate: () => void (ran += 1) }), pressed);
    expect(word(session.fire('notes.remove', { source: 'agent', payload: 'all of them' }))).toBe('PAYLOAD_INVALID');
    expect(ran).toBe(0);
  });
});

describe('where a card may be listed', () => {
  const refresh = actionCard('refresh', { does: 'Refresh this page', input: 'none' });

  it('on several pages, as one action', async () => {
    const { graph, session, runtime } = notes([refresh], {}, { team: { cards: [refresh] } });
    expect(graph.spec.affordances.refresh.on).toEqual(['notes', 'team']);
    let ran = '';
    const definition = defineAction(refresh, { mutate: () => void (ran += 'x') });
    connectAction(runtime, definition, pressed);
    connectAction(runtime, definition, { ...pressed, node: 'team' });
    expect(word(session.fire('refresh', { source: 'agent' }))).toBe('RAN');
    session.sync('team');
    expect(word(session.fire('refresh', { source: 'agent' }))).toBe('RAN');
    await tick();
    expect(ran).toBe('xx');
  });

  it('in a list, a tab or a dialog, once', async () => {
    const drop = actionCard('drop-row', { does: 'Drop this row', input: 'none' });
    const { session, runtime } = notes([], {}, { notes: { areas: { rows: { repeats: true, cards: [drop] } } } });
    const dropped: string[] = [];
    const definition = defineAction(drop, { mutate: () => void dropped.push('one') });
    connectAction(runtime, definition, { ...pressed, node: 'notes.rows', instance: 'a' });
    expect(word(session.fire('drop-row', { source: 'agent', instance: 'a' }))).toBe('RAN');
    await tick();
    expect(dropped).toEqual(['one']);
  });

  it('not under the name of a link the map writes itself, which the refusal explains', () => {
    const pages = { notes: { cards: [actionCard('go-to-team', { does: 'Go to the team' })] } };
    const sources = [fromRoutes({ notes: '/notes', team: '/team' }, { crossLinks: true })];
    expect(() => buildNavigationGraph('app', { pages, sources } as never)).toThrow(/'go-to-team' collides.*crossLinks writes one/);
  });

  it('not at the top of the map, where no page would offer it', () => {
    expect(() => buildNavigationGraph('app', { pages: { notes: {} }, cards: [remove] } as never)).toThrow(/'cards' at the top.*pages/s);
  });

  it('nowhere else', () => {
    const build = (pages: NavigationGraphDef['pages']) => () => buildNavigationGraph('app', { pages });
    expect(build({ notes: { cards: [refresh, refresh] } })).toThrow(/twice/);
    expect(build({ notes: { cards: [refresh] }, team: { areas: { top: { cards: [refresh] } } } })).toThrow(/several places/);
    expect(build({ notes: { cards: [refresh] }, team: { when: { ready: { eq: true } }, cards: [refresh] } })).toThrow(/several places/);
    expect(build({ notes: { cards: [remove], actions: { remove: { does: 'Delete' } } } })).toThrow(/notes\.remove/);
    expect(build({ notes: { cards: [actionCard('team', { does: 'Open' })] }, team: {} })).toThrow(/'team'/);
    expect(build({ notes: { cards: [remove, actionCard('notes.remove', { does: 'Archive' })] } })).toThrow(/two cards/i);
    expect(build({ notes: { cards: [{ id: 'notes.remove', does: 'Delete' } as never] } })).toThrow(/actionCard\(/);
    expect(build({ notes: { cards: remove as never } })).toThrow(/list/);
  });
});

describe('what a card is', () => {
  it('is fixed when it is made', () => {
    const facts = { does: 'Save', writes: ['a'], when: { ready: { eq: true } } };
    const card = actionCard('notes.save', facts);
    facts.writes.push('b');
    facts.when.ready.eq = false;
    expect(card.writes).toEqual(['a']);
    expect(card.when).toEqual({ ready: { eq: true } });
    expect(Object.isFrozen(card)).toBe(true);
    expect(isActionCard(card)).toBe(true);
    expect(isActionCard({ ...card })).toBe(false);
    expect(isActionCard(undefined)).toBe(false);
  });

  it('keeps the app’s own code as it is', () => {
    const verify = () => true;
    const blockedBecause = () => undefined;
    const card = actionCard('notes.save', { does: 'Save', input: name, verify, blockedBecause });
    expect([card.input, card.verify, card.blockedBecause]).toEqual([name, verify, blockedBecause]);
    expect(card.input).toBe(name);
  });

  it('keeps what a JSON Schema says, and nothing it hides', () => {
    // What z.toJSONSchema() returns: plain data plus one hidden member of the library's own.
    const made = z.toJSONSchema(z.object({ to: z.string() }));
    expect(Object.keys(Object.getOwnPropertyDescriptors(made))).toContain('~standard');
    const deep = { type: 'object', properties: { to: Object.defineProperty({ type: 'string' }, 'own', { value: 1, enumerable: false }) } };
    expect(Reflect.ownKeys((actionCard('notes.share', { does: 'Share', input: deep }).input as typeof deep).properties.to)).toEqual(['type']);
    const card = actionCard('notes.share', { does: 'Share the note', input: { ...made, [Symbol('own')]: 1 } });
    const hidden = actionCard('notes.share', { does: 'Share the note', input: made as object });
    for (const { input } of [card, hidden]) {
      expect(input).toEqual(JSON.parse(JSON.stringify(made)));
      expect(Reflect.ownKeys(input as object)).toEqual(Object.keys(made));
    }
    const get = { get: () => 'object', enumerable: true };
    expect(() => actionCard('notes.share', { does: 'Share the note', input: Object.defineProperty({}, 'type', get) })).toThrow(/data property/);
    // Anywhere else a hidden field is a mistake: it could be a limit nobody sees.
    const when = Object.defineProperty({ ready: { eq: true } }, 'open', { value: { eq: true }, enumerable: false });
    expect(() => actionCard('notes.share', { does: 'Share the note', when })).toThrow(/data property/);
  });

  it('refuses a mistake where it is written', () => {
    const make = (id: unknown, facts: unknown) => () => actionCard(id as string, facts as never);
    expect(make('', { does: 'Save' })).toThrow(/name/);
    expect(make('notes..save', { does: 'Save' })).toThrow(/empty name/);
    expect(make('notes.sa/ve', { does: 'Save' })).toThrow(/reserved character/);
    expect(make('notes.save', undefined)).toThrow(/plain authored object/);
    expect(make('notes.save', {})).toThrow(/'does'/);
    expect(make('notes.save', { does: 'Save', wirtes: ['a'] })).toThrow(/unknown field 'wirtes'/);
    expect(make('notes.save', { does: 'Save', binding: { kind: 'css' } })).toThrow(/locators/);
    expect(make('notes.save', { does: 'Save', mutate: () => undefined })).toThrow(/defineAction\(/);
    expect(make('notes.save', { does: 'Save', writes: [] })).toThrow(/writes/);
    expect(make('notes.save', { does: 'Save', reads: ['a', 'a'] })).toThrow(/reads/);
    expect(make('notes.save', { does: 'Save', when: {} })).toThrow(/when/);
    expect(make('notes.save', { does: 'Save', verify: {} })).toThrow(/verify/);
    expect(make('notes.save', { does: 'Save', verify: { saved: { equals: true } } })).toThrow(/verify/);
    expect(make('notes.save', { does: 'Save', input: 42 })).toThrow(/input schema/);
    expect(make('notes.save', { does: 'Save', goTo: ' ' })).toThrow(/goTo/);
    expect(make('notes.save', { does: 'Save', role: 'boss' })).toThrow(/role/);
    expect(make('notes.save', { does: 'Save', principalPolicy: { mayInvoke: ['user'] } })).toThrow(/human/);
    expect(make('notes.save', { does: 'Save', concurrency: { mode: 'twice' } })).toThrow(/concurrency/);
    expect(make('notes.save', { does: 'Save', needs: {} })).toThrow(/needs/);
    expect(make('notes.save', { does: 'Save', produces: { kind: '' } })).toThrow(/produces/);
  });
});
