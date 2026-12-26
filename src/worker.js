import { start, turn, tick, commit, log, reply } from "./agent.js";
import { say } from "./copy.js";
import { client, digest, problem, reserve } from "./tms.js";
import { demo, serviceable } from "./demo.js";

const json = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
const messages = (text) => json({ messages: text ? [{ text }] : [] });
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function vault(env, value, encrypt) {
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(env.VAULT_KEY),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  if (encrypt) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return (
      b64(iv) +
      "." +
      b64(
        await crypto.subtle.encrypt(
          { name: "AES-GCM", iv },
          key,
          new TextEncoder().encode(value),
        ),
      )
    );
  }
  const [iv, body] = value.split(".");
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes(iv) },
      key,
      bytes(body),
    ),
  );
}
const query = (env, sql, ...params) => env.DB.prepare(sql).bind(...params);
const real = (scope, key, env) => client(key, () => reserve(env.DB, scope));
async function insert(env, scope, c) {
  await query(
    env,
    "INSERT OR IGNORE INTO chats(id,scope,shipment,data,due,updated) VALUES(?,?,?,?,?,?)",
    c.id,
    scope,
    c.ndr || c.awb,
    JSON.stringify(c),
    c.due,
    c.created,
  ).run();
}
// Tenant-specific pseudonym for suppression only. Never send the phone to the client.
async function contact(s, key) {
  const phone = s.customer?.phone?.replace?.(/\D/g, "").slice(-10);
  return phone ? digest(key + "|" + phone) : null;
}
async function begin(env, body) {
  const { awb, tms_api_key: key } = body;
  if (
    !/^[\w-]{3,80}$/.test(awb) ||
    typeof awb !== "string" ||
    typeof key !== "string" ||
    !key.trim() ||
    key.length > 512
  )
    throw problem(400);
  const scope = await digest(key);
  const s = await real(scope, key, env).lookup(awb);
  const c = start(s, crypto.randomUUID());
  c.contact = await contact(s, key);
  const blocked =
    c.contact &&
    (await query(
      env,
      "SELECT 1 FROM suppression WHERE contact=?",
      c.contact,
    ).first());
  if (blocked) {
    c.events = c.events.slice(0, 1);
    c.closed = Date.now();
    c.due = null;
    c.outcome = "opt_out";
    c.state = "Opted out";
  }
  await query(
    env,
    "INSERT OR IGNORE INTO secrets VALUES(?,?)",
    scope,
    await vault(env, key, true),
  ).run();
  await insert(env, scope, c);
  const saved = await query(
    env,
    "SELECT data FROM chats WHERE scope=? AND shipment=?",
    scope,
    c.ndr || awb,
  ).first();
  const existing = JSON.parse(saved.data);
  return json({
    conversation_id: existing.id,
    messages:
      blocked || existing.closed ? [] : [{ text: existing.events[1].event }],
  });
}
async function channel(env, scope, c) {
  if (scope.startsWith("demo:"))
    return { pin: serviceable, write: async () => {} };
  const row = await query(
    env,
    "SELECT value FROM secrets WHERE scope=?",
    scope,
  ).first();
  const key = row ? await vault(env, row.value, false) : env.TMS_KEY;
  if (!key || (await digest(key)) !== scope) throw problem(503);
  const api = real(scope, key, env);
  return { pin: api.pin, write: (p) => api.write(c, p) };
}
// A conversation lease serializes human, customer and timer events.
async function change(env, id, scope, fn) {
  const now = Date.now(),
    lease = now + 180000;
  const row = await query(
    env,
    "UPDATE chats SET lease=? WHERE id=? AND lease<? AND (? IS NULL OR scope=?) RETURNING data,scope",
    lease,
    id,
    now,
    scope,
    scope,
  ).first();
  if (!row) throw problem(409);
  const c = JSON.parse(row.data);
  async function save(release = false) {
    if (c.contact && c.outbox?.action === "opt_out")
      await query(
        env,
        "INSERT OR IGNORE INTO suppression VALUES(?)",
        c.contact,
      ).run();
    const due = c.outbox ? Date.now() + 180000 : c.due;
    const result = await query(
      env,
      "UPDATE chats SET data=?,due=?,updated=?,lease=? WHERE id=? AND lease=?",
      JSON.stringify(c),
      due ?? null,
      Date.now(),
      release ? 0 : lease,
      id,
      lease,
    ).run();
    if (!result.meta.changes) throw problem(409);
  }
  try {
    if (
      c.contact &&
      !c.outbox &&
      (await query(
        env,
        "SELECT 1 FROM suppression WHERE contact=?",
        c.contact,
      ).first())
    )
      return;
    const io = { ...(await channel(env, row.scope, c)), save };
    const answer = await fn(c, io);
    await save(true);
    return answer;
  } finally {
    await query(
      env,
      "UPDATE chats SET lease=0 WHERE id=? AND lease=?",
      id,
      lease,
    ).run();
  }
}
function operator(c, body) {
  if (c.closed || c.outbox) throw problem(409);
  if (body.action === "takeover" || body.action === "release") {
    c.manual = body.action === "takeover";
    c.state = c.manual ? "Human" : "Active";
    c.due = null;
    delete c.pending;
    log(c, c.manual ? "Operator joined" : "Automation resumed");
    return;
  }
  if (
    !c.manual ||
    !["address", "slot", "human", "no_promise", "redirect"].includes(
      body.template,
    )
  )
    throw problem(400);
  return reply(c, say(c, body.template));
}
async function list(env, scope, offset, filters = {}) {
  const clauses = ["scope=?"];
  const params = [scope];
  if (filters.q) {
    clauses.push(
      "instr(lower(json_extract(data,'$.brand')||' '||json_extract(data,'$.city')||' '||json_extract(data,'$.awb')),?)>0",
    );
    params.push(String(filters.q).trim().toLowerCase());
  }
  for (const key of ["reason", "state"]) {
    if (filters[key]) {
      clauses.push("json_extract(data,'$." + key + "')=?");
      params.push(String(filters[key]));
    }
  }
  const { results } = await query(
    env,
    "SELECT data FROM chats WHERE " +
      clauses.join(" AND ") +
      " ORDER BY updated DESC,id LIMIT 50 OFFSET ?",
    ...params,
    offset,
  ).all();
  return json(
    results.map((r) => {
      const c = JSON.parse(r.data);
      delete c.contact;
      return c;
    }),
  );
}
// One on-demand scan over the whole scope. Return bucket counts only.
async function insights(env, scope) {
  const { results } = await query(
    env,
    `WITH facts AS (
    SELECT json_extract(data,'$.reason') reason,
           json_extract(data,'$.outcome') outcome,
           (json_extract(data,'$.closed')-json_extract(data,'$.created')) / 60000.0 minutes
      FROM chats WHERE scope=?
  ) SELECT reason, outcome,
     CASE WHEN minutes IS NULL THEN -1 WHEN minutes<15 THEN 0 WHEN minutes<60 THEN 1 WHEN minutes<120 THEN 2 ELSE 3 END bucket,
     count(*) n FROM facts GROUP BY 1,2,3`,
    scope,
  ).all();
  return json(results);
}
async function route(req, env) {
  const url = new URL(req.url),
    path = url.pathname;
  const post = req.method === "POST";
  if (
    post &&
    req.headers.get("Origin") &&
    req.headers.get("Origin") !== url.origin
  )
    throw problem(403);
  if (post && !req.headers.get("content-type")?.includes("application/json"))
    throw problem(415);
  if (Number(req.headers.get("content-length")) > 4096) throw problem(413);
  const body = post ? await req.json().catch(() => null) : {};
  if (!body || typeof body !== "object") throw problem(400);
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const room = path.match(/^\/api\/room\/([a-f0-9-]{36})$/)?.[1];
  if (room) {
    if (!post) {
      const row = await query(
        env,
        "SELECT data FROM chats WHERE id=?",
        room,
      ).first();
      if (!row) throw problem(404);
      const c = JSON.parse(row.data);
      return json({
        brand: c.brand,
        awb: c.awb,
        events: c.events.filter((e) => e.role !== "system"),
        closed: !!c.closed,
        manual: c.manual,
      });
    }
    if (!text || text.length > 1000) throw problem(400);
    return messages(
      await change(env, room, null, (c, io) => turn(c, text, io)),
    );
  }
  if (path.startsWith("/api/eval/")) {
    if (env.ENABLE_EVAL !== "true" || !post) throw problem(404);
    if (path === "/api/eval/conversations") return begin(env, body);
    const id = path.match(
      /^\/api\/eval\/conversations\/([\w-]+)\/messages$/,
    )?.[1];
    if (!id || !text || text.length > 1000) throw problem(400);
    return messages(await change(env, id, null, (c, io) => turn(c, text, io)));
  }
  const session = req.headers.get("X-Session");
  const admin =
    env.OPS_KEY && req.headers.get("Authorization") === "Bearer " + env.OPS_KEY;
  if (req.headers.has("Authorization") && !admin) throw problem(401);
  if (!admin && !/^[a-f0-9-]{36}$/.test(session)) throw problem(401);
  const scope = admin
    ? await digest(env.TMS_KEY || "pilot")
    : "demo:" + session;
  if (path === "/api/insights" && !post) return insights(env, scope);
  if (path === "/api/status")
    return json({ pilot: !!env.TMS_KEY, admin: !!admin });
  if (path === "/api/search" && admin && post)
    return list(env, scope, Math.max(0, Number(body.offset) || 0), body);
  if (path === "/api/chats" && !post)
    return list(
      env,
      scope,
      Math.max(0, Number(url.searchParams.get("offset")) || 0),
    );
  if (path === "/api/demo" && post && !admin) {
    for (const c of await demo()) await insert(env, scope, c);
    return list(env, scope, 0);
  }
  const id = path.match(/^\/api\/chats\/([\w-]+)$/)?.[1];
  if (!id || !post) throw problem(404);
  if (!body.action && (admin || !text || text.length > 1000))
    throw problem(400);
  return messages(
    await change(env, id, scope, (c, io) =>
      body.action ? operator(c, body) : turn(c, text, io),
    ),
  );
}
async function scheduled(event, env) {
  const now = Date.now();
  const { results } = await query(
    env,
    "SELECT id,data,updated FROM chats WHERE due<=? AND lease<? AND (json_extract(data,'$.outbox') IS NOT NULL OR NOT EXISTS (SELECT 1 FROM suppression WHERE contact=json_extract(chats.data,'$.contact'))) ORDER BY due LIMIT 24",
    now,
    now,
  ).all();
  const ticks = [];
  let retried = 0;
  for (const row of results) {
    const c = JSON.parse(row.data);
    if (c.outbox) {
      if (retried++ < 2)
        await change(env, row.id, null, (fresh, io) =>
          fresh.outbox ? commit(fresh, io) : undefined,
        ).catch(() => {});
      continue;
    }
    tick(c, now);
    ticks.push(
      query(
        env,
        "UPDATE chats SET data=?,due=?,updated=? WHERE id=? AND updated=? AND lease=0",
        JSON.stringify(c),
        c.due ?? null,
        now,
        c.id,
        row.updated,
      ),
    );
  }
  if (ticks.length) await env.DB.batch(ticks);
  if (new Date(now).getUTCMinutes() === 0) {
    await query(
      env,
      "DELETE FROM chats WHERE updated<? AND scope LIKE 'demo:%'",
      now - 86400000,
    ).run();
    await query(env, "DELETE FROM pace WHERE until<?", now - 3600000).run();
  }
  if (!env.TMS_KEY) return;
  const cursor = await query(env, "SELECT * FROM sync WHERE id=1").first();
  if (cursor.finished > now - 300000) return;
  const scope = await digest(env.TMS_KEY);
  const api = real(scope, env.TMS_KEY, env);
  let page = cursor.page;
  for (let i = 0; i < 2 && page; i++) {
    const { items, next } = await api.page(page);
    const entries = await Promise.all(
      items.map(async (s) => {
        const c = start(s, crypto.randomUUID());
        c.contact = await contact(s, env.TMS_KEY);
        return c;
      }),
    );
    const batch = [];
    for (let pos = 0; pos < items.length; pos += 10) {
      const group = entries.slice(pos, pos + 10);
      const placeholders = group.map(() => "(?,?,?,?,?,?)").join(",");
      batch.push(
        query(
          env,
          "INSERT OR IGNORE INTO chats(id,scope,shipment,data,due,updated) SELECT * FROM (VALUES " +
            placeholders +
            ") AS v WHERE NOT EXISTS (SELECT 1 FROM suppression WHERE contact=json_extract(v.column4,'$.contact'))",
          ...group.flatMap((c) => [
            c.id,
            scope,
            c.ndr || c.awb,
            JSON.stringify(c),
            c.due,
            c.created,
          ]),
        ),
      );
    }
    batch.push(
      query(
        env,
        "UPDATE sync SET page=?,finished=? WHERE id=1",
        next || 1,
        next ? 0 : now,
      ),
    );
    await env.DB.batch(batch);
    page = next;
  }
}
export default {
  scheduled,
  async fetch(req, env) {
    try {
      return await route(req, env);
    } catch (e) {
      const status =
        Number.isInteger(e.status) && e.status >= 400 && e.status <= 599
          ? e.status
          : 503;
      return json(
        {
          error:
            status === 409
              ? "Conversation unavailable or busy"
              : "Unable to process request",
          code: e.source || "worker-" + e.name,
        },
        status,
      );
    }
  },
};
