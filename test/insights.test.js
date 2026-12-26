import assert from "node:assert/strict";
import { test } from "node:test";
import { summarize } from "../public/insights.js";
import { start, turn } from "../src/agent.js";
test("recovery excludes returns, opt-outs and unresolved cases", () => {
  const stats = summarize(
    ["reattempt", "address_update", "prepaid", "rto", "opt_out", null].map(
      (outcome, i) => ({ outcome, bucket: i % 4, reason: "CODE", n: 2 }),
    ),
  );
  assert.deepEqual(stats.buckets, [2, 2, 2, 2]);
  assert.equal(stats.recovered, 6);
  assert.equal(stats.resolved, 8);
  assert.equal(stats.total, 12);
  assert.equal(stats.reasons.CODE, 12);
});
test("empty dashboard starts at zero", () => {
  const stats = summarize([]);
  assert.equal(stats.recovered, 0);
  assert.equal(stats.total, 0);
});
test("disputed charge goes to a person without sending another payment link", async () => {
  const c = start({ brand: "Shop", reason_code: "COD_NOT_READY" }, "case");
  const io = { write: async () => assert.fail("unexpected payment change") };
  await turn(c, "I already paid via UPI, can you check?", io);
  assert.equal(c.manual, true);
  await turn(c, "Yes", io);
  assert.equal(c.outcome, undefined);
});
test("Roman Tamil slot keeps Tamil response script", async () => {
  const c = start(
    { brand: "Shop", reason_code: "CUSTOMER_NOT_REACHABLE" },
    "case",
  );
  const answer = await turn(
    c,
    "naalai maalai",
    {},
    Date.parse("2026-12-21T06:00Z"),
  );
  assert.match(answer, /[\u0b80-\u0bff]/);
  assert.equal(c.pending.slot, "evening");
});
