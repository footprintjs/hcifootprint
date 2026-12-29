/** The app's own view state, outside of the runtime. One job: hold it, and tell whoever listens. */
export interface TableView {
  readonly sort: { readonly column: string; readonly descending: boolean } | null;
  readonly filter: string;
  readonly selected: ReadonlySet<string>;
}
export interface View {
  readonly tables: Readonly<Record<string, TableView | undefined>>;
  readonly form: { readonly status: 'open' | 'sending' | 'sent' | 'refused'; readonly receipt?: string };
  readonly theme: 'light' | 'dark';
}
export const EMPTY_TABLE: TableView = { sort: null, filter: '', selected: new Set() };

export function createStore() {
  let view: View = { tables: {}, form: { status: 'open' }, theme: 'light' };
  const listeners = new Set<() => void>();
  function set(change: Partial<View>): void {
    view = { ...view, ...change };
    for (const listener of listeners) listener();
  }
  return {
    get: (): View => view,
    set,
    setTable(table: string, change: Partial<TableView> | undefined): void {
      const before = view.tables[table];
      set({ tables: { ...view.tables, [table]: change && { ...EMPTY_TABLE, ...before, ...change } } });
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
export type Store = ReturnType<typeof createStore>;
