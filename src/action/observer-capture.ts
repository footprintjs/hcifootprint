/**
 * observer-capture — snapshot a dynamic observer generation before
 * application behavior begins, without changing the public callback.
 * @internal
 */

export const INVOCATION_OBSERVER_CAPTURE = Symbol(
  'hcifootprint.invocation-observer-capture',
);

/**
 * Internal adapter protocol for snapshotting a dynamic observer generation
 * before application behavior begins, without changing the public callback.
 * @internal
 */
export function withObserverCapture<
  Observer extends (...args: any[]) => unknown,
>(observer: Observer, capture: () => Observer | undefined): Observer {
  Object.defineProperty(observer, INVOCATION_OBSERVER_CAPTURE, {
    configurable: false,
    enumerable: false,
    value: capture,
    writable: false,
  });
  return observer;
}

/** The observer generation to use for one invocation, taken before the application runs. */
export function captureObserver<Observer extends (...args: any[]) => unknown>(
  observer: Observer | undefined,
  onCaptureError: (error: unknown) => void = () => undefined,
): Observer | undefined {
  if (observer === undefined) return undefined;
  const capture = (
    observer as Observer & {
      readonly [INVOCATION_OBSERVER_CAPTURE]?: () => Observer | undefined;
    }
  )[INVOCATION_OBSERVER_CAPTURE];
  if (capture === undefined) return observer;
  try {
    const captured = capture();
    if (captured === undefined || typeof captured === 'function') {
      return captured;
    }
    onCaptureError(
      new TypeError(
        'hcifootprint: an invocation observer capture must return a callback or undefined.',
      ),
    );
  } catch (error) {
    onCaptureError(error);
  }
  return undefined;
}

/** Tell the app's own error sink. An instrumentation failure never replaces the application result. */
export function reportObserverError(
  errorSink: ((error: unknown) => unknown) | undefined,
  error: unknown,
): void {
  if (errorSink === undefined) return;
  try {
    void Promise.resolve(errorSink(error)).catch(() => undefined);
  } catch {
    // The sink itself failed, and there is nowhere further to report that.
  }
}
