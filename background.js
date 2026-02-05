const DEFAULT_SETTINGS = {
  blockedDomains: ["youtube.com", "reddit.com", "x.com", "twitter.com", "tiktok.com", "instagram.com", "facebook.com"],
  dailyLimitMinutes: 15
};

const STATE_KEYS = {
  settings: "settings",
  daily: "dailyState"
};

function todayKey() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function isInAllowedTimeWindow() {
  const now = new Date();
  const hour = now.getHours();
  return hour >= 12 && hour < 14; // 12:00 - 13:59
}

async function getSettings() {
  const res = await chrome.storage.sync.get(STATE_KEYS.settings);
  return res[STATE_KEYS.settings] ?? DEFAULT_SETTINGS;
}

async function setSettings(settings) {
  await chrome.storage.sync.set({ [STATE_KEYS.settings]: settings });
}

async function getDailyState() {
  const res = await chrome.storage.local.get(STATE_KEYS.daily);
  const state = res[STATE_KEYS.daily];
  if (!state || state.dateKey !== todayKey()) {
    const fresh = {
      dateKey: todayKey(),
      usedMs: 0,
      totalUsedMs: 0,
      lastTick: Date.now(),
      resetUsed: false
    };
    await chrome.storage.local.set({ [STATE_KEYS.daily]: fresh });
    return fresh;
  }
  // Migration: add totalUsedMs if missing
  if (state.totalUsedMs === undefined) {
    state.totalUsedMs = state.usedMs;
    await chrome.storage.local.set({ [STATE_KEYS.daily]: state });
  }
  return state;
}

async function setDailyState(state) {
  await chrome.storage.local.set({ [STATE_KEYS.daily]: state });
}

function isBlockedHostname(hostname, blockedDomains) {
  const host = hostname.toLowerCase();
  return blockedDomains.some((d) => {
    const dom = d.toLowerCase().trim();
    return host === dom || host.endsWith("." + dom);
  });
}

function getHostnameFromUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol === "chrome:" || u.protocol === "chrome-extension:") return null;
    return u.hostname;
  } catch {
    return null;
  }
}

async function isCurrentlyOnBlockedSite() {
  try {
    const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!activeTab?.url) return false;
    const hostname = getHostnameFromUrl(activeTab.url);
    if (!hostname) return false;
    const settings = await getSettings();
    return isBlockedHostname(hostname, settings.blockedDomains);
  } catch {
    return false;
  }
}

async function maybeRedirectIfOverLimit(tabId) {
  const blockedUrl = chrome.runtime.getURL("blocked.html");
  try {
    await chrome.tabs.update(tabId, { url: blockedUrl });
  } catch (_) {}
}

async function tick() {
  const now = Date.now();
  const state = await getDailyState();
  const settings = await getSettings();

  const elapsed = now - state.lastTick;
  state.lastTick = now;

  const onBlockedSite = await isCurrentlyOnBlockedSite();

  if (onBlockedSite && !isInAllowedTimeWindow()) {
    await setDailyState(state);
    const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (activeTab?.id) {
      await maybeRedirectIfOverLimit(activeTab.id);
    }
    return;
  }

  if (onBlockedSite && elapsed > 0 && elapsed < 60000) {
    state.usedMs += elapsed;
    state.totalUsedMs = (state.totalUsedMs ?? 0) + elapsed;
    await setDailyState(state);

    // Check if over limit
    const limitMs = settings.dailyLimitMinutes * 60 * 1000;
    if (state.usedMs >= limitMs) {
      const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (activeTab?.id) {
        await maybeRedirectIfOverLimit(activeTab.id);
      }
    }
  } else {
    // Just update lastTick
    await setDailyState(state);
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.sync.get(STATE_KEYS.settings);
  if (!existing[STATE_KEYS.settings]) {
    await setSettings(DEFAULT_SETTINGS);
  }
  await getDailyState();
});

(async () => {
  const existing = await chrome.alarms.get("tick");
  if (!existing) {
    chrome.alarms.create("tick", { periodInMinutes: 0.0833333 }); // ~5s
  }
  const state = await getDailyState();
  state.lastTick = Date.now();
  await setDailyState(state);
})();

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "tick") tick();
});

chrome.tabs.onActivated.addListener(() => tick());
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url) tick();
});

// Messages from popup/options
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    if (msg?.type === "GET_STATUS") {
      await tick();

      const settings = await getSettings();
      const state = await getDailyState();

      sendResponse({
        ok: true,
        dateKey: state.dateKey,
        usedMs: state.usedMs,
        totalUsedMs: state.totalUsedMs ?? state.usedMs,
        limitMinutes: settings.dailyLimitMinutes,
        blockedDomains: settings.blockedDomains,
        resetUsed: state.resetUsed ?? false
      });
      return;
    }

    if (msg?.type === "RESET_TODAY") {
      const state = await getDailyState();
      if (state.resetUsed) {
        sendResponse({ ok: false, error: "Reset already used today" });
        return;
      }
      state.usedMs = 0;
      state.lastTick = Date.now();
      state.resetUsed = true;
      // totalUsedMs is preserved
      await setDailyState(state);
      sendResponse({ ok: true });
      return;
    }
  })();

  return true;
});
