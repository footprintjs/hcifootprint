/** One action of the session as one action of the list. The session judges, runs and records it as it always does. */
import type { Action } from 'foottrailjs';
import type { Affordance } from '../atom/types.js';
import { VIA_LIST, type FireViaList, type Inside, type ViaList } from '../traverse/inside.js';
import type { InteractionSession } from '../traverse/nav-session.js';
import { flawOf, pressInputOf, shapeOf, type PressInput } from './input.js';
import { needsOf } from './needs.js';
import type { Rows } from './rows.js';
import type { PressAnswer } from './types.js';
import { usesOf } from './uses.js';

/** For a person: what it does, in which row, and all that it would hand over. */
function questionOf({ description }: Affordance, { payload, instance }: PressInput): string {
  const what = instance === undefined ? description : `${description} ${JSON.stringify(instance)}`;
  return payload === undefined ? what : `${what}: ${JSON.stringify(payload)}`;
}

export function actionFor(
  action: Affordance,
  session: Pick<InteractionSession, 'explain' | 'fire'>,
  inside: Inside,
  rows: Pick<Rows, 'own' | 'endOf'>,
) {
  const { id, description } = action;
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
    does: description,
    takes: shapeOf(action, inside.hasRows(id)),
    ...usesOf(action),
    needs: ({ by }) => needsOf(session.explain(id), inside, id, by.kind),
    check: ({ input }) => flawOf(input, inside.hasRows(id)),
    confirm({ input }) {
      const press = toApprove(input);
      asked = { input, press };
      return press !== undefined && questionOf(action, written(press));
    },
    noted: (input) => written(approvedOf(input) ?? pressInputOf(input)),
    run(input, step) {
      // The function runs a moment later, and what was approved is what runs. So it gets a copy that nobody else holds.
      const approved = step.approved?.kind === 'user' ? approvedOf(input) : undefined;
      const via: ViaList = { isApproved: approved !== undefined, wrote: (row) => rows.own(row, step) };
      const answer = session.fire(id, { ...(approved ?? pressInputOf(input)), source: step.by.kind, [VIA_LIST]: via } as FireViaList);
      return answer.ok ? answer.whenSettled : answer;
    },
    tells(answer) {
      if (!('ok' in answer)) return rows.endOf(answer);
      const { ok: _no, ...why } = answer;
      return { refused: why };
    },
  } satisfies Action<unknown, PressAnswer | Promise<PressAnswer>>;
}
