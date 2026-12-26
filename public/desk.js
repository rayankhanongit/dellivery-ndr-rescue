import { drawReport } from "./insights.js";
const $ = (id) => document.getElementById(id);
const esc = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const labels = {
  CUSTOMER_NOT_REACHABLE: "Customer unreachable",
  ADDRESS_ISSUE: "Address issue",
  COD_NOT_READY: "Cash unavailable",
  FUTURE_DELIVERY_REQUESTED: "Later delivery",
  CUSTOMER_REFUSED: "Delivery refused",
};
const names = { en: "English", hi: "Hindi", ta: "Tamil", hinglish: "Hinglish" };
const icons = [
  "M4 4h16v12H9l-5 4z M8 9h8 M8 12h4",
  "M4 12l5 5L20 6",
  "M3 18l6-6 4 4 8-10 M15 6h6v6",
  "M12 7v5l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0",
];
const admin = sessionStorage.opsKey;
const session = (localStorage.sessionId ??= crypto.randomUUID());
let rows = [],
  selected,
  busy = false,
  version = "",
  limit = 50;
const hour = (at) =>
  new Date(at).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
  });
const reason = (c) => labels[c.reason] || c.reason;
function badge(c) {
  const color = c.manual
    ? "manual"
    : c.closed && c.state !== "Rescued"
      ? "muted"
      : c.state === "Waiting"
        ? "waiting"
        : c.state === "Active"
          ? "active"
          : "";
  return '<span class="badge ' + color + '">' + esc(c.state) + "</span>";
}
async function api(path, data) {
  const res = await fetch("/api/" + path, {
    headers: {
      "Content-Type": "application/json",
      "X-Session": session,
      ...(admin ? { Authorization: "Bearer " + admin } : {}),
    },
    method: data ? "POST" : "GET",
    body: JSON.stringify(data),
  });
  if (!res.ok)
    throw Error("Request failed (" + res.status + "). Refresh and retry.");
  return res.json();
}
function metrics() {
  const done = rows.filter((c) =>
    ["reattempt", "address_update", "prepaid", "rto"].includes(c.outcome),
  );
  const saved = done.filter((c) => c.state === "Rescued").length;
  const times = done.map((c) => c.closed - c.created).sort((a, b) => a - b);
  const median = times.length
    ? (times[Math.floor(times.length / 2)] +
        times[Math.floor((times.length - 1) / 2)]) /
      2
    : 0;
  const values = [
    ["Contacted", rows.length, "Conversations started"],
    ["Resolved", done.length, "Confirmed outcomes"],
    [
      "Rescued",
      Math.round((100 * saved) / (rows.length || 1)) + "%",
      saved + " of " + rows.length + " contacted",
    ],
    [
      "Median resolution",
      times.length
        ? median < 60000
          ? "<1 min"
          : Math.round(median / 60000) + " min"
        : "—",
      "First contact to write-back",
    ],
  ];
  $("metrics").innerHTML = values
    .map(
      ([label, value, detail], i) =>
        '<div class="metric"><p>' +
        label +
        "</p><b>" +
        value +
        "</b><small>" +
        detail +
        '</small><span class="mark"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="' +
        icons[i] +
        '"/></svg></span></div>',
    )
    .join("");
}
async function showView(insights) {
  if (insights) {
    $("insightsView").disabled = true;
    try {
      const data = await api("insights");
      drawReport($("report"), data, labels);
      $("notice").textContent = "";
    } catch (e) {
      $("notice").textContent = e.message;
      return;
    } finally {
      $("insightsView").disabled = false;
    }
  }
  $("inbox").hidden = insights;
  $("metrics").hidden = insights;
  $("report").hidden = !insights;
  $("heading").textContent = insights
    ? "Recovery insights"
    : "Delivery exceptions";
  $("sub").textContent = insights
    ? (admin ? "Pilot" : "Simulated demo") +
      " · All shipments · Reopen to refresh"
    : admin
      ? "Pilot · Metrics cover loaded shipments"
      : "Dellivery  /  Demo workspace · Simulated shipments";
  $("inboxView").setAttribute("aria-pressed", String(!insights));
  $("insightsView").setAttribute("aria-pressed", String(insights));
  $("sync").hidden = insights;
}
$("inboxView").onclick = () => showView(false);
$("insightsView").onclick = () => showView(true);
function render() {
  const q = $("search").value.trim().toLowerCase();
  const filtered = rows.filter(
    (c) =>
      (!$("state").value || c.state === $("state").value) &&
      (!$("reason").value || c.reason === $("reason").value) &&
      [c.brand, c.city, c.awb].join(" ").toLowerCase().includes(q),
  );
  $("total").textContent = filtered.length;
  if (!filtered.some((c) => c.id === selected)) selected = filtered[0]?.id;
  $("list").innerHTML =
    filtered
      .map(
        (c) =>
          '<button class="ticket ' +
          (c.id === selected ? "selected" : "") +
          '" data-id="' +
          esc(c.id) +
          '"><div class="split">' +
          '<span class="brand"><span class="stamp stamp' +
          (c.brand.charCodeAt(0) % 5) +
          '">' +
          esc(c.brand.slice(0, 1)) +
          "</span>" +
          esc(c.brand) +
          "</span>" +
          badge(c) +
          "</div><p>" +
          esc(reason(c)) +
          '</p><div class="split"><small>' +
          esc(c.awb) +
          "</small><small>" +
          esc(c.city) +
          "</small></div></button>",
      )
      .join("") || '<p class="empty">No matching shipments</p>';
  const c = filtered.find((c) => c.id === selected);
  if (!c) {
    for (const k of ["title", "chat", "composer", "details", "timeline"])
      $(k).replaceChildren();
    version = "";
    return;
  }
  const key = JSON.stringify(c);
  if (key === version) return;
  version = key;
  $("title").innerHTML =
    '<div class="who"><span class="initial">' +
    esc(c.brand[0]) +
    "</span><div><h2>" +
    esc(c.brand) +
    "</h2><p>" +
    esc(c.awb) +
    " · " +
    esc(names[c.lang]) +
    "</p></div></div>" +
    (c.closed || c.outbox
      ? badge(c)
      : '<button id="take">' +
        (c.manual ? "Resume agent" : "Take over") +
        "</button>");
  if ($("take"))
    $("take").onclick = () =>
      send({ action: c.manual ? "release" : "takeover" });
  const link = document.createElement("a");
  link.href = "/chat.html#" + c.id;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "Customer chat ↗";
  link.title = "Private link · Anyone with this link can reply";
  $("title").append(link);
  const who = {
    agent: "Rescue agent",
    customer: "Customer",
    operator: "Operator",
  };
  $("chat").innerHTML = c.events
    .filter((e) => e.role !== "system")
    .map(
      (e) =>
        '<div class="bubble ' +
        esc(e.role) +
        '"><b>' +
        esc(who[e.role]) +
        "</b>" +
        esc(e.event) +
        "<time>" +
        hour(e.at) +
        "</time></div>",
    )
    .join("");
  $("chat").insertAdjacentHTML(
    "afterbegin",
    '<span class="day">' +
      new Date(c.created).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        timeZone: "Asia/Kolkata",
      }) +
      " · " +
      esc(reason(c)) +
      "</span>",
  );
  requestAnimationFrame(() => {
    $("chat").scrollTop = $("chat").scrollHeight;
  });
  $("details").innerHTML = [
    ["Failure reason", reason(c)],
    ["Destination", c.city],
    ...(c.attempted
      ? [
          [
            "Failed attempt",
            new Date(c.attempted).toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
            }) + " IST",
          ],
        ]
      : []),
    ["Payment", c.outcome === "prepaid" ? "Prepaid requested" : c.mode],
    ["Status", c.state],
    [
      "Assigned to",
      c.closed ? "Closed" : c.manual ? "Ops desk" : "Rescue agent",
    ],
  ]
    .map(([l, v]) => "<p>" + l + "</p><div>" + esc(v) + "</div>")
    .join("");
  $("timeline").innerHTML = c.events
    .slice()
    .reverse()
    .map(
      (e) =>
        '<div class="event">' +
        esc(
          who[e.role]
            ? who[e.role] + " message"
            : e.event.startsWith("NDR received")
              ? "Delivery failed"
              : e.event,
        ) +
        "<time>" +
        hour(e.at) +
        " IST</time></div>",
    )
    .join("");
  compose(c);
}
function compose(c) {
  const box = $("composer");
  if (c.closed || c.outbox) {
    box.textContent = c.outbox
      ? "Waiting for TMS verification"
      : "Conversation closed · " + c.state;
    return;
  }
  if (c.manual) {
    box.innerHTML =
      "<p>Operator mode · Approved replies in " +
      esc(names[c.lang]) +
      '</p><form><select aria-label="Approved reply"><option value="slot">Ask for delivery slot</option><option value="address">Request address details</option><option value="human">Acknowledge review</option><option value="redirect">Offer delivery options</option><option value="no_promise">Explain refund policy</option></select><button class="primary">Send</button></form>';
    box.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      send({ action: "operator", template: box.querySelector("select").value });
    };
    return;
  }
  if (admin) {
    box.textContent =
      "Pilot case · Open the private customer chat to test, or take over to reply as an operator.";
    return;
  }
  const next =
    new Date(Date.now() + 19800000 + 86400000).getUTCDay() === 0
      ? "Day after tomorrow"
      : "Tomorrow";
  const chips = c.pending
    ? [
        "Yes",
        "No",
        ...(c.pending.date
          ? [
              c.pending.slot === "morning"
                ? "Evening instead"
                : "Morning instead",
            ]
          : []),
      ]
    : c.reason === "ADDRESS_ISSUE"
      ? ["Flat 8, Lake Road, near Main Gate, PIN " + c.samplePin, "Return it"]
      : [next + " morning", "Pay online", "Return it"];
  box.innerHTML =
    "<p>Reply as customer" +
    (c.samplePin && c.reason === "ADDRESS_ISSUE"
      ? " · Demo PIN " + esc(c.samplePin)
      : "") +
    '</p><div class="chips">' +
    chips.map((t) => "<button>" + esc(t) + "</button>").join("") +
    '</div><form><input aria-label="Customer message" placeholder="Type a message…" required maxlength="1000"><button class="primary">Send →</button></form>';
  for (const b of box.querySelectorAll("button[type],.chips button"))
    b.onclick = () => send({ text: b.textContent });
  box.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    const text = box.querySelector("input").value.trim();
    if (text) send({ text });
  };
}
async function load() {
  const filters = {
    q: $("search").value.trim(),
    reason: $("reason").value,
    state: $("state").value,
  };
  const pageAt = (offset) =>
    admin
      ? api("search", { ...filters, offset })
      : api("chats?offset=" + offset);
  let data = await pageAt(0);
  if (!admin && !data.length) data = await api("demo", {});
  while (data.length < limit && data.length && data.length % 50 === 0) {
    const page = await pageAt(data.length);
    if (!page.length) break;
    data.push(...page);
  }
  rows = data;
  $("more").hidden = rows.length < limit;
  metrics();
  render();
  $("sync").textContent = "Live · " + hour(Date.now());
  $("notice").textContent = "";
}
async function run(task) {
  if (busy) return;
  busy = true;
  try {
    await task();
  } catch (e) {
    $("sync").textContent = "Disconnected";
    $("notice").textContent = e.message;
  } finally {
    busy = false;
  }
}
function send(body) {
  run(async () => {
    const id = selected;
    $("sync").textContent = "Sending…";
    await api("chats/" + id, body);
    await load();
  });
}
$("list").onclick = (e) => {
  const b = e.target.closest("button");
  if (b) {
    selected = b.dataset.id;
    render();
    if (innerWidth <= 720) $("title").scrollIntoView();
  }
};
for (const status of [
  "Waiting",
  "Active",
  "Human",
  "Needs ops",
  "Pending sync",
  "Rescued",
  "Returned",
  "Closed",
  "Opted out",
])
  $("state").add(new Option(status, status));
for (const [key, value] of Object.entries(labels))
  $("reason").add(new Option(value, key));
let filterTimer;
function reloadFilters() {
  if (busy) {
    filterTimer = setTimeout(reloadFilters, 300);
    return;
  }
  limit = 50;
  run(load);
}
for (const field of ["search", "state", "reason"])
  $(field).oninput = () => {
    render();
    if (admin) {
      clearTimeout(filterTimer);
      filterTimer = setTimeout(reloadFilters, 400);
    }
  };
$("refresh").onclick = () => run(load);
$("more").onclick = () => {
  limit += 50;
  run(load);
};
$("reset").onclick = () => {
  localStorage.removeItem("sessionId");
  sessionStorage.removeItem("opsKey");
  location.reload();
};
$("pilot").onclick = () => $("login").showModal();
$("login").querySelector("form").onsubmit = (e) => {
  e.preventDefault();
  sessionStorage.opsKey = $("password").value;
  location.reload();
};
$("pilot").hidden = !!admin;
$("dismiss").onclick = () => $("login").close();
if (admin) {
  $("sub").textContent = "Pilot · Metrics cover loaded shipments";
  $("reset").textContent = "Exit pilot";
}
run(load);
setInterval(
  () => {
    if (
      !$("inbox").hidden &&
      !document.hidden &&
      !document.querySelector("#composer input")?.value
    )
      run(load);
  },
  admin ? 60000 : 15000,
);
