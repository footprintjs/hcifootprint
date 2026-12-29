/** What can be done in the app, said once. The functions change the app's own view state, and give it back. */
import { defineAction } from '../../../src/index.js';
import { z } from 'zod';
import type { Store, TableView } from './view.js';

const COLUMNS = ['price', 'name', 'date'] as const;
const table = z.string();

/** Every one of these ends in the same moment, and the app knows then that it has worked. */
const atOnce = {
  onReturn: (outcome: { readonly status: string }) =>
    outcome.status === 'performed' ? ({ status: 'verified', evidence: 'The view is set.' } as const) : undefined,
};
export interface Draft {
  readonly name: string;
  readonly amount: number;
}
export type Reply = { readonly ok: true; readonly receipt: string } | { readonly ok: false; readonly reason: string };
export type Server = (draft: Draft) => Promise<Reply>;

export function createDefinitions(store: Store, server: Server) {
  const set = (name: string, change: Partial<TableView>): TableView => {
    if (!store.get().tables[name]) throw new Error(`There is no table ${name}.`);
    store.setTable(name, change);
    return store.get().tables[name]!;
  };
  return {
    sort: defineAction('table.sort', {
      does: 'Sort a table by one column',
      invocation: 'scalar',
      inputSchema: z.object({ table, column: z.enum(COLUMNS), descending: z.boolean().optional() }),
      needs: { column: { kind: 'column' } },
      produces: { kind: 'table-view' },
      settle: { reads: ['table.sort'], writes: ['table.sort'], ...atOnce },
      mutate: (input: { table: string; column: string; descending?: boolean }) =>
        set(input.table, { sort: { column: input.column, descending: input.descending ?? false } }),
    }),
    filter: defineAction('table.filter', {
      does: 'Show only the rows with this text. It lets go of all chosen rows',
      invocation: 'scalar',
      inputSchema: z.object({ table, text: z.string() }),
      settle: { reads: ['table.filter'], writes: ['table.filter', 'table.rows'], ...atOnce },
      mutate: (input: { table: string; text: string }) => set(input.table, { filter: input.text, selected: new Set() }),
    }),
    choose: defineAction('table.choose', {
      does: 'Choose rows of a table',
      invocation: 'scalar',
      inputSchema: z.object({ table, rows: z.array(z.string()) }),
      settle: { reads: ['table.filter'], writes: ['table.rows'], ...atOnce },
      mutate: (input: { table: string; rows: string[] }) => set(input.table, { selected: new Set(input.rows) }),
    }),
    submit: defineAction('form.submit', {
      does: 'Send the order to the server',
      invocation: 'scalar',
      inputSchema: z.object({ name: z.string().min(1), amount: z.number().positive() }),
      settle: {
        reads: ['status'],
        writes: ['status', 'receipt'],
        onReturn: (outcome) =>
          outcome.status !== 'performed'
            ? undefined // the connection broke, so nobody knows whether the server has it
            : outcome.produced.ok
              ? { status: 'verified', evidence: { receipt: outcome.produced.receipt } }
              : { status: 'refused', reason: outcome.produced.reason },
      },
      mutate: async (draft: Draft): Promise<Reply> => {
        store.set({ form: { status: 'sending' } });
        const reply = await server(draft);
        store.set({ form: reply.ok ? { status: 'sent', receipt: reply.receipt } : { status: 'open' } });
        return reply;
      },
    }),
    theme: defineAction('theme.toggle', {
      does: 'Switch between light and dark',
      invocation: 'inputless',
      settle: { reads: ['theme'], writes: ['theme'], ...atOnce },
      mutate: () => store.set({ theme: store.get().theme === 'light' ? 'dark' : 'light' }),
    }),
  };
}
