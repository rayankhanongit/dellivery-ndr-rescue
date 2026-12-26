// Compare each phrase independently. A match may ask a question, never approve a write.
const examples = {
  slot: "deliver again|reschedule my parcel|another attempt please|bring it later|retry tomorrow|phir se bhejo|dobara bhejo|दोबारा भेजो|फिर से भेजें|மீண்டும் அனுப்பவும்",
  address:
    "change address|missing house number|correct my location|wrong apartment|pata badalna hai|address galat|पता बदलना|முகவரி தவறு",
  human:
    "human support please|connect me to a person|speak with an agent|customer care|insaan se baat|किसी से बात|உதவி குழு|அதிகாரியிடம் பேச|வாடிக்கையாளர் சேவை|ग्राहक सेवा से बात|प्रतिनिधि से बात|कॉल करो|speak to a real person|customer service executive|karao baat",
  prepaid:
    "settle a bill electronically|pay using digital wallet|payment by electronic transfer|can i pay with my card|cashless payment option|pay via internet banking|डिजिटल भुगतान|பணம் இணையத்தில்",
  rto: "send the package back to the seller|ship this parcel back|send it back|return to merchant|reject parcel|ऑर्डर लौटाना|பொருளை திருப்புங்கள்",
  redirect:
    "cricket match score|recommend a phone|what is the weather|kaun jeeta|tell a joke|आज मैच|மேட்ச்",
};
function vector(text) {
  const v = new Map();
  for (const word of text.toLowerCase().split(/[^\p{L}\p{M}]+/u)) {
    const padded = " " + word + " ";
    for (let i = 0; i < padded.length - 2; i++) {
      const gram = padded.slice(i, i + 3);
      v.set(gram, (v.get(gram) || 0) + 1);
    }
  }
  const length = Math.hypot(...v.values()) || 1;
  for (const [k, n] of v) v.set(k, n / length);
  return v;
}

// Nearest examples retain minority-language phrases instead of averaging them away.
const exemplars = Object.entries(examples).flatMap(([label, phrases]) =>
  phrases.split("|").map((phrase) => [label, vector(phrase)]),
);
export function classify(text) {
  const input = vector(text);
  const scores = new Map();
  for (const [label, v] of exemplars) {
    let score = 0;
    for (const [k, n] of v) score += n * (input.get(k) || 0);
    scores.set(label, Math.max(scores.get(label) || 0, score));
  }
  const [[label, best], [, second]] = [...scores].sort((a, b) => b[1] - a[1]);
  const threshold = ["rto", "prepaid"].includes(label) ? 0.46 : 0.34;
  return best >= threshold && best - second >= 0.08 ? label : "redirect";
}
