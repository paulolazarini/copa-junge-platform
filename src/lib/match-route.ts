export const FACEIT_MATCH_ID = /^1-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type MatchRouteId = { kind: "absent" } | { kind: "invalid" } | { kind: "provided"; id: string };

export function matchRouteId(search: string, pathname: string): MatchRouteId {
  const query = new URLSearchParams(search);
  const parts = pathname.split("/").filter(Boolean);
  const raw = query.has("id") ? query.get("id") ?? "" : parts[0] === "match" ? parts[1] ?? "" : "";
  if (!raw) return query.has("id") ? { kind: "invalid" } : { kind: "absent" };
  return FACEIT_MATCH_ID.test(raw) ? { kind: "provided", id: raw } : { kind: "invalid" };
}

export function matchLookupResult(input: {
  resultsMatched: boolean;
  resultsVerified: boolean;
  auditMatched: boolean;
  auditVerified: boolean;
}): "found" | "missing" | "error" {
  if (input.resultsMatched || input.auditMatched) return "found";
  return input.resultsVerified && input.auditVerified ? "missing" : "error";
}
