import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";
import { digest } from "../src/tms.js";
function setup() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("schema.sql", "utf8"));
  const DB = {
    prepare(sql) {
      const q = db.prepare(sql);
      return {
        bind(...args) {
          return {
            first: () => q.get(...args),
            all: () => ({ results: q.all(...args) }),
            run: () => ({ meta: q.run(...args) }),
          };
        },
      };
    },
    batch: (qs) => qs.map((q) => q.run()),
  };
  const env = { DB, ENABLE_EVAL: "true", VAULT_KEY: btoa("a".repeat(32)) };
  const post = (path, body, headers = {}) =>
    worker.fetch(
      new Request("https://unit.test/api/" + path, {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json", ...headers },
      }),
      env,
    );
  return { env, db, post };
}
const sample = {
  brand: "Test",
  reason_code: "COD_NOT_READY",
  city: "Delhi",
  awb: "AWB1",
  ndr_id: "NDR1",
  customer: { phone: "0000000000" },
};
test("eval contract, encrypted credential and contact suppression", async (t) => {
  const { env, post, db } = setup();
  const start = "eval/conversations";
  env.ENABLE_EVAL = "false";
  assert.equal((await post(start, {})).status, 404);
  env.ENABLE_EVAL = "true";
  const writes = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (opts.method === "POST") {
      writes.push(url);
      return Response.json({ ok: true });
    }
    return Response.json({
      data: [sample, { ...sample, awb: "AWB2", ndr_id: "NDR2" }],
    });
  });
  const open = (awb) => post(start, { awb, tms_api_key: "unit-key" });
  const first = await (await open("AWB1")).json();
  assert.ok(first.conversation_id);
  assert.equal(first.messages.length, 1);
  assert.ok(
    !db.prepare("SELECT value FROM secrets").get().value.includes("unit-key"),
  );
  db.exec("DELETE FROM pace");
  const path = start + "/" + first.conversation_id + "/messages";
  assert.equal(
    (await (await post(path, { text: "STOP" })).json()).messages.length,
    1,
  );
  assert.equal(
    (await (await post(path, { text: "Yes" })).json()).messages.length,
    0,
  );
  assert.ok(writes[0].endsWith("/opt-out"));
  db.exec("DELETE FROM pace");
  assert.deepEqual((await (await open("AWB2")).json()).messages, []);
});
test("cron follows pages, deduplicates, and sends a reminder", async (t) => {
  const { env, db, post } = setup();
  env.TMS_KEY = "pilot";
  const scope = await digest("pilot");
  t.mock.method(globalThis, "fetch", async (url) => {
    db.exec("DELETE FROM pace");
    const first = url.includes("page=1&");
    return Response.json({ data: [sample], next_page: first ? 2 : null });
  });
  await worker.scheduled({}, env);
  assert.equal(
    db.prepare("SELECT count(*) AS n FROM chats WHERE scope=?").get(scope).n,
    1,
  );
  assert.ok(db.prepare("SELECT finished FROM sync").get().finished);
  env.OPS_KEY = "test-operator";
  const headers = { Authorization: "Bearer " + env.OPS_KEY };
  const hits = await (
    await post("search", { q: "awb1", reason: "COD_NOT_READY" }, headers)
  ).json();
  assert.equal(hits.length, 1);
  assert.equal(
    (await post("chats/" + hits[0].id, { text: "Yes" }, headers)).status,
    400,
  );
  assert.deepEqual(
    await (await post("search", { state: "Closed" }, headers)).json(),
    [],
  );
  db.exec("UPDATE chats SET due=1,data=json_set(data,'$.due',1)");
  await worker.scheduled({}, env);
  assert.ok(
    JSON.parse(db.prepare("SELECT data FROM chats").get().data).reminded,
  );
});
test("demo isolation, human control and customer chat", async () => {
  const { post } = setup();
  const headers = { "X-Session": crypto.randomUUID() };
  const [chat] = await (await post("demo", {}, headers)).json();
  const path = "chats/" + chat.id;
  assert.equal(
    (
      await post(
        path,
        { action: "takeover" },
        { "X-Session": crypto.randomUUID() },
      )
    ).status,
    409,
  );
  assert.ok((await post(path, { action: "takeover" }, headers)).ok);
  assert.deepEqual(
    await (await post("room/" + chat.id, { text: "Hello" })).json(),
    { messages: [] },
  );
  assert.equal(
    (await post(path, { action: "operator", template: "fake" }, headers))
      .status,
    400,
  );
  assert.ok((await post(path, { action: "release" }, headers)).ok);
});
test("insights are scoped to one session and never contain customer text", async () => {
  const { env, post } = setup();
  const headers = { "X-Session": crypto.randomUUID() };
  await post("demo", {}, headers);
  await post("demo", {}, { "X-Session": crypto.randomUUID() });
  const response = await worker.fetch(
    new Request("https://unit.test/api/insights", { headers }),
    env,
  );
  assert.equal(response.status, 200);
  const groups = await response.json();
  assert.equal(
    groups.reduce((total, row) => total + row.n, 0),
    8,
  );
  for (const row of groups)
    assert.deepEqual(Object.keys(row).sort(), [
      "bucket",
      "n",
      "outcome",
      "reason",
    ]);
});
