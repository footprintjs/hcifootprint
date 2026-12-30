/**
 * The panel wall.
 *
 * THE LAW OF THIS FILE: no panel states a fact the session or the one list did not return. Every
 * number, marker, refusal and receipt below is read from a live call — and each
 * panel header names the call it came from, so anything on screen can be checked
 * against the API by hand. Where a field was absent, nothing is rendered: an
 * absent marker is information too.
 */
import { identityOf } from '../app/actions.js';
import type { Desk } from '../desk/wiring.js';
import { offersIn } from '../desk/words.js';
import { backlogOf } from '../panels/backlog.js';
import { rackOf } from '../panels/rack.js';
import { receiptOf } from '../panels/receipts.js';
import { useSessionTick } from './hooks.js';

const RECENT = 12;

export function PanelWall({ desk }: { desk: Desk }): React.JSX.Element {
  // One subscription for the whole wall: every panel below re-reads the live
  // API on each session event, so nothing here can be a beat stale.
  useSessionTick(desk);
  return (
    <div className="wall">
      <LookPanel desk={desk} />
      <SourcesPanel desk={desk} />
      <ToolRackPanel desk={desk} />
      <BacklogPanel desk={desk} />
      <ReceiptsPanel desk={desk} />
    </div>
  );
}

function LookPanel({ desk }: { desk: Desk }): React.JSX.Element {
  // A new assistant, as each message gets one. To make it and let it look changes nothing.
  const look = desk.list.agent().look();
  return (
    <section className="panel">
      <h2>
        What an assistant reads first <code>look()</code>
      </h2>
      <pre className="brief">{offersIn(look)}</pre>
      <details>
        <summary>all of it, as the model gets it</summary>
        <pre className="call">{JSON.stringify(look, null, 2)}</pre>
      </details>
      <p className="meta">
        node <code>{desk.session.node}</code> · cursor version <code>{desk.session.version}</code> · structure
        version <code>{desk.session.structureVersion}</code>
      </p>
    </section>
  );
}

function SourcesPanel({ desk }: { desk: Desk }): React.JSX.Element {
  const published = desk.store.actions();
  const publishedIds = [...new Set(published.map((action) => `${action.node}.${action.name}`))].sort();
  const offered = new Set(desk.session.available().edges.map((edge) => edge.affordanceId));
  const notServedHere = publishedIds.filter((id) => !offered.has(id));

  return (
    <section className="panel">
      <h2>
        The live source <code>store.actions()</code> vs <code>available()</code>
      </h2>
      <p className="meta">
        the store publishes <strong>{published.length}</strong> actions right now (
        {publishedIds.length} distinct, the rest are rows) · the session offers{' '}
        <strong>{offered.size}</strong> at this position · sources{' '}
        <strong>{desk.sourcesAttached() ? 'attached' : 'detached'}</strong> ·{' '}
        {desk.structureBeats.length} structure {desk.structureBeats.length === 1 ? 'beat' : 'beats'}
      </p>
      {notServedHere.length > 0 ? (
        <p className="meta">
          published but not served here: {notServedHere.map((id) => <code key={id}>{id}</code>)} — they live on
          another page, inside a hidden tab, or behind the open modal.
        </p>
      ) : null}
      <div className="row-actions">
        <button type="button" onClick={() => desk.detachSources()} disabled={!desk.sourcesAttached()}>
          detachSources()
        </button>
        <button type="button" onClick={() => desk.reattachSources()} disabled={desk.sourcesAttached()}>
          fromLiveStore(store).attach(session)
        </button>
      </div>
      <details>
        <summary>the identities the store is publishing</summary>
        <ul className="ids">
          {published.slice(0, 24).map((action) => (
            <li key={identityOf(action)}>
              <code>{identityOf(action)}</code>
              {action.handler ? '' : ' — no handler'}
            </li>
          ))}
          {published.length > 24 ? <li className="meta">…and {published.length - 24} more</li> : null}
        </ul>
      </details>
    </section>
  );
}

function ToolRackPanel({ desk }: { desk: Desk }): React.JSX.Element {
  const rack = rackOf(desk.session.available());
  return (
    <section className="panel">
      <h2>
        What the session offers <code>available()</code>
      </h2>
      {rack.rows.length === 0 ? <p className="meta">Nothing is offered here.</p> : null}
      <ul className="rack">
        {rack.rows.map((row) => (
          <li key={row.id}>
            <div className="rack-head">
              <code>{row.id}</code>
              <span className="role">{row.role}</span>
            </div>
            <p className="does">{row.does}</p>
            <p className="chips">
              {row.markers.map((marker) => (
                <span className={marker.wanting ? 'chip want' : 'chip'} key={marker.label}>
                  {marker.label}: {marker.value}
                </span>
              ))}
            </p>
          </li>
        ))}
      </ul>
      <p className="note">
        Markers describe the ACTION id. A ticket row is wired per instance
        (<code>…reply-to-ticket[t-51]</code>), which the bare id knows nothing about — so a rows-only action reads
        <code> materialized: false</code> here while its rows fire perfectly. Per-row truth shows up where it is
        known: in the answer to whoever asks for that row.
      </p>
    </section>
  );
}

function BacklogPanel({ desk }: { desk: Desk }): React.JSX.Element {
  const groups = backlogOf(desk.refusals, desk.session.gaps());
  return (
    <section className="panel">
      <h2>
        What is missing <code>trail.subscribe()</code> · <code>gaps()</code>
      </h2>
      {groups.length === 0 ? (
        <p className="meta">Nothing has been asked for in vain yet.</p>
      ) : (
        <ul className="clusters">
          {groups.map((group) => (
            <li key={`${group.gesture}:${group.reason}`}>
              <span className="chip want">gesture: {group.gesture}</span>
              <span className="chip">{group.reason}</span>
              <span className="chip">×{group.count}</span>
              <div className="ids">
                {group.actions.map((action) => (
                  <code key={action}>{action}</code>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="note">
        A group with a gesture is a work item: nobody has wired that gesture. One with gesture <code>none</code> is
        not: the desk refused for a reason of its own.
      </p>
    </section>
  );
}

function ReceiptsPanel({ desk }: { desk: Desk }): React.JSX.Element {
  const receipts = desk.trail.steps().slice(-RECENT).reverse().map(receiptOf);
  return (
    <section className="panel">
      <h2>
        What happened <code>trail.steps()</code>
      </h2>
      <ul className="receipts">
        {receipts.map((receipt) => (
          <li key={receipt.id}>
            <span className={receipt.who === 'agent' ? 'chip agent' : 'chip'}>{receipt.who}</span>
            <code>{receipt.what}</code>
            <span className="chip">{receipt.ended}</span>
            {receipt.notes.map((note) => (
              <span className="chip" key={note}>
                {note}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
