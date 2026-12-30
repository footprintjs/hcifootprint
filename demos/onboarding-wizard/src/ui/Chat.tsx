import { useState, type ReactElement } from 'react';

import { answerTo, type AskPerson, type Call } from '../agent/assistant.js';
import { buildProvider, type ProviderKind } from '../agent/providers.js';
import { STARTERS } from '../agent/starters.js';
import type { WizardApp } from '../app/wizard.js';
import { getKey } from '../keys/keyStore.js';
import { Question, type OpenQuestion } from './Question.js';

/**
 * The chat. A model at work on the one list of the app on the left: the same session, the same store and the same router
 * as the person's own clicks (agent/assistant.ts).
 *
 * Before the account is created, the list asks the person HERE. And every call of the model stands under its answer: what
 * it asked for and what it got to read, side by side.
 */
interface Line {
  readonly who: 'you' | 'assistant' | 'system';
  readonly text: string;
  readonly calls?: readonly Call[];
}

export function Chat({ app, provider: kind }: { app: WizardApp; provider: ProviderKind }): ReactElement {
  const [lines, setLines] = useState<readonly Line[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState<OpenQuestion | null>(null);

  const add = (line: Line): void => setLines((all) => [...all, line]);

  const askPerson: AskPerson = (text) =>
    new Promise((resolve) => {
      const answer = (isYes: boolean): void => {
        setQuestion(null);
        resolve(isYes);
      };
      setQuestion({ text, answer });
    });

  const send = async (words: string): Promise<void> => {
    if (busy || words.trim().length === 0) return;
    setDraft('');
    setBusy(true);
    add({ who: 'you', text: words });
    // The key VALUE is read here, once, and handed straight to the factory.
    const { provider, modelLabel, problem } = buildProvider({ kind, key: kind === 'mock' ? '' : getKey(kind) });
    if (problem) add({ who: 'system', text: `${problem} Running the scripted model instead.` });
    try {
      add({ who: 'assistant', ...(await answerTo(words, app, { provider, model: modelLabel, askPerson })) });
    } catch (error) {
      add({ who: 'system', text: `The model did not answer: ${String(error)}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="chat" aria-label="Assistant">
      <div className="transcript">
        {lines.length === 0 && (
          <p className="empty">
            Ask the assistant to sign you up. It walks the wizard on the left, and you are asked before the account is
            created.
          </p>
        )}
        {lines.map((line, index) => (
          <article key={index} className={`bubble ${line.who}`}>
            <div className="who">{line.who}</div>
            <div className="text">{line.text}</div>
            {line.calls && line.calls.length > 0 && (
              <details>
                <summary>{line.calls.length} tool calls</summary>
                <ol className="calls">
                  {line.calls.map((call, callIndex) => (
                    <li key={callIndex}>
                      <code>{call.name}</code>
                      <pre>{JSON.stringify(call.input)}</pre>
                      <pre>{JSON.stringify(call.answer, null, 1)}</pre>
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </article>
        ))}
        {question && <Question {...question} />}
      </div>

      <div className="starters">
        {STARTERS.map((starter) => (
          <button key={starter} type="button" disabled={busy} onClick={() => void send(starter)}>
            {starter}
          </button>
        ))}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void send(draft);
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={question ? 'the assistant waits for your answer' : busy ? 'working…' : 'Say something'}
          disabled={busy}
          aria-label="Message the assistant"
        />
        <button type="submit" className="primary" disabled={busy}>
          Send
        </button>
      </form>
    </section>
  );
}
