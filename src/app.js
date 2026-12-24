(function () {
  "use strict";

  var BM = window.BM || {};

  function callBM(name, args, fallback) {
    try {
      if (typeof BM[name] === "function") {
        return BM[name].apply(null, args);
      }
    } catch (error) {
      return fallback;
    }
    return fallback;
  }

  function clampNumber(value, min, max) {
    var number = typeof value === "number" && isFinite(value) ? value : min;
    if (number < min) {
      return min;
    }
    if (number > max) {
      return max;
    }
    return number;
  }

  function fallbackState() {
    return {
      version: 1,
      seed: 42,
      rngState: 42,
      tickCount: 0,
      eventSeq: 0,
      time: { hour: 10, month: 6, season: "summer", weather: "clear", weatherTicks: 0 },
      visit: { count: 1, meaningful: 0, actions: 0, variedTypes: [] },
      growth: { points: 0 },
      drives: {
        hunger: 0.4, thirst: 0.3, energy: 0.8, boredom: 0.4, curiosity: 0.5,
        comfort: 0.7, social: 0.5, anxiety: 0.2, cleanliness: 0.8, toilet: 0.2
      },
      body: { condition: 0, fitness: 0.5 },
      coat: { dirt: 0.1, wet: 0, tangles: 0.1, fullness: 0.5 },
      temperament: {
        boldness: 0.5, foodDrive: 0.5, sociability: 0.6,
        independence: 0.4, excitability: 0.5, sensitivity: 0.5
      },
      preferences: {
        foods: { kibble: 0, chicken: 0, cheese: 0, carrot: 0, cucumber: 0, berry: 0 },
        zones: { head: 0, ear: 0, side: 0, belly: 0, paw: 0, tail: 0 },
        spots: { bed: 0, rug: 0, window: 0, box: 0, toybox: 0 },
        toys: { ball: 0, rope: 0, puzzle: 0, stick: 0 }
      },
      routines: { feeds: 0, walks: 0, expectFeed: 0, expectWalk: 0 },
      trust: 0.4,
      memory: { moments: [], flags: {} },
      training: {
        name: 0, sit: 0, paw: 0, spin: 0, roll: 0, come: 0,
        accidentalPaw: 0, barkStyle: 0, lastCue: null, lastResult: null
      },
      room: {
        bedSpot: "window", rug: true, blanket: true, toyBox: true,
        plant: true, bowl: true, box: true
      },
      inventory: { souvenirs: [], stick: false },
      dog: {
        intent: "idle", posture: "stand", expression: "content", spot: "centre",
        x: 0.5, facing: 1, gazeX: 0, gazeY: 0, activity: null
      },
      message: "She looks up at you.",
      lastAction: { type: null, repeats: 0 }
    };
  }

  var state = callBM("createState", [42], null);
  if (!state || typeof state !== "object" || !state.dog) {
    state = fallbackState();
  }

  var scene = document.getElementById("scene");
  var roomMount = document.getElementById("room");
  var dogMount = document.getElementById("dog");
  var statusLine = document.getElementById("status");
  var stagePill = document.getElementById("stage");
  var tabsNav = document.getElementById("tabs");
  var sheet = document.getElementById("sheet");
  var sheetWrap = sheet.parentElement;
  var overlay = document.getElementById("overlay");
  var overlayLabel = document.getElementById("overlay-label");
  var overlayBar = document.getElementById("overlay-bar");
  var overlayProgress = overlay.querySelector(".progress");
  var toast = document.getElementById("toast");
  var soundToggle = document.getElementById("sound-toggle");
  var returnButton = document.getElementById("return-visit");

  var activeTab = "care";
  var roomDrawn = false;
  var dogDrawn = false;
  var lastToastText = "";
  var toastTimer = null;
  var lastMomentsKey = "";
  var soundOn = false;
  var audioContext = null;
  var rootX = 0.5;
  var rootFacing = 1;
  var rootGait = "idle";
  var dogPlaced = false;
  var glideFrame = null;
  var glideTarget = null;
  var gazeFrame = null;
  var lastGazeX = 0;
  var lastGazeY = 0;
  var sceneWidthCache = 0;
  var sceneHeightCache = 0;
  var dogWidthCache = 0;
  var dogHeightCache = 0;
  var sceneRectCache = null;
  var dogCentreYCache = 0;
  var lastTransform = "";
  var lastFacingAttr = "";
  var lastGaitAttr = "";
  var transitionNoneSet = false;
  var cachedSheetButtons = null;
  var cachedTabButtons = null;
  var cachedPressedButtons = null;
  var busySyncKey = null;
  var lastPausedState = null;
  var lastOverlayKey = null;
  var lastToastTop = null;
  var renderSkippedHidden = false;

  var FOODS = [
    ["kibble", "Kibble"],
    ["chicken", "Chicken"],
    ["cheese", "Cheese"],
    ["carrot", "Carrot"],
    ["cucumber", "Cucumber"],
    ["berry", "Berry"]
  ];

  var ROUTES = [
    ["street", "Street"],
    ["park", "Park"],
    ["trail", "Trail"],
    ["stream", "Stream"]
  ];

  var CUES = [
    ["name", "Name"],
    ["sit", "Sit"],
    ["paw", "Paw"],
    ["spin", "Spin"],
    ["roll", "Roll"],
    ["come", "Come"]
  ];

  var DECOR = [
    ["rug", "Rug"],
    ["blanket", "Blanket"],
    ["toyBox", "Toy box"],
    ["plant", "Plant"],
    ["bowl", "Bowl"],
    ["box", "Box"]
  ];

  var BED_SPOTS = [
    ["window", "By the window"],
    ["rug", "On the rug"],
    ["centre", "In the middle"]
  ];

  var LIKE_LABELS = {
    foods: {
      kibble: "kibble", chicken: "chicken", cheese: "cheese",
      carrot: "carrot", cucumber: "cucumber", berry: "berries"
    },
    zones: {
      head: "head rubs", ear: "ear rubs", side: "side rubs",
      belly: "belly rubs", paw: "paw touches", tail: "tail touches"
    },
    spots: {
      bed: "her bed", rug: "the rug", window: "the window",
      box: "the box", toybox: "the toy box"
    },
    toys: {
      ball: "the ball", rope: "the rope", puzzle: "the puzzle toy", stick: "a good stick"
    }
  };

  function stageKey() {
    var observed = callBM("observe", [state], null);
    if (observed && typeof observed.stage === "string") {
      return observed.stage;
    }
    var stage = callBM("stageFor", [state], null);
    if (typeof stage === "string") {
      return stage;
    }
    var points = state.growth && typeof state.growth.points === "number" ? state.growth.points : 0;
    if (points >= 28) {
      return "adult";
    }
    if (points >= 12) {
      return "young";
    }
    return "puppy";
  }

  function stageLabel() {
    var stage = stageKey();
    if (stage === "adult") {
      return "Adult";
    }
    if (stage === "young") {
      return "Young dog";
    }
    return "Puppy";
  }

  function ensureAudio() {
    if (!audioContext) {
      var AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) {
        return null;
      }
      try {
        audioContext = new AudioCtor();
      } catch (error) {
        return null;
      }
    }
    if (audioContext.state === "suspended") {
      audioContext.resume();
    }
    return audioContext;
  }

  function tone(type, from, to, start, length, peak) {
    var context = ensureAudio();
    if (!context) {
      return;
    }
    var oscillator = context.createOscillator();
    var gain = context.createGain();
    var filter = context.createBiquadFilter();
    var at = context.currentTime + start;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(40, to), at + length);
    filter.type = "bandpass";
    filter.frequency.value = Math.max(300, from * 1.6);
    filter.Q.value = 0.8;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + length + 0.05);
  }

  function noiseBurst(start, length, peak, from, to) {
    var context = ensureAudio();
    if (!context) {
      return;
    }
    var frames = Math.floor(context.sampleRate * length);
    var buffer = context.createBuffer(1, frames, context.sampleRate);
    var data = buffer.getChannelData(0);
    var index;
    for (index = 0; index < frames; index += 1) {
      data[index] = (Math.random() * 2 - 1) * (1 - index / frames);
    }
    var source = context.createBufferSource();
    var filter = context.createBiquadFilter();
    var gain = context.createGain();
    var at = context.currentTime + start;
    source.buffer = buffer;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    source.start(at);
  }

  function playSound(kind) {
    if (!soundOn) {
      return;
    }
    if (kind === "bark") {
      tone("sawtooth", 460, 170, 0, 0.14, 0.16);
      tone("square", 230, 120, 0, 0.12, 0.07);
    } else if (kind === "whine") {
      tone("sine", 680, 940, 0, 0.22, 0.07);
      tone("sine", 940, 620, 0.2, 0.26, 0.06);
    } else if (kind === "sigh") {
      noiseBurst(0, 0.45, 0.1, 900, 300);
      tone("sine", 240, 150, 0, 0.4, 0.03);
    } else if (kind === "squeak") {
      tone("sine", 1350, 1950, 0, 0.1, 0.09);
      tone("sine", 1500, 2100, 0.13, 0.1, 0.08);
    }
  }

  function soundForAction(action) {
    if (!action || typeof action.type !== "string") {
      return null;
    }
    if (action.type === "play") {
      return "squeak";
    }
    if (action.type === "walk" || action.type === "call" || action.type === "returnVisit") {
      return "bark";
    }
    if (action.type === "praise") {
      return "bark";
    }
    if (action.type === "train") {
      var result = state.training && state.training.lastResult;
      if (typeof result === "string" && (result.indexOf("success") >= 0 || result.indexOf("good") >= 0)) {
        return "bark";
      }
      return "sigh";
    }
    if (action.type === "groom" && action.kind === "bath") {
      return "whine";
    }
    if (action.type === "groom" || action.type === "rest" || action.type === "water") {
      return "sigh";
    }
    if (action.type === "feed" || action.type === "treat") {
      return "squeak";
    }
    if (action.type === "pet") {
      return "sigh";
    }
    return null;
  }

  function fallbackMessage(action) {
    if (action.type === "returnVisit") {
      return "She greets you at the door.";
    }
    if (action.type === "pet") {
      return "She leans into your hand.";
    }
    if (action.type === "feed" || action.type === "treat") {
      return "She eats with care.";
    }
    if (action.type === "walk") {
      return "She trots beside you.";
    }
    if (action.type === "play") {
      return "She bounces after the toy.";
    }
    if (action.type === "train" || action.type === "call" || action.type === "praise") {
      return "She watches you, ears up.";
    }
    if (action.type === "groom") {
      return "She stands still for you.";
    }
    if (action.type === "rest") {
      return "She curls up nearby.";
    }
    return "She looks at you.";
  }

  function copySummary(value) {
    if (Array.isArray(value)) {
      return value.map(copySummary);
    }
    if (value && typeof value === "object") {
      var copy = {};
      Object.keys(value).forEach(function (key) {
        var item = value[key];
        if (item === null || typeof item !== "object") {
          copy[key] = item;
        } else if (Array.isArray(item)) {
          copy[key] = item.slice(0, 12).map(copySummary);
        } else {
          copy[key] = copySummary(item);
        }
      });
      return copy;
    }
    return value;
  }

  function snapshotState() {
    var dog = state.dog || {};
    return {
      message: typeof state.message === "string" ? state.message : "",
      stage: stageKey(),
      targetX: spotCentre(),
      rootX: rootX,
      dog: {
        intent: dog.intent || "idle",
        posture: dog.posture || "stand",
        expression: dog.expression || "content",
        spot: dog.spot || "centre",
        x: typeof dog.x === "number" ? dog.x : rootX,
        facing: dog.facing < 0 ? -1 : 1,
        gazeX: typeof dog.gazeX === "number" ? dog.gazeX : 0,
        gazeY: typeof dog.gazeY === "number" ? dog.gazeY : 0,
        activity: copySummary(dog.activity || null),
        performance: copySummary(dog.performance || null)
      },
      room: copySummary(state.room || {}),
      drives: copySummary(state.drives || {}),
      coat: copySummary(state.coat || {}),
      body: copySummary(state.body || {}),
      growth: copySummary(state.growth || {}),
      training: copySummary(state.training || {}),
      inventory: copySummary(state.inventory || {}),
      time: copySummary(state.time || {}),
      trust: typeof state.trust === "number" ? state.trust : null,
      lastAction: copySummary(state.lastAction || null)
    };
  }

  var runningAction = null;
  var queuedAction = null;
  var queuePollTimer = null;
  var lastToastKey = "";
  var lastRunKey = "";
  var lastRunAt = 0;

  function actionKey(action, key) {
    if (typeof key === "string" && key) {
      return key;
    }
    if (!action || typeof action.type !== "string") {
      return "unknown";
    }
    var detail = action.kind || action.cue || action.food || action.route ||
      action.item || action.zone || "";
    return detail ? action.type + "-" + detail : action.type;
  }

  function isRepeatable(action) {
    if (!action) {
      return false;
    }
    if (action.type === "treat" || action.type === "praise" ||
      action.type === "feed" || action.type === "pet") {
      return true;
    }
    if (action.type === "play" && action.kind === "fetch") {
      return true;
    }
    if (action.type === "groom" && action.kind === "brush") {
      return true;
    }
    return false;
  }

  function queuesWhileBusy(action) {
    return isRepeatable(action) ||
      Boolean(action && action.type === "decorate");
  }

  function estimateMs(action) {
    var ms = 2600;
    if (!action) {
      return ms;
    }
    if (action.type === "pet") {
      ms = 2600;
    } else if (action.type === "feed") {
      ms = 3600;
    } else if (action.type === "treat") {
      ms = 2400;
    } else if (action.type === "water") {
      ms = 3000;
    } else if (action.type === "groom") {
      ms = { brush: 4600, bath: 6000, dry: 5000, paws: 4600, nails: 4400 }[action.kind] || 4600;
    } else if (action.type === "call") {
      ms = 3400;
    } else if (action.type === "rest") {
      ms = 5400;
    } else if (action.type === "play") {
      ms = { fetch: 7400, tug: 5400, puzzle: 5400, hide: 7600 }[action.kind] || 5400;
    } else if (action.type === "walk") {
      ms = action.route === "stream" || action.route === "trail" ? 8800 : 7600;
    } else if (action.type === "train") {
      ms = { name: 4200, sit: 3400, paw: 3600, spin: 3600, roll: 4200, come: 4200 }[action.cue] || 3600;
    } else if (action.type === "praise") {
      ms = 2200;
    } else if (action.type === "decorate") {
      ms = 2600;
    } else if (action.type === "returnVisit") {
      ms = 5000;
    }
    if (window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      ms = Math.round(ms * 1.4);
    }
    return ms;
  }

  function performanceId() {
    var perf = state.dog ? state.dog.performance : null;
    return perf && typeof perf === "object" && typeof perf.id !== "undefined"
      ? perf.id : null;
  }

  function freshPerformance(action, previousId) {
    var perf = state.dog ? state.dog.performance : null;
    if (!perf || typeof perf !== "object" || typeof perf.id === "undefined") {
      return null;
    }
    if (previousId !== null && perf.id === previousId) {
      return null;
    }
    if (typeof perf.type === "string" && perf.type !== action.type) {
      return null;
    }
    if (action.type === "play" && typeof perf.kind === "string" &&
      perf.kind !== action.kind) {
      return null;
    }
    return perf;
  }

  function phaseStatus(action) {
    if (action.type === "feed") {
      return "She comes to her bowl.";
    }
    if (action.type === "treat") {
      return "She watches your hand.";
    }
    if (action.type === "water") {
      return "She goes to her water bowl.";
    }
    if (action.type === "groom") {
      return {
        brush: "She stands for the brush.",
        bath: "She stands in the bath.",
        dry: "She stands for the towel.",
        paws: "She offers a paw.",
        nails: "She holds still for you."
      }[action.kind] || "She stands still for you.";
    }
    if (action.type === "play") {
      return {
        fetch: "She watches for the throw.",
        tug: "She takes hold of the rope.",
        puzzle: "She noses at the puzzle toy.",
        hide: "She watches you hide."
      }[action.kind] || "She is ready to play.";
    }
    if (action.type === "walk") {
      return "She heads out with you.";
    }
    if (action.type === "train") {
      return "She watches for the cue.";
    }
    if (action.type === "call") {
      return "She looks up at her name.";
    }
    if (action.type === "rest") {
      return "She circles, looking for a soft place.";
    }
    if (action.type === "praise") {
      return "She looks up at you.";
    }
    if (action.type === "decorate") {
      return "She checks the room.";
    }
    if (action.type === "returnVisit") {
      return "She comes to greet you.";
    }
    return "She is here with you.";
  }

  function fallbackRevealMs(action) {
    if (action.type === "call") {
      return 1400;
    }
    if (action.type === "rest") {
      return 2000;
    }
    if (action.type === "praise") {
      return 500;
    }
    return 0;
  }

  function planCopy(entry, action, perf) {
    var durationMs = perf && typeof perf.durationMs === "number" &&
      isFinite(perf.durationMs) && perf.durationMs > 0 ? perf.durationMs : 0;
    var revealMs = perf && typeof perf.revealAtMs === "number" &&
      isFinite(perf.revealAtMs) && perf.revealAtMs >= 0
      ? perf.revealAtMs : fallbackRevealMs(action);
    if (durationMs > 0) {
      revealMs = Math.min(revealMs, durationMs);
    }
    var timeScale = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1.4 : 1;
    durationMs = Math.round(durationMs * timeScale);
    revealMs = Math.round(revealMs * timeScale);
    entry.perfId = perf ? perf.id : null;
    entry.perfDurationMs = durationMs;
    entry.revealAt = entry.startedAt + revealMs;
    entry.revealed = revealMs <= 0;
    entry.finalMessage = perf && typeof perf.message === "string" && perf.message
      ? perf.message
      : typeof state.message === "string" ? state.message : "";
    entry.copyEvents = [];
    if (perf && Array.isArray(perf.phases)) {
      perf.phases.forEach(function (phase) {
        if (phase && typeof phase.message === "string" && phase.message &&
          typeof phase.atMs === "number" && isFinite(phase.atMs) &&
          phase.atMs > 0 && phase.atMs < revealMs &&
          phase.message !== entry.finalMessage) {
          entry.copyEvents.push({
            at: entry.startedAt + Math.round(phase.atMs * timeScale),
            text: phase.message,
            final: false
          });
        }
      });
    }
    if (!entry.revealed && entry.finalMessage) {
      entry.copyEvents.push({ at: entry.revealAt, text: entry.finalMessage, final: true });
    }
    entry.copyEvents.sort(function (a, b) { return a.at - b.at; });
    var busyMs = estimateMs(action);
    if (durationMs > 0) {
      busyMs = Math.max(durationMs, Math.min(busyMs, durationMs + 1400));
    }
    busyMs = Math.max(busyMs, revealMs + 900);
    return busyMs;
  }

  function processCopyEvents(entry) {
    if (!entry || entry.waiting || !entry.copyEvents) {
      return;
    }
    if (entry.perfId !== null && performanceId() !== entry.perfId) {
      entry.copyEvents = [];
      entry.revealed = true;
      return;
    }
    var now = Date.now();
    while (entry.copyEvents.length && entry.copyEvents[0].at <= now) {
      var event = entry.copyEvents.shift();
      if (event.final) {
        entry.revealed = true;
        renderStatus();
      }
      showToast(event.text, entry.key);
    }
  }

  function tabForKey(key) {
    if (/^(feed|treat|water|groom|call|rest)/.test(key)) {
      return "care";
    }
    if (/^(play|walk)/.test(key)) {
      return "play";
    }
    if (/^(train|praise)/.test(key)) {
      return "train";
    }
    if (/^(bed|decor)/.test(key)) {
      return "room";
    }
    return null;
  }

  function engineBusy() {
    var names = ["animationBusy", "isAnimationBusy", "isBusy"];
    var index;
    for (index = 0; index < names.length; index += 1) {
      if (typeof BM[names[index]] === "function") {
        var value = callBM(names[index], [], null);
        if (typeof value === "boolean") {
          return value;
        }
        if (value && typeof value.busy === "boolean") {
          return value.busy;
        }
      }
    }
    if (typeof BM.getAnimationState === "function") {
      var info = callBM("getAnimationState", [], null);
      if (info && typeof info === "object") {
        if (typeof info.busy === "boolean") {
          return info.busy;
        }
        if (typeof info.isBusy === "boolean") {
          return info.isBusy;
        }
        if (typeof info.actionBusy === "boolean") {
          return info.actionBusy;
        }
        var clip = typeof info.clip === "string" ? info.clip : "";
        var stepClip = typeof info.stepClip === "string" ? info.stepClip : clip;
        var idleClips = ["idleStand", "idleSit", "idleLie", "sleep"];
        if (idleClips.indexOf(clip) >= 0 && idleClips.indexOf(stepClip) >= 0) {
          return false;
        }
      }
    }
    return null;
  }

  function sheetButtons() {
    if (!cachedSheetButtons) {
      cachedSheetButtons = Array.prototype.slice.call(
        sheet.querySelectorAll("button[data-key]"));
    }
    return cachedSheetButtons;
  }

  function tabButtons() {
    if (!cachedTabButtons) {
      cachedTabButtons = Array.prototype.slice.call(
        tabsNav.querySelectorAll("button[data-tab]"));
    }
    return cachedTabButtons;
  }

  function syncButtonBusy(button, busy, queued) {
    var stateKey = (busy ? "b" : "") + (queued ? "q" : "");
    if (button.__busyState === stateKey &&
      (!busy || button.__busyUntil === runningAction.busyUntil)) {
      return;
    }
    button.__busyState = stateKey;
    button.classList.toggle("busy", busy);
    button.classList.toggle("queued", queued);
    if (busy) {
      button.setAttribute("aria-busy", "true");
      button.__busyUntil = runningAction.busyUntil;
      button.style.setProperty("--busy-ms",
        Math.max(240, runningAction.busyUntil - Date.now()) + "ms");
    } else {
      button.__busyUntil = 0;
      button.removeAttribute("aria-busy");
      button.style.removeProperty("--busy-ms");
    }
  }

  function syncBusyUI() {
    var busyKey = runningAction ? runningAction.key : "";
    var queuedKey = queuedAction ? queuedAction.key : "";
    var busyUntil = runningAction ? runningAction.busyUntil : 0;
    var perfKey = runningAction && runningAction.perfId !== null &&
      typeof runningAction.perfId !== "undefined"
      ? String(runningAction.perfId) : "";
    var syncKey = busyKey + "|" + queuedKey + "|" + busyUntil + "|" + perfKey;
    if (syncKey === busySyncKey) {
      return;
    }
    busySyncKey = syncKey;
    sheetButtons().forEach(function (button) {
      var key = button.getAttribute("data-key");
      syncButtonBusy(button, Boolean(runningAction && busyKey === key),
        Boolean(queuedAction && queuedKey === key));
    });
    syncButtonBusy(returnButton, busyKey === "return-visit",
      queuedKey === "return-visit");
    var busyTab = runningAction ? tabForKey(busyKey) : null;
    var queuedTab = queuedAction ? tabForKey(queuedKey) : null;
    tabButtons().forEach(function (button) {
      var tab = button.getAttribute("data-tab");
      var tabState = (tab === busyTab ? "b" : "") +
        (tab === queuedTab && tab !== busyTab ? "q" : "");
      if (button.__tabState === tabState) {
        return;
      }
      button.__tabState = tabState;
      button.classList.toggle("has-busy", tab === busyTab);
      button.classList.toggle("has-queued",
        tab === queuedTab && tab !== busyTab);
    });
    if (runningAction) {
      if (scene.getAttribute("data-busy") !== busyKey) {
        scene.setAttribute("data-busy", busyKey);
      }
      if (perfKey) {
        if (scene.getAttribute("data-performance") !== perfKey) {
          scene.setAttribute("data-performance", perfKey);
        }
      } else if (scene.hasAttribute("data-performance")) {
        scene.removeAttribute("data-performance");
      }
    } else {
      if (scene.hasAttribute("data-busy")) {
        scene.removeAttribute("data-busy");
      }
      if (scene.hasAttribute("data-performance")) {
        scene.removeAttribute("data-performance");
      }
    }
    var paused = Boolean(runningAction);
    if (lastPausedState !== paused) {
      lastPausedState = paused;
      roomMount.classList.toggle("bmr-paused", paused);
    }
  }

  function scheduleQueuePoll() {
    if (queuePollTimer !== null) {
      window.clearTimeout(queuePollTimer);
    }
    queuePollTimer = window.setTimeout(pollRunning, 200);
  }

  function pollRunning() {
    queuePollTimer = null;
    if (!runningAction || runningAction.waiting) {
      return;
    }
    processCopyEvents(runningAction);
    var now = Date.now();
    var elapsed = now - runningAction.startedAt;
    var busy = engineBusy();
    if (now >= runningAction.hardUntil) {
      finishRunning();
      return;
    }
    if (busy === false && elapsed >= runningAction.minMs &&
      now >= runningAction.revealAt) {
      finishRunning();
      return;
    }
    if (now >= runningAction.busyUntil && busy !== true) {
      finishRunning();
      return;
    }
    scheduleQueuePoll();
  }

  function finishRunning() {
    if (queuePollTimer !== null) {
      window.clearTimeout(queuePollTimer);
      queuePollTimer = null;
    }
    runningAction = null;
    var next = queuedAction;
    queuedAction = null;
    if (next && next.fromStroke && Date.now() - next.touchedAt > 1000) {
      next = null;
    }
    if (next) {
      next.waiting = true;
      next.busyUntil = Date.now() + 140 + estimateMs(next.action);
      runningAction = next;
      syncBusyUI();
      window.setTimeout(function () {
        if (runningAction === next && next.waiting) {
          runAction(next);
        }
      }, 140);
      return;
    }
    syncBusyUI();
    renderAll(false);
  }

  function runAction(entry) {
    var action = entry.action;
    if (action.type === "decorate" && action.toggle) {
      action = {
        type: "decorate",
        item: action.item,
        value: !(state.room && state.room[action.item])
      };
      entry.action = action;
    }
    var now = Date.now();
    entry.waiting = false;
    entry.startedAt = now;
    entry.busyUntil = now + estimateMs(action);
    entry.revealAt = now;
    entry.revealed = true;
    entry.perfId = null;
    entry.copyEvents = [];
    runningAction = entry;
    lastRunKey = entry.key;
    lastRunAt = now;
    var previousPerfId = performanceId();
    var beforeState = snapshotState();
    var result = callBM("dispatch", [state, action], null);
    if (result && typeof result === "object" && result.dog) {
      state = result;
    } else if (typeof BM.dispatch !== "function") {
      state.message = fallbackMessage(action);
    }
    entry.message = typeof state.message === "string" ? state.message : "";
    var perf = freshPerformance(action, previousPerfId);
    var busyMs = planCopy(entry, action, perf);
    entry.busyUntil = now + busyMs;
    entry.minMs = Math.min(1100, Math.max(650, busyMs * 0.3));
    entry.hardUntil = Math.min(now + 14000, entry.busyUntil + 3200);
    var sound = soundForAction(action);
    if (sound) {
      playSound(sound);
    }
    renderAll(false, entry.key);
    var animated = null;
    if (typeof BM.animateForAction === "function") {
      animated = callBM("animateForAction", [action, state, beforeState], null);
    }
    if (animated === false || typeof BM.animateForAction !== "function") {
      entry.busyUntil = Math.max(entry.revealAt + 500,
        Math.min(entry.busyUntil, Date.now() + 900));
      entry.minMs = Math.min(entry.minMs, 500);
      entry.hardUntil = entry.busyUntil + 600;
    }
    syncBusyUI();
    scheduleQueuePoll();
  }

  function doAction(action, key, fromStroke) {
    if (!action || typeof action.type !== "string") {
      return;
    }
    var entry = {
      key: actionKey(action, key),
      action: action,
      fromStroke: Boolean(fromStroke),
      touchedAt: Date.now(),
      waiting: false,
      startedAt: 0,
      busyUntil: 0,
      minMs: 0,
      hardUntil: 0,
      message: "",
      perfId: null,
      perfDurationMs: 0,
      revealAt: 0,
      revealed: true,
      finalMessage: "",
      copyEvents: []
    };
    if (!runningAction) {
      if (entry.key === lastRunKey && Date.now() - lastRunAt < 320) {
        return;
      }
      runAction(entry);
      return;
    }
    if (queuedAction && queuedAction.key === entry.key) {
      queuedAction.action = entry.action;
      queuedAction.fromStroke = entry.fromStroke;
      queuedAction.touchedAt = entry.touchedAt;
      return;
    }
    if (runningAction.key === entry.key && !queuesWhileBusy(action)) {
      return;
    }
    queuedAction = entry;
    syncBusyUI();
  }

  var SPOT_X = {
    door: 0.35, window: 0.65, rug: 0.48, centre: 0.5,
    box: 0.6, toybox: 0.63, bowl: 0.65
  };

  function spotCentre() {
    var spot = state.dog ? state.dog.spot : null;
    if (spot === "bed") {
      var bedSpot = state.room ? state.room.bedSpot : null;
      if (bedSpot === "window") {
        return 0.63;
      }
      if (bedSpot === "rug") {
        return 0.48;
      }
      if (bedSpot === "centre") {
        return 0.5;
      }
      return 0.38;
    }
    if (spot && SPOT_X[spot] !== undefined) {
      return SPOT_X[spot];
    }
    var x = state.dog ? clampNumber(state.dog.x, 0, 1) : 0.5;
    return clampNumber(x, 0.35, 0.65);
  }

  function measureScene() {
    sceneWidthCache = scene.clientWidth || sceneWidthCache || 360;
    sceneHeightCache = scene.clientHeight || sceneHeightCache || 300;
    dogWidthCache = dogMount.offsetWidth || dogWidthCache || 240;
    dogHeightCache = dogMount.offsetHeight || dogHeightCache || 192;
  }

  function rootBounds() {
    if (!sceneWidthCache || !dogWidthCache) {
      measureScene();
    }
    var unitW = Math.min(dogWidthCache, dogHeightCache * 1.25);
    var stage = stageKey();
    var stageScale = stage === "adult" ? 1 : stage === "young" ? 0.9 : 0.78;
    var halfVisible = unitW * 0.46 * stageScale * 1.08 + 8;
    var margin = 4;
    var lo = (halfVisible + margin) / sceneWidthCache;
    var hi = 1 - lo;
    if (hi < lo) {
      lo = 0.5;
      hi = 0.5;
    }
    return [lo, hi];
  }

  function syncRootBounds() {
    var bounds = rootBounds();
    if (typeof BM.setRootBounds === "function") {
      callBM("setRootBounds", bounds, null);
    }
    return bounds;
  }

  function applyRoot(normalizedX, facing, gait) {
    if (typeof normalizedX === "number" && isFinite(normalizedX)) {
      rootX = clampNumber(normalizedX, 0, 1);
    }
    if (facing === -1 || facing === 1) {
      rootFacing = facing;
    } else if (typeof facing === "number" && facing !== 0) {
      rootFacing = facing < 0 ? -1 : 1;
    }
    if (typeof gait === "string" && gait) {
      rootGait = gait;
    }
    var bounds = rootBounds();
    rootX = clampNumber(rootX, bounds[0], bounds[1]);
    var sceneWidth = sceneWidthCache;
    var dogWidth = dogWidthCache;
    var left = rootX * sceneWidth - dogWidth / 2;
    if (!transitionNoneSet) {
      transitionNoneSet = true;
      dogMount.style.transition = "none";
    }
    var transform = "translate3d(" + left.toFixed(2) + "px, 0, 0)";
    if (transform !== lastTransform) {
      lastTransform = transform;
      dogMount.style.transform = transform;
    }
    var facingAttr = String(rootFacing);
    if (facingAttr !== lastFacingAttr) {
      lastFacingAttr = facingAttr;
      dogMount.setAttribute("data-facing", facingAttr);
    }
    if (rootGait !== lastGaitAttr) {
      lastGaitAttr = rootGait;
      dogMount.setAttribute("data-gait", rootGait);
      scene.setAttribute("data-gait", rootGait);
    }
    dogPlaced = true;
  }

  function cancelGlide() {
    if (glideFrame !== null && window.cancelAnimationFrame) {
      window.cancelAnimationFrame(glideFrame);
    }
    glideFrame = null;
    glideTarget = null;
  }

  function rootHandler(normalizedX, facing, gait) {
    cancelGlide();
    applyRoot(normalizedX, facing, gait);
  }

  function placeDog(normalizedX) {
    var target = typeof normalizedX === "number" && isFinite(normalizedX)
      ? normalizedX
      : dogPlaced ? rootX : spotCentre();
    var facing = state.dog && state.dog.facing < 0 ? -1 : 1;
    applyRoot(target, facing, rootGait);
  }

  function glideDogTo(target) {
    var bounds = rootBounds();
    target = clampNumber(target, bounds[0], bounds[1]);
    if (glideTarget !== null && Math.abs(glideTarget - target) < 0.001) {
      return;
    }
    cancelGlide();
    var reduced = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !window.requestAnimationFrame) {
      applyRoot(target, target < rootX ? -1 : 1, "idle");
      return;
    }
    var startX = rootX;
    var distance = Math.abs(target - startX);
    var duration = Math.round(420 + distance * 1800);
    var startTime = null;
    var facing = target < startX ? -1 : 1;
    glideTarget = target;
    function step(now) {
      if (startTime === null) {
        startTime = now;
      }
      var progress = clampNumber((now - startTime) / duration, 0, 1);
      var eased = progress < 0.5
        ? 2 * progress * progress
        : 1 - Math.pow(-2 * progress + 2, 2) / 2;
      applyRoot(startX + (target - startX) * eased, facing,
        progress >= 1 ? "idle" : "walk");
      if (progress < 1) {
        glideFrame = window.requestAnimationFrame(step);
      } else {
        glideFrame = null;
        glideTarget = null;
      }
    }
    glideFrame = window.requestAnimationFrame(step);
  }

  function registerRootHandler() {
    if (typeof BM.setRootHandler === "function") {
      callBM("setRootHandler", [rootHandler], null);
    }
  }

  function drawRoom() {
    if (!roomDrawn) {
      callBM("renderRoom", [roomMount, state], null);
      roomDrawn = true;
    } else if (typeof BM.updateRoom === "function") {
      callBM("updateRoom", [roomMount, state], null);
    } else {
      callBM("renderRoom", [roomMount, state], null);
    }
  }

  function drawDog() {
    if (!dogDrawn) {
      callBM("renderDog", [dogMount, state], null);
      dogDrawn = true;
    } else if (typeof BM.updateDog === "function") {
      callBM("updateDog", [dogMount, state], null);
    } else {
      callBM("renderDog", [dogMount, state], null);
    }
    syncRootBounds();
    if (!dogPlaced) {
      placeDog(spotCentre());
    } else if (typeof BM.animateForAction !== "function" &&
      typeof BM.setRootHandler !== "function") {
      var target = spotCentre();
      if (Math.abs(target - rootX) > 0.015) {
        glideDogTo(target);
      }
    }
  }

  function renderStatus() {
    var status = "";
    if (runningAction && !runningAction.waiting && !runningAction.revealed) {
      status = phaseStatus(runningAction.action);
    }
    if (!status) {
      var observed = callBM("observe", [state], null);
      if (observed && typeof observed.status === "string" && observed.status) {
        status = observed.status;
      } else if (typeof state.message === "string" && state.message) {
        status = state.message;
      } else {
        status = "She is here.";
      }
    }
    if (statusLine.textContent !== status) {
      statusLine.textContent = status;
    }
    var label = stageLabel();
    if (stagePill.textContent !== label) {
      stagePill.textContent = label;
    }
  }

  function syncToastPosition() {
    var top = overlay.hidden ? "" : 12 + overlay.offsetHeight + 8 + "px";
    if (top !== lastToastTop) {
      lastToastTop = top;
      toast.style.top = top;
    }
  }

  function syncSheetFade() {
    var canScroll = sheet.scrollHeight - sheet.clientHeight > 4;
    var atBottom = sheet.scrollTop + sheet.clientHeight >= sheet.scrollHeight - 4;
    sheetWrap.classList.toggle("can-scroll", canScroll && !atBottom);
  }

  function showToast(message, sourceKey) {
    if (!message) {
      toast.classList.remove("show");
      lastToastText = "";
      lastToastKey = "";
      return;
    }
    if (message !== lastToastText || !toast.classList.contains("show")) {
      var sameSource = Boolean(sourceKey) && sourceKey === lastToastKey &&
        toast.classList.contains("show");
      toast.textContent = message;
      lastToastText = message;
      lastToastKey = sourceKey || "";
      toast.classList.remove("pop");
      if (!sameSource) {
        void toast.offsetWidth;
        toast.classList.add("pop");
      }
      toast.classList.add("show");
      if (toastTimer) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(function () {
        toast.classList.remove("show");
      }, 3600);
    }
    syncToastPosition();
  }

  function renderToast(sourceKey) {
    if (runningAction && !runningAction.waiting && !runningAction.revealed) {
      toast.classList.remove("show");
      toast.classList.remove("pop");
      if (toastTimer) window.clearTimeout(toastTimer);
      toastTimer = null;
      lastToastText = "";
      lastToastKey = "";
      syncToastPosition();
      return;
    }
    var message = runningAction && !runningAction.waiting &&
      runningAction.finalMessage
      ? runningAction.finalMessage
      : typeof state.message === "string" ? state.message : "";
    showToast(message, sourceKey);
  }

  function renderOverlay() {
    var activity = state.dog ? state.dog.activity : null;
    if (!activity || typeof activity !== "object") {
      if (lastOverlayKey === "none") {
        return;
      }
      lastOverlayKey = "none";
      overlay.hidden = true;
      scene.classList.remove("out");
      scene.removeAttribute("data-route");
      syncToastPosition();
      return;
    }
    var route = ["street", "park", "trail", "stream"].indexOf(activity.route) >= 0
      ? activity.route : "street";
    var label = typeof activity.label === "string" && activity.label ? activity.label : "Out together";
    var step = typeof activity.step === "number" ? activity.step : 0;
    var total = typeof activity.total === "number" && activity.total > 0 ? activity.total : 1;
    var percent = Math.round(clampNumber(step / total, 0, 1) * 100);
    var overlayKey = route + "|" + label + "|" + percent;
    if (overlayKey === lastOverlayKey) {
      return;
    }
    lastOverlayKey = overlayKey;
    scene.classList.add("out");
    if (scene.getAttribute("data-route") !== route) {
      scene.setAttribute("data-route", route);
    }
    overlay.hidden = false;
    if (overlayLabel.textContent !== label) {
      overlayLabel.textContent = label;
    }
    overlayBar.style.transform = "scaleX(" + percent / 100 + ")";
    overlayProgress.setAttribute("aria-valuenow", String(percent));
    syncToastPosition();
  }

  function makeButton(key, label, ariaLabel, handler, pressed, wide) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = wide ? "action-button wide" : "action-button";
    button.textContent = label;
    button.setAttribute("aria-label", ariaLabel);
    button.setAttribute("data-key", key);
    if (pressed !== null && pressed !== undefined) {
      button.setAttribute("aria-pressed", pressed ? "true" : "false");
    }
    button.addEventListener("click", handler);
    return button;
  }

  function makeGroup(title, buttons) {
    var group = document.createElement("section");
    group.className = "group";
    var heading = document.createElement("h2");
    heading.textContent = title;
    group.appendChild(heading);
    var grid = document.createElement("div");
    grid.className = "button-grid";
    buttons.forEach(function (button) {
      grid.appendChild(button);
    });
    group.appendChild(grid);
    return group;
  }

  function actionButton(key, label, ariaLabel, action, pressed) {
    return makeButton(key, label, ariaLabel, function () {
      doAction(action, key);
    }, pressed, false);
  }

  function buildCare() {
    var fragment = document.createDocumentFragment();
    var foodButtons = FOODS.map(function (food) {
      return actionButton("feed-" + food[0], food[1], "Feed " + food[1].toLowerCase(), {
        type: "feed", food: food[0]
      });
    });
    fragment.appendChild(makeGroup("Food", foodButtons));
    var careButtons = [
      actionButton("treat", "Treat", "Give a treat", { type: "treat" }),
      actionButton("water", "Water", "Offer water", { type: "water" }),
      actionButton("groom-brush", "Brush", "Brush her coat", { type: "groom", kind: "brush" }),
      actionButton("groom-bath", "Bath", "Give her a bath", { type: "groom", kind: "bath" }),
      actionButton("groom-dry", "Dry", "Dry her coat", { type: "groom", kind: "dry" }),
      actionButton("groom-paws", "Paw wipe", "Wipe her paws", { type: "groom", kind: "paws" }),
      actionButton("groom-nails", "Nail trim", "Trim her nails", { type: "groom", kind: "nails" })
    ];
    fragment.appendChild(makeGroup("Care", careButtons));
    var togetherButtons = [
      actionButton("call", "Call her", "Call her name", { type: "call" }),
      actionButton("rest", "Rest", "Invite her to rest", { type: "rest" })
    ];
    fragment.appendChild(makeGroup("Together", togetherButtons));
    return fragment;
  }

  function buildPlay() {
    var fragment = document.createDocumentFragment();
    var playButtons = [
      actionButton("play-fetch", "Fetch", "Play fetch", { type: "play", kind: "fetch" }),
      actionButton("play-tug", "Tug", "Play tug", { type: "play", kind: "tug" }),
      actionButton("play-puzzle", "Puzzle", "Give her a puzzle toy", { type: "play", kind: "puzzle" }),
      actionButton("play-hide", "Hide and seek", "Play hide and seek", { type: "play", kind: "hide" })
    ];
    fragment.appendChild(makeGroup("Play", playButtons));
    var walkButtons = ROUTES.map(function (route) {
      return actionButton("walk-" + route[0], route[1], "Go for a " + route[1].toLowerCase() + " walk", {
        type: "walk", route: route[0]
      });
    });
    fragment.appendChild(makeGroup("Go for a walk", walkButtons));
    return fragment;
  }

  function buildTrain() {
    var fragment = document.createDocumentFragment();
    var cueButtons = CUES.map(function (cue) {
      return actionButton("train-" + cue[0], cue[1], "Train " + cue[1].toLowerCase(), {
        type: "train", cue: cue[0]
      });
    });
    fragment.appendChild(makeGroup("Cues", cueButtons));
    var praiseGroup = document.createElement("section");
    praiseGroup.className = "group";
    praiseGroup.appendChild(makeButton("praise", "Praise her", "Praise her", function () {
      doAction({ type: "praise" }, "praise");
    }, null, true));
    fragment.appendChild(praiseGroup);
    return fragment;
  }

  function buildRoom() {
    var fragment = document.createDocumentFragment();
    var room = state.room || {};
    var bedButtons = BED_SPOTS.map(function (spot) {
      return actionButton("bed-" + spot[0], spot[1], "Put her bed " + spot[1].toLowerCase(), {
        type: "decorate", item: "bedSpot", value: spot[0]
      }, room.bedSpot === spot[0]);
    });
    fragment.appendChild(makeGroup("Bed", bedButtons));
    var decorButtons = DECOR.map(function (item) {
      var pressed = Boolean(room[item[0]]);
      return makeButton("decor-" + item[0], item[1], "Toggle " + item[1].toLowerCase(), function () {
        doAction({ type: "decorate", item: item[0], toggle: true }, "decor-" + item[0]);
      }, pressed, false);
    });
    fragment.appendChild(makeGroup("Room things", decorButtons));
    return fragment;
  }

  function textList(items, emptyText) {
    if (!items.length) {
      var empty = document.createElement("p");
      empty.className = "empty-line";
      empty.textContent = emptyText;
      return empty;
    }
    var list = document.createElement("ul");
    list.className = "plain-list";
    items.forEach(function (item) {
      var row = document.createElement("li");
      row.textContent = item;
      list.appendChild(row);
    });
    return list;
  }

  function learnedLikes() {
    var likes = [];
    var preferences = state.preferences || {};
    Object.keys(LIKE_LABELS).forEach(function (groupName) {
      var group = preferences[groupName] || {};
      Object.keys(LIKE_LABELS[groupName]).forEach(function (key) {
        var value = typeof group[key] === "number" ? group[key] : 0;
        var label = LIKE_LABELS[groupName][key];
        if (value >= 0.3) {
          likes.push("Likes " + label + ".");
        } else if (value <= -0.3) {
          likes.push("Not keen on " + label + ".");
        }
      });
    });
    return likes.slice(0, 12);
  }

  function momentTexts() {
    var moments = state.memory && Array.isArray(state.memory.moments) ? state.memory.moments : [];
    return moments.map(function (moment) {
      if (typeof moment === "string") {
        return moment;
      }
      if (moment && typeof moment.text === "string") {
        return moment.text;
      }
      return "";
    }).filter(function (text) {
      return text.length > 0;
    }).slice(-12).reverse();
  }

  function souvenirTexts() {
    var souvenirs = state.inventory && Array.isArray(state.inventory.souvenirs)
      ? state.inventory.souvenirs : [];
    return souvenirs.map(function (item) {
      if (typeof item === "string") {
        return item;
      }
      if (item && typeof item.label === "string") {
        return item.label;
      }
      if (item && typeof item.name === "string") {
        return item.name;
      }
      if (item && typeof item.text === "string") {
        return item.text;
      }
      return "";
    }).filter(function (text) {
      return text.length > 0;
    });
  }

  function buildMoments() {
    var fragment = document.createDocumentFragment();
    var stage = stageLabel();
    var stageLine = document.createElement("p");
    stageLine.className = "stage-line";
    if (stage === "Adult") {
      stageLine.textContent = "She is an adult dog now.";
    } else if (stage === "Young dog") {
      stageLine.textContent = "She is a young dog, still growing.";
    } else {
      stageLine.textContent = "She is a puppy, small and new.";
    }
    fragment.appendChild(stageLine);

    var momentsGroup = document.createElement("section");
    momentsGroup.className = "group";
    var momentsHeading = document.createElement("h2");
    momentsHeading.textContent = "Moments";
    momentsGroup.appendChild(momentsHeading);
    momentsGroup.appendChild(textList(momentTexts(), "No moments yet. Spend some time together."));
    fragment.appendChild(momentsGroup);

    var likesGroup = document.createElement("section");
    likesGroup.className = "group";
    var likesHeading = document.createElement("h2");
    likesHeading.textContent = "Learned likes";
    likesGroup.appendChild(likesHeading);
    likesGroup.appendChild(textList(learnedLikes(), "Still learning what she likes."));
    fragment.appendChild(likesGroup);

    var souvenirsGroup = document.createElement("section");
    souvenirsGroup.className = "group";
    var souvenirsHeading = document.createElement("h2");
    souvenirsHeading.textContent = "Souvenirs";
    souvenirsGroup.appendChild(souvenirsHeading);
    souvenirsGroup.appendChild(textList(souvenirTexts(), "Nothing kept yet."));
    fragment.appendChild(souvenirsGroup);
    return fragment;
  }

  function momentsKey() {
    return [
      stageLabel(),
      momentTexts().join("|"),
      learnedLikes().join("|"),
      souvenirTexts().join("|")
    ].join("~");
  }

  function renderSheet() {
    var focusedKey = null;
    var active = document.activeElement;
    if (active && sheet.contains(active) && active.getAttribute) {
      focusedKey = active.getAttribute("data-key");
    }
    sheet.innerHTML = "";
    cachedSheetButtons = null;
    cachedPressedButtons = null;
    busySyncKey = null;
    if (activeTab === "play") {
      sheet.appendChild(buildPlay());
    } else if (activeTab === "train") {
      sheet.appendChild(buildTrain());
    } else if (activeTab === "room") {
      sheet.appendChild(buildRoom());
    } else if (activeTab === "moments") {
      sheet.appendChild(buildMoments());
      lastMomentsKey = momentsKey();
    } else {
      sheet.appendChild(buildCare());
    }
    sheet.setAttribute("aria-labelledby", "tab-" + activeTab);
    if (focusedKey) {
      var next = sheet.querySelector('[data-key="' + focusedKey + '"]');
      if (next) {
        next.focus();
      }
    }
    syncSheetFade();
    syncBusyUI();
  }

  function syncPressed() {
    if (!cachedPressedButtons) {
      cachedPressedButtons = {};
      DECOR.forEach(function (item) {
        cachedPressedButtons["decor-" + item[0]] =
          sheet.querySelector('[data-key="decor-' + item[0] + '"]');
      });
      BED_SPOTS.forEach(function (spot) {
        cachedPressedButtons["bed-" + spot[0]] =
          sheet.querySelector('[data-key="bed-' + spot[0] + '"]');
      });
    }
    var room = state.room || {};
    DECOR.forEach(function (item) {
      var button = cachedPressedButtons["decor-" + item[0]];
      var pressed = room[item[0]] ? "true" : "false";
      if (button && button.getAttribute("aria-pressed") !== pressed) {
        button.setAttribute("aria-pressed", pressed);
      }
    });
    BED_SPOTS.forEach(function (spot) {
      var button = cachedPressedButtons["bed-" + spot[0]];
      var pressed = room.bedSpot === spot[0] ? "true" : "false";
      if (button && button.getAttribute("aria-pressed") !== pressed) {
        button.setAttribute("aria-pressed", pressed);
      }
    });
  }

  function renderAll(rebuildSheet, actionKeyForToast) {
    if (runningAction && !actionKeyForToast) {
      renderOverlay();
      syncPressed();
      return;
    }
    drawRoom();
    drawDog();
    renderStatus();
    renderToast(actionKeyForToast);
    renderOverlay();
    if (rebuildSheet) {
      renderSheet();
    } else {
      syncPressed();
      if (activeTab === "moments" && momentsKey() !== lastMomentsKey) {
        renderSheet();
      }
    }
    syncBusyUI();
  }

  function selectTab(tabName, moveFocus) {
    activeTab = tabName;
    tabButtons().forEach(function (button) {
      var selected = button.getAttribute("data-tab") === tabName;
      button.setAttribute("aria-selected", selected ? "true" : "false");
      if (selected && moveFocus) {
        button.focus();
      }
    });
    renderSheet();
    sheet.scrollTop = 0;
    syncSheetFade();
  }

  tabsNav.addEventListener("click", function (event) {
    var button = event.target.closest ? event.target.closest("button[data-tab]") : null;
    if (button) {
      selectTab(button.getAttribute("data-tab"), false);
    }
  });

  tabsNav.addEventListener("keydown", function (event) {
    var order = ["care", "play", "train", "room", "moments"];
    var index = order.indexOf(activeTab);
    if (event.key === "ArrowRight") {
      event.preventDefault();
      selectTab(order[(index + 1) % order.length], true);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      selectTab(order[(index + order.length - 1) % order.length], true);
    }
  });

  returnButton.addEventListener("click", function () {
    doAction({ type: "returnVisit" }, "return-visit");
  });

  soundToggle.addEventListener("click", function () {
    soundOn = !soundOn;
    soundToggle.setAttribute("aria-pressed", soundOn ? "true" : "false");
    soundToggle.setAttribute("aria-label", soundOn ? "Turn sound off" : "Turn sound on");
    soundToggle.textContent = soundOn ? "Sound on" : "Sound off";
    if (soundOn) {
      ensureAudio();
      playSound("squeak");
    }
  });

  function zoneFor(clientX, clientY, cachedRect) {
    var rect = cachedRect || dogMount.getBoundingClientRect();
    var relX = rect.width ? (clientX - rect.left) / rect.width : 0.5;
    var relY = rect.height ? (clientY - rect.top) / rect.height : 0.5;
    var facing = state.dog && state.dog.facing < 0 ? -1 : 1;
    var headX = facing > 0 ? relX : 1 - relX;
    if (relY > 0.8 && (headX > 0.62 || headX < 0.3)) {
      return "paw";
    }
    if (headX < 0.12) {
      return "tail";
    }
    if (headX > 0.78 && relY < 0.55) {
      return "head";
    }
    if (headX > 0.6 && relY < 0.4) {
      return "ear";
    }
    if (relY > 0.62 && headX > 0.3 && headX < 0.78) {
      return "belly";
    }
    return "side";
  }

  var petting = null;

  function petAt(clientX, clientY, speed, direction, rect) {
    doAction({
      type: "pet",
      zone: zoneFor(clientX, clientY, rect),
      speed: speed,
      direction: direction
    }, "pet", true);
  }

  dogMount.addEventListener("pointerdown", function (event) {
    event.preventDefault();
    petting = {
      id: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
      lastTime: event.timeStamp,
      anchorX: event.clientX,
      anchorY: event.clientY,
      rect: dogMount.getBoundingClientRect(),
      rectAt: event.timeStamp
    };
    sceneRectCache = null;
    if (dogMount.setPointerCapture) {
      try {
        dogMount.setPointerCapture(event.pointerId);
      } catch (error) {
        petting = petting;
      }
    }
    petAt(event.clientX, event.clientY, "slow", "still", petting.rect);
  });

  dogMount.addEventListener("pointermove", function (event) {
    if (!petting || event.pointerId !== petting.id) {
      return;
    }
    var dx = event.clientX - petting.lastX;
    var dy = event.clientY - petting.lastY;
    var dt = Math.max(1, event.timeStamp - petting.lastTime);
    var distance = Math.sqrt(dx * dx + dy * dy);
    var anchorDistance = Math.sqrt(
      Math.pow(event.clientX - petting.anchorX, 2) +
      Math.pow(event.clientY - petting.anchorY, 2)
    );
    petting.lastX = event.clientX;
    petting.lastY = event.clientY;
    petting.lastTime = event.timeStamp;
    if (anchorDistance < 30) {
      return;
    }
    var pace = distance / dt;
    var speed = pace < 0.25 ? "slow" : pace < 0.85 ? "medium" : "fast";
    var facing = state.dog && state.dog.facing < 0 ? -1 : 1;
    var direction = "still";
    if (Math.abs(dx) > 2) {
      direction = dx * facing < 0 ? "with" : "against";
    }
    petting.anchorX = event.clientX;
    petting.anchorY = event.clientY;
    if (event.timeStamp - petting.rectAt > 600) {
      petting.rect = dogMount.getBoundingClientRect();
      petting.rectAt = event.timeStamp;
    }
    petAt(event.clientX, event.clientY, speed, direction, petting.rect);
  });

  function endPet(event) {
    if (petting && event.pointerId === petting.id) {
      petting = null;
    }
  }

  dogMount.addEventListener("pointerup", endPet);
  dogMount.addEventListener("pointercancel", endPet);

  dogMount.addEventListener("keydown", function (event) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      doAction({ type: "pet", zone: "side", speed: "slow", direction: "still" }, "pet");
    }
  });

  function flushGaze() {
    gazeFrame = null;
    if (runningAction) {
      return;
    }
    if (dogDrawn && typeof BM.updateDog === "function") {
      callBM("updateDog", [dogMount, state], null);
    }
  }

  function queueGaze(gazeX, gazeY) {
    if (!state.dog) {
      return;
    }
    var nextX = clampNumber(gazeX, -1, 1);
    var nextY = clampNumber(gazeY, -1, 1);
    state.dog.gazeX = nextX;
    state.dog.gazeY = nextY;
    if (Math.abs(nextX - lastGazeX) < 0.02 &&
      Math.abs(nextY - lastGazeY) < 0.02) {
      return;
    }
    lastGazeX = nextX;
    lastGazeY = nextY;
    if (gazeFrame === null && window.requestAnimationFrame) {
      gazeFrame = window.requestAnimationFrame(flushGaze);
    } else if (gazeFrame === null) {
      flushGaze();
    }
  }

  function refreshSceneRect() {
    sceneRectCache = scene.getBoundingClientRect();
    sceneWidthCache = sceneRectCache.width || scene.clientWidth ||
      sceneWidthCache || 360;
    sceneHeightCache = sceneRectCache.height || scene.clientHeight ||
      sceneHeightCache || 300;
    dogWidthCache = dogMount.offsetWidth || dogWidthCache || 240;
    dogHeightCache = dogMount.offsetHeight || dogHeightCache || 192;
    dogCentreYCache = sceneRectCache.top + dogMount.offsetTop +
      dogHeightCache / 2;
  }

  scene.addEventListener("pointermove", function (event) {
    if (!state.dog) {
      return;
    }
    refreshSceneRect();
    var centreX = sceneRectCache.left + rootX * sceneWidthCache;
    var gazeX = sceneRectCache.width
      ? (event.clientX - centreX) / (sceneRectCache.width / 2) : 0;
    var gazeY = sceneRectCache.height
      ? (event.clientY - dogCentreYCache) / (sceneRectCache.height / 2) : 0;
    queueGaze(gazeX, gazeY);
  });

  scene.addEventListener("pointerleave", function () {
    queueGaze(0, 0);
  });

  sheet.addEventListener("scroll", syncSheetFade, { passive: true });

  function onViewportChange() {
    measureScene();
    sceneRectCache = null;
    lastOverlayKey = null;
    syncRootBounds();
    placeDog(rootX);
    syncToastPosition();
    syncSheetFade();
  }

  window.addEventListener("resize", onViewportChange);
  window.addEventListener("orientationchange", onViewportChange);
  if (window.visualViewport &&
      window.visualViewport.addEventListener) {
    window.visualViewport.addEventListener("resize", onViewportChange);
  }

  window.addEventListener("scroll", function () {
    sceneRectCache = null;
  }, { passive: true });

  if (typeof ResizeObserver !== "undefined") {
    var sizeObserver = new ResizeObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.target === scene) {
          sceneWidthCache = entry.contentRect.width || sceneWidthCache;
          sceneHeightCache = entry.contentRect.height || sceneHeightCache;
        } else if (entry.target === dogMount) {
          dogWidthCache = entry.contentRect.width || dogWidthCache;
          dogHeightCache = entry.contentRect.height || dogHeightCache;
        }
      });
      sceneRectCache = null;
      syncRootBounds();
      if (dogPlaced) {
        placeDog(rootX);
      }
    });
    sizeObserver.observe(scene);
    sizeObserver.observe(dogMount);
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      return;
    }
    sceneRectCache = null;
    if (renderSkippedHidden) {
      renderSkippedHidden = false;
      renderAll(false);
    }
  });

  registerRootHandler();
  measureScene();
  syncRootBounds();
  renderAll(true);
  measureScene();
  syncRootBounds();
  placeDog(rootX);

  window.setInterval(function () {
    var result = callBM("tick", [state, 1], null);
    if (result && typeof result === "object" && result.dog) {
      state = result;
    }
    if (document.hidden) {
      renderSkippedHidden = true;
      return;
    }
    renderAll(false);
  }, 1000);
})();
