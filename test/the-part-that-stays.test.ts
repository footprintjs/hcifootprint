/** Two parts of a page bring a function for the same action, such as a Save button on top and one below. One leaves. */
import { describe, expect, it } from 'vitest';
import { contextful, defineJourneyMap } from '../src/index.js';
import { agentPress } from './agent-press.js';

const later = () => new Promise((resolve) => setImmediate(resolve));
const page = () => {
  const row = { repeats: true, instances: () => ['A', 'B'], actions: { open: { does: 'Opens a row' } } };
  const session = defineJourneyMap('shop', {
    pages: { desk: { actions: { save: { does: 'Saves' } }, areas: { row } } },
  }).createSession({ node: 'desk', state: {}, onWarn: () => {} });
  const ran: string[] = [];
  const says = (word: string) => () => void ran.push(word);
  const press = async (action: string, { source, ...row }: { source: string; instance?: string }) => {
    const { ok } = source === 'agent' ? agentPress(session, action, row) : session.fire(action, { source, ...row } as never);
    await later();
    return ok;
  };
  return { session, ran, says, press };
};

describe('the part that stays', () => {
  it.each(['user', 'agent'])('still does its work after the other one has left, for a press by the %s', async (source) => {
    const { session, ran, says, press } = page();
    session.registerActions('desk', { handlers: { save: says('top') } });
    const foot = session.registerActions('desk', { handlers: { save: says('foot') } });
    foot.unregister();
    expect(await press('desk.save', { source })).toBe(true);
    expect(ran).toEqual(['top']);
  });

  it('does so in a list, for its own row', async () => {
    const { session, ran, says, press } = page();
    session.registerActions('desk.row', { instance: 'A', handlers: { open: says('A, on top') } });
    const foot = session.registerActions('desk.row', { instance: 'A', handlers: { open: says('A, below') } });
    session.registerActions('desk.row', { instance: 'B', handlers: { open: says('B') } });
    foot.unregister();
    await press('desk.row.open', { source: 'user', instance: 'A' });
    await press('desk.row.open', { source: 'agent', instance: 'B' });
    expect(ran).toEqual(['A, on top', 'B']);
  });

  it('does so through every way in, also with a function that notes its own calls', async () => {
    const { session, ran, says, press } = page();
    session.registerHandlers({ group: 'top', handlers: { 'desk.save': contextful(says('top')) } });
    const newer = [
      session.registerHandlers({ group: 'foot', handlers: { 'desk.save': says('foot') } }),
      session.registerAction('desk', 'save', { does: 'Saves', handler: says('one') }),
      session.registerActions('desk', { actions: { save: { does: 'Saves', handler: says('declared') } } } as never),
    ];
    for (const part of newer.reverse()) {
      await press('desk.save', { source: 'user' });
      part.unregister();
    }
    await press('desk.save', { source: 'user' });
    expect(ran).toEqual(['declared', 'one', 'foot', 'top']);
  });

  describe.each([['registerActions', 'its handle'], ['registerActions', 'its name'], ['registerHandlers', 'its handle'], ['registerHandlers', 'its name']] as const)('with what its own part says of it, through %s, when the other one leaves by %s', (door, by) => {
    /** Brings a function for Save. Gives back the handle, with the name of the button filled in. */
    function twoParts() {
      const { session, ran, says } = page();
      const bring = (group: string) => {
        const id = door === 'registerActions' ? 'save' : 'desk.save';
        const handlers = { [id]: says(group) };
        const handle = door === 'registerActions' ? session.registerActions('desk', { handlers } as never) : { ...session.registerHandlers({ group, handlers }), id: group };
        const leave = () => void (by === 'its handle' ? handle.unregister() : session.unregisterGroup(handle.id));
        return { off: () => handle.setEnabled(id, false), on: () => handle.setEnabled(id, true), busy: (word?: string) => handle.setBusy(id, word), leave };
      };
      const save = () => session.available().edges.find(({ affordanceId }) => affordanceId === 'desk.save');
      const byAgent = () => agentPress(session, 'desk.save');
      return { ran, save, byAgent, top: bring('top'), foot: bring('foot') };
    }

    it('is off for an agent, and busy, as its part has said meanwhile', () => {
      const { ran, save, byAgent, top, foot } = twoParts();
      top.off();
      foot.on();
      top.busy('Saving…');
      foot.leave();
      expect(byAgent()).toMatchObject({ ok: false, reason: 'TOOL_DISABLED' });
      expect(save()).toMatchObject({ enabled: false, busy: 'Saving…' });
      expect(ran).toEqual([]);
    });

    it('hears nothing any more from the part that has left', () => {
      const { save, byAgent, top, foot } = twoParts();
      top.off();
      top.busy('Saving…');
      foot.leave();
      foot.on();
      foot.busy();
      expect(save()).toMatchObject({ enabled: false, busy: 'Saving…' });
      expect(byAgent()).toMatchObject({ ok: false, reason: 'TOOL_DISABLED' });
    });

    it('is still heard itself', () => {
      const { save, byAgent, top, foot } = twoParts();
      foot.leave();
      top.off();
      top.busy('Saving…');
      expect(save()).toMatchObject({ enabled: false, busy: 'Saving…' });
      expect(byAgent()).toMatchObject({ ok: false, reason: 'TOOL_DISABLED' });
    });
  });

  it('is heard also where the page uses both ways in', () => {
    const { session, says } = page();
    session.registerActions('desk', { handlers: { save: says('dialog') } });
    session.registerHandlers({ group: 'bar', handlers: { 'desk.save': says('bar') } }).setEnabled('desk.save', false);
    expect(agentPress(session, 'desk.save')).toMatchObject({ ok: false, reason: 'TOOL_DISABLED' });
  });

  it('leaves nothing behind when all have left', async () => {
    const { session, ran, says } = page();
    const parts = ['top', 'foot'].map((word) => session.registerActions('desk', { handlers: { save: says(word) } }));
    for (const part of parts) part.unregister();
    expect(agentPress(session, 'desk.save').ok).toBe(false);
    expect(ran).toEqual([]);
  });
});
