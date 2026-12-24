(function () {
  var BM = (typeof window !== "undefined" && window.BM) || (typeof globalThis !== "undefined" && globalThis.BM) || {};
  if (typeof window !== "undefined") window.BM = BM;
  if (typeof globalThis !== "undefined") globalThis.BM = BM;

  function obj(value) {
    return value && typeof value === "object" ? value : {};
  }
  function num(value, fallback) {
    return typeof value === "number" && isFinite(value) ? value : fallback;
  }
  function clamp(value, min, max) {
    if (typeof BM.clamp === "function") return BM.clamp(value, min, max);
    return Math.max(min, Math.min(max, value));
  }
  function unit(value, fallback) {
    return clamp(num(value, fallback), 0, 1);
  }
  function signed(value, fallback) {
    return clamp(num(value, fallback), -1, 1);
  }
  function rand(state) {
    if (typeof BM.nextRandom === "function") return clamp(BM.nextRandom(state), 0, 0.999999);
    var seed = num(state.rngState, num(state.seed, 1234567));
    seed = (seed * 1103515245 + 12345) % 2147483648;
    if (seed < 0) seed += 2147483648;
    state.rngState = seed;
    return seed / 2147483648;
  }
  function present(room, key) {
    if (!(key in room)) return true;
    var value = room[key];
    return value !== false && value !== null && value !== 0 && value !== "" && value !== "none";
  }
  function parts(state) {
    state = obj(state);
    var drives = obj(state.drives);
    var temperament = obj(state.temperament);
    var preferences = obj(state.preferences);
    var time = obj(state.time);
    var coat = obj(state.coat);
    var body = obj(state.body);
    var routines = obj(state.routines);
    var memory = obj(state.memory);
    return {
      state: state,
      dog: obj(state.dog),
      room: obj(state.room),
      flags: obj(memory.flags),
      training: obj(state.training),
      inventory: obj(state.inventory),
      spotPrefs: obj(preferences.spots),
      toyPrefs: obj(preferences.toys),
      foodPrefs: obj(preferences.foods),
      zonePrefs: obj(preferences.zones),
      hour: clamp(num(time.hour, 12), 0, 23),
      season: typeof time.season === "string" ? time.season : "spring",
      weather: typeof time.weather === "string" ? time.weather : "clear",
      hunger: unit(drives.hunger, 0.45),
      thirst: unit(drives.thirst, 0.4),
      energy: unit(drives.energy, 0.65),
      boredom: unit(drives.boredom, 0.4),
      curiosity: unit(drives.curiosity, 0.45),
      comfort: unit(drives.comfort, 0.65),
      social: unit(drives.social, 0.5),
      anxiety: unit(drives.anxiety, 0.25),
      cleanliness: unit(drives.cleanliness, 0.8),
      toilet: unit(drives.toilet, 0.3),
      boldness: unit(temperament.boldness, 0.5),
      foodDrive: unit(temperament.foodDrive, 0.5),
      sociability: unit(temperament.sociability, 0.5),
      independence: unit(temperament.independence, 0.5),
      excitability: unit(temperament.excitability, 0.5),
      sensitivity: unit(temperament.sensitivity, 0.5),
      dirt: unit(coat.dirt, 0),
      wet: unit(coat.wet, 0),
      tangles: unit(coat.tangles, 0),
      fullness: unit(coat.fullness, 0.5),
      condition: signed(body.condition, 0),
      fitness: unit(body.fitness, 0.5),
      trust: unit(state.trust, 0.5),
      expectFeed: unit(routines.expectFeed, 0),
      expectWalk: unit(routines.expectWalk, 0),
      stage: num(obj(state.growth).points, 0) >= 28 ? "adult" : (num(obj(state.growth).points, 0) >= 12 ? "young" : "puppy"),
      fatigue: unit(obj(state.behaviour).fatigue, 0),
      feeds: Math.max(0, num(routines.feeds, 0)),
      walks: Math.max(0, num(routines.walks, 0))
    };
  }
  function bedPresent(p) {
    return present(p.room, "bedSpot");
  }
  function spotAvailable(p, spot) {
    if (spot === "bed") return bedPresent(p);
    if (spot === "rug") return present(p.room, "rug");
    if (spot === "box") return present(p.room, "box");
    if (spot === "toybox") return present(p.room, "toyBox");
    if (spot === "bowl") return present(p.room, "bowl");
    return true;
  }
  function spotPref(p, spot) {
    return signed(p.spotPrefs[spot], 0);
  }
  function bestSpotPref(p) {
    var spots = ["bed", "rug", "window", "box", "toybox"];
    var best = -1;
    for (var i = 0; i < spots.length; i++) {
      if (spotAvailable(p, spots[i])) best = Math.max(best, spotPref(p, spots[i]));
    }
    return best === -1 ? 0 : best;
  }
  function bestToy(p) {
    var toys = ["ball", "rope", "puzzle", "stick"];
    var best = "ball";
    var bestScore = -10;
    for (var i = 0; i < toys.length; i++) {
      var score = signed(p.toyPrefs[toys[i]], 0);
      if (toys[i] === "stick" && (p.flags.favouriteStick || p.inventory.stick)) score += 0.55;
      if (score > bestScore) {
        bestScore = score;
        best = toys[i];
      }
    }
    return { id: best, score: bestScore };
  }
  function toyLabel(id) {
    if (id === "rope") return "the rope toy";
    if (id === "puzzle") return "the puzzle toy";
    if (id === "stick") return "her stick";
    return "the ball";
  }
  function skillAverage(p) {
    var cues = ["name", "sit", "paw", "spin", "roll", "come"];
    var total = 0;
    for (var i = 0; i < cues.length; i++) total += unit(p.training[cues[i]], 0);
    return total / cues.length;
  }
  function context(p) {
    var night = p.hour >= 22 || p.hour < 6 ? 1 : (p.hour >= 20 || p.hour < 7 ? 0.5 : 0);
    var morning = p.hour >= 6 && p.hour < 10 ? 1 : 0;
    var evening = p.hour >= 17 && p.hour < 22 ? 1 : 0;
    var midday = p.hour >= 11 && p.hour < 16 ? 1 : 0;
    var cold = p.season === "winter" || p.weather === "snow" ? 1 : 0;
    var hot = p.weather === "heat" || (p.season === "summer" && midday) ? 1 : 0;
    return { night: night, morning: morning, evening: evening, midday: midday, cold: cold, hot: hot };
  }

  function validHold(hold) {
    return !!hold && typeof hold === "object" && typeof hold.intent === "string" &&
      typeof hold.ticks === "number" && isFinite(hold.ticks) && hold.ticks > 0;
  }
  function heldIntent(intent) {
    return ["fetch", "tug", "puzzle", "play", "hide", "train", "eat", "drink", "beg", "groomed", "bath", "walk", "hike", "askOut"].indexOf(intent) >= 0;
  }
  function holdDuration(intent) {
    if (["fetch", "tug", "puzzle", "play", "hide", "walk", "hike"].indexOf(intent) >= 0) return 5;
    if (intent === "drink" || intent === "askOut") return 3;
    return 4;
  }
  function mappedScoreKey(intent) {
    if (intent === "fetch" || intent === "tug" || intent === "puzzle") return "play";
    if (intent === "groomed" || intent === "bath") return "groomSelf";
    if (intent === "walk" || intent === "hike") return "explore";
    return intent;
  }
  function captureHold(state) {
    var dog = obj(state.dog);
    var ticks = holdDuration(dog.intent);
    var perf = obj(dog.performance);
    if (typeof perf.holdTicks === "number" && isFinite(perf.holdTicks)) {
      ticks = Math.max(ticks, clamp(Math.round(perf.holdTicks), 0, 60));
    } else if (typeof perf.durationMs === "number" && isFinite(perf.durationMs)) {
      ticks = Math.max(ticks, clamp(Math.ceil(perf.durationMs / 1000), 0, 60));
    }
    dog.hold = {
      action: null,
      intent: dog.intent,
      posture: dog.posture,
      expression: dog.expression,
      spot: dog.spot,
      message: state.message,
      ticks: ticks,
      total: ticks
    };
    return dog.hold;
  }
  function strongInterrupt(p, hold) {
    var intent = hold.intent;
    if (p.toilet >= 0.92 && ["walk", "hike", "askOut"].indexOf(intent) < 0) return true;
    if (p.thirst >= 0.95 && ["drink", "eat", "walk", "hike"].indexOf(intent) < 0) return true;
    if (p.hunger >= 0.96 && ["eat", "beg", "drink"].indexOf(intent) < 0) return true;
    if (p.energy <= 0.07 && ["rest", "sleep", "eat", "drink", "groomed", "bath"].indexOf(intent) < 0) return true;
    if (p.anxiety >= 0.93 && ["hide", "groomed", "bath", "seek", "rest"].indexOf(intent) < 0) return true;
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
    return hold.intent;
  }

  function scoreIntents(state) {
    var p = parts(state);
    var c = context(p);
    var toy = bestToy(p);
    var toyReady = present(p.room, "toyBox") || p.inventory.stick || p.flags.favouriteStick;
    var blanket = present(p.room, "blanket") ? 1 : 0;
    var learnedFeed = Math.min(p.feeds, 24) / 24 * 0.25;
    var learnedWalk = Math.min(p.walks, 24) / 24 * 0.3;
    var restSpot = bestSpotPref(p);
    var scores = {};
    scores.idle = 0.3 + p.comfort * 0.2 + p.independence * 0.1 - p.boredom * 0.3 - p.toilet * 0.35 - p.thirst * 0.2;
    scores.rest = 0.12 + (1 - p.energy) * 0.95 + p.comfort * 0.25 + c.night * 0.35 + c.cold * (0.18 + (1 - p.fullness) * 0.15) + c.hot * p.fullness * 0.2 + blanket * 0.12 + restSpot * 0.22 + Math.max(0, p.condition) * 0.15 - p.boredom * 0.38 - p.anxiety * 0.25 - p.toilet * 0.45 - p.wet * 0.15;
    scores.sleep = -0.12 + (1 - p.energy) * 1.55 + c.night * 0.85 + p.comfort * 0.3 + c.cold * 0.22 + (p.weather === "rain" ? 0.22 : 0) + blanket * 0.1 + restSpot * 0.15 - p.boredom * 0.32 - p.toilet * 0.75 - p.thirst * 0.38 - p.hunger * 0.28 - p.anxiety * 0.2;
    if (p.dog.intent === "sleep") {
      scores.sleep += 1.15 - Math.max(0, p.energy - 0.82) * 3.2 - Math.max(0, p.toilet - 0.75) * 1.6;
    }
    if (p.energy > 0.92 && !c.night) scores.sleep -= 0.85;
    scores.play = -0.05 + p.boredom * 0.88 + p.energy * 0.55 + p.curiosity * 0.25 + p.excitability * 0.38 + p.boldness * 0.15 + toy.score * 0.32 + p.social * 0.22 + p.fitness * 0.2 - p.anxiety * 0.38 - Math.max(0, p.condition) * 0.28 - c.hot * (0.3 + p.fullness * 0.2) - (p.weather === "rain" ? 0.16 : 0) + (p.weather === "snow" ? 0.16 : 0) + (p.flags.favouriteStick ? 0.18 : 0) - (toyReady ? 0 : 0.28);
    scores.explore = -0.02 + p.curiosity * 0.92 + p.boredom * 0.35 + p.energy * 0.35 + p.boldness * 0.36 + (present(p.room, "plant") ? 0.12 : 0) + (spotAvailable(p, "box") ? 0.08 : 0) - p.anxiety * 0.32 - p.sensitivity * 0.14 + (p.weather === "clear" ? 0.15 : 0) + (p.weather === "snow" ? 0.1 : 0) - (p.weather === "rain" ? 0.2 : 0) - c.hot * 0.25 + (p.flags.squirrelChase ? 0.25 : 0);
    scores.seek = -0.02 + p.social * 0.95 + p.sociability * 0.42 + p.trust * 0.36 + p.anxiety * (p.trust - 0.3) * 0.7 - p.independence * 0.46 + c.evening * 0.2 + (p.flags.brushTrust ? 0.1 : 0) - (p.trust < 0.25 ? 0.32 : 0);
    scores.watch = 0.02 + p.curiosity * 0.56 + p.anxiety * 0.3 + p.sensitivity * 0.2 + spotPref(p, "window") * 0.3 + (p.weather === "rain" ? 0.36 : 0) + (p.weather === "snow" ? 0.22 : 0) + (p.flags.squirrelChase ? 0.42 : 0) + c.morning * 0.14 + c.evening * 0.14 + (1 - p.energy) * 0.1;
    scores.groomSelf = -0.35 + (1 - p.cleanliness) * 0.72 + p.dirt * 0.56 + p.wet * 0.68 + p.tangles * 0.46 + p.sensitivity * 0.14 - p.social * 0.12;
    scores.drink = -0.35 + p.thirst * 2.25 + p.thirst * p.thirst * 0.5 + c.hot * 0.36 + c.hot * p.fullness * 0.3 + Math.max(0, p.condition) * 0.1 - (spotAvailable(p, "bowl") ? 0 : 0.45);
    scores.eat = -0.3 + p.hunger * 0.72 + p.foodDrive * 0.3 + p.expectFeed * 0.36 + learnedFeed - (spotAvailable(p, "bowl") ? 0 : 0.3);
    scores.beg = -0.22 + p.hunger * 1.28 + p.hunger * p.hunger * 0.42 + p.foodDrive * 0.56 + p.expectFeed * 0.52 + learnedFeed + (p.flags.beggingRewarded ? 0.36 : 0) + Math.max(0, p.condition) * 0.2 + Math.max(0, -p.condition) * 0.18 + p.social * 0.16 - (spotAvailable(p, "bowl") ? 0 : 0.2);
    scores.askOut = -0.25 + p.toilet * 2.0 + p.toilet * p.toilet * 0.6 + p.expectWalk * 0.78 + learnedWalk + (p.flags.backpackJoy ? 0.3 : 0) + c.morning * 0.26 + p.energy * 0.2 + p.boredom * 0.24 - (p.weather === "rain" ? p.sensitivity * 0.3 : 0) - c.cold * (1 - p.fullness) * 0.16;
    if (p.toilet < 0.2 && p.expectWalk < 0.2) scores.askOut -= 0.45;
    scores.hide = -0.38 + p.anxiety * 0.92 + p.sensitivity * 0.36 + (1 - p.trust) * 0.42 + p.independence * 0.2 + (spotAvailable(p, "box") ? 0.2 + spotPref(p, "box") * 0.25 : 0) + (p.weather === "rain" ? p.anxiety * 0.25 : 0) + (p.flags.bathWary ? 0.08 : 0) - p.social * 0.3 - p.boldness * 0.3;
    scores.train = -0.32 + p.boredom * 0.3 + p.social * 0.26 + p.trust * 0.26 + p.energy * 0.26 + skillAverage(p) * 0.28 - p.anxiety * 0.32 - p.hunger * 0.14;
    scores.rest += 0.55;
    scores.sleep += c.night ? 0.5 : 0.3;
    scores.idle += 0.68;
    scores.watch += 0.24;
    scores.groomSelf += 0.18;
    scores.hide += 0.1;
    scores.explore -= 0.1;
    scores.play -= 0.38;
    scores.seek -= 0.1;
    scores.train -= 0.5;
    if (p.stage === "puppy") {
      scores.play += 0.3; scores.sleep += 0.35; scores.rest += 0.25;
      scores.explore += 0.1; scores.train -= 0.15; scores.seek += 0.12;
    } else if (p.stage === "adult") {
      scores.play -= 0.12; scores.rest += 0.15; scores.watch += 0.1; scores.idle += 0.08;
    }
    scores.play -= c.night * 0.75;
    scores.explore -= c.night * 0.6;
    scores.train -= c.night * 0.6;
    scores.seek -= c.night * 0.35;
    scores.watch -= c.night * 0.3;
    if (c.morning) { scores.explore += 0.16; scores.seek += 0.14; scores.watch += 0.12; }
    if (p.energy < 0.35) {
      scores.play -= (0.35 - p.energy) * 2.4;
      scores.explore -= (0.35 - p.energy) * 1.7;
      scores.train -= (0.35 - p.energy) * 1.8;
      scores.seek -= (0.35 - p.energy) * 0.7;
    }
    if (p.energy < 0.25 && p.toilet < 0.95) scores.askOut -= (0.25 - p.energy) * 2.0;
    if (p.toilet < 0.55) scores.askOut -= (0.55 - p.toilet) * 1.1;
    if (p.hunger < 0.55) scores.beg -= (0.55 - p.hunger) * 1.0;
    if (p.thirst < 0.5) scores.drink -= (0.5 - p.thirst) * 0.9;
    if (p.energy < 0.2 && p.hunger < 0.95) scores.beg -= (0.2 - p.energy) * 1.6;
    if (p.energy > 0.82 && !c.night) { scores.rest -= 0.34; scores.idle -= 0.05; }
    if (p.boredom < 0.35) scores.play -= (0.35 - p.boredom) * 0.85;
    if (p.boredom > 0.72 && p.energy > 0.45) { scores.rest -= 0.4; scores.sleep -= 0.45; }
    scores.play -= p.fatigue * 0.65;
    scores.explore -= p.fatigue * 0.45;
    scores.rest += p.fatigue * 0.5;
    scores.sleep += p.fatigue * 0.35;
    scores.drink += p.fatigue * 0.2;
    var current = p.dog.intent;
    if (current && current !== "sleep") {
      var mapped = mappedScoreKey(current);
      var held = validHold(p.dog.hold) && p.dog.hold.intent === current;
      if (typeof scores[current] === "number") scores[current] += held ? 0.85 : 0.1;
      else if (mapped && typeof scores[mapped] === "number") scores[mapped] += held ? 0.85 : 0.18;
    }
    var keys = Object.keys(scores);
    for (var i = 0; i < keys.length; i++) scores[keys[i]] = clamp(scores[keys[i]], -2, 3);
    return scores;
  }

  function expressionFor(state) {
    var p = parts(state);
    var c = context(p);
    var intent = p.dog.intent || "idle";
    if (validHold(p.dog.hold) && p.dog.hold.intent === intent && typeof p.dog.hold.expression === "string") {
      return p.dog.hold.expression;
    }
    var scores = {};
    scores.content = 0.36 + p.comfort * 0.3 + p.trust * 0.16 - p.anxiety * 0.2 +
      (intent === "groomed" || intent === "eat" || intent === "drink" ? 0.55 : 0) +
      (intent === "walk" || intent === "hike" || intent === "rest" || intent === "seek" ? 0.3 : 0);
    scores.sleepy = (1 - p.energy) * 0.78 + c.night * 0.42 + (intent === "sleep" || intent === "rest" ? 0.52 : 0);
    scores.tired = (1 - p.energy) * 0.92 + Math.max(0, p.condition) * 0.14 + (intent === "walk" || intent === "hike" || intent === "play" || intent === "fetch" ? 0.28 : 0);
    scores.hungry = p.hunger * 0.92 + p.foodDrive * 0.16 + (intent === "beg" || intent === "eat" ? 0.42 : 0);
    scores.playful = p.excitability * 0.28 + p.energy * 0.2 + p.boredom * 0.14 +
      (intent === "play" || intent === "fetch" || intent === "tug" ? 1.05 : 0) +
      (intent === "walk" || intent === "hike" ? 0.55 : 0);
    scores.nervous = p.anxiety * 0.96 + p.sensitivity * 0.2 + (intent === "hide" ? 0.52 : 0) +
      (intent === "bath" ? 0.45 : 0) + (1 - p.trust) * 0.14;
    scores.curious = p.curiosity * 0.82 + (intent === "watch" || intent === "explore" ? 0.46 : 0) +
      (intent === "puzzle" ? 0.65 : 0) + (intent === "train" ? 0.45 : 0) +
      (intent === "askOut" || intent === "seek" ? 0.35 : 0) + p.boldness * 0.08;
    scores.annoyed = p.tangles * 0.36 + p.wet * 0.3 + p.dirt * 0.18 + p.anxiety * 0.16 + (intent === "bath" || intent === "groomed" ? 0.36 : 0);
    scores.proud = p.trust * 0.12 + (intent === "train" ? 0.55 : 0) +
      (intent === "train" && (p.training.lastResult === "success" || p.training.lastResult === "good") ? 0.95 : 0) +
      (intent === "puzzle" && p.training.lastResult === "success" ? 0.4 : 0);
    scores.muddy = p.dirt * 0.92 + p.wet * 0.56;
    var best = "content";
    var bestScore = -10;
    var keys = Object.keys(scores);
    for (var i = 0; i < keys.length; i++) {
      if (scores[keys[i]] > bestScore) {
        bestScore = scores[keys[i]];
        best = keys[i];
      }
    }
    return best;
  }

  function refusalFor(state, action) {
    var p = parts(state);
    var c = context(p);
    var act = obj(action);
    var type = typeof act.type === "string" ? act.type : "";
    if (!type) return null;
    var intent = p.dog.intent || "idle";
    if (p.dog.activity && (type === "feed" || type === "groom" || type === "play" || type === "walk" || type === "train" || type === "rest")) {
      return "She is busy right now.";
    }
    var deepSleep = intent === "sleep" && p.energy < 0.58;
    if (deepSleep && type !== "rest" && type !== "praise" && type !== "decorate" && type !== "returnVisit") {
      var foodPref = signed(p.foodPrefs[act.food], 0);
      var wakesForFood = (type === "feed" || type === "treat") && (p.hunger > 0.76 || (foodPref > 0.6 && p.foodDrive > 0.6));
      var wakesForCall = type === "call" && unit(p.training.name, 0) > 0.65 && p.social > 0.6;
      if (!wakesForFood && !wakesForCall) return "She is fast asleep.";
    }
    if (p.toilet > 0.88 && (type === "train" || type === "play" || type === "groom" || type === "rest")) {
      return "She needs to go out first.";
    }
    if (type === "pet") {
      var zonePref = signed(p.zonePrefs[act.zone], 0);
      if (zonePref < -0.42) {
        if (act.zone === "paw") return "She moves her paw away.";
        if (act.zone === "tail") return "She tucks her tail and steps away.";
        if (act.zone === "belly") return "She rolls back onto her feet.";
        return "She ducks away from your hand.";
      }
      if (act.direction === "against" && p.tangles > 0.45) return "Her coat pulls and she steps away.";
      if (act.speed === "fast" && (p.sensitivity > 0.55 || p.anxiety > 0.55)) return "That is too much fuss for her.";
      if (p.anxiety > 0.8 && p.trust < 0.42) return "She is too tense for that.";
      return null;
    }
    if (type === "feed") {
      var pref = signed(p.foodPrefs[act.food], 0);
      if (pref < -0.45) return "She sniffs it and looks away.";
      if (p.hunger < 0.1 && !(pref > 0.65 && p.foodDrive > 0.65 && p.hunger > 0.04)) return "She is full.";
      if (p.hunger < 0.2 && pref < 0) return "She is full.";
      if (p.condition > 0.72 && p.hunger < 0.36 && (act.food === "cheese" || act.food === "chicken")) return "She has had enough for now.";
      return null;
    }
    if (type === "treat") {
      if (p.hunger < 0.06) return "She is full.";
      if (p.condition > 0.78 && p.hunger < 0.25) return "She has had enough for now.";
      return null;
    }
    if (type === "water") {
      if (p.thirst < 0.07) return "She is not thirsty.";
      return null;
    }
    if (type === "groom") {
      if (act.kind === "bath") {
        if (p.flags.bathWary && p.trust < 0.72) return "She backs away from the bath.";
        if (p.cleanliness > 0.9 && p.dirt < 0.1 && p.wet < 0.1) return "She is already clean.";
        if (p.anxiety > 0.76) return "She is too tense for a bath.";
      }
      if (act.kind === "brush" && p.tangles > 0.65 && p.sensitivity > 0.55 && !p.flags.brushTrust) return "She pulls away from the brush.";
      if (act.kind === "nails" && (p.trust < 0.36 || p.anxiety > 0.66)) return "She tucks her paws under her.";
      if (act.kind === "dry" && p.wet < 0.1) return "Her coat is already dry.";
      if (act.kind === "paws" && p.dirt < 0.1 && p.wet < 0.1) return "Her paws are clean.";
      if (act.kind === "paws" && p.fitness < 0.25 && p.energy < 0.35) return "Her paws look sore.";
      return null;
    }
    if (type === "play") {
      if (p.energy < 0.18) return "She would rather nap.";
      if (p.anxiety > 0.82) return "She would rather stay close.";
      var toyForKind = act.kind === "fetch" ? "ball" : act.kind === "tug" ? "rope" : act.kind === "puzzle" ? "puzzle" : "";
      if (toyForKind && signed(p.toyPrefs[toyForKind], 0) < -0.45) return "She looks at " + toyLabel(toyForKind) + " and sits down.";
      if (act.kind === "hide" && p.anxiety > 0.56) return "She does not want to be left alone.";
      if (act.kind === "puzzle" && p.curiosity < 0.16 && p.boredom < 0.2) return "She sniffs the puzzle and wanders off.";
      if (p.curiosity > 0.86 && p.flags.squirrelChase) return "She is fixed on the window.";
      return null;
    }
    if (type === "walk") {
      if (p.energy < 0.15) return "She would rather nap.";
      if (act.route === "stream" && p.flags.streamScare) return "She will not go near the stream.";
      if (c.hot && p.fullness > 0.66) return "It is too warm for her in that coat.";
      if (p.weather === "rain" && p.sensitivity > 0.7 && p.anxiety > 0.5) return "She balks at the rain.";
      if (act.route === "trail" && p.fitness < 0.26 && p.condition > 0.45) return "Her paws look sore.";
      if (p.anxiety > 0.86 && p.boldness < 0.32) return "She hangs back by the door.";
      return null;
    }
    if (type === "train") {
      if (p.energy < 0.2) return "She would rather nap.";
      if (p.anxiety > 0.76) return "She is too tense to learn.";
      if (p.curiosity > 0.82 || (p.flags.squirrelChase && intent === "watch")) return "She keeps looking toward the window.";
      if (p.hunger > 0.9) return "She keeps looking at her bowl.";
      if (p.thirst > 0.9) return "She needs a drink first.";
      return null;
    }
    if (type === "rest") {
      if (p.boredom > 0.72 && p.energy > 0.45) return "She is too restless to settle.";
      if (p.anxiety > 0.72) return "She cannot settle yet.";
      if (p.expectWalk > 0.78 && p.toilet > 0.4) return "She is waiting by the door.";
      if (p.curiosity > 0.87) return "She keeps listening to the room.";
      return null;
    }
    if (type === "call") {
      if (p.curiosity > 0.82 && unit(p.training.name, 0) < 0.45) return "She hears you and keeps sniffing.";
      if (p.independence > 0.82 && p.social < 0.25) return "She looks over, then goes back to her spot.";
      return null;
    }
    return null;
  }

  function spotX(p, spot) {
    if (spot === "door") return 0.08;
    if (spot === "window") return 0.22;
    if (spot === "box") return 0.66;
    if (spot === "toybox") return 0.78;
    if (spot === "bowl") return 0.9;
    if (spot === "bed") {
      var where = p.room.bedSpot;
      if (where === "door") return 0.14;
      if (where === "window") return 0.24;
      if (where === "rug" || where === "centre") return 0.46;
      if (where === "box") return 0.64;
      if (where === "toybox") return 0.76;
      if (where === "bowl") return 0.86;
      if (where === "left") return 0.18;
      if (where === "right") return 0.82;
      return 0.34;
    }
    return 0.5;
  }
  function addSpot(weights, p, spot, base) {
    if (!spotAvailable(p, spot)) return;
    var weight = base + spotPref(p, spot) * 0.55;
    var recentSpots = obj(p.state.behaviour).recentSpots;
    if (Array.isArray(recentSpots)) {
      for (var i = 0; i < recentSpots.length; i++) {
        if (recentSpots[i] === spot) weight *= 0.55 + 0.09 * i;
      }
    }
    weights[spot] = Math.max(0.02, (weights[spot] || 0) + weight);
  }
  function pickWeighted(state, weights) {
    var keys = Object.keys(weights);
    var total = 0;
    var i;
    for (i = 0; i < keys.length; i++) total += weights[keys[i]];
    if (!keys.length || total <= 0) return "centre";
    var roll = rand(state) * total;
    for (i = 0; i < keys.length; i++) {
      roll -= weights[keys[i]];
      if (roll <= 0) return keys[i];
    }
    return keys[keys.length - 1];
  }
  function pickSpot(state, p, intent) {
    var c = context(p);
    var weights = {};
    var blanket = present(p.room, "blanket") ? 1 : 0;
    if (intent === "rest" || intent === "sleep") {
      var bedWeight = 0.72 + blanket * 0.3 + c.cold * 0.3 + p.independence * 0.14;
      if (spotPref(p, "bed") < 0.08) bedWeight *= 0.42;
      addSpot(weights, p, "bed", bedWeight);
      addSpot(weights, p, "rug", 0.52 + blanket * 0.18 + c.hot * 0.34 + p.social * 0.16 + p.trust * 0.1);
      addSpot(weights, p, "box", 0.3 + p.anxiety * 0.42 + p.independence * 0.22 + c.cold * 0.18);
      addSpot(weights, p, "window", 0.22 + (p.season === "spring" || p.season === "autumn" ? 0.14 : 0) + c.hot * 0.1);
      addSpot(weights, p, "toybox", 0.08 + p.boredom * 0.1);
      if (p.dog.intent === intent && weights[p.dog.spot]) weights[p.dog.spot] += 0.55;
      return pickWeighted(state, weights);
    }
    if (intent === "watch") {
      addSpot(weights, p, "window", 0.78 + (p.weather === "rain" || p.weather === "snow" ? 0.4 : 0) + (p.flags.squirrelChase ? 0.45 : 0));
      addSpot(weights, p, "door", 0.34 + p.expectWalk * 0.4);
      addSpot(weights, p, "rug", 0.3);
      addSpot(weights, p, "centre", 0.24);
      return pickWeighted(state, weights);
    }
    if (intent === "hide") {
      addSpot(weights, p, "box", 0.85 + p.anxiety * 0.4);
      addSpot(weights, p, "bed", 0.34 + blanket * 0.2);
      addSpot(weights, p, "toybox", 0.24);
      addSpot(weights, p, "rug", 0.12);
      return pickWeighted(state, weights);
    }
    if (intent === "explore") {
      addSpot(weights, p, "window", 0.42 + p.curiosity * 0.25);
      addSpot(weights, p, "box", 0.4 + p.boldness * 0.2);
      addSpot(weights, p, "toybox", 0.38 + p.boredom * 0.2);
      addSpot(weights, p, "centre", 0.34);
      addSpot(weights, p, "door", 0.2 + p.expectWalk * 0.3);
      return pickWeighted(state, weights);
    }
    if (intent === "groomSelf") {
      addSpot(weights, p, "rug", 0.55);
      addSpot(weights, p, "bed", 0.36 + blanket * 0.12);
      addSpot(weights, p, "centre", 0.34);
      return pickWeighted(state, weights);
    }
    if (intent === "idle") {
      addSpot(weights, p, "centre", 0.5);
      addSpot(weights, p, "rug", 0.42 + p.comfort * 0.15);
      addSpot(weights, p, "window", 0.3 + p.curiosity * 0.2);
      addSpot(weights, p, "bed", 0.2);
      return pickWeighted(state, weights);
    }
    if (intent === "beg" || intent === "eat" || intent === "drink") return spotAvailable(p, "bowl") ? "bowl" : "centre";
    if (intent === "askOut") return "door";
    return "centre";
  }
  function postureFor(p, intent) {
    if (intent === "sleep") return "sleep";
    if (intent === "rest" || intent === "hide") return "lie";
    if (intent === "play") return p.boredom > 0.45 || p.excitability > 0.6 ? "bow" : "stand";
    if (intent === "explore") return "walk";
    if (intent === "seek") return p.social > 0.65 && p.energy < 0.45 ? "sit" : "stand";
    if (intent === "watch") return p.anxiety > 0.55 ? "stand" : "sit";
    if (intent === "groomSelf") return p.wet > 0.35 || p.dirt > 0.45 ? "lie" : "sit";
    if (intent === "beg") return p.flags.beggingRewarded || p.foodDrive > 0.68 ? "beg" : "sit";
    if (intent === "train") return "sit";
    if (intent === "idle") return p.energy < 0.5 ? "sit" : "stand";
    return "stand";
  }

  var DWELL = {
    sleep: [170, 420], rest: [50, 150], hide: [45, 120], idle: [22, 60], watch: [30, 90],
    groomSelf: [20, 50], explore: [18, 45], play: [14, 38], seek: [12, 32], train: [14, 34],
    beg: [16, 42], askOut: [20, 55], drink: [8, 20], eat: [6, 16]
  };
  var COOLDOWN = {
    sleep: 25, rest: 12, hide: 35, idle: 8, watch: 14, groomSelf: 45, explore: 30, play: 55,
    seek: 35, train: 70, beg: 48, askOut: 42, drink: 40, eat: 45
  };
  var MICRO = {
    sleep: [["sleepBreath", "sleep", "sleep", 0], ["sleepBreath", "sleep", "sleep", 0], ["dreamTwitch", "dreamTwitch", "sleep", 0], ["earFlick", "earFlick", "sleep", 0], ["sigh", "sleep", "sleep", 0]],
    rest: [["headDown", "idleLie", "lie", 0], ["headUp", "idleLie", "lie", 0], ["lookAround", "lookAround", "lie", 0], ["earFlick", "earFlick", "lie", 0], ["sigh", "idleLie", "lie", 0], ["sniffAir", "sniffAir", "lie", 0], ["shiftWeight", "idleLie", "lie", 0]],
    hide: [["headDown", "idleLie", "lie", 0], ["earFlick", "earFlick", "lie", 0], ["lookAround", "lookAround", "lie", 0]],
    idle: [["lookAround", "lookAround", "stand", 0], ["sniffGround", "sniffGround", "stand", 0], ["headTilt", "headTilt", "sit", 0], ["earFlick", "earFlick", "stand", 0], ["sniffAir", "sniffAir", "stand", 0], ["sitWatch", "idleSit", "sit", 0]],
    watch: [["watch", "watch", "sit", 0], ["earFlick", "earFlick", "sit", 0], ["headTilt", "headTilt", "sit", 0], ["standWatch", "watch", "stand", 0], ["sniffAir", "sniffAir", "stand", 0]],
    groomSelf: [["groomSelf", "groomSelf", null, 0], ["scratch", "scratch", "sit", 0], ["groomSelf", "groomSelf", null, 0], ["shakeOff", "shakeOff", "stand", 0]],
    explore: [["sniffGround", "sniffGround", "stand", 0], ["amble", "explore", "walk", 1], ["sniffAir", "sniffAir", "stand", 0], ["amble", "explore", "walk", 1], ["lookAround", "lookAround", "stand", 0], ["sniffGround", "sniffGround", "stand", 0]],
    play: [["playBow", "playBow", "bow", 0], ["bound", "bound", "run", 3], ["pronk", "pronk", "run", 3], ["pounce", "pounce", "bow", 2], ["bringToy", "bringToy", "stand", 1], ["bound", "bound", "run", 3]],
    seek: [["comeOver", "seek", "walk", 2], ["lookAround", "lookAround", "stand", 0], ["headTilt", "headTilt", "sit", 0], ["leanClose", "idleStand", "stand", 0]],
    train: [["train", "train", "sit", 0], ["headTilt", "headTilt", "sit", 0], ["pawRaise", "pawRaise", "sit", 0]],
    beg: [["waitBowl", "waitBowl", "sit", 0], ["pawRaise", "pawRaise", "beg", 0], ["lookAround", "lookAround", "sit", 0], ["waitBowl", "waitBowl", "sit", 0]],
    askOut: [["waitDoor", "waitDoor", "stand", 0], ["paceDoor", "pace", "walk", 1], ["lookAround", "lookAround", "stand", 0], ["waitDoor", "waitDoor", "stand", 0]],
    drink: [["drink", "drink", "stand", 0], ["sniffGround", "sniffGround", "stand", 0]],
    eat: [["eatFood", "eatFood", "stand", 0], ["sniffGround", "sniffGround", "stand", 0], ["waitBowl", "waitBowl", "sit", 0]]
  };
  var WAKE_STEPS = [
    ["earFlick", "earFlick", 1.2, "One ear flicks."],
    ["eyesOpen", "headTilt", 1.4, null],
    ["headLift", "lookAround", 1.8, "She lifts her head slowly."],
    ["yawn", "yawn", 2.2, "She yawns wide."],
    ["stretch", "wakeStretch", 2.6, "She stretches her front legs out."],
    ["shake", "shakeOff", 1.8, "She shakes herself awake."],
    ["standSlow", "standUp", 2.4, "She gets to her feet slowly."],
    ["lookAround", "lookAround", 2.0, "She looks around the room."],
    ["sniffAir", "sniffAir", 1.6, null]
  ];
  var GETUP_STEPS = [
    ["headLift", "lookAround", 1.4, "She lifts her head."],
    ["yawn", "yawn", 1.8, "She yawns."],
    ["stretch", "wakeStretch", 2.2, "She stretches before getting up."],
    ["standSlow", "standUp", 2.0, "She gets up slowly."],
    ["shake", "shakeOff", 1.5, null],
    ["lookAround", "lookAround", 1.6, null]
  ];
  var SETTLE_STEPS = [
    ["sniffSpot", "sniffGround", 1.8, "She sniffs the spot first."],
    ["circle", "circle", 2.6, "She circles once, then again."],
    ["pawBlanket", "digBlanket", 2.2, "She paws the blanket into shape."],
    ["lieDown", "lieDown", 2.4, "She lowers herself down."],
    ["headDown", "idleLie", 2.0, null],
    ["sigh", "idleLie", 1.8, "She sighs and lets her chin drop."]
  ];

  function scheduler(state) {
    var s = obj(state.behaviour);
    if (state.behaviour !== s) state.behaviour = s;
    if (typeof s.intent !== "string") s.intent = null;
    if (typeof s.dwell !== "number" || !isFinite(s.dwell)) s.dwell = 0;
    if (typeof s.total !== "number" || !isFinite(s.total)) s.total = 0;
    if (typeof s.elapsed !== "number" || !isFinite(s.elapsed)) s.elapsed = 0;
    if (typeof s.phase !== "string") s.phase = null;
    if (!Array.isArray(s.steps)) s.steps = [];
    if (typeof s.step !== "number" || !isFinite(s.step)) s.step = 0;
    if (typeof s.stepLeft !== "number" || !isFinite(s.stepLeft)) s.stepLeft = 0;
    if (typeof s.pending !== "string") s.pending = null;
    if (!Array.isArray(s.recent)) s.recent = [];
    if (!s.cooldowns || typeof s.cooldowns !== "object") s.cooldowns = {};
    if (typeof s.micro !== "string") s.micro = null;
    if (typeof s.microLeft !== "number" || !isFinite(s.microLeft)) s.microLeft = 0;
    if (typeof s.fatigue !== "number" || !isFinite(s.fatigue)) s.fatigue = 0;
    if (typeof s.justWoke !== "number" || !isFinite(s.justWoke)) s.justWoke = 0;
    if (typeof s.wakes !== "number" || !isFinite(s.wakes)) s.wakes = 0;
    if (typeof s.settles !== "number" || !isFinite(s.settles)) s.settles = 0;
    if (typeof s.bouts !== "number" || !isFinite(s.bouts)) s.bouts = 0;
    if (typeof s.playFlip !== "number" || !isFinite(s.playFlip)) s.playFlip = 1;
    if (!Array.isArray(s.recentSpots)) s.recentSpots = [];
    return s;
  }
  function stageOf(p) { return p.stage || "puppy"; }
  function urgentIntent(p) {
    if (p.energy <= 0.09) return "sleep";
    if (p.toilet >= 0.94) return "askOut";
    if (p.thirst >= 0.94) return "drink";
    if (p.hunger >= 0.96) return "beg";
    if (p.anxiety >= 0.93) return p.trust > 0.45 ? "seek" : "hide";
    return null;
  }
  function dwellFor(state, p, intent) {
    var range = DWELL[intent] || [15, 40];
    var lo = range[0], hi = range[1];
    var stage = stageOf(p);
    var factor = stage === "puppy" ? 0.58 : (stage === "young" ? 0.82 : 1);
    if (intent === "sleep") factor = stage === "puppy" ? 0.72 : (stage === "young" ? 0.9 : 1.08);
    if (intent === "rest" || intent === "sleep") factor *= 1.25 - p.energy * 0.55;
    if (intent === "play") factor *= 0.55 + p.energy * 0.75;
    if (intent === "explore") factor *= 0.7 + p.curiosity * 0.6;
    if (intent === "askOut") factor *= 0.7 + p.toilet * 0.7;
    if (intent === "beg") factor *= 0.7 + p.hunger * 0.7;
    if (intent === "watch" && (p.weather === "rain" || p.weather === "snow")) factor *= 1.35;
    var span = Math.max(4, (hi - lo) * factor);
    return Math.round(lo * factor + rand(state) * span);
  }
  function finishBout(state, p, sched) {
    var done = sched.intent;
    if (!done) return;
    var stage = stageOf(p);
    var cd = (COOLDOWN[done] || 20) * (stage === "puppy" ? 0.7 : 1);
    sched.cooldowns[done] = Math.max(num(sched.cooldowns[done], 0), Math.round(cd * (0.75 + rand(state) * 0.5)));
    sched.recent.push(done);
    while (sched.recent.length > 8) sched.recent.shift();
    if (done === "play" || done === "explore") sched.fatigue = clamp(sched.fatigue + (done === "play" ? 0.45 : 0.22), 0, 1);
    sched.intent = null;
    sched.dwell = 0;
  }
  function adjustedScores(state, p, sched) {
    var scores = scoreIntents(state);
    var keys = Object.keys(scores);
    var i, key;
    for (i = 0; i < keys.length; i++) {
      key = keys[i];
      var cd = num(sched.cooldowns[key], 0);
      if (cd > 0) scores[key] -= Math.min(1.15, 0.35 + cd / 55);
      for (var r = 0; r < sched.recent.length; r++) {
        if (sched.recent[r] === key) scores[key] -= 0.16 + 0.3 * (r + 1) / sched.recent.length;
      }
    }
    var previous = sched.recent.length ? sched.recent[sched.recent.length - 1] : null;
    var fromLie = p.dog.posture === "lie" || p.dog.posture === "sleep";
    var active = ["play", "explore", "seek", "train", "beg", "askOut", "drink", "eat"];
    if (fromLie) {
      for (i = 0; i < active.length; i++) scores[active[i]] -= 0.34 + (1 - p.energy) * 0.3;
      scores.rest += 0.22;
      scores.sleep += 0.12;
    }
    if (sched.justWoke > 0) {
      scores.explore += 0.3; scores.seek += 0.26; scores.watch += 0.3;
      scores.drink += 0.18; scores.play -= 0.22; scores.sleep -= 0.8; scores.rest -= 0.35;
    }
    if (previous === "play" || previous === "explore") {
      scores.rest += 0.42; scores.drink += 0.3; scores.watch += 0.18; scores.idle += 0.15;
    }
    if (previous === "sleep") { scores.explore += 0.2; scores.seek += 0.18; scores.watch += 0.2; }
    if (previous === "beg" || previous === "askOut") { scores.rest += 0.15; scores.watch += 0.15; }
    var urgent = urgentIntent(p);
    if (urgent && urgent !== previous) scores[urgent] += 2.4;
    else if (urgent && urgent === previous) urgent = null;
    return { scores: scores, previous: previous, urgent: urgent };
  }
  function pickNext(state, p, sched) {
    var adj = adjustedScores(state, p, sched);
    var scores = adj.scores;
    var keys = Object.keys(scores);
    var max = -10;
    var i;
    for (i = 0; i < keys.length; i++) {
      if (keys[i] === adj.previous && keys[i] !== adj.urgent &&
          !(adj.previous === "rest" && keys[i] === "sleep") &&
          !(adj.previous === "sleep" && keys[i] === "rest")) {
        scores[keys[i]] -= 1.6;
      }
      max = Math.max(max, scores[keys[i]]);
    }
    var temperature = clamp(0.13 + p.excitability * 0.06 - p.sensitivity * 0.02, 0.1, 0.2);
    var weights = {};
    for (i = 0; i < keys.length; i++) {
      if (scores[keys[i]] >= max - 0.85) weights[keys[i]] = Math.exp((scores[keys[i]] - max) / temperature);
    }
    return pickWeighted(state, weights);
  }
  function paceHints(state, p, intent, microMove, distance) {
    var sched = scheduler(state);
    var phase = sched.phase;
    var pace = 0, head = 0.6, tailWag = 0.3, tailHeight = 0.5, gait = "still";
    var travelling = distance > 0.035;
    if (phase === "wake" || phase === "getup") { pace = 0; head = 0.32; tailWag = 0.18; }
    else if (phase === "settle") { pace = travelling ? 0.2 : 0.08; head = 0.34; tailWag = 0.15; }
    else if (intent === "sleep") { head = 0.12; tailWag = 0.02; tailHeight = 0.25; }
    else if (intent === "rest" || intent === "hide") {
      pace = travelling ? (intent === "hide" ? 0.3 + p.anxiety * 0.35 : 0.26 + p.energy * 0.12) : 0;
      head = intent === "hide" ? 0.3 : 0.3; tailWag = intent === "hide" ? 0.05 : 0.14;
      tailHeight = intent === "hide" ? 0.15 : 0.35;
    } else if (intent === "explore") {
      pace = microMove === 0 && !travelling ? 0 : 0.3 + p.curiosity * 0.16 + p.boredom * 0.06;
      head = microMove === 0 ? 0.28 : 0.48; tailWag = 0.42;
    } else if (intent === "play") {
      var toy = bestToy(p);
      var favourite = toy.id === "stick" && (p.flags.favouriteStick || p.inventory.stick);
      pace = microMove === 0 ? 0 : 0.62 + p.energy * 0.22 + p.excitability * 0.1 + (favourite ? 0.12 : 0) + (p.weather === "snow" ? 0.06 : 0);
      head = 0.72; tailWag = 0.92; tailHeight = 0.8;
    } else if (intent === "seek") {
      pace = travelling ? (p.anxiety > 0.6 ? 0.22 : 0.4 + p.social * 0.28 + p.sociability * 0.12) : 0;
      head = p.anxiety > 0.6 ? 0.38 : 0.66; tailWag = 0.8; tailHeight = p.anxiety > 0.6 ? 0.3 : 0.7;
    } else if (intent === "askOut") {
      pace = travelling ? 0.45 + p.toilet * 0.32 : (microMove === 1 ? 0.42 : 0);
      head = 0.62; tailWag = 0.55;
    } else if (intent === "beg" || intent === "eat") {
      pace = travelling ? 0.38 + p.hunger * 0.34 + p.foodDrive * 0.1 : 0;
      head = travelling ? 0.58 : 0.44; tailWag = 0.62;
    } else if (intent === "drink") {
      pace = travelling ? 0.4 + p.thirst * 0.36 : 0;
      head = travelling ? 0.55 : 0.3; tailWag = 0.4;
    } else if (intent === "train") { pace = travelling ? 0.42 : 0; head = 0.68; tailWag = 0.7; }
    else if (intent === "watch" || intent === "idle" || intent === "groomSelf") {
      pace = travelling ? 0.3 + p.energy * 0.14 : 0;
      head = intent === "groomSelf" ? 0.34 : 0.66; tailWag = intent === "watch" ? 0.3 : 0.36;
    } else if (intent === "fetch") { pace = 0.78 + p.energy * 0.18; head = 0.74; tailWag = 0.95; tailHeight = 0.82; }
    else if (intent === "walk" || intent === "hike") {
      pace = intent === "hike" ? 0.62 : 0.46 + p.energy * 0.16;
      head = 0.58; tailWag = 0.66;
    } else if (intent === "tug") { pace = 0.08; head = 0.5; tailWag = 0.85; }
    else if (intent === "puzzle") { pace = 0; head = 0.36; tailWag = 0.45; }
    else if (intent === "bath" || intent === "groomed") { pace = 0; head = 0.5; tailWag = intent === "bath" ? 0.12 : 0.4; }
    if (pace > 0) {
      if (p.energy < 0.3) pace *= 0.62 + p.energy * 0.6;
      if (sched.fatigue > 0.25 && intent !== "askOut" && intent !== "drink") pace *= 1 - sched.fatigue * 0.32;
      if (p.weather === "heat") pace *= 0.72;
      if (p.weather === "rain" && (intent === "explore" || intent === "play")) pace *= 0.82;
      if (p.anxiety > 0.65 && intent !== "hide" && intent !== "askOut") pace *= 0.82;
      if (Math.max(0, p.condition) > 0.35) pace *= 0.86;
      if (stageOf(p) === "puppy" && intent === "play") pace *= 1.05;
      if (stageOf(p) === "adult" && intent === "play") pace *= 0.94;
    }
    pace = clamp(pace, 0, 1);
    if (pace <= 0.02) { pace = 0; gait = "still"; }
    else if (pace < 0.24) gait = "creep";
    else if (pace < 0.46) gait = "walk";
    else if (pace < 0.68) gait = "trot";
    else if (pace < 0.86) gait = intent === "play" ? "bound" : "canter";
    else gait = "gallop";
    if (sched.micro === "pronk" && pace > 0) gait = "pronk";
    if (sched.micro === "bound" && pace > 0) gait = "bound";
    if (sched.micro === "paceDoor" && pace > 0) gait = "pace";
    return { pace: pace, gait: gait, headHeight: clamp(head, 0, 1), tailWag: clamp(tailWag, 0, 1), tailHeight: clamp(tailHeight, 0, 1) };
  }
  function applyHints(state, p, intent, microMove) {
    var dog = state.dog;
    var target = spotX(p, dog.spot || "centre");
    var distance = Math.abs(target - clamp(num(dog.x, 0.5), 0, 1));
    var hints = paceHints(state, p, intent, microMove || 0, distance);
    dog.pace = Math.round(hints.pace * 1000) / 1000;
    dog.gait = hints.gait;
    dog.headHeight = hints.headHeight;
    dog.tailWag = hints.tailWag;
    dog.tailHeight = hints.tailHeight;
    return hints;
  }
  function moveToward(state, p, dt, microMove) {
    var dog = state.dog;
    var sched = scheduler(state);
    var target = spotX(p, dog.spot || "centre");
    if (dog.intent === "play" && microMove >= 2) target = clamp(num(dog.x, 0.5) + sched.playFlip * 0.34, 0.12, 0.88);
    if (dog.intent === "askOut" && sched.micro === "paceDoor") target = sched.playFlip > 0 ? 0.2 : 0.07;
    var x = clamp(num(dog.x, 0.5), 0, 1);
    var distance = target - x;
    var hints = applyHints(state, p, dog.intent, microMove);
    if (Math.abs(distance) > 0.012 && hints.pace > 0) {
      var step = Math.min(Math.abs(distance), (0.012 + hints.pace * 0.15) * dt);
      dog.x = clamp(x + (distance > 0 ? step : -step), 0, 1);
      dog.facing = distance > 0 ? 1 : -1;
      if ((dog.posture === "stand" || dog.posture === "sit") && !sched.phase) {
        dog.posture = hints.pace >= 0.78 ? "run" : "walk";
      }
      if (Math.abs(target - dog.x) <= 0.02 && (dog.intent === "play" || dog.intent === "askOut")) {
        sched.playFlip = sched.playFlip > 0 ? -1 : 1;
      }
    } else if ((dog.posture === "walk" || dog.posture === "run") && !dog.activity && !sched.phase) {
      if (!(dog.intent === "play" && microMove >= 2)) dog.posture = postureFor(p, dog.intent);
    }
    return hints;
  }
  function setMicro(state, p, entry) {
    var sched = scheduler(state);
    var dog = state.dog;
    sched.micro = entry[0];
    dog.micro = entry[0];
    dog.clip = entry[1];
    if (entry[2]) dog.posture = entry[2];
    sched.microLeft = 3 + rand(state) * (stageOf(p) === "puppy" ? 4 : 7);
    if (entry[0] === "dreamTwitch" && rand(state) < 0.6) state.message = "Her paws twitch in her sleep.";
    if (entry[0] === "sigh" && dog.intent === "rest" && rand(state) < 0.4) state.message = "She sighs and settles deeper.";
    applyHints(state, p, dog.intent, entry[3]);
    return entry;
  }
  function pickMicro(state, p, intent) {
    var list = MICRO[intent] || MICRO.idle;
    var sched = scheduler(state);
    var choices = [];
    for (var i = 0; i < list.length; i++) if (list[i][0] !== sched.micro) choices.push(list[i]);
    if (!choices.length) choices = list;
    var entry = choices[Math.floor(rand(state) * choices.length) % choices.length];
    if (intent === "sleep" && entry[0] === "dreamTwitch" && rand(state) < 0.55) entry = list[0];
    if (intent === "groomSelf" && entry[0] === "shakeOff" && p.wet < 0.25) entry = list[0];
    if (intent === "play" && p.energy < 0.32 && entry[3] >= 3) entry = list[0];
    return setMicro(state, p, entry);
  }
  function buildSteps(state, p, kind, urgent) {
    var source = kind === "wake" ? WAKE_STEPS : (kind === "getup" ? GETUP_STEPS : SETTLE_STEPS);
    var sched = scheduler(state);
    var scale = 1;
    if (kind === "wake") scale = 0.72 + Math.min(1, sched.elapsed / 240) * 0.75 + Math.max(0, 0.45 - p.energy) * 0.9;
    if (kind === "getup") scale = 0.8 + Math.max(0, 0.45 - p.energy) * 0.8;
    if (kind === "settle") scale = 0.85 + Math.max(0, 0.4 - p.energy) * 0.7 + p.anxiety * 0.35;
    if (stageOf(p) === "puppy") scale *= kind === "settle" ? 0.62 : 0.78;
    if (stageOf(p) === "adult") scale *= 1.12;
    if (urgent) scale *= 0.38;
    var steps = [];
    for (var i = 0; i < source.length; i++) {
      var name = source[i][0];
      if (urgent && (name === "yawn" || name === "stretch" || name === "shake" || name === "lookAround" || name === "sniffAir" || name === "eyesOpen")) continue;
      if (kind === "settle" && name === "pawBlanket" && rand(state) < 0.35) continue;
      if (kind === "settle" && name === "circle" && p.energy < 0.22 && rand(state) < 0.5) continue;
      steps.push({ name: name, clip: source[i][1], dur: Math.max(0.7, source[i][2] * scale * (0.85 + rand(state) * 0.4)), message: source[i][3] });
    }
    if (kind === "settle" && p.anxiety > 0.62) {
      steps.splice(2, 0, { name: "circle", clip: "circle", dur: 2.2 * scale, message: "She circles again, restless." });
    }
    return steps;
  }
  function enterStep(state, p) {
    var sched = scheduler(state);
    var dog = state.dog;
    var step = sched.steps[sched.step];
    if (!step) return;
    sched.stepLeft = step.dur;
    sched.micro = step.name;
    dog.micro = step.name;
    dog.clip = step.clip;
    dog.phase = sched.phase;
    if (step.message) state.message = step.message;
    if (sched.phase === "wake" || sched.phase === "getup") {
      if (step.name === "earFlick" || step.name === "eyesOpen") dog.posture = dog.intent === "sleep" ? "sleep" : "lie";
      else if (step.name === "headLift" || step.name === "yawn") dog.posture = "lie";
      else if (step.name === "stretch") dog.posture = "bow";
      else dog.posture = "stand";
      dog.gazeY = step.name === "yawn" ? -0.25 : 0.05;
    } else if (sched.phase === "settle") {
      if (step.name === "sniffSpot" || step.name === "circle" || step.name === "pawBlanket") dog.posture = step.name === "pawBlanket" ? "bow" : "walk";
      else if (step.name === "lieDown" || step.name === "headDown" || step.name === "sigh") {
        dog.posture = dog.intent === "sleep" && step.name === "sigh" ? "sleep" : "lie";
      }
      dog.gazeY = 0.32;
    }
    applyHints(state, p, dog.intent, 0);
  }
  function startPhase(state, p, kind, pending, urgent) {
    var sched = scheduler(state);
    sched.phase = kind;
    sched.pending = pending || null;
    sched.steps = buildSteps(state, p, kind, urgent);
    sched.step = 0;
    state.dog.phase = kind;
    if (kind === "wake" || kind === "getup") sched.wakes += 1;
    if (kind === "settle") sched.settles += 1;
    enterStep(state, p);
  }
  function advancePhase(state, p, dt) {
    var sched = scheduler(state);
    var dog = state.dog;
    var left = dt;
    var guard = 0;
    while (sched.phase && guard++ < 24) {
      if (sched.stepLeft > left) {
        sched.stepLeft -= left;
        left = 0;
        break;
      }
      left -= sched.stepLeft;
      sched.step += 1;
      if (sched.step >= sched.steps.length) {
        var kind = sched.phase;
        var pending = sched.pending;
        sched.phase = null;
        sched.steps = [];
        sched.step = 0;
        sched.stepLeft = 0;
        sched.pending = null;
        dog.phase = null;
        if (kind === "wake" || kind === "getup") {
          sched.justWoke = 90;
          dog.posture = "stand";
          if (pending) {
            startIntent(state, p, pending, true);
          } else {
            sched.dwell = 0;
            sched.intent = null;
          }
        } else if (kind === "settle") {
          dog.posture = dog.intent === "sleep" ? "sleep" : "lie";
          pickMicro(state, p, dog.intent);
        }
        break;
      }
      enterStep(state, p);
      if (left <= 0) break;
    }
    if (sched.phase) applyHints(state, p, dog.intent, 0);
    dog.expression = expressionFor(state);
    return dog.intent;
  }
  function startIntent(state, p, intent, afterWake) {
    var sched = scheduler(state);
    var dog = state.dog;
    var previousIntent = dog.intent;
    var previousPosture = dog.posture;
    var toy = bestToy(p);
    var bringsToy = false;
    var spot;
    if (intent === "play") {
      var toyReady = present(p.room, "toyBox") || p.inventory.stick || p.flags.favouriteStick;
      bringsToy = toyReady && rand(state) < 0.5 + p.social * 0.25;
      spot = bringsToy ? "centre" : (spotAvailable(p, "toybox") ? "toybox" : "centre");
    } else {
      spot = pickSpot(state, p, intent);
    }
    sched.intent = intent;
    sched.total = dwellFor(state, p, intent);
    sched.dwell = sched.total;
    sched.elapsed = 0;
    sched.bouts += 1;
    sched.recentSpots.push(spot);
    while (sched.recentSpots.length > 5) sched.recentSpots.shift();
    dog.intent = intent;
    dog.hold = { intent: intent, ticks: 0 };
    dog.spot = spot;
    dog.phase = null;
    var lying = previousPosture === "lie" || previousPosture === "sleep";
    var toRest = intent === "rest" || intent === "sleep" || intent === "hide";
    var urgent = urgentIntent(p) === intent;
    if (!afterWake && lying && !toRest && previousIntent !== intent) {
      dog.intent = previousIntent || "rest";
      dog.posture = previousPosture;
      startPhase(state, p, previousIntent === "sleep" ? "wake" : "getup", intent, urgent);
      dog.expression = expressionFor(state);
      return dog.intent;
    }
    dog.posture = postureFor(p, intent);
    if (toRest && !lying) {
      dog.posture = "stand";
      startPhase(state, p, "settle", null, false);
    } else if (intent === "sleep" && previousIntent === "rest") {
      sched.steps = [
        { name: "headDown", clip: "idleLie", dur: 1.8, message: null },
        { name: "sigh", clip: "sleep", dur: 2.0, message: "She sighs and drifts off." }
      ];
      sched.phase = "settle";
      sched.step = 0;
      sched.settles += 1;
      dog.phase = "settle";
      enterStep(state, p);
    } else if (intent === "rest" && previousIntent === "sleep" && !afterWake) {
      sched.steps = [
        { name: "earFlick", clip: "earFlick", dur: 1.2, message: "One ear flicks." },
        { name: "headLift", clip: "lookAround", dur: 1.8, message: "She lifts her head, still drowsy." },
        { name: "headDown", clip: "idleLie", dur: 2.0, message: null }
      ];
      sched.phase = "wake";
      sched.step = 0;
      sched.wakes += 1;
      dog.phase = "wake";
      dog.posture = "lie";
      enterStep(state, p);
    } else {
      pickMicro(state, p, intent);
    }
    var target = spotX(p, spot);
    var distance = target - clamp(num(dog.x, 0.5), 0, 1);
    if (Math.abs(distance) > 0.02) dog.facing = distance > 0 ? 1 : -1;
    else if (dog.facing !== -1) dog.facing = 1;
    if (intent === "watch" || intent === "askOut") {
      dog.gazeX = clamp(distance * 2.2, -1, 1);
      dog.gazeY = intent === "watch" ? -0.25 : 0.05;
    } else if (intent === "seek" || intent === "beg" || intent === "train" || bringsToy) {
      dog.gazeX = 0;
      dog.gazeY = -0.1;
    } else if (intent === "sleep" || intent === "rest") {
      dog.gazeX = 0;
      dog.gazeY = 0.3;
    } else {
      dog.gazeX = clamp(distance * 1.6, -1, 1);
      dog.gazeY = 0.12;
    }
    dog.expression = expressionFor(state);
    if (intent === "play" && bringsToy) state.message = "She brings " + toyLabel(toy.id) + ".";
    else if (intent === "play") state.message = "She noses through her toys.";
    else if (intent === "askOut" && p.expectWalk >= p.toilet) state.message = "She waits by the door.";
    else if (intent === "askOut") state.message = "She paces by the door.";
    else if (intent === "beg" && spot === "bowl") state.message = "She nudges her bowl.";
    else if (intent === "beg") state.message = "She sits and stares at you.";
    else if (intent === "seek") state.message = "She comes over and leans close.";
    else if ((intent === "rest" || intent === "sleep") && bedPresent(p) && spot !== "bed" && spotPref(p, "bed") < 0.08 && rand(state) < 0.55) {
      state.message = spot === "box" ? "She ignores the bed and curls up in the box." : "She ignores the bed and settles on the rug.";
    }
    else if (intent === "sleep" && !sched.phase) state.message = "She curls up and sighs.";
    else if (intent === "rest" && !sched.phase) state.message = "She settles down to rest.";
    else if (intent === "watch") state.message = "She stares out the window.";
    else if (intent === "hide" && !sched.phase) state.message = spot === "box" ? "She tucks herself into the box." : "She tucks herself somewhere quiet.";
    else if (intent === "groomSelf" && p.wet > 0.35) state.message = "She licks at her wet coat.";
    else if (intent === "groomSelf" && p.dirt > 0.4) state.message = "She licks at her muddy paws.";
    else if (intent === "groomSelf") state.message = "She licks her coat clean.";
    else if (intent === "drink") state.message = "She laps at her water.";
    else if (intent === "eat") state.message = "She checks her bowl.";
    else if (intent === "train") state.message = "She sits and waits.";
    else if (intent === "explore") state.message = "She sniffs her way around the room.";
    else if (intent === "idle") state.message = "She watches the room.";
    moveToward(state, p, 1, 0);
    return dog.intent;
  }
  function continueBout(state, p, dt) {
    var sched = scheduler(state);
    var dog = state.dog;
    sched.dwell -= dt;
    sched.elapsed += dt;
    sched.microLeft -= dt;
    var entry = null;
    var list = MICRO[dog.intent] || MICRO.idle;
    for (var i = 0; i < list.length; i++) if (list[i][0] === sched.micro) entry = list[i];
    if (sched.microLeft <= 0) {
      if (dog.intent === "explore" && rand(state) < 0.55) {
        var nextSpot = pickSpot(state, p, "explore");
        if (nextSpot !== dog.spot) dog.spot = nextSpot;
      }
      if ((dog.intent === "idle" || dog.intent === "watch") && rand(state) < 0.22) {
        dog.spot = pickSpot(state, p, dog.intent);
      }
      entry = pickMicro(state, p, dog.intent);
    }
    moveToward(state, p, dt, entry ? entry[3] : 0);
    if (dog.intent === "watch" || dog.intent === "askOut") {
      dog.gazeX = clamp((spotX(p, dog.spot) - dog.x) * 2.2, -1, 1);
    }
    dog.expression = expressionFor(state);
    return dog.intent;
  }
  function noteInterrupt(state, intent) {
    if (!state || typeof state !== "object") return;
    if (!state.dog || typeof state.dog !== "object") state.dog = {};
    var sched = scheduler(state);
    var done = sched.intent || intent || state.dog.intent;
    if (done) {
      sched.recent.push(done);
      while (sched.recent.length > 8) sched.recent.shift();
      sched.cooldowns[done] = Math.max(num(sched.cooldowns[done], 0), COOLDOWN[done] || 18);
      if (done === "play" || done === "fetch" || done === "walk" || done === "hike") {
        sched.fatigue = clamp(sched.fatigue + 0.4, 0, 1);
      }
    }
    sched.intent = null;
    sched.dwell = 0;
    sched.phase = null;
    sched.steps = [];
    sched.pending = null;
    state.dog.phase = null;
  }
  function refreshHints(state) {
    if (!state || typeof state !== "object" || !state.dog) return;
    var p = parts(state);
    var sched = scheduler(state);
    if (!sched.phase) {
      state.dog.micro = sched.micro;
      state.dog.phase = null;
    }
    applyHints(state, p, state.dog.intent || "idle", state.dog.intent === "fetch" || state.dog.intent === "play" ? 3 : 1);
  }

  function chooseIntent(state, dtSeconds) {
    state = obj(state);
    if (!state.dog || typeof state.dog !== "object") state.dog = {};
    var dt = clamp(num(dtSeconds, 1), 0, 120);
    if (dt === 0) dt = 1;
    var p = parts(state);
    var dog = state.dog;
    var sched = scheduler(state);
    var key;
    for (key in sched.cooldowns) {
      sched.cooldowns[key] = Math.max(0, num(sched.cooldowns[key], 0) - dt);
      if (sched.cooldowns[key] <= 0) delete sched.cooldowns[key];
    }
    if (sched.justWoke > 0) sched.justWoke = Math.max(0, sched.justWoke - dt);
    var resting = dog.intent === "rest" || dog.intent === "sleep" || dog.intent === "hide";
    sched.fatigue = clamp(sched.fatigue - dt * (resting ? 0.006 : 0.0015), 0, 1);
    if (!validHold(dog.hold) && (dog.hold === null || typeof dog.hold === "undefined") && heldIntent(dog.intent)) {
      captureHold(state);
    }
    if (validHold(dog.hold)) {
      if (strongInterrupt(p, dog.hold)) {
        noteInterrupt(state, dog.hold.intent);
        dog.hold = { intent: dog.hold.intent, ticks: 0 };
        dog.activity = null;
      } else {
        dog.hold.ticks -= 1;
        var holdAge = num(dog.hold.total, dog.hold.ticks + 1) - dog.hold.ticks;
        var held = applyHold(state, dog.hold, holdAge);
        refreshHints(state);
        return held;
      }
    }
    if (dog.activity) {
      var kind = typeof dog.activity.kind === "string" ? dog.activity.kind : "";
      var known = ["walk", "hike", "fetch", "tug", "puzzle", "play", "train", "groomed", "bath"];
      if (known.indexOf(kind) >= 0) dog.intent = kind;
      if (!dog.intent) dog.intent = "walk";
      if (dog.intent === "fetch") dog.posture = p.energy > 0.6 ? "run" : "bow";
      else if (dog.intent === "walk" || dog.intent === "hike") dog.posture = "walk";
      else if (dog.intent === "tug" || dog.intent === "play") dog.posture = "bow";
      else if (dog.intent === "puzzle" || dog.intent === "train") dog.posture = "sit";
      else if (dog.intent === "bath") dog.posture = "stand";
      else if (dog.intent === "groomed" && ["lie", "sit", "stand"].indexOf(dog.posture) < 0) dog.posture = "lie";
      dog.expression = expressionFor(state);
      refreshHints(state);
      return dog.intent;
    }
    var urgent = urgentIntent(p);
    if (urgent && urgent !== "sleep" && p.energy < 0.22 &&
        (dog.intent === "sleep" || dog.intent === "rest" || sched.phase === "settle")) {
      urgent = null;
    }
    if (sched.phase) {
      if (urgent && sched.phase === "settle" && urgent !== dog.intent) {
        sched.phase = null;
        sched.steps = [];
        dog.phase = null;
        finishBout(state, p, sched);
        return startIntent(state, p, urgent, false);
      }
      if (urgent && (sched.phase === "wake" || sched.phase === "getup") && sched.pending !== urgent) {
        sched.pending = urgent;
        sched.steps = sched.steps.slice(0, Math.min(sched.steps.length, sched.step + 2));
      }
      return advancePhase(state, p, dt);
    }
    if (sched.intent && sched.intent === dog.intent && sched.dwell > 0) {
      var wakeNow = dog.intent === "sleep" &&
        (p.energy >= 0.97 || (urgent && urgent !== "sleep") ||
         (p.energy >= 0.9 && sched.elapsed > sched.total * 0.75));
      if (wakeNow) {
        finishBout(state, p, sched);
        sched.intent = "sleep";
        startPhase(state, p, "wake", urgent && urgent !== "sleep" ? urgent : null, !!urgent);
        return advancePhase(state, p, dt);
      }
      if (urgent && urgent !== dog.intent) {
        finishBout(state, p, sched);
        return startIntent(state, p, urgent, false);
      }
      return continueBout(state, p, dt);
    }
    if (sched.intent) finishBout(state, p, sched);
    if (dog.intent === "sleep" && !sched.intent && p.energy < 0.9 && !urgent) {
      sched.intent = "sleep";
      sched.total = dwellFor(state, p, "sleep");
      sched.dwell = sched.total;
      sched.elapsed = 0;
      sched.bouts += 1;
      pickMicro(state, p, "sleep");
      return continueBout(state, p, dt);
    }
    var lastDone = sched.recent.length ? sched.recent[sched.recent.length - 1] : null;
    var intent = urgent && urgent !== lastDone ? urgent : pickNext(state, p, sched);
    return startIntent(state, p, intent, false);
  }


  BM.behaviour = {
    chooseIntent: chooseIntent,
    scoreIntents: scoreIntents,
    expressionFor: expressionFor,
    refusalFor: refusalFor,
    noteInterrupt: noteInterrupt,
    refreshHints: refreshHints,
    scheduler: scheduler
  };
  if (typeof module !== "undefined" && module.exports) module.exports = BM;
})();
