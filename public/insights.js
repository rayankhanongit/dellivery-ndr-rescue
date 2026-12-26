const positive = ["reattempt", "address_update", "prepaid"];
const colors = ["#305ce3", "#13a488", "#f6ad44", "#7f69ce", "#8291a8"];
const fmt = (n) => n.toLocaleString("en-IN");
export function summarize(groups) {
  const reasons = {},
    actions = {},
    buckets = [0, 0, 0, 0];
  let total = 0,
    recovered = 0;
  for (const { reason, outcome, bucket, n } of groups) {
    total += n;
    reasons[reason] = (reasons[reason] || 0) + n;
    const rescue = positive.includes(outcome);
    if (rescue) recovered += n;
    if (rescue || outcome === "rto") {
      actions[outcome] = (actions[outcome] || 0) + n;
      if (bucket >= 0) buckets[bucket] += n;
    }
  }
  return {
    reasons,
    actions,
    buckets,
    total,
    recovered,
    resolved: recovered + (actions.rto || 0),
  };
}
function bars(entries, denominator) {
  return entries
    .map(
      ([label, n], i) =>
        '<div class="breakdown"><span>' +
        label +
        "</span><strong>" +
        fmt(n) +
        '</strong><div><i style="background:' +
        colors[i % 5] +
        ";width:" +
        (100 * n) / (denominator || 1) +
        '%"></i></div></div>',
    )
    .join("");
}
export function drawReport(target, groups, labels) {
  const { total, recovered, resolved, actions, buckets, reasons } =
    summarize(groups);
  const breakdown = Object.entries(reasons)
    .sort((a, b) => b[1] - a[1])
    .map(([key, n]) => [labels[key] || "Other reason", n]);
  const types = [
    "Re-attempt booked",
    "Address updated",
    "Payment link requested",
    "Return confirmed",
  ];
  const counts = [...positive, "rto"].map((k) => actions[k] || 0);
  let end = 0;
  const segments = counts
    .map((n, i) => {
      const start = end;
      end += (100 * n) / (resolved || 1);
      return colors[i] + " " + start + "% " + end + "%";
    })
    .join(",");
  const within = buckets[0] + buckets[1] + buckets[2];
  target.innerHTML = `
<section class="impact"><div><h2>Potential freight savings</h2><strong id="savings"></strong><p>Scenario only · ₹150–₹200 per avoided return</p></div>
<div><label for="ratio">Share of ${fmt(recovered)} recovery actions that prevent a return <output id="ratioLabel"></output></label>
<input id="ratio" type="range" min="0" max="100" step="5" value="50"><p>Adjust the assumption. Final delivery scans are needed to verify savings.</p></div></section>
<section><div class="split"><h2>Why deliveries failed</h2><small>${fmt(total)} reports</small></div>${bars(breakdown, total) || "<p>No reports yet.</p>"}</section>
<section><h2>Confirmed outcomes</h2><div class="outcomes"><div class="donut" style="background:${resolved ? "conic-gradient(" + segments + ")" : "#eef1fa"}"><b>${fmt(resolved)}<small>Resolved</small></b></div>
<div>${types.map((name, i) => '<div class="legend"><i style="background:' + colors[i] + '"></i>' + name + "<b>" + fmt(counts[i]) + "</b></div>").join("")}</div></div><p>Recovery actions include bookings, corrections and payment links. They do not prove delivery.</p></section>
<section class="speed"><div class="split"><h2>Time to resolution</h2><small>${fmt(within)} of ${fmt(resolved)} resolved within 2 hours</small></div>
<div class="bins">${bars(
    ["Under 15 min", "15–59 min", "1–2 hours", "2 hours or more"].map(
      (name, i) => [name, buckets[i]],
    ),
    resolved,
  )}</div></section>`;
  const slider = target.querySelector("#ratio");
  function estimate() {
    const factor = Number(slider.value) / 100;
    target.querySelector("#ratioLabel").textContent = slider.value + "%";
    target.querySelector("#savings").textContent = [150, 200]
      .map((rate) => "₹" + fmt(Math.round(rate * factor * recovered)))
      .join(" – ");
  }
  slider.oninput = estimate;
  estimate();
}
