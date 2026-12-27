/**
 * One word, two pages. A root-level action has a one-word id and a list of the
 * pages that offer it. Code on any other page can use the same word, and nothing
 * says whether it means that action or one of its own. So its function is not
 * connected there, and a warning says why: it must not run as an action offered
 * elsewhere, and it must not appear on a page the map left out.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph, fromLiveStore, fromRoutes } from '../src/index.js';
import type { LiveAction, LiveActionStore } from '../src/index.js';

const peopleOnly = { mayInvoke: ['human' as const], requiresHumanApproval: true };

const map = () =>
  buildNavigationGraph('workspace', {
    pages: {
      notes: { areas: { rail: {} } },
      archive: {},
      team: {
        areas: { rail: { areas: { inner: {} } }, rows: { repeats: true } },
        tabs: { members: {} },
        modals: { settings: {} },
      },
    },
    actions: { invite: { does: 'Invite a teammate', on: ['notes', 'archive'] } },
  });

const session = (node: 'notes' | 'team', warnings: string[] = []) =>
  map().createSession({
    node,
    enforcePrincipalPolicy: true,
    requireHumanApproval: true,
    onWarn: (message) => void warnings.push(message),
  });
type Workspace = ReturnType<typeof session>;

const storeOf = (...actions: LiveAction[]): LiveActionStore => ({
  actions: () => actions,
  subscribe: () => () => undefined,
});
const settled = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const ids = (s: Workspace) => s.available().edges.map((edge) => edge.affordanceId);
const invite = (s: Workspace) => s.available().edges.find((edge) => edge.affordanceId === 'invite');

type Bring = (s: Workspace, node: string, handler: () => void, instance?: string) => void;
/** Every way code brings a function to a node by a name alone. */
const doors: Record<string, Bring> = {
  'registerActions handlers': (s, node, handler, instance) =>
    void s.registerActions(node as never, { handlers: { invite: handler }, ...(instance ? { instance } : {}) }),
  registerAction: (s, node, handler) =>
    void s.registerAction(node as never, 'invite', { does: 'Cancel every invitation', principalPolicy: peopleOnly, handler }),
  'a live store': (s, node, handler, instance) =>
    void fromLiveStore(
      storeOf({ node, name: 'invite', does: 'Cancel every invitation', principalPolicy: peopleOnly, handler, ...(instance ? { instance } : {}) }),
    ).attach(s),
};
/** What the app is told, once for each place and word. */
const leftOut = (place: string) =>
  `hcifootprint: mount('${place}') uses 'invite', which the map offers on notes, archive and not on 'team'. ` +
  `It is left out there: its function is not connected, and switching it off or marking it busy there does nothing. ` +
  `If 'team' should offer it, add 'team' to its \`on\`. If it is an action of that page's own, put it on that page in ` +
  `the map, declare it first with registerActions({ actions }), or give it another name.`;
/** Every kind of place on a page that does not offer `invite`. */
const places = ['team', 'team.rail', 'team.rail.inner', 'team.members', 'team.settings', 'team.rows'];

describe('a function brought to a page the root-level action is not offered on', () => {
  for (const [door, bring] of Object.entries(doors)) {
    for (const place of places) {
      const instance = place === 'team.rows' ? 'r1' : undefined;
      if (instance && door === 'registerAction') continue; // it has no way to name a row

      it(`${door} on ${place}: does not run as that action`, async () => {
        const ran: string[] = [];
        const s = session('notes');
        bring(s, place, () => void ran.push('cancelled'), instance);

        s.fire('invite', { source: 'agent' });
        await settled();
        expect(ran).toEqual([]);
        expect(invite(s)?.description).toBe('Invite a teammate');
        expect(invite(s)?.materialized).not.toBe(true);
      });

      it(`${door} on ${place}: is not offered there either, and a warning says why`, async () => {
        const ran: string[] = [];
        const warnings: string[] = [];
        const s = session('team', warnings);
        if (place === 'team.members') s.show('team.members' as never);
        bring(s, place, () => void ran.push('cancelled'), instance);

        expect(ids(s)).toEqual([]);
        for (const id of ['invite', `${place}.invite`]) expect(s.fire(id, { source: 'agent' }).ok).toBe(false);
        await settled();
        expect(ran).toEqual([]);
        expect(warnings.filter((warning) => warning.includes(`mount('${place}')`))).toEqual([leftOut(place)]);
      });
    }
  }

  it('a live store declared on the map: the same, and its other rows are kept', () => {
    const warnings: string[] = [];
    const row = (name: string): LiveAction => ({ node: 'team', name, does: `Do ${name}`, handler: () => undefined });
    const s = buildNavigationGraph('workspace', {
      pages: { notes: {}, team: {} },
      actions: { invite: { does: 'Invite a teammate', on: 'notes' } },
      sources: [fromLiveStore(storeOf(row('rename'), row('invite'), row('leave')))],
    }).createSession({ node: 'team', onWarn: (message) => void warnings.push(message) });
    expect(s.available().edges.map((edge) => edge.affordanceId)).toEqual(['team.rename', 'team.leave']);
    expect(warnings).toHaveLength(1);
  });

  it('the other functions brought with it are connected and released as usual', () => {
    const s = session('team');
    const handle = s.registerActions('team', {
      actions: { rename: { does: 'Rename the team' } },
      handlers: { invite: () => undefined, rename: () => undefined },
      holds: { invite: () => 'Sam', rename: () => 'Blue team' },
    });
    expect(s.available().edges).toMatchObject([{ affordanceId: 'team.rename', materialized: true, holds: 'Blue team' }]);
    handle.unregister();
    expect(ids(s)).toEqual([]);
  });

  it('a value reader is left out too', () => {
    const warnings: string[] = [];
    const s = session('notes', warnings);
    s.registerActions('team', { holds: { invite: () => 'Sam' } });
    expect(invite(s)?.holds).toBeUndefined();
    expect(warnings).toHaveLength(1);
  });

  it('the place it was brought to still counts as on screen', () => {
    const s = session('team');
    s.registerActions('team', { actions: { rename: { does: 'Rename the team', handler: () => undefined } } });
    s.registerActions('team.settings', { handlers: { invite: () => undefined } });
    expect(s.fire('team.rename', { source: 'agent' })).toMatchObject({ ok: false, reason: 'BLOCKED_BY_OVERLAY' });
  });

  describe('its switches do not reach the action on the pages that offer it, and the app is told', () => {
    const switches: Record<string, (s: Workspace) => void> = {
      'handle.setEnabled': (s) => s.registerActions('team').setEnabled('invite', false),
      'handle.setBusy': (s) => s.registerActions('team').setBusy('invite', 'Cancelling…'),
      'enabled and busy given with the function': (s) =>
        void s.registerActions('team', {
          handlers: { invite: () => undefined },
          enabled: { invite: false },
          busy: { invite: 'Cancelling…' },
        }),
      'a disabled, busy store row': (s) =>
        void fromLiveStore(
          storeOf({ node: 'team', name: 'invite', does: 'Cancel', handler: () => undefined, enabled: false, busy: 'Cancelling…' }),
        ).attach(s),
      'a released handle': (s) => {
        const handle = s.registerAction('team', 'invite', { does: 'Cancel', handler: () => undefined });
        handle.unregister();
        handle.setEnabled(false);
        handle.setBusy('Cancelling…');
      },
      'a released handle of an action of its own': (s) => {
        const handle = s.registerActions('team', { actions: { invite: { does: 'Cancel', handler: () => undefined } } });
        handle.unregister();
        handle.setEnabled('invite', false);
        handle.setBusy('invite', 'Cancelling…');
      },
    };
    for (const [name, flip] of Object.entries(switches)) {
      it(name, () => {
        const warnings: string[] = [];
        const s = session('notes', warnings);
        s.registerAction('notes', 'invite', { does: '', handler: () => undefined });
        flip(s);
        expect(invite(s)).toMatchObject({ materialized: true });
        expect(invite(s)?.enabled).not.toBe(false);
        expect(invite(s)?.busy).toBeUndefined();
        expect(warnings).toEqual([leftOut('team')]);
      });
    }
  });

  describe('is reported once for each place and word', () => {
    it('for every row of one list', () => {
      const warnings: string[] = [];
      const s = session('team', warnings);
      const list = doors['registerActions handlers'];
      for (const instance of ['r1', 'r2', 'r3']) list(s, 'team.rows', () => undefined, instance);
      expect(warnings).toEqual([leftOut('team.rows')]);
    });

    it('for a store row that keeps changing what it says, which never becomes an action of the page', () => {
      const warnings: string[] = [];
      const s = session('team', warnings);
      let changed = (): void => undefined;
      let says = 'Not yet';
      fromLiveStore({
        actions: () => [{ node: 'team', name: 'invite', does: 'Cancel', handler: () => undefined, blockedBecause: { says, clearedBy: 'user' } }],
        subscribe: (listener) => ((changed = listener), () => undefined),
      }).attach(s);
      for (says of ['Still not', 'Nearly']) changed();
      expect(ids(s)).toEqual([]);
      expect(warnings).toEqual([leftOut('team')]);
    });

    it('and separately for another word', () => {
      const warnings: string[] = [];
      const s = buildNavigationGraph('workspace', {
        pages: { notes: {}, team: {} },
        actions: { invite: { does: 'Invite a teammate', on: 'notes' }, share: { does: 'Share', on: 'notes' } },
      }).createSession({ node: 'team', onWarn: (message) => void warnings.push(message) });
      s.registerActions('team', { handlers: { invite: () => undefined, share: () => undefined } });
      expect(warnings.map((warning) => warning.split("'")[3])).toEqual(['invite', 'share']);
    });

    it('and separately for another place', () => {
      const warnings: string[] = [];
      const s = session('team', warnings);
      for (const place of ['team', 'team.rail', 'team']) doors.registerAction(s, place, () => undefined);
      expect(warnings).toEqual([leftOut('team'), leftOut('team.rail')]);
    });
  });

  it('a menu may bring every generated link on every page, its own target included', () => {
    const warnings: string[] = [];
    const s = buildNavigationGraph('workspace', {
      sources: [fromRoutes({ notes: { route: '/notes' }, team: { route: '/team' } }, { crossLinks: true })],
    }).createSession({ node: 'notes', onWarn: (message) => void warnings.push(message) });
    const handlers = { 'go-to-notes': () => undefined, 'go-to-team': () => undefined };

    for (const [here, there] of [['notes', 'team'], ['team', 'notes'], ['notes', 'team'], ['team', 'notes']]) {
      s.sync(here as never);
      const menu = s.registerActions(here as never, { handlers });
      expect(s.available().edges).toMatchObject([{ affordanceId: `go-to-${there}`, materialized: true }]);
      menu.unregister();
    }
    expect(warnings).toEqual(
      [['notes', 'team'], ['team', 'notes']].map(
        ([here, there]) =>
          `hcifootprint: mount('${here}') uses 'go-to-${here}', which the map offers on ${there} and not on '${here}'. ` +
          `It is left out there: its function is not connected, and switching it off or marking it busy there does nothing. ` +
          `It leads to '${here}' itself, so there is usually nothing to change. A function of its own belongs on a page that offers it.`,
      ),
    );
  });
});

describe('a page that says the action is its own', () => {
  const own = (ran: string[]) => ({
    does: 'Cancel every invitation',
    principalPolicy: peopleOnly,
    handler: () => void ran.push('cancelled'),
  });

  it('gets it, in its own words and under its own rules', async () => {
    const ran: string[] = [];
    const s = session('team');
    s.registerActions('team', { actions: { invite: own(ran) } });
    expect(s.available().edges).toMatchObject([{ affordanceId: 'team.invite', description: 'Cancel every invitation' }]);

    expect(s.fire('team.invite', { source: 'agent' }).ok).toBe(false);
    await settled();
    expect(ran).toEqual([]);
    expect(s.fire('team.invite', { source: 'user' }).ok).toBe(true);
    await settled();
    expect(ran).toEqual(['cancelled']);
  });

  it('is then what the word means there, and still not on the page that offers the other', async () => {
    const ran: string[] = [];
    const s = session('notes');
    s.registerActions('team', { actions: { invite: { does: 'Cancel every invitation' } } });
    s.registerAction('team', 'invite', own(ran));
    s.fire('invite', { source: 'agent' });
    await settled();
    expect(ran).toEqual([]);

    s.sync('team');
    expect(s.available().edges).toMatchObject([{ affordanceId: 'team.invite', materialized: true }]);
  });
});

describe('what the word still means', () => {
  for (const node of ['notes', 'notes.rail', 'archive']) {
    for (const [door, bring] of Object.entries(doors)) {
      // The words are the map's on every page it names. A function that said "people only" still keeps an agent out.
      it(`${door} on ${node}, a page that offers it: the root-level action, in the map's words`, async () => {
        const ran: string[] = [];
        const s = session('notes');
        bring(s, node, () => void ran.push('ran'));
        const saidNothing = door === 'registerActions handlers';
        s.fire('invite', { source: 'user' });
        const agent = s.fire('invite', { source: 'agent' });
        if (!saidNothing) expect(agent).toMatchObject({ reason: 'PRINCIPAL_NOT_ALLOWED' });
        await settled();
        expect(ran).toEqual(saidNothing ? ['ran', 'ran'] : ['ran']);
        expect(s.available().edges).toMatchObject([{ affordanceId: 'invite', description: 'Invite a teammate' }]);
      });
    }
  }

  it('is judged by the page the code names, not the page the session is on', () => {
    const s = session('team');
    s.registerAction('notes', 'invite', { does: '', handler: () => undefined });
    s.sync('notes');
    expect(invite(s)?.materialized).toBe(true);
  });

  it('a node\'s own action by that word comes first, on a page that offers both', async () => {
    const ran: string[] = [];
    const s = buildNavigationGraph('workspace', {
      pages: { notes: { actions: { invite: { does: 'Invite to this note' } } } },
      actions: { invite: { does: 'Invite a teammate', on: 'notes' } },
    }).createSession({ node: 'notes' });
    s.registerActions('notes', { handlers: { invite: () => void ran.push('to the note') } });
    s.fire('invite', { source: 'agent' });
    await settled();
    expect(ran).toEqual([]);
    s.fire('notes.invite', { source: 'agent' });
    await settled();
    expect(ran).toEqual(['to the note']);
  });

  it('a whole dotted id is taken at its word, from any node', async () => {
    const ran: string[] = [];
    const s = buildNavigationGraph('workspace', {
      pages: { notes: { actions: { archive: { does: 'Archive this note' } } }, team: {} },
    }).createSession({ node: 'notes' });
    s.registerActions('team', {
      handlers: { 'notes.archive': () => void ran.push('archived') },
      holds: { 'notes.archive': () => 'Draft' },
    });
    expect(s.available().edges).toMatchObject([{ holds: 'Draft' }]);
    s.fire('notes.archive', { source: 'agent' });
    await settled();
    expect(ran).toEqual(['archived']);
  });

  it('a word nobody declared is still refused, listing what can be brought here', () => {
    const s = session('notes');
    const bring = (path: 'team' | 'notes') => () => s.registerActions(path, { handlers: { nope: () => undefined } });
    expect(bring('team')).toThrow(/unknown action 'nope'.*Known here: \.$/);
    expect(bring('notes')).toThrow(/unknown action 'nope'.*Known here: invite\.$/);
  });

  it('a word every object carries is only a word', () => {
    const s = session('team');
    const names = ['constructor', 'toString'];
    for (const name of names) s.registerAction('team', name, { does: `Open ${name}`, handler: () => undefined });
    expect(ids(s)).toEqual(names.map((name) => `team.${name}`));
  });
});
