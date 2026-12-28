/** The key a function is registered under: the action, or one row of it (`'orders.cancel[o-57]'`). */
export function registryKey(actionId: string, instance: string | undefined): string {
  return instance === undefined ? actionId : `${actionId}[${instance}]`;
}

/** The row that a registry key names, if it names one: `'orders.cancel[o-57]'` → `'o-57'`. */
export function rowOfKey(key: string): string | undefined {
  const { length } = baseActionId(key);
  return length === key.length ? undefined : key.slice(length + 1, -1);
}

/**
 * The ACTION behind a registry key — `'orders.cancel[o-57]'` → `'orders.cancel'`.
 *
 * A registration is instance-keyed; a DECLARATION is not (one `enabledWhen`
 * greys every card at once), so a question about what the app declared has to
 * ask about the action. `[` is a reserved segment character, so the first one
 * is always the instance suffix and never part of a name.
 */
export function baseActionId(key: string): string {
  const at = key.indexOf("[");
  return at === -1 ? key : key.slice(0, at);
}
