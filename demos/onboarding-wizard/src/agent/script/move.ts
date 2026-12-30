/** What the scripted model does next: it says something, and mostly calls one of the two tools with it. */
export interface Move {
  readonly say: string;
  readonly call?: { readonly name: 'look' | 'ask'; readonly args: Readonly<Record<string, unknown>> };
}

export const look = (say: string, args = {}): Move => ({ say, call: { name: 'look', args } });

export const ask = (say: string, action: string, input = {}): Move => ({ say, call: { name: 'ask', args: { action, input } } });
