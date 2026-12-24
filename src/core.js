(function () {
  "use strict";
  var BM = (typeof window !== "undefined" && window.BM) || {};
  var ZONES = ["head", "ear", "side", "belly", "paw", "tail"];
  var EXPRESSIONS = ["content", "sleepy", "hungry", "playful", "nervous", "curious", "annoyed", "proud", "tired", "muddy"];
  var FOODS = {
    kibble: { fill: 0.48, condition: 0.012, thirst: 0.06 },
    chicken: { fill: 0.36, condition: 0.016, thirst: 0.01 },
    cheese: { fill: 0.18, condition: 0.032, thirst: 0.03 },
    carrot: { fill: 0.13, condition: -0.005, thirst: -0.02 },
    cucumber: { fill: 0.09, condition: -0.005, thirst: -0.06 },
    berry: { fill: 0.11, condition: 0.002, thirst: -0.02 }
  };
  var SPOT_X = { door: 0.08, window: 0.22, bed: 0.3, rug: 0.5, centre: 0.5, box: 0.66, toybox: 0.78, bowl: 0.9 };
  var DECOR_SPOT = { bedSpot: "bed", rug: "rug", blanket: "bed", toyBox: "toybox", plant: "window", bowl: "bowl", box: "box" };
  var DECOR_LABEL = { bedSpot: "bed", rug: "rug", blanket: "blanket", toyBox: "toy box", plant: "plant", bowl: "bowl", box: "box" };

  function clamp(value, min, max) {
    var n = Number(value);
    if (!isFinite(n)) n = min;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }
  BM.clamp = clamp;

  function hashSeed(seed) {
    var x = 2166136261;
    if (typeof seed === "number" && isFinite(seed)) {
      x = Math.floor(Math.abs(seed)) >>> 0;
      if (x === 0) x = 2654435769;
    } else {
      var text = String(seed);
      for (var i = 0; i < text.length; i++) {
        x ^= text.charCodeAt(i);
        x = Math.imul(x, 16777619);
      }
      x = x >>> 0;
    }
    x ^= x >>> 16;
    x = Math.imul(x, 2246822519);
    x ^= x >>> 13;
    x = Math.imul(x, 3266489917);
    x ^= x >>> 16;
    x = x >>> 0;
    return x === 0 ? 2654435769 : x;
  }

  function nextRandom(state) {
    var x = (state.rngState >>> 0) || 2654435769;
    x ^= x << 13;
    x = x >>> 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x = x >>> 0;
    if (x === 0) x = 2654435769;
    state.rngState = x;
    return x / 4294967296;
  }
  BM.nextRandom = nextRandom;

  function rand(state, min, max) {
    return min + nextRandom(state) * (max - min);
  }
  function pick(state, list) {
    return list[Math.floor(nextRandom(state) * list.length) % list.length];
  }
  function seasonFor(month) {
    if (month === 12 || month <= 2) return "winter";
    if (month <= 5) return "spring";
    if (month <= 8) return "summer";
    return "autumn";
  }
  function weatherFor(state, season) {
    var r = nextRandom(state);
    if (season === "winter") return r < 0.45 ? "snow" : (r < 0.85 ? "clear" : "rain");
    if (season === "summer") return r < 0.3 ? "heat" : (r < 0.8 ? "clear" : "rain");
    if (season === "spring") return r < 0.35 ? "rain" : "clear";
    return r < 0.4 ? "rain" : (r < 0.9 ? "clear" : "snow");
  }
  function fullnessFor(season) {
    if (season === "winter") return 0.85;
    if (season === "autumn") return 0.7;
    if (season === "spring") return 0.55;
    return 0.35;
  }
  function stageFor(state) {
    if (state.growth.points >= 28) return "adult";
    if (state.growth.points >= 12) return "young";
    return "puppy";
  }
  BM.stageFor = stageFor;

  function addMoment(state, text, tag) {
    var moments = state.memory.moments;
    var cleanTag = tag || "moment";
    if (moments.length && moments[moments.length - 1].text === text && moments[moments.length - 1].tag === cleanTag) {
      return moments[moments.length - 1];
    }
    state.eventSeq += 1;
    var moment = { id: state.eventSeq, text: String(text), tag: cleanTag };
    moments.push(moment);
    while (moments.length > 60) moments.shift();
    return moment;
  }
  BM.addMoment = addMoment;

  function hasMomentTag(state, tag) {
    for (var i = 0; i < state.memory.moments.length; i++) {
      if (state.memory.moments[i].tag === tag) return true;
    }
    return false;
  }

  function addGrowth(state, amount, type) {
    if (!amount || amount <= 0) return 0;
    var factor = 1;
    if (type && state.lastAction && state.lastAction.type === type) {
      factor *= Math.pow(0.58, state.lastAction.repeats || 1);
    } else if (type && state.visit.variedTypes.indexOf(type) >= 0) {
      factor *= 0.88;
    }
    factor *= 1 / (1 + Math.max(0, state.visit.meaningful - 10) * 0.03);
    var beforeStage = stageFor(state);
    var before = state.growth.points;
    state.growth.points = clamp(before + amount * factor * 0.5, 0, 36);
    if (type && state.visit.variedTypes.indexOf(type) < 0) state.visit.variedTypes.push(type);
    var afterStage = stageFor(state);
    if (afterStage !== beforeStage) {
      addMoment(state, "She looked a little bigger, and surer on her feet.", "growth");
      state.message = "She looks a little bigger now.";
    }
    return state.growth.points - before;
  }
  BM.addGrowth = addGrowth;

  function drive(state, key, delta) {
    state.drives[key] = clamp(state.drives[key] + delta, 0, 1);
  }
  function learn(group, key, delta) {
    group[key] = clamp(group[key] + delta, -1, 1);
  }
  function spotX(state, spot) {
    if (spot === "bed") {
      var bedSpot = state.room.bedSpot;
      if (bedSpot === "corner") return 0.84;
      if (SPOT_X[bedSpot] !== undefined && bedSpot !== "bed") return SPOT_X[bedSpot];
      return 0.3;
    }
    return SPOT_X[spot] !== undefined ? SPOT_X[spot] : 0.5;
  }
  function setDog(state, intent, posture, expression, spot) {
    if (intent) state.dog.intent = intent;
    if (posture) state.dog.posture = posture;
    if (expression) state.dog.expression = expression;
    if (spot) {
      state.dog.spot = spot;
      state.dog.x = spotX(state, spot);
    }
  }
  function validHold(hold) {
    return !!hold && typeof hold === "object" && typeof hold.intent === "string" &&
      typeof hold.ticks === "number" && isFinite(hold.ticks) && hold.ticks > 0;
  }
  function heldIntent(intent) {
    return ["fetch", "tug", "puzzle", "play", "hide", "train", "eat", "drink", "beg", "groomed", "bath", "walk", "hike", "askOut"].indexOf(intent) >= 0;
  }
  function holdDurationForIntent(intent) {
    if (["fetch", "tug", "puzzle", "play", "hide", "walk", "hike"].indexOf(intent) >= 0) return 5;
    if (intent === "drink" || intent === "askOut") return 3;
    return 4;
  }
  function holdDurationForAction(type) {
    if (type === "play" || type === "walk") return 5;
    if (type === "treat" || type === "water") return 3;
    return 4;
  }
  function performanceHoldTicks(state, actionType) {
    var perf = state.dog.performance;
    if (!perf || typeof perf !== "object") return 0;
    if (actionType && typeof perf.type === "string" && perf.type !== actionType) return 0;
    var ticks = 0;
    if (typeof perf.holdTicks === "number" && isFinite(perf.holdTicks)) ticks = Math.round(perf.holdTicks);
    else if (typeof perf.durationMs === "number" && isFinite(perf.durationMs)) ticks = Math.ceil(perf.durationMs / 1000);
    return clamp(ticks, 0, 60);
  }
  function captureHold(state, actionType) {
    var ticks = actionType ? holdDurationForAction(actionType) : holdDurationForIntent(state.dog.intent);
    ticks = Math.max(ticks, performanceHoldTicks(state, actionType));
    state.dog.hold = {
      action: actionType || null,
      intent: state.dog.intent,
      posture: state.dog.posture,
      expression: state.dog.expression,
      spot: state.dog.spot,
      message: state.message,
      ticks: ticks,
      total: ticks
    };
    return state.dog.hold;
  }
  function ensureImplicitHold(state) {
    if (!validHold(state.dog.hold) && (state.dog.hold === null || typeof state.dog.hold === "undefined") &&
        heldIntent(state.dog.intent)) {
      captureHold(state, null);
    }
  }
  function strongInterrupt(state, hold) {
    var d = state.drives;
    var intent = hold.intent;
    if (d.toilet >= 0.92 && ["walk", "hike", "askOut"].indexOf(intent) < 0) return true;
    if (d.thirst >= 0.95 && ["drink", "eat", "walk", "hike"].indexOf(intent) < 0) return true;
    if (d.hunger >= 0.96 && ["eat", "beg", "drink"].indexOf(intent) < 0) return true;
    if (d.energy <= 0.07 && ["rest", "sleep", "eat", "drink", "groomed", "bath"].indexOf(intent) < 0) return true;
    if (d.anxiety >= 0.93 && ["hide", "groomed", "bath", "seek", "rest"].indexOf(intent) < 0) return true;
    return false;
  }
  function applyHold(state, hold, age) {
    var dog = state.dog;
    dog.intent = hold.intent;
    if (typeof hold.spot === "string") dog.spot = hold.spot;
    dog.posture = hold.posture || dog.posture || "stand";
    if (hold.intent === "fetch" && hold.posture === "run" && age > 2) dog.posture = "bow";
    if (hold.intent === "hide" && hold.posture === "run" && age > 1) dog.posture = "bow";
    if (hold.intent === "train" && (hold.posture === "roll" || hold.posture === "run") && age > 1) dog.posture = "sit";
    if ((hold.intent === "walk" || hold.intent === "hike") && dog.activity) dog.posture = "walk";
    if (typeof hold.expression === "string") dog.expression = hold.expression;
    if (typeof hold.message === "string" && hold.message) state.message = hold.message;
    if (["fetch", "tug", "puzzle", "play", "train", "beg", "askOut"].indexOf(hold.intent) >= 0) {
      dog.gazeX = 0;
      dog.gazeY = -0.1;
    } else if (hold.intent === "eat" || hold.intent === "drink") {
      dog.gazeX = 0;
      dog.gazeY = 0.4;
    } else if (hold.intent === "groomed" || hold.intent === "bath") {
      dog.gazeX = 0;
      dog.gazeY = 0.1;
    }
  }
  function clampAll(state) {
    var key;
    for (key in state.drives) state.drives[key] = clamp(state.drives[key], 0, 1);
    state.body.condition = clamp(state.body.condition, -1, 1);
    state.body.fitness = clamp(state.body.fitness, 0, 1);
    for (key in state.coat) state.coat[key] = clamp(state.coat[key], 0, 1);
    state.trust = clamp(state.trust, 0, 1);
    var groups = [state.preferences.foods, state.preferences.zones, state.preferences.spots, state.preferences.toys];
    for (var i = 0; i < groups.length; i++) {
      for (key in groups[i]) groups[i][key] = clamp(groups[i][key], -1, 1);
    }
    var skills = ["name", "sit", "paw", "spin", "roll", "come", "accidentalPaw"];
    for (var j = 0; j < skills.length; j++) state.training[skills[j]] = clamp(state.training[skills[j]], 0, 1);
    state.routines.expectFeed = clamp(state.routines.expectFeed, 0, 1);
    state.routines.expectWalk = clamp(state.routines.expectWalk, 0, 1);
    state.growth.points = clamp(state.growth.points, 0, 36);
    state.dog.x = clamp(state.dog.x, 0, 1);
    state.dog.gazeX = clamp(state.dog.gazeX, -1, 1);
    state.dog.gazeY = clamp(state.dog.gazeY, -1, 1);
    state.dog.facing = state.dog.facing < 0 ? -1 : 1;
    if (typeof state.dog.pace === "number") state.dog.pace = clamp(state.dog.pace, 0, 1);
    if (typeof state.dog.headHeight === "number") state.dog.headHeight = clamp(state.dog.headHeight, 0, 1);
    if (typeof state.dog.tailWag === "number") state.dog.tailWag = clamp(state.dog.tailWag, 0, 1);
    if (typeof state.dog.tailHeight === "number") state.dog.tailHeight = clamp(state.dog.tailHeight, 0, 1);
  }
  function noteBehaviourInterrupt(state, intent) {
    if (BM.behaviour && typeof BM.behaviour.noteInterrupt === "function") {
      BM.behaviour.noteInterrupt(state, intent);
    } else if (state.behaviour && typeof state.behaviour === "object") {
      state.behaviour.intent = null;
      state.behaviour.dwell = 0;
      state.behaviour.phase = null;
      state.behaviour.steps = [];
      state.behaviour.pending = null;
      state.dog.phase = null;
    }
  }
  function refreshBehaviourHints(state) {
    if (BM.behaviour && typeof BM.behaviour.refreshHints === "function") {
      BM.behaviour.refreshHints(state);
      return;
    }
    var intent = state.dog.intent;
    var pace = 0;
    var gait = "still";
    if (intent === "fetch") { pace = 0.9; gait = "gallop"; }
    else if (intent === "play") { pace = 0.72; gait = "bound"; }
    else if (intent === "walk" || intent === "hike") { pace = 0.55; gait = "trot"; }
    else if (intent === "explore" || intent === "seek" || intent === "askOut") { pace = 0.42; gait = "walk"; }
    state.dog.pace = pace;
    state.dog.gait = gait;
    if (typeof state.dog.headHeight !== "number") state.dog.headHeight = 0.6;
    if (typeof state.dog.tailWag !== "number") state.dog.tailWag = 0.3;
    if (typeof state.dog.tailHeight !== "number") state.dog.tailHeight = 0.5;
  }
  function intentDriveEffects(state, dt) {
    var intent = state.dog.intent;
    var pace = typeof state.dog.pace === "number" ? state.dog.pace : 0;
    if (intent === "play" || intent === "fetch" || intent === "tug") {
      drive(state, "boredom", -0.0045 * dt);
      drive(state, "social", -0.0012 * dt);
      if (stageFor(state) === "puppy") drive(state, "energy", -0.0009 * dt);
    } else if (intent === "explore") {
      drive(state, "boredom", -0.0028 * dt);
      drive(state, "curiosity", -0.0022 * dt);
    } else if (intent === "watch") {
      drive(state, "curiosity", -0.0012 * dt);
      drive(state, "boredom", -0.0009 * dt);
    } else if (intent === "seek") {
      drive(state, "social", -0.0035 * dt);
      drive(state, "boredom", -0.001 * dt);
    } else if (intent === "train" || intent === "puzzle") {
      drive(state, "boredom", -0.0025 * dt);
      drive(state, "curiosity", -0.0015 * dt);
    } else if (intent === "rest") {
      drive(state, "boredom", -0.001 * dt);
      drive(state, "social", -0.0004 * dt);
      drive(state, "anxiety", -0.0008 * dt);
    } else if (intent === "sleep") {
      drive(state, "boredom", -0.001 * dt);
      drive(state, "social", -0.0004 * dt);
    } else if (intent === "hide") {
      drive(state, "anxiety", -0.002 * dt);
      drive(state, "boredom", -0.0006 * dt);
    } else if (intent === "groomSelf") {
      drive(state, "boredom", -0.0012 * dt);
    } else if (intent === "askOut" && state.drives.toilet > 0.8) {
      drive(state, "anxiety", 0.0005 * dt);
    } else if (intent === "beg" && state.drives.hunger > 0.8) {
      drive(state, "anxiety", 0.0004 * dt);
    }
    if (pace > 0.65 && intent !== "sleep" && intent !== "rest") drive(state, "energy", -0.0011 * dt);
  }
  function expressionFor(state) {
    var d = state.drives;
    var intent = state.dog.intent;
    if (validHold(state.dog.hold) && state.dog.hold.intent === intent &&
        typeof state.dog.hold.expression === "string") return state.dog.hold.expression;
    if (intent === "sleep") return "sleepy";
    if (intent === "play" || intent === "fetch" || intent === "tug") return "playful";
    if (intent === "puzzle") return "curious";
    if (intent === "train") {
      return state.training.lastResult === "success" || state.training.lastResult === "good" ? "proud" : "curious";
    }
    if (intent === "eat" || intent === "beg") return d.hunger > 0.35 ? "hungry" : "content";
    if (intent === "drink" || intent === "groomed") return "content";
    if (intent === "bath") return d.anxiety > 0.55 ? "nervous" : "annoyed";
    if (intent === "walk" || intent === "hike") return d.energy < 0.3 ? "tired" : "playful";
    if (intent === "hide") return "nervous";
    if (intent === "rest") return d.energy < 0.3 ? "sleepy" : "content";
    if (state.coat.dirt > 0.6) return "muddy";
    if (d.energy < 0.18) return "sleepy";
    if (d.anxiety > 0.68) return "nervous";
    if (d.hunger > 0.72) return "hungry";
    if (d.energy < 0.32) return "tired";
    if (d.curiosity > 0.72) return "curious";
    if (d.boredom > 0.72) return "playful";
    return "content";
  }
  function refreshExpression(state, useFallback) {
    if (BM.behaviour && typeof BM.behaviour.expressionFor === "function") {
      var value = BM.behaviour.expressionFor(state);
      if (EXPRESSIONS.indexOf(value) >= 0) state.dog.expression = value;
    } else if (useFallback) {
      state.dog.expression = expressionFor(state);
    }
  }

  function createState(seed) {
    var now = typeof Date !== "undefined" ? new Date() : null;
    var usedSeed = (seed === undefined || seed === null) ? (now ? now.getTime() : 12345) : seed;
    var hour = now ? now.getHours() : 10;
    var month = now ? now.getMonth() + 1 : 6;
    var season = seasonFor(month);
    var state = {
      version: 1,
      seed: usedSeed,
      rngState: hashSeed(usedSeed),
      tickCount: 0,
      eventSeq: 0,
      time: { hour: hour, month: month, season: season, weather: "clear", weatherTicks: 180 },
      visit: { count: 1, meaningful: 0, actions: 0, variedTypes: [] },
      growth: { points: 0 },
      drives: { hunger: 0.45, thirst: 0.35, energy: 0.75, boredom: 0.4, curiosity: 0.5, comfort: 0.7, social: 0.5, anxiety: 0.2, cleanliness: 0.85, toilet: 0.25 },
      body: { condition: 0, fitness: 0.45 },
      coat: { dirt: 0.1, wet: 0, tangles: 0.25, fullness: fullnessFor(season) },
      temperament: { boldness: 0.5, foodDrive: 0.5, sociability: 0.5, independence: 0.4, excitability: 0.5, sensitivity: 0.5 },
      preferences: {
        foods: { kibble: 0.1, chicken: 0.55, cheese: 0.6, carrot: 0.05, cucumber: -0.15, berry: 0.25 },
        zones: { head: 0.45, ear: 0.35, side: 0.4, belly: 0.1, paw: -0.35, tail: -0.3 },
        spots: { bed: 0.55, rug: 0.45, window: 0.3, box: 0.15, toybox: 0.35 },
        toys: { ball: 0.45, rope: 0.35, puzzle: 0.1, stick: 0.3 }
      },
      routines: { feeds: 0, walks: 0, expectFeed: 0, expectWalk: 0 },
      trust: 0.42,
      memory: { moments: [], flags: {} },
      training: { name: 0.3, sit: 0.15, paw: 0.05, spin: 0, roll: 0, come: 0.2, accidentalPaw: 0, barkStyle: "soft", lastCue: null, lastResult: null },
      room: { bedSpot: "window", rug: "cream", blanket: "rust", toyBox: true, plant: true, bowl: "ceramic", box: false },
      inventory: { souvenirs: [], stick: null },
      dog: { intent: "idle", posture: "stand", expression: "content", spot: "centre", x: 0.5, facing: 1, gazeX: 0, gazeY: 0, activity: null, hold: null, pace: 0, gait: "still", headHeight: 0.6, tailWag: 0.3, tailHeight: 0.5, micro: null, phase: null, clip: null },
      behaviour: { intent: null, dwell: 0, total: 0, elapsed: 0, phase: null, steps: [], step: 0, stepLeft: 0, pending: null, recent: [], cooldowns: {}, micro: null, microLeft: 0, fatigue: 0, justWoke: 0, wakes: 0, settles: 0, bouts: 0, playFlip: 1, recentSpots: [] },
      message: "She watches you from the middle of the room.",
      lastAction: { type: null, repeats: 0 }
    };
    state.time.weather = weatherFor(state, season);
    state.time.weatherTicks = Math.round(rand(state, 140, 320));
    state.temperament.boldness = rand(state, 0.25, 0.85);
    state.temperament.foodDrive = rand(state, 0.3, 0.9);
    state.temperament.sociability = rand(state, 0.35, 0.9);
    state.temperament.independence = rand(state, 0.15, 0.75);
    state.temperament.excitability = rand(state, 0.25, 0.85);
    state.temperament.sensitivity = rand(state, 0.2, 0.8);
    var groups = [state.preferences.foods, state.preferences.zones, state.preferences.spots, state.preferences.toys];
    for (var i = 0; i < groups.length; i++) {
      for (var key in groups[i]) groups[i][key] = clamp(groups[i][key] + rand(state, -0.22, 0.22), -0.85, 0.9);
    }
    for (var driveKey in state.drives) state.drives[driveKey] = clamp(state.drives[driveKey] + rand(state, -0.07, 0.07), 0.05, 0.95);
    state.body.condition = rand(state, -0.1, 0.15);
    state.body.fitness = rand(state, 0.35, 0.55);
    state.coat.dirt = rand(state, 0.04, 0.18);
    state.coat.tangles = rand(state, 0.15, 0.4);
    state.coat.fullness = clamp(fullnessFor(season) + rand(state, -0.05, 0.05), 0, 1);
    state.trust = rand(state, 0.35, 0.52);
    state.training.barkStyle = pick(state, ["soft", "bright", "quiet"]);
    if (hour >= 23 || hour < 6) {
      setDog(state, "rest", "lie", "sleepy", "bed");
      state.message = "She lifts her head from her bed.";
    }
    clampAll(state);
    return state;
  }
  BM.createState = createState;

  function pet(state, action) {
    var zone = ZONES.indexOf(action.zone) >= 0 ? action.zone : "side";
    var speed = ["slow", "medium", "fast"].indexOf(action.speed) >= 0 ? action.speed : "slow";
    var direction = ["with", "against", "still"].indexOf(action.direction) >= 0 ? action.direction : "with";
    var pref = state.preferences.zones[zone];
    var repeats = state.lastAction.type === "pet" ? state.lastAction.repeats : 0;
    state.dog.gazeX = 0;
    state.dog.gazeY = -0.2;
    if (repeats >= 5 || (repeats >= 3 && speed === "fast") || (state.drives.anxiety > 0.72 && speed === "fast")) {
      drive(state, "anxiety", 0.08);
      drive(state, "comfort", -0.05);
      state.trust = clamp(state.trust - 0.008, 0, 1);
      learn(state.preferences.zones, zone, -0.02);
      setDog(state, "idle", "stand", "annoyed", state.preferences.spots.rug > 0.3 ? "rug" : "window");
      state.message = "She steps away and shakes off.";
      return false;
    }
    var score = pref + state.trust * 0.2 - state.drives.anxiety * 0.3 - state.temperament.sensitivity * 0.08;
    if (speed === "slow") score += 0.16;
    if (speed === "fast") score -= state.drives.boredom > 0.6 && zone === "side" ? 0.05 : 0.22;
    if (direction === "with") score += 0.1;
    if (direction === "against") score -= 0.26;
    if (state.dog.intent === "sleep" && speed !== "slow") score -= 0.3;
    score += rand(state, -0.06, 0.06);
    if (score > 0.14) {
      var beforePref = pref;
      learn(state.preferences.zones, zone, 0.05 * (1 - pref) / 1.5);
      drive(state, "comfort", 0.08);
      drive(state, "social", -0.12);
      drive(state, "anxiety", -0.06);
      state.trust = clamp(state.trust + 0.02, 0, 1);
      var posture = "stand";
      if (zone === "belly") posture = "roll";
      else if (zone === "head" || zone === "ear") posture = "sit";
      else if (state.drives.energy < 0.35) posture = "lie";
      setDog(state, "seek", posture, "content", null);
      if (zone === "belly") state.message = "She rolls over and shows her belly.";
      else if (zone === "ear") state.message = "She leans her ear into your hand.";
      else if (zone === "head") state.message = "She leans into your hand.";
      else if (zone === "paw") state.message = "She lets you hold her paw a moment.";
      else if (zone === "tail") state.message = "Her tail thumps while you stroke it.";
      else state.message = "She presses her side against you.";
      if (zone === "belly" && !hasMomentTag(state, "pet:belly")) {
        addMoment(state, "She rolled over for a belly rub.", "pet:belly");
      } else if (beforePref < 0.65 && state.preferences.zones[zone] >= 0.65 && !hasMomentTag(state, "pet:" + zone)) {
        addMoment(state, "She clearly loved being stroked there.", "pet:" + zone);
      }
      addGrowth(state, 0.45, "pet");
      return true;
    }
    if (score < -0.24) {
      learn(state.preferences.zones, zone, -0.035);
      drive(state, "anxiety", 0.1);
      drive(state, "comfort", -0.06);
      state.trust = clamp(state.trust - (direction === "against" || speed === "fast" ? 0.014 : 0.005), 0, 1);
      setDog(state, "idle", "stand", zone === "paw" || zone === "tail" || direction === "against" ? "annoyed" : "nervous", "centre");
      state.dog.x = clamp(state.dog.x - state.dog.facing * 0.08, 0.05, 0.95);
      state.message = zone === "paw" ? "She pulls her paw back." : "She ducks away from your hand.";
      return false;
    }
    learn(state.preferences.zones, zone, 0.012);
    drive(state, "comfort", 0.02);
    drive(state, "social", -0.05);
    state.trust = clamp(state.trust + 0.005, 0, 1);
    setDog(state, "seek", "stand", "curious", null);
    state.message = "She stays still and sniffs your hand.";
    addGrowth(state, 0.22, "pet");
    return true;
  }

  function feed(state, action) {
    var food = FOODS[action.food] ? action.food : "kibble";
    var data = FOODS[food];
    var pref = state.preferences.foods[food];
    var wasBegging = state.dog.intent === "beg" || state.dog.posture === "beg";
    setDog(state, "eat", "stand", "hungry", "bowl");
    state.dog.gazeY = 0.4;
    if (state.drives.hunger < 0.1) {
      learn(state.preferences.foods, food, 0.005);
      setDog(state, "idle", "stand", "content", "bowl");
      state.message = "She sniffs the " + food + " and turns away. She is full.";
      return false;
    }
    if (pref < -0.45 && state.drives.hunger < 0.78) {
      learn(state.preferences.foods, food, 0.01);
      setDog(state, "idle", "stand", "curious", "bowl");
      state.message = "She sniffs the " + food + " and looks away.";
      return false;
    }
    var hungerBefore = state.drives.hunger;
    drive(state, "hunger", -data.fill * (0.85 + state.temperament.foodDrive * 0.3));
    drive(state, "thirst", data.thirst);
    drive(state, "comfort", 0.06);
    drive(state, "social", -0.06);
    drive(state, "energy", 0.03);
    state.body.condition = clamp(state.body.condition + data.condition * (hungerBefore < 0.3 ? 1.7 : 1), -1, 1);
    if (state.body.condition > 0.45) state.body.fitness = clamp(state.body.fitness - 0.005, 0, 1);
    state.routines.feeds += 1;
    state.routines.expectFeed = clamp(state.routines.expectFeed + 0.07, 0, 1);
    state.trust = clamp(state.trust + 0.014 + Math.max(0, pref) * 0.01, 0, 1);
    learn(state.preferences.foods, food, pref < 0 ? 0.02 : 0.035 * (1 - pref));
    if (wasBegging && (food === "chicken" || food === "cheese")) {
      state.memory.flags.beggingRewarded = true;
      state.training.accidentalPaw = clamp(state.training.accidentalPaw + 0.03, 0, 1);
    }
    setDog(state, "eat", "stand", "content", "bowl");
    if (pref > 0.45) state.message = "She eats the " + food + " fast, then looks up.";
    else if (pref < -0.15) state.message = "She eats the " + food + " slowly.";
    else state.message = "She eats the " + food + " without pausing.";
    if (state.drives.hunger > 0.38 && pref > 0.35) {
      setDog(state, "beg", "beg", "hungry", "bowl");
      state.message = "She sits by the bowl, hoping for more.";
    }
    if (pref > 0.55 && !hasMomentTag(state, "food:" + food)) {
      addMoment(state, "She loved the " + food + ".", "food:" + food);
    }
    addGrowth(state, 0.5, "feed");
    return true;
  }

  function treat(state) {
    var wasBegging = state.dog.intent === "beg" || state.dog.posture === "beg";
    if (state.drives.hunger < 0.08) {
      setDog(state, "idle", "stand", "content", null);
      state.message = "She sniffs the treat and leaves it. She is full.";
      return false;
    }
    drive(state, "hunger", -0.08);
    drive(state, "comfort", 0.05);
    drive(state, "social", -0.08);
    drive(state, "anxiety", -0.03);
    state.body.condition = clamp(state.body.condition + 0.02, -1, 1);
    state.trust = clamp(state.trust + 0.016, 0, 1);
    if (wasBegging) {
      state.memory.flags.beggingRewarded = true;
      state.training.accidentalPaw = clamp(state.training.accidentalPaw + 0.04, 0, 1);
    }
    var cue = state.training.lastCue;
    if (cue && (state.training.lastResult === "success" || state.training.lastResult === "partial")) {
      state.training[cue] = clamp(state.training[cue] + 0.03, 0, 1);
      state.training.lastResult = "treated";
      setDog(state, "train", "sit", "proud", "centre");
      state.message = "She takes the treat gently, tail wagging.";
    } else {
      setDog(state, "seek", "sit", "content", "centre");
      state.message = wasBegging ? "She paws the air, then takes the treat." : "She takes the treat gently.";
    }
    addGrowth(state, 0.32, "treat");
    return true;
  }

  function water(state) {
    if (state.drives.thirst < 0.08) {
      setDog(state, "idle", "stand", "content", "bowl");
      state.message = "She sniffs the water and walks away.";
      return false;
    }
    var thirstBefore = state.drives.thirst;
    drive(state, "thirst", -0.6);
    drive(state, "comfort", 0.06);
    state.coat.wet = clamp(state.coat.wet + 0.02, 0, 1);
    setDog(state, "drink", "stand", "content", "bowl");
    state.dog.gazeY = 0.4;
    state.message = thirstBefore > 0.7 ? "She drinks for a long time." : "She laps at the water.";
    return true;
  }

  function groom(state, action) {
    var kind = ["brush", "bath", "dry", "paws", "nails"].indexOf(action.kind) >= 0 ? action.kind : "brush";
    if (kind === "brush") {
      if (state.coat.tangles > 0.65 && state.temperament.sensitivity > 0.65 && state.trust < 0.45) {
        state.coat.tangles = clamp(state.coat.tangles - 0.08, 0, 1);
        drive(state, "anxiety", 0.08);
        setDog(state, "groomed", "stand", "annoyed", "rug");
        state.message = "The brush catches and she steps away.";
        addGrowth(state, 0.15, "groom");
        return true;
      }
      state.coat.tangles = clamp(state.coat.tangles - 0.32, 0, 1);
      state.coat.dirt = clamp(state.coat.dirt - 0.07, 0, 1);
      state.coat.fullness = clamp(state.coat.fullness - 0.015, 0, 1);
      drive(state, "cleanliness", 0.1);
      drive(state, "comfort", 0.07);
      drive(state, "anxiety", -0.05);
      state.trust = clamp(state.trust + 0.025, 0, 1);
      learn(state.preferences.zones, "side", 0.02);
      setDog(state, "groomed", "lie", "content", "rug");
      state.message = "She leans into the brush.";
      if (state.trust > 0.5 && !state.memory.flags.brushTrust) {
        state.memory.flags.brushTrust = true;
        addMoment(state, "She leaned into the brush and sighed.", "groom:brush");
      }
      addGrowth(state, 0.45, "groom");
      return true;
    }
    if (kind === "bath") {
      if (state.drives.cleanliness > 0.95 && state.coat.dirt < 0.05 && state.coat.wet > 0.5) {
        setDog(state, "idle", "stand", "annoyed", "centre");
        state.message = "She is still damp from the last bath.";
        return false;
      }
      var wary = !!(state.memory.flags.bathWary || state.memory.flags.streamScare);
      state.coat.dirt = 0.02;
      state.coat.wet = 0.92;
      state.coat.tangles = clamp(state.coat.tangles + 0.08, 0, 1);
      state.coat.fullness = clamp(state.coat.fullness - 0.08, 0, 1);
      state.drives.cleanliness = 1;
      drive(state, "comfort", -0.08);
      drive(state, "anxiety", wary ? 0.16 : 0.05);
      state.trust = clamp(state.trust + (wary ? -0.01 : 0.012), 0, 1);
      setDog(state, "bath", "stand", "nervous", "centre");
      state.message = wary ? "She stands stiffly, then shakes water everywhere." : "She shakes water everywhere.";
      if (state.drives.anxiety > 0.65 && !state.memory.flags.bathWary) {
        state.memory.flags.bathWary = true;
        addMoment(state, "Bath time made her wary.", "groom:bath");
      }
      addGrowth(state, 0.55, "groom");
      return true;
    }
    if (kind === "dry") {
      if (state.coat.wet < 0.1) {
        setDog(state, "idle", "stand", "content", null);
        state.message = "She is already dry and gives a small shake.";
        return false;
      }
      state.coat.wet = 0.04;
      state.coat.fullness = clamp(state.coat.fullness + 0.09, 0, 1);
      state.coat.tangles = clamp(state.coat.tangles - 0.03, 0, 1);
      drive(state, "comfort", 0.09);
      drive(state, "anxiety", -0.04);
      state.trust = clamp(state.trust + 0.015, 0, 1);
      setDog(state, "groomed", "stand", "content", "rug");
      state.message = "She comes out fluffy and pleased.";
      addGrowth(state, 0.35, "groom");
      return true;
    }
    if (kind === "paws") {
      state.coat.dirt = clamp(state.coat.dirt - 0.14, 0, 1);
      state.coat.wet = clamp(state.coat.wet - 0.03, 0, 1);
      drive(state, "cleanliness", 0.08);
      if (state.preferences.zones.paw < -0.25) {
        drive(state, "anxiety", 0.06);
        state.trust = clamp(state.trust + 0.005, 0, 1);
        learn(state.preferences.zones, "paw", 0.02);
        setDog(state, "groomed", "sit", "annoyed", "centre");
        state.message = "She pulls one paw back, but lets you finish.";
      } else {
        drive(state, "comfort", 0.04);
        state.trust = clamp(state.trust + 0.018, 0, 1);
        learn(state.preferences.zones, "paw", 0.015);
        setDog(state, "groomed", "sit", "content", "centre");
        state.message = "She offers each paw in turn.";
      }
      addGrowth(state, 0.38, "groom");
      return true;
    }
    if (state.trust < 0.28) {
      drive(state, "anxiety", 0.08);
      setDog(state, "idle", "stand", "nervous", "centre");
      state.message = "She pulls her paw away and backs off.";
      return false;
    }
    drive(state, "anxiety", 0.04);
    drive(state, "comfort", -0.02);
    drive(state, "cleanliness", 0.02);
    state.trust = clamp(state.trust + 0.02, 0, 1);
    learn(state.preferences.zones, "paw", 0.01);
    setDog(state, "groomed", "lie", "proud", "rug");
    state.message = "She holds still and looks brave.";
    addGrowth(state, 0.4, "groom");
    return true;
  }

  function decorate(state, action) {
    var item = DECOR_SPOT[action.item] ? action.item : null;
    if (!item) {
      state.message = "She tilts her head.";
      return false;
    }
    var value = action.value;
    if (value === undefined) {
      if (typeof state.room[item] === "boolean") value = !state.room[item];
      else {
        state.message = "She sniffs the " + DECOR_LABEL[item] + ".";
        return false;
      }
    }
    if (state.room[item] === value) {
      state.message = "It already looks like that. She sniffs it anyway.";
      return false;
    }
    state.room[item] = value;
    drive(state, "curiosity", 0.12);
    if (item === "blanket" || item === "bedSpot" || item === "rug") drive(state, "comfort", 0.05);
    if (item === "plant" || item === "box") drive(state, "anxiety", 0.02);
    var spot = DECOR_SPOT[item];
    setDog(state, "explore", "stand", "curious", spot);
    if (!value) {
      state.message = "She sniffs the empty place.";
    } else if (item === "box" && state.preferences.spots.box > 0.05) {
      setDog(state, "hide", "sit", "content", "box");
      state.message = "She climbs into the box and sits down.";
    } else if (item === "blanket") {
      setDog(state, "rest", "lie", "content", "bed");
      state.message = "She circles on the new blanket and lies down.";
    } else if (item === "bedSpot") {
      setDog(state, "rest", "lie", "content", "bed");
      state.message = "She tries the bed in its new place.";
    } else if (item === "rug") {
      setDog(state, "explore", "roll", "playful", "rug");
      state.message = "She rolls on the rug.";
    } else if (item === "toyBox") {
      setDog(state, "play", "bow", "playful", "toybox");
      state.message = "She noses through the toy box.";
    } else if (item === "plant") {
      state.message = "She sniffs each leaf of the plant.";
    } else if (item === "bowl") {
      setDog(state, "watch", "stand", "curious", "bowl");
      state.message = "She checks the bowl, just in case.";
    } else {
      state.message = "She checks the new " + DECOR_LABEL[item] + ".";
    }
    if (!hasMomentTag(state, "decorate:" + item)) {
      addMoment(state, "She checked the new " + DECOR_LABEL[item] + " at once.", "decorate:" + item);
    }
    addGrowth(state, value ? 0.42 : 0.25, "decorate");
    return true;
  }

  function callDog(state) {
    if (state.dog.intent === "sleep") {
      if (state.drives.energy < 0.35) {
        state.message = "One ear flicks. She stays asleep.";
        return false;
      }
      setDog(state, "seek", "stand", "sleepy", "centre");
    }
    var chance = 0.35 + state.training.name * 0.4 + state.temperament.sociability * 0.2 +
      state.drives.social * 0.15 - state.drives.curiosity * 0.15 - state.drives.anxiety * 0.1;
    if (nextRandom(state) < clamp(chance, 0.05, 0.97)) {
      drive(state, "social", -0.14);
      state.trust = clamp(state.trust + 0.015, 0, 1);
      state.training.name = clamp(state.training.name + 0.02 * (1 - state.training.name), 0, 1);
      setDog(state, "seek", "stand", "content", "centre");
      state.dog.gazeX = 0;
      state.dog.gazeY = -0.3;
      state.message = "Butterpup trots over, tail wagging.";
      addGrowth(state, 0.22, "call");
      return true;
    }
    setDog(state, "watch", "stand", "curious", null);
    state.dog.gazeX = 0;
    state.dog.gazeY = -0.2;
    state.message = "She looks up, then back at what she was watching.";
    return false;
  }

  function praise(state) {
    if (state.dog.intent === "beg" || state.dog.posture === "beg") {
      state.memory.flags.beggingRewarded = true;
      state.training.accidentalPaw = clamp(state.training.accidentalPaw + 0.05, 0, 1);
      drive(state, "social", -0.12);
      state.trust = clamp(state.trust + 0.02, 0, 1);
      setDog(state, "beg", "beg", "proud", "bowl");
      state.message = "She paws at the air, pleased with herself.";
      addGrowth(state, 0.18, "praise");
      return true;
    }
    var cue = state.training.lastCue;
    if (cue && (state.training.lastResult === "success" || state.training.lastResult === "partial")) {
      state.training[cue] = clamp(state.training[cue] + (state.training.lastResult === "success" ? 0.03 : 0.018), 0, 1);
      state.training.lastResult = "praised";
      drive(state, "social", -0.1);
      drive(state, "anxiety", -0.04);
      state.trust = clamp(state.trust + 0.02, 0, 1);
      setDog(state, "train", "sit", "proud", "centre");
      state.message = "Her tail thumps. She knows she did well.";
      addGrowth(state, 0.28, "praise");
      return true;
    }
    if (state.training.lastResult === "fail") {
      state.training.lastResult = null;
      drive(state, "comfort", 0.06);
      drive(state, "anxiety", -0.06);
      state.trust = clamp(state.trust + 0.012, 0, 1);
      setDog(state, "seek", "stand", "content", "centre");
      state.message = "She leans against your leg.";
      addGrowth(state, 0.12, "praise");
      return true;
    }
    drive(state, "social", -0.08);
    state.trust = clamp(state.trust + 0.008, 0, 1);
    setDog(state, "seek", "stand", "content", null);
    state.message = "Her tail wags at the sound of your voice.";
    addGrowth(state, 0.12, "praise");
    return true;
  }

  function rest(state) {
    if (state.drives.boredom > 0.68) {
      setDog(state, "play", "bow", "playful", "toybox");
      state.message = "She brings the rope toy instead.";
      return false;
    }
    if (state.drives.anxiety > 0.62) {
      setDog(state, "seek", "stand", "nervous", "centre");
      state.message = "She paces and cannot settle yet.";
      return false;
    }
    var spot = state.preferences.spots.bed >= state.preferences.spots.rug ? "bed" : "rug";
    drive(state, "comfort", 0.1);
    drive(state, "anxiety", -0.06);
    drive(state, "social", -0.05);
    if (state.drives.energy < 0.28) {
      setDog(state, "sleep", "sleep", "sleepy", spot);
      state.message = "She curls up and falls asleep.";
    } else if (state.drives.energy > 0.85 && state.drives.boredom > 0.45) {
      setDog(state, "rest", "lie", "curious", spot);
      state.message = "She rests her chin down but keeps watching.";
    } else {
      setDog(state, "rest", "lie", "content", spot);
      state.message = "She circles twice and settles.";
    }
    return true;
  }

  function play(state, action) {
    var kind = ["fetch", "tug", "puzzle", "hide"].indexOf(action.kind) >= 0 ? action.kind : "fetch";
    if (state.drives.energy < 0.14) {
      setDog(state, "rest", "lie", "tired", "bed");
      state.message = "She looks at the toy, then lies down. She is too tired.";
      return false;
    }
    if (state.drives.anxiety > 0.85 && (kind === "fetch" || kind === "tug")) {
      setDog(state, "hide", "lie", "nervous", state.room.box ? "box" : "bed");
      state.message = "She would rather stay close and quiet.";
      return false;
    }
    var toy = kind === "fetch" ? "ball" : (kind === "tug" ? "rope" : (kind === "puzzle" ? "puzzle" : null));
    if (kind === "fetch" && state.inventory.stick && state.preferences.toys.stick > state.preferences.toys.ball) toy = "stick";
    var cost = kind === "fetch" ? 0.16 : (kind === "tug" ? 0.12 : (kind === "puzzle" ? 0.06 : 0.1));
    var halfHearted = state.drives.boredom < 0.15 && state.drives.energy < 0.35;
    drive(state, "boredom", -0.38);
    drive(state, "energy", -cost);
    drive(state, "hunger", 0.07);
    drive(state, "thirst", 0.08);
    drive(state, "social", -0.15);
    drive(state, "anxiety", -0.05);
    if (kind === "puzzle" || kind === "hide") drive(state, "curiosity", -0.15);
    else drive(state, "curiosity", 0.04);
    if (kind === "fetch" || kind === "hide") state.coat.dirt = clamp(state.coat.dirt + 0.04, 0, 1);
    state.body.fitness = clamp(state.body.fitness + 0.02, 0, 1);
    state.body.condition = clamp(state.body.condition - 0.012, -1, 1);
    state.trust = clamp(state.trust + 0.018, 0, 1);
    if (toy) learn(state.preferences.toys, toy, 0.03);
    if (kind === "fetch") {
      setDog(state, "fetch", "run", "playful", "toybox");
      state.message = halfHearted ? "She trots after it and brings it back slowly." :
        (toy === "stick" ? "She races after her stick and brings it back." : "She races after the ball and brings it back.");
    } else if (kind === "tug") {
      setDog(state, "tug", "bow", "playful", "rug");
      state.message = "She grips the rope and pulls, feet braced.";
    } else if (kind === "puzzle") {
      setDog(state, "puzzle", "sit", "curious", "rug");
      if (nextRandom(state) < 0.35 + state.drives.curiosity * 0.35) {
        state.dog.expression = "proud";
        state.message = "She noses the puzzle open and looks up, proud.";
        if (!hasMomentTag(state, "play:puzzle")) addMoment(state, "She solved the puzzle toy.", "play:puzzle");
      } else {
        state.message = "She paws at the puzzle, thinking hard.";
      }
    } else {
      setDog(state, "hide", "lie", state.room.box ? "playful" : "curious", state.room.box ? "box" : "window");
      state.message = state.room.box ? "She waits in the box, tail thumping." : "She peeks out from behind the chair.";
    }
    addGrowth(state, halfHearted ? 0.35 : 0.6, "play");
    return true;
  }

  function walk(state, action) {
    var route = ["street", "park", "trail", "stream"].indexOf(action.route) >= 0 ? action.route : "park";
    if (state.drives.energy < 0.1) {
      setDog(state, "rest", "lie", "tired", "bed");
      state.message = "She looks at the door, then lies down. She is too tired.";
      return false;
    }
    var weather = state.time.weather;
    var cost = route === "trail" ? 0.24 : (route === "stream" ? 0.2 : (route === "park" ? 0.18 : 0.14));
    drive(state, "energy", -cost);
    drive(state, "boredom", -0.4);
    drive(state, "curiosity", -0.2);
    drive(state, "social", -0.1);
    drive(state, "hunger", 0.12);
    drive(state, "thirst", weather === "heat" ? 0.18 : 0.1);
    state.drives.toilet = 0.05;
    drive(state, "anxiety", route === "street" && state.temperament.boldness < 0.4 ? 0.03 : -0.06);
    state.body.fitness = clamp(state.body.fitness + 0.025, 0, 1);
    state.body.condition = clamp(state.body.condition - 0.015, -1, 1);
    state.routines.walks += 1;
    state.routines.expectWalk = clamp(state.routines.expectWalk + 0.08, 0, 1);
    state.trust = clamp(state.trust + 0.015, 0, 1);
    if (route === "park" || route === "trail") state.coat.dirt = clamp(state.coat.dirt + 0.08, 0, 1);
    if (weather === "rain") {
      state.coat.wet = clamp(state.coat.wet + 0.45, 0, 1);
      state.coat.dirt = clamp(state.coat.dirt + 0.1, 0, 1);
      drive(state, "cleanliness", -0.15);
    }
    if (weather === "snow") state.coat.wet = clamp(state.coat.wet + 0.2, 0, 1);
    var message = "She trots along, nose working the whole way.";
    if (route === "stream") {
      if (state.memory.flags.streamScare) {
        state.coat.wet = clamp(state.coat.wet + 0.1, 0, 1);
        message = "She balks at the water and walks the bank instead.";
      } else {
        state.coat.wet = clamp(state.coat.wet + 0.45, 0, 1);
        state.coat.dirt = clamp(state.coat.dirt + 0.15, 0, 1);
        drive(state, "cleanliness", -0.12);
        message = "She paddles in the stream and shakes off on the bank.";
        if (!hasMomentTag(state, "walk:stream")) addMoment(state, "She paddled in the stream.", "walk:stream");
      }
    } else if ((route === "park" || route === "trail") && nextRandom(state) < 0.22) {
      state.memory.flags.squirrelChase = true;
      drive(state, "energy", -0.04);
      message = "A squirrel. She lunges, then watches it go.";
      if (!hasMomentTag(state, "walk:squirrel")) addMoment(state, "She chased a squirrel and lost.", "walk:squirrel");
    } else if ((route === "park" || route === "trail") && nextRandom(state) < 0.3) {
      var souvenir = pick(state, ["smooth stick", "curled leaf", "flat stone"]);
      if (state.inventory.souvenirs.indexOf(souvenir) < 0) state.inventory.souvenirs.push(souvenir);
      if (souvenir === "smooth stick") {
        state.inventory.stick = souvenir;
        state.memory.flags.favouriteStick = true;
        learn(state.preferences.toys, "stick", 0.04);
      }
      message = "She carries a " + souvenir + " home like treasure.";
      if (!hasMomentTag(state, "walk:souvenir")) addMoment(state, "She brought home a " + souvenir + ".", "walk:souvenir");
    } else if (weather === "rain") {
      message = "She splashes through puddles the whole way.";
    } else if (weather === "heat") {
      message = "She keeps to the shade and pants happily.";
    } else if (weather === "snow") {
      message = "She bounds through the snow, nose white.";
    }
    if (state.routines.walks >= 3 && !state.memory.flags.backpackJoy && nextRandom(state) < 0.4) {
      state.memory.flags.backpackJoy = true;
      addMoment(state, "She danced when the lead came out.", "walk:routine");
    }
    setDog(state, "walk", "walk", "playful", "door");
    state.dog.activity = { kind: "walk", label: route, step: 0, total: 3, route: route, weather: weather };
    state.message = message;
    addGrowth(state, 0.68, "walk");
    return true;
  }

  function train(state, action) {
    var cue = ["name", "sit", "paw", "spin", "roll", "come"].indexOf(action.cue) >= 0 ? action.cue : "sit";
    if (state.drives.energy < 0.12) {
      setDog(state, "rest", "lie", "tired", "bed");
      state.message = "She lies down instead. She is too tired to learn.";
      return false;
    }
    if (state.drives.anxiety > 0.85) {
      setDog(state, "seek", "stand", "nervous", "centre");
      state.message = "She presses close and cannot focus yet.";
      return false;
    }
    var skill = state.training[cue];
    var chance = 0.25 + skill * 0.55 + state.drives.energy * 0.15 + state.trust * 0.1 -
      state.drives.anxiety * 0.2 - state.drives.curiosity * 0.1;
    var roll = nextRandom(state);
    var result = roll < chance ? "success" : (roll < chance + 0.25 ? "partial" : "fail");
    var gain = result === "success" ? 0.04 : (result === "partial" ? 0.025 : 0.008);
    state.training[cue] = clamp(skill + gain * (1 - skill), 0, 1);
    state.training.lastCue = cue;
    state.training.lastResult = result;
    drive(state, "boredom", -0.12);
    drive(state, "energy", -0.04);
    drive(state, "social", -0.1);
    drive(state, "curiosity", -0.05);
    drive(state, "anxiety", result === "fail" ? 0.03 : -0.04);
    state.trust = clamp(state.trust + (result === "success" ? 0.02 : 0.008), 0, 1);
    var posture = cue === "sit" || cue === "paw" ? "sit" : (cue === "spin" ? "run" : (cue === "roll" ? "roll" : "stand"));
    setDog(state, "train", posture, result === "success" ? "proud" : "curious", "centre");
    if (result === "success") {
      var lines = {
        name: "Her ears go up. She looks straight at you.",
        sit: "She sits, neat and quick.",
        paw: "She offers her paw.",
        spin: "She turns a full circle.",
        roll: "She rolls right over.",
        come: "She trots straight to you."
      };
      state.message = lines[cue];
      if ((cue === "spin" || cue === "roll") && state.temperament.excitability > 0.62) state.message += " Woof!";
      if ((cue === "spin" || cue === "roll") && !hasMomentTag(state, "train:" + cue)) {
        addMoment(state, cue === "spin" ? "She learned to spin." : "She learned to roll over.", "train:" + cue);
      }
    } else if (result === "partial") {
      state.message = cue === "paw" ? "She lifts her paw halfway, thinking." : "She almost has it, then needs a second cue.";
    } else {
      state.dog.expression = "curious";
      state.message = "She sniffs the floor instead.";
    }
    addGrowth(state, result === "success" ? 0.52 : (result === "partial" ? 0.38 : 0.22), "train");
    return true;
  }

  function returnVisit(state) {
    var meaningful = state.visit.meaningful;
    var varied = state.visit.variedTypes.length;
    var bonus = meaningful >= 3 && varied >= 3 ?
      0.75 + Math.min(1.1, meaningful * 0.07) + varied * 0.1 : 0;
    state.visit.count += 1;
    state.visit.meaningful = 0;
    state.visit.actions = 0;
    state.visit.variedTypes = [];
    state.time.hour = (state.time.hour + 3 + Math.floor(nextRandom(state) * 4)) % 24;
    if (nextRandom(state) < 0.35) state.time.weather = weatherFor(state, state.time.season);
    state.time.weatherTicks = Math.round(rand(state, 140, 320));
    var targets = { hunger: 0.58, thirst: 0.48, energy: 0.82, boredom: 0.52, curiosity: 0.55, comfort: 0.68, social: 0.68, anxiety: 0.18, toilet: 0.42, cleanliness: 0.78 };
    for (var key in targets) state.drives[key] += (targets[key] - state.drives[key]) * 0.65;
    state.coat.dirt = clamp(state.coat.dirt + 0.04, 0, 1);
    state.coat.tangles = clamp(state.coat.tangles + 0.05, 0, 1);
    state.coat.wet = clamp(state.coat.wet * 0.4, 0, 1);
    state.coat.fullness += (fullnessFor(state.time.season) - state.coat.fullness) * 0.3;
    state.body.fitness = clamp(state.body.fitness - 0.005, 0, 1);
    state.body.condition = clamp(state.body.condition * 0.99, -1, 1);
    var skills = ["name", "sit", "paw", "spin", "roll", "come"];
    for (var i = 0; i < skills.length; i++) state.training[skills[i]] = clamp(state.training[skills[i]] - 0.012, 0, 1);
    state.training.lastCue = null;
    state.training.lastResult = null;
    state.routines.expectFeed = clamp(state.routines.expectFeed * 0.88, 0, 1);
    state.routines.expectWalk = clamp(state.routines.expectWalk * 0.88, 0, 1);
    state.dog.activity = null;
    state.dog.hold = null;
    state.trust = clamp(state.trust + (bonus > 0 ? 0.02 : 0.008), 0, 1);
    drive(state, "social", -0.1);
    if (state.routines.expectWalk > 0.58 && (state.drives.toilet > 0.35 || state.drives.boredom > 0.45)) {
      setDog(state, "askOut", "stand", "curious", "door");
      state.message = "She is waiting by the door when you come back.";
    } else if (state.routines.expectFeed > 0.58 && state.drives.hunger > 0.42) {
      setDog(state, "beg", "beg", "hungry", "bowl");
      state.message = "She is sitting by her bowl when you come back.";
    } else {
      setDog(state, "seek", state.temperament.excitability > 0.6 ? "bow" : "stand", "playful", "centre");
      state.message = "She trots over, tail wagging hard.";
    }
    state.dog.pace = 0.62;
    state.dog.gait = "trot";
    state.dog.headHeight = 0.68;
    state.dog.tailWag = 0.9;
    state.dog.tailHeight = 0.75;
    state.dog.micro = "lookAround";
    state.dog.clip = "lookAround";
    if (bonus > 0) {
      addMoment(state, "She seemed bigger when you came back.", "return:" + state.visit.count);
      addGrowth(state, bonus, null);
    }
    return true;
  }

  function dispatch(state, action) {
    if (!state || !action || typeof action.type !== "string") return state;
    var type = action.type;
    if (type === "returnVisit") {
      noteBehaviourInterrupt(state, state.dog.intent);
      var annotated = false;
      if (BM.activities && typeof BM.activities.resolve === "function") {
        annotated = BM.activities.resolve(state, action) === true;
      }
      if (!annotated) returnVisit(state);
      if (state.dog.activity && state.dog.activity.kind !== "walk") state.dog.activity = null;
      state.lastAction = { type: type, repeats: 1 };
      clampAll(state);
      refreshExpression(state, false);
      return state;
    }
    var previousType = state.lastAction ? state.lastAction.type : null;
    var previousRepeats = state.lastAction ? state.lastAction.repeats : 0;
    state.visit.actions += 1;
    noteBehaviourInterrupt(state, state.dog.intent);
    if (state.dog.activity) state.dog.activity = null;
    state.dog.hold = null;
    var meaningful = false;
    var handled = false;
    var hookTypes = ["play", "walk", "train", "feed", "treat", "groom", "water", "decorate"];
    if (hookTypes.indexOf(type) >= 0 && BM.activities && typeof BM.activities.resolve === "function") {
      var beforeGrowth = state.growth.points;
      handled = BM.activities.resolve(state, action) === true;
      if (handled) meaningful = state.growth.points > beforeGrowth;
    }
    if (!handled) {
      if (type === "pet") meaningful = pet(state, action);
      else if (type === "feed") meaningful = feed(state, action);
      else if (type === "treat") meaningful = treat(state);
      else if (type === "water") meaningful = water(state);
      else if (type === "groom") meaningful = groom(state, action);
      else if (type === "play") meaningful = play(state, action);
      else if (type === "walk") meaningful = walk(state, action);
      else if (type === "train") meaningful = train(state, action);
      else if (type === "praise") meaningful = praise(state);
      else if (type === "decorate") meaningful = decorate(state, action);
      else if (type === "call") meaningful = callDog(state);
      else if (type === "rest") meaningful = rest(state);
      else {
        setDog(state, "watch", "stand", "curious", null);
        state.message = "She tilts her head.";
        meaningful = false;
      }
    }
    if (state.dog.activity && state.dog.activity.kind !== "walk") state.dog.activity = null;
    if (meaningful) {
      state.visit.meaningful += 1;
      if (state.visit.variedTypes.indexOf(type) < 0) state.visit.variedTypes.push(type);
    }
    state.lastAction = { type: type, repeats: previousType === type ? previousRepeats + 1 : 1 };
    if (["play", "train", "groom", "feed", "treat", "water", "walk", "decorate"].indexOf(type) >= 0) {
      captureHold(state, type);
      if (type === "walk" && state.dog.activity) {
        var activity = state.dog.activity;
        activity.total = Math.max(typeof activity.total === "number" ? activity.total : 0, state.dog.hold.ticks);
        if (typeof activity.step !== "number" || activity.step >= activity.total) activity.step = 0;
      }
    }
    clampAll(state);
    refreshExpression(state, false);
    if (validHold(state.dog.hold) && typeof state.dog.hold.expression === "string") {
      state.dog.expression = state.dog.hold.expression;
    }
    refreshBehaviourHints(state);
    return state;
  }
  BM.dispatch = dispatch;

  function fallbackChoose(state) {
    var d = state.drives;
    var intent = null;
    var spot = "centre";
    var posture = "stand";
    var urgent = false;
    if (d.toilet > 0.78) { intent = "askOut"; spot = "door"; urgent = true; }
    else if (d.thirst > 0.72) { intent = "drink"; spot = "bowl"; urgent = true; }
    else if (d.hunger > 0.78 || (state.routines.expectFeed > 0.7 && d.hunger > 0.5)) { intent = "beg"; spot = "bowl"; posture = "beg"; urgent = true; }
    else if (d.energy < 0.2) { intent = "sleep"; spot = "bed"; posture = "sleep"; urgent = true; }
    else if (d.anxiety > 0.72) { intent = "hide"; spot = state.room.box ? "box" : "bed"; posture = "lie"; }
    else if (d.cleanliness < 0.32) { intent = "groomSelf"; spot = "rug"; posture = "lie"; }
    else if (d.boredom > 0.7 || (state.routines.expectWalk > 0.72 && d.boredom > 0.5)) {
      intent = state.routines.expectWalk > 0.72 && d.toilet > 0.5 ? "askOut" : "play";
      spot = intent === "askOut" ? "door" : "toybox";
      posture = intent === "play" ? "bow" : "stand";
    }
    else if (d.social > 0.75) { intent = "seek"; spot = "centre"; }
    else if (d.curiosity > 0.72) {
      intent = "explore";
      spot = state.room.box && state.preferences.spots.box > 0.3 ? "box" : "window";
    }
    else if (d.energy < 0.38) { intent = "rest"; spot = state.preferences.spots.bed >= state.preferences.spots.rug ? "bed" : "rug"; posture = "lie"; }
    else {
      var r = nextRandom(state);
      if (state.time.weather === "rain" && r < 0.4) { intent = "watch"; spot = "window"; posture = "sit"; }
      else if (r < 0.3) { intent = "watch"; spot = "window"; posture = "sit"; }
      else if (r < 0.55) { intent = "rest"; spot = "rug"; posture = "lie"; }
      else if (r < 0.75) { intent = "explore"; spot = "toybox"; }
      else { intent = "idle"; spot = "centre"; }
    }
    var idleIntents = ["idle", "rest", "watch", "explore", "seek", "groomSelf", "beg", "askOut", "hide"];
    if (!urgent && intent !== state.dog.intent && idleIntents.indexOf(state.dog.intent) >= 0 && nextRandom(state) < 0.55) {
      return;
    }
    var changed = intent !== state.dog.intent;
    state.dog.intent = intent;
    state.dog.hold = { intent: intent, ticks: 0 };
    state.dog.posture = posture;
    state.dog.spot = spot;
    if (changed) {
      if (intent === "play") state.message = "She brings the rope toy.";
      else if (intent === "askOut") state.message = "She waits by the door.";
      else if (intent === "beg") state.message = "She sits by her bowl and stares.";
      else if (intent === "drink") state.message = "She goes to her water bowl.";
      else if (intent === "explore") state.message = spot === "box" ? "She sniffs around the box." : "She sniffs along the window.";
      else if (intent === "seek") state.message = "She comes closer and leans in.";
      else if (intent === "groomSelf") state.message = "She licks her paw clean.";
      else if (intent === "sleep") state.message = "She curls up and falls asleep.";
      else if (intent === "hide") state.message = "She tucks herself somewhere quiet.";
      else if (intent === "rest") state.message = "She settles down to rest.";
      else if (intent === "watch") state.message = "She stares out the window.";
      else if (intent === "idle") state.message = "She watches the room.";
    }
  }

  function finishWalkActivity(state) {
    noteBehaviourInterrupt(state, state.dog.intent);
    state.dog.activity = null;
    state.dog.hold = { intent: state.drives.energy < 0.3 ? "rest" : "idle", ticks: 0 };
    setDog(state, state.drives.energy < 0.3 ? "rest" : "idle",
      state.drives.energy < 0.3 ? "lie" : "stand", "content", "centre");
    state.message = "She is home, panting happily.";
  }

  function tick(state, seconds) {
    if (!state) return state;
    var dt = seconds === undefined ? 1 : Number(seconds);
    if (!isFinite(dt)) dt = 1;
    dt = clamp(dt, 0, 7200);
    if (dt === 0) return state;
    if (state.dog.activity && state.dog.activity.kind !== "walk") state.dog.activity = null;
    ensureImplicitHold(state);
    var holdStep = Math.max(1, Math.round(dt));
    var forceChoose = !!(state.dog.hold && state.dog.hold.ticks === 0 &&
      typeof state.dog.hold.total === "number" && state.dog.hold.total > 0);
    state.tickCount += Math.max(1, Math.round(dt));
    state.time.hour = (state.time.hour + dt / 3600) % 24;
    state.time.weatherTicks -= dt;
    if (state.time.weatherTicks <= 0) {
      var oldWeather = state.time.weather;
      state.time.weather = weatherFor(state, state.time.season);
      state.time.weatherTicks = Math.round(rand(state, 140, 320));
      if (state.time.weather !== oldWeather && state.dog.intent !== "sleep" && !validHold(state.dog.hold)) {
        if (state.time.weather === "rain") state.message = "Rain taps the window.";
        else if (state.time.weather === "snow") state.message = "Snow drifts past the window.";
        else if (state.time.weather === "heat") state.message = "Sun pools on the floor.";
        else state.message = "The light at the window changes.";
      }
    }
    drive(state, "hunger", 0.0006 * dt);
    drive(state, "thirst", (state.time.weather === "heat" ? 0.0013 : 0.0009) * dt);
    drive(state, "boredom", 0.0012 * dt);
    drive(state, "curiosity", 0.00045 * dt);
    drive(state, "social", 0.0008 * dt);
    drive(state, "toilet", 0.0007 * dt);
    drive(state, "cleanliness", -0.00018 * dt);
    state.drives.anxiety += (0.16 - state.drives.anxiety) * Math.min(1, dt * 0.01);
    state.drives.comfort += (0.58 - state.drives.comfort) * Math.min(1, dt * 0.006);
    if (state.coat.wet > 0.5) drive(state, "comfort", -0.0004 * dt);
    state.coat.wet = clamp(state.coat.wet - 0.0015 * dt, 0, 1);
    state.coat.tangles = clamp(state.coat.tangles + 0.00008 * dt, 0, 1);
    if (state.routines.feeds > 0) state.routines.expectFeed = clamp(state.routines.expectFeed + 0.00025 * dt * (1 - state.routines.expectFeed), 0, 1);
    if (state.routines.walks > 0) state.routines.expectWalk = clamp(state.routines.expectWalk + 0.00025 * dt * (1 - state.routines.expectWalk), 0, 1);

    intentDriveEffects(state, dt);
    if (validHold(state.dog.hold)) {
      var hold = state.dog.hold;
      if (strongInterrupt(state, hold) || holdStep > hold.ticks) {
        state.dog.hold = { intent: hold.intent, ticks: 0 };
        state.dog.activity = null;
        forceChoose = true;
      } else if (hold.intent !== "sleep") {
        hold.ticks -= holdStep;
        var holdAge = (typeof hold.total === "number" ? hold.total : hold.ticks + holdStep) - hold.ticks;
        applyHold(state, hold, holdAge);
        if (state.dog.activity) {
          state.dog.activity.step = (typeof state.dog.activity.step === "number" ? state.dog.activity.step : 0) + holdStep;
          drive(state, "energy", -0.002 * dt);
          drive(state, "hunger", 0.0008 * dt);
          state.dog.posture = "walk";
          state.dog.x = clamp(state.dog.x + state.dog.facing * 0.08 * Math.min(dt, 3), 0.05, 0.95);
          if (state.dog.x > 0.9) state.dog.facing = -1;
          if (state.dog.x < 0.1) state.dog.facing = 1;
          if (hold.ticks <= 0 ||
              state.dog.activity.step >= state.dog.activity.total) {
            finishWalkActivity(state);
          }
        } else {
          if (state.dog.intent === "rest") drive(state, "energy", 0.0016 * dt);
          else if (["play", "fetch", "tug", "walk", "hike"].indexOf(state.dog.intent) >= 0) drive(state, "energy", -0.0025 * dt);
          else drive(state, "energy", -0.00055 * dt);
          if (state.dog.intent === "drink") drive(state, "thirst", -0.012 * dt);
          moveDog(state, dt);
          if (state.dog.posture === "walk" && hold.posture !== "walk" && hold.posture !== "stand") {
            state.dog.posture = hold.posture;
          }
        }
        clampAll(state);
        if (typeof hold.expression === "string") state.dog.expression = hold.expression;
        if (typeof hold.message === "string" && hold.message) state.message = hold.message;
        refreshBehaviourHints(state);
        return state;
      }
    }

    if (state.dog.activity) {
      var activity = state.dog.activity;
      activity.step += Math.max(1, Math.round(dt / 2));
      drive(state, "energy", -0.002 * dt);
      drive(state, "hunger", 0.0008 * dt);
      state.dog.intent = activity.kind === "walk" ? "walk" : state.dog.intent;
      state.dog.posture = "walk";
      state.dog.x = clamp(state.dog.x + state.dog.facing * 0.08 * Math.min(dt, 3), 0.05, 0.95);
      if (state.dog.x > 0.9) state.dog.facing = -1;
      if (state.dog.x < 0.1) state.dog.facing = 1;
      if (activity.step >= activity.total) {
        finishWalkActivity(state);
      }
      clampAll(state);
      refreshExpression(state, true);
      refreshBehaviourHints(state);
      return state;
    }

    if (state.dog.intent === "sleep") {
      drive(state, "energy", 0.0045 * dt);
      drive(state, "comfort", 0.001 * dt);
      drive(state, "anxiety", -0.001 * dt);
      if (BM.behaviour && typeof BM.behaviour.chooseIntent === "function") {
        BM.behaviour.chooseIntent(state, dt);
        clampAll(state);
        refreshExpression(state, true);
        return state;
      }
      state.dog.posture = "sleep";
      if (state.drives.energy > 0.88 || state.drives.hunger > 0.92 || state.drives.thirst > 0.92 || state.drives.toilet > 0.92) {
        state.dog.hold = { intent: "idle", ticks: 0 };
        setDog(state, "idle", "stand", "sleepy", state.dog.spot);
        state.message = "She stretches and yawns.";
      }
      moveDog(state, dt);
      clampAll(state);
      refreshExpression(state, true);
      return state;
    }

    if (state.dog.intent === "rest") drive(state, "energy", 0.0016 * dt);
    else if (["play", "fetch", "tug", "walk", "hike"].indexOf(state.dog.intent) >= 0) drive(state, "energy", -0.0025 * dt);
    else drive(state, "energy", -0.00055 * dt);
    if (state.dog.intent === "drink") drive(state, "thirst", -0.012 * dt);
    if (state.dog.intent === "groomSelf") {
      drive(state, "cleanliness", 0.004 * dt);
      state.coat.dirt = clamp(state.coat.dirt - 0.002 * dt, 0, 1);
      state.coat.tangles = clamp(state.coat.tangles - 0.001 * dt, 0, 1);
    }

    var transient = ["eat", "drink", "groomed", "bath", "train", "play", "fetch", "tug", "puzzle", "hide"];
    var shouldChoose = forceChoose || transient.indexOf(state.dog.intent) < 0 ||
      nextRandom(state) < Math.min(0.85, 0.22 * dt);
    if (BM.behaviour && typeof BM.behaviour.chooseIntent === "function") {
      BM.behaviour.chooseIntent(state, dt);
    } else if (shouldChoose) {
      fallbackChoose(state);
      refreshBehaviourHints(state);
    }
    if (!(BM.behaviour && typeof BM.behaviour.chooseIntent === "function")) moveDog(state, dt);
    state.dog.gazeX = clamp(state.dog.gazeX + rand(state, -0.1, 0.1), -1, 1);
    var gazeTarget = state.dog.posture === "lie" || state.dog.posture === "sleep" ? 0.2 : -0.1;
    state.dog.gazeY += (gazeTarget - state.dog.gazeY) * Math.min(1, dt * 0.2);
    clampAll(state);
    refreshExpression(state, true);
    return state;
  }
  function moveDog(state, dt) {
    var target = spotX(state, state.dog.spot);
    var diff = target - state.dog.x;
    var pace = typeof state.dog.pace === "number" ? state.dog.pace : null;
    if (Math.abs(diff) > 0.01) {
      state.dog.facing = diff > 0 ? 1 : -1;
      var rate = pace === null ? 0.02 + 0.07 * dt : (0.012 + pace * 0.15) * dt;
      var step = Math.min(Math.abs(diff), rate);
      if (pace !== null && pace <= 0.02 && !state.dog.activity) step = 0;
      state.dog.x = clamp(state.dog.x + (diff > 0 ? step : -step), 0, 1);
      if (state.dog.posture === "stand" && Math.abs(diff) > 0.15 && step > 0) {
        state.dog.posture = pace !== null && pace >= 0.78 ? "run" : "walk";
      }
    } else if (state.dog.posture === "walk" && !state.dog.activity &&
        !(state.behaviour && state.behaviour.phase)) {
      state.dog.posture = "stand";
    }
  }
  BM.tick = tick;

  function observe(state) {
    var d = state.drives;
    var intent = state.dog.intent;
    var posture = state.dog.posture;
    var status;
    if (state.dog.phase === "wake" || state.dog.phase === "getup") status = "She is waking up slowly, stretching as she goes.";
    else if (state.dog.phase === "settle") status = "She is circling and settling into her spot.";
    else if (state.dog.activity || intent === "walk" || intent === "hike") status = "She is out, nose working the whole way.";
    else if (intent === "sleep") status = posture === "walk" ? "She is heading to a soft place to sleep." : "She is asleep, breathing slowly.";
    else if (intent === "fetch") status = posture === "run" || posture === "bow" ?
      "She is playing fetch and watching for the next throw." : "She is watching the toy.";
    else if (intent === "tug") status = "She is tugging at the rope toy.";
    else if (intent === "puzzle") status = "She is working at the puzzle toy.";
    else if (intent === "play") status = "She is ready to play.";
    else if (intent === "train") status = posture === "lie" || posture === "sleep" ?
      "She is lying down instead of training." :
      (posture === "roll" || posture === "run" ? "She is doing her trick." : "She is watching for the next cue.");
    else if (intent === "eat") status = posture === "walk" ? "She is heading to her bowl." :
      (state.dog.spot === "bowl" ? "She is by her bowl, focused on food." : "She is focused on the food.");
    else if (intent === "drink") status = posture === "walk" ? "She is heading to her water bowl." : "She is by her water bowl.";
    else if (intent === "beg") status = posture === "walk" ? "She is heading to her bowl." :
      (state.dog.spot === "bowl" ? "She is sitting hopefully by her bowl." : "She is hoping for another treat.");
    else if (intent === "groomed") status = "She is settling while you groom her.";
    else if (intent === "bath") status = "She is damp from the bath and shaking off now and then.";
    else if (intent === "hide") status = "She is tucked into her hiding spot.";
    else if (intent === "askOut") status = posture === "walk" ? "She is heading to the door." : "She is waiting by the door.";
    else if (intent === "seek") status = posture === "walk" || posture === "run" ? "She is coming over to you." : "She is staying close to you.";
    else if (intent === "watch") status = posture === "walk" ? "She is heading to the window." : "She is watching out the window.";
    else if (intent === "explore") status = "She is sniffing around, curious.";
    else if (intent === "groomSelf") status = posture === "walk" ? "She is finding a spot to groom her coat." : "She is grooming her coat.";
    else if (intent === "rest") status = posture === "walk" ? "She is heading to a soft place." : "She is settled and resting.";
    else if (intent === "idle" && posture === "walk") status = "She is padding across the room.";
    else if (state.coat.wet > 0.6) status = "She is damp and shaking off now and then.";
    else if (state.coat.dirt > 0.55) status = "Her paws are muddy and her coat needs a brush.";
    else if (d.toilet > 0.78) status = "She keeps looking at the door.";
    else if (d.thirst > 0.72) status = "She keeps glancing at her water bowl.";
    else if (d.hunger > 0.72) status = "She is hoping for food.";
    else if (d.anxiety > 0.68) status = "She seems unsettled and stays close.";
    else if (d.energy < 0.25) status = "She is sleepy and looking for a soft place.";
    else if (d.boredom > 0.68) status = "She is looking for a game.";
    else if (d.cleanliness < 0.35) status = "Her coat could use a brush.";
    else if (d.comfort > 0.72) status = "She seems settled and content.";
    else status = "She is watching the room.";
    return {
      status: status,
      stage: stageFor(state),
      intent: state.dog.intent,
      expression: state.dog.expression,
      posture: state.dog.posture,
      spot: state.dog.spot,
      message: state.message,
      pace: typeof state.dog.pace === "number" ? state.dog.pace : 0,
      gait: state.dog.gait || "still",
      headHeight: typeof state.dog.headHeight === "number" ? state.dog.headHeight : 0.6,
      tailWag: typeof state.dog.tailWag === "number" ? state.dog.tailWag : 0.3,
      tailHeight: typeof state.dog.tailHeight === "number" ? state.dog.tailHeight : 0.5,
      micro: state.dog.micro || null,
      phase: state.dog.phase || null,
      clip: state.dog.clip || null
    };
  }
  BM.observe = observe;

  if (typeof window !== "undefined") window.BM = BM;
  if (typeof module !== "undefined" && module.exports) module.exports = BM;
})();
