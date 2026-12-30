/**
 * The panel derivations, fed by a REAL session — because the one thing they
 * must never do is describe a field the API did not send.
 */
import { describe, expect, it } from 'vitest';
import { NAMED_TICKET_ID } from '../app/tickets.js';
import { bootDesk, flush } from '../desk/fixture.js';
import { backlogOf } from './backlog.js';
import { rackOf } from './rack.js';
import { receiptOf } from './receipts.js';

describe('the tool rack renders what came back, and only that', () => {
  it('omits a marker whose field the session did not return', async () => {
    const desk = await bootDesk();
    const rack = rackOf(desk.session.available());
    expect(rack.from).toBe('available()');

    const compose = rack.rows.find((row) => row.id === 'desk.open-compose');
    expect(compose?.markers).toContainEqual({ label: 'materialized', value: 'true', wanting: false });
    // Nothing said this edge is disabled, so no `enabled` chip exists at all —
    // printing `enabled: true` would be the app inventing a fact.
    expect(compose?.markers.some((marker) => marker.label === 'enabled')).toBe(false);
    expect(compose?.markers.some((marker) => marker.label === 'guardUnevaluated')).toBe(false);
  });

  it('names the gesture, the instance count and where the count came from', async () => {
    const desk = await bootDesk();
    const rows = rackOf(desk.session.available()).rows;
    const archive = rows.find((row) => row.id === 'desk.inbox.tickets.archive-ticket');
    expect(archive?.markers).toContainEqual({ label: 'gesture', value: 'element' });
    expect(archive?.markers).toContainEqual({ label: 'instances', value: '50' });
    expect(archive?.markers).toContainEqual({ label: 'enumeration', value: 'selector', wanting: false });
    expect(archive?.node).toBe('desk.inbox.tickets');
  });

  it('answers about the ACTION, not the row — and the app prints that unimproved', async () => {
    const desk = await bootDesk();
    const rows = rackOf(desk.session.available()).rows;
    const archive = rows.find((row) => row.id === 'desk.inbox.tickets.archive-ticket');
    // Every row IS wired — under its own instance key ('…archive-ticket[t-51]').
    // available() answers about the affordance id, which has no bare
    // registration, so it says materialized:false and offers no `enabled`
    // marker at all. The rack prints that as it came: dressing it up would be
    // the app asserting something the session never returned. Per-row truth
    // arrives where it is actually known — in the fire receipt (TOOL_DISABLED
    // for an unanswered ticket, performed once it has been answered).
    expect(archive?.markers).toContainEqual({ label: 'materialized', value: 'false', wanting: true });
    expect(archive?.markers.some((marker) => marker.label === 'enabled')).toBe(false);
    const perRow = desk.session.fire('desk.inbox.tickets.archive-ticket', {
      source: 'user',
      instance: NAMED_TICKET_ID,
    });
    expect(perRow.ok).toBe(false);
    if (perRow.ok) return;
    expect(perRow.reason).toBe('TOOL_DISABLED');
  });

  it('carries the tab gesture on the switch nobody wired', async () => {
    const desk = await bootDesk();
    const rows = rackOf(desk.session.available()).rows;
    const tab = rows.find((row) => row.id === 'desk.switch-to-archive');
    expect(tab?.markers).toContainEqual({ label: 'gesture', value: 'tab' });
    expect(tab?.markers).toContainEqual({ label: 'materialized', value: 'false', wanting: true });
  });
});

describe('the backlog says WHICH wiring is missing', () => {
  it('puts what was asked for in vain into groups, the biggest first', async () => {
    const desk = await bootDesk();
    const agent = desk.list.agent();
    agent.look();
    for (const action of ['desk.switch-to-archive', 'desk.switch-to-archive', 'desk.switch-to-inbox']) await agent.ask(action);
    await agent.ask('desk.inbox.tickets.archive-ticket', { instance: NAMED_TICKET_ID });
    await agent.ask('desk.fly');
    await flush();
    expect(backlogOf(desk.refusals, desk.session.gaps())).toEqual([
      { gesture: 'tab', reason: 'NOT_MATERIALIZED', count: 3, actions: ['desk.switch-to-archive', 'desk.switch-to-inbox'] },
      { gesture: 'none', reason: 'no such action', count: 1, actions: ['desk.fly'] },
      // A button that is off has a gesture too. But it is wired, so nobody has to do anything about that.
      { gesture: 'none', reason: 'TOOL_DISABLED', count: 1, actions: ['desk.inbox.tickets.archive-ticket'] },
    ]);
  });

  it('has what a person did not get too, and counts nothing twice', async () => {
    const desk = await bootDesk();
    const parse = () => {
      throw new Error('There is no such stamp.');
    };
    desk.session.registerActions('desk', { actions: { stamp: { does: 'Stamp it', input: { parse }, handler: () => undefined } } });
    await flush();
    const agent = desk.list.agent();
    agent.look();
    await agent.ask('desk.inbox.tickets.reply-to-ticket', { instance: 't-3' }); // no message
    await agent.ask('desk.stamp', { payload: 'blue' }); // its own checker says no: this stands in both records
    desk.store.commands.openCompose();
    desk.store.mountControl('compose-modal');
    await flush();
    desk.session.fire('desk.compose.send-message', { source: 'user', invoke: false }); // with an empty draft
    expect(backlogOf(desk.refusals, desk.session.gaps())).toEqual([
      { gesture: 'none', reason: 'does not fit', count: 1, actions: ['desk.inbox.tickets.reply-to-ticket'] },
      { gesture: 'none', reason: 'GUARD_FAILED', count: 1, actions: ['desk.compose.send-message'] },
      { gesture: 'none', reason: 'PAYLOAD_INVALID', count: 1, actions: ['desk.stamp'] },
    ]);
  });

  it('is empty when everybody got what they asked for', async () => {
    const desk = await bootDesk();
    expect(backlogOf(desk.refusals, desk.session.gaps())).toEqual([]);
  });
});

describe('receipts quote the trail', () => {
  it('say who did what to which row, how it ended, and what it has changed', async () => {
    const desk = await bootDesk();
    const agent = desk.list.agent();
    agent.look();
    await agent.ask('desk.inbox.tickets.reply-to-ticket', { instance: NAMED_TICKET_ID, payload: { message: 'On it.' } });
    expect(desk.trail.steps().map(receiptOf).at(-1)).toMatchObject({
      who: 'agent',
      what: `desk.inbox.tickets.reply-to-ticket[${NAMED_TICKET_ID}]`,
      ended: 'done',
      notes: ['changed: repliedCount, lastRepliedTo'],
    });
  });

  it('say whose yes it was', async () => {
    const desk = await bootDesk();
    desk.store.commands.archive('t-1');
    desk.store.commands.switchTab('archive');
    desk.store.mountControl('archive-panel');
    await flush();
    const agent = desk.list.agent();
    agent.look();
    await (await agent.ask('desk.archive.clear-archive')).yes?.();
    expect(desk.trail.steps().map(receiptOf).at(-1)).toMatchObject({
      what: 'desk.archive.clear-archive',
      notes: ['yes: user', 'changed: archivedCount'],
    });
  });

  it('are there for a click of a person too', async () => {
    const desk = await bootDesk();
    desk.session.fire('desk.open-compose', { source: 'user', invoke: false }); // what the sensor of the page does with a click
    desk.store.commands.openCompose();
    await flush();
    expect(desk.trail.steps().map(receiptOf).at(-1)).toMatchObject({ who: 'user', what: 'desk.open-compose', ended: 'done', notes: ['changed: composeOpen'] });
  });

  it('say why when something went wrong, and when nobody knows all of it', () => {
    const step = { id: 'a#1', action: 'a', at: 0, by: { kind: 'agent' as const, saidBy: 'app' as const }, reads: [], entries: [], changed: [] };
    expect(receiptOf({ ...step, ended: 'failed', why: 'No line', incomplete: ['changed'] }).notes).toEqual(['not all that changed is known', 'why: No line']);
  });
});
