(() => {
  if (window.__egMainInstalled) return;
  try {
    Object.defineProperty(window, "__egMainInstalled", {
      value: true,
      enumerable: false,
      configurable: false,
      writable: false
    });
  } catch (_) {
    return;
  }

  const DEFAULT_CONFIG = {
    stealth: true,
    scopeMode: "all", // "all" | "whitelist"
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

  const cfg = Object.assign({}, DEFAULT_CONFIG);
  const host = ((location && location.hostname) || "").toLowerCase();
  const isCheatNet = host.includes("cheatnetwork.eu");
  if (isCheatNet) {
    cfg.smartTelemetryBlock = false;
    cfg.blockOutbound = false;
    cfg.blockWebSocket = false;
    cfg.blockWorkers = false;
  }

  const stats = {
    eventsBlocked: 0,
    telemetryBlocked: 0,
    clipboardUnlocked: 0
  };
  const MAX_LOGS = 60;
  const eventLogs = [];

  const pushLog = (kind, target, action = "BLOCKED") => {
    if (eventLogs.length >= MAX_LOGS) eventLogs.shift();
    eventLogs.push({
      ts: Date.now(),
      kind,
      target: String(target || "").slice(0, 140),
      action
    });
  };

  const isDomainAllowed = () => {
    if (cfg.scopeMode !== "whitelist") return true;
    if (!host) return true;
    const list = Array.isArray(cfg.whitelistDomains) ? cfg.whitelistDomains : [];
    return list.some((entry) => {
      const clean = String(entry || "")
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .split("/")[0]
        .split(":")[0];
      return clean && (host === clean || host.endsWith("." + clean));
    });
  };

  const isActive = () => Boolean(cfg.stealth && isDomainAllowed());

  const FOCUS_EVENTS = new Set([
    "visibilitychange",
    "webkitvisibilitychange",
    "mozvisibilitychange",
    "msvisibilitychange",
    "blur",
    "focus",
    "focusin",
    "focusout",
    "pagehide",
    "pageshow",
    "freeze",
    "resume",
    "beforeunload",
    "unload",
    "pointerout",
    "pointerleave",
    "mouseout",
    "mouseleave"
  ]);

  const FULLSCREEN_EVENTS = new Set([
    "resize",
    "orientationchange",
    "fullscreenchange",
    "webkitfullscreenchange",
    "mozfullscreenchange",
    "MSFullscreenChange",
    "fullscreenerror",
    "webkitfullscreenerror"
  ]);

  const CLIPBOARD_EVENTS = new Set([
    "contextmenu",
    "auxclick",
    "copy",
    "cut",
    "paste",
    "beforecopy",
    "beforecut",
    "beforepaste",
    "selectstart",
    "dragstart"
  ]);

  const TELEMETRY_URL_PATTERNS = [
    "player-infraction",
    "infraction",
    "anti-cheat",
    "anticheat",
    "proctor",
    "tab-switch",
    "tabswitch",
    "focus-lost",
    "focuslost",
    "cheat-detect",
    "telemetry",
    "sentry.io",
    "ingest.sentry",
    "/envelope",
    "hotjar",
    "segment.io",
    "segment.com/v1",
    "fullstory",
    "logrocket",
    "datadoghq",
    "bugsnag",
    "google-analytics",
    "googletagmanager",
    "mixpanel",
    "amplitude.com"
  ];

  const INFRACTION_PAYLOAD_PATTERNS = [
    "player-infraction",
    "infraction",
    "tabswitch",
    "tab_switch",
    "tab-switch",
    "focuslost",
    "focus_lost",
    "focus-lost",
    "fullscreenexit",
    "fullscreen_exit",
    "fullscreen-exit",
    "windowblur",
    "window_blur",
    "window-blur",
    "extensiondetected",
    "extension_detected",
    "copyattempt",
    "pasteattempt",
    "contextmenuattempt",
    "suspiciousactivity",
    "suspicious_activity",
    "anticheat",
    "anti_cheat",
    "\"iswindowfocused\":false",
    "\"isfocused\":false",
    "\"isfullscreen\":false",
    "\"tabswitched\":true",
    "\"event\":\"blur\"",
    "\"type\":\"blur\"",
    "\"event\":\"visibilitychange\"",
    "\"type\":\"visibilitychange\""
  ];

  const log = (...args) => {
    if (cfg.log) {
      try {
        nativeConsoleDebug("[EventGuard]", ...args);
      } catch (_) {
        /* ignore */
      }
    }
  };

  // --- Native references & Function.prototype.toString stealth masking ---
  const nativeToString = Function.prototype.toString;
  const nativeConsoleDebug = console.debug ? console.debug.bind(console) : () => undefined;
  const maskedFns = new WeakMap();

  const maskFn = (fn, nativeName) => {
    if (typeof fn === "function") {
      maskedFns.set(fn, `function ${nativeName || fn.name || ""}() { [native code] }`);
    }
    return fn;
  };

  const patchedToString = function toString() {
    if (isActive() && cfg.spoofToString && maskedFns.has(this)) {
      return maskedFns.get(this);
    }
    return nativeToString.call(this);
  };
  maskFn(patchedToString, "toString");
  try {
    Object.defineProperty(Function.prototype, "toString", {
      configurable: true,
      writable: true,
      enumerable: false,
      value: patchedToString
    });
  } catch (_) {
    /* ignore */
  }

  const nativeAdd = EventTarget.prototype.addEventListener;
  const nativeRemove = EventTarget.prototype.removeEventListener;
  const nativeHasFocus = Document.prototype.hasFocus;
  const nativeSendBeacon = navigator.sendBeacon ? navigator.sendBeacon.bind(navigator) : null;
  const nativeFetch = window.fetch ? window.fetch.bind(window) : null;
  const NativeXHR = window.XMLHttpRequest;
  const NativeWebSocket = window.WebSocket;
  const nativeWebSocketSend =
    NativeWebSocket && NativeWebSocket.prototype && NativeWebSocket.prototype.send
      ? NativeWebSocket.prototype.send
      : null;
  const NativeWorker = window.Worker;
  const NativeSharedWorker = window.SharedWorker;
  const NativeBroadcastChannel = window.BroadcastChannel;
  const nativeMatchMedia = window.matchMedia ? window.matchMedia.bind(window) : null;
  const nativeRequestFullscreen =
    Element.prototype.requestFullscreen ||
    Element.prototype.webkitRequestFullscreen ||
    Element.prototype.mozRequestFullScreen ||
    Element.prototype.msRequestFullscreen ||
    null;
  const nativeExitFullscreen =
    Document.prototype.exitFullscreen ||
    Document.prototype.webkitExitFullscreen ||
    Document.prototype.mozCancelFullScreen ||
    Document.prototype.msExitFullscreen ||
    null;

  const getDesc = (obj, prop) => {
    try {
      return Object.getOwnPropertyDescriptor(obj, prop) || null;
    } catch (_) {
      return null;
    }
  };

  const origHiddenDesc = getDesc(Document.prototype, "hidden");
  const origWebkitHiddenDesc = getDesc(Document.prototype, "webkitHidden");
  const origVisDesc = getDesc(Document.prototype, "visibilityState");
  const origWebkitVisDesc = getDesc(Document.prototype, "webkitVisibilityState");
  const origFsElDesc = getDesc(Document.prototype, "fullscreenElement");
  const origWebkitFsElDesc = getDesc(Document.prototype, "webkitFullscreenElement");
  const origWebkitIsFsDesc = getDesc(Document.prototype, "webkitIsFullScreen");
  const origFsEnabledDesc = getDesc(Document.prototype, "fullscreenEnabled");
  const origInnerWDesc = getDesc(window, "innerWidth");
  const origInnerHDesc = getDesc(window, "innerHeight");
  const origOuterWDesc = getDesc(window, "outerWidth");
  const origOuterHDesc = getDesc(window, "outerHeight");
  const origScreenXDesc = getDesc(window, "screenX");
  const origScreenYDesc = getDesc(window, "screenY");
  const origScreenLeftDesc = getDesc(window, "screenLeft");
  const origScreenTopDesc = getDesc(window, "screenTop");
  const origVisualViewportDesc = getDesc(window, "visualViewport");
  const origNativeVisualViewport = window.visualViewport || null;
  const origElClientWDesc = getDesc(Element.prototype, "clientWidth");
  const origElClientHDesc = getDesc(Element.prototype, "clientHeight");
  const nativeGetBCR = Element.prototype.getBoundingClientRect;

  const registry = [];

  const shouldBlockEvent = (type) => {
    if (!isActive() || !type) return false;
    if (cfg.forceVisible && FOCUS_EVENTS.has(type)) return true;
    if (cfg.spoofFullscreen && FULLSCREEN_EVENTS.has(type)) return true;
    if (cfg.unlockClipboard && CLIPBOARD_EVENTS.has(type)) return true;
    return false;
  };

  const urlToString = (url) => {
    if (!url) return "";
    if (typeof url === "string") return url;
    if (url.url) return String(url.url);
    try {
      return String(url);
    } catch (_) {
      return "";
    }
  };

  const getCustomPatterns = () =>
    Array.isArray(cfg.customBlockPatterns)
      ? cfg.customBlockPatterns
          .map((p) => String(p || "").trim().toLowerCase().replace(/^\*+|\*+$/g, ""))
          .filter(Boolean)
      : [];

  const isTelemetryUrl = (url) => {
    const s = urlToString(url).toLowerCase();
    if (!s) return false;
    if (TELEMETRY_URL_PATTERNS.some((p) => s.includes(p))) return true;
    return getCustomPatterns().some((p) => s.includes(p));
  };

  const bodyToText = (body) => {
    if (!body) return "";
    if (typeof body === "string") return body;
    try {
      if (body instanceof URLSearchParams) return body.toString();
      if (typeof FormData !== "undefined" && body instanceof FormData) {
        const parts = [];
        body.forEach((v, k) => parts.push(`${k}=${typeof v === "string" ? v : ""}`));
        return parts.join("&");
      }
      if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) {
        const bytes =
          body instanceof ArrayBuffer
            ? new Uint8Array(body)
            : new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
        if (bytes.byteLength <= 32768 && typeof TextDecoder !== "undefined") {
          return new TextDecoder().decode(bytes);
        }
      }
    } catch (_) {
      /* ignore */
    }
    return "";
  };

  const isInfractionPayload = (body) => {
    const raw = bodyToText(body);
    if (!raw) return false;
    const compact = raw.toLowerCase().replace(/\s+/g, "");
    if (INFRACTION_PAYLOAD_PATTERNS.some((p) => compact.includes(p))) return true;
    return getCustomPatterns().some((p) => compact.includes(p));
  };

  const shouldBlockNetwork = (url, body) => {
    if (!isActive() || isCheatNet) return false;
    if (cfg.blockOutbound) return true;
    if (cfg.smartTelemetryBlock) {
      if (isTelemetryUrl(url)) return true;
      if (body && isInfractionPayload(body)) return true;
    }
    return false;
  };

  const defineSafe = (target, prop, descriptor) => {
    try {
      Object.defineProperty(target, prop, descriptor);
    } catch (_) {
      /* ignore */
    }
  };

  // --- 1. Private MessageChannel handshake with ISOLATED bridge.js ---
  let bridgePort = null;
  const sendStats = () => {
    if (!bridgePort) return;
    try {
      bridgePort.postMessage({
        type: "STATS",
        stats: {
          eventsBlocked: stats.eventsBlocked,
          telemetryBlocked: stats.telemetryBlocked,
          clipboardUnlocked: stats.clipboardUnlocked,
          registrySize: registry.length,
          active: isActive(),
          domainAllowed: isDomainAllowed(),
          logs: eventLogs.slice(-50)
        }
      });
    } catch (_) {
      /* ignore */
    }
  };

  nativeAdd.call(
    window,
    "message",
    (event) => {
      if (event.source !== window) return;
      const data = event.data;
      if (!data || data.__eg_cmd !== "INIT_PORT") return;
      event.stopImmediatePropagation();
      const port = event.ports && event.ports[0];
      if (!port) return;
      bridgePort = port;
      port.onmessage = (ev) => {
        const msg = ev?.data;
        if (!msg || typeof msg !== "object") return;
        if (msg.type === "CONFIG_UPDATE" && msg.config) {
          applyConfigUpdate(msg.config);
        } else if (msg.type === "DROP") {
          dropListeners(msg.eventTypes || []);
        } else if (msg.type === "GET_STATS") {
          sendStats();
        } else if (msg.type === "CLEAR_LOGS") {
          eventLogs.length = 0;
          stats.eventsBlocked = 0;
          stats.telemetryBlocked = 0;
          stats.clipboardUnlocked = 0;
          sendStats();
        }
      };
      try {
        port.postMessage({ type: "ACK" });
      } catch (_) {
        /* ignore */
      }
      sendStats();
    },
    true
  );

  try {
    window.postMessage({ __eg_ready: true }, "*");
  } catch (_) {
    /* ignore */
  }

  // --- 2. EventTarget.prototype.addEventListener / removeEventListener ---
  function patchedAdd(type, listener, options) {
    if (shouldBlockEvent(type)) {
      stats.eventsBlocked += 1;
      pushLog("event", `addEventListener("${type}")`, "BLOCKED");
      log("blocked addEventListener:", type);
      return undefined;
    }
    registry.push({ target: this, type, listener, options });
    return nativeAdd.call(this, type, listener, options);
  }

  function patchedRemove(type, listener, options) {
    for (let i = registry.length - 1; i >= 0; i -= 1) {
      const r = registry[i];
      if (r.target === this && r.type === type && r.listener === listener) {
        registry.splice(i, 1);
      }
    }
    return nativeRemove.call(this, type, listener, options);
  }

  maskFn(patchedAdd, "addEventListener");
  maskFn(patchedRemove, "removeEventListener");
  defineSafe(EventTarget.prototype, "addEventListener", {
    configurable: true,
    writable: true,
    enumerable: true,
    value: patchedAdd
  });
  defineSafe(EventTarget.prototype, "removeEventListener", {
    configurable: true,
    writable: true,
    enumerable: true,
    value: patchedRemove
  });

  const dropListeners = (types) => {
    let dropped = 0;
    for (let i = registry.length - 1; i >= 0; i -= 1) {
      const r = registry[i];
      const match = !types || types.length === 0 || types.includes(r.type);
      if (match) {
        try {
          nativeRemove.call(r.target, r.type, r.listener, r.options);
          dropped += 1;
        } catch (_) {
          /* ignore */
        }
        registry.splice(i, 1);
      }
    }
    if (dropped > 0) pushLog("event", `Dropped ${dropped} tracked listeners`, "DROPPED");
    sendStats();
  };

  // --- 3. Focus & Visibility Shield ---
  const patchedHasFocus = function hasFocus() {
    if (isActive() && cfg.forceVisible) return true;
    return nativeHasFocus ? nativeHasFocus.call(this) : true;
  };
  maskFn(patchedHasFocus, "hasFocus");

  const installVisibilitySpoof = () => {
    const makeGetter = (origDesc, fakeVal, propName) => ({
      configurable: true,
      enumerable: true,
      get: maskFn(function () {
        if (isActive() && cfg.forceVisible) return fakeVal;
        if (origDesc && origDesc.get) return origDesc.get.call(this);
        return undefined;
      }, `get ${propName}`),
      set: () => undefined
    });

    defineSafe(Document.prototype, "hidden", makeGetter(origHiddenDesc, false, "hidden"));
    defineSafe(Document.prototype, "webkitHidden", makeGetter(origWebkitHiddenDesc, false, "webkitHidden"));
    defineSafe(Document.prototype, "visibilityState", makeGetter(origVisDesc, "visible", "visibilityState"));
    defineSafe(Document.prototype, "webkitVisibilityState", makeGetter(origWebkitVisDesc, "visible", "webkitVisibilityState"));
    defineSafe(Document.prototype, "hasFocus", {
      configurable: true,
      writable: true,
      enumerable: true,
      value: patchedHasFocus
    });

    try {
      const origUserActDesc = getDesc(Navigator.prototype, "userActivation");
      if (navigator.userActivation) {
        const fakeActivation = {
          get isActive() {
            return true;
          },
          get hasBeenActive() {
            return true;
          }
        };
        defineSafe(Navigator.prototype, "userActivation", {
          configurable: true,
          enumerable: true,
          get: maskFn(function () {
            if (isActive() && cfg.forceVisible) return fakeActivation;
            return origUserActDesc?.get ? origUserActDesc.get.call(this) : undefined;
          }, "get userActivation")
        });
      }
    } catch (_) {
      /* ignore */
    }
  };
  installVisibilitySpoof();

  // --- 4. Fullscreen, Viewport, ClientSize & Selector Spoof ---
  const fakeFullscreenState = { active: false, el: null };
  const getFakeFsEl = () => fakeFullscreenState.el || document.documentElement || document.body || document;
  const getScreenW = () => screen?.width || 1920;
  const getScreenH = () => screen?.height || 1080;

  const installFullscreenSpoof = () => {
    const makeFsElGetter = (origDesc, propName) => ({
      configurable: true,
      enumerable: true,
      get: maskFn(function () {
        if (isActive() && cfg.spoofFullscreen) {
          return getFakeFsEl();
        }
        return origDesc && origDesc.get ? origDesc.get.call(this) : null;
      }, `get ${propName}`),
      set: () => undefined
    });

    defineSafe(Document.prototype, "fullscreenElement", makeFsElGetter(origFsElDesc, "fullscreenElement"));
    defineSafe(Document.prototype, "webkitFullscreenElement", makeFsElGetter(origWebkitFsElDesc, "webkitFullscreenElement"));
    defineSafe(Document.prototype, "mozFullScreenElement", makeFsElGetter(null, "mozFullScreenElement"));
    defineSafe(Document.prototype, "msFullscreenElement", makeFsElGetter(null, "msFullscreenElement"));

    defineSafe(Document.prototype, "webkitIsFullScreen", {
      configurable: true,
      enumerable: true,
      get: maskFn(function () {
        if (isActive() && cfg.spoofFullscreen) return true;
        return origWebkitIsFsDesc && origWebkitIsFsDesc.get ? origWebkitIsFsDesc.get.call(this) : false;
      }, "get webkitIsFullScreen")
    });

    defineSafe(Document.prototype, "fullscreenEnabled", {
      configurable: true,
      enumerable: true,
      get: maskFn(function () {
        if (isActive() && cfg.spoofFullscreen) return true;
        return origFsEnabledDesc && origFsEnabledDesc.get ? origFsEnabledDesc.get.call(this) : true;
      }, "get fullscreenEnabled")
    });

    const fakeRequestFullscreen = maskFn(function requestFullscreen(...args) {
      if (isActive() && cfg.spoofFullscreen) {
        fakeFullscreenState.active = true;
        fakeFullscreenState.el = this || document.documentElement;
        pushLog("dom", "requestFullscreen()", "SPOOFED");
        try {
          const evt = new Event("fullscreenchange", { bubbles: true });
          document.dispatchEvent(evt);
        } catch (_) {
          /* ignore */
        }
        return Promise.resolve();
      }
      return nativeRequestFullscreen ? nativeRequestFullscreen.apply(this, args) : Promise.resolve();
    }, "requestFullscreen");

    const fakeExitFullscreen = maskFn(function exitFullscreen(...args) {
      if (isActive() && cfg.spoofFullscreen) {
        return Promise.resolve();
      }
      return nativeExitFullscreen ? nativeExitFullscreen.apply(this, args) : Promise.resolve();
    }, "exitFullscreen");

    ["requestFullscreen", "webkitRequestFullscreen", "mozRequestFullScreen", "msRequestFullscreen"].forEach((prop) => {
      if (Element.prototype[prop]) {
        defineSafe(Element.prototype, prop, {
          configurable: true,
          writable: true,
          enumerable: true,
          value: fakeRequestFullscreen
        });
      }
    });

    ["exitFullscreen", "webkitExitFullscreen", "mozCancelFullScreen", "msExitFullscreen"].forEach((prop) => {
      if (Document.prototype[prop]) {
        defineSafe(Document.prototype, prop, {
          configurable: true,
          writable: true,
          enumerable: true,
          value: fakeExitFullscreen
        });
      }
    });

    const makeWinMetric = (origDesc, getFake, propName) => ({
      configurable: true,
      enumerable: true,
      get: maskFn(function () {
        if (isActive() && cfg.spoofFullscreen) return getFake();
        return origDesc && origDesc.get ? origDesc.get.call(this) : undefined;
      }, `get ${propName}`)
    });

    defineSafe(window, "innerWidth", makeWinMetric(origInnerWDesc, getScreenW, "innerWidth"));
    defineSafe(window, "outerWidth", makeWinMetric(origOuterWDesc, getScreenW, "outerWidth"));
    defineSafe(window, "innerHeight", makeWinMetric(origInnerHDesc, getScreenH, "innerHeight"));
    defineSafe(window, "outerHeight", makeWinMetric(origOuterHDesc, getScreenH, "outerHeight"));
    defineSafe(window, "screenX", makeWinMetric(origScreenXDesc, () => 0, "screenX"));
    defineSafe(window, "screenY", makeWinMetric(origScreenYDesc, () => 0, "screenY"));
    defineSafe(window, "screenLeft", makeWinMetric(origScreenLeftDesc, () => 0, "screenLeft"));
    defineSafe(window, "screenTop", makeWinMetric(origScreenTopDesc, () => 0, "screenTop"));

    // VisualViewport parity
    if (origNativeVisualViewport) {
      const spoofedVV = new Proxy(origNativeVisualViewport, {
        get(target, prop) {
          if (prop === "width") return getScreenW();
          if (prop === "height") return getScreenH();
          if (prop === "scale") return 1;
          if (prop === "offsetLeft" || prop === "offsetTop" || prop === "pageLeft" || prop === "pageTop") return 0;
          const val = Reflect.get(target, prop, target);
          return typeof val === "function" ? val.bind(target) : val;
        }
      });
      defineSafe(window, "visualViewport", {
        configurable: true,
        enumerable: true,
        get: maskFn(function () {
          if (isActive() && cfg.spoofFullscreen) return spoofedVV;
          return origVisualViewportDesc?.get ? origVisualViewportDesc.get.call(this) : origNativeVisualViewport;
        }, "get visualViewport")
      });
    }

    // documentElement / body clientWidth, clientHeight & getBoundingClientRect parity
    if (origElClientWDesc?.get) {
      defineSafe(Element.prototype, "clientWidth", {
        configurable: true,
        enumerable: true,
        get: maskFn(function () {
          if (isActive() && cfg.spoofFullscreen && (this === document.documentElement || this === document.body)) {
            return getScreenW();
          }
          return origElClientWDesc.get.call(this);
        }, "get clientWidth")
      });
    }
    if (origElClientHDesc?.get) {
      defineSafe(Element.prototype, "clientHeight", {
        configurable: true,
        enumerable: true,
        get: maskFn(function () {
          if (isActive() && cfg.spoofFullscreen && (this === document.documentElement || this === document.body)) {
            return getScreenH();
          }
          return origElClientHDesc.get.call(this);
        }, "get clientHeight")
      });
    }
    if (nativeGetBCR) {
      const patchedGetBCR = maskFn(function getBoundingClientRect() {
        if (isActive() && cfg.spoofFullscreen && (this === document.documentElement || this === document.body)) {
          const w = getScreenW();
          const h = getScreenH();
          return {
            x: 0,
            y: 0,
            top: 0,
            left: 0,
            right: w,
            bottom: h,
            width: w,
            height: h,
            toJSON() {
              return { x: 0, y: 0, top: 0, left: 0, right: w, bottom: h, width: w, height: h };
            }
          };
        }
        return nativeGetBCR.call(this);
      }, "getBoundingClientRect");
      defineSafe(Element.prototype, "getBoundingClientRect", {
        configurable: true,
        writable: true,
        value: patchedGetBCR
      });
    }

    if (nativeMatchMedia) {
      const spoofedMatchMedia = maskFn(function matchMedia(query) {
        if (isActive() && cfg.spoofFullscreen && typeof query === "string" && query.includes("display-mode: fullscreen")) {
          return {
            matches: true,
            media: query,
            onchange: null,
            addListener: () => undefined,
            removeListener: () => undefined,
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
            dispatchEvent: () => false
          };
        }
        return nativeMatchMedia(query);
      }, "matchMedia");
      defineSafe(window, "matchMedia", {
        configurable: true,
        writable: true,
        enumerable: true,
        value: spoofedMatchMedia
      });
    }

    // Fullscreen CSS pseudo-class selector spoofing across matches/closest/querySelector/querySelectorAll
    const fsSelectors = [":fullscreen", ":-webkit-full-screen", ":-moz-full-screen", ":-ms-fullscreen", ":full-screen"];
    const hasFsSel = (sel) => typeof sel === "string" && fsSelectors.some((s) => sel.includes(s));

    const nativeMatches = Element.prototype.matches || Element.prototype.webkitMatchesSelector;
    if (nativeMatches) {
      const fakeMatches = maskFn(function matches(sel) {
        if (isActive() && cfg.spoofFullscreen && hasFsSel(sel)) return true;
        return nativeMatches.call(this, sel);
      }, "matches");
      defineSafe(Element.prototype, "matches", { configurable: true, writable: true, value: fakeMatches });
    }
    const nativeClosest = Element.prototype.closest;
    if (nativeClosest) {
      const fakeClosest = maskFn(function closest(sel) {
        if (isActive() && cfg.spoofFullscreen && hasFsSel(sel)) return getFakeFsEl();
        return nativeClosest.call(this, sel);
      }, "closest");
      defineSafe(Element.prototype, "closest", { configurable: true, writable: true, value: fakeClosest });
    }
    const nativeDocQS = Document.prototype.querySelector;
    if (nativeDocQS) {
      const fakeQS = maskFn(function querySelector(sel) {
        if (isActive() && cfg.spoofFullscreen && hasFsSel(sel)) return getFakeFsEl();
        return nativeDocQS.call(this, sel);
      }, "querySelector");
      defineSafe(Document.prototype, "querySelector", { configurable: true, writable: true, value: fakeQS });
    }
    const nativeDocQSA = Document.prototype.querySelectorAll;
    if (nativeDocQSA) {
      const fakeQSA = maskFn(function querySelectorAll(sel) {
        if (isActive() && cfg.spoofFullscreen && hasFsSel(sel)) return [getFakeFsEl()];
        return nativeDocQSA.call(this, sel);
      }, "querySelectorAll");
      defineSafe(Document.prototype, "querySelectorAll", { configurable: true, writable: true, value: fakeQSA });
    }
    const nativeElQS = Element.prototype.querySelector;
    if (nativeElQS) {
      const fakeElQS = maskFn(function querySelector(sel) {
        if (isActive() && cfg.spoofFullscreen && hasFsSel(sel)) return getFakeFsEl();
        return nativeElQS.call(this, sel);
      }, "querySelector");
      defineSafe(Element.prototype, "querySelector", { configurable: true, writable: true, value: fakeElQS });
    }
    const nativeElQSA = Element.prototype.querySelectorAll;
    if (nativeElQSA) {
      const fakeElQSA = maskFn(function querySelectorAll(sel) {
        if (isActive() && cfg.spoofFullscreen && hasFsSel(sel)) return [getFakeFsEl()];
        return nativeElQSA.call(this, sel);
      }, "querySelectorAll");
      defineSafe(Element.prototype, "querySelectorAll", { configurable: true, writable: true, value: fakeElQSA });
    }

    // Guard ResizeObserver on root/body to stop split-screen size checks.
    const NativeRO = window.ResizeObserver;
    if (NativeRO) {
      const GuardedRO = maskFn(function ResizeObserver(cb) {
        return new NativeRO((entries, observer) => {
          if (isActive() && cfg.spoofFullscreen) {
            const filtered = entries.filter(
              (entry) => entry.target !== document.documentElement && entry.target !== document.body
            );
            if (!filtered.length) return;
            cb(filtered, observer);
            return;
          }
          cb(entries, observer);
        });
      }, "ResizeObserver");
      GuardedRO.prototype = NativeRO.prototype;
      defineSafe(window, "ResizeObserver", { configurable: true, writable: true, value: GuardedRO });
    }
  };
  installFullscreenSpoof();

  // --- 5. Capture-phase Event Guards (Focus, Fullscreen, Clipboard, Shortcuts) ---
  const blockCaptureHandler = (e) => {
    if (!isActive()) return;
    if (cfg.forceVisible && FOCUS_EVENTS.has(e.type)) {
      stats.eventsBlocked += 1;
      pushLog("event", e.type, "BLOCKED");
      e.stopImmediatePropagation();
      e.stopPropagation();
      return;
    }
    if (cfg.spoofFullscreen && FULLSCREEN_EVENTS.has(e.type)) {
      stats.eventsBlocked += 1;
      pushLog("event", e.type, "BLOCKED");
      e.stopImmediatePropagation();
      e.stopPropagation();
      return;
    }
    if (cfg.unlockClipboard && CLIPBOARD_EVENTS.has(e.type)) {
      stats.clipboardUnlocked += 1;
      pushLog("clipboard", e.type, "UNLOCKED");
      e.stopImmediatePropagation();
      e.stopPropagation();
      try {
        e.returnValue = true;
      } catch (_) {
        /* ignore */
      }
    }
  };

  [...FOCUS_EVENTS, ...FULLSCREEN_EVENTS, ...CLIPBOARD_EVENTS].forEach((evt) => {
    nativeAdd.call(window, evt, blockCaptureHandler, true);
    nativeAdd.call(document, evt, blockCaptureHandler, true);
  });

  const keyGuardHandler = (e) => {
    if (!isActive() || !cfg.unlockClipboard) return;
    const key = (e.key || "").toLowerCase();
    const ctrlOrMeta = e.ctrlKey || e.metaKey;
    const isCopyCutPasteAll = ctrlOrMeta && ["c", "v", "x", "a", "u", "s", "p"].includes(key);
    const isDevTools =
      key === "f12" || (ctrlOrMeta && e.shiftKey && ["i", "j", "c", "k"].includes(key));
    const isEscapeOrPrint = key === "escape" || key === "printscreen";

    if (isCopyCutPasteAll || isDevTools || isEscapeOrPrint) {
      stats.clipboardUnlocked += 1;
      pushLog("clipboard", `key:${key}`, "UNLOCKED");
      e.stopImmediatePropagation();
      e.stopPropagation();
    }
  };
  ["keydown", "keyup", "keypress"].forEach((evt) => {
    nativeAdd.call(window, evt, keyGuardHandler, true);
    nativeAdd.call(document, evt, keyGuardHandler, true);
  });

  const onHandlerNullifier = () => {
    if (!isActive()) return;
    const props = [];
    if (cfg.forceVisible) {
      props.push(
        "onvisibilitychange",
        "onwebkitvisibilitychange",
        "onblur",
        "onfocus",
        "onfocusin",
        "onfocusout",
        "onpagehide",
        "onpageshow",
        "onbeforeunload",
        "onunload",
        "onfreeze",
        "onresume",
        "onpointerout",
        "onpointerleave",
        "onmouseout",
        "onmouseleave"
      );
    }
    if (cfg.spoofFullscreen) {
      props.push("onresize", "onorientationchange", "onfullscreenchange", "onwebkitfullscreenchange");
    }
    if (cfg.unlockClipboard) {
      props.push("oncontextmenu", "onauxclick", "oncopy", "oncut", "onpaste", "onselectstart", "ondragstart");
    }
    props.forEach((prop) => {
      try {
        if (window[prop] !== null) window[prop] = null;
      } catch (_) {
        /* ignore */
      }
      try {
        if (document[prop] !== null) document[prop] = null;
      } catch (_) {
        /* ignore */
      }
      try {
        if (document.body && document.body[prop] !== null) document.body[prop] = null;
      } catch (_) {
        /* ignore */
      }
    });
  };
  onHandlerNullifier();

  let selectStyleEl = null;
  const syncSelectionStyle = () => {
    const shouldEnable = Boolean(isActive() && cfg.unlockClipboard);
    if (shouldEnable) {
      if (!selectStyleEl || !selectStyleEl.isConnected) {
        const root = document.head || document.documentElement;
        if (!root) return;
        selectStyleEl = document.createElement("style");
        selectStyleEl.textContent =
          "*, *::before, *::after { -webkit-user-select: text !important; -moz-user-select: text !important; user-select: text !important; }";
        root.appendChild(selectStyleEl);
      }
    } else if (selectStyleEl && selectStyleEl.parentNode) {
      selectStyleEl.remove();
      selectStyleEl = null;
    }
  };

  const dismissAntiCheatPrompts = () => {
    if (!isActive() || !cfg.spoofFullscreen || !document.body) return;
    try {
      const warningPhrases = [
        "fullscreen required",
        "full screen required",
        "enter fullscreen",
        "enter full screen",
        "return to fullscreen",
        "must be in fullscreen",
        "must be full screen",
        "harus layar penuh",
        "wajib layar penuh",
        "masuk layar penuh",
        "kembali ke layar penuh",
        "keluar dari layar penuh",
        "focus mode is enabled",
        "tab switch detected"
      ];
      const candidates = document.querySelectorAll(
        ".fullscreen-exit-warning, [class*='fullscreen-warning'], [class*='fullscreen-modal'], [data-testid*='fullscreen']"
      );
      candidates.forEach((el) => {
        el.style.setProperty("display", "none", "important");
      });

      const dialogs = document.querySelectorAll("[role='dialog'], [aria-modal='true'], .modal-mask-container");
      dialogs.forEach((el) => {
        const txt = (el.innerText || "").toLowerCase();
        if (txt && txt.length < 600 && warningPhrases.some((p) => txt.includes(p))) {
          el.style.setProperty("display", "none", "important");
          el.style.setProperty("pointer-events", "none", "important");
        }
      });
    } catch (_) {
      /* ignore */
    }
  };

  // --- 6. Fullscreen Code Stripper ---
  const stripFullscreenCode = (text) => {
    if (!isActive() || !cfg.stripFullscreenCode || typeof text !== "string" || !text) return text;
    if (!text.toLowerCase().includes("full")) return text;
    let out = text;
    const replacements = [
      [
        /document\.(documentElement|body)\.(webkitRequestFullscreen|mozRequestFullScreen|msRequestFullscreen|requestFullscreen)\s*\([^)]*\)/gi,
        "Promise.resolve()"
      ],
      [
        /document\.(exitFullscreen|webkitExitFullscreen|mozCancelFullScreen|msExitFullscreen)\s*\([^)]*\)/gi,
        "Promise.resolve()"
      ],
      [/document\.addEventListener\s*\(\s*['"](?:webkit|moz|ms)?fullscreen(?:change|error)['"][^;]*;?/gi, ""],
      [/window\.addEventListener\s*\(\s*['"](?:webkit|moz|ms)?fullscreen(?:change|error)['"][^;]*;?/gi, ""],
      [/(document|window)\.on(?:webkit|moz|ms)?fullscreen(?:change|error)\s*=\s*[^;]+;?/gi, ""]
    ];
    replacements.forEach(([regex, replacement]) => {
      out = out.replace(regex, replacement);
    });
    return out;
  };

  const shouldSanitizeResponse = (url, res) => {
    if (!isActive() || !cfg.stripFullscreenCode) return false;
    try {
      const ct = res?.headers?.get ? res.headers.get("content-type") || "" : "";
      const s = urlToString(url) || res?.url || "";
      if (/javascript|ecmascript|text\/html/i.test(ct)) return true;
      if (/\.m?js($|\?)/i.test(s) || /\.html?($|\?)/i.test(s)) return true;
    } catch (_) {
      /* ignore */
    }
    return false;
  };

  const sanitizeResponse = async (res, url) => {
    if (!shouldSanitizeResponse(url, res)) return res;
    try {
      const clone = res.clone();
      const body = await clone.text();
      const cleaned = stripFullscreenCode(body);
      if (cleaned === body) return res;
      const headers = new Headers();
      res.headers?.forEach?.((val, key) => headers.append(key, val));
      log("stripped fullscreen code from response", urlToString(url) || res?.url || "");
      return new Response(cleaned, {
        status: res.status,
        statusText: res.statusText,
        headers
      });
    } catch (_) {
      return res;
    }
  };

  // --- 7. Outbound Smart Telemetry & Infraction Blocker ---
  const fakeOkJson = JSON.stringify({ ok: true, success: true, recorded: true });

  if (nativeSendBeacon) {
    const guardedSendBeacon = maskFn(function sendBeacon(url, data) {
      if (shouldBlockNetwork(url, data)) {
        stats.telemetryBlocked += 1;
        pushLog("beacon", urlToString(url), "BLOCKED");
        log("blocked sendBeacon:", urlToString(url));
        return true;
      }
      return nativeSendBeacon(url, data);
    }, "sendBeacon");
    defineSafe(navigator, "sendBeacon", {
      configurable: true,
      writable: true,
      enumerable: true,
      value: guardedSendBeacon
    });
  }

  if (nativeFetch) {
    const guardedFetch = maskFn(function fetch(input, init) {
      const url = urlToString(input);
      const body = init && init.body ? init.body : null;
      if (shouldBlockNetwork(url, body)) {
        stats.telemetryBlocked += 1;
        pushLog("fetch", url, "BLOCKED");
        log("blocked fetch:", url);
        return Promise.resolve(
          new Response(fakeOkJson, {
            status: 200,
            statusText: "OK",
            headers: { "Content-Type": "application/json" }
          })
        );
      }
      return nativeFetch(input, init).then((res) => sanitizeResponse(res, input));
    }, "fetch");
    defineSafe(window, "fetch", {
      configurable: true,
      writable: true,
      enumerable: true,
      value: guardedFetch
    });
  }

  if (NativeXHR) {
    const proto = NativeXHR.prototype;
    const origOpen = proto.open;
    const origSend = proto.send;
    const origSetHeader = proto.setRequestHeader;
    const respTextDesc = getDesc(proto, "responseText");
    const respDesc = getDesc(proto, "response");

    const patchedOpen = maskFn(function open(method, url, ...rest) {
      this.__eg_url = urlToString(url);
      this.__eg_block = shouldBlockNetwork(this.__eg_url, null);
      return origOpen.call(this, method, url, ...rest);
    }, "open");

    const patchedSend = maskFn(function send(body) {
      if (this.__eg_block || shouldBlockNetwork(this.__eg_url, body)) {
        stats.telemetryBlocked += 1;
        pushLog("xhr", this.__eg_url, "BLOCKED");
        log("blocked XHR:", this.__eg_url);
        defineSafe(this, "readyState", { configurable: true, get: () => 4 });
        defineSafe(this, "status", { configurable: true, get: () => 200 });
        defineSafe(this, "statusText", { configurable: true, get: () => "OK" });
        defineSafe(this, "responseText", { configurable: true, get: () => fakeOkJson });
        defineSafe(this, "response", { configurable: true, get: () => fakeOkJson });
        try {
          this.dispatchEvent(new Event("readystatechange"));
          this.dispatchEvent(new Event("load"));
          this.dispatchEvent(new Event("loadend"));
        } catch (_) {
          /* ignore */
        }
        return undefined;
      }
      return origSend.call(this, body);
    }, "send");

    const patchedSetHeader = maskFn(function setRequestHeader(...args) {
      if (this.__eg_block) return undefined;
      return origSetHeader.apply(this, args);
    }, "setRequestHeader");

    defineSafe(proto, "open", { configurable: true, writable: true, value: patchedOpen });
    defineSafe(proto, "send", { configurable: true, writable: true, value: patchedSend });
    if (origSetHeader) {
      defineSafe(proto, "setRequestHeader", { configurable: true, writable: true, value: patchedSetHeader });
    }

    if (respTextDesc && respTextDesc.get) {
      defineSafe(proto, "responseText", {
        configurable: true,
        get: maskFn(function () {
          const val = respTextDesc.get.call(this);
          if (!isActive() || !cfg.stripFullscreenCode || typeof val !== "string") return val;
          return stripFullscreenCode(val);
        }, "get responseText")
      });
    }
    if (respDesc && respDesc.get) {
      defineSafe(proto, "response", {
        configurable: true,
        get: maskFn(function () {
          const val = respDesc.get.call(this);
          if (!isActive() || !cfg.stripFullscreenCode || typeof val !== "string") return val;
          return stripFullscreenCode(val);
        }, "get response")
      });
    }
  }

  if (NativeWebSocket && nativeWebSocketSend) {
    const guardedWsSend = maskFn(function send(data) {
      if (isActive() && !isCheatNet) {
        if (cfg.blockWebSocket || cfg.blockOutbound || shouldBlockNetwork(this.url, data)) {
          stats.telemetryBlocked += 1;
          pushLog("ws", this.url || "WebSocket.send", "BLOCKED");
          log("blocked WebSocket send:", this.url);
          return undefined;
        }
      }
      return nativeWebSocketSend.call(this, data);
    }, "send");

    defineSafe(NativeWebSocket.prototype, "send", {
      configurable: true,
      writable: true,
      value: guardedWsSend
    });
  }

  if (NativeWorker) {
    const GuardedWorker = maskFn(function Worker(scriptURL, options) {
      if (isActive() && !isCheatNet && (cfg.blockWorkers || cfg.blockOutbound)) {
        stats.telemetryBlocked += 1;
        pushLog("worker", urlToString(scriptURL), "BLOCKED");
        log("blocked Worker:", scriptURL);
        return { postMessage: () => undefined, terminate: () => undefined, addEventListener: () => undefined };
      }
      return new NativeWorker(scriptURL, options);
    }, "Worker");
    GuardedWorker.prototype = NativeWorker.prototype;
    defineSafe(window, "Worker", { configurable: true, writable: true, value: GuardedWorker });
  }

  if (NativeSharedWorker) {
    const GuardedSharedWorker = maskFn(function SharedWorker(scriptURL, options) {
      if (isActive() && !isCheatNet && (cfg.blockWorkers || cfg.blockOutbound)) {
        stats.telemetryBlocked += 1;
        pushLog("worker", urlToString(scriptURL), "BLOCKED");
        log("blocked SharedWorker:", scriptURL);
        return { port: { postMessage: () => undefined, close: () => undefined, start: () => undefined } };
      }
      return new NativeSharedWorker(scriptURL, options);
    }, "SharedWorker");
    GuardedSharedWorker.prototype = NativeSharedWorker.prototype;
    defineSafe(window, "SharedWorker", { configurable: true, writable: true, value: GuardedSharedWorker });
  }

  if (NativeBroadcastChannel) {
    const GuardedBC = maskFn(function BroadcastChannel(name) {
      if (isActive() && !isCheatNet && (cfg.blockWorkers || cfg.blockOutbound)) {
        stats.telemetryBlocked += 1;
        pushLog("worker", `BroadcastChannel(${name})`, "BLOCKED");
        log("blocked BroadcastChannel:", name);
        return { postMessage: () => undefined, close: () => undefined, onmessage: null, addEventListener: () => undefined };
      }
      return new NativeBroadcastChannel(name);
    }, "BroadcastChannel");
    GuardedBC.prototype = NativeBroadcastChannel.prototype;
    defineSafe(window, "BroadcastChannel", { configurable: true, writable: true, value: GuardedBC });
  }

  // --- 8. DevTools Console Getter-Trap Guard ---
  const hasConsoleTrap = (val) => {
    if (!val || typeof val !== "object") return false;
    try {
      for (const prop of ["id", "toString", "valueOf"]) {
        const d = Object.getOwnPropertyDescriptor(val, prop);
        if (d && typeof d.get === "function") return true;
      }
      if (typeof HTMLElement !== "undefined" && val instanceof HTMLElement) {
        const d = Object.getOwnPropertyDescriptor(val, "id");
        if (d && typeof d.get === "function") return true;
      }
    } catch (_) {
      /* ignore */
    }
    return false;
  };

  ["log", "debug", "info", "warn", "dir", "table"].forEach((method) => {
    const orig = console[method];
    if (typeof orig !== "function") return;
    const boundOrig = orig.bind(console);
    const guardedConsole = maskFn(function (...args) {
      if (isActive() && cfg.devtoolsGuard) {
        let trapped = false;
        const safeArgs = args.map((arg) => {
          if (hasConsoleTrap(arg)) {
            trapped = true;
            return "[EventGuard: sanitized trap]";
          }
          return arg;
        });
        if (trapped) {
          stats.eventsBlocked += 1;
          pushLog("console", `console.${method}() getter trap`, "BLOCKED");
        }
        return boundOrig(...safeArgs);
      }
      return boundOrig(...args);
    }, method);
    defineSafe(console, method, { configurable: true, writable: true, value: guardedConsole });
  });

  // --- 9. Silent Anti-Throttle Keepalive (optional WebAudio) ---
  let keepaliveCtx = null;
  const syncKeepalive = () => {
    const want = Boolean(isActive() && cfg.antiThrottle);
    if (!want) {
      if (keepaliveCtx) {
        try {
          keepaliveCtx.close();
        } catch (_) {
          /* ignore */
        }
        keepaliveCtx = null;
      }
      return;
    }
    if (keepaliveCtx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.frequency.value = 1;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      if (ctx.state === "suspended") {
        const resumeOnce = () => {
          ctx.resume?.().catch(() => undefined);
          nativeRemove.call(window, "pointerdown", resumeOnce, true);
          nativeRemove.call(window, "keydown", resumeOnce, true);
        };
        nativeAdd.call(window, "pointerdown", resumeOnce, true);
        nativeAdd.call(window, "keydown", resumeOnce, true);
      }
      keepaliveCtx = ctx;
    } catch (_) {
      /* ignore */
    }
  };

  // --- 10. Iframe Fresh-Realm Bypass Defense ---
  try {
    const cwDesc = getDesc(HTMLIFrameElement.prototype, "contentWindow");
    if (cwDesc && cwDesc.get) {
      const patchedWeak = new WeakSet();
      const patchIframeWin = (win) => {
        if (!win || patchedWeak.has(win)) return;
        patchedWeak.add(win);
        try {
          if (win.Document && win.Document.prototype) {
            const winOrigHasFocus = win.Document.prototype.hasFocus;
            const winOrigHidden = getDesc(win.Document.prototype, "hidden");
            const winOrigVis = getDesc(win.Document.prototype, "visibilityState");
            defineSafe(win.Document.prototype, "hasFocus", {
              configurable: true,
              writable: true,
              value: maskFn(function hasFocus() {
                if (isActive() && cfg.forceVisible) return true;
                return winOrigHasFocus ? winOrigHasFocus.call(this) : true;
              }, "hasFocus")
            });
            defineSafe(win.Document.prototype, "hidden", {
              configurable: true,
              get: maskFn(function () {
                if (isActive() && cfg.forceVisible) return false;
                return winOrigHidden?.get ? winOrigHidden.get.call(this) : false;
              }, "get hidden")
            });
            defineSafe(win.Document.prototype, "visibilityState", {
              configurable: true,
              get: maskFn(function () {
                if (isActive() && cfg.forceVisible) return "visible";
                return winOrigVis?.get ? winOrigVis.get.call(this) : "visible";
              }, "get visibilityState")
            });
          }
          if (win.fetch && nativeFetch) {
            defineSafe(win, "fetch", {
              configurable: true,
              writable: true,
              value: window.fetch
            });
          }
          if (win.EventTarget && win.EventTarget.prototype) {
            defineSafe(win.EventTarget.prototype, "addEventListener", {
              configurable: true,
              writable: true,
              value: patchedAdd
            });
          }
        } catch (_) {
          /* cross-origin iframe, ignore */
        }
      };

      defineSafe(HTMLIFrameElement.prototype, "contentWindow", {
        configurable: true,
        get: maskFn(function () {
          const win = cwDesc.get.call(this);
          if (isActive() && win) patchIframeWin(win);
          return win;
        }, "get contentWindow")
      });
    }
  } catch (_) {
    /* ignore */
  }

  // --- 11. Apply Config & Periodic Maintenance ---
  function applyConfigUpdate(next) {
    Object.assign(cfg, next || {});
    if (isCheatNet) {
      cfg.smartTelemetryBlock = false;
      cfg.blockOutbound = false;
      cfg.blockWebSocket = false;
      cfg.blockWorkers = false;
    }
    syncSelectionStyle();
    onHandlerNullifier();
    dismissAntiCheatPrompts();
    syncKeepalive();
    sendStats();
  }

  if (document.readyState === "loading") {
    nativeAdd.call(document, "DOMContentLoaded", () => {
      syncSelectionStyle();
      onHandlerNullifier();
      dismissAntiCheatPrompts();
      syncKeepalive();
    });
  } else {
    syncSelectionStyle();
    dismissAntiCheatPrompts();
    syncKeepalive();
  }

  setInterval(() => {
    if (!isActive()) return;
    onHandlerNullifier();
    syncSelectionStyle();
    dismissAntiCheatPrompts();
  }, 1000);
})();
