// A small character n-gram nearest-centroid classifier. Only handles low-risk routing.
const examples = {
  slot: "deliver again|reschedule my parcel|another attempt please|bring it later|retry tomorrow|phir se bhejo|dobara bhejo|दोबारा भेजो|फिर से भेजें|மீண்டும் அனுப்பவும்",
  address:
    "change address|missing house number|correct my location|wrong apartment|pata badalna hai|address galat|पता बदलना|முகவரி தவறு",
  human:
    "human support please|connect me to a person|speak with an agent|customer care|insaan se baat|किसी से बात|உதவி குழு",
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
const centers = Object.entries(examples).map(([intent, text]) => [
  intent,
  vector(text),
]);
export function classify(text) {
  const input = vector(text);
  let best = 0.23,
    result = "redirect";
  for (const [intent, center] of centers) {
    let score = 0;
    for (const [k, n] of input) score += n * (center.get(k) || 0);
    if (score > best) {
      best = score;
      result = intent;
    }
  }
  return result;
}
