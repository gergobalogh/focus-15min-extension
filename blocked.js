function fmt(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

function isInAllowedTimeWindow() {
  const now = new Date();
  const hour = now.getHours();
  return hour >= 12 && hour < 14;
}

chrome.runtime.sendMessage({ type: "GET_STATUS" }, (res) => {
  if (!res?.ok) return;
  const limitMs = res.limitMinutes * 60 * 1000;
  const left = Math.max(0, limitMs - res.usedMs);
  const inWindow = isInAllowedTimeWindow();

  const titleEl = document.getElementById("title");
  const messageEl = document.getElementById("message");

  if (!inWindow) {
    titleEl.textContent = "Outside allowed time window";
    messageEl.textContent = "Blocked sites are only accessible between 12PM and 2PM. Come back during that time.";
  } else if (res.usedMs >= limitMs) {
    titleEl.textContent = "Time's up for today";
    messageEl.textContent = `You've used your ${res.limitMinutes} minutes on distracting sites. Come back tomorrow.`;
  }

  document.getElementById("status").textContent =
    `Used today: ${fmt(res.totalUsedMs)} • Limit: ${res.limitMinutes} min • Time window: 12PM-2PM (${inWindow ? "Active" : "Inactive"}) • Date: ${res.dateKey}`;
});

document.getElementById("openOptions").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});
