const KEY = "settings";

const DEFAULT_SETTINGS = {
  blockedDomains: ["youtube.com", "reddit.com", "x.com", "twitter.com", "tiktok.com", "instagram.com"],
  dailyLimitMinutes: 15
};

async function load() {
  const res = await chrome.storage.sync.get(KEY);
  const settings = res[KEY] ?? DEFAULT_SETTINGS;

  document.getElementById("limit").value = settings.dailyLimitMinutes;
  document.getElementById("domains").value = settings.blockedDomains.join("\n");
}

function cleanDomains(text) {
  return text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.replace(/^https?:\/\//i, ""))
    .map((s) => s.replace(/\/.*$/, "")) // drop paths if pasted
    .map((s) => s.toLowerCase());
}

async function save() {
  const limit = Number(document.getElementById("limit").value) || 15;
  const domains = cleanDomains(document.getElementById("domains").value);

  const settings = {
    dailyLimitMinutes: Math.max(1, Math.min(600, limit)),
    blockedDomains: Array.from(new Set(domains))
  };

  await chrome.storage.sync.set({ [KEY]: settings });
  const status = document.getElementById("status");
  status.textContent = "Saved!";
  status.className = "ok";
  setTimeout(() => (status.textContent = ""), 1200);
}

document.getElementById("save").addEventListener("click", save);

load();
