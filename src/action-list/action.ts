/** One action of the session as one action of the list. The session judges, runs and records it as it always does. */
import type { Action } from 'foottrailjs';
import { VIA_LIST, type FireViaList, type Inside, type ViaList } from '../traverse/inside.js';
import type { InteractionSession } from '../traverse/nav-session.js';
import { doesOf } from './does.js';
import { misfitsIn, pressInputOf, shapeOf, type PressInput } from './input.js';
import type { Labelled } from './labels.js';
import { needsOf } from './needs.js';
import { endOrPopUp } from './pop-up.js';
import { questionOf, toldOf } from './question.js';
import { whyOf } from './refusal.js';
import type { Rows } from './rows.js';
import type { PressAnswer } from './types.js';
import { usesOf } from './uses.js';
import type { WayTo } from './way.js';

export function actionFor(
  action: Labelled,
  session: Pick<InteractionSession, 'explain' | 'fire' | 'on'>,
  inside: Inside,
  rows: Pick<Rows, 'own' | 'endOf' | 'goesOn'>,
  wayTo: WayTo,
) {
  const { id } = action;
  const written = ({ payload, ...rest }: PressInput) => (payload === undefined ? rest : { payload: inside.covered(payload), ...rest });
  /** What would run, as the app's checker leaves it. `undefined`: nobody has to say yes, or the session will refuse it. */
  function toApprove(input: unknown): PressInput | undefined {
    const press = pressInputOf(input);
    const fitting = inside.wantsYes(id) ? inside.tidied(id, press.payload) : undefined;
    return fitting && pressInputOf({ ...press, ...fitting });
  }
  /** The last question, and what it was about. A list asks it right before it runs, so that is what is noted and what runs. */
  let asked: { readonly input: unknown; readonly press?: PressInput } | undefined;
  const approvedOf = (input: unknown) => (asked?.input === input ? asked?.press : toApprove(input));
  return {
    does: doesOf(action, inside.policyOf(id)),
    takes: shapeOf(action, inside.hasRows(id)),
    ...usesOf(action),
    needs: ({ by }) => needsOf(session.explain(id), inside, id, by.kind, wayTo),
    /** What does not fit, and else all that the session would say to this very press. A person is asked after that, and never for nothing. */
    check({ input, by }) {
      const misfits = misfitsIn(input, action, inside.hasRows(id));
      if (misfits.length > 0) return misfits;
      const refusal = inside.refusalOf(id, by.kind, toApprove(input) ?? pressInputOf(input));
      return refusal !== undefined && [whyOf(refusal)];
    },
    confirm({ input, covered }) {
      const press = toApprove(input);
      asked = { input, press };
      return press !== undefined && questionOf(inside.wordsOf(id, press.instance) ?? id, toldOf(written(press), covered) as PressInput | string);
    },
    noted: (input) => written(approvedOf(input) ?? pressInputOf(input)),
    run(input, step) {
      // The function runs a moment later, and what was approved is what runs. So it gets a copy that nobody else holds.
      const approved = step.approved?.kind === 'user' ? approvedOf(input) : undefined;
      const via: ViaList = { isApproved: approved !== undefined, wrote: (row) => rows.own(row, step) };
      const answer = session.fire(id, { ...(approved ?? pressInputOf(input)), source: step.by.kind, [VIA_LIST]: via } as FireViaList);
      if (!answer.ok) return answer;
      return step.by.kind === 'agent' ? endOrPopUp(session, inside, answer) : answer.whenSettled;
    },
    tells(answer) {
      if ('goesOn' in answer) return rows.goesOn(answer.goesOn);
      return 'ok' in answer ? { refused: whyOf(answer) } : rows.endOf(answer);
    },
  } satisfies Action<unknown, PressAnswer | Promise<PressAnswer>>;
}
