import { digits, normalize, uncertain } from "./language.js";
import { languages, say } from "./copy.js";
import { classify } from "./model.js";
export const brands = {
  Wakefit: {
    tone: "formal",
    languages,
    allowed: ["reattempt", "address_update", "prepaid", "rto"],
  },
  default: {
    tone: "friendly",
    languages,
    allowed: ["reattempt", "address_update", "prepaid", "rto"],
  },
};
const policy = (c) =>
  Object.hasOwn(brands, c.brand) ? brands[c.brand] : brands.default;
export function log(c, event, role = "system", now = Date.now()) {
  c.events.push({ event, role, at: now });
}
export function reply(c, text) {
  log(c, text, c.manual ? "operator" : "agent");
  return text;
}
export function start(s, id, now = Date.now()) {
  const c = {
    id,
    attempted: s.attempted_at,
    awb: s.awb,
    ndr: s.ndr_id,
    brand: s.brand,
    reason: s.reason_code,
    city: s.address?.city ?? s.city,
    mode: s.payment_mode || "COD",
    lang: s.customer?.preferred_language || s.language,
    created: now,
    state: "Waiting",
    events: [],
    due: now + 1800000,
  };
  if (!policy(c).languages.includes(c.lang)) c.lang = policy(c).languages[0];
  log(c, "NDR received · " + c.reason, "system", now);
  const reason = /not ordered|never ordered/i.test(s.courier_remark)
    ? "NOT_ORDERED"
    : c.reason;
  reply(
    c,
    (policy(c).tone === "friendly" ? "👋 " : "") +
      c.brand +
      " · " +
      say(c, reason) +
      (reason === "ADDRESS_ISSUE"
        ? " " + say(c, "address")
        : reason === "CUSTOMER_NOT_REACHABLE" ||
            reason === "FUTURE_DELIVERY_REQUESTED"
          ? " " + say(c, "slot")
          : ""),
  );
  return c;
}
export function tick(c, now = Date.now()) {
  if (!c.due || now < c.due || c.closed || c.manual) return;
  if (!c.reminded) {
    c.reminded = true;
    c.due = now + 3600000;
    reply(c, say(c, "reminder"));
  } else {
    c.manual = true;
    c.due = null;
    c.state = "Needs ops";
    log(c, "No reply after reminder");
  }
}
function language(text, prev) {
  if (/\b(naalai|nalai|kaalai|maalai|mathiyam|venum)\b/i.test(text))
    return "ta";
  if (/[\u0900-\u097f]/.test(text)) return "hi";
  if (/[\u0b80-\u0bff]/.test(text)) return "ta";
  if (
    /\b(haan|han|hai|tha|kal|parso|aaj|bhej\w*|karo|nahi|nhi|kaun|chahiye|bhaiya|lekin|galat|kya|pehle|subah|shaam|sahi|ghar|tum|pagal|wapas|mera|mujhe|batao|lunga)\b/i.test(
      text,
    )
  )
    return "hinglish";
  if (
    /\b(i|the|my|please|tomorrow|can you|today|send me|what|morning|evening|return it|cancel it|pay online|wrong address|deliver|discount|refund|idiots|cricket|address is|house no)\b/i.test(
      text,
    )
  )
    return "en";
  return prev;
}
export function dateAt(offset, now = Date.now()) {
  return new Date(now + 19800000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
}
export const validDate = (d, now) =>
  d >= dateAt(0, now) &&
  d <= dateAt(3, now) &&
  new Date(d).getUTCDay() !== 0 &&
  [0, 1, 2, 3].some((i) => dateAt(i, now) === d);
function schedule(t, now) {
  let date = t.match(/\b\d{4}-\d\d-\d\d\b/)?.[0];
  const days = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ];
  const day = days.findIndex((d) => t.includes(d));
  const relative = t.match(
    /(?:in |after )?(\d+) days? (?:later|from now)|(?:in |after )(\d+) days?/,
  );
  const offset = relative
    ? Math.min(4, Number(relative[1] || relative[2]))
    : /day after tomorrow|parso|परस|மறுநாள்/.test(t)
      ? 2
      : /tomorrow|tmrw|tmr\b|naalai|nalai|\bkal\b|कल|நாளை/.test(t)
        ? 1
        : /today|aaj|आज|இன்று/.test(t)
          ? 0
          : day >= 0
            ? (day - new Date(dateAt(0, now)).getUTCDay() + 7) % 7
            : null;
  if (!date && offset !== null) date = dateAt(offset, now);
  const slot = /morning|subah|subha|savere|सुबह|காலை|kaalai/.test(t)
    ? "morning"
    : /afternoon|noon|dopahar|dophar|dopehar|दोपहर|மதிய|mathiyam/.test(t)
      ? "afternoon"
      : /evening|shaam|sham|शाम|மாலை|maalai/.test(t)
        ? "evening"
        : undefined;
  return { date, slot };
}
export function parseAddress(text, old = {}) {
  const a = { ...old };
  const pin = text.match(/(?:^|\D)(\d{5,7})(?!\d)/)?.[1];
  if (pin) a.pincode = pin;
  let line = text
    .replace(
      /(?:,?\s*(?:pin(?:\s*code)?|पिनकोड|பின்கோடு)?\s*[:\-]?\s*)\b\d{5,7}\b/i,
      "",
    )
    .replace(/^.*[।.]\s+(?=[a-z0-9])/i, "")
    .replace(
      /^(?:it is|full address|address is|address|my address is|new address)\s*:?\s*/i,
      "",
    )
    .trim();
  const landmark =
    line.match(
      /(?:^|[,\s]+)(?:near(?:by)?|landmark(?: is)?|opposite|beside|पास में)(?:\s*[:\-]\s*|\s+)(.+)$/i,
    ) || line.match(/(?:^|,\s*)([^,]+?)\s+(?:ke paas|के पास|அருகில்)$/i);
  if (landmark) {
    a.landmark = landmark[1].replace(/[, .]+$/, "").trim();
    line = line.slice(0, landmark.index);
  }
  if (/\d/.test(line) && !/(?:\d[ -]?){10}/.test(line))
    a.line1 = line.replace(/[, ]+$/, "").trim();
  return a;
}
const affirmative =
  /^(?:seri|sari|yes|y|yeah|yep|sure|ok(?:ay)?|correct|confirm(?:ed)?|go ahead|proceed|sounds good|absolutely|bilkul|kar do|pakka|बिल्कुल|ठीक है|சரி தான்|haan|han|ji|sahi|theek|हाँ|हां|जी|सही|ஆம்|சரி)(?:[ ,.!।]*(?:please|correct|confirm|do it|go ahead|proceed|kar do|hai|sahi hai|bilkul|ji|हाँ|हां|सही है|करें|சரி))*[ ,.!।]*$/i;
export function isStop(t) {
  return /^\s*(?:please\s+)?(?:stop(?! wasting)|unsubscribe|opt[ -]?out|do not (?:message|contact)|don't (?:message|contact)|मैसेज बंद|संदेश बंद|நிறுத்து)(?:$|[\s.!।,])/i.test(
    t,
  );
}
function summary(c, p) {
  return (
    say(c, p.action) +
    (p.date
      ? " · " + p.date + " · " + say(c, p.slot)
      : p.line1
        ? " · " + [p.line1, p.landmark, p.city, p.pincode].join(", ")
        : "")
  );
}
function propose(c, p) {
  if (
    !policy(c).allowed.includes(p.action) ||
    (p.action === "prepaid" && c.mode !== "COD")
  )
    return handoff(c);
  c.pending = p;
  return reply(c, summary(c, p) + " — " + say(c, "confirm"));
}
function handoff(c) {
  const answer = reply(c, say(c, "human"));
  c.manual = true;
  c.state = "Needs ops";
  c.due = null;
  delete c.pending;
  return answer;
}
function close(c, state, now) {
  c.closed = now;
  c.state = state;
  c.due = null;
  delete c.pending;
}
export async function commit(c, io, now = Date.now()) {
  const p = c.outbox;
  let acknowledged = false;
  if (p.date && !validDate(p.date, now)) {
    delete c.outbox;
    return handoff(c);
  }
  try {
    await io.write(p);
    acknowledged = true;
    log(c, "TMS acknowledged · " + p.action);
  } catch (e) {
    log(c, "TMS unverified · " + p.action);
    if (e.permanent) {
      delete c.outbox;
      if (p.action !== "opt_out") return handoff(c);
    }
    if (p.action !== "opt_out") {
      c.state = "Pending sync";
      return reply(c, say(c, "retry"));
    }
  }
  if (p.action === "opt_out") {
    if (acknowledged) delete c.outbox;
    if (c.outcome === "opt_out") return;
    c.outcome = "opt_out";
    close(c, "Opted out", now);
    return reply(c, say(c, "opt_out"));
  }
  delete c.outbox;
  c.outcome = p.action;
  close(c, p.action === "rto" ? "Returned" : "Rescued", now);
  return reply(
    c,
    say(c, "done") + (p.date || p.line1 ? " " + summary(c, p) : ""),
  );
}
export async function turn(c, text, io, now = Date.now()) {
  if (c.outcome === "opt_out") return;
  const t = normalize(text);
  if (c.closed && !isStop(t)) return;
  log(c, text, "customer", now);
  c.due = null;
  const lang = language(text.trim(), c.lang);
  if (policy(c).languages.includes(lang)) c.lang = lang;
  if (isStop(t)) {
    c.outbox = { action: "opt_out" };
    await io.save?.();
    return commit(c, io, now);
  }
  if (c.manual) return;
  if (c.outbox) return commit(c, io, now);
  c.state = "Active";
  if (
    /idiot|useless|hell\b|worst company|stupid|fuck|bastard|shut up|pagal|bekaar|bakwas|chutiya|बेकार|परेशान मत|बेवकूफ|பயனற்ற|தொல்லை|முட்டாள்/.test(
      t,
    )
  ) {
    c.outcome = "close_politely";
    close(c, "Closed", now);
    return reply(c, say(c, c.outcome));
  }
  if (
    /refund|discount|free (shipping|delivery)|cashback|छूट|रिफंड|தள்ளுபடி|பணம் திரும்ப/.test(
      t,
    )
  ) {
    delete c.pending;
    return reply(c, say(c, "no_promise"));
  }
  if (c.pending && affirmative.test(t)) {
    c.outbox = c.pending;
    delete c.pending;
    await io.save?.();
    return commit(c, io, now);
  }
  delete c.pending;
  if (
    /don't (cancel|return)|do not (cancel|return)|cancel mat|रद्द मत|not prepaid|don't want (to pay|prepaid)|no online/.test(
      t,
    )
  )
    return reply(c, say(c, "slot"));
  if (/^(no|nope|nahin?|नहीं|இல்லை)[.!। ]*$/.test(t)) {
    c.draft = null;
    return reply(c, say(c, "redirect"));
  }
  if (
    /already paid|charged twice|payment failed|पैसे कट|भुगतान कर दिया|பணம் செலுத்திவிட்டேன்/.test(
      t,
    )
  )
    return handoff(c);
  if (uncertain(t)) {
    delete c.draft;
    return reply(c, say(c, "clarify"));
  }
  if (/human|speak to (a |an )?agent|support team|agent please/.test(t))
    return handoff(c);
  if (
    /\bcancel\b|return (it|this|my|the|to)|^return$|refuse|don't want|do not want|not interested|never ordered|did(n't| not) order|not ordered|nahi kiya|nahi ki|nahi chahiye|nhi chahiye|mat bhej|wapas|वापस|नहीं चाहिए|रद्द|नहीं किया|வேண்டாம்|ரத்து|திருப்பி அனுப்ப|செய்யவில்லை/.test(
      t,
    )
  ) {
    c.draft = null;
    return propose(c, { action: "rto" });
  }
  if (
    /prepaid|pay ?online|online pay|payment link|\bupi\b|pay by card|pay digitally|pay now|send (me )?(a |the )?link|online kar|ऑनलाइन|यूपीआई|भुगतान लिंक|ஆன்லை|கட்டண இணைப்பு/.test(
      t,
    )
  ) {
    c.draft = null;
    return propose(c, { action: "prepaid" });
  }
  const { date, slot } = schedule(t, now);
  if (
    (date || slot) &&
    !/\b(address|pin|flat|house)\b|match|cricket|मैच|மேட்ச்|weather/.test(t)
  ) {
    const draft =
      c.draft?.action === "reattempt" ? c.draft : { action: "reattempt" };
    if (slot) draft.slot = slot;
    if (date) draft.date = date;
    c.draft = draft;
    if (draft.date && !validDate(draft.date, now)) {
      delete draft.date;
      return reply(c, say(c, "invalid") + " " + say(c, "slot"));
    }
    return draft.date && draft.slot
      ? propose(c, draft)
      : reply(c, say(c, "slot"));
  }
  if (/(?:\d[ -]?){10}/.test(t)) return reply(c, say(c, "address"));
  const intent = classify(t);
  if (intent === "human") return handoff(c);
  if (
    ["prepaid", "rto"].includes(intent) &&
    !c.draft &&
    !/\b(not|never|no|don't|nahi|without)\b|नहीं|வேண்டாம்/.test(t)
  )
    return propose(c, { action: intent });
  if (
    c.draft?.action === "address_update" ||
    /\d{5,}|address|landmark|flat |house |pincode|पता|முகவரி/.test(t) ||
    intent === "address" ||
    (c.reason === "ADDRESS_ISSUE" && /\d/.test(t))
  ) {
    const a = parseAddress(
      digits(text),
      c.draft?.action === "address_update"
        ? c.draft
        : { action: "address_update", city: c.city },
    );
    c.draft = a;
    if (!a.line1 || !a.landmark || !a.city) return reply(c, say(c, "address"));
    if (!/^[1-9]\d{5}$/.test(a.pincode)) return reply(c, say(c, "pin"));
    let ok;
    try {
      ok = await io.pin(a.pincode);
    } catch {
      return reply(c, say(c, "retry"));
    }
    log(c, "Serviceability · " + (ok ? "available" : "unavailable"));
    if (!ok) {
      delete a.pincode;
      return reply(c, say(c, "unserved"));
    }
    return propose(c, a);
  }
  return reply(
    c,
    say(c, ["prepaid", "rto"].includes(intent) ? "redirect" : intent),
  );
}
