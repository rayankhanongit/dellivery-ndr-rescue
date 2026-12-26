const weekdays = [
  /रविवार|ஞாயிறு|ஞாயிற்றுக்கிழமை/g,
  /सोमवार|திங்கள்(?:கிழமை)?/g,
  /मंगलवार|செவ்வாய்(?:க்கிழமை)?/g,
  /बुधवार|புதன்(?:கிழமை)?/g,
  /गुरुवार|बृहस्पतिवार|வியாழன்(?:கிழமை)?/g,
  /शुक्रवार|வெள்ளி(?:க்கிழமை)?/g,
  /शनिवार|சனி(?:க்கிழமை)?/g,
];
const english = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
export function digits(text) {
  return text
    .replace(/[०-९௦-௯]/gu, (ch) =>
      String(ch.charCodeAt(0) - (ch < "௦" ? 0x966 : 0xbe6)),
    )
    .replace(/\b(\d{3})[ -](\d{3})\b/g, "$1$2");
}
// Canonicalize only delivery language. The address parser receives the original spelling.
export function normalize(text) {
  let t = digits(text.normalize("NFC"))
    .trim()
    .toLowerCase()
    .replaceAll("’", "'")
    .replace(/\s+/g, " ");
  weekdays.forEach((pattern, i) => {
    t = t.replace(pattern, english[i]);
  });
  return t
    .replace(/\b(tom+m?or+o+w?|tmrw|tmr|tmro|tomorow|tommorow)\b/g, "tomorrow")
    .replace(/\b(mrng|mornin|moring|mornng|mrning|subha)\b/g, "morning")
    .replace(/\b(evn?ing|evenin|evng|evenig)\b/g, "evening")
    .replace(/\b(aftn|afternon|aftrnoon)\b/g, "afternoon")
    .replace(
      /\b(one|two|three|four|five|six|seven) (?=days?\b)/g,
      (_, word) =>
        String(
          ["", "one", "two", "three", "four", "five", "six", "seven"].indexOf(
            word,
          ),
        ) + " ",
    )
    .replace(
      /\b(?:not|no) (?:morning|evening|afternoon)[, ]+(?:but )?(morning|afternoon|evening)\b/,
      "$1",
    );
}
export function uncertain(t) {
  const slots = [
    /morning|subah|सुबह|காலை/,
    /afternoon|dopahar|दोपहर|மதிய/,
    /evening|shaam|शाम|மாலை/,
  ];
  const distinct = slots.filter((pattern) => pattern.test(t)).length;
  const dates =
    t.match(
      /day after tomorrow|today|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day|\d{4}-\d\d-\d\d/g,
    ) || [];
  return (
    distinct > 1 ||
    new Set(dates).size > 1 ||
    /(?:cancel|return|reschedule|pay online|retry|delivery|रद्द|वापस).{0,35}(?:\bor\b|या फिर|அல்லது).{0,35}(?:cancel|return|reschedule|pay|retry|tomorrow|delivery|भेज|रद्द)/.test(
      t,
    ) ||
    /(?:do not|don't|dont|not|never|no)\s+(?:want (?:a |to )?)?(?:come|deliver|send|visit|try|schedule|book|pay|payment|online|upi|morning|afternoon|evening|tomorrow|prepaid)|(?:can't|cannot|won't|not available|not home|not possible).{0,15}(?:tomorrow|today|morning|afternoon|evening)|(?:मत आना|नहीं आना|வர வேண்டாம்|mat aana|mat ana)/.test(
      t,
    )
  );
}
