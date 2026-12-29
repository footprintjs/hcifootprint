/** A small made-up app with two tables and a form, as an app with live controls looks today, and joined to an action list. */
import { createActions, createTrail } from 'foottrailjs';
import { connectAction, createActionRuntime, declareKinds, type ActionBindingRef, type ActionRuntime } from '../../../src/index.js';
import { joinLiveControls, type ActionListPort, type LiveControlsOptions } from '../../../src/action-list/index.js';
import { createDefinitions, type Draft, type Server } from './actions.js';
import { createStore, EMPTY_TABLE, type Store } from './view.js';

/** The one thing that such an app has to write for the list: what stands under a key now. */
export const readerOf =
  (store: Store) =>
  (key: string, { instance }: ActionBindingRef): unknown => {
    const { tables, form, theme } = store.get();
    const table = tables[instance ?? ''];
    if (key === 'table.rows') return table && [...table.selected];
    return { 'table.sort': table?.sort, 'table.filter': table?.filter, status: form.status, receipt: form.receipt, theme }[key];
  };

/** The app itself. It does not know whether anybody follows it. */
export function createApp(runtime: ActionRuntime, store: Store, server: Server) {
  const does = createDefinitions(store, server);
  const common = { coverage: 'verifiable', humanReporting: 'connection', invokedBy: 'user' } as const;
  return {
    does,
    openTable(instance: string) {
      store.setTable(instance, EMPTY_TABLE);
      const at = { ...common, node: 'table', instance };
      const sort = connectAction(runtime, does.sort, at);
      const filter = connectAction(runtime, does.filter, at);
      const choose = connectAction(runtime, does.choose, at);
      return {
        sort: (column: string, descending = false) => sort.invoke({ table: instance, column, descending }),
        filter: (text: string) => filter.invoke({ table: instance, text }),
        choose: (...rows: string[]) => choose.invoke({ table: instance, rows }),
        close() {
          for (const each of [sort, filter, choose]) each.disconnect();
          store.setTable(instance, undefined);
        },
      };
    },
    openForm() {
      const submit = connectAction(runtime, does.submit, { ...common, node: 'form' });
      return { submit: (draft: Draft) => submit.invoke(draft), close: () => submit.disconnect() };
    },
    openTheme() {
      const toggle = connectAction(runtime, does.theme, { ...common, node: 'page' });
      return { toggle: () => toggle.invoke(), close: () => toggle.disconnect() };
    },
  };
}

const KINDS = declareKinds({ column: { docs: 'A column of a table' }, 'table-view': { docs: 'How a table is shown' } });

/** The same app, with a trail and an action list. */
export function createJoinedApp(
  server: Server,
  { trail: how, front = (list) => list, ...options }: LiveControlsOptions & { trail?: Parameters<typeof createTrail>[0]; front?: (list: ActionListPort) => ActionListPort } = {},
) {
  const store = createStore();
  const trail = createTrail(how);
  const list = createActions(trail);
  const runtime = createActionRuntime({ history: { keep: 200 }, kinds: KINDS });
  const joined = joinLiveControls(runtime, front(list), { valueFor: readerOf(store), ...options });
  store.subscribe(joined.heard);
  return { ...createApp(runtime, store, server), runtime, joined, list, store, trail };
}
