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

function getTimeWindowStatus() {
  if (isInAllowedTimeWindow()) {
    return "12PM-2PM (Active)";
  }
  return "12PM-2PM (Inactive)";
}

function refresh() {
  const windowEl = document.getElementById("window");
  windowEl.textContent = getTimeWindowStatus();
  windowEl.style.color = isInAllowedTimeWindow() ? "#22c55e" : "#ef4444";

  chrome.runtime.sendMessage({ type: "GET_STATUS" }, (res) => {
    if (!res?.ok) return;
    const limitMs = res.limitMinutes * 60 * 1000;
    const left = Math.max(0, limitMs - res.usedMs);

    document.getElementById("used").textContent = fmt(res.totalUsedMs);
    document.getElementById("left").textContent = isInAllowedTimeWindow() ? fmt(left) : "0m 00s";
    document.getElementById("date").textContent = `Date: ${res.dateKey} • Limit: ${res.limitMinutes} min`;

    const resetBtn = document.getElementById("reset");
    if (res.resetUsed) {
      resetBtn.disabled = true;
      resetBtn.textContent = "Reset already used today";
    } else {
      resetBtn.disabled = false;
      resetBtn.textContent = "Reset today";
    }
  });
}

document.getElementById("options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

document.getElementById("reset").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "RESET_TODAY" }, () => refresh());
});

refresh();
setInterval(refresh, 1000);
