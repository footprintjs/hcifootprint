/**
 * An app's error as a short text, for a warning and for the reason on a row.
 *
 * An error is whatever the app threw or returned — an Error, a string, a plain
 * object, occasionally something exotic. Two things must never happen when it is
 * put into words:
 *
 * 1. The text must not be UNBOUNDED. A stack trace or a serialized response body
 *    would bury the sentence around it.
 * 2. Rendering it must not THROW. `String()` throws on a null-prototype object
 *    and on anything whose own `toString` fails (a getter reaching into a
 *    torn-down store), and a warning that crashes tells nobody anything.
 */

/** Longest error text — the same cap sanitizeProduced puts on strings. */
const MAX_LENGTH = 200;

export function errorText(error: unknown): string {
  // A refusal the LIBRARY authored — the verify contract's structured reason —
  // already says what it means in words meant to be read. `String()` renders it
  // '[object Object]', the one rendering that teaches nothing, so its own
  // sentence is served instead. Only our shape qualifies: a plain object
  // carrying BOTH a string `reason` and a string `explanation`.
  if (typeof error === 'object' && error !== null) {
    const structured = error as { reason?: unknown; explanation?: unknown };
    if (typeof structured.reason === 'string' && typeof structured.explanation === 'string') {
      return cap(structured.explanation);
    }
  }
  let text: string;
  try {
    text = String(error);
  } catch {
    // Unrenderable. Say exactly that, rather than dropping the field and
    // implying the failure came with no reason at all.
    return '(an error that cannot be rendered as text)';
  }
  return cap(text);
}

function cap(text: string): string {
  return text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH)}…` : text;
}
