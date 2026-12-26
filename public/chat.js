const path = "/api/room/" + location.hash.slice(1);
const form = document.querySelector("form");
const input = form.querySelector("input");
const status = document.getElementById("status");
const chat = document.getElementById("chat");
let last = 0;
async function refresh() {
  try {
    const res = await fetch(path);
    if (!res.ok) throw Error();
    const c = await res.json();
    document.getElementById("brand").textContent = c.brand + " · " + c.awb;
    if (last !== c.events.length) {
      chat.replaceChildren();
      for (const event of c.events) {
        const bubble = document.createElement("div");
        bubble.className = "bubble " + event.role;
        const who = document.createElement("b");
        who.textContent = {
          agent: "Rescue agent",
          operator: "Operator",
          customer: "You",
        }[event.role];
        bubble.append(who, event.event);
        chat.append(bubble);
      }
      last = c.events.length;
      chat.scrollTop = chat.scrollHeight;
    }
    form.hidden = !!c.closed;
    status.textContent = c.closed
      ? "Chat closed"
      : (c.manual ? "With an operator" : "Automated chat") +
        " · Send STOP to opt out";
  } catch {
    status.textContent = "Chat unavailable. Check your private link.";
  }
}
form.onsubmit = async (event) => {
  event.preventDefault();
  if (!input.value.trim() || input.disabled) return;
  input.disabled = true;
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: input.value }),
    });
    if (!res.ok) throw Error();
    input.value = "";
    await refresh();
  } catch {
    status.textContent = "Message not verified. Check the chat and retry.";
  } finally {
    input.disabled = false;
    input.focus();
  }
};
refresh();
setInterval(() => {
  if (!document.hidden) refresh();
}, 10000);
