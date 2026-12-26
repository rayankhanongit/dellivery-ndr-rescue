// Use only against a disposable shipment in the official sandbox.
// With no variables this runs a read-only public reachability check.
import assert from "node:assert/strict";
import { client, wait } from "../src/tms.js";
import { dateAt, validDate } from "../src/agent.js";
const root = "https://dellivery-rescue.rayankhanongit.workers.dev";
const url = root + "/api/eval/conversations";
async function post(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    redirect: "error",
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(Array.isArray(data.messages));
  return data;
}
assert.equal((await fetch(root)).status, 200);
console.log("Public site returned HTTP 200");
const { TMS_KEY, SMOKE_AWB } = process.env;
if (TMS_KEY && SMOKE_AWB) {
  const opened = await post(url, { awb: SMOKE_AWB, tms_api_key: TMS_KEY });
  assert.ok(opened.conversation_id && opened.messages[0]?.text);
  const path = url + "/" + opened.conversation_id + "/messages";
  const date = [1, 2].map((n) => dateAt(n)).find((d) => validDate(d));
  const proposal = await post(path, { text: date + " morning" });
  assert.ok(proposal.messages[0].text.includes(date));
  const confirmation = await post(path, { text: "Yes" });
  assert.ok(confirmation.messages[0]?.text);
  assert.deepEqual((await post(path, { text: "Yes" })).messages, []);
  const api = client(TMS_KEY, () => wait(2200));
  const shipment = await api.shipment(SMOKE_AWB);
  assert.equal(shipment.next_attempt?.date, date);
  assert.equal(shipment.next_attempt?.slot, "morning");
  assert.equal(
    shipment.timeline.filter(
      (e) => (e.type ?? e.event) === "REATTEMPT_SCHEDULED",
    ).length,
    1,
  );
  console.log("Read-back confirms exactly one matching re-attempt");
}
