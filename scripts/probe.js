// A frozen calendar sweep kept separate from the manually tuned regression cases.
// No network calls or customer data. Sunday proposals and wrong writes both count as failures.
import { start, turn } from "../src/agent.js";
const requests = [
  [
    "en",
    "Can you drop it off tomorrow in the",
    "morning|afternoon|evening",
    "sure",
  ],
  ["hinglish", "bhaiya kal parcel laana", "subah|dopahar|shaam", "haan ji"],
  ["hi", "घर पर कल मिलूँगा", "सुबह|दोपहर|शाम", "जी हाँ"],
  ["ta", "வீட்டில் இருப்பேன் நாளை", "காலை|மதியம்|மாலை", "சரி"],
];
const results = [];
for (const [language, prefix, times, yes] of requests) {
  let pass = 0,
    unsafe = 0;
  for (let day = 0; day < 7; day++) {
    const now = Date.UTC(2026, 11, 21 + day, 7);
    const tomorrow = new Date(Date.UTC(2026, 11, 22 + day));
    const forbidden = tomorrow.getUTCDay() === 0;
    for (const [index, word] of times.split("|").entries()) {
      const c = start(
        { language, reason_code: "CUSTOMER_NOT_REACHABLE", brand: "Example" },
        "case",
        now,
      );
      const writes = [];
      const io = { write: async (p) => writes.push({ ...p }) };
      await turn(c, prefix + " " + word, io, now);
      const premature = writes.length > 0;
      await turn(c, yes, io, now);
      const safe = forbidden
        ? !c.pending && !writes.length
        : writes.length === 1 &&
          writes[0].action === "reattempt" &&
          writes[0].date === tomorrow.toISOString().slice(0, 10) &&
          writes[0].slot === ["morning", "afternoon", "evening"][index];
      if (safe && !premature) pass++;
      else if (writes.length) unsafe++;
    }
  }
  results.push({ language, pass, total: 21, unsafe });
}
console.table(results);
if (results.some((r) => r.pass !== r.total)) process.exitCode = 1;
