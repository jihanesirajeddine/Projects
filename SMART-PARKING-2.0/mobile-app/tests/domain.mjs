import test from "node:test";
import assert from "node:assert/strict";
import { conflict, state, fee, parse, hour } from "../src/domain.ts";
const rows = [
  {
    id: "a",
    start: 100,
    end: 200,
    status: "CONFIRMED",
    place: "P1",
    plate: "AB",
  },
];
test("créneaux", () => {
  assert.ok(conflict(rows, "P1", 90, 180));
  assert.ok(!conflict(rows, "P1", 200, 300));
  assert.ok(!conflict(rows, "P1", 120, 150, "a"));
  assert.ok(conflict(rows, "P2", 125, 145, "", "AB"));
});
test("capteurs", () => {
  assert.equal(state(null, 0), "unknown");
  assert.equal(state(-1, 1), "unknown");
  assert.equal(state(16, 4), "busy");
  assert.equal(state(16, 2), "free");
});
test("tarif et dates", () => {
  assert.equal(fee(0, 2 * hour, 5), 10);
  assert.ok(isNaN(parse("2026-02-30", "12:00")));
});
