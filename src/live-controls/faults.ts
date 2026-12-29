/** What goes wrong beside the work of the app. One job: it never stops anybody, and it is told. */
export type OnFault = (fault: unknown) => void;

const toConsole: OnFault = (fault) => console.error('The live controls in the action list:', fault);

/** Whoever listens for faults can break too, at once or a moment later. Nobody is left to tell that to. */
export const faultsTo =
  (tell: OnFault = toConsole): OnFault =>
  (fault) => {
    try {
      void Promise.resolve(tell(fault) as unknown).catch(() => {});
    } catch {}
  };

/** Its answer, or `undefined` when it breaks. */
export function attempt<Answer>(ask: () => Answer, onFault: OnFault): Answer | undefined {
  try {
    return ask();
  } catch (fault) {
    onFault(fault);
    return undefined;
  }
}
