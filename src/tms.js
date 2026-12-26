const base = "https://d2fx6o52qv8n2b.cloudfront.net/v1";
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export function problem(status, permanent = false) {
  return Object.assign(new Error("Request unavailable"), { status, permanent });
}
export async function digest(value) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
// Slot reservations are shared by all isolates. A rejected request still counts.
export async function reserve(db, tenant) {
  const now = Date.now();
  const row = await db
    .prepare(
      "INSERT INTO pace VALUES (?, ?) ON CONFLICT(tenant) DO UPDATE SET until=max(until,?)+2100 WHERE until < ? RETURNING until",
    )
    .bind(tenant, now + 2100, now, now + 20000)
    .first();
  if (!row) throw problem(429);
  await wait(Math.max(0, row.until - 2100 - Date.now()));
}
export function client(key, pace, send = fetch, sleep = wait) {
  async function request(path, data, token) {
    let source = "transport";
    for (let i = 0; i < 5; i++) {
      await pace();
      let delay = 300 * 2 ** i + Math.random() * 250;
      try {
        const headers = { Authorization: "Bearer " + key };
        if (data) {
          headers["Content-Type"] = "application/json";
          headers["Idempotency-Key"] = token;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        let res;
        try {
          res = await send(base + path, {
            headers,
            method: data ? "POST" : "GET",
            body: JSON.stringify(data),
            redirect: "manual",
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timer);
        }
        source = "upstream-" + res.status;
        if (res.ok) return res.status === 204 ? {} : await res.json();
        if (res.status === 429)
          delay = Math.max(
            delay,
            Number(res.headers.get("Retry-After") || 2) * 1000,
          );
        else if (res.status < 500 && res.status !== 408)
          throw problem(res.status, true);
      } catch (error) {
        if (error.permanent) throw error;
        source = [
          "TypeError",
          "TimeoutError",
          "SyntaxError",
          "AbortError",
        ].includes(error.name)
          ? error.name
          : "transport";
      }
      if (i < 4) await sleep(delay);
    }
    throw Object.assign(problem(503), { source });
  }
  async function page(n = 1, awb = "", size = 50) {
    const r = await request(
      "/ndr?status=open&page=" +
        n +
        "&per_page=" +
        size +
        (awb ? "&awb=" + encodeURIComponent(awb) : ""),
    );
    const items = Array.isArray(r)
      ? r
      : (r.items ?? r.events ?? r.data ?? r.ndrs ?? r.results);
    if (!Array.isArray(items)) throw problem(502);
    return { items, next: r.next_page ?? null };
  }
  async function lookup(awb) {
    const event = (await page(1, awb)).items.find((x) => x.awb === awb);
    if (!event) throw problem(404, true);
    return event;
  }
  async function pin(code) {
    const data = await request("/pincodes/" + code);
    return (
      (data.serviceable ?? data.is_serviceable ?? data.data?.serviceable) ===
      true
    );
  }
  async function write(c, p) {
    const { date, slot, line1, landmark, city, pincode } = p;
    const [path, body] = {
      reattempt: [
        "reattempt",
        { date, slot, note: "Customer confirmed in chat" },
      ],
      address_update: ["address", { line1, landmark, city, pincode }],
      prepaid: ["payment-mode", { mode: "prepaid" }],
      rto: ["rto", { reason: "Customer confirmed return" }],
      opt_out: ["opt-out", {}],
    }[p.action];
    const token = await digest(JSON.stringify([c.ndr, c.awb, path, body]));
    return request(
      "/shipments/" + encodeURIComponent(c.awb) + "/" + path,
      body,
      token,
    );
  }
  const shipment = (awb) => request("/shipments/" + encodeURIComponent(awb));
  return { lookup, page, pin, write, shipment };
}
