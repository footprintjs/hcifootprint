import type { Registration } from './registry.js';

/**
 * ONE registration, as a fingerprint segment — shared by both
 * `Session.structureFingerprint` and the tree layer's override, so the two
 * can never disagree about what counts as a change.
 *
 * BOTH HALVES ARE ESCAPED, and that is what makes the encoding injective. The
 * fingerprint is a `|`-joined list of `:`-separated parts, and both the id and
 * the label are app-authored text that may contain either character. Escape only
 * the label and a tool literally named `save:busy=Saving…` spells, byte for
 * byte, what `save` carrying that label spells — so the app could flip one on
 * while the other went away, and the flush would see no change and write no row.
 * A fingerprint that can be spelled two ways is not a fingerprint.
 */
export function registrationMark(registration: Registration): string {
  return (
    encodeURIComponent(registration.affordanceId) +
    (registration.enabled ? "" : ":off") +
    busyMark(registration.busy)
  );
}

/** The busy half of {@link registrationMark}, escaped for the same reason. */
export function busyMark(busy: string | undefined): string {
  return busy === undefined ? "" : `:busy=${encodeURIComponent(busy)}`;
}
