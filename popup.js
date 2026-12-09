const getConfig = () =>
  new Promise((resolve) => chrome.runtime.sendMessage({ type: "EVENT_GUARD_GET_CONFIG" }, resolve));

const getActiveTab = () =>
  new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => resolve(tabs[0] || null));
  });

const parseList = (raw) =>
  String(raw || "")
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

const normalizeHost = (raw) =>
  String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0]
    .split(":")[0];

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
    showHelper: document.getElementById("showHelper"),
    log: document.getElementById("log"),
    whitelistInput: document.getElementById("whitelistInput"),
    customPatternsInput: document.getElementById("customPatternsInput"),
    scopeAll: document.getElementById("scopeAll"),
    scopeWhitelist: document.getElementById("scopeWhitelist"),
    toggleDomainBtn: document.getElementById("toggleDomainBtn"),
    status: document.getElementById("status"),
    statusBadge: document.getElementById("statusBadge"),
    toggleShield: document.getElementById("toggleShield"),
    tabDomain: document.getElementById("tabDomain"),
    statEvents: document.getElementById("statEvents"),
    statTelemetry: document.getElementById("statTelemetry"),
    statRegistry: document.getElementById("statRegistry"),
    cnCard: document.getElementById("cnCard"),
    quizizzCode: document.getElementById("quizizzCode"),
    cheatnet: document.getElementById("cheatnet")
  };

  let currentStealth = true;
  let currentScope = "all";
  let currentHost = "";
  let statusTimer = null;

  const showStatus = (msg, isError = false) => {
    if (statusTimer) clearTimeout(statusTimer);
    els.status.textContent = msg || "";
    els.status.classList.toggle("error", isError);
    if (msg) {
      statusTimer = setTimeout(() => {
        els.status.textContent = "";
        els.status.classList.remove("error");
      }, 1800);
    }
  };

  const isHostWhitelisted = (host, list) => {
    if (!host) return false;
    return list.some((d) => {
      const clean = normalizeHost(d);
      return clean && (host === clean || host.endsWith("." + clean));
    });
  };

  const syncScopeUi = () => {
    els.scopeAll.classList.toggle("active", currentScope === "all");
    els.scopeWhitelist.classList.toggle("active", currentScope === "whitelist");

    const list = parseList(els.whitelistInput.value);
    const matched = isHostWhitelisted(currentHost, list);
    if (!currentHost) {
      els.toggleDomainBtn.disabled = true;
      els.toggleDomainBtn.textContent = "Domain N/A";
    } else {
      els.toggleDomainBtn.disabled = false;
      els.toggleDomainBtn.classList.toggle("in-list", matched);
      els.toggleDomainBtn.textContent = matched ? `✓ ${currentHost}` : `+ ${currentHost}`;
    }

    const standby = currentStealth && currentScope === "whitelist" && currentHost && !matched;
    document.body.classList.toggle("paused", !currentStealth);
    document.body.classList.toggle("standby", !!standby);

    if (!currentStealth) {
      els.statusBadge.textContent = "NONAKTIF";
    } else if (standby) {
      els.statusBadge.textContent = "STANDBY";
    } else {
      els.statusBadge.textContent = "AKTIF";
    }
    els.toggleShield.textContent = currentStealth ? "Matikan Shield" : "Aktifkan Shield";
    els.cnCard.classList.toggle("hidden", !els.showHelper.checked);
  };

  const readFormConfig = (stealthOverride = currentStealth) => ({
    stealth: stealthOverride,
    scopeMode: currentScope,
    whitelistDomains: parseList(els.whitelistInput.value).map(normalizeHost).filter(Boolean),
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
    showHelper: els.showHelper.checked,
    log: els.log.checked
  });

  const activeTab = await getActiveTab();
  if (activeTab?.url) {
    try {
      const u = new URL(activeTab.url);
      if (u.protocol.startsWith("http")) {
        currentHost = u.hostname.toLowerCase();
        els.tabDomain.textContent = currentHost;
      } else {
        els.tabDomain.textContent = u.protocol.replace(":", "");
      }
    } catch (_) {
      els.tabDomain.textContent = "Tab aktif";
    }
  } else {
    els.tabDomain.textContent = "Tab aktif";
  }

  const cfg = (await getConfig()) || {};
  currentStealth = cfg.stealth !== false;
  currentScope = cfg.scopeMode === "whitelist" ? "whitelist" : "all";
  els.forceVisible.checked = cfg.forceVisible !== false;
  els.spoofFullscreen.checked = cfg.spoofFullscreen !== false;
  els.unlockClipboard.checked = cfg.unlockClipboard !== false;
  els.smartTelemetryBlock.checked = cfg.smartTelemetryBlock !== false;
  els.spoofToString.checked = cfg.spoofToString !== false;
  els.devtoolsGuard.checked = cfg.devtoolsGuard !== false;
  els.antiThrottle.checked = cfg.antiThrottle !== false;
  els.blockOutbound.checked = !!cfg.blockOutbound;
  els.blockWorkers.checked = !!(cfg.blockWorkers || cfg.blockWebSocket);
  els.showHelper.checked = cfg.showHelper !== false;
  els.log.checked = !!cfg.log;
  els.whitelistInput.value = Array.isArray(cfg.whitelistDomains) ? cfg.whitelistDomains.join(", ") : "";
  els.customPatternsInput.value = Array.isArray(cfg.customBlockPatterns) ? cfg.customBlockPatterns.join(", ") : "";
  syncScopeUi();

  const pushConfig = (stealthOverride = currentStealth, msg = "Pengaturan diterapkan") => {
    currentStealth = !!stealthOverride;
    const config = readFormConfig(currentStealth);
    syncScopeUi();
    chrome.runtime.sendMessage({ type: "EVENT_GUARD_SET_CONFIG", config, tabId: activeTab?.id }, () => {
      if (chrome.runtime.lastError) {
        showStatus("Gagal menyimpan konfigurasi", true);
        return;
      }
      showStatus(msg);
    });
  };

  [
    els.forceVisible,
    els.spoofFullscreen,
    els.unlockClipboard,
    els.smartTelemetryBlock,
    els.spoofToString,
    els.devtoolsGuard,
    els.antiThrottle,
    els.blockOutbound,
    els.blockWorkers,
    els.showHelper,
    els.log
  ].forEach((input) => {
    input.addEventListener("change", () => pushConfig(currentStealth, "Tersimpan & diterapkan"));
  });

  els.scopeAll.addEventListener("click", () => {
    currentScope = "all";
    pushConfig(currentStealth, "Mode: Semua Situs");
  });

  els.scopeWhitelist.addEventListener("click", () => {
    currentScope = "whitelist";
    pushConfig(currentStealth, "Mode: Khusus Whitelist");
  });

  els.toggleDomainBtn.addEventListener("click", () => {
    if (!currentHost) return;
    let list = parseList(els.whitelistInput.value).map(normalizeHost).filter(Boolean);
    if (isHostWhitelisted(currentHost, list)) {
      list = list.filter((d) => !(currentHost === d || currentHost.endsWith("." + d)));
      els.whitelistInput.value = list.join(", ");
      pushConfig(currentStealth, `${currentHost} dihapus dari whitelist`);
    } else {
      list.push(currentHost);
      els.whitelistInput.value = Array.from(new Set(list)).join(", ");
      pushConfig(currentStealth, `${currentHost} ditambahkan ke whitelist`);
    }
  });

  document.getElementById("apply").addEventListener("click", () => {
    pushConfig(true, "Shield diterapkan");
  });

  document.getElementById("drop").addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "EVENT_GUARD_DROP", tabId: activeTab?.id }, () => {
      showStatus("Tracked listeners dilepas");
    });
  });

  els.toggleShield.addEventListener("click", () => {
    const nextState = !currentStealth;
    pushConfig(nextState, nextState ? "Shield diaktifkan kembali" : "Shield dimatikan");
  });

  const refreshStats = () => {
    if (!activeTab?.id) return;
    chrome.tabs.sendMessage(activeTab.id, { type: "EVENT_GUARD_GET_STATS" }, (resp) => {
      if (chrome.runtime.lastError || !resp?.stats) return;
      els.statEvents.textContent = resp.stats.eventsBlocked ?? 0;
      els.statTelemetry.textContent = resp.stats.telemetryBlocked ?? 0;
      els.statRegistry.textContent = resp.stats.registrySize ?? 0;
    });
  };

  refreshStats();
  const statsInterval = setInterval(refreshStats, 1200);
  window.addEventListener("unload", () => clearInterval(statsInterval));

  if (els.cheatnet) {
    els.cheatnet.addEventListener("click", () => {
      const code = (els.quizizzCode?.value || "").trim();
      if (!code) {
        showStatus("Masukkan kode Quizizz dulu", true);
        els.quizizzCode?.focus();
        return;
      }
      showStatus("Membuka CheatNetwork di latar...");
      chrome.runtime.sendMessage({ type: "CHEATNET_OPEN", code, originTabId: activeTab?.id }, (resp) => {
        if (chrome.runtime.lastError) {
          showStatus("Gagal mengirim perintah", true);
          return;
        }
        if (!resp?.ok) {
          showStatus(resp?.error || "Gagal membuka CheatNetwork", true);
          return;
        }
        showStatus("CheatNetwork berjalan di latar");
      });
    });
  }
});
