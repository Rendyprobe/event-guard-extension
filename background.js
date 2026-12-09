const DEFAULT_CONFIG = {
  stealth: true,
  scopeMode: "all",
  whitelistDomains: ["quizizz.com", "wayground.com", "exam.net", "forms.google.com"],
  forceVisible: true,
  spoofFullscreen: true,
  unlockClipboard: true,
  smartTelemetryBlock: true,
  customBlockPatterns: [],
  blockOutbound: false,
  blockWebSocket: false,
  blockWorkers: false,
  stripFullscreenCode: true,
  spoofToString: true,
  devtoolsGuard: true,
  antiThrottle: true,
  showHelper: true,
  log: false
};

const BLOCK_URL_PATTERNS = [
  "*player-infraction*",
  "*infraction*",
  "*proctor*",
  "*anti-cheat*",
  "*anticheat*",
  "*sentry.io*",
  "*ingest.sentry.io*",
  "*hotjar.com*",
  "*segment.io*",
  "*segment.com/v1*",
  "*fullstory.com*",
  "*logrocket.com*",
  "*datadoghq.com*",
  "*bugsnag.com*",
  "*google-analytics.com*",
  "*googletagmanager.com*",
  "*mixpanel.com*",
  "*amplitude.com*"
];

const CHEATNET_URL = "https://cheatnetwork.eu/services/quizizz";
const cheatnetQueue = {};
const MAX_DNR_RULES = 64;

const sanitizeCheatCode = (raw) => {
  let t = (raw || "").trim();
  if (!t) return "";
  if (t.toLowerCase().startsWith("javascript:")) {
    t = t.slice("javascript:".length);
    try {
      t = decodeURIComponent(t);
    } catch (_) {
      /* ignore */
    }
  }
  return t;
};

const normalizeDomains = (list) =>
  Array.isArray(list)
    ? list
        .map((d) =>
          String(d || "")
            .trim()
            .toLowerCase()
            .replace(/^https?:\/\//, "")
            .split("/")[0]
            .split(":")[0]
        )
        .filter(Boolean)
    : [];

const syncNetRulesFromConfig = (cfg) => {
  const shouldEnable = Boolean(cfg?.stealth && (cfg?.smartTelemetryBlock || cfg?.blockOutbound));
  applyNetRules(shouldEnable, cfg);
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get("eventGuardConfig", (data) => {
    const cfg = { ...DEFAULT_CONFIG, ...(data.eventGuardConfig || {}) };
    chrome.storage.local.set({ eventGuardConfig: cfg });
    syncNetRulesFromConfig(cfg);
  });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.storage.local.get("eventGuardConfig", (data) => {
    const cfg = { ...DEFAULT_CONFIG, ...(data.eventGuardConfig || {}) };
    syncNetRulesFromConfig(cfg);
  });
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "EVENT_GUARD_GET_CONFIG") {
    chrome.storage.local.get("eventGuardConfig", (data) => {
      const cfg = { ...DEFAULT_CONFIG, ...(data.eventGuardConfig || {}) };
      sendResponse(cfg);
    });
    return true;
  }

  if (msg?.type === "EVENT_GUARD_SET_CONFIG") {
    chrome.storage.local.get("eventGuardConfig", (data) => {
      const prev = { ...DEFAULT_CONFIG, ...(data.eventGuardConfig || {}) };
      const cfg = { ...prev, ...(msg.config || {}) };
      cfg.whitelistDomains = normalizeDomains(cfg.whitelistDomains);
      cfg.customBlockPatterns = Array.isArray(cfg.customBlockPatterns)
        ? cfg.customBlockPatterns.map((p) => String(p || "").trim()).filter(Boolean)
        : [];
      chrome.storage.local.set({ eventGuardConfig: cfg }, () => {
        syncNetRulesFromConfig(cfg);
        chrome.tabs.query({}, (tabs) => {
          tabs.forEach((t) => {
            if (t.id) sendConfigToTab(t.id, cfg);
          });
        });
        sendResponse({ ok: true, cfg });
      });
    });
    return true;
  }

  if (msg?.type === "EVENT_GUARD_DROP") {
    const targetTabId = msg.tabId || sender?.tab?.id;
    if (targetTabId) {
      chrome.tabs.sendMessage(targetTabId, { type: "EVENT_GUARD_DROP", eventTypes: msg.eventTypes || [] }, () => {
        void chrome.runtime.lastError;
      });
    }
    sendResponse({ ok: true });
    return true;
  }

  if (msg?.type === "EVENT_GUARD_CLEAR_LOGS") {
    const targetTabId = msg.tabId || sender?.tab?.id;
    if (targetTabId) {
      chrome.tabs.sendMessage(targetTabId, { type: "EVENT_GUARD_CLEAR_LOGS" }, () => {
        void chrome.runtime.lastError;
      });
    }
    sendResponse({ ok: true });
    return true;
  }

  if (msg?.type === "CHEATNET_OPEN") {
    const code = (msg.code || "").toString().trim();
    const originTabId = msg.originTabId || sender?.tab?.id;
    if (!code) {
      sendResponse({ ok: false, error: "Kode Quizizz kosong" });
      return true;
    }
    chrome.tabs.create({ url: CHEATNET_URL, active: false }, (tab) => {
      if (tab?.id) {
        cheatnetQueue[tab.id] = { code, originTabId };
        sendResponse({ ok: true, tabId: tab.id });
      } else {
        sendResponse({ ok: false, error: "Gagal membuka tab CheatNetwork" });
      }
    });
    return true;
  }

  if (msg?.type === "CHEATNET_READY") {
    const tabId = sender?.tab?.id;
    const queue = tabId ? cheatnetQueue[tabId] : null;
    if (tabId && queue) {
      chrome.tabs.sendMessage(tabId, { type: "CHEATNET_FILL", code: queue.code }, () => {
        void chrome.runtime.lastError;
      });
      setTimeout(() => {
        chrome.tabs.sendMessage(tabId, { type: "CHEATNET_FILL", code: queue.code }, () => {
          void chrome.runtime.lastError;
        });
      }, 1500);
      setTimeout(() => {
        chrome.tabs.sendMessage(tabId, { type: "CHEATNET_FILL", code: queue.code }, () => {
          void chrome.runtime.lastError;
        });
      }, 3000);
    }
    sendResponse({ ok: true });
    return true;
  }

  if (msg?.type === "CHEATNET_CODE") {
    const tabId = sender?.tab?.id;
    const queue = tabId ? cheatnetQueue[tabId] : null;
    const code = sanitizeCheatCode(msg.code);
    if (queue?.originTabId && code) {
      chrome.scripting.executeScript(
        {
          target: { tabId: queue.originTabId },
          args: [code],
          world: "MAIN",
          func: (payload) => {
            try {
              console.info("[EventGuard] executing payload", payload.slice(0, 60));
              (0, eval)(payload);
            } catch (err) {
              console.error("EventGuard exec failed", err);
            }
          }
        },
        () => void chrome.runtime.lastError
      );
      delete cheatnetQueue[tabId];
    }
    sendResponse({ ok: true });
    return true;
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!cheatnetQueue[tabId]) return;
  if (changeInfo.status === "complete" && tab.url && tab.url.startsWith(CHEATNET_URL)) {
    chrome.tabs.sendMessage(tabId, { type: "CHEATNET_FILL", code: cheatnetQueue[tabId].code }, () => {
      void chrome.runtime.lastError;
    });
    setTimeout(() => {
      chrome.tabs.sendMessage(tabId, { type: "CHEATNET_FILL", code: cheatnetQueue[tabId].code }, () => {
        void chrome.runtime.lastError;
      });
    }, 1500);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  if (cheatnetQueue[tabId]) {
    delete cheatnetQueue[tabId];
  }
});

function sendConfigToTab(tabId, config) {
  chrome.tabs.sendMessage(tabId, { type: "EVENT_GUARD_UPDATE", config }, () => {
    void chrome.runtime.lastError;
  });
}

function applyNetRules(enable, cfg) {
  try {
    const allRemoveIds = Array.from({ length: MAX_DNR_RULES }, (_, i) => i + 1);
    if (!enable) {
      chrome.declarativeNetRequest.updateDynamicRules(
        { removeRuleIds: allRemoveIds, addRules: [] },
        () => void chrome.runtime.lastError
      );
      return;
    }

    const custom = Array.isArray(cfg?.customBlockPatterns)
      ? cfg.customBlockPatterns
          .map((p) => String(p || "").trim())
          .filter(Boolean)
          .map((p) => (p.includes("*") ? p : `*${p}*`))
      : [];

    const combinedPatterns = Array.from(new Set([...BLOCK_URL_PATTERNS, ...custom])).slice(0, MAX_DNR_RULES);
    const whitelist = normalizeDomains(cfg?.whitelistDomains);
    const useWhitelist = cfg?.scopeMode === "whitelist" && whitelist.length > 0;

    const rules = combinedPatterns.map((pattern, idx) => {
      const condition = {
        urlFilter: pattern,
        excludedInitiatorDomains: ["cheatnetwork.eu"],
        resourceTypes: ["xmlhttprequest", "ping", "other", "script"]
      };
      if (useWhitelist) {
        condition.initiatorDomains = whitelist;
      }
      return {
        id: idx + 1,
        priority: 1,
        action: { type: "block" },
        condition
      };
    });

    chrome.declarativeNetRequest.updateDynamicRules(
      { removeRuleIds: allRemoveIds, addRules: rules },
      () => void chrome.runtime.lastError
    );
  } catch (_) {
    /* ignore */
  }
}
