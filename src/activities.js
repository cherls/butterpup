(function () {
  var root = typeof window === "undefined" ? globalThis : window;
  var BM = root.BM || (root.BM = {});

  function not(value) {
    return value ? false : true;
  }
  function clamp(value, low, high) {
    var number = typeof value === "number" && isFinite(value) ? value : low;
    if (number < low) return low;
    if (number > high) return high;
    return number;
  }
  function num(value, fallback) {
    return typeof value === "number" && isFinite(value) ? value : fallback;
  }
  function rand(state) {
    if (typeof BM.nextRandom === "function") {
      return clamp(BM.nextRandom(state), 0, 0.999999);
    }
    var seed = num(state.rngState, num(state.seed, 1)) >>> 0;
    if (seed === 0) seed = 2654435769;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    state.rngState = seed;
    return seed / 4294967296;
  }
  function ensure(state) {
    state.time = state.time || {};
    state.time.weather = state.time.weather || "clear";
    state.time.season = state.time.season || "spring";
    state.visit = state.visit || {};
    state.visit.count = num(state.visit.count, 0);
    state.visit.actions = num(state.visit.actions, 0);
    state.growth = state.growth || {};
    state.growth.points = num(state.growth.points, 0);
    state.drives = state.drives || {};
    var driveDefaults = {
      hunger: 0.4, thirst: 0.35, energy: 0.7, boredom: 0.4, curiosity: 0.5,
      comfort: 0.7, social: 0.4, anxiety: 0.2, cleanliness: 0.8, toilet: 0.3
    };
    Object.keys(driveDefaults).forEach(function (key) {
      state.drives[key] = clamp(num(state.drives[key], driveDefaults[key]), 0, 1);
    });
    state.body = state.body || {};
    state.body.condition = clamp(num(state.body.condition, 0), -1, 1);
    state.body.fitness = clamp(num(state.body.fitness, 0.4), 0, 1);
    state.coat = state.coat || {};
    state.coat.dirt = clamp(num(state.coat.dirt, 0.1), 0, 1);
    state.coat.wet = clamp(num(state.coat.wet, 0), 0, 1);
    state.coat.tangles = clamp(num(state.coat.tangles, 0.1), 0, 1);
    state.coat.fullness = clamp(num(state.coat.fullness, 0.5), 0, 1);
    state.temperament = state.temperament || {};
    ["boldness", "foodDrive", "sociability", "independence", "excitability", "sensitivity"].forEach(function (key) {
      state.temperament[key] = clamp(num(state.temperament[key], 0.5), 0, 1);
    });
    state.preferences = state.preferences || {};
    var prefKeys = {
      foods: ["kibble", "chicken", "cheese", "carrot", "cucumber", "berry"],
      zones: ["head", "ear", "side", "belly", "paw", "tail"],
      spots: ["bed", "rug", "window", "box", "toybox"],
      toys: ["ball", "rope", "puzzle", "stick"]
    };
    Object.keys(prefKeys).forEach(function (group) {
      state.preferences[group] = state.preferences[group] || {};
      prefKeys[group].forEach(function (key) {
        state.preferences[group][key] = clamp(num(state.preferences[group][key], 0), -1, 1);
      });
    });
    state.routines = state.routines || {};
    state.routines.feeds = num(state.routines.feeds, 0);
    state.routines.walks = num(state.routines.walks, 0);
    state.routines.expectFeed = clamp(num(state.routines.expectFeed, 0), 0, 1);
    state.routines.expectWalk = clamp(num(state.routines.expectWalk, 0), 0, 1);
    state.trust = clamp(num(state.trust, 0.5), 0, 1);
    state.memory = state.memory || {};
    if (Array.isArray(state.memory.moments) === false) state.memory.moments = [];
    state.memory.flags = state.memory.flags || {};
    state.training = state.training || {};
    ["name", "sit", "paw", "spin", "roll", "come"].forEach(function (cue) {
      state.training[cue] = clamp(num(state.training[cue], 0), 0, 1);
    });
    state.training.accidentalPaw = clamp(num(state.training.accidentalPaw, 0), 0, 1);
    if (typeof state.training.barkStyle === "undefined" || state.training.barkStyle === null) {
      var excitement = state.temperament.excitability;
      state.training.barkStyle = excitement > 0.65 ? "chatty" : excitement < 0.35 ? "quiet" : "soft";
    }
    if (typeof state.training.lastCue === "undefined") state.training.lastCue = null;
    if (typeof state.training.lastResult === "undefined") state.training.lastResult = null;
    if (typeof state.training.seenVisits === "undefined") state.training.seenVisits = state.visit.count;
    state.inventory = state.inventory || {};
    if (Array.isArray(state.inventory.souvenirs) === false) state.inventory.souvenirs = [];
    state.inventory.stick = state.inventory.stick ? true : false;
    state.dog = state.dog || {};
    state.dog.intent = state.dog.intent || "idle";
    state.dog.posture = state.dog.posture || "stand";
    state.dog.expression = state.dog.expression || "content";
    state.dog.spot = state.dog.spot || "centre";
    state.dog.x = clamp(num(state.dog.x, 0.5), 0, 1);
    state.dog.facing = state.dog.facing === -1 ? -1 : 1;
    state.dog.gazeX = clamp(num(state.dog.gazeX, 0), -1, 1);
    state.dog.gazeY = clamp(num(state.dog.gazeY, 0), -1, 1);
    if (typeof state.dog.activity === "undefined") state.dog.activity = null;
    if (typeof state.dog.performance === "undefined") state.dog.performance = null;
    if (Array.isArray(state.recentOutcomes) === false) state.recentOutcomes = [];
    state.performanceSeq = num(state.performanceSeq, 0);
    state.tickCount = num(state.tickCount, 0);
    state.eventSeq = num(state.eventSeq, 0);
    return state;
  }
  function stage(state) {
    if (typeof BM.stageFor === "function") return BM.stageFor(state);
    if (state.growth.points >= 28) return "adult";
    if (state.growth.points >= 12) return "young";
    return "puppy";
  }
  function drive(state, key, delta) {
    state.drives[key] = clamp(state.drives[key] + delta, 0, 1);
  }
  function pref(state, group, key, delta) {
    state.preferences[group][key] = clamp(state.preferences[group][key] + delta, -1, 1);
  }
  function moment(state, text, tag) {
    if (typeof BM.addMoment === "function") {
      BM.addMoment(state, text, tag);
      return;
    }
    state.eventSeq += 1;
    state.memory.moments.push({ id: state.eventSeq, text: text, tag: tag });
    while (state.memory.moments.length > 40) state.memory.moments.shift();
  }
  function growth(state, amount, type) {
    if (amount <= 0) return;
    if (typeof BM.addGrowth === "function") {
      BM.addGrowth(state, amount, type);
      return;
    }
    state.growth.points = clamp(state.growth.points + amount, 0, 36);
  }
  function say(state, text) {
    state.message = text;
  }
  function pose(state, intent, posture, expression, spot, x) {
    state.dog.intent = intent;
    state.dog.posture = posture;
    state.dog.expression = expression;
    if (spot) state.dog.spot = spot;
    if (typeof x === "number") state.dog.x = clamp(x, 0, 1);
  }
  function repeatFactor(state, type) {
    var last = state.lastAction || {};
    if (last.type === type && num(last.repeats, 0) > 1) {
      return 1 / (1 + 0.3 * (num(last.repeats, 1) - 1));
    }
    return 1;
  }
  function barkChance(state) {
    var style = state.training.barkStyle;
    if (style === "chatty" || style === "loud") return 0.45;
    if (style === "soft") return 0.18;
    if (style === "quiet" || style === "rare" || style === "none") return 0;
    if (typeof style === "number") return clamp(style, 0, 1) * 0.5;
    return state.temperament.excitability * 0.3;
  }
  function fadeSkills(state) {
    var seen = num(state.training.seenVisits, state.visit.count);
    if (state.visit.count > seen) {
      var fade = 0.02 * Math.min(state.visit.count - seen, 3);
      ["name", "sit", "paw", "spin", "roll", "come"].forEach(function (cue) {
        state.training[cue] = clamp(state.training[cue] - fade * state.training[cue], 0, 1);
      });
    }
    state.training.seenVisits = state.visit.count;
  }

  function recentList(state) {
    if (Array.isArray(state.recentOutcomes) === false) state.recentOutcomes = [];
    return state.recentOutcomes;
  }
  function noveltyWeight(state, key, id, weight) {
    var list = recentList(state);
    var adjusted = weight;
    var seen = 0;
    for (var i = list.length - 1; i >= 0 && seen < 4; i -= 1) {
      if (list[i].indexOf(key + ":") === 0) {
        seen += 1;
        if (list[i] === key + ":" + id) adjusted *= seen === 1 ? 0.1 : 0.45;
      }
    }
    return adjusted;
  }
  function pickVariant(state, key, options) {
    var total = 0;
    var weighted = options.map(function (option) {
      var weight = noveltyWeight(state, key, option[0], Math.max(0.01, option[1]));
      total += weight;
      return [option[0], weight];
    });
    var roll = rand(state) * total;
    for (var i = 0; i < weighted.length; i += 1) {
      roll -= weighted[i][1];
      if (roll <= 0) return weighted[i][0];
    }
    return weighted[weighted.length - 1][0];
  }
  function ph(name, durationMs, intent, posture, expression, spot, x, extra) {
    var phase = {
      name: name, durationMs: durationMs, intent: intent, posture: posture,
      expression: expression, spot: spot, x: x
    };
    if (extra) Object.keys(extra).forEach(function (key) { phase[key] = extra[key]; });
    return phase;
  }
  function perform(state, spec) {
    state.performanceSeq = num(state.performanceSeq, 0) + 1;
    var at = 0;
    spec.phases.forEach(function (phase) {
      phase.atMs = at;
      at += phase.durationMs;
    });
    var perf = {
      id: state.performanceSeq,
      type: spec.type,
      kind: spec.kind || spec.type,
      outcome: spec.outcome,
      variant: spec.variant || spec.outcome,
      refusal: spec.refusal || null,
      item: spec.item || null,
      effect: spec.effect || null,
      durationMs: at,
      holdTicks: Math.max(3, Math.ceil(at / 1000)),
      revealAtMs: typeof spec.revealAtMs === "number" ? spec.revealAtMs : Math.max(0, at - 1000),
      message: spec.annotate ? null : state.message || null,
      phases: spec.phases
    };
    if (spec.extra) Object.keys(spec.extra).forEach(function (key) { perf[key] = spec.extra[key]; });
    perf.phases.forEach(function (phase, index) {
      phase.message = index === perf.phases.length - 1 ? perf.message : null;
    });
    state.dog.performance = perf;
    state.lastOutcome = {
      id: perf.id, type: perf.type, kind: perf.kind, outcome: perf.outcome,
      variant: perf.variant, refusal: perf.refusal, durationMs: perf.durationMs
    };
    var list = recentList(state);
    list.push(perf.kind + ":" + perf.variant);
    (spec.recentKeys || []).forEach(function (key) { list.push(key); });
    while (list.length > 20) list.shift();
    return perf;
  }

  var foods = [
    { id: "kibble", label: "Kibble" },
    { id: "chicken", label: "Chicken" },
    { id: "cheese", label: "Cheese" },
    { id: "carrot", label: "Carrot" },
    { id: "cucumber", label: "Cucumber" },
    { id: "berry", label: "Berry" }
  ];
  var routes = [
    { id: "street", label: "Street" },
    { id: "park", label: "Park" },
    { id: "trail", label: "Trail" },
    { id: "stream", label: "Stream" }
  ];
  var playKinds = [
    { id: "fetch", label: "Fetch" },
    { id: "tug", label: "Tug" },
    { id: "puzzle", label: "Puzzle" },
    { id: "hide", label: "Hide and seek" }
  ];
  var cues = [
    { id: "name", label: "Name" },
    { id: "sit", label: "Sit" },
    { id: "paw", label: "Paw" },
    { id: "spin", label: "Spin" },
    { id: "roll", label: "Roll over" },
    { id: "come", label: "Come" }
  ];
  var groomKinds = [
    { id: "brush", label: "Brush" },
    { id: "bath", label: "Bath" },
    { id: "dry", label: "Dry off" },
    { id: "paws", label: "Wipe paws" },
    { id: "nails", label: "Trim nails" }
  ];

  function playFetch(state, factor) {
    var useStick = state.inventory.stick && state.preferences.toys.stick > state.preferences.toys.ball;
    var toy = useStick ? "stick" : "ball";
    var liking = state.preferences.toys[toy];
    if (liking < -0.55 && rand(state) < 0.4) {
      drive(state, "boredom", -0.05);
      drive(state, "curiosity", -0.05);
      pref(state, "toys", toy, -0.02);
      pose(state, "fetch", "stand", "curious", "rug", 0.5);
      say(state, useStick ? "She watches the stick land, looks away, and stays put." : "She watches the ball roll past, looks away, and stays put.");
      perform(state, {
        type: "play", kind: "fetch", outcome: "refusal", variant: "watch", refusal: "strong", item: toy,
        phases: [
          ph("cue", 500, "fetch", "stand", "curious", "rug", 0.5, { item: toy, gazeX: 0.4, gazeY: 0.2 }),
          ph("watch", 900, "fetch", "stand", "curious", "rug", 0.5, { item: toy, gazeX: 0.7, gazeY: 0.3 }),
          ph("settle", 800, "fetch", "stand", "curious", "rug", 0.5, { gazeX: -0.4, gazeY: 0 })
        ]
      });
      growth(state, 0.08, "play");
      return;
    }
    var cost = stage(state) === "puppy" ? 0.06 : 0.09;
    cost = cost * (1.15 - state.body.fitness * 0.4);
    drive(state, "energy", -cost);
    drive(state, "boredom", -0.26 * factor);
    drive(state, "curiosity", -0.08);
    drive(state, "social", -0.13);
    drive(state, "hunger", 0.04);
    drive(state, "thirst", 0.06);
    drive(state, "toilet", 0.03);
    state.body.fitness = clamp(state.body.fitness + 0.012, 0, 1);
    pref(state, "toys", toy, 0.04);
    if (useStick) state.memory.flags.favouriteStick = true;
    var variant = pickVariant(state, "fetch", [
      ["catch", 3 + state.body.fitness],
      ["pounce", stage(state) === "puppy" ? 2.4 : 0.8 + state.temperament.excitability],
      ["skim", 1.2 + state.temperament.boldness * 1.2],
      ["loop-back", 0.3 + state.temperament.excitability * 2.4],
      ["keepaway", 0.3 + state.temperament.independence * 2.4]
    ]);
    pose(state, "fetch", "run", "playful", "rug", 0.5);
    state.dog.facing = rand(state) < 0.5 ? -1 : 1;
    var dir = state.dog.facing;
    var attemptPosture = variant === "pounce" ? "bow" : "run";
    var endSpot = variant === "keepaway" ? "toybox" : "rug";
    var endX = variant === "keepaway" ? 0.78 : 0.5;
    if (variant === "loop-back") {
      drive(state, "anxiety", 0.12);
      drive(state, "energy", -0.03);
      drive(state, "comfort", -0.05);
      say(state, "She tears around the rug, skids to a stop, and stares for another throw.");
      if (not(state.memory.flags.fetchZoom)) {
        state.memory.flags.fetchZoom = true;
        moment(state, "Fetch turned into a lap of the rug.", "play");
      }
    } else if (variant === "keepaway") {
      pose(state, "fetch", "run", "playful", "toybox", 0.78);
      say(state, useStick ? "She brings the stick close, then trots off with it held high." : "She brings the ball close, then trots off with it held high.");
    } else if (variant === "pounce") {
      say(state, stage(state) === "puppy" ? "She pounces, trips over her paws, and brings it back anyway." : "She pounces on it with both front paws and brings it back proud.");
    } else if (variant === "skim") {
      say(state, useStick ? "She skims low across the rug and snatches the stick on the bounce." : "She skims low across the rug and catches the ball on the bounce.");
    } else {
      say(state, useStick ? "She fetches the stick and drops it at your feet." : "She fetches the ball and drops it at your feet.");
    }
    perform(state, {
      type: "play", kind: "fetch",
      outcome: variant === "keepaway" ? "partial" : "success",
      variant: variant, refusal: variant === "keepaway" ? "partial" : null, item: toy,
      phases: [
        ph("cue", 450, "fetch", "bow", "playful", "rug", 0.5, { item: toy, gazeX: dir * 0.5, gazeY: -0.2 }),
        ph("anticipation", 550, "fetch", "bow", "playful", "rug", 0.5, { item: toy, facing: dir }),
        ph("chase", variant === "loop-back" ? 1700 : 1100, "fetch", "run", "playful", "rug", 0.5 + dir * 0.3, { item: toy, facing: dir }),
        ph("attempt", 800, "fetch", attemptPosture, "playful", endSpot, endX, { item: toy, facing: variant === "keepaway" ? dir : -dir }),
        ph("return", variant === "keepaway" ? 700 : 900, "fetch", "run", "playful", endSpot, endX, { item: toy, facing: variant === "keepaway" ? dir : -dir }),
        ph("settle", 900, "fetch", variant === "keepaway" ? "stand" : "bow", "playful", endSpot, endX, { item: toy, gazeX: 0, gazeY: -0.2 })
      ]
    });
    growth(state, 0.35 * factor, "play");
  }

  function playTug(state, factor) {
    var liking = state.preferences.toys.rope;
    drive(state, "energy", -0.06);
    drive(state, "boredom", -0.23 * factor);
    drive(state, "social", -0.19);
    drive(state, "curiosity", -0.04);
    drive(state, "thirst", 0.04);
    pose(state, "tug", "stand", "playful", "rug", 0.5);
    if (liking < -0.55 && rand(state) < 0.4) {
      drive(state, "boredom", 0.08);
      pref(state, "toys", "rope", -0.02);
      pose(state, "tug", "stand", "curious", "rug", 0.5);
      say(state, "She mouths the rope once, looks away, and lets it drop.");
      perform(state, {
        type: "play", kind: "tug", outcome: "refusal", variant: "drop", refusal: "strong", item: "rope",
        phases: [
          ph("cue", 500, "tug", "stand", "curious", "rug", 0.5, { item: "rope", gazeY: 0.3 }),
          ph("attempt", 700, "tug", "stand", "curious", "rug", 0.5, { item: "rope" }),
          ph("settle", 800, "tug", "stand", "curious", "rug", 0.5, { gazeX: -0.4 })
        ]
      });
      growth(state, 0.08, "play");
      return;
    }
    pref(state, "toys", "rope", 0.04);
    var variant = pickVariant(state, "tug", [
      ["grip", 3],
      ["shake", 0.4 + state.temperament.excitability * 2.6],
      ["release", 0.3 + state.temperament.sensitivity * 2.2],
      ["win", 0.3 + state.temperament.independence * 2.2]
    ]);
    if (variant === "release") {
      drive(state, "anxiety", 0.09);
      drive(state, "comfort", -0.04);
      pose(state, "tug", "stand", "nervous", "rug", 0.5);
      say(state, "She pulls gently, then lets go and licks your hand.");
    } else if (variant === "shake") {
      drive(state, "anxiety", 0.1);
      drive(state, "energy", -0.025);
      if (rand(state) < barkChance(state)) {
        say(state, "Woof! She shakes the rope and bounces back for more.");
      } else {
        say(state, "She shakes the rope hard and bounces back for more.");
      }
    } else if (variant === "win") {
      pose(state, "tug", "run", "playful", "rug", 0.62);
      say(state, "She wins the rope and parades it around the rug.");
    } else {
      state.trust = clamp(state.trust + 0.01, 0, 1);
      drive(state, "anxiety", -0.04);
      say(state, "She leans back, paws braced, and pulls with a wagging tail.");
    }
    perform(state, {
      type: "play", kind: "tug",
      outcome: variant === "release" ? "partial" : "success",
      variant: variant, refusal: variant === "release" ? "partial" : null, item: "rope",
      phases: [
        ph("cue", 450, "tug", "bow", "playful", "rug", 0.5, { item: "rope", gazeY: 0.2 }),
        ph("grip", 900, "tug", "stand", "playful", "rug", 0.5, { item: "rope" }),
        ph("attempt", variant === "shake" ? 1300 : 1100, "tug", variant === "win" ? "run" : "stand",
          variant === "release" ? "nervous" : "playful", "rug", variant === "win" ? 0.62 : 0.5, { item: "rope" }),
        ph("settle", 900, "tug", variant === "release" ? "sit" : "bow",
          variant === "release" ? "content" : "playful", "rug", variant === "win" ? 0.62 : 0.5, { item: "rope", gazeX: 0, gazeY: -0.2 })
      ]
    });
    growth(state, 0.33 * factor, "play");
  }

  function playPuzzle(state, factor) {
    var driveFood = state.temperament.foodDrive;
    var alreadyCalm = state.drives.curiosity < 0.15 && state.drives.boredom < 0.2;
    drive(state, "curiosity", -0.28 * factor);
    drive(state, "boredom", -0.21 * factor);
    drive(state, "energy", -0.025);
    drive(state, "anxiety", -0.06);
    drive(state, "social", -0.05);
    drive(state, "hunger", -0.03);
    pref(state, "toys", "puzzle", 0.04);
    pose(state, "puzzle", "stand", "curious", "rug", 0.5);
    if (alreadyCalm) {
      say(state, "She noses the puzzle once, looks up, then back at you instead.");
      perform(state, {
        type: "play", kind: "puzzle", outcome: "partial", variant: "nose-once", refusal: "partial", item: "puzzle",
        phases: [
          ph("cue", 500, "puzzle", "stand", "curious", "rug", 0.5, { item: "puzzle", gazeY: 0.4 }),
          ph("attempt", 800, "puzzle", "stand", "curious", "rug", 0.5, { item: "puzzle", gazeY: 0.4 }),
          ph("settle", 900, "puzzle", "sit", "content", "rug", 0.5, { gazeX: 0, gazeY: -0.3 })
        ]
      });
      growth(state, 0.1, "play");
      return;
    }
    var variant = pickVariant(state, "puzzle", [
      ["reward", 0.8 + driveFood * 2.4],
      ["paw", stage(state) === "puppy" ? 2.2 : 1.5],
      ["nose", 1.4 + state.drives.curiosity]
    ]);
    if (variant === "reward") {
      pose(state, "puzzle", "sit", "proud", "rug", 0.5);
      state.training.accidentalPaw = clamp(state.training.accidentalPaw + 0.015, 0, 1);
      say(state, "She paws the last piece loose and crunches the treat inside.");
      if (not(state.memory.flags.puzzleSolved)) {
        state.memory.flags.puzzleSolved = true;
        moment(state, "She worked out the puzzle toy.", "play");
      }
    } else if (variant === "paw") {
      say(state, stage(state) === "puppy" ? "She bats the puzzle with both paws and chases it in a circle." : "She paws one piece halfway loose, then looks up for help.");
    } else {
      say(state, "She sniffs each corner, then nudges one piece aside with her nose.");
    }
    perform(state, {
      type: "play", kind: "puzzle",
      outcome: variant === "reward" ? "success" : "partial",
      variant: variant, refusal: variant === "reward" ? null : "partial",
      item: "puzzle", effect: variant === "reward" ? "treat" : null,
      phases: [
        ph("cue", 500, "puzzle", "stand", "curious", "rug", 0.5, { item: "puzzle", gazeY: 0.4 }),
        ph("search", 1100, "puzzle", "stand", "curious", "rug", 0.5, { item: "puzzle", gazeY: 0.45 }),
        ph("attempt", 1100, "puzzle", variant === "nose" ? "stand" : "bow", "curious", "rug", 0.5, { item: "puzzle", gazeY: 0.4 }),
        ph(variant === "reward" ? "reward" : "settle", 1000, "puzzle",
          variant === "reward" ? "sit" : "stand", variant === "reward" ? "proud" : "curious",
          "rug", 0.5, { item: "puzzle", gazeY: variant === "reward" ? 0.3 : -0.2 })
      ]
    });
    growth(state, 0.32 * factor, "play");
  }

  function playHide(state, factor) {
    var rounds = num(state.memory.flags.hideRounds, 0);
    state.memory.flags.hideRounds = rounds + 1;
    drive(state, "social", -0.2);
    drive(state, "curiosity", -0.16);
    drive(state, "boredom", -0.25 * factor);
    drive(state, "energy", -0.05);
    var spots = [
      { spot: "box", x: 0.66 },
      { spot: "window", x: 0.22 },
      { spot: "centre", x: 0.5 },
      { spot: "toybox", x: 0.78 }
    ];
    var found = spots[Math.floor(rand(state) * spots.length)];
    var skillHelp = state.training.name * 0.2 + state.training.come * 0.15;
    var variant;
    if (rounds === 0) variant = "first";
    else variant = pickVariant(state, "hide", [
      ["peek", 1 + Math.min(rounds, 6) * 0.45],
      ["search", 2.6],
      ["found", 0.8 + skillHelp * 4],
      ["whine", 0.15 + state.temperament.sensitivity * 1.4]
    ]);
    pose(state, "hide", "run", "playful", found.spot, found.x);
    if (variant === "first") {
      say(state, "She sniffs the room, then finds you and wags hard.");
      moment(state, "First game of hide and seek.", "play");
    } else if (variant === "peek" || variant === "found") {
      drive(state, "anxiety", -0.06);
      pose(state, "hide", "bow", "proud", found.spot, found.x);
      say(state, variant === "peek" ? "She peeks into the old hiding place first, then finds you fast." : "She checks two spots, then finds you and bounces.");
    } else if (variant === "whine") {
      drive(state, "anxiety", 0.1);
      pose(state, "hide", "stand", "nervous", "centre", 0.5);
      say(state, "She whines once, then follows your voice to you.");
    } else {
      say(state, "She works the room nose first and finds you behind the door.");
    }
    var endSpot = variant === "whine" ? "centre" : found.spot;
    var endX = variant === "whine" ? 0.5 : found.x;
    perform(state, {
      type: "play", kind: "hide",
      outcome: variant === "whine" ? "partial" : "success",
      variant: variant, refusal: variant === "whine" ? "partial" : null,
      extra: { foundSpot: found.spot },
      phases: [
        ph("cue", 500, "hide", "stand", "curious", "centre", 0.5, { gazeX: 0.5 }),
        ph("search", variant === "found" ? 800 : 1400, "hide", "run", "playful", "window", 0.22, { gazeY: 0.3 }),
        ph("peek", 800, "hide", "stand", "curious", variant === "peek" ? "box" : endSpot, variant === "peek" ? 0.66 : endX, { gazeX: 0.3 }),
        ph("found", 900, "hide", variant === "whine" ? "stand" : "bow",
          variant === "whine" ? "nervous" : "proud", endSpot, endX, { gazeX: 0, gazeY: -0.2 }),
        ph("settle", 800, "hide", variant === "whine" ? "sit" : "bow",
          variant === "whine" ? "content" : "playful", endSpot, endX, {})
      ]
    });
    growth(state, 0.36 * factor, "play");
  }

  function resolvePlay(state, action) {
    var kind = action.kind || "fetch";
    if (["fetch", "tug", "puzzle", "hide"].indexOf(kind) < 0) kind = "fetch";
    if (state.drives.energy < 0.15) {
      pose(state, "rest", "lie", "sleepy", "bed", state.dog.x);
      drive(state, "boredom", 0.03);
      say(state, "She looks at the toy, then curls up instead. She is too tired and would rather nap.");
      perform(state, {
        type: "play", kind: kind, outcome: "refusal", variant: "too-tired", refusal: "strong",
        phases: [
          ph("cue", 500, "rest", "stand", "sleepy", "bed", state.dog.x, { gazeY: 0.2 }),
          ph("settle", 1200, "rest", "lie", "sleepy", "bed", state.dog.x, {})
        ]
      });
      return true;
    }
    if (state.drives.toilet > 0.92) {
      pose(state, "askOut", "stand", "nervous", "door", 0.08);
      say(state, "She looks away from the toy and waits by the door instead of playing.");
      perform(state, {
        type: "play", kind: kind, outcome: "refusal", variant: "needs-out", refusal: "strong",
        phases: [
          ph("cue", 500, "askOut", "stand", "nervous", "door", 0.08, { gazeX: -0.5 }),
          ph("settle", 1100, "askOut", "stand", "nervous", "door", 0.08, {})
        ]
      });
      return true;
    }
    var factor = repeatFactor(state, "play");
    if (kind === "fetch") playFetch(state, factor);
    if (kind === "tug") playTug(state, factor);
    if (kind === "puzzle") playPuzzle(state, factor);
    if (kind === "hide") playHide(state, factor);
    if (state.drives.energy < 0.18 && state.dog.expression === "playful") {
      state.dog.expression = "tired";
    }
    return true;
  }

  var routeData = {
    street: { label: "Street walk", steps: 4, energy: 0.07, fitness: 0.008, smells: 3, dog: 2, squirrel: 1, puddle: 1, mud: 0.4, detour: 1, leaf: 1, stick: 0.5 },
    park: { label: "Park walk", steps: 5, energy: 0.1, fitness: 0.012, smells: 3, dog: 3.5, squirrel: 3, puddle: 1.5, mud: 1, detour: 0.5, leaf: 1.5, stick: 2 },
    trail: { label: "Trail walk", steps: 6, energy: 0.14, fitness: 0.02, smells: 4, dog: 1.5, squirrel: 2.5, puddle: 1, mud: 2, detour: 2, leaf: 2, stick: 2.5 },
    stream: { label: "Stream walk", steps: 5, energy: 0.11, fitness: 0.014, smells: 3, dog: 1, squirrel: 1.5, puddle: 1, mud: 2.5, detour: 1, leaf: 2, stick: 2 }
  };

  function addSouvenir(state, item) {
    if (state.inventory.souvenirs.indexOf(item) < 0) {
      state.inventory.souvenirs.push(item);
    }
    while (state.inventory.souvenirs.length > 8) state.inventory.souvenirs.shift();
  }

  function walkEncounter(state, route, kind) {
    var flags = state.memory.flags;
    if (kind === "smells") {
      drive(state, "curiosity", -0.13);
      drive(state, "boredom", -0.08);
      return { text: "She stops to read every smell along the way.", event: "sniff" };
    }
    if (kind === "squirrel") {
      drive(state, "boredom", -0.15);
      drive(state, "energy", -0.04);
      if (not(flags.squirrelChase)) {
        flags.squirrelChase = true;
        moment(state, "She spotted a squirrel and lunged.", "walk");
      }
      if (state.training.come > 0.55 || state.training.name > 0.65) {
        drive(state, "anxiety", -0.03);
        return { text: "A squirrel darts off. She lunges, then checks back at you.", event: "alert" };
      }
      drive(state, "anxiety", 0.06);
      return { text: "A squirrel darts off and she pulls hard after it.", event: "alert" };
    }
    if (kind === "dog") {
      if (state.temperament.sociability > 0.55 && state.drives.anxiety < 0.7) {
        drive(state, "social", -0.2);
        drive(state, "anxiety", -0.04);
        return { text: "She greets another dog with a loose, wagging tail.", event: "alert" };
      }
      drive(state, "social", -0.05);
      drive(state, "anxiety", 0.12);
      return { text: "Another dog passes and she sticks close to your leg.", event: "alert" };
    }
    if (kind === "puddle") {
      if (state.temperament.boldness > 0.45) {
        state.coat.wet = clamp(state.coat.wet + 0.2, 0, 1);
        state.coat.dirt = clamp(state.coat.dirt + 0.1, 0, 1);
        drive(state, "boredom", -0.08);
        return { text: "She splashes straight through a puddle.", event: "splash" };
      }
      return { text: "She steps wide around a puddle.", event: "step-around" };
    }
    if (kind === "mud") {
      state.coat.dirt = clamp(state.coat.dirt + 0.3, 0, 1);
      drive(state, "cleanliness", -0.25);
      return { text: "She wades through mud and coats her legs.", event: "mud" };
    }
    if (kind === "detour") {
      drive(state, "energy", -0.03);
      drive(state, "curiosity", -0.1);
      return { text: "A detour takes you down a new path.", event: "detour" };
    }
    if (kind === "leaf") {
      addSouvenir(state, "leaf");
      return { text: "She carries a big leaf for a while.", event: "leaf" };
    }
    if (kind === "stick") {
      var hadStick = state.inventory.stick;
      state.inventory.stick = true;
      addSouvenir(state, "stick");
      pref(state, "toys", "stick", 0.08);
      if (not(flags.favouriteStick)) {
        flags.favouriteStick = true;
        moment(state, "She carried a stick all the way home.", "walk");
      }
      return { text: hadStick ? "She trades up to a better stick and carries it along." : "She finds a good stick and carries it along.", event: "stick" };
    }
    return { text: "She trots along happily.", event: "trot" };
  }

  function streamEncounter(state) {
    var flags = state.memory.flags;
    if (flags.streamScare) {
      drive(state, "anxiety", 0.07);
      return { text: "She stops well back from the water and will not go closer.", event: "bank" };
    }
    var scareChance = 0.08 + state.temperament.sensitivity * 0.18 - state.temperament.boldness * 0.12;
    if (stage(state) === "puppy") scareChance += 0.08;
    if (rand(state) < scareChance) {
      flags.streamScare = true;
      state.coat.wet = clamp(state.coat.wet + 0.6, 0, 1);
      state.coat.dirt = clamp(state.coat.dirt + 0.2, 0, 1);
      drive(state, "anxiety", 0.2);
      drive(state, "comfort", -0.12);
      moment(state, "She slipped at the stream and scrambled out.", "walk");
      return { text: "She slips on a wet stone and scrambles out, startled.", event: "slip" };
    }
    state.coat.wet = clamp(state.coat.wet + 0.4, 0, 1);
    state.coat.dirt = clamp(state.coat.dirt + 0.12, 0, 1);
    drive(state, "thirst", -0.15);
    drive(state, "curiosity", -0.12);
    if (state.time.weather === "heat") drive(state, "comfort", 0.12);
    return { text: "She wades in the shallows and drinks.", event: "splash" };
  }

  function walkPace(state, route, weather) {
    if (state.drives.energy < 0.3) return "plod";
    if (weather === "rain") return "hurried";
    if (weather === "snow") return "plod";
    if (weather === "heat") return route === "stream" ? "careful" : "slow-shade";
    if (state.drives.anxiety > 0.8) return "close";
    if (stage(state) === "puppy" && state.drives.energy > 0.6) return "bouncy";
    if (route === "street") return "brisk";
    if (route === "park") return "amble";
    if (route === "trail") return "steady";
    return "careful";
  }
  function walkRefusal(state, route, variant, text) {
    say(state, text);
    perform(state, {
      type: "walk", kind: "walk", outcome: "refusal", variant: variant, refusal: "strong",
      extra: { route: route, pace: "still", events: [] },
      phases: [
        ph("cue", 600, state.dog.intent, state.dog.posture, state.dog.expression, state.dog.spot, state.dog.x, {}),
        ph("settle", 1100, state.dog.intent, state.dog.posture, state.dog.expression, state.dog.spot, state.dog.x, {})
      ]
    });
    return true;
  }
  function resolveWalk(state, action) {
    var route = routeData[action.route] ? action.route : "street";
    var data = routeData[route];
    var weather = state.time.weather;
    state.dog.activity = null;
    if (state.drives.energy < 0.15) {
      pose(state, "rest", "lie", "sleepy", "bed", state.dog.x);
      return walkRefusal(state, route, "too-tired", "She is too tired for a walk. She lies down and would rather nap.");
    }
    if (weather === "rain" && (route === "trail" || route === "stream") &&
        state.temperament.sensitivity > 0.75 && state.drives.comfort < 0.35 && state.drives.toilet < 0.8) {
      pose(state, "askOut", "sit", "annoyed", "door", 0.08);
      return walkRefusal(state, route, "rain", "She balks at the rain, sits down, and will not budge.");
    }
    if (weather === "heat" && state.drives.energy < 0.25 && route === "trail") {
      pose(state, "rest", "lie", "tired", "rug", 0.5);
      return walkRefusal(state, route, "heat", "It is too hot for the trail. She lies down in the shade of the room.");
    }
    var steps = data.steps;
    var shortened = false;
    if (weather === "rain") { steps -= 1; shortened = true; }
    if (weather === "snow" && (route === "trail" || route === "stream")) { steps -= 1; shortened = true; }
    if (weather === "heat" && route === "stream" === false) { steps -= 2; shortened = true; }
    if (state.drives.energy < 0.35) { steps -= 1; shortened = true; }
    if (state.drives.anxiety > 0.88 && route === "park") { steps -= 1; shortened = true; }
    if (stage(state) === "puppy" && steps > 4) { steps = 4; shortened = true; }
    if (steps < 2) steps = 2;
    var scale = clamp(steps / data.steps, 0.4, 1.1);

    var sentences = [];
    if (state.memory.flags.backpackJoy) {
      drive(state, "anxiety", -0.05);
      drive(state, "boredom", -0.06);
      sentences.push("She bounces at the sight of the backpack.");
    } else if (state.routines.expectWalk > 0.55) {
      sentences.push("She was already waiting by the door.");
    } else if (shortened && weather === "rain") {
      sentences.push("Rain keeps the walk short.");
    } else if (shortened && weather === "heat") {
      sentences.push("Heat keeps the walk short and shady.");
    } else if (shortened && weather === "snow") {
      sentences.push("Snow slows the walk down.");
    }

    var weights = [
      ["smells", data.smells],
      ["dog", data.dog],
      ["squirrel", data.squirrel],
      ["puddle", weather === "rain" ? data.puddle + 2.5 : data.puddle],
      ["mud", weather === "rain" || weather === "snow" ? data.mud + 1.5 : data.mud],
      ["detour", data.detour],
      ["leaf", state.time.season === "autumn" ? data.leaf + 1.5 : data.leaf],
      ["stick", data.stick]
    ];
    weights = weights.map(function (entry) {
      return [entry[0], noveltyWeight(state, "walk", entry[0] === "smells" ? "sniff" : entry[0], entry[1])];
    });
    var picks = route === "stream" ? 1 : 2;
    if (steps >= 5 && rand(state) < 0.5) picks += 1;
    var chosen = [];
    while (chosen.length < picks && weights.length > 0) {
      var total = 0;
      weights.forEach(function (entry) { total += entry[1]; });
      var roll = rand(state) * total;
      var index = 0;
      while (index < weights.length - 1 && roll > weights[index][1]) {
        roll -= weights[index][1];
        index += 1;
      }
      chosen.push(weights[index][0]);
      weights.splice(index, 1);
    }
    var events = [];
    if (route === "stream") {
      var streamResult = streamEncounter(state);
      sentences.push(streamResult.text);
      events.push(streamResult.event);
    }
    chosen.forEach(function (kind) {
      var result = walkEncounter(state, route, kind);
      events.push(result.event);
      if (sentences.length < 3) sentences.push(result.text);
    });

    var energyCost = data.energy * scale * (1.15 - state.body.fitness * 0.35);
    if (weather === "snow") energyCost += 0.02;
    drive(state, "energy", -energyCost);
    drive(state, "boredom", -0.3 * scale);
    drive(state, "curiosity", -0.18 * scale);
    drive(state, "social", -0.12 * scale);
    drive(state, "anxiety", -0.08 * scale);
    drive(state, "hunger", 0.1 * scale + 0.02);
    drive(state, "thirst", weather === "heat" ? 0.2 : 0.1 * scale);
    state.drives.toilet = 0.05;
    state.body.fitness = clamp(state.body.fitness + data.fitness * scale, 0, 1);
    if (state.body.condition > 0) {
      state.body.condition = clamp(state.body.condition - 0.01, -1, 1);
    }
    if (weather === "rain") {
      state.coat.wet = clamp(state.coat.wet + 0.45, 0, 1);
      drive(state, "comfort", -0.06);
    }
    if (weather === "snow") {
      state.coat.wet = clamp(state.coat.wet + 0.2, 0, 1);
      if (stage(state) === "puppy") drive(state, "boredom", -0.06);
    }
    if (route === "trail") state.coat.tangles = clamp(state.coat.tangles + 0.08, 0, 1);
    drive(state, "cleanliness", -state.coat.dirt * 0.2);
    state.trust = clamp(state.trust + 0.01, 0, 1);

    state.routines.walks += 1;
    state.routines.expectWalk = clamp(state.routines.expectWalk + 0.13, 0, 0.9);
    state.routines.expectFeed = clamp(state.routines.expectFeed + 0.05, 0, 1);
    if (not(state.memory.flags.backpackJoy) && state.routines.walks >= 3 && rand(state) < 0.6) {
      state.memory.flags.backpackJoy = true;
      moment(state, "She dances when the backpack comes out.", "walk");
    }
    var firstFlag = "walked" + route.charAt(0).toUpperCase() + route.slice(1);
    if (not(state.memory.flags[firstFlag])) {
      state.memory.flags[firstFlag] = true;
      if (route === "trail" || route === "stream") {
        moment(state, route === "trail" ? "First trail walk." : "First stream walk.", "walk");
      }
    }

    var tired = state.drives.energy < 0.25;
    if (tired && sentences.length < 3) {
      sentences.push("She plods along, ready to flop down at home.");
    } else if (sentences.length < 3) {
      if (state.drives.thirst > 0.65) sentences.push("She keeps licking her lips for the water bowl.");
      else if (state.drives.hunger > 0.65) sentences.push("She is already hoping for food at home.");
      else sentences.push("She is settled as she trots along.");
    }
    var label = (shortened ? "Short " : "") + data.label.toLowerCase();
    label = label.charAt(0).toUpperCase() + label.slice(1);
    var total = Math.max(5, steps + 1);
    var pace = walkPace(state, route, weather);
    var paceMs = { brisk: 1150, amble: 1500, steady: 1400, careful: 1650, hurried: 1000, plod: 1900, "slow-shade": 1800, close: 1300, bouncy: 1050 }[pace];
    var walkMs = Math.round(steps * paceMs + events.length * 650);
    state.dog.activity = {
      kind: "walk",
      label: label,
      step: 0,
      total: total,
      route: route,
      weather: weather,
      pace: pace,
      events: events.slice(),
      outcome: "outing",
      variant: route + "-" + pace,
      durationMs: walkMs,
      shortened: shortened
    };
    pose(state, route === "trail" || route === "stream" ? "hike" : "walk",
      "walk",
      state.coat.dirt > 0.55 ? "muddy" : tired ? "tired" : "content",
      "door", 0.08);
    say(state, sentences.slice(0, 3).join(" "));
    var walkIntent = route === "trail" || route === "stream" ? "hike" : "walk";
    var walkPhases = [
      ph("cue", 600, walkIntent, "stand", "playful", "door", 0.08, { gazeX: -0.5 }),
      ph("depart", 800, walkIntent, "walk", "content", "door", 0.08, { pace: pace })
    ];
    events.forEach(function (event, index) {
      walkPhases.push(ph("event", 900, walkIntent,
        event === "sniff" || event === "leaf" || event === "stick" ? "stand" : "walk",
        event === "alert" ? "curious" : event === "mud" || event === "splash" ? "playful" : "content",
        "door", 0.08, { event: event, pace: pace, stepIndex: index }));
    });
    walkPhases.push(ph("outing", Math.max(900, walkMs - 2300 - events.length * 900), walkIntent, "walk",
      state.dog.expression, "door", 0.08, { pace: pace }));
    walkPhases.push(ph("settle", 900, walkIntent, "walk", state.dog.expression, "door", 0.08, { pace: pace }));
    var walkPerf = perform(state, {
      type: "walk", kind: "walk", outcome: "outing", variant: route + "-" + pace,
      revealAtMs: 600,
      extra: { route: route, weather: weather, pace: pace, events: events.slice(), shortened: shortened, steps: steps },
      recentKeys: events.map(function (event) { return "walk:" + event; }),
      phases: walkPhases
    });
    state.dog.activity.durationMs = walkPerf.durationMs;
    growth(state, 0.5 * scale * repeatFactor(state, "walk"), "walk");
    return true;
  }

  var cueData = {
    name: { difficulty: 0.15, posture: "stand", partPosture: "stand", missPosture: "stand", done: "She turns to you at once, ears up.", part: "She looks up, then back at the smell.", miss: "She looks away and keeps sniffing." },
    sit: { difficulty: 0.3, posture: "sit", partPosture: "stand", missPosture: "stand", done: "She sits, tail sweeping the floor.", part: "She gets halfway down, then pops back up.", miss: "She circles once, looks away, and stays standing." },
    paw: { difficulty: 0.45, posture: "sit", partPosture: "sit", missPosture: "stand", done: "She lifts a paw into your hand.", part: "She lifts a paw halfway, then puts it down early.", miss: "She looks away from your hand and sniffs the floor instead." },
    spin: { difficulty: 0.55, posture: "stand", partPosture: "stand", missPosture: "stand", done: "She spins in a neat circle.", part: "She turns halfway and wags at you.", miss: "She tilts her head, looks away, and steps sideways." },
    roll: { difficulty: 0.65, posture: "roll", partPosture: "lie", missPosture: "lie", done: "She rolls right over and pops back up.", part: "She flops halfway onto her side and stops there.", miss: "She lies down, looks away, and looks pleased with herself." },
    come: { difficulty: 0.4, posture: "run", partPosture: "run", missPosture: "stand", done: "She comes straight to you and sits.", part: "She comes halfway, then veers to a toy.", miss: "She looks away and keeps exploring." }
  };
  function trainPerform(state, cue, result, variant, refusal) {
    var data = cueData[cue];
    var attemptPosture = result === "success" ? data.posture : result === "partial" ? data.partPosture : data.missPosture;
    var startX = cue === "come" ? 0.85 : 0.5;
    var attemptX = cue === "come" ? (result === "success" ? 0.5 : result === "partial" ? 0.68 : 0.85) : 0.5;
    var attemptSpot = cue === "come" && result === "partial" ? "toybox" : "centre";
    var extra = { cue: cue, skill: Math.round(state.training[cue] * 100) / 100 };
    if (cue === "spin" || cue === "roll") extra.rotations = result === "success" ? 1 : result === "partial" ? 0.5 : 0;
    if (cue === "come") extra.distance = result === "success" ? 1 : result === "partial" ? 0.5 : 0;
    if (cue === "paw") extra.pawHeight = result === "success" ? 1 : result === "partial" ? 0.5 : 0;
    if (cue === "sit") extra.sitDepth = result === "success" ? 1 : result === "partial" ? 0.5 : 0;
    if (variant === cue + "-too-tired" || variant === cue + "-needs-out") {
      perform(state, {
        type: "train", kind: "train", outcome: result, variant: variant, refusal: refusal,
        extra: extra,
        phases: [
          ph("cue", 550, state.dog.intent, state.dog.posture, state.dog.expression, state.dog.spot, state.dog.x, { cue: cue }),
          ph("settle", 1150, state.dog.intent, state.dog.posture, state.dog.expression, state.dog.spot, state.dog.x, { cue: cue })
        ]
      });
      return;
    }
    perform(state, {
      type: "train", kind: "train", outcome: result, variant: variant, refusal: refusal,
      effect: result === "miss" ? null : "praise", extra: extra,
      phases: [
        ph("cue", 550, "train", "stand", "curious", cue === "come" ? "toybox" : "centre", startX, { cue: cue, gazeX: 0, gazeY: -0.3 }),
        ph("anticipation", 600, "train", cue === "roll" ? "lie" : cue === "paw" || cue === "sit" ? "sit" : "stand",
          "curious", cue === "come" ? "toybox" : "centre", startX, { cue: cue, gazeX: 0, gazeY: -0.2 }),
        ph("attempt", cue === "spin" || cue === "roll" || cue === "come" ? 1300 : 900, "train", attemptPosture,
          result === "success" ? "proud" : "curious", attemptSpot, attemptX,
          { cue: cue, rotations: extra.rotations || 0, gazeX: result === "miss" ? 0.6 : 0, gazeY: result === "miss" ? 0.3 : -0.2 }),
        ph(result === "miss" ? "encourage" : "praise", 800, "train",
          cue === "come" && result === "success" ? "sit" : attemptPosture === "roll" ? "sit" : attemptPosture,
          result === "success" ? "proud" : "content", attemptSpot, attemptX, { cue: cue, gazeX: 0, gazeY: -0.3 }),
        ph("settle", 700, "train",
          cue === "come" && result === "success" ? "sit" : attemptPosture === "roll" ? "sit" : attemptPosture,
          result === "success" ? "proud" : "content", attemptSpot, attemptX, { cue: cue })
      ]
    });
  }

  function resolveTrain(state, action) {
    var cue = cueData[action.cue] ? action.cue : "name";
    var data = cueData[cue];
    state.training.lastCue = cue;
    state.training.lastCueTick = state.tickCount;
    state.training.lastCueAction = state.visit.actions;
    if (state.drives.energy < 0.08) {
      state.training.lastResult = "miss";
      pose(state, "train", "lie", "sleepy", "bed", state.dog.x);
      say(state, "She is too tired and lies down instead. Training can wait until she has rested.");
      trainPerform(state, cue, "miss", cue + "-too-tired", "strong");
      return true;
    }
    if (state.drives.toilet > 0.92) {
      state.training.lastResult = "miss";
      pose(state, "askOut", "stand", "nervous", "door", 0.08);
      say(state, "She looks away and waits by the door. She needs out first.");
      trainPerform(state, cue, "miss", cue + "-needs-out", "strong");
      return true;
    }
    if (cue === "roll" && state.drives.anxiety > 0.88) {
      state.training.lastResult = "partial";
      pose(state, "train", "lie", "nervous", "centre", 0.5);
      say(state, "She flops halfway onto her side but will not roll. She feels too on edge.");
      state.training.roll = clamp(state.training.roll + 0.01, 0, 1);
      trainPerform(state, cue, "partial", "roll-anxious", "partial");
      growth(state, 0.12, "train");
      return true;
    }
    var skill = state.training[cue];
    var distraction = state.drives.curiosity * 0.12 + state.drives.boredom * 0.05 +
      state.drives.hunger * 0.1 + state.drives.toilet * 0.12 + state.drives.anxiety * 0.14;
    if (state.drives.energy < 0.3) distraction += 0.12;
    if (state.drives.energy > 0.9 && state.temperament.excitability > 0.65) distraction += 0.08;
    if (stage(state) === "puppy") distraction += 0.07;
    var score = 0.42 + skill * 0.55 + state.trust * 0.14 +
      state.temperament.foodDrive * 0.05 - data.difficulty * 0.34 -
      state.temperament.independence * 0.06 - distraction + (rand(state) - 0.5) * 0.34;
    var result = score >= 0.48 ? "success" : score >= 0.3 ? "partial" : "miss";
    if (skill > 0.85 && result === "miss") result = "partial";
    var learnRate = stage(state) === "young" ? 1.15 : stage(state) === "puppy" ? 0.85 : 1;
    var gain = result === "success" ? 0.05 : result === "partial" ? 0.03 : 0.01;
    var before = skill;
    state.training[cue] = clamp(skill + gain * (1 - skill) * learnRate + 0.004, 0, 1);
    state.training.lastResult = result;
    drive(state, "energy", -0.015);
    drive(state, "boredom", -0.1);
    drive(state, "curiosity", -0.05);
    drive(state, "social", -0.08);
    if (result === "success") {
      drive(state, "anxiety", -0.05);
      state.trust = clamp(state.trust + 0.008, 0, 1);
    }
    if (result === "miss" && state.temperament.sensitivity > 0.65) {
      drive(state, "anxiety", 0.05);
    }
    if (cue === "paw" && result === "miss" === false) {
      state.training.accidentalPaw = clamp(state.training.accidentalPaw + 0.02, 0, 1);
    }
    var offeredPaw = cue === "paw" === false && state.training.accidentalPaw > 0.45 && rand(state) < 0.3;
    var finalPosture = result === "success" ? data.posture : result === "partial" ? data.partPosture : data.missPosture;
    var finalSpot = cue === "come" && result === "partial" ? "toybox" : "centre";
    var finalX = cue === "come" ? (result === "success" ? 0.5 : result === "partial" ? 0.68 : 0.85) : 0.5;
    pose(state, "train", finalPosture,
      result === "success" ? "proud" : "curious",
      finalSpot, finalX);
    if (cue === "name" || cue === "come") {
      state.dog.gazeX = 0;
      state.dog.gazeY = 0;
    }
    var text = result === "success" ? data.done : result === "partial" ? data.part : data.miss;
    if (offeredPaw) {
      pose(state, "train", "sit", "playful", "centre", 0.5);
      text = "She offers a paw instead, hoping that was the trick.";
      state.training.accidentalPaw = clamp(state.training.accidentalPaw + 0.015, 0, 1);
    } else if (result === "success" && (cue === "spin" || cue === "roll" || cue === "come") &&
        rand(state) < barkChance(state)) {
      text = "Woof! " + text;
    }
    say(state, text);
    trainPerform(state, cue, result,
      offeredPaw ? cue + "-offered-paw" : cue + "-" + result,
      result === "miss" ? "strong" : result === "partial" ? "partial" : null);
    var crossed = (before < 0.5 && state.training[cue] >= 0.5) ||
      (before < 0.85 && state.training[cue] >= 0.85);
    if (crossed && result === "success") {
      var label = cue === "roll" ? "roll over" : cue;
      moment(state, "She is getting reliable at " + label + ".", "train");
    }
    growth(state, (result === "success" ? 0.3 : result === "partial" ? 0.2 : 0.08) *
      repeatFactor(state, "train"), "train");
    return true;
  }

  var foodData = {
    kibble: { relief: 0.45, condition: 0, thirst: 0.06, chewMs: 2600, chews: 8, text: "She crunches through the kibble." },
    chicken: { relief: 0.35, condition: 0.015, thirst: 0, chewMs: 1600, chews: 4, text: "She eats the chicken first, fast." },
    cheese: { relief: 0.18, condition: 0.025, thirst: 0.02, chewMs: 1900, chews: 3, text: "She takes the cheese gently and looks for more." },
    carrot: { relief: 0.15, condition: -0.01, thirst: -0.02, chewMs: 2300, chews: 6, text: "She crunches the carrot in pieces." },
    cucumber: { relief: 0.1, condition: -0.01, thirst: -0.06, chewMs: 1900, chews: 5, text: "She crunches the cucumber and licks her lips." },
    berry: { relief: 0.12, condition: -0.005, thirst: -0.03, chewMs: 2100, chews: 2, text: "She rolls a berry around, then eats it." }
  };
  function feedPerform(state, food, outcome, variant, refusal) {
    var data = foodData[food];
    var eating = outcome === "success";
    perform(state, {
      type: "feed", kind: "feed", outcome: outcome, variant: variant, refusal: refusal, item: food,
      extra: { food: food, chews: eating ? data.chews : 0 },
      phases: [
        ph("cue", 500, "eat", "stand", "curious", "bowl", 0.9, { item: food, gazeY: 0.4 }),
        ph("sniff", 700, "eat", "stand", "curious", "bowl", 0.9, { item: food, gazeY: 0.45 }),
        ph(eating ? "chew" : "refuse", eating ? data.chewMs : 800, "eat", "stand",
          eating ? "content" : "curious", "bowl", 0.9,
          { item: food, chews: eating ? data.chews : 0, gazeY: eating ? 0.45 : 0, gazeX: eating ? 0 : -0.5 }),
        ph("settle", 800, "eat", "stand", eating ? "content" : "curious", "bowl", 0.9, { item: food, gazeY: 0.1 })
      ]
    });
  }

  function resolveFeed(state, action) {
    var food = foodData[action.food] ? action.food : "kibble";
    var data = foodData[food];
    var liking = state.preferences.foods[food];
    var wasBegging = state.dog.intent === "beg";
    if (liking < -0.55 && rand(state) < 0.5 && state.drives.hunger < 0.75) {
      pref(state, "foods", food, -0.02);
      pose(state, "eat", "stand", "curious", "bowl", 0.9);
      say(state, "She sniffs the " + food + " and looks away.");
      feedPerform(state, food, "refusal", food + "-dislike", "strong");
      return true;
    }
    if (state.drives.hunger < 0.08 && state.temperament.foodDrive < 0.75) {
      pose(state, "eat", "stand", "content", "bowl", 0.9);
      say(state, "She sniffs the bowl, looks away, and wanders off. She is full.");
      feedPerform(state, food, "refusal", food + "-full", "strong");
      return true;
    }
    drive(state, "hunger", -data.relief);
    drive(state, "thirst", data.thirst);
    drive(state, "toilet", 0.06);
    drive(state, "comfort", 0.05);
    drive(state, "boredom", -0.05);
    state.body.condition = clamp(state.body.condition + data.condition, -1, 1);
    var before = liking;
    pref(state, "foods", food, 0.03 + state.temperament.foodDrive * 0.02);
    state.routines.feeds += 1;
    state.routines.expectFeed = clamp(state.routines.expectFeed + 0.1, 0, 0.9);
    if (wasBegging && (food === "cheese" || food === "chicken")) {
      state.memory.flags.beggingRewarded = true;
      state.training.accidentalPaw = clamp(state.training.accidentalPaw + 0.03, 0, 1);
    }
    pose(state, "eat", "stand", "content", "bowl", 0.9);
    say(state, data.text);
    feedPerform(state, food, "success", food, null);
    if (before < 0.6 && state.preferences.foods[food] >= 0.6) {
      moment(state, "She has decided " + food + " is a favourite.", "feed");
    }
    growth(state, 0.25 * repeatFactor(state, "feed"), "feed");
    return true;
  }

  function resolveTreat(state) {
    var cue = state.training.lastCue;
    var result = state.training.lastResult;
    var recent = typeof state.training.lastCueAction === "number" &&
      state.visit.actions - state.training.lastCueAction <= 2;
    var wasBegging = state.dog.intent === "beg";
    drive(state, "hunger", -0.08);
    drive(state, "comfort", 0.04);
    state.body.condition = clamp(state.body.condition + 0.008, -1, 1);
    pose(state, "eat", "sit", "content", "centre", 0.5);
    if (cue && (result === "success" || result === "partial") && recent &&
        state.training.rewardedCue === cue === false) {
      var skill = state.training[cue];
      state.training[cue] = clamp(skill + 0.035 * (1 - skill), 0, 1);
      state.training.rewardedCue = cue;
      say(state, "Good timing. The treat lands right after the trick.");
    } else if (wasBegging) {
      state.memory.flags.beggingRewarded = true;
      state.training.accidentalPaw = clamp(state.training.accidentalPaw + 0.04, 0, 1);
      pose(state, "beg", "beg", "playful", "centre", 0.5);
      say(state, "She takes the treat and begs for another.");
    } else {
      say(state, "She takes the treat gently.");
    }
    var treatVariant = cue && (result === "success" || result === "partial") && recent ? "timed-reward" : wasBegging ? "begging" : "plain";
    perform(state, {
      type: "treat", kind: "treat", outcome: "success", variant: treatVariant, item: "treat",
      effect: treatVariant === "timed-reward" ? "praise" : null,
      extra: { cue: cue || null, timed: treatVariant === "timed-reward" },
      phases: [
        ph("cue", 450, wasBegging ? "beg" : "eat", wasBegging ? "beg" : "sit", "playful", "centre", 0.5, { item: "treat", gazeY: -0.4 }),
        ph("anticipation", 550, wasBegging ? "beg" : "eat", wasBegging ? "beg" : "sit", "playful", "centre", 0.5, { item: "treat", gazeY: -0.4 }),
        ph("take", 700, "eat", "sit", "content", "centre", 0.5, { item: "treat", gazeY: -0.2 }),
        ph("chew", 900, "eat", "sit", "content", "centre", 0.5, { item: "treat", chews: 3, gazeY: 0.2 }),
        ph("settle", 800, wasBegging ? "beg" : "eat", wasBegging ? "beg" : "sit",
          treatVariant === "timed-reward" ? "proud" : "content", "centre", 0.5, { gazeX: 0, gazeY: -0.3 })
      ]
    });
    growth(state, 0.12 * repeatFactor(state, "treat"), "treat");
    return true;
  }

  function resolveGroom(state, action) {
    var kind = ["brush", "bath", "dry", "paws", "nails"].indexOf(action.kind) >= 0 ? action.kind : "brush";
    var groomOutcome = "success";
    var groomVariant = kind;
    var groomItem = { brush: "brush", bath: "bath", dry: "towel", paws: "towel", nails: "clippers" }[kind];
    if (kind === "brush") {
      var rough = state.coat.tangles > 0.6 && state.temperament.sensitivity > 0.65;
      state.coat.tangles = clamp(state.coat.tangles - (rough ? 0.18 : 0.35), 0, 1);
      state.coat.dirt = clamp(state.coat.dirt - 0.08, 0, 1);
      state.coat.fullness = clamp(state.coat.fullness + 0.05, 0, 1);
      drive(state, "cleanliness", 0.1);
      drive(state, "comfort", rough ? -0.03 : 0.08);
      drive(state, "anxiety", rough ? 0.05 : -0.06);
      pref(state, "zones", "side", 0.02);
      var brushes = num(state.memory.flags.brushCount, 0) + 1;
      state.memory.flags.brushCount = brushes;
      if (rough === false && brushes >= 3 && not(state.memory.flags.brushTrust)) {
        state.memory.flags.brushTrust = true;
        moment(state, "She leans into the brush now.", "groom");
      }
      if (rough) { groomOutcome = "partial"; groomVariant = "brush-tangle"; }
      pose(state, "groomed", "lie", rough ? "annoyed" : "content", "rug", 0.5);
      say(state, rough ? "She flinches at a tangle, then settles." : "She leans into the brush and sighs.");
    }
    if (kind === "bath") {
      var wary = state.memory.flags.bathWary || state.temperament.sensitivity > 0.7;
      state.coat.dirt = 0.05;
      state.coat.wet = 0.9;
      state.coat.tangles = clamp(state.coat.tangles - 0.15, 0, 1);
      drive(state, "cleanliness", 0.5);
      state.drives.cleanliness = clamp(Math.max(state.drives.cleanliness, 0.92), 0, 1);
      drive(state, "comfort", wary ? -0.1 : 0.02);
      drive(state, "anxiety", wary ? 0.12 : 0.03);
      if (not(state.memory.flags.bathDone)) {
        state.memory.flags.bathDone = true;
        moment(state, "First bath. She shook water everywhere.", "groom");
        if (wary) state.memory.flags.bathWary = true;
      }
      if (wary) { groomOutcome = "partial"; groomVariant = "bath-wary"; }
      pose(state, "bath", "stand", wary ? "nervous" : "content", "centre", 0.5);
      say(state, wary ? "She endures the bath, then shakes water everywhere." : "She stands for the bath, then shakes water everywhere.");
    }
    if (kind === "dry") {
      var wasDry = state.coat.wet < 0.05;
      if (wasDry) { groomOutcome = "refusal"; groomVariant = "already-dry"; }
      state.coat.wet = clamp(state.coat.wet - 0.6, 0, 1);
      state.coat.fullness = clamp(state.coat.fullness + 0.08, 0, 1);
      drive(state, "comfort", 0.1);
      drive(state, "anxiety", -0.04);
      if (wasDry === false && state.coat.wet > 0.25) { groomOutcome = "partial"; groomVariant = "mostly-dry"; }
      pose(state, "groomed", "stand", wasDry ? "curious" : "content", "rug", 0.5);
      say(state, wasDry ? "She is already dry and steps away from the towel." : state.coat.wet > 0.25 ? "She is mostly dry and very fluffy." : "She is dry, fluffy, and pleased.");
    }
    if (kind === "paws") {
      var muddy = state.coat.dirt > 0.35;
      state.coat.dirt = clamp(state.coat.dirt - 0.18, 0, 1);
      drive(state, "cleanliness", muddy ? 0.16 : 0.06);
      drive(state, "comfort", 0.04);
      pref(state, "zones", "paw", 0.015);
      groomVariant = muddy ? "paws-muddy" : "paws-clean";
      pose(state, "groomed", "sit", "content", "door", 0.08);
      say(state, muddy ? "The mud comes off her paws in clumps." : "She holds still while you wipe her paws.");
    }
    if (kind === "nails") {
      if (state.drives.energy < 0.08) {
        pose(state, "rest", "lie", "sleepy", "bed", state.dog.x);
        say(state, "She is too tired and too sleepy for nail trimming.");
        perform(state, {
          type: "groom", kind: "groom", outcome: "refusal", variant: "nails-too-tired", refusal: "strong", item: "clippers",
          phases: [
            ph("cue", 500, "rest", "lie", "sleepy", "bed", state.dog.x, { item: "clippers" }),
            ph("settle", 1100, "rest", "lie", "sleepy", "bed", state.dog.x, {})
          ]
        });
        return true;
      }
      var calm = state.trust > 0.6 && state.temperament.sensitivity < 0.65;
      drive(state, "anxiety", calm ? 0.02 : 0.1);
      drive(state, "comfort", calm ? 0.02 : -0.05);
      pref(state, "zones", "paw", calm ? 0.01 : -0.02);
      if (calm === false) { groomOutcome = "partial"; groomVariant = "nails-one-paw"; }
      pose(state, "groomed", "lie", calm ? "content" : "nervous", "rug", 0.5);
      say(state, calm ? "She rests her chin down and lets you trim her nails." : "You manage one paw before she pulls away.");
      if (calm && not(state.memory.flags.nailsCalm)) {
        state.memory.flags.nailsCalm = true;
        moment(state, "She stayed calm for a nail trim.", "groom");
      }
    }
    var groomIntent = kind === "bath" ? "bath" : "groomed";
    var groomSpot = kind === "bath" ? "centre" : kind === "paws" ? "door" : "rug";
    var groomX = kind === "paws" ? 0.08 : 0.5;
    perform(state, {
      type: "groom", kind: "groom", outcome: groomOutcome, variant: groomVariant,
      refusal: groomOutcome === "refusal" ? "strong" : groomOutcome === "partial" ? "partial" : null,
      item: groomItem, effect: kind === "bath" ? "shake" : kind === "dry" ? "fluff" : null,
      extra: { groomKind: kind },
      phases: [
        ph("cue", 500, groomIntent, "stand", "curious", groomSpot, groomX, { item: groomItem }),
        ph("anticipation", 600, groomIntent, state.dog.posture, state.dog.expression, groomSpot, groomX, { item: groomItem }),
        ph("attempt", groomOutcome === "refusal" ? 700 : kind === "bath" ? 2200 : kind === "brush" ? 2000 : 1600, groomIntent,
          state.dog.posture, state.dog.expression, groomSpot, groomX, { item: groomItem }),
        ph(kind === "bath" ? "shake" : "settle", 1000, groomIntent, state.dog.posture,
          state.dog.expression, groomSpot, groomX, { item: groomItem })
      ]
    });
    growth(state, 0.28 * repeatFactor(state, "groom"), "groom");
    return true;
  }

  function annotateWater(state) {
    var thirsty = state.drives.thirst >= 0.08;
    var longDrink = state.drives.thirst > 0.7;
    perform(state, {
      type: "water", kind: "water", annotate: true,
      outcome: thirsty ? "success" : "refusal",
      variant: thirsty ? (longDrink ? "long-drink" : "lap") : "not-thirsty",
      refusal: thirsty ? null : "strong", item: "bowl",
      phases: [
        ph("cue", 500, "drink", "stand", "curious", "bowl", 0.9, { item: "bowl", gazeY: 0.4 }),
        ph(thirsty ? "drink" : "sniff", thirsty ? (longDrink ? 2600 : 1500) : 700,
          thirsty ? "drink" : "idle", "stand", "content", "bowl", 0.9, { item: "bowl", gazeY: 0.45 }),
        ph("settle", 800, thirsty ? "drink" : "idle", "stand", "content", "bowl", 0.9, { gazeY: 0.1 })
      ]
    });
    return false;
  }
  function annotateDecorate(state, action) {
    var spots = { bedSpot: "bed", rug: "rug", blanket: "bed", toyBox: "toybox", plant: "window", bowl: "bowl", box: "box" };
    var item = spots[action.item] ? action.item : null;
    var room = state.room || {};
    var unchanged = item !== null && typeof action.value !== "undefined" && room[item] === action.value;
    var removed = item !== null && action.value === false;
    var spot = item ? spots[item] : "centre";
    var x = { bed: 0.3, rug: 0.5, toybox: 0.78, window: 0.22, bowl: 0.9, box: 0.66, centre: 0.5 }[spot];
    perform(state, {
      type: "decorate", kind: "decorate", annotate: true,
      outcome: item === null || unchanged ? "partial" : "success",
      variant: item === null ? "unknown" : unchanged ? item + "-unchanged" : removed ? item + "-removed" : item,
      refusal: item === null || unchanged ? "partial" : null, item: item,
      extra: { decorItem: item },
      phases: [
        ph("cue", 500, "explore", "stand", "curious", spot, x, { item: item }),
        ph("investigate", 1100, item === "box" && removed === false ? "hide" : "explore",
          item === "box" && removed === false ? "sit" : item === "rug" && removed === false ? "roll" : "stand",
          "curious", spot, x, { item: item, gazeY: 0.3 }),
        ph("settle", 900, "explore", item === "blanket" || item === "bedSpot" ? "lie" : "stand",
          "content", spot, x, { item: item })
      ]
    });
    return false;
  }
  function annotateReturn(state) {
    var variant = state.routines.expectWalk > 0.58 ? "door" : state.routines.expectFeed > 0.58 ? "bowl" : "greeting";
    var spot = variant === "door" ? "door" : variant === "bowl" ? "bowl" : "centre";
    var x = variant === "door" ? 0.08 : variant === "bowl" ? 0.9 : 0.5;
    perform(state, {
      type: "returnVisit", kind: "returnVisit", annotate: true,
      outcome: "success", variant: variant, effect: "greeting",
      phases: [
        ph("wait", 600, "watch", "stand", "curious", spot, x, { gazeX: 0, gazeY: -0.2 }),
        ph("greet", 1100, "seek", state.temperament.excitability > 0.6 ? "bow" : "stand", "playful", spot, x, { gazeX: 0, gazeY: -0.3 }),
        ph("settle", 900, "seek", "stand", "content", "centre", 0.5, {})
      ]
    });
    return false;
  }
  function resolve(state, action) {
    if (state === null || typeof state === "undefined") return false;
    if (action === null || typeof action === "undefined" || typeof action.type === "undefined") return false;
    ensure(state);
    fadeSkills(state);
    if (action.type === "play") { state.dog.activity = null; return resolvePlay(state, action); }
    if (action.type === "walk") return resolveWalk(state, action);
    if (action.type === "train") { state.dog.activity = null; return resolveTrain(state, action); }
    if (action.type === "feed") { state.dog.activity = null; return resolveFeed(state, action); }
    if (action.type === "treat") { state.dog.activity = null; return resolveTreat(state); }
    if (action.type === "groom") { state.dog.activity = null; return resolveGroom(state, action); }
    if (action.type === "water") return annotateWater(state);
    if (action.type === "decorate") return annotateDecorate(state, action);
    if (action.type === "returnVisit") return annotateReturn(state);
    return false;
  }

  BM.activities = {
    resolve: resolve,
    performanceVersion: 1,
    foods: foods,
    routes: routes,
    playKinds: playKinds,
    cues: cues,
    groomKinds: groomKinds
  };

  if (typeof module === "undefined" === false && module.exports) {
    module.exports = BM;
  }
})();
