import assert from "node:assert/strict";
import test from "node:test";
import { matchLookupResult, matchRouteId } from "../src/lib/match-route.ts";

const valid = "1-00000000-0000-0000-0000-000000000000";

test("explicit empty or malformed FACEIT ids fail before lookup", () => {
  for (const search of ["?id=", "?id=invalid", "?id=1-00000000-0000-0000-0000-00000000000z"]) {
    assert.deepEqual(matchRouteId(search, `/match/${valid}`), { kind: "invalid" });
  }
});

test("query id wins over the path alias and genuine absence remains distinct", () => {
  assert.deepEqual(matchRouteId(`?id=${valid}`, "/match/1-11111111-1111-1111-1111-111111111111"), { kind: "provided", id: valid });
  assert.deepEqual(matchRouteId("", `/match/${valid}`), { kind: "provided", id: valid });
  assert.deepEqual(matchRouteId("", "/match"), { kind: "absent" });
});

test("unknown ids are missing only after both sources answer negatively", () => {
  assert.equal(matchLookupResult({ resultsMatched: false, resultsVerified: false, auditMatched: false, auditVerified: true }), "error");
  assert.equal(matchLookupResult({ resultsMatched: false, resultsVerified: true, auditMatched: false, auditVerified: false }), "error");
  assert.equal(matchLookupResult({ resultsMatched: false, resultsVerified: true, auditMatched: false, auditVerified: true }), "missing");
  assert.equal(matchLookupResult({ resultsMatched: true, resultsVerified: true, auditMatched: false, auditVerified: false }), "found");
  assert.equal(matchLookupResult({ resultsMatched: false, resultsVerified: false, auditMatched: true, auditVerified: true }), "found");
});
