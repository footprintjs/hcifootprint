/** What one commit changed. One job: whole values, as the log has them, so what is hidden there stays hidden. */
import { commitValueAtWithBasis, type CommitBundle } from 'foottrace';
import type { Changes } from 'foottrailjs';

/**
 * The log can write a list that grows as the part that was added. `before` is the state that this part belongs to.
 * It gives a copy, as everything here does that somebody else gets.
 */
export function changesOf(commit: CommitBundle, before: Changes): Changes {
  const valueOf = (path: string) => commitValueAtWithBasis([commit], 0, path, { initialState: { ...before } }).value;
  return Object.fromEntries(commit.trace.map(({ path }) => [path, valueOf(path)]));
}
