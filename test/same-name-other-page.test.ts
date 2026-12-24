/**
 * One word, two pages. A root-level action has a one-word name and a list of
 * pages; another page can have an action of its own by that word. A function
 * must never run under a description it was not written for, so on any node the
 * word means the root-level action only where the map offers it.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph, fromLiveStore } from '../src/index.js';
import type { LiveAction, LiveActionStore } from '../src/index.js';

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

const own = (ran: string[]) => ({
  does: 'Cancel every invitation',
  principalPolicy: { mayInvoke: ['human' as const], requiresHumanApproval: true },
  handler: () => void ran.push('cancelled'),
});

const storeOf = (...actions: LiveAction[]): LiveActionStore => ({
  actions: () => actions,
  subscribe: () => () => undefined,
});

type Add = (s: Workspace, node: string, ran: string[], instance?: string) => void;
/** Every way an app can give a node an action of its own. */
const doors: Record<string, Add> = {
  registerActions: (s, node, ran, instance) =>
    void s.registerActions(node as never, { actions: { invite: own(ran) }, ...(instance ? { instance } : {}) }),
  registerAction: (s, node, ran) => void s.registerAction(node as never, 'invite', own(ran)),
  'a live store': (s, node, ran, instance) =>
    void fromLiveStore(storeOf({ node, name: 'invite', ...own(ran), ...(instance ? { instance } : {}) })).attach(s),
};
/** Every kind of place, off the pages that offer `invite`. */
const places = ['team', 'team.rail', 'team.rail.inner', 'team.members', 'team.settings', 'team.rows'];

const settled = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('another page has an action of its own by the same word', () => {
  for (const [door, add] of Object.entries(doors)) {
    for (const place of places) {
      const instance = place === 'team.rows' ? 'r1' : undefined;
      if (instance && door === 'registerAction') continue; // it has no way to name a row

      it(`${door} on ${place}: the root-level action does not run it`, async () => {
        const ran: string[] = [];
        const s = session('notes');
        add(s, place, ran, instance);

        s.fire('invite', { source: 'agent' });
        await settled();

        expect(ran).toEqual([]);
        expect(s.available().edges.find((edge) => edge.affordanceId === 'invite')).toMatchObject({
          description: 'Invite a teammate',
          materialized: false,
        });
      });

      it(`${door} on ${place}: it is served there in its own words, under its own rules`, async () => {
        const ran: string[] = [];
        const s = session('team');
        if (place === 'team.members') s.show('team.members' as never);
        add(s, place, ran, instance);
        const id = `${place}.invite`;

        expect(s.available().edges.find((edge) => edge.affordanceId === id)?.description).toBe('Cancel every invitation');
        const row = instance ? { instance } : {};
        expect(s.fire(id, { source: 'agent', ...row }).ok).toBe(false);
        await settled();
        expect(ran).toEqual([]);

        expect(s.fire(id, { source: 'user', ...row }).ok).toBe(true);
        await settled();
        expect(ran).toEqual(['cancelled']);
      });
    }
  }

  it('a live store declared on the map keeps the two apart as well', async () => {
    const ran: string[] = [];
    const s = buildNavigationGraph('workspace', {
      pages: { notes: {}, team: {} },
      actions: { invite: { does: 'Invite a teammate', on: 'notes' } },
      sources: [fromLiveStore(storeOf({ node: 'team', name: 'invite', ...own(ran) }))],
    }).createSession({ node: 'notes' });

    s.fire('invite', { source: 'agent' });
    await settled();
    expect(ran).toEqual([]);
  });

  it('greying out or marking busy the page\'s own action leaves the root-level one alone', () => {
    const s = session('notes');
    s.registerAction('notes', 'invite', { does: '', handler: () => undefined });
    const theirs = s.registerAction('team', 'invite', own([]));
    const invite = () => s.available().edges.find((edge) => edge.affordanceId === 'invite');

    theirs.setEnabled(false);
    theirs.setBusy('Cancelling…');
    expect(invite()?.enabled).not.toBe(false);
    expect(invite()?.busy).toBeUndefined();

    // Released, the name means nothing on that page. It does not fall back to the other page's action.
    theirs.unregister();
    expect(() => theirs.setEnabled(false)).toThrow(/unknown action 'invite'/);
    expect(invite()?.enabled).not.toBe(false);
  });
});

describe('a function brought without words of its own, where the action is not offered', () => {
  const refusal =
    /The map offers 'invite' on notes, archive, not on 'team'\. Register there, or add 'team' to its `on`\./;

  it('is refused, and told where the action is offered', () => {
    const s = session('notes');
    expect(() => s.registerActions('team.rail', { handlers: { invite: () => undefined } })).toThrow(refusal);
    expect(() => s.registerAction('team', 'invite', { does: '', handler: () => undefined })).toThrow(refusal);
  });

  it('is refused for a value reader too', () => {
    expect(() => session('notes').registerActions('team', { holds: { invite: () => 'Sam' } })).toThrow(refusal);
  });

  it('is not listed as known there', () => {
    const s = session('notes');
    const known = (path: 'team' | 'notes') => {
      try {
        s.registerActions(path, { handlers: { nope: () => undefined } });
      } catch (error) {
        return String(error);
      }
      return 'accepted';
    };
    expect(known('team')).not.toContain('invite');
    expect(known('notes')).toMatch(/Known here: invite\./);
    expect(known('notes')).not.toContain('The map offers');
  });

  it('says nothing about pages where the page does offer it', () => {
    const blank = () => session('notes').registerActions('notes', { actions: { invite: { does: ' ' } } });
    expect(blank).toThrow(/'notes\.invite' needs a 'does'\.$/);
  });

  it('leaves nothing half registered behind', async () => {
    const ran: string[] = [];
    const s = session('notes');
    expect(() =>
      s.registerActions('team', { handlers: { invite: () => void ran.push('ran') } }),
    ).toThrow();
    s.fire('invite', { source: 'agent' });
    await settled();
    expect(ran).toEqual([]);
  });
});

describe('what the word still means', () => {
  const invited = async (s: Workspace, ran: string[]) => {
    s.fire('invite', { source: 'agent' });
    await settled();
    return ran;
  };

  for (const node of ['notes', 'notes.rail', 'archive']) {
    it(`on ${node}, a page that offers it, the root-level action`, async () => {
      for (const bind of [
        (s: Workspace, handler: () => void) => void s.registerActions(node as never, { handlers: { invite: handler } }),
        (s: Workspace, handler: () => void) => void s.registerAction(node as never, 'invite', { does: '', handler }),
        (s: Workspace, handler: () => void) =>
          void fromLiveStore(storeOf({ node, name: 'invite', does: 'Invite a teammate', handler })).attach(s),
      ]) {
        const ran: string[] = [];
        const s = session('notes');
        bind(s, () => void ran.push('invited'));
        expect(await invited(s, ran)).toEqual(['invited']);
        expect(s.available().edges.map((edge) => edge.affordanceId)).toEqual(['invite']);
      }
    });
  }

  it('a whole dotted name is taken at its word, from any node', async () => {
    const ran: string[] = [];
    const s = buildNavigationGraph('workspace', {
      pages: { notes: { actions: { archive: { does: 'Archive this note' } } }, team: {} },
    }).createSession({ node: 'notes' });
    s.registerActions('team', { handlers: { 'notes.archive': () => void ran.push('archived') } });
    s.fire('notes.archive', { source: 'agent' });
    await settled();
    expect(ran).toEqual(['archived']);
  });

  it('a word every object carries is only a word', () => {
    const s = session('team');
    const names = ['constructor', 'toString'];
    for (const name of names) s.registerAction('team', name, { does: `Open ${name}`, handler: () => undefined });
    expect(s.available().edges.map((edge) => edge.affordanceId)).toEqual(names.map((name) => `team.${name}`));
  });
});
