import type { ReactElement } from 'react';

/**
 * The question before something that cannot be taken back. One job: show it, and hand on the yes or the no.
 *
 * The one list asks it, and not the model. So no model can answer it, whatever it writes.
 */
export interface OpenQuestion {
  readonly text: string;
  readonly answer: (isYes: boolean) => void;
}

export function Question({ text, answer }: OpenQuestion): ReactElement {
  return (
    <div className="question" role="alertdialog" aria-label="The assistant needs a yes">
      <p>The assistant wants to do this, and only you can say yes:</p>
      <p>
        <strong>{text}</strong>
      </p>
      <div className="row">
        <button type="button" className="primary" onClick={() => answer(true)}>
          Yes, do it
        </button>
        <button type="button" onClick={() => answer(false)}>
          No
        </button>
      </div>
    </div>
  );
}
