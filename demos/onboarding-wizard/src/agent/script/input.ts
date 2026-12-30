/**
 * What an action takes, filled with the words of the person. One job: the names and the choices come from the app, the
 * values from the person, and none is made up.
 */
interface Shape {
  readonly properties?: Readonly<Record<string, { readonly enum?: readonly string[] }>>;
  readonly required?: readonly string[];
}

export interface Filled {
  readonly input: { readonly payload?: Readonly<Record<string, string>> };
  /** What the app wants to know, and the person has not said. */
  readonly missing: readonly string[];
}

export function inputFor(takes: unknown, words: string): Filled {
  const { properties = {}, required = [] } = (takes as { properties?: { payload?: Shape } } | undefined)?.properties?.payload ?? {};
  const payload: Record<string, string> = {};
  const missing: string[] = [];
  for (const key of required) {
    const choices = properties[key]?.enum;
    const value = choices ? choiceOf(key, choices, words) : valueOf(key, words);
    if (value === undefined) missing.push(choices ? `${key} (${choices.join(', ')})` : key);
    else payload[key] = value;
  }
  return { input: required.length > 0 ? { payload } : {}, missing };
}

/** "on the pro plan", or "plan: pro". */
function choiceOf(key: string, choices: readonly string[], words: string): string | undefined {
  return choices.find((choice) => new RegExp(`\\b(${key}:?\\s+${choice}|${choice}\\s+${key})\\b`, 'i').test(words));
}

/** "name: Ada Lovelace; role: engineer", or "as Ada Lovelace, an engineer, …". */
function valueOf(key: string, words: string): string | undefined {
  const labelled = new RegExp(`\\b${key}\\s*:\\s*([^;,\\n]+)`, 'i').exec(words)?.[1];
  const [, name, role] = /\bas\s+([^,;\n]+),\s*(?:an?\s+)?([^,;\n]+)/i.exec(words) ?? [];
  return (labelled ?? new Map([['name', name], ['role', role]]).get(key))?.trim();
}
