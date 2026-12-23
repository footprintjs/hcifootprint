/**
 * WHERE A GESTURE GOES: the literal address an edge can be performed by, when it
 * has one. Pure, so materialisation and `available()` ask the same question.
 */
import type { Affordance, NavigationGraphSpec } from "../atom/types.js";
import { isParam, segmentsOf } from "../graph/route-match.js";

/**
 * The literal address an edge's GESTURE yields, or undefined when it yields
 * none. Two ways to an address, one law:
 * - a declared `url` binding IS the address (build already refused ':param'
 *   segments, but the check re-runs here so a hand-built spec cannot smuggle
 *   one past materialisation);
 * - an edge with NO binding that claims `navigatesTo` a page whose route is
 *   fully literal — pure navigation's natural gesture is the url, which is how
 *   a fromRoutes page is reached without any hand-written tool.
 * A declared click/tab/programmatic gesture yields NO address by definition:
 * the author said HOW this edge is performed, and it is not by url — deriving
 * one anyway would replace their gesture with a guess.
 * Literal-ness is judged by the matcher's own segment law (segmentsOf/isParam)
 * so routing, matching and materialisation can never disagree.
 */
export function gestureHref(
  aff: Affordance,
  pages: NavigationGraphSpec["pages"],
): string | undefined {
  if (aff.binding) {
    if (aff.binding.kind !== "url") return undefined;
    return fullyLiteral(aff.binding.href) ? aff.binding.href : undefined;
  }
  const target = aff.effect?.navigatesTo;
  if (!target) return undefined;
  const route = pages[target]?.route;
  if (typeof route !== "string") return undefined;
  return fullyLiteral(route) ? route : undefined;
}

/** No segment is a ':param' — the address exists as bytes, nothing to guess. */
function fullyLiteral(routeOrHref: string): boolean {
  return !segmentsOf(routeOrHref).some(isParam);
}
