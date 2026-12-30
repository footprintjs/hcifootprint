/**
 * The check that the guide prints for a step that needs the one before it, taken from the page and run as it stands:
 * an agent whose calls come one by one, as over MCP, empties no note that stands nowhere else.
 */
import { readFileSync } from 'node:fs';
import { createActions, createTrail } from 'foottrailjs';
import { agentTools } from 'foottrailjs/tools';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { joinActionList } from '../src/action-list/index.js';
import { buildNavigationGraph } from '../src/index.js';

const PAGE = new URL('../docs-next/content/docs/map/two-tools.mdx', import.meta.url);
const [, printed] = /```ts\n('clear-note': [\s\S]*?)\n```/.exec(readFileSync(PAGE, 'utf8')) ?? [];

it('holds the note that could not be saved, also when one before it was saved', async () => {
  const store = {
    note: { text: '', onServer: '' },
    server: async (): Promise<void> => undefined,
    clearNote() {
      this.note = { ...this.note, text: '' };
    },
  };
  const actions = {
    write: { does: 'Write the note', input: z.object({ text: z.string() }), writes: [] },
    save: { does: 'Save the note', writes: [] },
    'clear-note': { does: 'Empty the note', writes: [] },
  };
  const session = buildNavigationGraph('notes', { pages: { notes: { actions } } }).createSession({ node: 'notes', state: {}, onWarn: () => undefined });
  session.registerActions('notes', {
    handlers: {
      write: (payload: unknown) => void (store.note = { ...store.note, ...(payload as { text: string }) }),
      save: async () => {
        const { text } = store.note;
        await store.server();
        store.note = { ...store.note, onServer: text };
      },
      ...new Function('store', `return { ${printed} }`)(store),
    },
  });
  const list = createActions(createTrail());
  joinActionList(session, list);
  const { turn } = agentTools(list.agent());
  await turn([{ name: 'look' }]);
  const ask = (action: string, input?: object) => turn([{ name: 'ask', input: { action: `notes.${action}`, input } }]);
  const writeSaveAndEmpty = async (text: string) => {
    await ask('write', { payload: { text } });
    await ask('save');
    return ask('clear-note');
  };

  expect(await writeSaveAndEmpty('first')).toMatchObject([{ ended: 'done' }]);
  expect(store.note).toEqual({ text: '', onServer: 'first' });

  store.server = () => Promise.reject(new Error('The server is down.'));
  expect(await writeSaveAndEmpty('second')).toMatchObject([{ ended: 'failed', why: 'Save it first.' }]);
  expect(store.note).toEqual({ text: 'second', onServer: 'first' });
});
