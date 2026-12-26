import { start, turn } from "./agent.js";
const samples = [
  ["Wakefit", "CUSTOMER_NOT_REACHABLE", "Mumbai", "en", "400013"],
  ["Plum", "ADDRESS_ISSUE", "Delhi", "hinglish", "110016"],
  ["Bewakoof", "COD_NOT_READY", "Chennai", "ta", "600020"],
  ["Mamaearth", "CUSTOMER_REFUSED", "Bengaluru", "hi", "560038"],
  ["boAt", "FUTURE_DELIVERY_REQUESTED", "Pune", "en", "411021"],
  ["Wakefit", "ADDRESS_ISSUE", "Mumbai", "en", "400021"],
  ["Plum", "COD_NOT_READY", "Delhi", "en", "110016"],
  ["Mamaearth", "CUSTOMER_NOT_REACHABLE", "Chennai", "en", "600020"],
];
export const serviceable = async (code) => samples.some((s) => s[4] === code);
export async function demo() {
  return Promise.all(
    samples.map(async ([brand, reason_code, city, language, pin], i) => {
      const awb = "DEMO" + (10482 + i);
      const now = Date.now();
      const opened = now - (i + 1) * 120000;
      const c = start(
        { awb, ndr_id: awb, brand, reason_code, city, language },
        crypto.randomUUID(),
        opened,
      );
      c.events[1].at = opened;
      if (i === 5 || i === 6) {
        const io = { pin: serviceable, write: async () => {} };
        const request =
          i === 5
            ? "Flat 10, River Street, near Park Gate, PIN " + pin
            : "Pay online";
        await turn(c, request, io, opened + 120000);
        await turn(c, "Yes", io, opened + 300000);
        c.events.forEach((event, index) => {
          event.at =
            index < 2
              ? opened
              : index < c.events.length - 3
                ? opened + 120000
                : opened + 300000;
        });
      }
      if (i === 0) {
        const day =
          new Date(now + 19800000 + 86400000).getUTCDay() === 0
            ? "Day after tomorrow"
            : "Tomorrow";
        await turn(
          c,
          day + " works for me. Can you come in the evening?",
          {},
          now,
        );
        c.events[2].at = now - 65000;
        c.events[3].at = now - 60000;
      }
      c.samplePin = pin;
      return c;
    }),
  );
}
