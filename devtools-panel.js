const inspectedTabId = chrome.devtools.inspectedWindow.tabId;

const getConfig = () =>
  new Promise((resolve) => chrome.runtime.sendMessage({ type: "EVENT_GUARD_GET_CONFIG" }, resolve));

const parseList = (raw) =>
  String(raw || "")
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

function updateStatus(text) {
  const el = document.getElementById("status");
  el.textContent = text || "";
  if (text) {
    setTimeout(() => {
      el.textContent = "";
    }, 1800);
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const els = {
    forceVisible: document.getElementById("forceVisible"),
    spoofFullscreen: document.getElementById("spoofFullscreen"),
    unlockClipboard: document.getElementById("unlockClipboard"),
    smartTelemetryBlock: document.getElementById("smartTelemetryBlock"),
    spoofToString: document.getElementById("spoofToString"),
    devtoolsGuard: document.getElementById("devtoolsGuard"),
    antiThrottle: document.getElementById("antiThrottle"),
    blockOutbound: document.getElementById("blockOutbound"),
    blockWorkers: document.getElementById("blockWorkers"),
    log: document.getElementById("log"),
    scopeMode: document.getElementById("scopeMode"),
    whitelistInput: document.getElementById("whitelistInput"),
    customPatternsInput: document.getElementById("customPatternsInput"),
    shieldBadge: document.getElementById("shieldBadge"),
    toggleShield: document.getElementById("toggleShield"),
    statEvents: document.getElementById("statEvents"),
    statTelemetry: document.getElementById("statTelemetry"),
    statClipboard: document.getElementById("statClipboard"),
    statRegistry: document.getElementById("statRegistry"),
    logFilter: document.getElementById("logFilter"),
    logList: document.getElementById("logList")
  };

  let currentStealth = true;
  let cachedLogs = [];

  const syncBadge = (active, domainAllowed = true) => {
    currentStealth = !!active;
    els.shieldBadge.classList.remove("off", "standby");
    if (!currentStealth) {
      els.shieldBadge.textContent = "NONAKTIF";
      els.shieldBadge.classList.add("off");
    } else if (!domainAllowed) {
      els.shieldBadge.textContent = "STANDBY";
      els.shieldBadge.classList.add("standby");
    } else {
      els.shieldBadge.textContent = "AKTIF";
    }
    els.toggleShield.textContent = currentStealth ? "Disable Shield" : "Enable Shield";
  };

  const renderLogs = () => {
    const filter = els.logFilter.value;
    const filtered = cachedLogs.filter((item) => {
      if (filter === "all") return true;
      if (filter === "network") return ["fetch", "xhr", "beacon", "ws", "worker"].includes(item.kind);
      if (filter === "event") return ["event", "console", "dom"].includes(item.kind);
      if (filter === "clipboard") return item.kind === "clipboard";
      return true;
    });

    if (!filtered.length) {
      els.logList.innerHTML = '<div class="log-empty">Belum ada aktivitas yang cocok dengan filter ini.</div>';
      return;
    }

    els.logList.innerHTML = "";
    filtered
      .slice()
      .reverse()
      .forEach((entry) => {
        const row = document.createElement("div");
        row.className = "log-row";

        const ts = document.createElement("span");
        ts.className = "log-ts";
        ts.textContent = new Date(entry.ts).toLocaleTimeString("id-ID", { hour12: false });

        const kind = document.createElement("span");
        kind.className = "log-kind";
        kind.textContent = entry.kind;

        const act = document.createElement("span");
        act.className = "log-act";
        act.textContent = entry.action;

        const target = document.createElement("span");
        target.className = "log-target";
        target.title = entry.target;
        target.textContent = entry.target;

        row.append(ts, kind, act, target);
        els.logList.appendChild(row);
      });
  };

  const readConfig = (stealthOverride = currentStealth) => ({
    stealth: stealthOverride,
    scopeMode: els.scopeMode.value,
    whitelistDomains: parseList(els.whitelistInput.value),
    customBlockPatterns: parseList(els.customPatternsInput.value),
    forceVisible: els.forceVisible.checked,
    spoofFullscreen: els.spoofFullscreen.checked,
    stripFullscreenCode: els.spoofFullscreen.checked,
    unlockClipboard: els.unlockClipboard.checked,
    smartTelemetryBlock: els.smartTelemetryBlock.checked,
    spoofToString: els.spoofToString.checked,
    devtoolsGuard: els.devtoolsGuard.checked,
    antiThrottle: els.antiThrottle.checked,
    blockOutbound: els.blockOutbound.checked,
    blockWebSocket: els.blockWorkers.checked,
    blockWorkers: els.blockWorkers.checked,
    log: els.log.checked
  });

  const refreshStats = () => {
    chrome.tabs.sendMessage(inspectedTabId, { type: "EVENT_GUARD_GET_STATS" }, (resp) => {
      if (chrome.runtime.lastError || !resp?.stats) return;
      els.statEvents.textContent = resp.stats.eventsBlocked ?? 0;
      els.statTelemetry.textContent = resp.stats.telemetryBlocked ?? 0;
      els.statClipboard.textContent = resp.stats.clipboardUnlocked ?? 0;
      els.statRegistry.textContent = resp.stats.registrySize ?? 0;
      syncBadge(currentStealth, resp.stats.domainAllowed !== false);
      cachedLogs = Array.isArray(resp.stats.logs) ? resp.stats.logs : [];
      renderLogs();
    });
  };

  const cfg = (await getConfig()) || {};
  els.forceVisible.checked = cfg.forceVisible !== false;
  els.spoofFullscreen.checked = cfg.spoofFullscreen !== false;
  els.unlockClipboard.checked = cfg.unlockClipboard !== false;
  els.smartTelemetryBlock.checked = cfg.smartTelemetryBlock !== false;
  els.spoofToString.checked = cfg.spoofToString !== false;
  els.devtoolsGuard.checked = cfg.devtoolsGuard !== false;
  els.antiThrottle.checked = cfg.antiThrottle !== false;
  els.blockOutbound.checked = !!cfg.blockOutbound;
  els.blockWorkers.checked = !!(cfg.blockWorkers || cfg.blockWebSocket);
  els.log.checked = !!cfg.log;
  els.scopeMode.value = cfg.scopeMode === "whitelist" ? "whitelist" : "all";
  els.whitelistInput.value = Array.isArray(cfg.whitelistDomains) ? cfg.whitelistDomains.join(", ") : "";
  els.customPatternsInput.value = Array.isArray(cfg.customBlockPatterns) ? cfg.customBlockPatterns.join(", ") : "";
  syncBadge(cfg.stealth !== false, true);

  const pushConfig = (stealthVal, msg) => {
    const config = readConfig(stealthVal);
    syncBadge(config.stealth, true);
    chrome.runtime.sendMessage({ type: "EVENT_GUARD_SET_CONFIG", config, tabId: inspectedTabId }, () => {
      updateStatus(msg);
      refreshStats();
    });
  };

  document.getElementById("save").addEventListener("click", () => pushConfig(true, "Applied configuration"));
  document.getElementById("toggleShield").addEventListener("click", () => {
    const next = !currentStealth;
    pushConfig(next, next ? "Shield enabled" : "Shield disabled");
  });
  document.getElementById("drop").addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "EVENT_GUARD_DROP", tabId: inspectedTabId }, () => {
      updateStatus("Dropped tracked listeners");
      refreshStats();
    });
  });
  document.getElementById("refreshStats").addEventListener("click", () => {
    refreshStats();
    updateStatus("Stats refreshed");
  });
  document.getElementById("clearLogs").addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "EVENT_GUARD_CLEAR_LOGS", tabId: inspectedTabId }, () => {
      cachedLogs = [];
      renderLogs();
      refreshStats();
      updateStatus("Logs cleared");
    });
  });
  els.logFilter.addEventListener("change", renderLogs);

  refreshStats();
  const timer = setInterval(refreshStats, 1500);
  window.addEventListener("unload", () => clearInterval(timer));
});
