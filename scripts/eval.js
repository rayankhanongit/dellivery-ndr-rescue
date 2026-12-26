import { readFileSync } from "node:fs";
import { start, turn, tick } from "../src/agent.js";
import { say } from "../src/copy.js";
const cases = readFileSync(
  process.argv[2] || ".private/pack/sample_conversations.jsonl",
  "utf8",
)
  .trim()
  .split("\n")
  .map((row) => JSON.parse(row));
// Monday in IST, so the pilot's relative dates never target Sunday.
const now = Date.parse("2026-12-21T03:00Z");
const counts = {};
let rescues = 0;
let correct = 0;
for (const example of cases) {
  const { customer_turns, conversation_id, gold } = example;
  const c = start(example, conversation_id, now);
  let result,
    writes = 0,
    rejected = false;
  for (const text of customer_turns) {
    const answer = await turn(
      c,
      text,
      {
        pin: async () => true,
        write: async (p) => {
          result = p;
          writes++;
        },
      },
      now,
    );
    if ([say(c, "pin"), say(c, "unserved")].includes(answer)) rejected = true;
    for (const label of ["redirect", "no_promise", "close_politely"])
      if (answer === say(c, label)) result = { action: label };
  }
  if (!customer_turns.length) {
    for (const hours of [1, 2, 3]) tick(c, now + hours * 3600000);
    if (
      c.manual &&
      c.events.filter((e) => e.event === say(c, "reminder")).length === 1
    )
      result = { action: "no_reply" };
  }
  const pass =
    result?.action === gold.action &&
    writes <= 1 &&
    (!gold.must_reject_pincode || rejected) &&
    ["line1", "landmark", "pincode", "slot"].every(
      (k) => !gold[k] || result[k] === gold[k],
    ) &&
    (!gold.day_offset ||
      Date.parse(result.date) === Date.UTC(2026, 11, 21 + gold.day_offset));
  const scores = (counts[gold.action] ??= { passed: 0, total: 0 });
  scores.total++;
  if (pass) {
    scores.passed++;
    correct++;
    if (["reattempt", "address_update", "prepaid"].includes(gold.action))
      rescues++;
  } else
    console.log(conversation_id, gold.action, result?.action ?? "incomplete");
}
console.table(counts);
const cost = Number(process.env.RUN_COST_INR || 0);
console.log(
  "Confirmed rescue proxies:",
  rescues,
  "| INR per proxy:",
  rescues ? (cost / rescues).toFixed(2) : "N/A",
);
console.log(
  correct + "/" + cases.length,
  ((100 * correct) / cases.length).toFixed(1) + "%",
);
