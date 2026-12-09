(() => {
  if (window.__egBridgeInit) return;
  window.__egBridgeInit = true;

  let mainPort = null;
  let pendingStatsResolvers = [];
  let latestStats = {
    eventsBlocked: 0,
    telemetryBlocked: 0,
    clipboardUnlocked: 0,
    registrySize: 0,
    active: true,
    domainAllowed: true,
    logs: []
  };
  const pendingMessages = [];

  const sendToMain = (payload) => {
    if (mainPort) {
      try {
        mainPort.postMessage(payload);
        return;
      } catch (_) {
        mainPort = null;
      }
    }
    pendingMessages.push(payload);
    initHandshake();
  };

  const handlePortMessage = (event) => {
    const data = event?.data;
    if (!data || typeof data !== "object") return;
    if (data.type === "ACK") {
      while (pendingMessages.length) {
        const msg = pendingMessages.shift();
        try {
          mainPort?.postMessage(msg);
        } catch (_) {
          break;
        }
      }
      return;
    }
    if (data.type === "STATS" && data.stats) {
      latestStats = data.stats;
      const resolvers = pendingStatsResolvers.splice(0, pendingStatsResolvers.length);
      resolvers.forEach((resolve) => resolve(latestStats));
    }
  };

  let handshakeDone = false;
  let handshakeTimer = null;

  const initHandshake = () => {
    if (handshakeDone) return;
    try {
      const channel = new MessageChannel();
      channel.port1.onmessage = (ev) => {
        if (ev?.data?.type === "ACK") {
          handshakeDone = true;
          if (handshakeTimer) {
            clearInterval(handshakeTimer);
            handshakeTimer = null;
          }
          mainPort = channel.port1;
        }
        handlePortMessage(ev);
      };
      window.postMessage({ __eg_cmd: "INIT_PORT" }, "*", [channel.port2]);
    } catch (_) {
      /* ignore */
    }
  };

  window.addEventListener(
    "message",
    (event) => {
      if (event.source !== window) return;
      const data = event.data;
      if (data && data.__eg_ready === true) {
        event.stopImmediatePropagation();
        if (!handshakeDone) initHandshake();
      }
    },
    true
  );

  initHandshake();
  handshakeTimer = setInterval(() => {
    if (handshakeDone) {
      clearInterval(handshakeTimer);
      handshakeTimer = null;
      return;
    }
    initHandshake();
  }, 150);
  setTimeout(() => {
    if (handshakeTimer) {
      clearInterval(handshakeTimer);
      handshakeTimer = null;
    }
  }, 5000);

  // Sync saved config from extension storage immediately at document_start.
  try {
    chrome.runtime.sendMessage({ type: "EVENT_GUARD_GET_CONFIG" }, (cfg) => {
      if (chrome.runtime.lastError || !cfg) return;
      sendToMain({ type: "CONFIG_UPDATE", config: cfg });
    });
  } catch (_) {
    /* ignore */
  }

  // Listen for live config updates or actions from popup / devtools / background.
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === "EVENT_GUARD_UPDATE") {
      sendToMain({ type: "CONFIG_UPDATE", config: msg.config || {} });
      sendResponse({ ok: true });
      return true;
    }
    if (msg?.type === "EVENT_GUARD_DROP") {
      sendToMain({ type: "DROP", eventTypes: msg.eventTypes || [] });
      sendResponse({ ok: true });
      return true;
    }
    if (msg?.type === "EVENT_GUARD_CLEAR_LOGS") {
      sendToMain({ type: "CLEAR_LOGS" });
      sendResponse({ ok: true });
      return true;
    }
    if (msg?.type === "EVENT_GUARD_GET_STATS") {
      if (window !== window.top) return false;
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          sendResponse({ ok: true, stats: latestStats });
        }
      }, 250);
      pendingStatsResolvers.push((stats) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          sendResponse({ ok: true, stats });
        }
      });
      sendToMain({ type: "GET_STATS" });
      return true;
    }
  });
})();
