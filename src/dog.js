(function () {
  var root = typeof window !== "undefined" ? window : globalThis;
  var BM = root.BM || (root.BM = {});
  var mounts = typeof WeakMap !== "undefined" ? new WeakMap() : null;
  var recs = [];
  var lastRec = null;
  var rootHandler = null;
  var pendingClip = null;
  var pendingAction = null;
  var doneCallbacks = [];
  var scriptSrc = typeof document !== "undefined" && document.currentScript
    ? document.currentScript.src : "";
  var rafId = 0;
  var inLoop = false;
  var lastTick = 0;
  var DT_MAX = 0.05;
  var INSET_X = 0.4;
  var INSET_TOP = 0.32;
  var INSET_BOTTOM = 0.24;
  var motionQuery = null;
  var motionReduced = false;
  var motionWatched = false;
  var visibilityWatched = false;
  var manifestVersion = 0;
  var QUALITY_MAIN = [1, 1, 0.85];
  var QUALITY_PARTICLES = [1, 0.7, 0.45];
  var shapeSprites = {};
  var POSE_DY = { sit: 8, beg: 4, paw: 8, lie: 22, sleep: 26,
    roll: 24, bow: 12, crouch: 14, alert: -2 };
  var resolveCache = {};
  var usableCache = {};
  var rngState = (Math.random() * 4294967296) >>> 0;
  var anchorsById = {};
  var graphEdges = [];
  var transitAdj = {};
  var syncByClip = {};
  var syncListByClip = {};
  var logicalVariants = {};
  var syncTotal = 0;
  var denseEdgeCount = 0;
  var declaredSkipped = 0;
  var packStats = { loaded: [], failed: [], skipped: 0, duplicates: 0 };
  var declaredEdgeIds = {};
  var sheetUseSeq = 0;
  var predictQueue = [];
  var predictBusy = false;
  var MAX_DOG_SHEETS = 8;
  var MAX_DOG_BYTES = 340 * 1024 * 1024;
  var POSE_ANCHOR = {
    stand: "stand.neutral", alert: "stand.alert", sit: "sit.neutral",
    lie: "lie.headUp", sleep: "sleep.curled", bow: "bow.deep",
    crouch: "crouch.ready", beg: "sit.beg", paw: "paw.raised",
    roll: "roll.side", move: "move.walk.contactLeft"
  };
  var ANCHOR_POSE = {
    "stand.neutral": "stand", "stand.lookLeft": "stand",
    "stand.lookRight": "stand", "stand.sniff": "stand",
    "stand.alert": "alert", "sit.neutral": "sit", "sit.pawUp": "paw",
    "sit.beg": "beg", "lie.headUp": "lie", "lie.headDown": "lie",
    "lie.side": "lie", "sleep.curled": "sleep", "sleep.side": "sleep",
    "bow.deep": "bow", "crouch.ready": "crouch", "paw.raised": "paw",
    "roll.side": "roll", "move.walk.contactLeft": "move",
    "move.walk.contactRight": "move", "move.trot.diagonalA": "move",
    "move.trot.diagonalB": "move", "move.gallop.gathered": "move",
    "move.gallop.extended": "move"
  };
  var DWELL_CLIPS = {
    idleStand: 1, idleSit: 1, idleLie: 1, sleep: 1, rest: 1, settle: 1,
    watch: 1, waitDoor: 1, waitBowl: 1
  };
  var GAIT_SYNC = {
    walk: [[0, "move.walk.contactLeft"], [0.5, "move.walk.contactRight"]],
    creep: [[0, "move.walk.contactLeft"], [0.5, "move.walk.contactRight"]],
    trot: [[0, "move.trot.diagonalA"], [0.5, "move.trot.diagonalB"]],
    pace: [[0, "move.trot.diagonalA"], [0.5, "move.trot.diagonalB"]],
    canter: [[0, "move.gallop.extended"], [0.5, "move.gallop.gathered"]],
    gallop: [[0, "move.gallop.extended"], [0.5, "move.gallop.gathered"]],
    bound: [[0, "move.gallop.extended"], [0.5, "move.gallop.gathered"]]
  };

  function fireAnimationDone(rec, perf, name) {
    var perfId = perf && typeof perf.id === "number" ? perf.id :
      rec.currentPerfId || null;
    for (var i = 0; i < doneCallbacks.length; i++) {
      try { doneCallbacks[i](perfId, name); } catch (e) { }
    }
  }
  function clamp(v, lo, hi) {
    v = typeof v === "number" && isFinite(v) ? v : lo;
    return v < lo ? lo : v > hi ? hi : v;
  }
  function num(v, fallback) {
    return typeof v === "number" && isFinite(v) ? v : fallback;
  }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }
  function graphRandom() {
    rngState = (rngState + 0x6D2B79F5) >>> 0;
    var t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function pick(list) {
    return list[Math.floor(graphRandom() * list.length)];
  }
  function reducedMotion() {
    if (!motionWatched) {
      motionWatched = true;
      if (typeof window !== "undefined" && window.matchMedia) {
        try {
          motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
          motionReduced = !!motionQuery.matches;
          var onMotion = function (e) {
            motionReduced = !!(e && e.matches);
            for (var i = 0; i < recs.length; i++) recs[i].forceDraw = true;
            ensureLoop();
          };
          if (motionQuery.addEventListener) {
            motionQuery.addEventListener("change", onMotion);
          } else if (motionQuery.addListener) {
            motionQuery.addListener(onMotion);
          }
        } catch (e) { motionQuery = null; }
      }
    }
    return motionReduced;
  }
  function pageHidden() {
    return typeof document !== "undefined" && !!document.hidden;
  }
  function watchVisibility() {
    if (visibilityWatched || typeof document === "undefined" ||
        !document.addEventListener) return;
    visibilityWatched = true;
    document.addEventListener("visibilitychange", function () {
      if (pageHidden()) {
        if (rafId && typeof cancelAnimationFrame !== "undefined") {
          cancelAnimationFrame(rafId);
        }
        rafId = 0;
        lastTick = 0;
      } else {
        lastTick = 0;
        ensureLoop();
      }
    });
  }
  function assetUrl(file) {
    if (scriptSrc && typeof URL !== "undefined") {
      try { return new URL("../" + file, scriptSrc).href; } catch (e) { }
    }
    return file;
  }

  var ITEMS = {
    kibble: 0, chicken: 1, cheese: 2, carrot: 3, cucumber: 4, berry: 5,
    biscuit: 6, waterBowl: 7, brush: 8, shampoo: 9, towel: 10,
    pawCloth: 11, clippers: 12, ball: 13, rope: 14, puzzle: 15,
    stick: 16, leaf: 17, backpack: 18, harness: 19, bubbles: 20,
    heart: 21, sparkle: 22, sleepZ: 23, scent: 24, mud: 25,
    splash: 26, swoosh: 27, exclaim: 28, question: 29
  };
  var EFFECTS = {
    heart: "heart", sparkle: "sparkle", sleepZ: "sleepZ", zzz: "sleepZ",
    bubbles: "bubbles", scent: "scent", exclaim: "exclaim",
    question: "question", swoosh: "swoosh", splash: "splash",
    mud: "mud", dust: null, hair: null, droplet: null, foam: null,
    ripple: null
  };
  var EXPRESSIONS = ["content", "sleepy", "hungry", "playful", "nervous",
    "curious", "annoyed", "proud", "tired", "muddy"];
  var POSTURES = ["stand", "sit", "lie", "sleep", "bow", "roll", "beg", "walk", "run"];
  var STAGES = ["puppy", "young", "adult"];
  var SPOT_X = {
    door: 0.1, window: 0.24, bed: 0.32, rug: 0.5, centre: 0.5,
    box: 0.66, toybox: 0.78, bowl: 0.88
  };
  var FAMILY_ORDER = ["idle", "trans", "loco", "social", "play", "care"];
  var FAMILY_FALLBACK = {
    idle: "idleStand", trans: "idleStand", loco: "walk",
    social: "headTilt", play: "playBow", care: "brush"
  };
  var POSE_DIST = {
    stand: { alert: 1, sit: 2, bow: 2, crouch: 2, move: 2, lie: 3, beg: 3, paw: 3, roll: 4, sleep: 4 },
    alert: { stand: 1, sit: 2, bow: 2, move: 2, crouch: 3, lie: 3, beg: 3, paw: 3, roll: 4, sleep: 4 },
    sit: { beg: 1, paw: 1, stand: 2, alert: 2, lie: 2, bow: 3, crouch: 3, move: 3, roll: 3, sleep: 3 },
    lie: { sleep: 1, roll: 2, sit: 2, crouch: 2, stand: 3, alert: 3, bow: 3, beg: 3, paw: 3, move: 4 },
    sleep: { lie: 1, roll: 2, sit: 3, crouch: 3, stand: 4, alert: 4, bow: 4, beg: 4, paw: 4, move: 4 },
    bow: { crouch: 1, stand: 2, alert: 2, move: 2, sit: 3, lie: 3, beg: 3, paw: 3, roll: 3, sleep: 4 },
    crouch: { bow: 1, lie: 2, stand: 2, alert: 3, sit: 3, move: 3, beg: 3, paw: 3, roll: 3, sleep: 3 },
    beg: { sit: 1, paw: 1, stand: 3, alert: 3, lie: 3, bow: 3, crouch: 3, move: 4, roll: 3, sleep: 3 },
    paw: { sit: 1, beg: 1, stand: 3, alert: 3, lie: 3, bow: 3, crouch: 3, move: 4, roll: 3, sleep: 3 },
    roll: { lie: 2, sleep: 2, sit: 3, crouch: 3, stand: 4, alert: 4, bow: 3, beg: 3, paw: 3, move: 4 },
    move: { stand: 2, alert: 2, bow: 2, crouch: 3, sit: 3, lie: 4, beg: 4, paw: 4, roll: 4, sleep: 4 }
  };
  function poseDistance(a, b) {
    if (!a || !b || a === b) return 0;
    if (POSE_DIST[a] && POSE_DIST[a][b] != null) return POSE_DIST[a][b];
    return 3;
  }
  function blendMs(fromPose, toPose, urgent) {
    if (reducedMotion()) return 40;
    if (urgent) return 70;
    return 80 + poseDistance(fromPose, toPose) * 25;
  }

  var FALLBACK_MANIFEST = {"version":1,"sheets":{"puppy-idle":{"file":"assets/puppy-idle.webp","cell":320,"cols":6,"rows":13,"frames":74,"family":"idle","scale":1,"pivot":[0.5,0.915],"baseline":0.915},"puppy-trans":{"file":"assets/puppy-trans.webp","cell":320,"cols":6,"rows":9,"frames":53,"family":"trans","scale":1,"pivot":[0.5,0.915],"baseline":0.915},"puppy-loco":{"file":"assets/puppy-loco.webp","cell":320,"cols":6,"rows":14,"frames":79,"family":"loco","scale":1,"pivot":[0.5,0.915],"baseline":0.915},"puppy-social":{"file":"assets/puppy-social.webp","cell":320,"cols":6,"rows":15,"frames":90,"family":"social","scale":1,"pivot":[0.5,0.915],"baseline":0.915},"puppy-play":{"file":"assets/puppy-play.webp","cell":320,"cols":6,"rows":21,"frames":122,"family":"play","scale":1,"pivot":[0.5,0.915],"baseline":0.915},"puppy-care":{"file":"assets/puppy-care.webp","cell":320,"cols":6,"rows":20,"frames":118,"family":"care","scale":1,"pivot":[0.5,0.915],"baseline":0.915},"items":{"file":"assets/items.webp","cell":224,"cols":6,"rows":5,"frames":30,"family":"items","scale":1,"pivot":[0.5,0.5],"baseline":0.5}},"poses":["stand","alert","sit","lie","sleep","bow","crouch","beg","paw","roll","move"],"clips":{"idleStand":{"family":"idle","entry":"stand","exit":"stand","loop":"loop","frames":[["puppy-idle",0],["puppy-idle",1],["puppy-idle",2],["puppy-idle",3],["puppy-idle",4],["puppy-idle",5],["puppy-idle",2],["puppy-idle",6]],"durations":[240,200,260,200,240,200,260,200],"root":[0,0],"tongue":false,"sway":0.45,"crossfade":140,"interruptible":true},"idleSit":{"family":"idle","entry":"sit","exit":"sit","loop":"loop","frames":[["puppy-idle",7],["puppy-idle",8],["puppy-idle",9],["puppy-idle",10],["puppy-idle",11],["puppy-idle",12],["puppy-idle",13],["puppy-idle",14]],"durations":[260,210,280,210,260,210,280,210],"root":[0,0],"tongue":false,"shadow":0.58,"sway":0.35,"crossfade":150,"interruptible":true},"idleLie":{"family":"idle","entry":"lie","exit":"lie","loop":"loop","frames":[["puppy-idle",15],["puppy-idle",16],["puppy-idle",17],["puppy-idle",18],["puppy-idle",19],["puppy-idle",20],["puppy-idle",21],["puppy-idle",22]],"durations":[300,240,320,240,300,240,320,240],"root":[0,0],"tongue":false,"shadow":0.82,"sway":0.12,"crossfade":180,"interruptible":true},"sleep":{"family":"idle","entry":"sleep","exit":"sleep","loop":"loop","frames":[["puppy-idle",23],["puppy-idle",24],["puppy-idle",25],["puppy-idle",26],["puppy-idle",27],["puppy-idle",28],["puppy-idle",25],["puppy-idle",29]],"durations":[420,340,440,340,420,340,440,340],"root":[0,0],"tongue":false,"cues":[{"at":400,"kind":"effect","name":"sleepZ","opts":{"count":1,"repeat":true},"repeat":true}],"face":"sleepZ","shadow":0.84,"sway":0.05,"crossfade":180,"interruptible":true},"walk":{"durations":[135,125,135,125,135,125,135,125],"entry":"move","exit":"move","family":"loco","frames":[["puppy-loco",16],["puppy-loco",17],["puppy-loco",18],["puppy-loco",19],["puppy-loco",20],["puppy-loco",21],["puppy-loco",22],["puppy-loco",23]],"loop":"loop","root":[0.104,0],"tongue":false,"gait":"walk","pattern":"forward","stride":0.088,"bob":0.4,"crossfade":80,"interruptible":true},"trot":{"durations":[120,110,95,95,95,115],"entry":"move","exit":"move","family":"loco","frames":[["puppy-loco",24],["puppy-loco",25],["puppy-loco",26],["puppy-loco",27],["puppy-loco",28],["puppy-loco",29]],"loop":"loop","root":[0.156,0],"tongue":false,"gait":"trot","pattern":"forward","stride":0.115,"bob":0.5,"crossfade":80,"interruptible":true},"gallop":{"durations":[95,85,80,80,85,95,90,95],"entry":"move","exit":"move","family":"loco","frames":[["puppy-loco",42],["puppy-loco",49],["puppy-loco",43],["puppy-loco",45],["puppy-loco",47],["puppy-loco",48],["puppy-loco",41],["puppy-loco",36]],"loop":"loop","root":[0.3,0],"tongue":false,"cues":[{"at":0,"kind":"effect","name":"dust","opts":{"count":3,"repeat":true},"repeat":true}],"gait":"gallop","pattern":"forward","stride":0.17,"bob":0.8,"arc":4.2,"crossfade":80,"interruptible":true},"playBow":{"family":"play","entry":"stand","exit":"bow","loop":"pingpong","frames":[["puppy-play",0],["puppy-play",1],["puppy-play",2],["puppy-play",3],["puppy-play",4],["puppy-play",5]],"durations":[150,150,150,150,150,150],"root":[0,0],"tongue":false,"shadow":0.76,"sway":1.3,"crossfade":80,"interruptible":true},"sitDown":{"family":"trans","entry":"stand","exit":"sit","loop":"once","frames":[["puppy-trans",0],["puppy-trans",1],["puppy-trans",2],["puppy-trans",3],["puppy-trans",4],["puppy-trans",5]],"durations":[200,150,130,150,130,260],"root":[0,0],"tongue":false,"shadow":0.62,"sway":0.3,"crossfade":90,"interruptible":false,"bridge":true},"standUp":{"family":"trans","entry":"sit","exit":"stand","loop":"once","frames":[["puppy-trans",5],["puppy-trans",4],["puppy-trans",3],["puppy-trans",2],["puppy-trans",1],["puppy-trans",0]],"durations":[220,130,140,130,150,260],"root":[0,0],"tongue":false,"sway":0.4,"crossfade":90,"interruptible":false,"bridge":true},"lieDown":{"family":"trans","entry":"sit","exit":"lie","loop":"once","frames":[["puppy-trans",5],["puppy-trans",6],["puppy-trans",7],["puppy-trans",8],["puppy-trans",9],["puppy-trans",10]],"durations":[200,160,140,160,140,280],"root":[0,0],"tongue":false,"shadow":0.8,"sway":0.2,"crossfade":100,"interruptible":false,"bridge":true},"standToLie":{"family":"trans","entry":"stand","exit":"lie","loop":"once","frames":[["puppy-trans",0],["puppy-trans",1],["puppy-trans",11],["puppy-trans",12],["puppy-trans",13],["puppy-trans",10]],"durations":[200,150,150,150,140,280],"root":[0,0],"tongue":false,"bridge":true,"interruptible":false},"lieToStand":{"family":"trans","entry":"lie","exit":"stand","loop":"once","frames":[["puppy-trans",10],["puppy-trans",13],["puppy-trans",12],["puppy-trans",11],["puppy-trans",1],["puppy-trans",0]],"durations":[240,140,150,150,150,260],"root":[0,0],"tongue":false,"bridge":true,"interruptible":false},"wakeUp":{"family":"trans","entry":"sleep","exit":"stand","loop":"once","frames":[["puppy-trans",25],["puppy-trans",26],["puppy-trans",27],["puppy-trans",28],["puppy-trans",29],["puppy-trans",30],["puppy-trans",31],["puppy-trans",0]],"durations":[360,260,180,300,340,180,260,300],"root":[0,0],"tongue":false,"crossfade":160,"interruptible":false,"bridge":true},"settleDown":{"family":"trans","entry":"stand","exit":"sleep","loop":"once","frames":[["puppy-trans",0],["puppy-trans",32],["puppy-trans",33],["puppy-trans",34],["puppy-trans",35],["puppy-trans",36],["puppy-trans",37],["puppy-trans",38]],"durations":[240,280,260,260,200,320,220,460],"root":[0,0],"tongue":false,"cues":[{"at":900,"kind":"effect","name":"sleepZ","opts":{"count":1}}],"crossfade":170,"interruptible":false,"bridge":true},"bowDown":{"family":"trans","entry":"stand","exit":"bow","loop":"once","frames":[["puppy-trans",0],["puppy-trans",14],["puppy-trans",15],["puppy-trans",16],["puppy-trans",17],["puppy-trans",18]],"durations":[180,130,150,180,140,320],"root":[0,0],"tongue":false,"interruptible":false,"bridge":true},"bowUp":{"family":"trans","entry":"bow","exit":"stand","loop":"once","frames":[["puppy-trans",18],["puppy-trans",17],["puppy-trans",16],["puppy-trans",15],["puppy-trans",14],["puppy-trans",0]],"durations":[300,140,160,140,130,260],"root":[0,0],"tongue":false,"interruptible":false,"bridge":true},"crouchDown":{"family":"trans","entry":"stand","exit":"crouch","loop":"once","frames":[["puppy-trans",0],["puppy-trans",49],["puppy-trans",1],["puppy-trans",50],["puppy-trans",51],["puppy-trans",52]],"durations":[190,130,160,140,300,220],"root":[0,0],"tongue":false,"interruptible":false,"bridge":true},"crouchUp":{"family":"trans","entry":"crouch","exit":"stand","loop":"once","frames":[["puppy-trans",52],["puppy-trans",51],["puppy-trans",50],["puppy-trans",1],["puppy-trans",49],["puppy-trans",0]],"durations":[260,290,140,150,130,260],"root":[0,0],"tongue":false,"interruptible":false,"bridge":true},"begRise":{"family":"trans","entry":"sit","exit":"beg","loop":"once","frames":[["puppy-trans",5],["puppy-trans",39],["puppy-trans",40],["puppy-trans",41],["puppy-trans",42],["puppy-trans",43]],"durations":[200,140,170,140,320,240],"root":[0,0],"tongue":false,"shadow":0.58,"interruptible":false,"bridge":true},"begLower":{"family":"trans","entry":"beg","exit":"sit","loop":"once","frames":[["puppy-trans",43],["puppy-trans",42],["puppy-trans",41],["puppy-trans",40],["puppy-trans",39],["puppy-trans",5]],"durations":[280,300,140,160,140,260],"root":[0,0],"tongue":false,"shadow":0.58,"interruptible":false,"bridge":true},"pawUp":{"family":"trans","entry":"sit","exit":"paw","loop":"once","frames":[["puppy-trans",5],["puppy-trans",44],["puppy-trans",45],["puppy-trans",46],["puppy-trans",47],["puppy-trans",48]],"durations":[200,140,170,140,320,220],"root":[0,0],"tongue":false,"interruptible":false,"bridge":true,"shadow":0.58},"pawLower":{"family":"trans","entry":"paw","exit":"sit","loop":"once","frames":[["puppy-trans",48],["puppy-trans",47],["puppy-trans",46],["puppy-trans",45],["puppy-trans",44],["puppy-trans",5]],"durations":[260,300,140,160,140,260],"root":[0,0],"tongue":false,"shadow":0.58,"interruptible":false,"bridge":true},"alertUp":{"family":"trans","entry":"stand","exit":"alert","loop":"once","frames":[["puppy-idle",0],["puppy-idle",70],["puppy-idle",71],["puppy-idle",72]],"durations":[180,130,320,200],"root":[0,0],"tongue":false,"interruptible":false,"bridge":true},"alertDown":{"family":"trans","entry":"alert","exit":"stand","loop":"once","frames":[["puppy-idle",72],["puppy-idle",73],["puppy-idle",0]],"durations":[200,240,220],"root":[0,0],"tongue":false,"interruptible":false,"bridge":true},"lieUp":{"family":"trans","entry":"lie","exit":"sit","loop":"once","frames":[["puppy-trans",10],["puppy-trans",9],["puppy-trans",8],["puppy-trans",7],["puppy-trans",6],["puppy-trans",5]],"durations":[240,140,150,140,160,280],"root":[0,0],"tongue":false,"interruptible":false,"bridge":true},"rollDown":{"family":"trans","entry":"lie","exit":"roll","loop":"once","frames":[["puppy-trans",10],["puppy-trans",19],["puppy-trans",20],["puppy-trans",21],["puppy-trans",22]],"durations":[240,170,180,150,340],"root":[0,0],"tongue":false,"interruptible":false,"bridge":true,"shadow":0.84},"rollBack":{"family":"trans","entry":"roll","exit":"stand","loop":"once","frames":[["puppy-trans",10],["puppy-trans",24],["puppy-trans",23],["puppy-trans",22],["puppy-trans",21],["puppy-trans",20],["puppy-trans",19],["puppy-trans",10]],"durations":[280,150,180,340,150,180,170,240],"root":[0,0],"tongue":false,"interruptible":false,"bridge":true,"shadow":0.8,"sway":0.7,"crossfade":95,"cues":[{"at":500,"kind":"effect","name":"dust","opts":{"count":4}}]},"startMove":{"durations":[270,190,155,145],"entry":"stand","exit":"move","family":"loco","frames":[["puppy-loco",70],["puppy-loco",16],["puppy-loco",18],["puppy-loco",20]],"loop":"once","root":[0.052,0],"tongue":false,"gait":"walk","pattern":"forward","stride":0.088,"interruptible":false,"bridge":true},"stopMove":{"durations":[145,175,230,320],"entry":"move","exit":"stand","family":"loco","frames":[["puppy-loco",20],["puppy-loco",22],["puppy-loco",23],["puppy-loco",70]],"loop":"once","root":[0.052,0],"tongue":false,"pattern":"decel","interruptible":false,"bridge":true},"turn":{"durations":[190,180,190,180,190,280],"entry":"stand","exit":"stand","family":"loco","frames":[["puppy-loco",62],["puppy-loco",63],["puppy-loco",64],["puppy-loco",65],["puppy-loco",66],["puppy-loco",78]],"loop":"once","root":[0,0],"tongue":false,"crossfade":90,"interruptible":false,"bridge":true},"lookAround":{"family":"idle","entry":"stand","exit":"stand","loop":"once","frames":[["puppy-idle",0],["puppy-idle",33],["puppy-idle",34],["puppy-idle",35],["puppy-idle",36],["puppy-idle",37],["puppy-idle",38],["puppy-idle",39]],"durations":[260,150,340,170,360,170,320,150],"root":[0,0],"tongue":false,"face":"question","sway":0.4,"crossfade":115,"interruptible":true},"eatFood":{"family":"care","entry":"stand","exit":"stand","loop":"once","frames":[["puppy-care",4],["puppy-care",5],["puppy-care",6],["puppy-care",7],["puppy-care",8],["puppy-care",9]],"durations":[170,170,170,170,170,170],"root":[0,0],"tongue":true,"interruptible":false,"sway":0.65,"crossfade":85,"cues":[{"at":0,"kind":"item","name":"kibble","opts":{"mode":"fallToBowl","useOptionItem":true,"life":2.2}},{"at":700,"kind":"effect","name":"scent","opts":{"count":2}},{"at":2900,"kind":"effect","name":"heart","opts":{"count":2}}]},"drink":{"family":"care","entry":"stand","exit":"stand","loop":"once","frames":[["puppy-care",19],["puppy-care",20],["puppy-care",21],["puppy-care",22],["puppy-care",23],["puppy-care",24]],"durations":[150,150,150,150,150,150],"root":[0,0],"tongue":true,"interruptible":false,"sway":0.4,"crossfade":90,"cues":[{"at":0,"kind":"item","name":"waterBowl","opts":{"mode":"front","life":3.2,"ripple":true}},{"at":700,"kind":"effect","name":"ripple","opts":{"count":2}},{"at":1900,"kind":"effect","name":"ripple","opts":{"count":2}},{"at":2700,"kind":"effect","name":"droplet","opts":{"count":5}}]},"brush":{"family":"care","entry":"stand","exit":"stand","loop":"loop","frames":[["puppy-care",31],["puppy-care",32],["puppy-care",33],["puppy-care",34],["puppy-care",35],["puppy-care",36]],"durations":[200,200,200,200,200,200],"root":[0,0],"tongue":false,"interruptible":true,"sway":0.55,"crossfade":130,"cues":[{"at":0,"kind":"item","name":"brush","opts":{"mode":"stroke","anchor":"back","life":3.4,"repeat":true},"repeat":true},{"at":600,"kind":"effect","name":"hair","opts":{"count":3,"repeat":true},"repeat":true}]},"bark":{"family":"social","entry":"stand","exit":"stand","loop":"once","frames":[["puppy-social",36],["puppy-social",37],["puppy-social",38],["puppy-social",39],["puppy-social",82]],"durations":[240,300,220,320,380],"root":[0,0],"tongue":true,"cues":[{"at":420,"kind":"effect","name":"exclaim","opts":{"count":1}},{"at":420,"kind":"effect","name":"swoosh","opts":{"count":2}},{"at":1020,"kind":"effect","name":"exclaim","opts":{"count":1}}],"face":"exclaim","sway":1,"crossfade":80,"interruptible":false},"headTilt":{"family":"idle","entry":"stand","exit":"stand","loop":"once","frames":[["puppy-idle",0],["puppy-idle",67],["puppy-idle",68],["puppy-idle",69],["puppy-idle",0]],"durations":[220,340,220,340,260],"root":[0,0],"tongue":false,"face":"question","shadow":0.6,"sway":0.4,"crossfade":105,"interruptible":true},"sniffGround":{"family":"social","entry":"stand","exit":"stand","loop":"once","frames":[["puppy-social",0],["puppy-social",62],["puppy-social",63],["puppy-social",60],["puppy-social",2]],"durations":[300,520,620,520,420],"root":[0,0],"tongue":false,"interruptible":true,"sway":0.35,"crossfade":95,"cues":[{"at":300,"kind":"effect","name":"scent","opts":{"count":3}},{"at":900,"kind":"effect","name":"dust","opts":{"count":2}}]},"praise":{"family":"social","entry":"stand","exit":"stand","loop":"once","frames":[["puppy-social",73],["puppy-social",74],["puppy-social",75],["puppy-social",86],["puppy-social",76],["puppy-social",25]],"durations":[300,340,300,300,340,520],"root":[0,0],"tongue":false,"interruptible":false,"shadow":0.64,"sway":1.2,"arc":8,"face":"heart","crossfade":80,"cues":[{"at":260,"kind":"effect","name":"heart","opts":{"count":6}},{"at":700,"kind":"effect","name":"sparkle","opts":{"count":5}}]},"shakeOff":{"family":"idle","entry":"stand","exit":"stand","loop":"once","frames":[["puppy-idle",0],["puppy-idle",55],["puppy-idle",56],["puppy-idle",57],["puppy-idle",58],["puppy-idle",0]],"durations":[180,110,110,120,110,260],"root":[0,0],"tongue":false,"cues":[{"at":220,"kind":"effect","name":"droplet","opts":{"count":10}},{"at":520,"kind":"effect","name":"droplet","opts":{"count":8}}],"sway":0.8,"crossfade":80,"interruptible":false},"yawn":{"family":"idle","entry":"stand","exit":"stand","loop":"once","frames":[["puppy-idle",0],["puppy-idle",49],["puppy-idle",50],["puppy-idle",51],["puppy-idle",49],["puppy-idle",0]],"durations":[220,240,380,260,220,260],"root":[0,0],"tongue":true,"cues":[{"at":500,"kind":"effect","name":"sleepZ","opts":{"count":1}}],"face":"sleepZ","shadow":0.6,"sway":0.25,"crossfade":120,"interruptible":false},"pant":{"family":"care","entry":"stand","exit":"stand","loop":"loop","frames":[["puppy-care",25],["puppy-care",26],["puppy-care",27],["puppy-care",28],["puppy-care",29],["puppy-care",30]],"durations":[160,160,160,160,160,160],"root":[0,0],"tongue":true,"cues":[{"at":0,"kind":"effect","name":"droplet","opts":{"count":1,"repeat":true},"repeat":true}],"sway":0.9,"crossfade":85,"interruptible":true},"scratch":{"family":"idle","entry":"sit","exit":"sit","loop":"once","frames":[["puppy-idle",9],["puppy-idle",59],["puppy-idle",60],["puppy-idle",61],["puppy-idle",62],["puppy-idle",9]],"durations":[200,160,150,140,170,240],"root":[0,0],"tongue":false,"cues":[{"at":420,"kind":"effect","name":"hair","opts":{"count":5}},{"at":1100,"kind":"effect","name":"hair","opts":{"count":4}}],"shadow":0.6,"sway":0.9,"crossfade":80,"interruptible":false},"earFlick":{"family":"idle","entry":"stand","exit":"stand","loop":"once","frames":[["puppy-idle",0],["puppy-idle",40],["puppy-idle",41],["puppy-idle",0]],"durations":[220,110,130,240],"root":[0,0],"tongue":false,"crossfade":80,"interruptible":true},"dreamTwitch":{"family":"idle","entry":"sleep","exit":"sleep","loop":"once","frames":[["puppy-idle",23],["puppy-idle",30],["puppy-idle",25],["puppy-idle",31],["puppy-idle",32],["puppy-idle",23]],"durations":[380,160,300,130,180,420],"root":[0,0],"tongue":false,"cues":[{"at":760,"kind":"effect","name":"sleepZ","opts":{"count":2}}],"face":"sleepZ","shadow":0.84,"sway":0.15,"crossfade":90,"interruptible":false},"carry":{"family":"loco","entry":"move","exit":"move","loop":"loop","frames":[["puppy-loco",24],["puppy-loco",25],["puppy-loco",26],["puppy-loco",27],["puppy-loco",28],["puppy-loco",29]],"durations":[125,115,100,100,100,120],"root":[0.16,0],"tongue":false,"interruptible":true,"gait":"trot","pattern":"forward","stride":0.07,"sway":1.1,"crossfade":80},"dropToy":{"family":"play","entry":"stand","exit":"stand","loop":"once","frames":[["puppy-play",29],["puppy-play",30],["puppy-play",31],["puppy-play",32]],"durations":[140,140,140,140],"root":[0,0],"tongue":false,"cues":[{"at":300,"kind":"item","name":"ball","opts":{"mode":"drop","from":"mouth","life":2.4}}],"sway":0.9,"crossfade":85,"interruptible":false},"bringToy":{"family":"social","entry":"stand","exit":"sit","loop":"once","frames":[["puppy-social",88],["puppy-social",57],["puppy-social",58],["puppy-social",59],["puppy-social",25],["puppy-social",6]],"durations":[420,220,220,460,420,460],"root":[0,0],"tongue":false,"cues":[{"at":0,"kind":"item","name":"rope","opts":{"mode":"attach","anchor":"mouth","life":2.2}},{"at":900,"kind":"effect","name":"heart","opts":{"count":2}}],"sway":1.1,"crossfade":85,"interruptible":false},"hide":{"family":"idle","entry":"crouch","exit":"lie","loop":"loop","frames":[["puppy-play",89],["puppy-play",90],["puppy-play",91],["puppy-play",92],["puppy-play",93]],"durations":[170,170,170,170,170],"root":[0,0],"tongue":false,"interruptible":true,"shadow":0.82,"sway":0.12,"face":"question","crossfade":120},"tug":{"family":"play","entry":"bow","exit":"bow","loop":"loop","frames":[["puppy-play",45],["puppy-play",46],["puppy-play",47],["puppy-play",48],["puppy-play",49],["puppy-play",50]],"durations":[150,150,150,150,150,150],"root":[0,0],"tongue":false,"interruptible":true,"shadow":0.78,"sway":1.1,"crossfade":80,"cues":[{"at":0,"kind":"item","name":"rope","opts":{"mode":"stretch","life":3.6,"repeat":true},"repeat":true},{"at":500,"kind":"effect","name":"dust","opts":{"count":3,"repeat":true},"repeat":true}]},"puzzle":{"family":"play","entry":"stand","exit":"alert","loop":"loop","frames":[["puppy-play",73],["puppy-play",74],["puppy-play",75],["puppy-play",76],["puppy-play",77]],"durations":[140,140,140,140,140],"root":[0,0],"tongue":false,"interruptible":true,"sway":0.7,"face":"question","crossfade":85,"cues":[{"at":0,"kind":"item","name":"puzzle","opts":{"mode":"front","life":3.8,"repeat":true},"repeat":true},{"at":800,"kind":"effect","name":"question","opts":{"count":1,"repeat":true},"repeat":true}]},"groomSelf":{"family":"idle","entry":"lie","exit":"lie","loop":"once","frames":[["puppy-idle",21],["puppy-idle",63],["puppy-idle",64],["puppy-idle",65],["puppy-idle",66],["puppy-idle",21]],"durations":[240,260,200,280,180,280],"root":[0,0],"tongue":true,"cues":[{"at":900,"kind":"effect","name":"hair","opts":{"count":3,"repeat":true},"repeat":true}],"shadow":0.82,"sway":0.4,"crossfade":95,"interruptible":true},"petSide":{"family":"care","entry":"stand","exit":"stand","loop":"loop","frames":[["puppy-care",94],["puppy-care",95],["puppy-care",96],["puppy-care",97],["puppy-care",98]],"durations":[200,200,200,200,200],"root":[0,0],"tongue":false,"cues":[{"at":320,"kind":"effect","name":"heart","opts":{"count":3,"repeat":true},"repeat":true}],"sway":0.65,"crossfade":125,"interruptible":true},"waitDoor":{"family":"social","entry":"stand","exit":"stand","loop":"loop","frames":[["puppy-social",0],["puppy-social",51],["puppy-social",52],["puppy-social",53],["puppy-social",51],["puppy-social",2]],"durations":[520,620,460,620,520,560],"root":[0,0],"tongue":false,"face":"question","sway":0.8,"crossfade":105,"interruptible":true},"waitBowl":{"family":"social","entry":"sit","exit":"sit","loop":"loop","frames":[["puppy-social",5],["puppy-social",48],["puppy-social",49],["puppy-social",50],["puppy-social",49],["puppy-social",6]],"durations":[520,620,460,620,460,700],"root":[0,0],"tongue":false,"cues":[{"at":0,"kind":"item","name":"waterBowl","opts":{"mode":"front","life":3.4}}],"shadow":0.6,"sway":0.7,"crossfade":105,"interruptible":true},"jumpUp":{"durations":[250,125,160,180,135,190,170,280],"entry":"stand","exit":"stand","family":"loco","frames":[["puppy-loco",72],["puppy-loco",73],["puppy-loco",74],["puppy-loco",75],["puppy-loco",76],["puppy-loco",77],["puppy-loco",55],["puppy-loco",70]],"loop":"once","root":[0,-0.24],"tongue":false,"cues":[{"at":330,"kind":"effect","name":"swoosh","opts":{"count":1}},{"at":980,"kind":"effect","name":"dust","opts":{"count":5}}],"sway":0.7,"arc":23,"crossfade":80,"interruptible":false},"spin":{"family":"social","entry":"stand","exit":"stand","loop":"once","frames":[["puppy-social",0],["puppy-social",14],["puppy-social",15],["puppy-social",16],["puppy-social",17],["puppy-social",18],["puppy-social",19],["puppy-social",2]],"durations":[200,170,150,150,150,150,190,320],"root":[0,0],"tongue":false,"cues":[{"at":620,"kind":"effect","name":"swoosh","opts":{"count":2}},{"at":980,"kind":"effect","name":"swoosh","opts":{"count":1}},{"at":1250,"kind":"effect","name":"sparkle","opts":{"count":3}}],"sway":1,"arc":6,"crossfade":80,"interruptible":false},"flinch":{"family":"idle","entry":"stand","exit":"stand","loop":"once","frames":[["puppy-care",43],["puppy-care",44],["puppy-care",45],["puppy-care",46]],"durations":[120,120,120,120],"root":[0,0],"tongue":false,"interruptible":true,"crossfade":80}}};
  var manifest = null;
  var manifestReady = false;
  var graph = {};
  var sheetState = {};

  function strList(v) {
    if (!Array.isArray(v)) return [];
    var out = [];
    for (var i = 0; i < v.length; i++) {
      if (typeof v[i] === "string" && out.indexOf(v[i]) < 0) out.push(v[i]);
    }
    return out;
  }
  function pairOf(v, fallback) {
    if (Array.isArray(v)) return [num(v[0], fallback[0]), num(v[1], fallback[1])];
    return [fallback[0], fallback[1]];
  }
  function normaliseSheet(s) {
    s = s && typeof s === "object" ? s : {};
    return {
      file: typeof s.file === "string" ? s.file : "",
      cell: num(s.cell, 320), cols: Math.max(1, Math.round(num(s.cols, 6))),
      rows: Math.max(1, Math.round(num(s.rows, 1))),
      frames: Math.max(0, Math.round(num(s.frames, 0))),
      family: typeof s.family === "string" ? s.family : "",
      scale: num(s.scale, 1),
      scaleByStage: s.scaleByStage && typeof s.scaleByStage === "object"
        ? s.scaleByStage : null,
      pivot: Array.isArray(s.pivot) ? s.pivot : [0.5, 0.915],
      baseline: num(s.baseline,
        Array.isArray(s.pivot) ? num(s.pivot[1], 0.915) : 0.915),
      variantOf: typeof s.variantOf === "string" ? s.variantOf : null,
      variant: typeof s.variant === "string" ? s.variant : null,
      stage: typeof s.stage === "string" ? s.stage : null,
      landmarks: s.landmarks && typeof s.landmarks === "object"
        ? s.landmarks : null,
      reference: s.reference && typeof s.reference === "object"
        ? s.reference : null,
      correction: s.correction && typeof s.correction === "object"
        ? s.correction : null
    };
  }
  function frameCorrOf(extra, c, i) {
    var scale = 1;
    var offset = [0, 0];
    if (Array.isArray(c.frameScale)) scale *= num(c.frameScale[i], 1);
    if (Array.isArray(c.frameOffset)) offset = pairOf(c.frameOffset[i], offset);
    if (extra && typeof extra === "object") {
      if (typeof extra.scale === "number") scale *= extra.scale;
      if (Array.isArray(extra.offset)) {
        var eo = pairOf(extra.offset, [0, 0]);
        offset = [offset[0] + eo[0], offset[1] + eo[1]];
      }
    }
    return { scale: clamp(scale, 0.5, 2), offset: offset };
  }
  function normaliseClip(name, c) {
    c = c && typeof c === "object" ? c : {};
    if (!Array.isArray(c.frames) || !c.frames.length) return null;
    var frames = [];
    var frameCorr = [];
    for (var i = 0; i < c.frames.length; i++) {
      var f = c.frames[i];
      var key = null;
      var idx = null;
      var extra = null;
      if (Array.isArray(f)) {
        key = f[0];
        idx = f[1];
        extra = f[2];
      } else if (f && typeof f === "object") {
        key = typeof f.sheet === "string" ? f.sheet : f.key;
        idx = typeof f.index === "number" ? f.index : f.frame;
        extra = f;
      }
      if (typeof key === "string" && key && typeof idx === "number" &&
          isFinite(idx) && idx >= 0) {
        frames.push([key, Math.round(idx)]);
        frameCorr.push(frameCorrOf(extra, c, i));
      }
    }
    if (!frames.length) return null;
    var durations = [];
    var total = 0;
    for (var d = 0; d < frames.length; d++) {
      var ms = Array.isArray(c.durations) ? num(c.durations[d], 0) : 0;
      if (!(ms > 0)) ms = durations.length ? durations[durations.length - 1] : 160;
      durations.push(clamp(ms, 16, 6000));
      total += durations[d];
    }
    var at = name.indexOf("@");
    var variantOf = typeof c.variantOf === "string" ? c.variantOf
      : at > 0 ? name.slice(0, at) : null;
    var variant = typeof c.variant === "string" ? c.variant
      : at > 0 ? name.slice(at + 1) : null;
    var meanDur = total / frames.length;
    return {
      name: name,
      family: typeof c.family === "string" ? c.family : "idle",
      entry: typeof c.entry === "string" ? c.entry : "stand",
      exit: typeof c.exit === "string" ? c.exit : "stand",
      entryAnchor: typeof c.entryAnchor === "string" ? c.entryAnchor : null,
      exitAnchor: typeof c.exitAnchor === "string" ? c.exitAnchor : null,
      loop: c.loop === "loop" || c.loop === "pingpong" ? c.loop : "once",
      frames: frames, durations: durations, dur: total,
      meanDur: meanDur, fps: meanDur > 0 ? 1000 / meanDur : 0,
      root: Array.isArray(c.root) ? [num(c.root[0], 0), num(c.root[1], 0)] : [0, 0],
      tongue: !!c.tongue,
      interruptible: c.interruptible !== false && c.loop !== "once" ||
        c.interruptible === true,
      bridge: !!c.bridge,
      gait: typeof c.gait === "string" ? c.gait : null,
      pattern: typeof c.pattern === "string" ? c.pattern : "none",
      stride: num(c.stride, 0) || null,
      shadow: num(c.shadow, 0.72), sway: num(c.sway, 0.5),
      bob: num(c.bob, 0), arc: num(c.arc, 0),
      face: typeof c.face === "string" ? c.face : null,
      bounds: Array.isArray(c.bounds) ? c.bounds : null,
      crossfade: clamp(num(c.crossfade, 110), 24, 220),
      safeExit: Array.isArray(c.safeExit) ? c.safeExit : null,
      cues: Array.isArray(c.cues) ? c.cues : [],
      variantOf: variantOf, variant: variant,
      weight: clamp(num(c.weight, 1), 0.05, 20),
      tags: strList(c.tags),
      conditions: c.conditions && typeof c.conditions === "object"
        ? c.conditions : null,
      prefer: c.prefer && typeof c.prefer === "object" ? c.prefer : null,
      weightByStage: c.weightByStage &&
          typeof c.weightByStage === "object" ? c.weightByStage : null,
      scale: clamp(num(c.scale, 1), 0.5, 2),
      offset: pairOf(c.offset, [0, 0]),
      frameCorr: frameCorr
    };
  }
  function sheetFrameLimit(sheet) {
    var cells = sheet.cols * sheet.rows;
    return sheet.frames > 0 ? Math.min(cells, sheet.frames) : cells;
  }
  function clipFramesValid(clip, sheets) {
    for (var i = 0; i < clip.frames.length; i++) {
      var key = clip.frames[i][0];
      var idx = clip.frames[i][1];
      var candidates = [];
      if (key.indexOf("STAGE") >= 0) {
        for (var s = 0; s < STAGES.length; s++) {
          var concrete = key.split("STAGE").join(STAGES[s]);
          if (sheets[concrete]) candidates.push(sheets[concrete]);
        }
        if (sheets[key]) candidates.push(sheets[key]);
      } else if (sheets[key]) {
        candidates.push(sheets[key]);
      } else {
        for (var t = 0; t < STAGES.length; t++) {
          if (key.indexOf(STAGES[t] + "-") === 0) {
            var suffix = key.slice(STAGES[t].length);
            for (var u = 0; u < STAGES.length; u++) {
              if (sheets[STAGES[u] + suffix]) {
                candidates.push(sheets[STAGES[u] + suffix]);
              }
            }
          }
        }
      }
      if (!candidates.length) return false;
      for (var j = 0; j < candidates.length; j++) {
        if (idx >= sheetFrameLimit(candidates[j])) return false;
      }
    }
    return true;
  }
  function normaliseManifest(data) {
    if (!data || typeof data !== "object") return null;
    var out = { version: data.version || 1, sheets: {}, clips: {},
      poses: Array.isArray(data.poses) ? data.poses.slice() : [],
      packs: [], anchorsRaw: {}, syncRaw: {}, edgesRaw: [] };
    if (Array.isArray(data.packs)) {
      for (var p = 0; p < data.packs.length; p++) {
        var pack = data.packs[p];
        if (pack && typeof pack === "object" &&
            typeof pack.file === "string" && pack.file) {
          out.packs.push({ id: typeof pack.id === "string" ? pack.id
            : "pack-" + p, file: pack.file });
        } else if (typeof pack === "string" && pack) {
          out.packs.push({ id: "pack-" + p, file: pack });
        }
      }
    }
    var sheets = data.sheets && typeof data.sheets === "object" ? data.sheets : {};
    for (var sk in sheets) out.sheets[sk] = normaliseSheet(sheets[sk]);
    var clips = data.clips && typeof data.clips === "object" ? data.clips : {};
    for (var name in clips) {
      var clip = normaliseClip(name, clips[name]);
      if (clip) out.clips[name] = clip;
    }
    if (data.anchors && typeof data.anchors === "object") {
      for (var ak in data.anchors) out.anchorsRaw[ak] = data.anchors[ak];
    }
    if (data.sync && typeof data.sync === "object") {
      for (var yk in data.sync) {
        if (Array.isArray(data.sync[yk])) out.syncRaw[yk] = data.sync[yk].slice();
      }
    }
    if (Array.isArray(data.edges)) out.edgesRaw = data.edges.slice();
    return out.clips.idleStand ? out : null;
  }
  function logicalOf(name) {
    if (!name) return name;
    var clip = manifest && manifest.clips[name];
    if (clip && clip.variantOf) return clip.variantOf;
    var at = String(name).indexOf("@");
    return at > 0 ? String(name).slice(0, at) : name;
  }
  function variantLetter(clip) {
    if (!clip) return "";
    if (clip.variant) return clip.variant;
    var at = clip.name.indexOf("@");
    return at > 0 ? clip.name.slice(at + 1) : "";
  }
  function poseForAnchor(id) {
    if (ANCHOR_POSE[id]) return ANCHOR_POSE[id];
    var head = String(id || "").split(".")[0];
    return POSE_ANCHOR[head] ? head : "stand";
  }
  function ensureAnchor(id, def) {
    if (!id || typeof id !== "string") return null;
    if (!anchorsById[id]) {
      var pose = def && typeof def.pose === "string" ? def.pose
        : poseForAnchor(id);
      anchorsById[id] = { id: id, pose: pose,
        phase: def && typeof def.phase === "string" ? def.phase : null,
        declared: !!def };
    }
    return anchorsById[id];
  }
  function anchorForPose(pose) {
    return POSE_ANCHOR[pose] || "stand.neutral";
  }
  function clipEntryAnchor(clip) {
    return clip.entryAnchor || anchorForPose(clip.entry);
  }
  function clipExitAnchor(clip) {
    return clip.exitAnchor || anchorForPose(clip.exit);
  }
  function syncStride(clip) {
    if (clip.meanDur > 100) return 1;
    return clip.frames.length >= 18 ? 3 : 2;
  }
  function buildSyncFor(clip) {
    var byAt = {};
    var list = [];
    function add(at, anchor, sw, cost, kind, phase) {
      at = Math.round(num(at, -1));
      if (at < 0 || at >= clip.frames.length || byAt[at]) return;
      ensureAnchor(anchor);
      var point = { at: at, anchor: anchor,
        cost: clamp(num(cost, 0), 0, 5000),
        switch: sw && sw.length ? sw.slice() : ["variant", "exit"],
        kind: kind || "auto",
        phase: typeof phase === "number" ? phase
          : clip.frames.length ? at / clip.frames.length : 0 };
      byAt[at] = point;
      list.push(point);
    }
    var declared = manifest.syncRaw[clip.name] || [];
    for (var i = 0; i < declared.length; i++) {
      var d = declared[i] || {};
      var sw = strList(d.switch).filter(function (s) {
        return s === "variant" || s === "exit" || s === "enter";
      });
      add(d.at, typeof d.anchor === "string" ? d.anchor
        : clipEntryAnchor(clip), sw.length ? sw : ["variant", "exit"],
        d.cost, "declared",
        typeof d.phase === "number" ? d.phase : undefined);
      if (typeof d.phase === "string" && byAt[Math.round(num(d.at, -1))]) {
        byAt[Math.round(num(d.at, -1))].phaseName = d.phase;
      }
    }
    var gaitSync = clip.gait ? GAIT_SYNC[clip.gait] : null;
    if (gaitSync && clip.loop !== "once") {
      for (var g = 0; g < gaitSync.length; g++) {
        var atG = Math.round(gaitSync[g][0] * clip.frames.length) %
          clip.frames.length;
        add(atG, gaitSync[g][1], ["variant", "exit"], 0, "stride",
          gaitSync[g][0]);
      }
    }
    var stride = syncStride(clip);
    if (clip.loop !== "once") {
      for (var f = 0; f < clip.frames.length; f += stride) {
        add(f, clipEntryAnchor(clip), ["variant", "exit"], 0,
          DWELL_CLIPS[logicalOf(clip.name)] ? "dwell" : "loop");
      }
    } else if (clip.meanDur <= 100) {
      for (var o = 0; o < clip.frames.length; o += 3) {
        add(o, clipEntryAnchor(clip),
          clip.bridge ? ["variant", "exit"] : ["variant"], 0, "dense");
      }
    } else {
      add(0, clipEntryAnchor(clip), ["enter"], 0, "enter");
    }
    list.sort(function (a, b) { return a.at - b.at; });
    syncByClip[clip.name] = byAt;
    syncListByClip[clip.name] = list;
    syncTotal += list.length;
  }
  function buildGraph() {
    graph = {};
    anchorsById = {};
    graphEdges = [];
    transitAdj = {};
    syncByClip = {};
    syncListByClip = {};
    logicalVariants = {};
    syncTotal = 0;
    denseEdgeCount = 0;
    declaredSkipped = 0;
    var id;
    for (id in ANCHOR_POSE) ensureAnchor(id);
    for (id in manifest.anchorsRaw) {
      ensureAnchor(id, manifest.anchorsRaw[id]);
    }
    var name;
    for (name in manifest.clips) {
      var clip = manifest.clips[name];
      ensureAnchor(clipEntryAnchor(clip));
      ensureAnchor(clipExitAnchor(clip));
      if (clip.variantOf) {
        if (!logicalVariants[clip.variantOf]) {
          logicalVariants[clip.variantOf] = [];
        }
        logicalVariants[clip.variantOf].push(name);
      }
      if (clip.fps >= 11) denseEdgeCount++;
      var transit = clip.bridge || clip.tags.indexOf("transit") >= 0 ||
        clip.tags.indexOf("bridge") >= 0;
      var edge = { id: name, clip: name, from: clipEntryAnchor(clip),
        to: clipExitAnchor(clip), weight: clip.weight, tags: clip.tags,
        conditions: clip.conditions, declared: false, transit: transit };
      graphEdges.push(edge);
      if (transit) {
        if (!transitAdj[edge.from]) transitAdj[edge.from] = [];
        transitAdj[edge.from].push(edge);
      }
      if (clip.bridge) {
        if (!graph[clip.entry]) graph[clip.entry] = [];
        graph[clip.entry].push({ to: clip.exit, clip: name,
          cost: clip.dur + 140 });
      }
    }
    for (var e = 0; e < manifest.edgesRaw.length; e++) {
      var raw = manifest.edgesRaw[e] || {};
      var edgeClip = manifest.clips[raw.clip];
      if (typeof raw.from !== "string" || typeof raw.to !== "string" ||
          (!edgeClip && raw.clip)) {
        declaredSkipped++;
        continue;
      }
      if (!edgeClip) {
        ensureAnchor(raw.from);
        ensureAnchor(raw.to);
        graphEdges.push({
          id: typeof raw.id === "string" ? raw.id : "edge-" + e,
          clip: null, from: raw.from, to: raw.to,
          weight: clamp(num(raw.weight, 1), 0.05, 20),
          tags: strList(raw.tags), conditions: null,
          declared: true, transit: false,
          kind: typeof raw.kind === "string" ? raw.kind : "anchor"
        });
        continue;
      }
      ensureAnchor(raw.from);
      ensureAnchor(raw.to);
      var declaredEdge = {
        id: typeof raw.id === "string" ? raw.id : "edge-" + e,
        clip: raw.clip, from: raw.from, to: raw.to,
        weight: clamp(num(raw.weight, 1), 0.05, 20),
        tags: strList(raw.tags),
        conditions: raw.conditions && typeof raw.conditions === "object"
          ? raw.conditions : null,
        declared: true, transit: true
      };
      graphEdges.push(declaredEdge);
      if (!transitAdj[declaredEdge.from]) transitAdj[declaredEdge.from] = [];
      transitAdj[declaredEdge.from].push(declaredEdge);
    }
    for (name in manifest.clips) buildSyncFor(manifest.clips[name]);
    for (var pose in graph) {
      graph[pose].sort(function (a, b) { return a.cost - b.cost; });
    }
  }
  function bridgePath(fromPose, toPose) {
    if (!fromPose || !toPose || fromPose === toPose) return [];
    var dist = {}, prev = {}, seen = {};
    dist[fromPose] = 0;
    while (true) {
      var cur = null, best = Infinity;
      for (var pose in dist) {
        if (!seen[pose] && dist[pose] < best) { best = dist[pose]; cur = pose; }
      }
      if (cur === null) break;
      if (cur === toPose) break;
      seen[cur] = true;
      var edges = graph[cur] || [];
      for (var i = 0; i < edges.length; i++) {
        var nd = best + edges[i].cost +
          (edges[i].to === "move" && toPose !== "move" ? 900 : 0) +
          (cur === "move" && fromPose !== "move" ? 300 : 0);
        if (dist[edges[i].to] == null || nd < dist[edges[i].to]) {
          dist[edges[i].to] = nd;
          prev[edges[i].to] = { from: cur, clip: edges[i].clip };
        }
      }
    }
    if (dist[toPose] == null) return null;
    var path = [];
    var at = toPose;
    while (at !== fromPose) {
      path.unshift(prev[at].clip);
      at = prev[at].from;
    }
    return path;
  }
  function mergePack(pack, packId) {
    if (!pack || typeof pack !== "object" || Array.isArray(pack)) return false;
    if (pack.version != null && pack.version !== 1) return false;
    var sheets = pack.sheets && typeof pack.sheets === "object"
      ? pack.sheets : {};
    var key;
    for (key in sheets) {
      if (manifest.sheets[key]) { packStats.duplicates++; continue; }
      var sheet = normaliseSheet(sheets[key]);
      if (!sheet.file || !(sheet.cols > 0) || !(sheet.rows > 0)) {
        packStats.skipped++;
        continue;
      }
      manifest.sheets[key] = sheet;
    }
    var clips = pack.clips && typeof pack.clips === "object" ? pack.clips : {};
    for (key in clips) {
      if (manifest.clips[key]) { packStats.duplicates++; continue; }
      var clip = normaliseClip(key, clips[key]);
      if (!clip || !clipFramesValid(clip, manifest.sheets)) {
        packStats.skipped++;
        continue;
      }
      manifest.clips[key] = clip;
    }
    var anchors = pack.anchors && typeof pack.anchors === "object"
      ? pack.anchors : {};
    for (key in anchors) {
      if (manifest.anchorsRaw[key]) { packStats.duplicates++; continue; }
      manifest.anchorsRaw[key] = anchors[key];
    }
    var sync = pack.sync && typeof pack.sync === "object" ? pack.sync : {};
    for (key in sync) {
      if (!Array.isArray(sync[key])) { packStats.skipped++; continue; }
      if (!manifest.syncRaw[key]) manifest.syncRaw[key] = [];
      var seenAt = {};
      var existing = manifest.syncRaw[key];
      for (var i = 0; i < existing.length; i++) {
        seenAt[Math.round(num(existing[i] && existing[i].at, -1))] = true;
      }
      for (var j = 0; j < sync[key].length; j++) {
        var point = sync[key][j];
        var at = Math.round(num(point && point.at, -1));
        if (at < 0 || seenAt[at]) { packStats.duplicates++; continue; }
        seenAt[at] = true;
        existing.push(point);
      }
    }
    var edges = Array.isArray(pack.edges) ? pack.edges : [];
    for (var e = 0; e < edges.length; e++) {
      var edge = edges[e] || {};
      var edgeId = typeof edge.id === "string" ? edge.id
        : packId + "-edge-" + e;
      if (declaredEdgeIds[edgeId]) { packStats.duplicates++; continue; }
      declaredEdgeIds[edgeId] = true;
      var copy = {};
      for (var k in edge) copy[k] = edge[k];
      copy.id = edgeId;
      manifest.edgesRaw.push(copy);
    }
    return true;
  }
  function afterManifestChange() {
    manifestVersion++;
    resolveCache = {};
    usableCache = {};
    buildGraph();
    for (var i = 0; i < recs.length; i++) {
      preloadFor(recs[i]);
      predictVariantSheets(recs[i], "idleStand");
    }
  }
  function loadPacks(packs) {
    var chain = Promise.resolve();
    packs.forEach(function (entry) {
      chain = chain.then(function () {
        var url = /^https?:\/\//.test(entry.file) ? entry.file
          : assetUrl(entry.file);
        return fetch(url).then(function (r) {
          return r && r.ok ? r.json() : null;
        }).then(function (data) {
          if (data && mergePack(data, entry.id)) {
            packStats.loaded.push(entry.id);
          } else {
            packStats.failed.push(entry.id);
          }
        }).catch(function () {
          packStats.failed.push(entry.id);
        });
      });
    });
    return chain.then(function () {
      afterManifestChange();
    }).catch(function () { });
  }
  function setManifest(data, ready) {
    var norm = normaliseManifest(data);
    if (!norm) return false;
    manifest = norm;
    manifestReady = !!ready;
    packStats = { loaded: [], failed: [], skipped: 0, duplicates: 0 };
    declaredEdgeIds = {};
    for (var e = 0; e < manifest.edgesRaw.length; e++) {
      var raw = manifest.edgesRaw[e];
      if (raw && typeof raw.id === "string") declaredEdgeIds[raw.id] = true;
    }
    afterManifestChange();
    if (ready && manifest.packs.length &&
        typeof fetch !== "undefined" &&
        !(typeof location !== "undefined" && location.protocol === "file:")) {
      loadPacks(manifest.packs);
    }
    return true;
  }
  function loadManifest() {
    setManifest(FALLBACK_MANIFEST, false);
    if (typeof fetch === "undefined" ||
        typeof location !== "undefined" && location.protocol === "file:") return;
    try {
      fetch(assetUrl("assets/clips.json")).then(function (r) {
        return r.ok ? r.json() : null;
      }).then(function (data) {
        if (data) setManifest(data, true);
      }).catch(function () { });
    } catch (e) { }
  }
  function clipExists(name) {
    return !!(manifest && manifest.clips[name]) || !!SEQUENCES[name];
  }
  function resolveClipName(rec, name) {
    var cacheKey = rec.stageName + "|" + name;
    var cached = resolveCache[cacheKey];
    if (cached) return cached;
    var resolved;
    if (manifest.clips[name] && clipUsable(rec, manifest.clips[name])) {
      resolved = name;
    } else {
      var clip = manifest.clips[name];
      if (clip && FAMILY_FALLBACK[clip.family] &&
          manifest.clips[FAMILY_FALLBACK[clip.family]]) {
        resolved = FAMILY_FALLBACK[clip.family];
      } else resolved = "idleStand";
    }
    resolveCache[cacheKey] = resolved;
    return resolved;
  }
  function sheetKeyFor(rec, key) {
    if (key.indexOf("STAGE") < 0) {
      for (var s = 0; s < STAGES.length; s++) {
        if (key.indexOf(STAGES[s] + "-") === 0 &&
            STAGES[s] !== rec.stageName) {
          var swapped = rec.stageName + key.slice(STAGES[s].length);
          if (manifest.sheets[swapped]) return swapped;
        }
      }
      return manifest.sheets[key] ? key : null;
    }
    var idx = STAGES.indexOf(rec.stageName);
    var order = [idx, idx - 1, idx - 2, idx + 1, idx + 2];
    for (var i = 0; i < order.length; i++) {
      if (order[i] < 0 || order[i] >= STAGES.length) continue;
      var concrete = key.split("STAGE").join(STAGES[order[i]]);
      if (manifest.sheets[concrete]) return concrete;
    }
    if (manifest.sheets[key]) return key;
    return null;
  }
  function clipUsable(rec, clip) {
    var cacheKey = rec.stageName + "|" + clip.name;
    var cached = usableCache[cacheKey];
    if (cached != null) return cached;
    var usable = clipStageExact(rec, clip);
    for (var i = 0; usable && i < clip.frames.length; i++) {
      var key = sheetKeyFor(rec, clip.frames[i][0]);
      if (!key) { usable = false; break; }
      if (sheetState[key] && sheetState[key].state === "failed") {
        usable = false;
        break;
      }
    }
    usableCache[cacheKey] = usable;
    return usable;
  }
  function clipStageExact(rec, clip) {
    if (!clip.variantOf && !variantLetter(clip)) return true;
    for (var i = 0; i < clip.frames.length; i++) {
      var key = clip.frames[i][0];
      var exact = null;
      if (key.indexOf("STAGE") >= 0) {
        exact = key.split("STAGE").join(rec.stageName);
      } else {
        exact = key;
        for (var s = 0; s < STAGES.length; s++) {
          if (key.indexOf(STAGES[s] + "-") === 0) {
            exact = rec.stageName + key.slice(STAGES[s].length);
          }
        }
      }
      if (!manifest.sheets[exact]) return false;
    }
    return true;
  }
  function clipSheetKeys(rec, clip) {
    var keys = [];
    for (var i = 0; i < clip.frames.length; i++) {
      var key = sheetKeyFor(rec, clip.frames[i][0]);
      if (key && keys.indexOf(key) < 0) keys.push(key);
    }
    return keys;
  }
  function clipLoadTier(rec, clip) {
    var keys = clipSheetKeys(rec, clip);
    if (!keys.length) return 0;
    var tier = 2;
    for (var i = 0; i < keys.length; i++) {
      var entry = sheetState[keys[i]];
      if (entry && entry.state === "ready") continue;
      if (entry && entry.state === "loading") tier = Math.min(tier, 1);
      else return 0;
    }
    return tier;
  }
  function clipResident(rec, clip) {
    var keys = clipSheetKeys(rec, clip);
    if (!keys.length) return false;
    for (var i = 0; i < keys.length; i++) {
      if (!sheetReady(keys[i])) return false;
    }
    return true;
  }
  function isVariantSheet(key) {
    var sheet = manifest && manifest.sheets[key];
    if (!sheet) return false;
    return !!(sheet.variant || sheet.variantOf || /-[a-z]$/.test(key));
  }
  function sheetBytes(key) {
    var sheet = manifest.sheets[key];
    if (!sheet) return 0;
    var entry = sheetState[key];
    var src = entry && (entry.bitmap || entry.img);
    var w = src ? (src.naturalWidth || src.width || 0) : 0;
    var h = src ? (src.naturalHeight || src.height || 0) : 0;
    if (w > 0 && h > 0) return w * h * 4;
    return sheet.cols * sheet.cell * sheet.rows * sheet.cell * 4;
  }
  function residentSheetKeys() {
    var keys = [];
    for (var key in sheetState) {
      if (key !== "items" && sheetState[key].state === "ready") {
        keys.push(key);
      }
    }
    return keys;
  }
  function residentBytes() {
    var keys = residentSheetKeys();
    var total = 0;
    for (var i = 0; i < keys.length; i++) total += sheetBytes(keys[i]);
    return total;
  }
  function touchSheet(key) {
    var entry = sheetState[key];
    if (entry) entry.lastUsed = ++sheetUseSeq;
  }
  function protectedSheetKeys() {
    var keep = { items: true };
    for (var r = 0; r < recs.length; r++) {
      var rec = recs[r];
      if (rec.frameCurr) keep[rec.frameCurr.key] = true;
      if (rec.framePrev && rec.framePrev.key) keep[rec.framePrev.key] = true;
      if (rec.pendingFrame) keep[rec.pendingFrame.key] = true;
      if (rec.play) {
        var keys = clipSheetKeys(rec, rec.play.clip);
        for (var i = 0; i < keys.length; i++) keep[keys[i]] = true;
      }
      if (rec.plan && rec.plan.steps[rec.plan.i + 1]) {
        var nextKeys = clipSheetKeys(rec,
          rec.plan.steps[rec.plan.i + 1].clip);
        for (var j = 0; j < nextKeys.length; j++) keep[nextKeys[j]] = true;
      }
    }
    return keep;
  }
  function evictSheet(key) {
    var entry = sheetState[key];
    if (!entry || entry.state === "loading" || entry.state === "failed") {
      return false;
    }
    if (entry.bitmap && entry.bitmap.close) {
      try { entry.bitmap.close(); } catch (e) { }
    }
    delete sheetState[key];
    return true;
  }
  function enforceResidency() {
    var guard = 0;
    while (guard++ < 64) {
      var keys = residentSheetKeys();
      if (keys.length <= MAX_DOG_SHEETS &&
          residentBytes() <= MAX_DOG_BYTES) return;
      var keep = protectedSheetKeys();
      var stage = lastRec ? lastRec.stageName : "puppy";
      var candidates = keys.filter(function (key) { return !keep[key]; });
      if (!candidates.length) return;
      candidates.sort(function (a, b) {
        function rank(key) {
          var sheetStage = null;
          for (var i = 0; i < STAGES.length; i++) {
            if (key.indexOf(STAGES[i] + "-") === 0) sheetStage = STAGES[i];
          }
          if (isVariantSheet(key)) return sheetStage === stage ? 0 : -1;
          if (sheetStage && sheetStage !== stage) return 1;
          return 2;
        }
        var diff = rank(a) - rank(b);
        if (diff) return diff;
        return (sheetState[a].lastUsed || 0) -
          (sheetState[b].lastUsed || 0);
      });
      if (!evictSheet(candidates[0])) return;
    }
  }
  function predictSheet(key) {
    if (!key || !manifest.sheets[key] || typeof document === "undefined") {
      return;
    }
    var entry = sheetState[key];
    if (entry && entry.state !== "idle") return;
    if (predictQueue.indexOf(key) >= 0) return;
    if (predictQueue.length >= 4) predictQueue.shift();
    predictQueue.push(key);
    pumpPredict();
  }
  function pumpPredict() {
    if (predictBusy || !predictQueue.length) return;
    predictBusy = true;
    var schedule = typeof requestIdleCallback !== "undefined"
      ? function (fn) { requestIdleCallback(fn, { timeout: 3000 }); }
      : function (fn) { setTimeout(fn, 350); };
    schedule(function () {
      var key = predictQueue.shift();
      predictBusy = false;
      if (!key) return;
      enforceResidency();
      if (residentSheetKeys().length >= MAX_DOG_SHEETS &&
          !sheetReady(key)) {
        pumpPredict();
        return;
      }
      var done = false;
      function advance() {
        if (done) return;
        done = true;
        pumpPredict();
      }
      loadSheet(key, advance);
      setTimeout(advance, 3000);
    });
  }
  function predictVariantSheets(rec, logical) {
    if (!rec || !manifest || !packStats.loaded.length) return;
    var variants = logicalVariants[logical] || [];
    var best = null;
    var bestScore = -Infinity;
    for (var i = 0; i < variants.length; i++) {
      var clip = manifest.clips[variants[i]];
      if (!clip || !clipUsable(rec, clip) || clipResident(rec, clip)) {
        continue;
      }
      var score = Math.log(clip.weight) + clip.fps * 0.08;
      if (score > bestScore) { bestScore = score; best = clip; }
    }
    if (!best) return;
    var keys = clipSheetKeys(rec, best);
    for (var j = 0; j < keys.length; j++) predictSheet(keys[j]);
  }
  function sheetFile(key) {
    var sheet = manifest.sheets[key];
    if (!sheet || !sheet.file) return "";
    var file = sheet.file;
    if (file.indexOf("STAGE") >= 0) {
      var stage = "puppy";
      for (var i = 0; i < STAGES.length; i++) {
        if (key.indexOf(STAGES[i]) === 0) stage = STAGES[i];
      }
      file = file.split("STAGE").join(stage);
    }
    return file.indexOf("assets/") === 0 ? assetUrl(file) : assetUrl("assets/" + file);
  }
  function loadSheet(key, cb) {
    var entry = sheetState[key] ||
      (sheetState[key] = { state: "idle", cbs: [], bitmap: null, img: null });
    if (entry.state === "ready" || entry.state === "failed") {
      if (cb) cb(entry.state === "ready");
      return entry.state === "ready";
    }
    if (cb) entry.cbs.push(cb);
    if (entry.state === "loading") return false;
    if (typeof Image === "undefined" || !manifest.sheets[key]) {
      entry.state = "failed";
      resolveCache = {};
      usableCache = {};
      return false;
    }
    entry.state = "loading";
    var img = new Image();
    var settled = false;
    function done(ok) {
      if (settled) return;
      settled = true;
      entry.state = ok ? "ready" : "failed";
      if (ok) {
        touchSheet(key);
        enforceResidency();
      }
      if (!ok) {
        entry.bitmap = null;
        entry.img = null;
        resolveCache = {};
        usableCache = {};
      }
      var cbs = entry.cbs;
      entry.cbs = [];
      for (var i = 0; i < cbs.length; i++) cbs[i](ok);
      for (var j = 0; j < recs.length; j++) {
        var rec = recs[j];
        rec.forceDraw = true;
        if (!ok && rec.pendingFrame && rec.pendingFrame.key === key) {
          rec.pendingFrame = null;
        }
        if (!ok && rec.play &&
            clipSheetKeys(rec, rec.play.clip).indexOf(key) >= 0) {
          var logical = logicalOf(rec.play.name);
          var fallback = chooseClip(rec, logical, {});
          if (fallback !== rec.play.name) {
            rec.pose = currentPoseEstimate(rec);
            startPlan(rec, buildPlan(rec, logical, {}));
          }
        }
      }
      ensureLoop();
    }
    function decoded() {
      if (!(img.naturalWidth > 0)) { done(false); return; }
      if (typeof createImageBitmap !== "undefined") {
        try {
          createImageBitmap(img).then(function (bmp) {
            entry.bitmap = bmp;
            entry.img = null;
            done(true);
          }, function () {
            entry.img = img;
            done(true);
          });
          return;
        } catch (e) { }
      }
      entry.img = img;
      done(true);
    }
    img.onload = function () {
      if (img.decode) {
        img.decode().then(decoded, decoded);
      } else decoded();
    };
    img.onerror = function () { done(false); };
    img.src = sheetFile(key);
    return false;
  }
  function sheetReady(key) {
    var entry = sheetState[key];
    return !!(entry && entry.state === "ready" && (entry.bitmap || entry.img));
  }
  function sheetSource(key) {
    var entry = sheetState[key];
    if (!entry || entry.state !== "ready") return null;
    return entry.bitmap || entry.img || null;
  }
  function sheetGeom(key) {
    var sheet = manifest.sheets[key];
    var src = sheetSource(key);
    if (!sheet || !src) return null;
    var srcW = src.naturalWidth || src.width || 0;
    var srcH = src.naturalHeight || src.height || 0;
    var cellW = sheet.cell;
    var cellH = sheet.cell;
    if (srcW > 0 && sheet.cols > 0) cellW = srcW / sheet.cols;
    if (srcH > 0 && sheet.rows > 0) cellH = srcH / sheet.rows;
    if (!(cellW > 0) || !(cellH > 0)) return null;
    return { sheet: sheet, src: src, cellW: cellW, cellH: cellH,
      srcW: srcW, srcH: srcH };
  }
  function corrExtra(rec) {
    if (!rec) return 0;
    var scale = num(rec.corrScale, 1);
    var offset = rec.corrOffset || [0, 0];
    return clamp(Math.max(0, scale - 1) * 0.16 +
      Math.abs(num(offset[0], 0)) * 0.06, 0, 0.09);
  }
  function rootBounds(rec) {
    var lo = rec && typeof rec.rootMin === "number" ? rec.rootMin : 0.26;
    var hi = rec && typeof rec.rootMax === "number" ? rec.rootMax : 0.74;
    var extra = Math.min(corrExtra(rec), Math.max(0, (hi - lo) / 2 * 0.9));
    return [lo + extra, hi - extra];
  }
  function clampRoot(rec, x) {
    var bounds = rootBounds(rec);
    if (bounds[1] < bounds[0]) return 0.5;
    return clamp(x, bounds[0], bounds[1]);
  }
  function evictOtherStages(rec) {
    var keep = {};
    if (rec.frameCurr) keep[rec.frameCurr.key] = true;
    if (rec.framePrev && rec.framePrev.key) keep[rec.framePrev.key] = true;
    if (rec.pendingFrame) keep[rec.pendingFrame.key] = true;
    for (var key in sheetState) {
      if (key === "items" || keep[key]) continue;
      var stage = null;
      for (var i = 0; i < STAGES.length; i++) {
        if (key.indexOf(STAGES[i] + "-") === 0) stage = STAGES[i];
      }
      if (!stage || stage === rec.stageName) continue;
      var entry = sheetState[key];
      if (entry.state === "loading") continue;
      if (entry.bitmap && entry.bitmap.close) {
        try { entry.bitmap.close(); } catch (e) { }
      }
      delete sheetState[key];
    }
  }
  function preloadKeys(rec, families, stage) {
    var keys = [];
    for (var key in manifest.sheets) {
      var concrete = key;
      if (key.indexOf("STAGE") >= 0) {
        concrete = key.split("STAGE").join(stage);
        if (!manifest.sheets[concrete] && !manifest.sheets[key]) continue;
        if (!manifest.sheets[concrete]) concrete = key;
      } else if (key.indexOf(stage + "-") !== 0 && key !== stage &&
          key !== "items") {
        continue;
      }
      var sheet = manifest.sheets[concrete] || manifest.sheets[key];
      if (isVariantSheet(concrete)) continue;
      var fam = sheet.family || "";
      if (!fam) {
        var tail = concrete.slice(stage.length + 1);
        fam = tail || "idle";
      }
      if (families.indexOf(fam) >= 0 && keys.indexOf(concrete) < 0) {
        keys.push(concrete);
      }
    }
    keys.sort(function (a, b) {
      var fa = FAMILY_ORDER.indexOf((manifest.sheets[a] || {}).family || "");
      var fb = FAMILY_ORDER.indexOf((manifest.sheets[b] || {}).family || "");
      return (fa < 0 ? 9 : fa) - (fb < 0 ? 9 : fb);
    });
    return keys;
  }
  function preloadFor(rec) {
    if (!manifest || typeof document === "undefined") return;
    var stage = rec.stageName || "puppy";
    var first = preloadKeys(rec, ["idle", "trans", "loco"], stage);
    for (var i = 0; i < first.length; i++) loadSheet(first[i]);
    loadSheet("items");
    var later = preloadKeys(rec, ["social", "play", "care"], stage);
    var nextStage = STAGES[STAGES.indexOf(stage) + 1];
    var schedule = typeof requestIdleCallback !== "undefined"
      ? function (fn) { requestIdleCallback(fn, { timeout: 4000 }); }
      : function (fn) { setTimeout(fn, 1200); };
    var token = (rec.preloadToken || 0) + 1;
    rec.preloadToken = token;
    var queue = later.slice();
    if (nextStage && rec.growthPoints >= (stage === "puppy" ? 10.5 : 26.5)) {
      queue = queue.concat(preloadKeys(rec, ["idle", "trans", "loco"], nextStage));
    }
    (function step() {
      schedule(function () {
        if (rec.preloadToken !== token || rec.stageName !== stage) return;
        var key = queue.shift();
        if (!key) {
          predictVariantSheets(rec, "idleStand");
          return;
        }
        var advanced = false;
        function advance() {
          if (advanced) return;
          advanced = true;
          step();
        }
        loadSheet(key, advance);
        setTimeout(advance, 2500);
      });
    })();
  }
  function preloadClipSheets(rec, clip) {
    for (var i = 0; i < clip.frames.length; i++) {
      var key = sheetKeyFor(rec, clip.frames[i][0]);
      if (key) loadSheet(key);
    }
  }
  function S(clip, opts) {
    var step = { clip: clip };
    if (opts) for (var k in opts) step[k] = opts[k];
    return step;
  }
  function farX(opts, dist) {
    var from = num(opts.fromX, 0.5);
    var dir = opts.facing === -1 ? -1 : 1;
    return clamp(from + dir * (dist || 0.34), 0.26, 0.74);
  }
  function backX(opts) { return clamp(num(opts.fromX, 0.5), 0.28, 0.72); }
  function comeSteps(o, firstClip, firstDur, tail) {
    var from = clamp(num(o && o.fromX, 0.5), 0.26, 0.74);
    var steps = [S(firstClip, { dur: firstDur })];
    if (Math.abs(from - 0.5) < 0.17) {
      var offset = from < 0.5 || (from === 0.5 && o && o.facing !== -1) ? 0.29 : 0.71;
      steps.push(S("gallop", { targetX: offset, dur: 1700 }));
    }
    steps.push(S("gallop", { targetX: 0.5, dur: 2400 }));
    return steps.concat(tail);
  }

  var SEQUENCES = {
    fetch: function (o) {
      var far = farX(o, 0.36), back = backX(o);
      if (o.variant === "keepaway") {
        return [S("playBow", { dur: 620, cues: [
            { kind: "item", name: "ball", opts: { mode: "toss", to: "far", dur: 0.85, life: 2.6 } }] }),
          S("gallop", { targetX: far, dur: 2400 }),
          S("carry", { targetX: clamp(far + (o.facing === -1 ? -0.08 : 0.08), 0.26, 0.74), dur: 1800, cues: [
            { kind: "item", name: "ball", opts: { mode: "attach", anchor: "mouth", life: 3.4 } }] }),
          S("playBow", { dur: 1100 }), S("spinHalf")];
      }
      if (o.variant === "pounce") {
        return [S("stalk", { dur: 900, cues: [
            { kind: "item", name: "ball", opts: { mode: "toss", to: "far", dur: 0.8, life: 2.6 } }] }),
          S("pounce"), S("carry", { targetX: back, dur: 2600, cues: [
            { kind: "item", name: "ball", opts: { mode: "attach", anchor: "mouth", life: 3 } }] }),
          S("dropToy"), S("praise")];
      }
      if (o.variant === "loop-back") {
        return [S("playBow", { dur: 620, cues: [
            { kind: "item", name: "ball", opts: { mode: "toss", to: "far", dur: 0.85, life: 2.8 } }] }),
          S("gallop", { targetX: far, dur: 2400 }), S("circle", { dur: 1500 }),
          S("carry", { targetX: back, dur: 2600, cues: [
            { kind: "item", name: "ball", opts: { mode: "attach", anchor: "mouth", life: 3 } }] }),
          S("dropToy"), S("playBow", { dur: 900 })];
      }
      return [S("playBow", { dur: 620, cues: [
          { kind: "item", name: "ball", opts: { mode: "toss", to: "far", dur: 0.85, life: 2.6 } }] }),
        S("gallop", { targetX: far, dur: 2400 }),
        S("jumpUp", { cues: [{ kind: "effect", name: "sparkle", opts: { count: 4 } }] }),
        S("carry", { targetX: back, dur: 2800, cues: [
          { kind: "item", name: "ball", opts: { mode: "attach", anchor: "mouth", life: 3 } }] }),
        S("dropToy"), S("playBow", { dur: 900 })];
    },
    tugSession: function (o) {
      if (o.variant === "release") {
        return [S("playBow", { dur: 600 }), S("tug", { dur: 1700 }),
          S("dropToy"), S("sitDown"), S("idleSit", { dur: 800 })];
      }
      if (o.variant === "win") {
        return [S("playBow", { dur: 600 }), S("tug", { dur: 2600 }),
          S("carry", { targetX: backX(o), dur: 2200, cues: [
            { kind: "item", name: "rope", opts: { mode: "attach", anchor: "mouth", life: 2.6 } }] }),
          S("praise")];
      }
      return [S("playBow", { dur: 650 }),
        S("tug", { dur: o.variant === "shake" ? 3800 : 3400 }),
        S("jumpForward"), S("shakeOff"), S("playBow", { dur: 900 })];
    },
    hideSeek: function (o) {
      var far = farX(o, 0.32), back = backX(o);
      if (o.variant === "whine") {
        return [S("trot", { targetX: far, dur: 2200 }), S("whine"),
          S("lookAround"), S("trot", { targetX: back, dur: 2400 }),
          S("petSide", { dur: 1200 })];
      }
      if (o.variant === "peek") {
        return [S("gallop", { targetX: far, dur: 2200 }),
          S("sniffGround"), S("headTilt", { dur: 800 }),
          S("bound", { targetX: back, dur: 2400 }),
          S("playBow", { dur: 900, cues: [{ kind: "effect", name: "exclaim", opts: { count: 1 } }] })];
      }
      return [S("gallop", { targetX: far, dur: 2200 }),
        S("hide", { dur: o.variant === "first" ? 2300 : 1600, cues: [{ kind: "effect", name: "question", opts: { count: 2 } }] }),
        S("headTilt"), S("bound", { targetX: back, dur: 2400 }),
        S("playBow", { dur: 900, cues: [{ kind: "effect", name: "exclaim", opts: { count: 1 } }] })];
    },
    puzzleSession: function (o) {
      if (o.variant === "nose-once") {
        return [S("headTilt", { dur: 650 }), S("sniffGround"),
          S("puzzle", { dur: 1500 }), S("lookAround")];
      }
      return [S("headTilt", { dur: 650 }), S("sniffGround"),
        S("puzzle", { dur: o.variant === "reward" ? 3600 : 3200 }),
        S("pawRaise", { cues: [{ kind: "effect", name: "sparkle", opts: { count: 5 } }] }),
        S("praise")];
    },
    brushSession: function (o) {
      if (o.variant === "brush-tangle") {
        return [S("headTilt", { dur: 600 }), S("brush", { dur: 1700 }),
          S("flinch"), S("brush", { dur: 1700 }), S("shakeOff"),
          S("praise", { dur: 800 })];
      }
      return [S("headTilt", { dur: 650 }), S("brush", { dur: 3400 }),
        S("shakeOff"), S("praise", { dur: 900 })];
    },
    bathSession: function (o) {
      return [S("headTilt", { dur: 600 }),
        S("crouch", { dur: o.variant === "bath-wary" ? 1200 : 700 }),
        S("bath", { dur: 3400 }), S("shakeOff"), S("shakeOff"),
        S("praise", { dur: 900 })];
    },
    drySession: function () {
      return [S("dry", { dur: 3200 }), S("shakeOff"),
        S("praise", { cues: [{ kind: "effect", name: "sparkle", opts: { count: 4 } }] })];
    },
    pawWipeSession: function () {
      return [S("pawWipe", { dur: 3200 }), S("pawRaise"), S("idleSit", { dur: 700 })];
    },
    nailTrimSession: function (o) {
      if (o.variant === "nails-one-paw") {
        return [S("headTilt", { dur: 600 }), S("nailTrim", { dur: 1800 }),
          S("refuseGroom"), S("sitDown"), S("idleSit", { dur: 800 })];
      }
      return [S("nailTrim", { dur: 3400 }), S("praise")];
    },
    trainName: function (o) {
      return [S("earFlick", { dur: 700 }), S("headTilt", { dur: 800 }),
        S("trot", { targetX: backX(o), dur: 1800 }),
        S("stop"), S("sitDown"), S("praise")];
    },
    trainSit: function () {
      return [S("headTilt", { dur: 800 }), S("sitDown"),
        S("idleSit", { dur: 1000 }), S("praise")];
    },
    trainPaw: function () {
      return [S("headTilt", { dur: 650 }), S("sitDown"), S("pawRaise"),
        S("pawRaise"), S("praise")];
    },
    trainSpin: function () {
      return [S("playBow", { dur: 620 }), S("spin"), S("spin"),
        S("stop"), S("praise")];
    },
    trainRoll: function () {
      return [S("headTilt", { dur: 650 }), S("lieDown"), S("rollOver"),
        S("rollBack"), S("praise")];
    },
    trainCome: function (o) {
      return comeSteps(o, "headTilt", 900,
        [S("stop"), S("sitDown"), S("praise")]);
    },
    callCome: function (o) {
      return comeSteps(o, "earFlick", 700, [S("stop"), S("praise")]);
    },
    circleBed: function () {
      return [S("circle", { dur: 2300 }), S("digBlanket", { dur: 1500 }),
        S("lieDown"), S("idleLie", { dur: 900 })];
    },
    walkOuting: function (o) {
      var route = o.route || "street";
      var paceScale = { brisk: 0.82, amble: 1.15, steady: 1, careful: 1.25,
        hurried: 0.72, plod: 1.45, "slow-shade": 1.35, close: 0.95,
        bouncy: 0.8 }[o.pace] || 1;
      var far = farX(o, 0.36), back = backX(o);
      var gear = route === "trail" ? "backpack" : "harness";
      var steps = [S("pawRaise", { cues: [
          { kind: "item", name: gear, opts: { mode: "attach", anchor: "body", life: 7 } }] }),
        S(o.pace === "plod" || o.pace === "slow-shade" ? "walk" :
          route === "park" || o.pace === "bouncy" ? "gallop" : "trot",
          { targetX: far, dur: Math.round(3000 * paceScale) })];
      var events = Array.isArray(o.events) ? o.events : [];
      for (var ei = 0; ei < events.length; ei++) {
        if (events[ei] === "sniff") steps.push(S("sniffGround"));
        else if (events[ei] === "alert") steps.push(S("sniffAir"));
        else if (events[ei] === "splash") {
          steps.push(S("bound", { dur: 1300, cues: [
            { kind: "effect", name: "splash", opts: { count: 9 } }] }));
        } else if (events[ei] === "mud") {
          steps.push(S("dig", { dur: 1300, cues: [
            { kind: "effect", name: "mud", opts: { count: 7 } }] }));
        }
      }
      if (route === "stream") {
        steps.push(S("bound", { dur: 1500, cues: [
          { kind: "effect", name: "splash", opts: { count: 10 } },
          { kind: "item", name: "splash", opts: { mode: "drop", to: "front", life: 1.6 } }] }));
        steps.push(S("shakeOff"));
      } else if (route === "trail") {
        steps.push(S("dig", { dur: 1500, cues: [
          { kind: "effect", name: "mud", opts: { count: 8 } },
          { kind: "item", name: "mud", opts: { mode: "drop", to: "front", life: 1.8 } }] }));
        steps.push(S("sniffGround"));
      } else if (route === "park") {
        steps.push(S("sniffPlant"));
        steps.push(S("carry", { targetX: back, dur: 3000, cues: [
          { kind: "item", name: "leaf", opts: { mode: "attach", anchor: "mouth", life: 3.2 } }] }));
      } else {
        steps.push(S("sniffGround"));
        steps.push(S("carry", { targetX: back, dur: 3000, cues: [
          { kind: "item", name: "stick", opts: { mode: "attach", anchor: "mouth", life: 3.2 } }] }));
      }
      if (route === "stream" || route === "trail") {
        steps.push(S("trot", { targetX: back, dur: 3000, cues: [
          { kind: "effect", name: route === "stream" ? "droplet" : "mud", opts: { count: 6 } }] }));
        steps.push(S("shakeOff"));
      }
      steps.push(S("idleStand", { dur: 800 }));
      return steps;
    },
    returnVisit: function () {
      return [S("waitDoor", { dur: 950 }), S("trot", { targetX: 0.5, dur: 2400 }),
        S("jumpUp"), S("spin"), S("praise")];
    },
    trainPartial: function (o) {
      var cueName = o.cue || "sit";
      if (cueName === "spin") return [S("playBow", { dur: 600 }), S("spinHalf"), S("praise", { dur: 800 })];
      if (cueName === "roll") return [S("headTilt", { dur: 600 }), S("lieDown"), S("rollHalf"), S("praise", { dur: 800 })];
      if (cueName === "come") {
        return [S("headTilt", { dur: 800 }),
          S("gallop", { targetX: clamp(num(o.perfX, 0.68), 0.3, 0.74), dur: 2200 }),
          S("noseToyBox"), S("headTilt", { dur: 700 })];
      }
      if (cueName === "paw") return [S("headTilt", { dur: 600 }), S("sitDown"), S("pawHalf"), S("praise", { dur: 800 })];
      if (cueName === "name") return [S("earFlick", { dur: 700 }), S("headTilt", { dur: 1000 }), S("praise", { dur: 700 })];
      return [S("headTilt", { dur: 700 }), S("sitHalf"), S("praise", { dur: 800 })];
    },
    trainMiss: function (o) {
      var cueName = o.cue || "sit";
      if (cueName === "come") return [S("lookAround"), S("explore", { dur: 2200 }), S("sniffGround")];
      if (cueName === "roll") return [S("lieDown"), S("lookAround"), S("idleLie", { dur: 900 })];
      if (cueName === "spin") return [S("headTilt", { dur: 800 }), S("sidestep", { dur: 1400 }), S("sniffGround")];
      if (cueName === "paw") return [S("sniffGround"), S("lookAround")];
      if (cueName === "name") return [S("sniffGround"), S("explore", { dur: 1800 })];
      return [S("circle", { dur: 1800 }), S("lookAround"), S("idleStand", { dur: 700 })];
    },
    zoomieRun: function () {
      return [S("playBow", { dur: 520 }), S("zoomie", { dur: 3400 }),
        S("stop"), S("pant", { dur: 1100 })];
    }
  };

  function cov(clip, items, effects) {
    return { clip: clip, items: items || [], effects: effects || [] };
  }
  var COVERAGE = {};
  (function buildCoverage() {
    var zones = { head: "petHead", ear: "petEar", side: "petSide",
      belly: "petBelly", paw: "petPaw", tail: "petTail" };
    var z;
    for (z in zones) COVERAGE["pet:" + z] = cov(zones[z], [], ["heart"]);
    COVERAGE.pet = cov("petSide", [], ["heart"]);
    var foods = ["kibble", "chicken", "cheese", "carrot", "cucumber", "berry"];
    for (var i = 0; i < foods.length; i++) {
      COVERAGE["feed:" + foods[i]] = cov("eatFood", [foods[i]], ["scent", "heart"]);
    }
    COVERAGE.feed = cov("eatFood", ["kibble"], ["scent", "heart"]);
    COVERAGE.treat = cov("treatCatch", ["biscuit"], ["sparkle"]);
    COVERAGE.water = cov("drink", ["waterBowl"], ["ripple", "droplet"]);
    COVERAGE["groom:brush"] = cov("brushSession", ["brush"], ["hair"]);
    COVERAGE["groom:bath"] = cov("bathSession", ["shampoo", "bubbles"], ["foam", "bubbles", "splash"]);
    COVERAGE["groom:dry"] = cov("drySession", ["towel"], ["droplet", "sparkle"]);
    COVERAGE["groom:paws"] = cov("pawWipeSession", ["pawCloth"], ["sparkle"]);
    COVERAGE["groom:nails"] = cov("nailTrimSession", ["clippers"], ["sparkle"]);
    COVERAGE.groom = cov("brushSession", ["brush"], ["hair"]);
    COVERAGE.call = cov("callCome", [], ["heart"]);
    COVERAGE.rest = cov("circleBed", [], ["sleepZ"]);
    COVERAGE["play:fetch"] = cov("fetch", ["ball"], ["sparkle", "dust"]);
    COVERAGE["play:tug"] = cov("tugSession", ["rope"], ["dust"]);
    COVERAGE["play:puzzle"] = cov("puzzleSession", ["puzzle"], ["question", "sparkle"]);
    COVERAGE["play:hide"] = cov("hideSeek", [], ["question", "exclaim"]);
    COVERAGE.play = cov("playBow", ["rope"], ["heart"]);
    var routes = {
      street: cov("walkOuting", ["harness", "stick"], ["scent"]),
      park: cov("walkOuting", ["harness", "leaf"], ["scent"]),
      trail: cov("walkOuting", ["backpack", "mud"], ["mud", "dust"]),
      stream: cov("walkOuting", ["harness", "splash"], ["splash", "droplet"])
    };
    for (z in routes) COVERAGE["walk:" + z] = routes[z];
    COVERAGE.walk = routes.street;
    var cues = { name: "trainName", sit: "trainSit", paw: "trainPaw",
      spin: "trainSpin", roll: "trainRoll", come: "trainCome" };
    for (z in cues) COVERAGE["train:" + z] = cov(cues[z], [], ["heart", "sparkle"]);
    COVERAGE.train = cov("train", [], ["question"]);
    COVERAGE["train:partial"] = cov("trainPartial", [], ["heart"]);
    COVERAGE["train:miss"] = cov("trainMiss", [], ["question"]);
    COVERAGE.praise = cov("praise", [], ["heart", "sparkle"]);
    var decor = {
      bedSpot: cov("circleBed", [], ["dust"]),
      rug: cov("rollOver", [], ["dust", "heart"]),
      blanket: cov("circleBed", [], ["dust"]),
      toyBox: cov("noseToyBox", ["ball", "rope"], ["scent"]),
      plant: cov("sniffPlant", ["leaf"], ["scent"]),
      bowl: cov("waitBowl", ["waterBowl"], ["scent"]),
      box: cov("enterBox", [], ["dust"])
    };
    for (z in decor) COVERAGE["decorate:" + z] = decor[z];
    COVERAGE.decorate = cov("investigateDecor", [], ["scent", "sparkle"]);
    COVERAGE.returnVisit = cov("returnVisit", [], ["heart", "sparkle"]);
    var intents = {
      idle: cov("idleStand", [], ["sparkle"]),
      explore: cov("explore", [], ["scent"]),
      watch: cov("watch", [], ["question"]),
      askOut: cov("askOut", [], ["question"]),
      beg: cov("beg", ["biscuit"], ["question"]),
      eat: cov("eatFood", ["kibble"], ["scent"]),
      drink: cov("drink", ["waterBowl"], ["ripple"]),
      groomSelf: cov("groomSelf", [], ["hair"]),
      groomed: cov("brush", ["brush"], ["hair"]),
      bath: cov("bath", ["shampoo", "bubbles"], ["foam", "bubbles"]),
      play: cov("playBow", ["rope"], ["heart"]),
      fetch: cov("fetch", ["ball"], ["dust"]),
      tug: cov("tug", ["rope"], ["dust"]),
      puzzle: cov("puzzle", ["puzzle"], ["question"]),
      hide: cov("hide", [], ["question"]),
      seek: cov("seek", [], ["heart"]),
      train: cov("train", [], ["question"]),
      rest: cov("idleLie", [], ["sleepZ"]),
      sleep: cov("sleep", [], ["sleepZ"]),
      walk: cov("walk", ["harness"], ["scent"]),
      hike: cov("trot", ["backpack"], ["mud", "dust"])
    };
    for (z in intents) {
      COVERAGE["intent:" + z] = intents[z];
      if (!COVERAGE[z]) COVERAGE[z] = intents[z];
    }
  })();


  function makeCanvas() {
    return document.createElement("canvas");
  }
  function smoothCtx(ctx) {
    if (!ctx) return ctx;
    ctx.imageSmoothingEnabled = true;
    if ("imageSmoothingQuality" in ctx) ctx.imageSmoothingQuality = "high";
    return ctx;
  }
  function ctxOf(canvas) {
    try { return smoothCtx(canvas.getContext("2d")); } catch (e) { return null; }
  }
  function setFilter(rec, ctx, value) {
    if (!rec.filterSupported) return;
    if (ctx._bdFilter !== value) {
      ctx._bdFilter = value;
      ctx.filter = value;
    }
  }
  function currentDpr() {
    var d = typeof window !== "undefined" ? window.devicePixelRatio : 1;
    var cap = 2;
    if (typeof window !== "undefined" && window.innerWidth >= 700 &&
        (!window.matchMedia ||
          window.matchMedia("(pointer: fine)").matches)) cap = 2.5;
    return clamp(num(d, 1), 1, cap);
  }
  function preserveResize(canvas, px, preserve) {
    if (canvas.width === px && canvas.height === px) return;
    var copy = null;
    if (preserve && canvas.width > 0 && canvas.height > 0) {
      copy = makeCanvas();
      copy.width = canvas.width;
      copy.height = canvas.height;
      var copyCtx = ctxOf(copy);
      if (copyCtx) { smoothCtx(copyCtx); copyCtx.drawImage(canvas, 0, 0); }
      else copy = null;
    }
    canvas.width = px;
    canvas.height = px;
    if (copy) {
      var ctx = ctxOf(canvas);
      if (ctx) { smoothCtx(ctx); ctx.drawImage(copy, 0, 0, px, px); }
    }
  }
  function sizeDogCanvases(rec) {
    rec.unitW = Math.max(40, Math.min(rec.mountW, rec.mountH * 1.25));
    rec.unitH = rec.unitW * 0.8;
    rec.originX = (rec.mountW - rec.unitW) / 2;
    rec.originY = rec.mountH - rec.unitH;
    rec.layerW = rec.unitW * 0.92;
    rec.dogPad = Math.max(10, rec.layerW * 0.06);
    rec.dogSizeCss = rec.layerW + rec.dogPad * 2;
    rec.dogScale = rec.dpr;
    rec.dogRenderKey = null;
    rec.silKey = null;
    rec.bakeCache = [];
    rec.spotGrads = null;
    rec.shadowSprite = null;
    var px = Math.max(2, Math.round(rec.dogSizeCss * rec.dogScale));
    preserveResize(rec.dogCanvas, px, false);
    preserveResize(rec.silCanvas, px, false);
    rec.compSizeCss = rec.dogSizeCss + 16;
    preserveResize(rec.compCanvas,
      Math.max(2, Math.round(rec.compSizeCss * rec.dogScale)), false);
    preserveResize(rec.bakeA, px,
      !!(rec.framePrev && rec.framePrev.bakeCanvas === rec.bakeA));
    preserveResize(rec.bakeB, px,
      !!(rec.framePrev && rec.framePrev.bakeCanvas === rec.bakeB));
    var ctxs = [rec.ctx, rec.dogCtx, rec.silCtx, rec.compCtx,
      rec.bakeACtx, rec.bakeBCtx];
    for (var i = 0; i < ctxs.length; i++) {
      if (ctxs[i]) { ctxs[i]._bdFilter = null; smoothCtx(ctxs[i]); }
    }
    for (var b = 0; b < rec.bakeCache.length; b++) {
      if (rec.bakeCache[b].ctx) smoothCtx(rec.bakeCache[b].ctx);
    }
  }
  function resizeCanvas(rec) {
    var dpr = currentDpr() * QUALITY_MAIN[rec.quality || 0];
    var cssW = rec.mountW * (1 + INSET_X * 2);
    var cssH = rec.mountH * (1 + INSET_TOP + INSET_BOTTOM);
    var w = Math.max(2, Math.round(cssW * dpr));
    var h = Math.max(2, Math.round(cssH * dpr));
    rec.canvas.style.left = (-rec.mountW * INSET_X) + "px";
    rec.canvas.style.top = (-rec.mountH * INSET_TOP) + "px";
    rec.canvas.style.width = cssW + "px";
    rec.canvas.style.height = cssH + "px";
    if (rec.canvas.width !== w || rec.canvas.height !== h ||
        rec.dpr !== dpr || Math.abs((rec.cssW || 0) - cssW) > 0.5 ||
        Math.abs((rec.cssH || 0) - cssH) > 0.5) {
      rec.dpr = dpr;
      rec.cssW = cssW;
      rec.cssH = cssH;
      if (rec.canvas.width !== w) rec.canvas.width = w;
      if (rec.canvas.height !== h) rec.canvas.height = h;
      if (rec.ctx) { rec.ctx._bdFilter = null; smoothCtx(rec.ctx); }
      sizeDogCanvases(rec);
      rec.forceDraw = true;
    }
  }
  function build(mount) {
    var wrap = document.createElement("div");
    wrap.className = "bd-wrap";
    wrap.setAttribute("role", "img");
    wrap.setAttribute("aria-label", "Butterpup");
    wrap.innerHTML =
      '<canvas class="bd-canvas bd-sprite" aria-hidden="true"></canvas>' +
      '<div class="bd-fallback bd-show" aria-hidden="true"></div>';
    mount.innerHTML = "";
    mount.appendChild(wrap);
    var canvas = wrap.querySelector(".bd-canvas");
    var ctx = ctxOf(canvas);
    var dogCanvas = makeCanvas();
    var silCanvas = makeCanvas();
    var compCanvas = makeCanvas();
    var bakeA = makeCanvas();
    var bakeB = makeCanvas();
    var rec = {
      mount: mount, wrap: wrap, canvas: canvas, ctx: ctx,
      fallback: wrap.querySelector(".bd-fallback"),
      dogCanvas: dogCanvas, dogCtx: ctxOf(dogCanvas),
      silCanvas: silCanvas, silCtx: ctxOf(silCanvas),
      compCanvas: compCanvas, compCtx: ctxOf(compCanvas), compSizeCss: 324,
      dogRenderAt: -1, dogFrameKey: null, bakeCache: [], spotGrads: null,
      shadowSprite: null, quality: 0, workEma: 0, frameEma: 0, qualityAt: -1,
      overBudget: 0, underBudget: 0, lastDrawAt: -1,
      bakeA: bakeA, bakeACtx: ctxOf(bakeA),
      bakeB: bakeB, bakeBCtx: ctxOf(bakeB),
      framePrev: null, frameCurr: null, fadeStart: 0, fadeMs: 0,
      bakeSeq: 0, pendingFrame: null, shownKey: "",
      mountW: mount.clientWidth > 0 ? mount.clientWidth : 300,
      mountH: mount.clientHeight > 0 ? mount.clientHeight : 240,
      unitW: 300, unitH: 240, originX: 0, originY: 0, cssW: 0, cssH: 0,
      rootMin: 0.26, rootMax: 0.74,
      dpr: 1, layerW: 276, dogPad: 16, dogSizeCss: 308, dogScale: 1,
      dogRenderKey: null, silKey: null, lightBucketHash: 0,
      visible: true, forceDraw: true, lastSig: null,
      filterSupported: !!(ctx && typeof ctx.filter === "string"),
      view: { internalPx: 0, scaleX: 1, scaleY: 1, rot: 0, ty: 0,
        shadowScale: 0.72, shadowAlpha: 1 },
      anchorScratch: {
        cx: 50, w: 300, s: 1,
        mouth: { x: 0, y: 0 }, head: { x: 0, y: 0 }, back: { x: 0, y: 0 },
        paw: { x: 0, y: 0 }, front: { x: 0, y: 0 }, bowl: { x: 0, y: 0 },
        body: { x: 0, y: 0 }, tail: { x: 0, y: 0 }
      },
      effectScratch: {},
      lightScratch: null, lightStyle: null, lightBucket: "",
      itemPool: [], particlePool: [], ghostPool: [],
      preloadToken: 0,
      stageName: "puppy", growthPoints: 0, facing: 1, visualFacing: 1,
      rootX: 0.5, rootVel: 0, accel: 0, gait: "idle",
      stridePhase: 0, turn: null, turnT: 0,
      plan: null, play: null, queued: null, pendingSwitch: null,
      pose: "stand", baseClip: "idleStand", stateKey: "", spot: null,
      intent: "idle", posture: "stand", expression: "content",
      gazeX: 0, gazeY: 0, gazeHold: 0, gazeClip: null, arousal: 0.4,
      scaleBase: 0.78, bodyScale: 1,
      scaleBaseTarget: 0.78, bodyScaleTarget: 1,
      sheetScale: 0.96, sheetScaleTarget: 0.96,
      items: [], particles: [], delayed: [], ghosts: [],
      idleTimer: 4 + Math.random() * 3, idleBusy: false,
      time: 0, faceName: null, faceUntil: 0,
      depthScale: 1, depthY: 0, arcY: 0, wet: 0, dirt: 0, tangles: 0,
      lastRootSent: null, lastFacingSent: null, lastGaitSent: null,
      lightCur: null, lightTarget: null, coatFilter: null,
      shadowOpacity: null, lastRot: 0, currentPerfId: null,
      lastPerfId: null, hintTarget: null, hints: null,
      timeState: {}, weather: "clear", initialized: false, playSeq: 0,
      history: [], anchor: "stand.neutral", contextState: {}, lastVariant: "",
      lastLogical: null, lastRoute: null, lastSwitch: null,
      corrScale: 1, corrScaleTarget: 1, corrOffset: [0, 0],
      corrOffsetTarget: [0, 0], corrInit: false
    };
    resizeCanvas(rec);
    if (typeof ResizeObserver !== "undefined") {
      rec.resizeObs = new ResizeObserver(function (entries) {
        var rect = entries[0] && entries[0].contentRect;
        if (!rect || !(rect.width > 0) || !(rect.height > 0)) return;
        if (Math.abs(rect.width - rec.mountW) > 0.5 ||
            Math.abs(rect.height - rec.mountH) > 0.5) {
          rec.mountW = rect.width;
          rec.mountH = rect.height;
          resizeCanvas(rec);
          ensureLoop();
        }
      });
      rec.resizeObs.observe(mount);
    }
    if (typeof window !== "undefined" && window.addEventListener &&
        !rec.viewportWatched) {
      rec.viewportWatched = true;
      var onViewport = function () {
        var w = mount.clientWidth;
        var h = mount.clientHeight;
        if (w > 0 && h > 0 &&
            (Math.abs(w - rec.mountW) > 0.5 ||
              Math.abs(h - rec.mountH) > 0.5)) {
          rec.mountW = w;
          rec.mountH = h;
        }
        resizeCanvas(rec);
        rec.forceDraw = true;
        ensureLoop();
      };
      window.addEventListener("resize", onViewport);
      window.addEventListener("orientationchange", onViewport);
      if (window.visualViewport &&
          window.visualViewport.addEventListener) {
        window.visualViewport.addEventListener("resize", onViewport);
      }
    }
    if (typeof IntersectionObserver !== "undefined") {
      rec.intersectObs = new IntersectionObserver(function (entries) {
        var entry = entries[0];
        rec.visible = !entry || entry.isIntersecting;
        if (rec.visible) {
          lastTick = 0;
          rec.forceDraw = true;
          ensureLoop();
        }
      });
      rec.intersectObs.observe(mount);
    }
    watchVisibility();
    reducedMotion();
    recs.push(rec);
    return rec;
  }
  function getRec(mount) {
    var rec = mounts ? mounts.get(mount) : mount.__bmDog;
    if (!rec || rec.wrap.parentNode !== mount) {
      if (typeof getComputedStyle === "function" &&
          getComputedStyle(mount).position === "static") {
        mount.style.position = "relative";
      }
      rec = build(mount);
      if (mounts) mounts.set(mount, rec); else mount.__bmDog = rec;
    }
    lastRec = rec;
    return rec;
  }
  function sheetScaleFor(rec, key) {
    var sheet = manifest.sheets[key];
    if (!sheet) return 1;
    var base = sheet.scaleByStage &&
        sheet.scaleByStage[rec.stageName] != null
      ? num(sheet.scaleByStage[rec.stageName], sheet.scale)
      : sheet.scale;
    var extra = 1;
    if (sheet.landmarks && typeof sheet.landmarks.scale === "number") {
      extra *= sheet.landmarks.scale;
    }
    if (sheet.correction && typeof sheet.correction.scale === "number") {
      extra *= sheet.correction.scale;
    }
    if (sheet.reference && typeof sheet.reference.scale === "number") {
      extra *= sheet.reference.scale;
    }
    return base * clamp(extra, 0.5, 2);
  }
  function fadeAlpha(rec) {
    if (!(rec.fadeMs > 0)) return 1;
    return clamp((rec.time - rec.fadeStart) * 1000 / rec.fadeMs, 0, 1);
  }
  function drawFrameInto(rec, ctx, frame, alpha) {
    if (!frame || !ctx) return false;
    ctx.globalAlpha = clamp(alpha, 0, 1);
    if (frame.bake) {
      ctx.drawImage(frame.bakeCanvas, 0, 0, rec.dogSizeCss, rec.dogSizeCss);
      return true;
    }
    var geom = sheetGeom(frame.key);
    if (!geom) return false;
    var sheet = geom.sheet;
    var maxCell = Math.max(0, Math.min(sheet.cols * sheet.rows,
      sheet.frames > 0 ? sheet.frames : sheet.cols * sheet.rows) - 1);
    var cell = clamp(Math.round(frame.cell), 0, maxCell);
    var insetX = Math.min(0.5, geom.cellW * 0.01);
    var insetY = Math.min(0.5, geom.cellH * 0.01);
    var sx = (cell % sheet.cols) * geom.cellW + insetX;
    var sy = Math.floor(cell / sheet.cols) * geom.cellH + insetY;
    var pivotX = Array.isArray(sheet.pivot) ? num(sheet.pivot[0], 0.5) : 0.5;
    var destW = rec.layerW;
    var destH = rec.layerW * geom.cellH / geom.cellW;
    var dx = (0.5 - pivotX) * rec.layerW;
    var dy = (0.915 - sheet.baseline) * rec.layerW;
    smoothCtx(ctx);
    ctx.drawImage(geom.src, sx, sy,
      Math.max(1, geom.cellW - insetX * 2),
      Math.max(1, geom.cellH - insetY * 2),
      rec.dogPad + (rec.layerW - destW) / 2 + dx,
      rec.dogPad + rec.layerW - destH + dy, destW, destH);
    return true;
  }
  function bakeBlend(rec, t) {
    var useB = rec.framePrev && rec.framePrev.bakeCanvas === rec.bakeA;
    var canvas = useB ? rec.bakeB : rec.bakeA;
    var ctx = useB ? rec.bakeBCtx : rec.bakeACtx;
    if (!ctx) return rec.frameCurr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    setFilter(rec, ctx, "none");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(rec.dogScale, 0, 0, rec.dogScale, 0, 0);
    smoothCtx(ctx);
    drawFrameInto(rec, ctx, rec.framePrev, 1);
    drawFrameInto(rec, ctx, rec.frameCurr, t);
    ctx.globalAlpha = 1;
    return { bake: true, bakeCanvas: canvas, id: ++rec.bakeSeq };
  }
  function showFrame(rec, frame, fadeMs) {
    var key = sheetKeyFor(rec, frame[0]);
    if (!key) return;
    if (!sheetReady(key)) {
      rec.pendingFrame = { frame: frame, fadeMs: fadeMs, key: key };
      loadSheet(key, function (ok) {
        if (!ok || !rec.pendingFrame || rec.pendingFrame.key !== key) return;
        var pending = rec.pendingFrame;
        rec.pendingFrame = null;
        showFrame(rec, pending.frame, pending.fadeMs);
      });
      if (!rec.frameCurr) rec.fallback.classList.add("bd-show");
      return;
    }
    rec.pendingFrame = null;
    var sheet = manifest.sheets[key];
    var cell = clamp(frame[1], 0, Math.max(0, Math.min(
      sheet.cols * sheet.rows,
      sheet.frames > 0 ? sheet.frames : sheet.cols * sheet.rows) - 1));
    rec.sheetScaleTarget = sheetScaleFor(rec, key);
    if (rec.frameCurr && rec.frameCurr.key === key &&
        rec.frameCurr.cell === cell) {
      return;
    }
    touchSheet(key);
    rec.shownKey = key + ":" + cell;
    var fade = reducedMotion() ? Math.min(num(fadeMs, 60), 60)
      : clamp(num(fadeMs, 90), 24, 220);
    if (!rec.frameCurr) {
      fade = Math.max(fade, 160);
      rec.framePrev = null;
    } else {
      var t = fadeAlpha(rec);
      rec.framePrev = rec.framePrev && t < 1
        ? bakeBlend(rec, t) : rec.frameCurr;
    }
    rec.frameCurr = { key: key, cell: cell };
    rec.fadeStart = rec.time;
    rec.fadeMs = fade;
    rec.forceDraw = true;
    if (rec.ctx) rec.fallback.classList.remove("bd-show");
    ensureLoop();
  }
  function syncAt(clipName, frame) {
    var byAt = syncByClip[clipName];
    return byAt ? byAt[frame] || null : null;
  }
  function nearestSyncFrame(clip, phase) {
    var list = syncListByClip[clip.name] || [];
    var best = clamp(Math.round(phase * clip.frames.length), 0,
      clip.frames.length - 1);
    var bestDiff = Infinity;
    for (var i = 0; i < list.length; i++) {
      if (list[i].switch.indexOf("variant") < 0 &&
          list[i].switch.indexOf("enter") < 0) continue;
      var diff = Math.abs(list[i].phase - phase);
      diff = Math.min(diff, 1 - diff);
      if (diff < bestDiff) { bestDiff = diff; best = list[i].at; }
    }
    return best;
  }
  function maybeSwitchVariant(rec, play, nextFrame) {
    var clip = play.clip;
    if (clip.loop === "once" && !clip.bridge) return false;
    if (rec.time - (play.lastSwitchAt || -10) < 1.1) return false;
    var sync = syncAt(clip.name, nextFrame);
    if (!sync || sync.switch.indexOf("variant") < 0) return false;
    var logical = logicalOf(clip.name);
    var variants = logicalVariants[logical] || [];
    if (!variants.length && !variantLetter(clip)) return false;
    var probability = clip.loop === "once" ? 0.35
      : clamp(0.16 + play.loops * 0.15, 0, 0.85);
    if (graphRandom() > probability) return false;
    var ctx = contextOf(rec);
    var candidates = [];
    var names = [logical].concat(variants);
    for (var i = 0; i < names.length; i++) {
      var candidate = manifest.clips[names[i]];
      if (!candidate || candidate.name === clip.name) continue;
      if (!clipUsable(rec, candidate) || !clipResident(rec, candidate)) {
        continue;
      }
      if (!conditionsOk(candidate, ctx)) continue;
      candidates.push({ clip: candidate,
        score: candidateScore(rec, candidate, ctx) });
    }
    if (!candidates.length) {
      predictVariantSheets(rec, logical);
      return false;
    }
    var target = weightedPick(candidates);
    var phase = clip.frames.length ? nextFrame / clip.frames.length : 0;
    var targetFrame = nearestSyncFrame(target, phase);
    var fromName = clip.name;
    play.clip = target;
    play.name = target.name;
    play.logical = logical;
    play.frame = targetFrame;
    play.frameT = 0;
    play.lastSwitchAt = rec.time;
    if (target.loop === "once") play.t = phase * target.dur / 1000;
    if (play.step) {
      play.step.clip = target;
      play.step.name = target.name;
    }
    rec.anchor = clipExitAnchor(target);
    rec.lastSwitch = { from: fromName, to: target.name,
      fromPhase: r3(phase),
      toPhase: r3(target.frames.length
        ? targetFrame / target.frames.length : 0),
      anchor: sync.anchor, at: r3(rec.time) };
    recordHistory(rec, target);
    enterFrame(rec, play, target.meanDur <= 100 ? 55 : 80);
    return true;
  }
  function updateCorrTarget(rec, play) {
    var clip = play.clip;
    var corr = clip.frameCorr[play.frame] || { scale: 1, offset: [0, 0] };
    rec.corrScaleTarget = clamp(clip.scale * corr.scale, 0.5, 2);
    rec.corrOffsetTarget = [clip.offset[0] + corr.offset[0],
      clip.offset[1] + corr.offset[1]];
    if (!rec.corrInit) {
      rec.corrInit = true;
      rec.corrScale = rec.corrScaleTarget;
      rec.corrOffset = rec.corrOffsetTarget.slice();
    }
  }
  function enterFrame(rec, play, fadeMs) {
    var clip = play.clip;
    updateCorrTarget(rec, play);
    var fade = fadeMs;
    if (fade == null) {
      fade = clip.gait || clip.pattern === "forward" ? 30
        : Math.min(clip.crossfade, 90);
      if (clip.meanDur <= 100) {
        fade = Math.min(fade, clamp(clip.meanDur * 0.75, 42, 70));
      }
    }
    showFrame(rec, clip.frames[play.frame], fade);
  }
  function anchors(rec) {
    var a = rec.anchorScratch;
    var internalPct = rootHandler ? 0 : (rec.rootX - 0.5) * 55;
    var f = rec.facing;
    var cx = 50 + internalPct + f * (rec.corrOffset || [0, 0])[0] * 92;
    var sc = clamp(rec.scaleBase, 0.7, 1.05) * (rec.sheetScale || 0.96) *
      num(rec.corrScale, 1);
    var poseDy = POSE_DY[rec.pose] || 0;
    var arcOff = rec.arcY * 0.6;
    function ay(y) {
      return 96 - (96 - y) * sc + arcOff +
        (rec.corrOffset || [0, 0])[1] * 115;
    }
    a.cx = cx;
    a.w = rec.unitW;
    a.s = sc;
    a.mouth.x = cx + f * 29 * sc; a.mouth.y = ay(36 + poseDy);
    a.head.x = cx + f * 24 * sc; a.head.y = ay(22 + poseDy);
    a.back.x = cx - f * 7 * sc; a.back.y = ay(40 + poseDy * 0.7);
    a.paw.x = cx + f * 20 * sc; a.paw.y = ay(88);
    a.front.x = cx + f * 29 * sc; a.front.y = ay(88);
    a.bowl.x = cx + f * 30 * sc; a.bowl.y = ay(90);
    a.body.x = cx - f * 2 * sc; a.body.y = ay(50);
    a.tail.x = cx - f * 32 * sc; a.tail.y = ay(44);
    return a;
  }
  var ITEM_SIZE = {
    kibble: 13, chicken: 15, cheese: 13, carrot: 15, cucumber: 13,
    berry: 12, biscuit: 14, waterBowl: 22, brush: 16, shampoo: 15,
    towel: 21, pawCloth: 15, clippers: 15, ball: 11, rope: 20,
    puzzle: 22, stick: 20, leaf: 13, backpack: 21, harness: 21,
    bubbles: 16, heart: 14, sparkle: 13, sleepZ: 14, scent: 14,
    mud: 16, splash: 16, swoosh: 20, exclaim: 14, question: 14
  };
  function recycleItem(rec, it) {
    if (rec.itemPool.length < 32) rec.itemPool.push(it);
  }
  function recycleParticle(rec, p) {
    if (rec.particlePool.length < 96) rec.particlePool.push(p);
  }
  function recycleGhost(rec, g) {
    if (rec.ghostPool.length < 16) rec.ghostPool.push(g);
  }
  function ownerId(rec) {
    if (rec.plan) return rec.plan.id;
    if (rec.play) return rec.play.id;
    return 0;
  }
  function clearNamed(rec, itemNames, effectNames) {
    var i;
    for (i = rec.items.length - 1; i >= 0; i--) {
      if (itemNames[rec.items[i].name]) removeItem(rec, rec.items[i]);
    }
    for (i = rec.particles.length - 1; i >= 0; i--) {
      if (effectNames[rec.particles[i].name]) {
        recycleParticle(rec, rec.particles.splice(i, 1)[0]);
      }
    }
    for (i = rec.delayed.length - 1; i >= 0; i--) {
      var d = rec.delayed[i];
      if ((d.kind === "item" && itemNames[d.name]) ||
          (d.kind === "effect" && effectNames[d.name])) {
        rec.delayed.splice(i, 1);
      }
    }
  }
  function clearCueNames(rec, cues) {
    var items = {}, effects = {};
    function scan(list) {
      if (!list) return;
      for (var i = 0; i < list.length; i++) {
        if (list[i].kind === "item") items[list[i].name] = true;
        else effects[list[i].name] = true;
      }
    }
    scan(cues);
    clearNamed(rec, items, effects);
  }
  function cleanupSession(rec, id) {
    if (!id) return;
    var i;
    for (i = rec.items.length - 1; i >= 0; i--) {
      var it = rec.items[i];
      if (it.owner === id && it.mode !== "physics") removeItem(rec, it);
    }
    for (i = rec.particles.length - 1; i >= 0; i--) {
      if (rec.particles[i].owner === id) {
        recycleParticle(rec, rec.particles.splice(i, 1)[0]);
      }
    }
    for (i = rec.delayed.length - 1; i >= 0; i--) {
      if (rec.delayed[i].owner === id) rec.delayed.splice(i, 1);
    }
  }

  function spawnItemOn(rec, name, opts) {
    if (!rec || !has(ITEMS, name)) return false;
    opts = opts || {};
    if (opts.delay > 0) {
      for (var di = rec.delayed.length - 1; di >= 0; di--) {
        if (rec.delayed[di].kind === "item" && rec.delayed[di].name === name) {
          rec.delayed.splice(di, 1);
        }
      }
      rec.delayed.push({ at: rec.time + opts.delay, kind: "item", name: name,
        opts: opts, owner: ownerId(rec) });
      return true;
    }
    var mode0 = opts.mode || defaultItemMode(name);
    purgeGhosts(rec, name);
    for (var ri = rec.items.length - 1; ri >= 0; ri--) {
      if (rec.items[ri].name === name) {
        if (mode0 === "stroke" || mode0 === "attach" || mode0 === "front" ||
            mode0 === "stretch") {
          rec.items[ri].age = 0;
          rec.items[ri].life = num(opts.life, rec.items[ri].life);
          rec.items[ri].owner = ownerId(rec);
          rec.items[ri].snap = !!opts.snap;
          rec.items[ri].ripple = !!opts.ripple;
          return true;
        }
        removeItem(rec, rec.items[ri], true);
      }
    }
    var a = anchors(rec);
    var mode = opts.mode || defaultItemMode(name);
    var size = num(opts.size, ITEM_SIZE[name] || 15);
    var it = rec.itemPool.pop() || {};
    it.name = name;
    it.mode = mode;
    it.age = 0;
    it.life = num(opts.life,
      mode === "attach" || mode === "stroke" || mode === "stretch" ? 3.2 : 2.6);
    it.x = 50; it.y = 50; it.vx = 0; it.vy = 0; it.g = 260;
    it.rot = num(opts.rot, 0); it.vr = 0;
    it.scale = num(opts.scale, 1); it.scaleTo = num(opts.scaleTo, 1);
    it.scaleX = null; it.scaleY = null; it.opacity = 1;
    it.size = size;
    it.z = mode === "attach" && opts.anchor === "body" ? 3 : 5;
    it.anchor = opts.anchor || "mouth";
    it.owner = ownerId(rec);
    it.manual = !!opts.manual;
    it.floor = clamp(95 - size * 0.42, 84, 91);
    it.bounce = 0.42;
    it.ripple = !!opts.ripple;
    it.snap = !!opts.snap;
    it.phase = Math.random() * 6.28;
    it.shrinkAt = num(opts.shrinkAt, 0.78);
    it.rest = false;
    it.contact = 0; it.contactX = 0; it.contactY = 0;
    var from = pointFor(rec, a, opts.from, { x: a.cx - rec.facing * 8, y: 6 });
    var to = pointFor(rec, a, opts.to, a.front);
    if (mode === "toss") {
      var dur = Math.max(0.3, num(opts.dur, 0.8));
      it.x = from.x; it.y = from.y;
      it.vx = (to.x - from.x) / dur;
      it.vy = (to.y - from.y) / dur - 0.5 * it.g * dur;
      it.vr = rec.facing * 260;
      it.floor = opts.to === "mouth" || opts.to === "head" ? to.y : it.floor;
      it.mode = "physics";
    } else if (mode === "drop") {
      it.x = to.x; it.y = Math.min(from.y, to.y - 46);
      it.vx = num(opts.vx, 0); it.vy = 12;
      it.mode = "physics";
    } else if (mode === "fallToBowl") {
      it.x = a.bowl.x - rec.facing * 3; it.y = 10;
      it.vx = rec.facing * 4; it.vy = 16; it.floor = 86;
      it.mode = "physics"; it.shrinkAt = 0.45;
    } else if (mode === "roll" || mode === "slide") {
      it.x = num(opts.x, a.front.x); it.y = num(opts.y, it.floor);
      it.vx = num(opts.vx, rec.facing * (mode === "roll" ? 34 : 22));
      it.vr = mode === "roll" ? rec.facing * 320 : 0;
      it.floor = it.y; it.mode = "physics";
    } else if (mode === "attach" || mode === "stroke" || mode === "stretch" || mode === "front") {
      var p = mode === "front" ? a.front : a[it.anchor] || a.mouth;
      it.x = p.x; it.y = p.y;
      if (mode === "front") it.y = 88;
    } else {
      it.x = num(opts.x, a.front.x); it.y = num(opts.y, it.floor);
      it.mode = "still";
    }
    if (typeof opts.x === "number" && mode === "still") it.x = opts.x;
    if (typeof opts.y === "number" && mode === "still") it.y = opts.y;
    rec.items.push(it);
    while (rec.items.length > 24) removeItem(rec, rec.items[0]);
    rec.forceDraw = true;
    return true;
  }
  function pointFor(rec, a, spec, fallback) {
    if (!spec) return fallback;
    if (typeof spec === "object") return { x: num(spec.x, fallback.x), y: num(spec.y, fallback.y) };
    if (spec === "far") return { x: clamp(a.cx + rec.facing * 30, 8, 92), y: 88 };
    if (spec === "mouth") return { x: a.mouth.x + rec.facing * 2, y: a.mouth.y + 2 };
    if (a[spec]) return a[spec];
    return fallback;
  }
  function defaultItemMode(name) {
    if (name === "ball" || name === "biscuit") return "toss";
    if (name === "brush" || name === "towel" || name === "pawCloth" ||
        name === "clippers" || name === "shampoo") return "stroke";
    if (name === "rope") return "stretch";
    if (name === "waterBowl" || name === "puzzle") return "front";
    if (name === "harness" || name === "backpack" || name === "stick" ||
        name === "leaf") return "attach";
    if (name === "kibble" || name === "chicken" || name === "cheese" ||
        name === "carrot" || name === "cucumber" || name === "berry") return "fallToBowl";
    return "drop";
  }
  function purgeGhosts(rec, name) {
    for (var i = rec.ghosts.length - 1; i >= 0; i--) {
      if (!name || rec.ghosts[i].name === name) {
        recycleGhost(rec, rec.ghosts.splice(i, 1)[0]);
      }
    }
  }
  function removeItem(rec, it, ghost) {
    var i = rec.items.indexOf(it);
    if (i >= 0) rec.items.splice(i, 1);
    if (ghost && !reducedMotion() && it.mode !== "stroke") {
      purgeGhosts(rec, it.name);
      var g = rec.ghostPool.pop() || {};
      g.name = it.name;
      g.age = 0;
      g.t = 0;
      g.x = it.x;
      g.y = it.y;
      g.rot = it.rot;
      g.scale = it.scale;
      g.scaleX = it.scaleX;
      g.size = it.size;
      g.z = it.z;
      rec.ghosts.push(g);
    }
    recycleItem(rec, it);
    rec.forceDraw = true;
  }
  function updateGhosts(rec, dt) {
    for (var i = rec.ghosts.length - 1; i >= 0; i--) {
      var g = rec.ghosts[i];
      g.age += dt;
      g.t = g.age / 0.28;
      if (g.t >= 1) {
        recycleGhost(rec, rec.ghosts.splice(i, 1)[0]);
      }
    }
  }
  function updateItems(rec, dt) {
    var a = anchors(rec);
    var seenStroke = {};
    for (var di2 = rec.items.length - 1; di2 >= 0; di2--) {
      var dit = rec.items[di2];
      if (dit.mode === "stroke") {
        if (seenStroke[dit.name]) removeItem(rec, dit);
        else seenStroke[dit.name] = true;
      }
    }
    for (var i = rec.items.length - 1; i >= 0; i--) {
      var it = rec.items[i];
      it.age += dt;
      if (it.age >= it.life) { removeItem(rec, it); continue; }
      var t = it.age / it.life;
      it.opacity = t > 0.84 ? (1 - t) / 0.16 : 1;
      if (t > 0.84 && it.mode !== "physics" && it.mode !== "stroke") {
        it.y -= dt * 7;
      }
      if (t > it.shrinkAt && it.mode === "physics") {
        it.scale = Math.max(0.05, 1 - (t - it.shrinkAt) / (1 - it.shrinkAt) * 0.9);
      }
      if (it.mode === "physics") {
        it.vy += it.g * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.rot += it.vr * dt;
        if (it.y >= it.floor && it.vy > 0) {
          it.y = it.floor;
          if (Math.abs(it.vy) > 42) {
            it.vy = -it.vy * it.bounce;
            it.vx *= 0.72; it.vr *= 0.6;
            spawnEffectOn(rec, "dust", { x: it.x, y: it.floor + 3, count: 2, size: 9 });
          } else {
            it.vy = 0; it.vr *= 0.8; it.vx *= Math.pow(0.12, dt);
            if (Math.abs(it.vx) < 1.5) it.vx = 0;
          }
        }
        if (it.x < 5) { it.x = 5; it.vx = Math.abs(it.vx) * 0.55; }
        if (it.x > 95) { it.x = 95; it.vx = -Math.abs(it.vx) * 0.55; }
      } else if (it.mode === "attach") {
        var p = a[it.anchor] || a.mouth;
        var bob = Math.sin(rec.time * 7 + it.phase) * 1.1;
        it.x = p.x; it.y = p.y + bob * 0.4;
        it.rot = Math.sin(rec.time * 5 + it.phase) * 7;
        if (it.anchor === "mouth") {
          it.x += rec.facing * (it.name === "ball" ? 4 : it.name === "leaf" ? 2 : 0);
          it.y += it.name === "ball" ? 3 : 2;
          if (it.name === "stick") it.rot = rec.facing * -8 + bob * 3;
        }
        if (it.anchor === "body") { it.scale = 1; it.rot = 0; it.y = p.y; }
      } else if (it.mode === "stroke") {
        var f = rec.facing;
        var cyc = (rec.time * (it.snap ? 1.5 : 0.62) + it.phase / 6.28) % 1;
        var press = cyc < 0.62 ? cyc / 0.62 : 1;
        var liftT = cyc < 0.62 ? 0 : (cyc - 0.62) / 0.38;
        var ease = press * press * (3 - 2 * press);
        var lift = Math.sin(liftT * 3.1416);
        var contact = 1 - lift;
        it.contact = contact;
        if (it.anchor === "paw" || it.name === "pawCloth" || it.name === "clippers") {
          var dab = Math.sin(rec.time * (it.snap ? 9 : 6.4) + it.phase);
          if (it.name === "clippers") {
            it.x = a.paw.x + f * (6.5 + dab * 0.8);
            it.y = a.paw.y - 8 + Math.abs(dab) * 1.2;
            it.rot = f * (148 + dab * 7);
            it.scaleX = f * (dab > 0.86 ? 0.88 : 1);
            it.scaleY = dab > 0.86 ? 0.92 : 1;
          } else {
            it.x = a.paw.x + f * (3.5 + dab * 1.6);
            it.y = a.paw.y - 3 - Math.abs(dab) * 1.4;
            it.rot = f * (-34 + dab * 13);
            it.scaleX = f * (1 - Math.abs(dab) * 0.08);
            it.scaleY = 1 - contact * 0.1;
          }
          it.scale = 1;
        } else if (it.name === "shampoo") {
          var sx2 = a.cx + f * (8 - ease * 16) * a.s;
          it.x = sx2 + f * 1.5;
          it.y = a.back.y - 3.2 + ease * 1.2 - lift * 1.8;
          it.rot = f * (52 - ease * 14 + lift * 12);
          it.scaleX = f * (1 - contact * 0.07);
          it.scaleY = 1 - contact * 0.12;
          it.scale = 1;
          it.contactX = sx2;
          it.contactY = it.y + 4;
        } else if (it.name === "towel") {
          var tx2 = a.cx + f * (10 - ease * 19) * a.s;
          it.x = tx2;
          it.y = a.back.y + 1 + Math.sin(ease * 3.1416) * 1.6 - lift * 2;
          it.rot = f * (-9 + ease * 13);
          it.scaleX = f * (1.04 - contact * 0.05);
          it.scaleY = 0.94 - contact * 0.1;
          it.scale = 1;
          it.contactX = tx2;
          it.contactY = it.y + 4;
        } else {
          var bx = a.cx + f * (9 - ease * 18) * a.s;
          var by = a.back.y + 0.5 + Math.sin(ease * 3.1416) * 1.6;
          it.x = bx - f * 1.2;
          it.y = by - 1.2 - lift * 1.6;
          it.rot = f * (163 - ease * 14 + lift * 12);
          it.scaleX = f * (1 - contact * 0.05);
          it.scaleY = 1 - contact * 0.09;
          it.scale = 1;
          it.contactX = bx;
          it.contactY = by;
        }
      } else if (it.mode === "stretch") {
        var m = a.mouth;
        var pull = 0.5 + 0.5 * Math.sin(rec.time * 4.6 + it.phase);
        var edgeX = m.x + rec.facing * (30 + pull * 10) * a.s;
        it.x = (m.x + edgeX) / 2;
        it.y = m.y + 8 + Math.sin(rec.time * 6.4) * 1.6;
        it.scaleX = 1.05 + pull * 0.65;
        it.scale = 0.72;
        it.rot = rec.facing * (3 + pull * 4);
      } else if (it.mode === "front") {
        it.x = a.front.x; it.y = 88;
        it.scale = it.ripple ? 1 + Math.sin(rec.time * 6) * 0.035 : 1;
        it.rot = 0;
      }
    }
  }

  function spawnEffectOn(rec, name, opts) {
    if (!rec || !has(EFFECTS, name)) return false;
    opts = opts || {};
    if (opts.delay > 0) {
      for (var di = rec.delayed.length - 1; di >= 0; di--) {
        if (rec.delayed[di].kind === "effect" && rec.delayed[di].name === name) {
          rec.delayed.splice(di, 1);
        }
      }
      rec.delayed.push({ at: rec.time + opts.delay, kind: "effect", name: name,
        opts: opts, owner: ownerId(rec) });
      return true;
    }
    var a = anchors(rec);
    var base = effectBase(rec, a, name, opts);
    var count = Math.max(1, Math.round(num(opts.count, base.count) *
      (reducedMotion() ? 0.35 : 1) *
      QUALITY_PARTICLES[rec.quality || 0]));
    var spread = num(opts.spread, base.spread);
    for (var i = 0; i < count; i++) {
      var part = rec.particlePool.pop() || {};
      part.name = name;
      part.sprite = EFFECTS[name];
      part.age = 0;
      part.owner = ownerId(rec);
      part.manual = !!opts.manual;
      part.size = num(opts.size, base.size) * (0.72 + Math.random() * 0.62);
      part.life = num(opts.life, base.life) * (0.8 + Math.random() * 0.45);
      part.x = base.x + (Math.random() - 0.5) * spread;
      part.y = base.y + (Math.random() - 0.5) * spread * 0.55;
      part.vx = base.vx + (Math.random() - 0.5) * base.vspread;
      part.vy = base.vy + (Math.random() - 0.5) * base.vspread * 0.7;
      part.g = base.g;
      part.rot = (Math.random() - 0.5) * 50;
      part.vr = (Math.random() - 0.5) * 160;
      part.scale = 0.55 + Math.random() * 0.5;
      part.grow = base.grow;
      part.wobble = base.wobble;
      part.phase = Math.random() * 6.28;
      part.drawScale = part.scale;
      part.drawOpacity = 0;
      rec.particles.push(part);
    }
    var capBase = { foam: 10, bubbles: 8, splash: 8, hair: 6, droplet: 10 };
    var caps = {};
    if (capBase[name]) {
      caps[name] = Math.max(3, Math.round(capBase[name] *
        QUALITY_PARTICLES[rec.quality || 0]));
    }
    if (caps[name]) {
      var sameCount = 0;
      var ci;
      for (ci = 0; ci < rec.particles.length; ci++) {
        if (rec.particles[ci].name === name) sameCount++;
      }
      for (ci = 0; ci < rec.particles.length && sameCount > caps[name]; ci++) {
        if (rec.particles[ci].name === name) {
          recycleParticle(rec, rec.particles.splice(ci, 1)[0]);
          ci--;
          sameCount--;
        }
      }
    }
    while (rec.particles.length > 90) {
      recycleParticle(rec, rec.particles.shift());
    }
    rec.forceDraw = true;
    return true;
  }
  function effectBase(rec, a, name, opts) {
    var head = a.head, mouth = a.mouth, back = a.back, front = a.front;
    var b = rec.effectScratch;
    var f = rec.facing;
    if (name === "heart") {
      b.x = head.x; b.y = head.y - 6; b.vx = 0; b.vy = -17; b.g = -4;
      b.count = 4; b.size = 13; b.life = 1.5; b.spread = 20;
      b.vspread = 9; b.grow = 0.25; b.wobble = 3;
    } else if (name === "sleepZ") {
      b.x = head.x + f * 8; b.y = head.y - 8; b.vx = f * 5; b.vy = -12;
      b.g = -2; b.count = 1; b.size = 15; b.life = 2.1; b.spread = 5;
      b.vspread = 3; b.grow = 0.35; b.wobble = 2.4;
    } else if (name === "bubbles") {
      b.x = back.x; b.y = back.y - 3; b.vx = 0; b.vy = -12; b.g = -3;
      b.count = 5; b.size = 7; b.life = 1.4; b.spread = 16;
      b.vspread = 6; b.grow = 0.15; b.wobble = 3;
    } else if (name === "scent") {
      b.x = mouth.x; b.y = mouth.y - 4; b.vx = f * 8; b.vy = -8; b.g = -2;
      b.count = 3; b.size = 13; b.life = 1.5; b.spread = 12;
      b.vspread = 6; b.grow = 0.3; b.wobble = 3;
    } else if (name === "exclaim") {
      b.x = head.x + f * 10; b.y = head.y - 16; b.vx = 0; b.vy = -5; b.g = 0;
      b.count = 1; b.size = 16; b.life = 1; b.spread = 2;
      b.vspread = 2; b.grow = 0.15; b.wobble = 0;
    } else if (name === "question") {
      b.x = head.x + f * 10; b.y = head.y - 16; b.vx = 0; b.vy = -4; b.g = 0;
      b.count = 1; b.size = 15; b.life = 1.2; b.spread = 2;
      b.vspread = 2; b.grow = 0.12; b.wobble = 1.4;
    } else if (name === "swoosh") {
      b.x = a.cx; b.y = 48; b.vx = f * 34; b.vy = -3; b.g = 0;
      b.count = 1; b.size = 24; b.life = 0.65; b.spread = 8;
      b.vspread = 5; b.grow = 0.2; b.wobble = 0;
    } else if (name === "splash") {
      b.x = front.x; b.y = 86; b.vx = 0; b.vy = -38; b.g = 150;
      b.count = 6; b.size = 12; b.life = 1; b.spread = 22;
      b.vspread = 30; b.grow = -0.1; b.wobble = 0;
    } else if (name === "mud") {
      b.x = front.x; b.y = 88; b.vx = -f * 12; b.vy = -30; b.g = 170;
      b.count = 4; b.size = 10; b.life = 0.9; b.spread = 18;
      b.vspread = 26; b.grow = -0.05; b.wobble = 0;
    } else if (name === "dust") {
      b.x = a.cx; b.y = 93; b.vx = -f * 9; b.vy = -6; b.g = -2;
      b.count = 4; b.size = 15; b.life = 1; b.spread = 30;
      b.vspread = 10; b.grow = 0.9; b.wobble = 1;
    } else if (name === "hair") {
      b.x = back.x; b.y = back.y - 1; b.vx = -f * 6; b.vy = -6; b.g = 24;
      b.count = 3; b.size = 6; b.life = 1.2; b.spread = 14;
      b.vspread = 8; b.grow = 0.1; b.wobble = 3;
    } else if (name === "droplet") {
      b.x = back.x; b.y = back.y - 6; b.vx = 0; b.vy = -24; b.g = 150;
      b.count = 6; b.size = 6; b.life = 0.95; b.spread = 34;
      b.vspread = 44; b.grow = -0.1; b.wobble = 0;
    } else if (name === "foam") {
      b.x = back.x; b.y = back.y - 1; b.vx = 0; b.vy = -3; b.g = 2;
      b.count = 6; b.size = 8; b.life = 1.3; b.spread = 18;
      b.vspread = 6; b.grow = 0.2; b.wobble = 1.4;
    } else if (name === "ripple") {
      b.x = front.x; b.y = 93; b.vx = 0; b.vy = 0; b.g = 0;
      b.count = 1; b.size = 24; b.life = 1.1; b.spread = 3;
      b.vspread = 0; b.grow = 1.5; b.wobble = 0;
    } else {
      b.x = head.x; b.y = head.y - 4; b.vx = 0; b.vy = -7; b.g = 2;
      b.count = 5; b.size = 11; b.life = 1; b.spread = 30;
      b.vspread = 14; b.grow = -0.2; b.wobble = 1;
    }
    if (typeof opts.x === "number") b.x = opts.x;
    if (typeof opts.y === "number") b.y = opts.y;
    if (typeof opts.vx === "number") b.vx = opts.vx;
    if (typeof opts.vy === "number") b.vy = opts.vy;
    return b;
  }
  function updateParticles(rec, dt) {
    for (var i = rec.particles.length - 1; i >= 0; i--) {
      var p = rec.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        recycleParticle(rec, rec.particles.splice(i, 1)[0]);
        continue;
      }
      p.vy += p.g * dt;
      p.x += (p.vx + Math.sin(rec.time * 5 + p.phase) * p.wobble) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      var t = p.age / p.life;
      p.drawScale = Math.max(0.05, p.scale * (0.55 + t * (0.75 + p.grow)));
      p.drawOpacity = clamp(
        t < 0.14 ? t / 0.14 : t > 0.68 ? (1 - t) / 0.32 : 1, 0, 1);
    }
  }
  function setFace(rec, name, seconds) {
    if (!name || !has(ITEMS, name)) return;
    rec.faceName = name;
    rec.faceUntil = rec.time + (seconds || 1.1);
    rec.forceDraw = true;
  }

  function rootHalf(rec) {
    return Math.max(0.5 - clampRoot(rec, 0), clampRoot(rec, 1) - 0.5);
  }
  function clearPriorProps(rec) {
    var i;
    for (i = rec.items.length - 1; i >= 0; i--) {
      if (!rec.items[i].manual && rec.items[i].mode !== "physics") {
        removeItem(rec, rec.items[i]);
      }
    }
    for (i = rec.particles.length - 1; i >= 0; i--) {
      if (!rec.particles[i].manual) {
        recycleParticle(rec, rec.particles.splice(i, 1)[0]);
      }
    }
    for (i = rec.delayed.length - 1; i >= 0; i--) {
      if (!rec.delayed[i].opts || !rec.delayed[i].opts.manual) {
        rec.delayed.splice(i, 1);
      }
    }
  }
  function rgbaStr(c, a) {
    return "rgba(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," +
      Math.round(c[2]) + "," + clamp(a, 0, 1).toFixed(3) + ")";
  }
  function fallbackLighting(rec) {
    var time = rec.timeState || {};
    var hour = typeof time.hour === "number" ? time.hour : 12;
    var night = hour < 5.5 || hour >= 20 ? 0.92 :
      hour >= 18.75 ? 0.62 : hour < 7 ? 0.35 : 0;
    var dawn = hour >= 6 && hour < 9;
    var dusk = hour >= 16.5 && hour < 19.5;
    var bright = 1 - night * 0.28 - (dusk ? 0.07 : 0) - (dawn ? 0.05 : 0);
    if (rec.weather === "rain") bright *= 0.94;
    if (rec.weather === "snow") bright *= 1.02;
    if (rec.weather === "heat") bright *= 1.03;
    return { brightness: clamp(bright, 0.7, 1.04),
      saturation: clamp(1 - night * 0.14, 0.82, 1.05), contrast: 1,
      sepia: dawn || dusk ? 0.1 : 0, hue: -night * 4,
      tint: night > 0.3 ? [72, 88, 128] : [255, 205, 150],
      tintAlpha: night * 0.1,
      directional: { intensity: night > 0.5 ? 0.08 :
          dawn || dusk ? 0.22 : 0,
        color: [255, 228, 178], side: 1 },
      lamp: { intensity: night * 0.55, color: [255, 196, 128], side: -1 },
      rim: { intensity: dawn || dusk || night > 0.3 ? 0.16 : 0,
        color: [255, 240, 210], side: 1 },
      shadow: { color: [48, 36, 34], opacity: 0.92 - night * 0.25 },
      luminance: clamp(bright * 0.94, 0, 1.1), night: night,
      phase: night > 0.5 ? "night" : dawn ? "dawn" : dusk ? "evening" : "day" };
  }
  function makeLight() {
    return {
      brightness: 1, saturation: 1, contrast: 1, sepia: 0, hue: 0,
      tint: [255, 205, 150], tintAlpha: 0,
      directional: { intensity: 0, color: [255, 228, 178], side: 1 },
      lamp: { intensity: 0, color: [255, 196, 128], side: -1 },
      rim: { intensity: 0, color: [255, 240, 210], side: 1 },
      shadow: { color: [48, 36, 34], opacity: 0.9 },
      luminance: 1, night: 0, phase: "day"
    };
  }
  function copyColor(dst, src, fallback) {
    var c = Array.isArray(src) ? src : fallback;
    dst[0] = num(c[0], fallback[0]);
    dst[1] = num(c[1], fallback[1]);
    dst[2] = num(c[2], fallback[2]);
  }
  function normalizeLight(src, out) {
    out.brightness = clamp(num(src.brightness, 1), 0.7, 1.08);
    out.saturation = clamp(num(src.saturation, 1), 0.82, 1.12);
    out.contrast = clamp(num(src.contrast, 1), 0.96, 1.06);
    out.sepia = clamp(num(src.sepia, 0), 0, 0.18);
    out.hue = clamp(num(src.hue, 0), -6, 6);
    copyColor(out.tint, src.dogTint || src.tint, [255, 205, 150]);
    out.tintAlpha = clamp(num(
      src.dogTintA != null ? src.dogTintA : src.tintAlpha, 0), 0, 0.16);
    if (out.brightness >= 0.98 && out.saturation >= 0.98 &&
        out.saturation <= 1.02 && out.sepia <= 0.02 &&
        out.tintAlpha <= 0.02 && Math.abs(out.hue) <= 1 &&
        Math.abs(out.contrast - 1) <= 0.02) {
      out.brightness = 1;
      out.saturation = 1;
      out.contrast = 1;
      out.sepia = 0;
      out.hue = 0;
      out.tintAlpha = 0;
    }
    var dir = src.directional && typeof src.directional === "object"
      ? src.directional : {};
    out.directional.intensity = clamp(num(dir.intensity, 0), 0, 0.65);
    copyColor(out.directional.color, dir.color, [255, 228, 178]);
    out.directional.side = dir.side < 0 ? -1 : 1;
    var lamp = src.lampLight && typeof src.lampLight === "object"
      ? src.lampLight
      : src.lamp && typeof src.lamp === "object" ? src.lamp : null;
    out.lamp.intensity = clamp(lamp ? num(lamp.intensity, 0)
      : num(src.lamp, 0), 0, 0.8);
    copyColor(out.lamp.color, lamp ? lamp.color : null, [255, 196, 128]);
    out.lamp.side = lamp && lamp.side > 0 ? 1 : -1;
    var rim = src.rim && typeof src.rim === "object" ? src.rim : {};
    out.rim.intensity = clamp(num(rim.intensity, 0), 0, 0.5);
    copyColor(out.rim.color, rim.color, [255, 240, 210]);
    out.rim.side = rim.side < 0 ? -1 : 1;
    var shadow = src.shadow && typeof src.shadow === "object" ? src.shadow : {};
    copyColor(out.shadow.color, shadow.color, [48, 36, 34]);
    out.shadow.opacity = clamp(num(shadow.opacity, 0.9), 0, 1);
    out.luminance = num(src.luminance, out.brightness);
    out.night = clamp(num(src.night, 0), 0, 1);
    out.phase = typeof src.phase === "string" ? src.phase : "day";
    return out;
  }
  function mixColorInto(dst, src, t) {
    dst[0] += (src[0] - dst[0]) * t;
    dst[1] += (src[1] - dst[1]) * t;
    dst[2] += (src[2] - dst[2]) * t;
  }
  function mixLightInto(cur, target, t) {
    cur.brightness += (target.brightness - cur.brightness) * t;
    cur.saturation += (target.saturation - cur.saturation) * t;
    cur.contrast += (target.contrast - cur.contrast) * t;
    cur.sepia += (target.sepia - cur.sepia) * t;
    cur.hue += (target.hue - cur.hue) * t;
    cur.tintAlpha += (target.tintAlpha - cur.tintAlpha) * t;
    cur.luminance += (target.luminance - cur.luminance) * t;
    cur.night += (target.night - cur.night) * t;
    mixColorInto(cur.tint, target.tint, t);
    cur.directional.intensity +=
      (target.directional.intensity - cur.directional.intensity) * t;
    mixColorInto(cur.directional.color, target.directional.color, t);
    cur.directional.side = target.directional.side;
    cur.lamp.intensity += (target.lamp.intensity - cur.lamp.intensity) * t;
    mixColorInto(cur.lamp.color, target.lamp.color, t);
    cur.lamp.side = target.lamp.side;
    cur.rim.intensity += (target.rim.intensity - cur.rim.intensity) * t;
    mixColorInto(cur.rim.color, target.rim.color, t);
    cur.rim.side = target.rim.side;
    mixColorInto(cur.shadow.color, target.shadow.color, t);
    cur.shadow.opacity += (target.shadow.opacity - cur.shadow.opacity) * t;
    cur.phase = target.phase;
  }
  function updateLighting(rec, dt) {
    var target = null;
    if (typeof BM.lightingState === "function") {
      try { target = BM.lightingState(); } catch (e) { target = null; }
    }
    if (!target || typeof target.brightness !== "number") {
      target = fallbackLighting(rec);
    }
    if (!rec.lightScratch) rec.lightScratch = makeLight();
    normalizeLight(target, rec.lightScratch);
    rec.lightTarget = rec.lightScratch;
    if (!rec.lightCur) {
      rec.lightCur = makeLight();
      mixLightInto(rec.lightCur, rec.lightScratch, 1);
    } else {
      mixLightInto(rec.lightCur, rec.lightScratch, 1 - Math.exp(-dt / 0.8));
    }
    applyLighting(rec);
  }
  function q100(v) { return Math.round(v * 100); }
  function applyLighting(rec) {
    var L = rec.lightCur;
    if (!L) return;
    var coat = rec.coatFilter ||
      { brightness: 1, saturate: 1, sepia: 0, contrast: 1 };
    var f = rec.visualFacing || rec.facing;
    var bucket = [
      q100(L.brightness), q100(L.saturation), q100(L.contrast),
      q100(L.sepia), Math.round(L.hue * 2), q100(L.tintAlpha),
      Math.round(L.tint[0]), Math.round(L.tint[1]), Math.round(L.tint[2]),
      q100(L.directional.intensity),
      Math.round(L.directional.color[0]), Math.round(L.directional.color[1]),
      Math.round(L.directional.color[2]),
      q100(L.lamp.intensity),
      Math.round(L.lamp.color[0]), Math.round(L.lamp.color[1]),
      Math.round(L.lamp.color[2]),
      q100(L.rim.intensity),
      Math.round(L.rim.color[0]), Math.round(L.rim.color[1]),
      Math.round(L.rim.color[2]),
      Math.round(L.shadow.color[0]), Math.round(L.shadow.color[1]),
      Math.round(L.shadow.color[2]), q100(L.shadow.opacity),
      q100(coat.brightness), q100(coat.saturate), q100(coat.sepia),
      q100(coat.contrast), f,
      q100(rec.dirt), q100(rec.tangles), q100(rec.wet)
    ].join(",");
    if (bucket === rec.lightBucket && rec.lightStyle) return;
    rec.lightBucket = bucket;
    rec.lightBucketHash = hashText(2166136261, bucket);
    function filterStr(bMul, sMul, hueAdd) {
      var b = clamp(coat.brightness * L.brightness * bMul, 0.7, 1.08);
      var sat = clamp(coat.saturate * L.saturation * sMul, 0.82, 1.12);
      var sep = clamp(coat.sepia + L.sepia, 0, 0.18);
      var hue = clamp(L.hue + (hueAdd || 0), -6, 6);
      var con = clamp(coat.contrast * L.contrast, 0.96, 1.06);
      if (Math.abs(b - 1) < 0.015 && Math.abs(sat - 1) < 0.015 &&
          sep < 0.015 && Math.abs(hue) < 0.75 &&
          Math.abs(con - 1) < 0.015) {
        return "none";
      }
      return "brightness(" + r3(b) + ") saturate(" + r3(sat) +
        ") sepia(" + r3(sep) + ") hue-rotate(" + r3(hue) +
        "deg) contrast(" + r3(con) + ")";
    }
    var itemB = clamp(0.45 + L.brightness * 0.55, 0.78, 1.04);
    var itemS = clamp(L.saturation, 0.85, 1.08);
    var itemHue = clamp(L.hue * 0.5, -3, 3);
    var fxB = clamp(0.82 + L.brightness * 0.18, 0.92, 1.05);
    var fxS = clamp(L.saturation * 1.02, 0.9, 1.12);
    var overlayFade = Math.max(
      clamp((0.985 - L.brightness) / 0.14, 0, 1),
      clamp((L.sepia + L.tintAlpha) / 0.1, 0, 1),
      clamp((0.985 - L.saturation) / 0.1, 0, 1));
    rec.lightStyle = {
      filter: filterStr(1, 1, 0),
      itemFilter: Math.abs(itemB - 1) < 0.03 && Math.abs(itemS - 1) < 0.03 &&
          Math.abs(itemHue) < 0.75 ? "none"
        : "brightness(" + r3(itemB) + ") saturate(" + r3(itemS) +
          ") hue-rotate(" + r3(itemHue) + "deg)",
      fxFilter: Math.abs(fxB - 1) < 0.07 && Math.abs(fxS - 1) < 0.05 ? "none"
        : "brightness(" + r3(fxB) + ") saturate(" + r3(fxS) + ")",
      tint: [Math.round(L.tint[0]), Math.round(L.tint[1]),
        Math.round(L.tint[2])],
      tintAlpha: q100(clamp(L.tintAlpha, 0, 0.16) * overlayFade) / 100,
      dirColor: [Math.round(L.directional.color[0]),
        Math.round(L.directional.color[1]),
        Math.round(L.directional.color[2])],
      dirAlpha: q100(clamp(L.directional.intensity * 0.28, 0, 0.18) *
        overlayFade) / 100,
      lampColor: [Math.round(L.lamp.color[0]), Math.round(L.lamp.color[1]),
        Math.round(L.lamp.color[2])],
      lampAlpha: q100(clamp(L.lamp.intensity * 0.26, 0, 0.2) *
        overlayFade) / 100,
      rimColor: [Math.round(L.rim.color[0]), Math.round(L.rim.color[1]),
        Math.round(L.rim.color[2])],
      rimAlpha: q100(clamp(L.rim.intensity * 0.35, 0, 0.18) *
        overlayFade) / 100,
      lampRimAlpha: q100(clamp(L.lamp.intensity * 0.28, 0, 0.2) *
        overlayFade) / 100,
      shadowColor: [Math.round(L.shadow.color[0]),
        Math.round(L.shadow.color[1]), Math.round(L.shadow.color[2])],
      shadowOpacity: q100(L.shadow.opacity) / 100,
      brightness: q100(clamp(L.brightness, 0.7, 1.08)) / 100,
      grimeAlpha: q100(clamp(rec.dirt * 0.35 + rec.tangles * 0.1, 0, 0.4)) / 100,
      wetAlpha: q100(clamp(rec.wet * 0.6, 0, 0.6)) / 100,
      facing: f
    };
    rec.shadowOpacity = rec.lightStyle.shadowOpacity;
    rec.forceDraw = true;
  }

  function planBusy(rec) {
    var plan = rec.plan;
    if (!plan || !plan.hold) return false;
    if (rec.time - plan.startedAt > plan.estimate + 3) return false;
    return true;
  }
  function busyKey(rec) {
    return planBusy(rec) ? rec.plan.key : null;
  }
  function animationBusy(rec) {
    return !!(busyKey(rec) || rec.queued || rec.pendingSwitch);
  }
  function stepDuration(step) {
    if (step.durLimit != null) return step.durLimit;
    if (step.clip.loop === "once") return step.clip.dur / 1000;
    return step.inPlan ? 2.4 : Infinity;
  }
  var TAG_AFFINITY = {
    sleepy: ["energy", -1, 1], tired: ["energy", -1, 0.9],
    calm: ["arousal", -1, 0.8], steady: ["arousal", -1, 0.7],
    gentle: ["arousal", -1, 0.6], slow: ["arousal", -1, 0.6],
    playful: ["arousal", 1, 1], bouncy: ["arousal", 1, 1],
    energetic: ["energy", 1, 0.9], excited: ["arousal", 1, 0.9],
    lively: ["energy", 1, 0.8], curious: ["curiosity", 1, 0.8],
    cautious: ["trust", -1, 0.9], shy: ["trust", -1, 0.8],
    wary: ["anxiety", 1, 0.8], nervous: ["anxiety", 1, 0.8],
    confident: ["trust", 1, 0.8], bold: ["trust", 1, 0.8],
    hungry: ["hunger", 1, 0.8], comfortable: ["comfort", 1, 0.7],
    bored: ["boredom", 1, 0.7], wet: ["wet", 1, 0.9],
    dirty: ["dirt", 1, 0.9], muddy: ["dirt", 1, 0.9],
    night: ["night", 1, 0.9], morning: ["night", -1, 0.6],
    relaxed: ["arousal", -1, 0.7], alert: ["arousal", 1, 0.6]
  };
  function contextOf(rec) {
    var ctx = rec.contextState || {};
    var hour = typeof ctx.hour === "number" ? ctx.hour : 12;
    return {
      energy: clamp(num(ctx.energy, 0.65), 0, 1),
      arousal: clamp(num(rec.arousal, 0.4), 0, 1),
      trust: clamp(num(ctx.trust, 0.45), 0, 1),
      anxiety: clamp(num(ctx.anxiety, 0.25), 0, 1),
      hunger: clamp(num(ctx.hunger, 0.4), 0, 1),
      comfort: clamp(num(ctx.comfort, 0.6), 0, 1),
      curiosity: clamp(num(ctx.curiosity, 0.5), 0, 1),
      boredom: clamp(num(ctx.boredom, 0.4), 0, 1),
      fatigue: clamp(num(ctx.fatigue, 0), 0, 1),
      wet: clamp(num(rec.wet, 0), 0, 1),
      dirt: clamp(num(rec.dirt, 0), 0, 1),
      tangles: clamp(num(rec.tangles, 0), 0, 1),
      hour: hour,
      night: hour < 6 || hour >= 20 ? 1 : 0,
      weather: rec.weather || "clear",
      stage: rec.stageName,
      expression: rec.expression,
      intent: rec.intent,
      carrying: !!(rec.plan && rec.plan.item) || rec.items.some(
        function (it) { return it.mode === "attach"; })
    };
  }
  function tagScore(clip, ctx) {
    var score = 0;
    for (var i = 0; i < clip.tags.length; i++) {
      var tag = clip.tags[i];
      var aff = TAG_AFFINITY[tag];
      if (aff) score += aff[1] * (ctx[aff[0]] - 0.5) * 2 * aff[2];
      if (ctx.stage === "puppy" &&
          (tag === "bouncy" || tag === "playful" || tag === "lively")) {
        score += 0.35;
      }
      if (ctx.stage === "adult" &&
          (tag === "steady" || tag === "calm" || tag === "gentle")) {
        score += 0.35;
      }
      if (tag === ctx.expression || tag === ctx.intent ||
          tag === ctx.weather || tag === ctx.stage) score += 0.4;
    }
    return score;
  }
  function conditionsOk(clip, ctx) {
    var cond = clip.conditions || clip.prefer;
    if (!cond) return true;
    if (typeof cond.stage === "string" && cond.stage !== ctx.stage &&
        clip.conditions) return false;
    if (Array.isArray(cond.stages) && cond.stages.length &&
        cond.stages.indexOf(ctx.stage) < 0) return false;
    if (Array.isArray(cond.weather) && cond.weather.length &&
        cond.weather.indexOf(ctx.weather) < 0) return false;
    if (Array.isArray(cond.hours) && cond.hours.length >= 2) {
      var lo = num(cond.hours[0], 0);
      var hi = num(cond.hours[1], 24);
      var inside = lo <= hi ? ctx.hour >= lo && ctx.hour < hi
        : ctx.hour >= lo || ctx.hour < hi;
      if (!inside) return false;
    }
    if (typeof cond.itemInMouth === "boolean" &&
        cond.itemInMouth !== ctx.carrying) return false;
    for (var key in cond) {
      var match = /^(min|max)([A-Z][A-Za-z]*)$/.exec(key);
      if (!match) continue;
      var field = match[2].charAt(0).toLowerCase() + match[2].slice(1);
      if (typeof ctx[field] !== "number") continue;
      if (match[1] === "min" && ctx[field] < cond[key]) return false;
      if (match[1] === "max" && ctx[field] > cond[key]) return false;
    }
    return true;
  }
  function historyPenalty(rec, clip) {
    var history = rec.history || [];
    var penalty = 0;
    var letter = variantLetter(clip);
    for (var i = 0; i < history.length; i++) {
      var item = history[i];
      var age = Math.max(0, rec.time - item.at);
      var decay = Math.exp(-age / 40);
      if (item.id === clip.name) penalty += 1.0 * decay;
      else if (item.logical === logicalOf(clip.name)) penalty += 0.25 * decay;
      if (letter && item.variant === letter) penalty += 0.45 * decay;
      if (item.anchor === clipExitAnchor(clip)) penalty += 0.12 * decay;
    }
    return Math.min(penalty, 1.6);
  }
  function recordHistory(rec, clip) {
    if (!rec.history) rec.history = [];
    rec.history.push({ id: clip.name, logical: logicalOf(clip.name),
      variant: variantLetter(clip), anchor: clipExitAnchor(clip),
      at: rec.time });
    if (rec.history.length > 48) {
      rec.history.splice(0, rec.history.length - 48);
    }
    rec.lastVariant = variantLetter(clip);
    rec.lastLogical = logicalOf(clip.name);
  }
  function densityBonus(rec, clip, resident) {
    if (!resident) return 0;
    var bonus = Math.min(1.6, Math.max(0, clip.fps - 6) * 0.14);
    if (rec.quality >= 2) bonus *= 0.25;
    else if (rec.quality === 1) bonus *= 0.6;
    return bonus;
  }
  function candidateScore(rec, clip, ctx) {
    var resident = clipResident(rec, clip);
    var stageWeight = clip.weightByStage &&
        typeof clip.weightByStage[ctx.stage] === "number"
      ? clip.weightByStage[ctx.stage] : clip.weight;
    var score = Math.log(clamp(stageWeight, 0.05, 20));
    if (clip.prefer && clip.prefer.stage === ctx.stage) score += 0.25;
    score += resident ? 0.35 : -2.2;
    score += densityBonus(rec, clip, resident);
    score += tagScore(clip, ctx) * 0.9;
    score -= historyPenalty(rec, clip) * 1.1;
    var letter = variantLetter(clip);
    if (letter && rec.lastVariant === letter) score -= 1.1;
    score -= Math.abs((clip.root[0] || 0) - Math.abs(rec.rootVel || 0)) * 1.5;
    return score;
  }
  function weightedPick(scored) {
    var total = 0;
    var weights = scored.map(function (entry) {
      var w = Math.exp(clamp(entry.score, -8, 8));
      total += w;
      return w;
    });
    var roll = graphRandom() * total;
    for (var i = 0; i < scored.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return scored[i].clip;
    }
    return scored[scored.length - 1].clip;
  }
  function chooseClip(rec, name, opts) {
    opts = opts || {};
    var exact = manifest.clips[name];
    if (exact && (variantLetter(exact) || opts.exact) &&
        clipUsable(rec, exact)) {
      return name;
    }
    var baseName = resolveClipName(rec, name);
    var logical = logicalOf(baseName);
    var candidates = [];
    if (manifest.clips[baseName]) candidates.push(manifest.clips[baseName]);
    var variants = logicalVariants[logical] || [];
    for (var i = 0; i < variants.length; i++) {
      if (manifest.clips[variants[i]]) candidates.push(manifest.clips[variants[i]]);
    }
    candidates = candidates.filter(function (clip) {
      return clipUsable(rec, clip);
    });
    if (!candidates.length) return baseName;
    if (typeof opts.variant === "string") {
      var wanted = candidates.filter(function (clip) {
        return variantLetter(clip) === opts.variant;
      });
      if (wanted.length) candidates = wanted;
    }
    var ctx = contextOf(rec);
    var fitting = candidates.filter(function (clip) {
      return conditionsOk(clip, ctx);
    });
    if (fitting.length) candidates = fitting;
    if (!opts.allowLoad && candidates.length > 1) {
      var bestTier = 0;
      candidates.forEach(function (clip) {
        bestTier = Math.max(bestTier, clipLoadTier(rec, clip));
      });
      if (bestTier > 0) {
        var tiered = candidates.filter(function (clip) {
          return clipLoadTier(rec, clip) >= bestTier;
        });
        if (tiered.length < candidates.length) {
          predictVariantSheets(rec, logical);
        }
        candidates = tiered;
      }
    }
    if (candidates.length === 1) return candidates[0].name;
    var scored = candidates.map(function (clip) {
      return { clip: clip, score: candidateScore(rec, clip, ctx) };
    });
    return weightedPick(scored).name;
  }
  function edgeCost(rec, edge, ctx) {
    var clip = manifest.clips[edge.clip];
    if (!clip) return Infinity;
    var cost = clip.dur + 140;
    cost += poseDistance(poseForAnchor(edge.from),
      poseForAnchor(edge.to)) * 55;
    var keys = clipSheetKeys(rec, clip);
    for (var i = 0; i < keys.length; i++) {
      if (!sheetReady(keys[i])) cost += 420;
    }
    cost += historyPenalty(rec, clip) * 650;
    cost += Math.abs((clip.root[0] || 0) -
      Math.abs(rec.rootVel || 0)) * 900;
    if (rec.turn) cost += 200;
    cost -= densityBonus(rec, clip, clipResident(rec, clip)) * 160;
    cost -= tagScore(clip, ctx) * 120;
    cost -= Math.log(edge.weight) * 180;
    if (edge.clip !== clip.name) cost -= Math.log(clip.weight) * 90;
    var letter = variantLetter(clip);
    if (letter && rec.lastVariant === letter) cost += 260;
    return Math.max(40, cost);
  }
  function dijkstraRoute(rec, from, to, ctx, jitter) {
    var dist = {};
    var prev = {};
    var seen = {};
    dist[from] = 0;
    while (true) {
      var cur = null;
      var best = Infinity;
      for (var node in dist) {
        if (!seen[node] && dist[node] < best) {
          best = dist[node];
          cur = node;
        }
      }
      if (cur === null || cur === to) break;
      seen[cur] = true;
      var edges = transitAdj[cur] || [];
      for (var i = 0; i < edges.length; i++) {
        var edge = edges[i];
        if (variantLetter(manifest.clips[edge.clip]) &&
            clipLoadTier(rec, manifest.clips[edge.clip]) === 0) continue;
        if (!conditionsOk(manifest.clips[edge.clip], ctx)) continue;
        if (edge.conditions &&
            !conditionsOk({ conditions: edge.conditions, tags: [] }, ctx)) {
          continue;
        }
        var stepCost = edgeCost(rec, edge, ctx);
        if (jitter) stepCost *= 0.82 + graphRandom() * 0.4;
        var nd = best + stepCost;
        if (dist[edge.to] == null || nd < dist[edge.to]) {
          dist[edge.to] = nd;
          prev[edge.to] = { from: cur, edge: edge };
        }
      }
    }
    if (dist[to] == null) return null;
    var clips = [];
    var at = to;
    var guard = 0;
    while (at !== from && guard++ < 24) {
      if (!prev[at]) return null;
      clips.unshift(prev[at].edge.clip);
      at = prev[at].from;
    }
    return { clips: clips, cost: dist[to] };
  }
  function routeTo(rec, fromAnchor, targetClip) {
    var toAnchor = clipEntryAnchor(targetClip);
    if (!fromAnchor || fromAnchor === toAnchor) return [];
    var ctx = contextOf(rec);
    var optimal = dijkstraRoute(rec, fromAnchor, toAnchor, ctx, false);
    if (!optimal) return null;
    var options = [optimal];
    var seenPaths = {};
    seenPaths[optimal.clips.join("|")] = true;
    for (var i = 0; i < 6; i++) {
      var alt = dijkstraRoute(rec, fromAnchor, toAnchor, ctx, true);
      if (!alt) continue;
      var key = alt.clips.join("|");
      if (seenPaths[key]) continue;
      seenPaths[key] = true;
      var trueCost = 0;
      var node = fromAnchor;
      for (var j = 0; j < alt.clips.length; j++) {
        var edges = transitAdj[node] || [];
        var found = null;
        for (var e = 0; e < edges.length; e++) {
          if (edges[e].clip === alt.clips[j]) { found = edges[e]; break; }
        }
        if (!found) { trueCost = Infinity; break; }
        trueCost += edgeCost(rec, found, ctx);
        node = found.to;
      }
      if (isFinite(trueCost)) options.push({ clips: alt.clips, cost: trueCost });
    }
    var near = options.filter(function (option) {
      return option.cost <= optimal.cost * 1.15 + 1;
    });
    var chosen = optimal;
    if (near.length > 1) {
      var total = 0;
      var weights = near.map(function (option) {
        var w = Math.exp(-(option.cost - optimal.cost) /
          Math.max(120, optimal.cost * 0.08));
        total += w;
        return w;
      });
      var roll = graphRandom() * total;
      for (var k = 0; k < near.length; k++) {
        roll -= weights[k];
        if (roll <= 0) { chosen = near[k]; break; }
      }
    }
    rec.lastRoute = { from: fromAnchor, to: toAnchor,
      clips: chosen.clips.slice(), cost: Math.round(chosen.cost),
      optimalCost: Math.round(optimal.cost), options: near.length };
    return chosen.clips;
  }
  function makeStep(rec, name, opts, bridge) {
    var resolved = chooseClip(rec, name, opts);
    var clip = manifest.clips[resolved];
    var durLimit = typeof opts.durationMs === "number" ? opts.durationMs / 1000
      : typeof opts.dur === "number" ? opts.dur / 1000 : null;
    return {
      name: resolved, requested: name, logical: logicalOf(resolved),
      clip: clip, bridge: !!bridge,
      targetX: typeof opts.targetX === "number"
        ? clampRoot(rec, opts.targetX) : null,
      facing: typeof opts.facing === "number" && opts.facing !== 0
        ? (opts.facing < 0 ? -1 : 1) : null,
      cues: Array.isArray(opts.cues) ? opts.cues : null,
      item: opts.item || null, durLimit: durLimit,
      scale: clamp(num(opts.durationScale, num(opts.scale, 1)), 0.25, 4),
      inPlan: false
    };
  }
  function buildPlan(rec, name, opts) {
    var steps = [];
    var pose = rec.pose || "stand";
    var anchor = rec.anchor && poseForAnchor(rec.anchor) === pose
      ? rec.anchor : anchorForPose(pose);
    function pushWithBridges(stepName, stepOpts) {
      var probe = makeStep(rec, stepName, stepOpts, false);
      var path = routeTo(rec, anchor, probe.clip);
      if (!path) path = bridgePath(pose, probe.clip.entry);
      if (path) {
        for (var i = 0; i < path.length; i++) {
          var b = makeStep(rec, path[i], {}, true);
          steps.push(b);
          pose = b.clip.exit;
          anchor = clipExitAnchor(b.clip);
        }
      }
      steps.push(probe);
      pose = probe.clip.exit;
      anchor = clipExitAnchor(probe.clip);
    }
    if (SEQUENCES[name] && !manifest.clips[name]) {
      var seqOpts = {};
      for (var k in opts) seqOpts[k] = opts[k];
      seqOpts.fromX = rec.rootX;
      seqOpts.facing = typeof opts.facing === "number" && opts.facing !== 0
        ? (opts.facing < 0 ? -1 : 1) : rec.facing;
      var raw = SEQUENCES[name](seqOpts);
      for (var s = 0; s < raw.length; s++) {
        pushWithBridges(raw[s].clip, {
          targetX: raw[s].targetX, facing: raw[s].facing,
          cues: raw[s].cues, dur: raw[s].dur,
          item: opts.item || null
        });
      }
    } else {
      pushWithBridges(name, opts);
    }
    for (var j = 0; j < steps.length; j++) {
      steps[j].inPlan = steps.length > 1;
      preloadClipSheets(rec, steps[j].clip);
    }
    var estimate = 0;
    for (var e = 0; e < steps.length; e++) {
      var d = stepDuration(steps[e]);
      estimate += isFinite(d) ? d : 3.5;
    }
    return {
      id: 100000 + (++rec.playSeq), name: name, steps: steps, i: -1,
      key: opts.key || name, perf: opts.perf || null,
      hold: !!opts.action, action: !!opts.action,
      urgent: !!opts.urgent, startedAt: rec.time, estimate: estimate,
      onDone: typeof opts.onDone === "function" ? opts.onDone : null,
      item: opts.item || null, route: opts.route || null,
      finalPose: pose
    };
  }
  function startPlan(rec, plan) {
    if (plan.perf && typeof plan.perf.id === "number") {
      rec.currentPerfId = plan.perf.id;
    }
    if (plan.action) clearPriorProps(rec);
    var cueList = [];
    for (var i = 0; i < plan.steps.length; i++) {
      cueList = cueList.concat(plan.steps[i].clip.cues || []);
      if (plan.steps[i].cues) cueList = cueList.concat(plan.steps[i].cues);
    }
    clearCueNames(rec, cueList);
    if (plan.item && has(ITEMS, plan.item)) {
      var named = {};
      named[plan.item] = true;
      clearNamed(rec, named, {});
    }
    rec.plan = plan;
    rec.idleBusy = false;
    nextStep(rec);
    return true;
  }
  function nextStep(rec) {
    var plan = rec.plan;
    if (!plan) return;
    plan.i++;
    if (plan.i >= plan.steps.length) {
      finishPlan(rec);
      return;
    }
    var step = plan.steps[plan.i];
    var clip = step.clip;
    if (step.facing) setFacing(rec, step.facing);
    if (step.targetX != null && Math.abs(step.targetX - rec.rootX) > 0.02 &&
        clip.pattern !== "back") {
      setFacing(rec, step.targetX > rec.rootX ? 1 : -1);
    }
    var fromPose = rec.pose;
    rec.play = {
      id: plan.id, name: step.name, logical: step.logical, clip: clip,
      step: step, lastSwitchAt: -10,
      t: 0, frame: 0, frameT: 0, dir: 1, loops: 0,
      targetX: step.targetX, durLimit: step.durLimit,
      scale: step.scale, item: step.item || plan.item,
      arrived: false, finished: false, startX: rec.rootX,
      circleCenter: clampRoot(rec, rec.rootX),
      cueDone: {}, cueRep: {}
    };
    rec.pose = clip.exit;
    rec.anchor = clipExitAnchor(clip);
    recordHistory(rec, clip);
    rec.gait = clip.gait || (clip.pattern === "forward" ? "walk" : "idle");
    if (clip.face) {
      setFace(rec, clip.face, clip.loop === "loop" ? 2.4 : 1.4);
    }
    enterFrame(rec, rec.play,
      blendMs(fromPose, clip.entry, plan.urgent && plan.i === 0));
    fireCues(rec, 0);
    if (step.cues) {
      for (var i = 0; i < step.cues.length; i++) fireCue(rec, step.cues[i]);
    }
    var next = plan.steps[plan.i + 1];
    if (next) preloadClipSheets(rec, next.clip);
  }
  function finishPlan(rec) {
    var plan = rec.plan;
    if (!plan) return;
    rec.plan = null;
    rec.play = null;
    if (plan.action) {
      cleanupSession(rec, plan.id);
      fireAnimationDone(rec, plan.perf, plan.name);
    }
    if (plan.onDone) plan.onDone();
    if (rec.pendingSwitch) {
      var pend = rec.pendingSwitch;
      rec.pendingSwitch = null;
      startPlan(rec, buildPlan(rec, pend.name, pend.opts));
    } else if (rec.queued) {
      var q = rec.queued;
      rec.queued = null;
      startPlan(rec, buildPlan(rec, q.name, q.opts));
    } else {
      settle(rec, plan.name);
    }
  }
  function settle(rec, finishedName) {
    if (rec.plan) return;
    rec.idleBusy = false;
    rec.idleTimer = 3.5 + Math.random() * 3.5;
    var base = rec.baseClip;
    var repeatable = ["eatFood", "drink", "sniffGround", "groomSelf"];
    var baseClip = manifest.clips[resolveClipName(rec, base)];
    if (finishedName && finishedName === base && baseClip &&
        baseClip.loop === "once" && repeatable.indexOf(base) < 0) {
      base = rec.posture === "lie" || rec.posture === "roll" ? "idleLie" :
        rec.posture === "sit" || rec.posture === "beg" ? "idleSit" : "idleStand";
    }
    startPlan(rec, buildPlan(rec, base, {}));
  }
  function currentPoseEstimate(rec) {
    var play = rec.play;
    if (!play) return rec.pose;
    var total = play.clip.dur / 1000;
    if (play.clip.loop === "once" && total > 0 && play.t / total < 0.45) {
      return play.clip.entry;
    }
    return play.clip.exit;
  }
  function exitReady(rec, urgent) {
    var play = rec.play;
    if (!play) return true;
    if (urgent) return play.frameT >= 0;
    var clip = play.clip;
    if (clip.gait || clip.pattern === "forward" || clip.pattern === "back" ||
        clip.pattern === "side" || clip.pattern === "circle") {
      var phase = rec.stridePhase % 1;
      return phase < 0.12 || phase > 0.88 || play.arrived;
    }
    if (/jump|bound|pronk|pounce|spin/.test(play.name)) {
      return play.t >= clip.dur / 1000 * 0.8;
    }
    var sync = syncAt(play.name, play.frame);
    if (sync && sync.switch.indexOf("exit") >= 0 &&
        clip.loop !== "once") return true;
    if (clip.interruptible) return true;
    if (clip.safeExit && clip.loop === "once") {
      var frac = play.t / Math.max(0.01, clip.dur / 1000);
      for (var i = 0; i < clip.safeExit.length; i++) {
        if (frac >= clip.safeExit[i]) return true;
      }
      return false;
    }
    return play.t >= clip.dur / 1000 - 0.05;
  }
  function preloadPlanSheets(rec, name, opts) {
    try { buildPlan(rec, name, opts || {}); } catch (e) { }
  }
  function requestClip(rec, name, opts) {
    opts = opts || {};
    if (!clipExists(name)) name = "idleStand";
    var key = opts.key || name;
    var cur = busyKey(rec);
    if (cur && opts.action) {
      if (cur === key) {
        if (!rec.queued) {
          rec.queued = { name: name, opts: opts, key: key };
          preloadPlanSheets(rec, name, opts);
        }
        return "queued";
      }
      var elapsed = rec.time - rec.plan.startedAt;
      var travel = rec.play && rec.play.targetX != null;
      if (!opts.immediate && !rec.pendingSwitch &&
          (elapsed < 0.55 || travel || !exitReady(rec, !!opts.urgent))) {
        rec.pendingSwitch = { name: name, opts: opts, key: key,
          deadline: rec.time + (opts.urgent ? 0.45 : 1.1) };
        preloadPlanSheets(rec, name, opts);
        return "queued";
      }
    }
    rec.queued = null;
    rec.pendingSwitch = null;
    rec.pose = currentPoseEstimate(rec);
    startPlan(rec, buildPlan(rec, name, opts));
    return name;
  }
  function fireCue(rec, c) {
    if (!c || typeof c.name !== "string") return;
    var opts = {};
    var src = c.opts && typeof c.opts === "object" ? c.opts : {};
    for (var k in src) opts[k] = src[k];
    delete opts.repeat;
    var name = c.name;
    if (opts.useOptionItem && rec.play && rec.play.item &&
        has(ITEMS, rec.play.item)) {
      name = rec.play.item;
    }
    delete opts.useOptionItem;
    if (c.kind === "item") spawnItemOn(rec, name, opts);
    else spawnEffectOn(rec, name, opts);
  }
  function fireCues(rec, upto) {
    var play = rec.play;
    if (!play) return;
    var cues = play.clip.cues || [];
    for (var i = 0; i < cues.length; i++) {
      var at = num(cues[i].at, 0) / 1000;
      if (cues[i].repeat) {
        var cycle = Math.max(0.4, play.clip.dur / 1000);
        var n = Math.floor(Math.max(0, upto - at) / cycle);
        if (upto >= at && play.cueRep[i] !== n) {
          play.cueRep[i] = n;
          fireCue(rec, cues[i]);
        }
      } else if (upto >= at && !play.cueDone[i]) {
        play.cueDone[i] = true;
        fireCue(rec, cues[i]);
      }
    }
  }
  function setFacing(rec, facing, fast) {
    if (rec.facing === facing && !rec.turn) return;
    if (rec.turn && rec.turn.to === facing) return;
    var useClip = !fast && rec.pose === "stand" && manifest.clips.turn &&
      clipUsable(rec, manifest.clips.turn) && !planBusy(rec) &&
      Math.abs(rec.rootVel) < 0.03;
    rec.turn = { from: rec.visualFacing, to: facing, t: 0,
      dur: reducedMotion() ? 0.14 : fast ? 0.2 : 0.34,
      flipped: false, clip: useClip };
    rec.facing = facing;
    if (useClip && rec.play && logicalOf(rec.play.name) === "idleStand") {
      var plan = buildPlan(rec, "turn", {});
      plan.onDone = function () {
        if (!rec.plan) settle(rec, "turn");
      };
      rec.plan = plan;
      nextStep(rec);
    }
    sendRoot(rec, true);
  }
  function updateTurn(rec, dt) {
    if (!rec.turn) { rec.turnT = 0; return; }
    rec.turn.t += dt / rec.turn.dur;
    if (rec.turn.t >= 0.5 && !rec.turn.flipped) {
      rec.turn.flipped = true;
      rec.visualFacing = rec.turn.to;
    }
    if (rec.turn.t >= 1) {
      rec.visualFacing = rec.turn.to;
      rec.turn = null;
      rec.turnT = 0;
    } else {
      rec.turnT = rec.turn.t;
    }
  }
  function sendRoot(rec, force) {
    if (!rootHandler) return;
    var x = rec.rootX;
    if (!force && rec.lastRootSent === x &&
        rec.lastFacingSent === rec.facing && rec.lastGaitSent === rec.gait) return;
    rec.lastRootSent = x;
    rec.lastFacingSent = rec.facing;
    rec.lastGaitSent = rec.gait;
    try { rootHandler(x, rec.facing, rec.gait); } catch (e) { }
  }
  function advanceClip(rec, dt) {
    var play = rec.play;
    if (!play) return;
    var clip = play.clip;
    var eff = dt / play.scale * (reducedMotion() ? 0.68 : 1);
    play.t += eff;
    fireCues(rec, play.t);
    if (clip.face && clip.loop === "loop" &&
        rec.time > rec.faceUntil - 0.4) {
      setFace(rec, clip.face, 2.4);
    }
    if (clip.loop === "once" && play.durLimit == null &&
        play.t >= clip.dur / 1000) {
      nextStep(rec);
      return;
    }
    var gaitDriven = clip.gait && (clip.pattern === "forward" ||
      clip.pattern === "back" || clip.pattern === "side" ||
      clip.pattern === "circle" || play.targetX != null) &&
      Math.abs(rec.rootVel) > 0.012;
    if (gaitDriven) {
      var idx = Math.floor(rec.stridePhase * clip.frames.length) %
        clip.frames.length;
      if (idx < 0) idx += clip.frames.length;
      if (idx !== play.frame) {
        if (idx < play.frame) play.loops++;
        play.frameT = 0;
        if (!maybeSwitchVariant(rec, play, idx)) {
          play.frame = idx;
          enterFrame(rec, play, 30);
        }
      }
    } else {
      play.frameT += eff * 1000;
      var guard = 0;
      while (play.frameT >= clip.durations[play.frame] && guard++ < 24) {
        play.frameT -= clip.durations[play.frame];
        var next = play.frame + play.dir;
        if (next >= clip.frames.length || next < 0) {
          if (clip.loop === "once") { nextStep(rec); return; }
          if (clip.loop === "pingpong") {
            play.dir = -play.dir;
            next = play.frame + play.dir;
            play.loops++;
          } else {
            next = 0;
            play.loops++;
          }
        }
        next = clamp(next, 0, clip.frames.length - 1);
        if (!maybeSwitchVariant(rec, play, next)) {
          play.frame = next;
          enterFrame(rec, play);
        }
        if (!rec.play || rec.play !== play) return;
        clip = play.clip;
      }
    }
    if (play.durLimit != null && play.t >= play.durLimit) {
      nextStep(rec);
      return;
    }
    if (play.arrived && play.t > 0.25 &&
        (clip.pattern !== "none" || play.targetX != null)) {
      nextStep(rec);
    }
  }
  function updateRoot(rec, dt) {
    var play = rec.play;
    var clip = play ? play.clip : null;
    var pattern = clip ? clip.pattern : "none";
    var speed = clip && clip.root[0] ? Math.abs(clip.root[0]) : 0.1;
    if (play && rec.plan && !rec.plan.action && rec.hints &&
        rec.hintTarget && rec.hintTarget.pace != null &&
        rec.hints.pace > 0.02 && clip && clip.gait) {
      speed = 0.012 + rec.hints.pace * 0.15;
    }
    if (reducedMotion()) speed *= 0.55;
    var desired = 0;
    var bounds = [clampRoot(rec, 0), clampRoot(rec, 1)];
    rec.depthScale += (1 - rec.depthScale) * Math.min(1, dt * 5);
    rec.depthY += (0 - rec.depthY) * Math.min(1, dt * 5);
    if (pattern === "circle" && play) {
      var ct = play.t * 1.9;
      var center = clampRoot(rec, play.circleCenter);
      var amp = reducedMotion() ? 0.06 : 0.13;
      var circleX = center + Math.sin(ct) * amp;
      desired = clamp(amp * 1.9 * Math.cos(ct) +
        (circleX - rec.rootX) * 3, -0.3, 0.3);
      var depthTarget = 1 + Math.cos(ct) * 0.045;
      var depthYTarget = Math.cos(ct) * 1.2;
      var depthK = Math.min(1, dt * 6);
      rec.depthScale += (depthTarget - rec.depthScale) * depthK;
      rec.depthY += (depthYTarget - rec.depthY) * depthK;
      if (Math.abs(Math.cos(ct)) > 0.22 && Math.abs(desired) > 0.03) {
        setFacing(rec, Math.cos(ct) >= 0 ? 1 : -1, true);
      }
    } else if (play && play.targetX != null) {
      var dist = play.targetX - rec.rootX;
      if (Math.abs(dist) < 0.006) {
        play.arrived = true;
        desired = 0;
      } else {
        var dir = dist > 0 ? 1 : -1;
        if (pattern !== "back") setFacing(rec, dir, true);
        desired = dir * Math.min(speed, Math.max(0.02, Math.abs(dist) * 2.4));
      }
    } else if (pattern === "arcForward") {
      desired = rec.facing * speed;
    } else if (pattern === "forward") {
      desired = rec.facing * speed;
    } else if (pattern === "back") {
      desired = -rec.facing * speed;
    } else if (pattern === "side") {
      desired = rec.facing * speed;
    } else if (pattern === "decel") {
      desired = rec.rootVel * 0.2;
    }
    desired = clamp(desired, -0.4, 0.4);
    var accelMax = pattern === "decel" || pattern === "none" ? 0.9 : 0.42;
    if (rec.turn) desired *= 0.35;
    var wantAccel = clamp((desired - rec.rootVel) * 3.2, -accelMax, accelMax);
    var jerk = (pattern === "none" ? 5 : 2.6) * dt;
    rec.accel += clamp(wantAccel - rec.accel, -jerk, jerk);
    rec.rootVel = clamp(rec.rootVel + rec.accel * dt, -0.42, 0.42);
    if (Math.abs(desired - rec.rootVel) < 0.004) rec.rootVel = desired;
    if (Math.abs(rec.rootVel) < 0.0015 && desired === 0) rec.rootVel = 0;
    var maxStep = Math.min(0.014, 0.4 * dt + 0.0015);
    var step = clamp(rec.rootVel * dt, -maxStep, maxStep);
    if (play && play.targetX != null && pattern !== "circle" &&
        ((step > 0 && rec.rootX < play.targetX &&
          rec.rootX + step >= play.targetX) ||
         (step < 0 && rec.rootX > play.targetX &&
          rec.rootX + step <= play.targetX))) {
      step = play.targetX - rec.rootX;
      rec.rootVel = 0;
      play.arrived = true;
    }
    if (step > 0 && rec.rootX + step > bounds[1]) {
      step = Math.max(0, Math.min(step, bounds[1] - rec.rootX));
      if (play && play.targetX == null &&
          (pattern === "forward" || pattern === "arcForward" ||
           pattern === "side")) {
        if (rec.facing !== -1 && !rec.turn) {
          setFacing(rec, -1, true);
          spawnEffectOn(rec, "dust", { count: 3 });
        }
        rec.rootVel *= Math.pow(0.02, dt);
        rec.accel = 0;
      } else if (pattern === "back") {
        rec.rootVel = 0;
        rec.accel = 0;
      }
    } else if (step < 0 && rec.rootX + step < bounds[0]) {
      step = Math.min(0, Math.max(step, bounds[0] - rec.rootX));
      if (play && play.targetX == null &&
          (pattern === "forward" || pattern === "arcForward" ||
           pattern === "side")) {
        if (rec.facing !== 1 && !rec.turn) {
          setFacing(rec, 1, true);
          spawnEffectOn(rec, "dust", { count: 3 });
        }
        rec.rootVel *= Math.pow(0.02, dt);
        rec.accel = 0;
      } else if (pattern === "back") {
        rec.rootVel = 0;
        rec.accel = 0;
      }
    }
    if (dt > 0 && Math.abs(step) < Math.abs(rec.rootVel * dt)) {
      rec.rootVel = step / dt;
    }
    rec.rootX = clampRoot(rec, rec.rootX + step);
    if (clip && clip.stride) {
      rec.stridePhase += Math.abs(step) / clip.stride;
    }
    if (play && play.targetX != null &&
        Math.abs(play.targetX - rec.rootX) < 0.006) {
      play.arrived = true;
    }
    sendRoot(rec);
  }
  function computeTransform(rec) {
    var mountH = rec.unitH;
    var clip = rec.play ? rec.play.clip : null;
    var t = rec.time;
    var sleepy = rec.intent === "sleep" || rec.posture === "sleep";
    var swayAmp = clip ? Math.min(clip.sway, 0.6) : 0.3;
    var wagRate = 1.6 + rec.arousal * 5.2;
    var sway = reducedMotion() ? 0
      : Math.round(Math.sin(t * wagRate * 6.28) * swayAmp * 0.35 / 0.04) *
        0.04;
    var bob = clip && clip.bob && !reducedMotion()
      ? Math.abs(Math.sin(rec.stridePhase * 6.28)) * Math.min(clip.bob, 0.5)
      : 0;
    var tremble = rec.expression === "nervous" && !reducedMotion()
      ? Math.sin(t * 31) * 0.2 : 0;
    var lag = clamp(-rec.rootVel * 4, -1.2, 1.2);
    var arcY = 0;
    if (clip && clip.arc && rec.play) {
      var total = clip.dur / 1000;
      var frac = clip.loop === "once"
        ? clamp(rec.play.t / Math.max(0.01, total), 0, 1)
        : (rec.play.t / Math.max(0.01, total)) % 1;
      arcY = -clip.arc * Math.sin(frac * 3.1416) *
        (reducedMotion() ? 0.35 : 1);
    }
    rec.arcY = arcY - bob;
    var turnPinch = rec.turn
      ? 0.3 + 0.7 * Math.abs(1 - clamp(rec.turn.t, 0, 1) * 2) : 1;
    var view = rec.view;
    view.internalPx = rootHandler ? 0 : (rec.rootX - 0.5) * rec.unitW * 0.55;
    var uniform = rec.scaleBase * rec.bodyScale * rec.depthScale *
      rec.sheetScale * num(rec.corrScale, 1);
    view.scaleX = rec.visualFacing * uniform * turnPinch;
    view.scaleY = uniform;
    view.rot = sway + lag + tremble;
    rec.lastRot = view.rot;
    view.offsetX = rec.visualFacing * (rec.corrOffset || [0, 0])[0] *
      rec.layerW;
    view.ty = rec.arcY / 100 * mountH + rec.depthY +
      (rec.corrOffset || [0, 0])[1] * rec.layerW;
    var shadowW = clip ? clip.shadow : 0.72;
    var heightFrac = clamp(-rec.arcY / 24, 0, 1);
    view.shadowScale = shadowW * (1 - heightFrac * 0.34) * rec.depthScale *
      rec.sheetScale * num(rec.corrScale, 1);
    view.shadowAlpha = (1 - heightFrac * 0.38) *
      (rec.shadowOpacity == null ? 1 : rec.shadowOpacity);
  }
  var NEUTRAL_STYLE = {
    filter: "none", itemFilter: "none", fxFilter: "none",
    tint: [255, 205, 150], tintAlpha: 0,
    dirColor: [255, 228, 178], dirAlpha: 0,
    lampColor: [255, 196, 128], lampAlpha: 0,
    rimColor: [255, 240, 210], rimAlpha: 0, lampRimAlpha: 0,
    shadowColor: [61, 36, 23], shadowOpacity: 0.92,
    brightness: 1, grimeAlpha: 0, wetAlpha: 0, facing: 1
  };
  function setBaseTransform(rec, ctx) {
    ctx.setTransform(rec.dpr, 0, 0, rec.dpr,
      rec.mountW * INSET_X * rec.dpr, rec.mountH * INSET_TOP * rec.dpr);
  }
  function drawShapeSprite(ctx, sizePx) {
    var grad = ctx.createRadialGradient(
      -sizePx * 0.1, -sizePx * 0.15, sizePx * 0.05, 0, 0, sizePx * 0.55);
    grad.addColorStop(0, "#ffe9c4");
    grad.addColorStop(0.58, "#e0a35c");
    grad.addColorStop(1, "#a96a35");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, sizePx / 2, 0, 6.2832);
    ctx.fill();
  }
  function drawItemSprite(rec, ctx, name, sizePx) {
    var src = sheetSource("items");
    var sheet = manifest.sheets.items;
    if (!src || !sheet || !has(ITEMS, name)) {
      if (!sheet || (sheetState.items && sheetState.items.state === "failed")) {
        var shape = shapeSprite("__shape");
        if (shape) {
          ctx.drawImage(shape, -sizePx / 2, -sizePx / 2, sizePx, sizePx);
        } else drawShapeSprite(ctx, sizePx);
      }
      return;
    }
    var geom = sheetGeom("items");
    if (!geom) return;
    var cell = clamp(ITEMS[name], 0, Math.max(0, Math.min(
      sheet.cols * sheet.rows,
      sheet.frames > 0 ? sheet.frames : sheet.cols * sheet.rows) - 1));
    var insetX = Math.min(0.5, geom.cellW * 0.01);
    var insetY = Math.min(0.5, geom.cellH * 0.01);
    var sx = (cell % sheet.cols) * geom.cellW + insetX;
    var sy = Math.floor(cell / sheet.cols) * geom.cellH + insetY;
    var destH = sizePx * geom.cellH / geom.cellW;
    smoothCtx(ctx);
    ctx.drawImage(geom.src, sx, sy,
      Math.max(1, geom.cellW - insetX * 2),
      Math.max(1, geom.cellH - insetY * 2),
      -sizePx / 2, -destH / 2, sizePx, destH);
  }
  function drawPlaced(rec, ctx, name, xPct, yPct, sizePct, rot, sx, sy,
      alpha, filter) {
    setBaseTransform(rec, ctx);
    ctx.translate(rec.originX + xPct / 100 * rec.unitW,
      rec.originY + yPct / 100 * rec.unitH);
    ctx.rotate(rot * 0.0174533);
    ctx.scale(sx, sy);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    setFilter(rec, ctx, sheetSource("items") ? filter || "none" : "none");
    drawItemSprite(rec, ctx, name, sizePct / 100 * rec.unitW);
  }
  function drawShadow(rec, ctx, style) {
    var view = rec.view;
    var cx = rec.originX + rec.unitW / 2 + view.internalPx +
      (view.offsetX || 0);
    var cy = rec.originY + rec.unitH * 0.94;
    var rx = rec.unitW * 0.36 * (view.shadowScale / 0.72);
    var ry = rec.unitH * 0.04;
    if (!(rx > 0) || !(ry > 0)) return;
    var key = style.shadowColor.join(",") + "|" +
      Math.round(style.shadowOpacity * 50);
    var sprite = rec.shadowSprite;
    if (!sprite || sprite.key !== key) {
      var canvas = sprite ? sprite.canvas : makeCanvas();
      canvas.width = 256;
      canvas.height = 256;
      var sctx = ctxOf(canvas);
      if (!sctx) return;
      var grad = sctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      grad.addColorStop(0, rgbaStr(style.shadowColor,
        0.36 * style.shadowOpacity));
      grad.addColorStop(0.78, rgbaStr(style.shadowColor, 0));
      sctx.fillStyle = grad;
      sctx.beginPath();
      sctx.arc(128, 128, 128, 0, 6.2832);
      sctx.fill();
      sprite = rec.shadowSprite = { key: key, canvas: canvas };
    }
    setBaseTransform(rec, ctx);
    ctx.globalAlpha = clamp(view.shadowAlpha, 0, 1);
    setFilter(rec, ctx, "none");
    ctx.drawImage(sprite.canvas, cx - rx, cy - ry, rx * 2, ry * 2);
  }
  var GRIME_SPOTS = [
    [0.24, 0.82, 0.09, 0.06, 84, 55, 28, 0.75],
    [0.46, 0.9, 0.12, 0.08, 96, 64, 32, 0.7],
    [0.68, 0.84, 0.08, 0.06, 76, 48, 24, 0.72],
    [0.82, 0.72, 0.07, 0.05, 96, 64, 32, 0.6],
    [0.34, 0.68, 0.1, 0.07, 88, 58, 30, 0.5],
    [0.58, 0.74, 0.06, 0.05, 70, 44, 22, 0.55]
  ];
  var WET_SPOTS = [
    [0.3, 0.78, 0.016, 0.07, 210, 232, 245, 0.85],
    [0.52, 0.86, 0.014, 0.06, 210, 232, 245, 0.8],
    [0.72, 0.76, 0.016, 0.07, 210, 232, 245, 0.85]
  ];
  function dogOverlaySpots(ctx, rec, spots, alpha, kind) {
    ctx.globalAlpha = alpha;
    var cache = rec.spotGrads;
    if (!cache || cache.size !== rec.dogSizeCss) {
      cache = rec.spotGrads = { size: rec.dogSizeCss };
    }
    var grads = cache[kind];
    if (!grads) {
      grads = cache[kind] = [];
      for (var j = 0; j < spots.length; j++) {
        var sp = spots[j];
        var gx = rec.dogPad + sp[0] * rec.layerW;
        var gy = rec.dogPad + sp[1] * rec.layerW;
        var gr = (sp[2] + sp[3]) / 2 * rec.layerW;
        var g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
        g.addColorStop(0, "rgba(" + sp[4] + "," + sp[5] + "," +
          sp[6] + "," + sp[7] + ")");
        g.addColorStop(0.72, "rgba(" + sp[4] + "," + sp[5] + "," +
          sp[6] + ",0)");
        grads.push(g);
      }
    }
    for (var i = 0; i < spots.length; i++) {
      var spot = spots[i];
      var x = rec.dogPad + spot[0] * rec.layerW;
      var y = rec.dogPad + spot[1] * rec.layerW;
      var r = (spot[2] + spot[3]) / 2 * rec.layerW;
      ctx.fillStyle = grads[i];
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function renderDogOffscreen(rec, style, frame, targetCtx, targetCanvas) {
    var ctx = targetCtx || rec.dogCtx;
    var canvas = targetCanvas || rec.dogCanvas;
    if (!ctx || !canvas) return false;
    var size = rec.dogSizeCss;
    var f = style.facing;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    setFilter(rec, ctx, "none");
    smoothCtx(ctx);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(rec.dogScale, 0, 0, rec.dogScale,
      8 * rec.dogScale, 8 * rec.dogScale);
    setFilter(rec, ctx, style.filter);
    drawFrameInto(rec, ctx, frame, 1);
    setFilter(rec, ctx, "none");
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-atop";
    if (!rec.filterSupported && Math.abs(style.brightness - 1) > 0.03) {
      ctx.fillStyle = style.brightness < 1
        ? "rgba(30,26,40," + r3(clamp((1 - style.brightness) * 0.35, 0, 0.11)) + ")"
        : "rgba(255,240,210," + r3(clamp((style.brightness - 1) * 0.35, 0, 0.03)) + ")";
      ctx.fillRect(0, 0, size, size);
    }
    if (style.tintAlpha > 0.01 || style.dirAlpha > 0.01) {
      var shadeA = clamp(style.tintAlpha, 0, 0.16) * 0.45;
      var dirA = clamp(style.dirAlpha, 0, 0.18);
      var winA = 1 - (1 - shadeA) * (1 - dirA);
      var winColor = winA > 0 ? [
        (style.tint[0] * shadeA + style.dirColor[0] * dirA) / winA,
        (style.tint[1] * shadeA + style.dirColor[1] * dirA) / winA,
        (style.tint[2] * shadeA + style.dirColor[2] * dirA) / winA
      ] : style.tint;
      var winKey = Math.round(size) + ":" + f;
      if (style._winKey !== winKey) {
        style._winKey = winKey;
        var win = ctx.createLinearGradient(
          (f > 0 ? 0.18 : 0.82) * size, 0, (f > 0 ? 1 : 0) * size, 0);
        win.addColorStop(0, rgbaStr(winColor, 0));
        win.addColorStop(0.55, rgbaStr(winColor, winA * 0.35));
        win.addColorStop(1, rgbaStr(winColor, winA * 0.85));
        style._win = win;
      }
      ctx.fillStyle = style._win;
      ctx.fillRect(0, 0, size, size);
    }
    if (style.lampAlpha > 0.01) {
      var lampKey = Math.round(size) + ":" + f;
      if (style._lampKey !== lampKey) {
        style._lampKey = lampKey;
        var lamp = ctx.createLinearGradient(
          (f > 0 ? 0.52 : 0.48) * size, 0, (f > 0 ? 0 : 1) * size, 0);
        lamp.addColorStop(0, rgbaStr(style.lampColor, 0));
        lamp.addColorStop(0.55, rgbaStr(style.lampColor,
          clamp(style.lampAlpha, 0, 0.2) * 0.45));
        lamp.addColorStop(1, rgbaStr(style.lampColor,
          clamp(style.lampAlpha, 0, 0.2)));
        style._lamp = lamp;
      }
      ctx.fillStyle = style._lamp;
      ctx.fillRect(0, 0, size, size);
    }
    if (style.grimeAlpha > 0.03) {
      dogOverlaySpots(ctx, rec, GRIME_SPOTS, style.grimeAlpha, "grime");
    }
    if (style.wetAlpha > 0.03) {
      dogOverlaySpots(ctx, rec, WET_SPOTS, style.wetAlpha, "wet");
      ctx.globalAlpha = style.wetAlpha;
      if (style._sheenKey !== Math.round(size)) {
        style._sheenKey = Math.round(size);
        var sheen = ctx.createLinearGradient(0, 0, size, size * 0.6);
        sheen.addColorStop(0.3, "rgba(255,255,255,0)");
        sheen.addColorStop(0.48, "rgba(255,255,255,0.16)");
        sheen.addColorStop(0.64, "rgba(255,255,255,0)");
        style._sheen = sheen;
      }
      ctx.fillStyle = style._sheen;
      ctx.fillRect(0, 0, size, size);
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = "source-over";
    return true;
  }
  function buildSilhouette(rec, style, compCanvas) {
    var ctx = rec.silCtx;
    if (!ctx || !compCanvas) return false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    setFilter(rec, ctx, "none");
    smoothCtx(ctx);
    ctx.clearRect(0, 0, rec.silCanvas.width, rec.silCanvas.height);
    ctx.setTransform(rec.dogScale, 0, 0, rec.dogScale, 0, 0);
    ctx.drawImage(compCanvas,
      8 * rec.dogScale, 8 * rec.dogScale,
      rec.dogSizeCss * rec.dogScale, rec.dogSizeCss * rec.dogScale,
      0, 0, rec.dogSizeCss, rec.dogSizeCss);
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = rgbaStr(style.rimColor, 1);
    ctx.fillRect(0, 0, rec.dogSizeCss, rec.dogSizeCss);
    ctx.globalCompositeOperation = "source-over";
    return true;
  }
  function buildComposite(rec, style, compCanvas, compCtx) {
    var ctx = compCtx;
    if (!ctx) return false;
    var f = style.facing;
    if (!renderDogOffscreen(rec, style, rec._bakeFrame, ctx, compCanvas)) {
      return false;
    }
    ctx.setTransform(rec.dogScale, 0, 0, rec.dogScale, 0, 0);
    smoothCtx(ctx);
    if ((style.rimAlpha > 0.03 || style.lampRimAlpha > 0.03) &&
        buildSilhouette(rec, style, compCanvas)) {
      ctx.globalCompositeOperation = "destination-over";
      if (style.rimAlpha > 0.03) {
        ctx.globalAlpha = clamp(style.rimAlpha * 0.65, 0, 1);
        ctx.drawImage(rec.silCanvas, 8 + f * 2.2, 7,
          rec.dogSizeCss, rec.dogSizeCss);
        ctx.globalAlpha = clamp(style.rimAlpha * 0.35, 0, 1);
        ctx.drawImage(rec.silCanvas, 8 + f * 3.6, 6.3,
          rec.dogSizeCss, rec.dogSizeCss);
      }
      if (style.lampRimAlpha > 0.03) {
        ctx.globalAlpha = clamp(style.lampRimAlpha * 0.5, 0, 1);
        ctx.drawImage(rec.silCanvas, 8 - f * 1.6, 8,
          rec.dogSizeCss, rec.dogSizeCss);
      }
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.globalAlpha = 1;
    return true;
  }
  function framePart(frame) {
    return frame.bake ? "b" + frame.id : frame.key + ":" + frame.cell;
  }
  function getBake(rec, style, frame) {
    var part = framePart(frame);
    var key = (rec.lightBucketHash || 0) + "|" + part;
    var cache = rec.bakeCache;
    var i, entry, stale = null;
    for (i = 0; i < cache.length; i++) {
      entry = cache[i];
      if (entry.key === key) {
        entry.used = rec.time;
        return entry.canvas;
      }
      if (entry.part === part && rec.time - entry.at < 0.12) stale = entry;
    }
    if (stale) {
      stale.used = rec.time;
      return stale.canvas;
    }
    if (cache.length < 6) {
      entry = { canvas: makeCanvas(), key: "", part: "", at: -1, used: -1 };
      entry.ctx = ctxOf(entry.canvas);
      cache.push(entry);
    } else {
      entry = cache[0];
      for (i = 1; i < cache.length; i++) {
        if (cache[i].used < entry.used) entry = cache[i];
      }
    }
    var px = Math.max(2, Math.round(rec.compSizeCss * rec.dogScale));
    if (entry.canvas.width !== px || entry.canvas.height !== px) {
      entry.canvas.width = px;
      entry.canvas.height = px;
      if (entry.ctx) { entry.ctx._bdFilter = null; smoothCtx(entry.ctx); }
    }
    rec._bakeFrame = frame;
    if (!buildComposite(rec, style, entry.canvas, entry.ctx)) {
      entry.key = "";
      entry.part = "";
      return null;
    }
    entry.key = key;
    entry.part = part;
    entry.at = rec.time;
    entry.used = rec.time;
    return entry.canvas;
  }
  function drawDog(rec, ctx, style) {
    if (!rec.frameCurr) return;
    var view = rec.view;
    var layerX = rec.originX + rec.unitW * 0.04;
    var layerY = rec.originY + rec.unitH - rec.layerW;
    var offscreen = style.filter !== "none" || style.tintAlpha > 0.01 ||
      style.dirAlpha > 0.01 || style.lampAlpha > 0.01 ||
      style.grimeAlpha > 0.03 || style.wetAlpha > 0.03 ||
      style.rimAlpha > 0.03 || style.lampRimAlpha > 0.03 ||
      (!rec.filterSupported && Math.abs(style.brightness - 1) > 0.03);
    var t = fadeAlpha(rec);
    var currBake = null, prevBake = null;
    if (offscreen) {
      currBake = getBake(rec, style, rec.frameCurr);
      if (currBake && rec.framePrev && t < 1) {
        prevBake = getBake(rec, style, rec.framePrev);
      }
      if (!currBake) offscreen = false;
    }
    setBaseTransform(rec, ctx);
    ctx.translate(view.internalPx + (view.offsetX || 0), 0);
    ctx.translate(rec.originX + rec.unitW / 2,
      rec.originY + rec.unitH * 0.96);
    ctx.translate(0, view.ty);
    ctx.rotate(view.rot * 0.0174533);
    ctx.scale(view.scaleX, view.scaleY);
    ctx.translate(-(rec.originX + rec.unitW / 2),
      -(rec.originY + rec.unitH * 0.96));
    setFilter(rec, ctx, "none");
    smoothCtx(ctx);
    if (offscreen) {
      if (prevBake) {
        ctx.globalAlpha = 1;
        ctx.drawImage(prevBake, layerX - rec.dogPad - 8,
          layerY - rec.dogPad - 8, rec.compSizeCss, rec.compSizeCss);
        ctx.globalAlpha = clamp(t, 0, 1);
      } else {
        ctx.globalAlpha = rec.framePrev ? 1 : clamp(Math.min(t, 1), 0, 1);
      }
      ctx.drawImage(currBake, layerX - rec.dogPad - 8,
        layerY - rec.dogPad - 8, rec.compSizeCss, rec.compSizeCss);
    } else {
      setFilter(rec, ctx, style.filter);
      ctx.translate(layerX - rec.dogPad, layerY - rec.dogPad);
      if (rec.framePrev && t < 1) drawFrameInto(rec, ctx, rec.framePrev, 1);
      drawFrameInto(rec, ctx, rec.frameCurr, rec.framePrev ? t : Math.min(t, 1));
    }
    ctx.globalAlpha = 1;
    setFilter(rec, ctx, "none");
  }
  function drawItems(rec, ctx, style) {
    var pass, i, it, g;
    for (pass = 0; pass < 2; pass++) {
      for (i = 0; i < rec.ghosts.length; i++) {
        g = rec.ghosts[i];
        if ((g.z <= 3) !== (pass === 0)) continue;
        var shrink = 1 - g.t * 0.25;
        drawPlaced(rec, ctx, g.name, g.x,
          g.y - 0.08 * g.size * rec.unitW / rec.unitH, g.size, g.rot,
          (g.scaleX || g.scale) * shrink, g.scale * shrink,
          0.85 * (1 - g.t), style.itemFilter);
      }
      for (i = 0; i < rec.items.length; i++) {
        it = rec.items[i];
        if ((it.z <= 3) !== (pass === 0)) continue;
        var born = clamp(it.age / 0.22, 0, 1);
        born = born * born * (3 - 2 * born);
        var grow = 0.72 + 0.28 * born;
        drawPlaced(rec, ctx, it.name, it.x, it.y, it.size, it.rot,
          (it.scaleX == null ? it.scale : it.scaleX) * grow,
          (it.scaleY == null ? it.scale : it.scaleY) * grow,
          clamp((it.opacity == null ? 1 : it.opacity) * born, 0, 1),
          style.itemFilter);
      }
    }
  }
  function drawFace(rec, ctx, style) {
    if (!rec.faceName || rec.time >= rec.faceUntil) return;
    var a = anchors(rec);
    var pulse = 0.82 + Math.sin(rec.time * 7) * 0.1;
    drawPlaced(rec, ctx, rec.faceName,
      a.head.x + rec.facing * 7, a.head.y - 11, 18,
      Math.sin(rec.time * 5) * 6, pulse, pulse, 0.95, style.fxFilter);
  }
  function drawParticleShape(ctx, name, sizePx) {
    var r = sizePx / 2;
    var grad;
    if (name === "ripple") {
      ctx.strokeStyle = "rgba(140,200,235,0.75)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1, r - 1), 0, 6.2832);
      ctx.stroke();
      return;
    }
    if (name === "foam") {
      var blobs = [[-0.14, -0.12, 0.38], [0.14, 0.08, 0.34], [0.02, -0.2, 0.26]];
      for (var i = 0; i < blobs.length; i++) {
        var bx = blobs[i][0] * sizePx;
        var by = blobs[i][1] * sizePx;
        var br = blobs[i][2] * sizePx;
        grad = ctx.createRadialGradient(bx, by, 0, bx, by, br);
        grad.addColorStop(0, "rgba(255,255,255,0.98)");
        grad.addColorStop(0.72, "rgba(245,252,255,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, 6.2832);
        ctx.fill();
      }
      return;
    }
    if (name === "dust") {
      grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      grad.addColorStop(0, "rgba(214,188,150,0.75)");
      grad.addColorStop(0.72, "rgba(214,188,150,0)");
    } else if (name === "hair") {
      grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      grad.addColorStop(0, "rgba(122,82,48,0.9)");
      grad.addColorStop(0.75, "rgba(122,82,48,0)");
    } else {
      grad = ctx.createRadialGradient(
        -r * 0.24, -r * 0.36, r * 0.1, 0, 0, r);
      grad.addColorStop(0, "rgba(255,255,255,0.95)");
      grad.addColorStop(0.55, "rgba(150,205,240,0.75)");
      grad.addColorStop(1, "rgba(90,160,220,0.35)");
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    if (name === "hair" && ctx.ellipse) {
      ctx.ellipse(0, 0, r, r * 0.62, 0, 0, 6.2832);
    } else if (name === "droplet" && ctx.ellipse) {
      ctx.ellipse(0, 0, r * 0.76, r, 0, 0, 6.2832);
    } else {
      ctx.arc(0, 0, r, 0, 6.2832);
    }
    ctx.fill();
  }
  function shapeSprite(name) {
    var cached = shapeSprites[name];
    if (cached) return cached;
    var canvas = makeCanvas();
    canvas.width = 96;
    canvas.height = 96;
    var sctx = ctxOf(canvas);
    if (!sctx) return null;
    sctx.translate(48, 48);
    if (name === "__shape") drawShapeSprite(sctx, 92);
    else drawParticleShape(sctx, name, 92);
    shapeSprites[name] = canvas;
    return canvas;
  }
  function drawParticles(rec, ctx, style) {
    for (var i = 0; i < rec.particles.length; i++) {
      var p = rec.particles[i];
      var sizePx = p.size / 100 * rec.unitW;
      setBaseTransform(rec, ctx);
      ctx.translate(rec.originX + p.x / 100 * rec.unitW,
        rec.originY + p.y / 100 * rec.unitH);
      ctx.rotate(p.rot * 0.0174533);
      ctx.scale(p.drawScale, p.drawScale);
      ctx.globalAlpha = clamp(p.drawOpacity, 0, 1);
      setFilter(rec, ctx,
        p.sprite && sheetSource("items") ? style.fxFilter : "none");
      if (p.sprite) drawItemSprite(rec, ctx, p.sprite, sizePx);
      else if (p.name === "ripple") drawParticleShape(ctx, p.name, sizePx);
      else {
        var shape = shapeSprite(p.name);
        if (shape) {
          ctx.drawImage(shape, -sizePx / 2, -sizePx / 2, sizePx, sizePx);
        } else drawParticleShape(ctx, p.name, sizePx);
      }
    }
  }
  function frameHash(frame) {
    if (frame.hash == null) {
      frame.hash = frame.bake ? 700001 + frame.id
        : hashMix(hashText(2166136261, frame.key), frame.cell);
    }
    return frame.hash;
  }
  function hashMix(h, n) {
    h ^= n | 0;
    return Math.imul(h, 16777619);
  }
  function hashText(h, text) {
    for (var i = 0; i < text.length; i++) h = hashMix(h, text.charCodeAt(i));
    return h;
  }
  function drawSignature(rec) {
    var h = 2166136261;
    var view = rec.view;
    h = hashMix(h, Math.round(rec.mountW * 2));
    h = hashMix(h, Math.round(rec.mountH * 2));
    h = hashMix(h, Math.round(rec.unitW * 2));
    h = hashMix(h, Math.round(rec.dogScale * 100));
    h = hashMix(h, Math.round(rec.dpr * 100));
    if (rec.frameCurr) h = hashMix(h, frameHash(rec.frameCurr));
    if (rec.framePrev) {
      h = hashMix(h, frameHash(rec.framePrev));
      h = hashMix(h, Math.round(fadeAlpha(rec) * 255));
    } else if (rec.frameCurr && fadeAlpha(rec) < 1) {
      h = hashMix(h, Math.round(fadeAlpha(rec) * 255));
    }
    h = hashMix(h, Math.round(view.internalPx * 20));
    h = hashMix(h, Math.round(view.scaleX * 10000));
    h = hashMix(h, Math.round(view.scaleY * 10000));
    h = hashMix(h, Math.round(view.rot * 200));
    h = hashMix(h, Math.round(view.ty * 20));
    h = hashMix(h, Math.round(view.shadowScale * 500));
    h = hashMix(h, Math.round(view.shadowAlpha * 100));
    var i, it;
    h = hashMix(h, rec.items.length);
    for (i = 0; i < rec.items.length; i++) {
      it = rec.items[i];
      h = hashMix(h, it.nameHash || (it.nameHash = hashText(2166136261, it.name)));
      h = hashMix(h, Math.round(it.x * 20));
      h = hashMix(h, Math.round(it.y * 20));
      h = hashMix(h, Math.round(it.rot * 2));
      h = hashMix(h, Math.round(it.scale * 200));
      h = hashMix(h, Math.round((it.scaleX || 0) * 200));
      h = hashMix(h, Math.round((it.scaleY || 0) * 200));
      h = hashMix(h, Math.round((it.opacity || 0) * 100));
      h = hashMix(h, Math.round(Math.min(it.age, 0.22) * 500));
    }
    h = hashMix(h, rec.ghosts.length);
    for (i = 0; i < rec.ghosts.length; i++) {
      it = rec.ghosts[i];
      h = hashMix(h, Math.round(it.t * 100));
      h = hashMix(h, Math.round(it.x * 20));
      h = hashMix(h, Math.round(it.y * 20));
    }
    if (rec.faceName && rec.time < rec.faceUntil) {
      h = hashText(h, rec.faceName);
      h = hashMix(h, Math.round((0.82 + Math.sin(rec.time * 7) * 0.1) * 100));
      h = hashMix(h, Math.round(Math.sin(rec.time * 5) * 12));
    }
    h = hashMix(h, rec.particles.length);
    for (i = 0; i < rec.particles.length; i++) {
      it = rec.particles[i];
      h = hashMix(h, Math.round(it.x * 20));
      h = hashMix(h, Math.round(it.y * 20));
      h = hashMix(h, Math.round(it.rot * 2));
      h = hashMix(h, Math.round(it.drawScale * 200));
      h = hashMix(h, Math.round(it.drawOpacity * 100));
    }
    return h;
  }
  function draw(rec) {
    var ctx = rec.ctx;
    if (!ctx) return;
    if (currentDpr() * QUALITY_MAIN[rec.quality || 0] !== rec.dpr) {
      resizeCanvas(rec);
    }
    if (rec.framePrev && fadeAlpha(rec) >= 1) rec.framePrev = null;
    var sig = drawSignature(rec);
    if (!rec.forceDraw && sig === rec.lastSig) return;
    if (!rec.forceDraw && rec.time - rec.lastDrawAt < 0.032 &&
        !rec.items.length && !rec.ghosts.length && !rec.particles.length &&
        !(rec.faceName && rec.time < rec.faceUntil) &&
        !rec.framePrev && fadeAlpha(rec) >= 1 && !rec.turn &&
        Math.abs(rec.rootVel) < 0.001 &&
        rec.expression !== "nervous" &&
        !(rec.play && (rec.play.clip.gait || rec.play.clip.arc ||
          rec.play.clip.bob))) {
      return;
    }
    rec.lastSig = sig;
    rec.forceDraw = false;
    rec.lastDrawAt = rec.time;
    var style = rec.lightStyle || NEUTRAL_STYLE;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    setFilter(rec, ctx, "none");
    smoothCtx(ctx);
    ctx.clearRect(0, 0, rec.canvas.width, rec.canvas.height);
    drawShadow(rec, ctx, style);
    drawDog(rec, ctx, style);
    drawItems(rec, ctx, style);
    drawFace(rec, ctx, style);
    drawParticles(rec, ctx, style);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    setFilter(rec, ctx, "none");
  }

  function idleRepertoire(rec) {
    if (rec.intent === "sleep" || rec.posture === "sleep") {
      return pick(["dreamTwitch", "dreamTwitch", "blink"]);
    }
    if (rec.posture === "lie" || rec.intent === "rest" ||
        rec.intent === "hide") {
      return pick(["yawn", "lookAround", "dreamTwitch", "lipLick"]);
    }
    if (rec.expression === "hungry" || rec.intent === "beg") {
      return pick(["waitBowl", "beg", "sniffAir", "whine"]);
    }
    if (rec.intent === "askOut") return pick(["waitDoor", "bark", "sniffGround"]);
    if (rec.expression === "playful" || rec.intent === "play") {
      return pick(["playBow", "bringToy", "spin", "pounce", "bark"]);
    }
    if (rec.wet > 0.35) return pick(["shakeOff", "scratch", "groomSelf"]);
    if (rec.tangles > 0.55 || rec.dirt > 0.55) {
      return pick(["scratch", "groomSelf", "shakeOff", "sniffGround"]);
    }
    return pick(["lookAround", "earFlick", "sniffGround", "sniffAir",
      "scratch", "wakeStretch", "shakeOff", "yawn", "sneeze", "playBow",
      "headTilt", "lipLick", "pant", "bringToy", "waitDoor", "waitBowl",
      "blink", "alert"]);
  }
  function gazeClipFor(rec) {
    if (Math.abs(rec.gazeX) > 0.55) {
      return rec.gazeX * rec.facing > 0 ? "lookRight" : "lookLeft";
    }
    if (rec.gazeY < -0.55) return "lookUp";
    if (rec.gazeY > 0.55) return "lookDown";
    return null;
  }
  function tickRec(rec, dt) {
    rec.time += dt;
    updateTurn(rec, dt);
    if (rec.pendingSwitch &&
        (rec.time >= rec.pendingSwitch.deadline ||
         exitReady(rec, !!rec.pendingSwitch.opts.urgent))) {
      var pend = rec.pendingSwitch;
      rec.pendingSwitch = null;
      rec.pose = currentPoseEstimate(rec);
      startPlan(rec, buildPlan(rec, pend.name, pend.opts));
    }
    updateLighting(rec, dt);
    var scaleK = 1 - Math.exp(-dt * 5);
    rec.scaleBase += (rec.scaleBaseTarget - rec.scaleBase) * scaleK;
    rec.bodyScale += (rec.bodyScaleTarget - rec.bodyScale) * scaleK;
    rec.sheetScale += (rec.sheetScaleTarget - rec.sheetScale) *
      (1 - Math.exp(-dt * 8));
    var corrK = 1 - Math.exp(-dt * 7);
    rec.corrScale += (rec.corrScaleTarget - rec.corrScale) * corrK;
    rec.corrOffset[0] += (rec.corrOffsetTarget[0] - rec.corrOffset[0]) *
      corrK;
    rec.corrOffset[1] += (rec.corrOffsetTarget[1] - rec.corrOffset[1]) *
      corrK;
    var clampedRoot = clampRoot(rec, rec.rootX);
    if (Math.abs(clampedRoot - rec.rootX) > 0.0005) {
      rec.rootX = clampedRoot;
      if (rec.play && rec.play.targetX != null) {
        rec.play.targetX = clampRoot(rec, rec.play.targetX);
      }
      sendRoot(rec, true);
    }
    if (rec.hintTarget && rec.hints) {
      var hk = 1 - Math.exp(-dt * 2.2);
      var ht = rec.hintTarget;
      if (ht.pace != null) rec.hints.pace += (ht.pace - rec.hints.pace) * hk;
      if (ht.headHeight != null) {
        rec.hints.headHeight += (ht.headHeight - rec.hints.headHeight) * hk;
      }
      if (ht.fatigue != null) {
        rec.hints.fatigue += (ht.fatigue - rec.hints.fatigue) * hk;
      }
      rec.hints.gait = ht.gait;
      rec.hints.micro = ht.micro;
      rec.hints.phase = ht.phase;
      rec.hints.clip = ht.clip;
    }
    for (var i = rec.delayed.length - 1; i >= 0; i--) {
      if (rec.time >= rec.delayed[i].at) {
        var d = rec.delayed.splice(i, 1)[0];
        if (d.kind === "item") spawnItemOn(rec, d.name, d.opts);
        else spawnEffectOn(rec, d.name, d.opts);
      }
    }
    var idleBase = rec.play &&
      logicalOf(rec.play.name) === logicalOf(resolveClipName(rec, rec.baseClip));
    if (!planBusy(rec) && !rec.idleBusy && idleBase &&
        ["idle", "seek", "watch", "explore", "rest", "sleep", "askOut",
         "beg", "play"].indexOf(rec.intent) >= 0) {
      var gaze = gazeClipFor(rec);
      if (gaze && rec.pose === "stand" && rec.intent !== "sleep") {
        rec.gazeHold += dt;
        if (rec.gazeHold > 0.45 && rec.gazeClip !== gaze) {
          rec.gazeClip = gaze;
          rec.idleBusy = true;
          var plan = buildPlan(rec, gaze, {});
          plan.onDone = function () { rec.idleBusy = false; };
          startPlan(rec, plan);
        }
      } else {
        rec.gazeHold = 0;
        rec.gazeClip = null;
        rec.idleTimer -= dt;
        if (rec.idleTimer <= 0) {
          var name = idleRepertoire(rec);
          rec.idleBusy = true;
          rec.idleTimer = 4.5 + Math.random() * 4;
          var idlePlan = buildPlan(rec, name, {});
          var clip = manifest.clips[resolveClipName(rec, name)];
          if (clip && clip.loop !== "once") {
            idlePlan.steps[idlePlan.steps.length - 1].durLimit = 2.6;
          }
          idlePlan.onDone = function () { rec.idleBusy = false; };
          startPlan(rec, idlePlan);
        }
      }
    }
    updateRoot(rec, dt);
    advanceClip(rec, dt);
    updateItems(rec, dt);
    updateParticles(rec, dt);
    updateGhosts(rec, dt);
    computeTransform(rec);
    draw(rec);
  }
  function updateQuality(rec, workMs, dt) {
    rec.workEma = rec.workEma ? rec.workEma * 0.94 + workMs * 0.06 : workMs;
    var frameMs = dt * 1000;
    rec.frameEma = rec.frameEma ? rec.frameEma * 0.94 + frameMs * 0.06
      : frameMs;
    if (rec.time - rec.qualityAt < 1.2) return;
    if ((rec.workEma > 14 || rec.frameEma > 26) && rec.quality < 2) {
      rec.overBudget += dt;
      rec.underBudget = 0;
      if (rec.overBudget > 2.5) setQuality(rec, rec.quality + 1);
    } else if (rec.workEma < 6 && rec.frameEma < 18 && rec.quality > 0) {
      rec.underBudget += dt;
      rec.overBudget = 0;
      if (rec.underBudget > 1.2) setQuality(rec, rec.quality - 1);
    } else {
      rec.overBudget = 0;
      rec.underBudget = 0;
    }
  }
  function setQuality(rec, quality) {
    rec.quality = clamp(quality, 0, 2);
    rec.qualityAt = rec.time;
    rec.overBudget = 0;
    rec.underBudget = 0;
    rec.workEma = 0;
    rec.frameEma = 0;
    resizeCanvas(rec);
    rec.forceDraw = true;
    draw(rec);
  }
  function loop(now) {
    rafId = 0;
    inLoop = true;
    if (pageHidden()) {
      inLoop = false;
      lastTick = 0;
      return;
    }
    var rawDt = lastTick ? (now - lastTick) / 1000 : 0.016;
    var dt = clamp(rawDt, 0, DT_MAX);
    lastTick = now;
    var anyVisible = false;
    var workStart = typeof performance !== "undefined" ? performance.now() : 0;
    for (var i = recs.length - 1; i >= 0; i--) {
      if (!recs[i].mount.parentNode && recs.length > 1) {
        recs.splice(i, 1);
        continue;
      }
      if (recs[i].visible === false) continue;
      anyVisible = true;
      tickRec(recs[i], dt);
    }
    if (anyVisible && workStart && rawDt < 0.25) {
      var work = performance.now() - workStart;
      for (var q = 0; q < recs.length; q++) {
        if (recs[q].visible !== false) {
          updateQuality(recs[q], work, Math.min(rawDt, 0.1));
        }
      }
    }
    inLoop = false;
    if (recs.length && anyVisible &&
        typeof requestAnimationFrame !== "undefined") {
      if (!rafId) rafId = requestAnimationFrame(loop);
    } else {
      lastTick = 0;
    }
  }
  function ensureLoop() {
    if (rafId || inLoop || typeof requestAnimationFrame === "undefined" ||
        pageHidden()) return;
    var anyVisible = !recs.length;
    for (var i = 0; i < recs.length; i++) {
      if (recs[i].visible !== false) anyVisible = true;
    }
    if (!anyVisible) return;
    lastTick = 0;
    rafId = requestAnimationFrame(loop);
  }
  function stageOf(state) {
    if (typeof BM.stageFor === "function") {
      try {
        var s = BM.stageFor(state);
        if (STAGES.indexOf(s) >= 0) return s;
      } catch (e) { }
    }
    var pts = state && state.growth ? clamp(state.growth.points, 0, 36) : 0;
    return pts >= 28 ? "adult" : pts >= 12 ? "young" : "puppy";
  }
  function normalise(state) {
    state = state && typeof state === "object" ? state : {};
    var dog = state.dog && typeof state.dog === "object" ? state.dog : {};
    var coat = state.coat && typeof state.coat === "object" ? state.coat : {};
    var body = state.body && typeof state.body === "object" ? state.body : {};
    var drives = state.drives && typeof state.drives === "object" ? state.drives : {};
    return {
      time: state.time && typeof state.time === "object" ? state.time : {},
      growth: state.growth && typeof state.growth === "object" ? state.growth : {},
      room: state.room && typeof state.room === "object" ? state.room : {},
      message: typeof state.message === "string" ? state.message : "",
      dog: {
        intent: typeof dog.intent === "string" ? dog.intent : "idle",
        posture: POSTURES.indexOf(dog.posture) >= 0 ? dog.posture : "stand",
        expression: EXPRESSIONS.indexOf(dog.expression) >= 0 ? dog.expression : "content",
        spot: typeof dog.spot === "string" ? dog.spot : "centre",
        x: typeof dog.x === "number" ? clamp(dog.x, 0, 1) : null,
        facing: dog.facing === -1 ? -1 : 1,
        gazeX: clamp(dog.gazeX, -1, 1),
        gazeY: clamp(dog.gazeY, -1, 1),
        activity: dog.activity && typeof dog.activity === "object" ? dog.activity : null,
        performance: dog.performance && typeof dog.performance === "object" ?
          dog.performance : null,
        pace: typeof dog.pace === "number" ? clamp(dog.pace, 0, 1) : null,
        gait: typeof dog.gait === "string" ? dog.gait : null,
        headHeight: typeof dog.headHeight === "number" ?
          clamp(dog.headHeight, 0, 1) : null,
        micro: typeof dog.micro === "string" ? dog.micro : null,
        phase: typeof dog.phase === "string" ? dog.phase : null,
        clip: typeof dog.clip === "string" ? dog.clip : null
      },
      behaviour: state.behaviour && typeof state.behaviour === "object" ?
        state.behaviour : {},
      trust: typeof state.trust === "number" ? clamp(state.trust, 0, 1)
        : 0.45,
      coat: {
        dirt: clamp(coat.dirt, 0, 1), wet: clamp(coat.wet, 0, 1),
        tangles: clamp(coat.tangles, 0, 1),
        fullness: coat.fullness == null ? 0.55 : clamp(coat.fullness, 0, 1)
      },
      body: { condition: clamp(body.condition, -1, 1) },
      drives: drives
    };
  }
  function spotTarget(view) {
    var spot = view.dog.spot;
    if (spot === "bed") {
      var bedSpot = view.room.bedSpot;
      if (bedSpot === "window") return SPOT_X.window;
      if (bedSpot === "rug" || bedSpot === "centre") return 0.5;
      return SPOT_X.bed;
    }
    if (SPOT_X[spot] != null) return SPOT_X[spot];
    return view.dog.x != null ? clamp(view.dog.x, 0, 1) : 0.5;
  }
  function baseClipFor(view) {
    var dog = view.dog, intent = dog.intent, posture = dog.posture;
    if (dog.activity) return intent === "hike" ? "trot" : "walk";
    if (dog.clip && clipExists(dog.clip) && (dog.phase || dog.micro)) {
      return dog.clip;
    }
    if (posture === "sleep" || intent === "sleep") return "sleep";
    if (posture === "roll" && intent !== "train") return "rollOver";
    if (intent === "fetch") return "playBow";
    if (intent === "tug") return "tug";
    if (intent === "puzzle") return "puzzle";
    if (intent === "eat") return "eatFood";
    if (intent === "drink") return "drink";
    if (intent === "bath") return "bath";
    if (intent === "groomed") return "brush";
    if (intent === "groomSelf") return "groomSelf";
    if (intent === "hide") return "hide";
    if (intent === "beg" || posture === "beg") return "beg";
    if (intent === "askOut") return "askOut";
    if (intent === "explore") return posture === "walk" ? "explore" : "sniffGround";
    if (intent === "watch") return "watch";
    if (intent === "seek") return posture === "sit" ? "idleSit" :
      posture === "lie" ? "idleLie" : "idleStand";
    if (intent === "play") return "playBow";
    if (intent === "train") return posture === "roll" ? "rollOver" : "train";
    if (intent === "walk") return "walk";
    if (intent === "hike") return "trot";
    if (intent === "rest") return "idleLie";
    if (posture === "run") return "gallop";
    if (posture === "bow") return "playBow";
    if (posture === "lie") return "idleLie";
    if (posture === "sit") return "idleSit";
    if (posture === "walk") return "walk";
    return "idleStand";
  }
  function arousalFor(view) {
    var e = view.dog.expression;
    var base = { content: 0.42, sleepy: 0.14, hungry: 0.85, playful: 1,
      nervous: 0.8, curious: 0.62, annoyed: 0.3, proud: 0.88,
      tired: 0.18, muddy: 0.5 }[e];
    if (view.dog.intent === "sleep") base = 0.06;
    if (view.dog.intent === "fetch" || view.dog.intent === "tug") base = 1;
    return base == null ? 0.42 : base;
  }


  function updateDog(mount, state) {
    if (!mount || typeof document === "undefined" ||
        typeof mount.appendChild !== "function") return;
    if (!manifest) loadManifest();
    var view = normalise(state);
    var dog = view.dog, coat = view.coat;
    var stage = stageOf(state && typeof state === "object" ? state : view);
    var rec = getRec(mount);
    var points = clamp(view.growth.points, 0, 36);
    var stageChanged = rec.initialized && rec.stageName !== stage;
    rec.stageName = stage;
    rec.growthPoints = points;
    rec.intent = dog.intent;
    rec.posture = dog.posture;
    rec.expression = dog.expression;
    rec.gazeX = dog.gazeX;
    rec.gazeY = dog.gazeY;
    rec.arousal = arousalFor(view);
    var dirt = coat.dirt, wet = coat.wet, tangles = coat.tangles;
    if (dog.expression === "muddy") dirt = Math.max(dirt, 0.6);
    if (dog.intent === "bath") wet = Math.max(wet, 0.65);
    rec.dirt = dirt; rec.wet = wet; rec.tangles = tangles;
    rec.timeState = view.time;
    rec.weather = view.time.weather || "clear";
    rec.contextState = {
      energy: view.drives.energy, hunger: view.drives.hunger,
      anxiety: view.drives.anxiety, comfort: view.drives.comfort,
      curiosity: view.drives.curiosity, boredom: view.drives.boredom,
      trust: view.trust,
      fatigue: typeof view.behaviour.fatigue === "number"
        ? clamp(view.behaviour.fatigue, 0, 1) : 0,
      hour: typeof view.time.hour === "number" ? view.time.hour : 12
    };
    rec.hintTarget = {
      pace: dog.pace, gait: dog.gait, headHeight: dog.headHeight,
      micro: dog.micro, phase: dog.phase, clip: dog.clip,
      fatigue: typeof view.behaviour.fatigue === "number" ?
        clamp(view.behaviour.fatigue, 0, 1) : 0,
      dwell: view.behaviour.dwell, microLeft: view.behaviour.microLeft,
      stepLeft: view.behaviour.stepLeft, step: view.behaviour.step
    };
    if (!rec.hints) {
      rec.hints = { pace: dog.pace || 0,
        headHeight: dog.headHeight == null ? 0.6 : dog.headHeight,
        fatigue: 0, gait: null, micro: null, phase: null, clip: null };
    }
    mount.setAttribute("data-stage", stage);
    mount.setAttribute("data-posture", dog.posture);
    mount.setAttribute("data-expression", dog.expression);
    mount.setAttribute("data-intent", dog.intent);
    rec.wrap.setAttribute("data-anim", dog.intent);
    rec.wrap.setAttribute("aria-label",
      "Butterpup, " + stage + ", " + dog.posture + ", " + dog.expression);
    var stageScale = stage === "puppy" ? 0.78 : stage === "young" ? 0.9 : 1;
    var moodScale = dog.expression === "nervous" || dog.intent === "hide" ? 0.96
      : dog.expression === "proud" ? 1.02
      : dog.expression === "sleepy" ? 0.99 : 1;
    rec.scaleBaseTarget = stageScale * moodScale;
    var widthFactor = clamp(1 + view.body.condition * 0.07 +
      (coat.fullness - 0.55) * 0.05, 0.88, 1.14);
    var heightFactor = clamp((1 + view.body.condition * 0.02 +
      (coat.fullness - 0.55) * 0.035) *
      (dog.expression === "nervous" ? 0.975 : 1), 0.92, 1.08);
    rec.bodyScaleTarget = Math.sqrt(widthFactor * heightFactor);
    if (!rec.initialized) {
      rec.scaleBase = rec.scaleBaseTarget;
      rec.bodyScale = rec.bodyScaleTarget;
    }
    var brightness = 1 - wet * 0.07 - dirt * 0.03;
    var saturate = 1 - dirt * 0.12 - tangles * 0.07;
    var sepia = dirt * 0.16 + tangles * 0.05;
    var contrast = 1 + wet * 0.04 - tangles * 0.02;
    rec.coatFilter = { brightness: clamp(brightness, 0.86, 1.02),
      saturate: clamp(saturate, 0.84, 1.02), sepia: clamp(sepia, 0, 0.18),
      contrast: clamp(contrast, 0.97, 1.04) };
    applyLighting(rec);
    var base = baseClipFor(view);
    var target = clampRoot(rec, spotTarget(view));
    if (!rec.initialized) {
      rec.initialized = true;
      rec.rootX = target;
      rec.facing = dog.facing;
      rec.visualFacing = dog.facing;
      rec.spot = dog.spot;
      rec.baseClip = base;
      rec.stateKey = stateKeyOf(view);
      var baseEntry = manifest.clips[resolveClipName(rec, base)];
      rec.pose = baseEntry ? baseEntry.entry : "stand";
      preloadFor(rec);
      startPlan(rec, buildPlan(rec, base, {}));
      sendRoot(rec, true);
      ensureLoop();
      if (pendingClip) {
        var pc = pendingClip; pendingClip = null;
        pc.opts.action = true;
        requestClip(rec, pc.name, pc.opts);
      }
      if (pendingAction) {
        var pa = pendingAction; pendingAction = null;
        animateForAction(pa.action, pa.state, pa.beforeState);
      }
      computeTransform(rec);
      draw(rec);
      return;
    }
    if (stageChanged) {
      preloadFor(rec);
      predictVariantSheets(rec, "idleStand");
      if (rec.play && variantLetter(rec.play.clip) &&
          !clipStageExact(rec, rec.play.clip)) {
        rec.pose = currentPoseEstimate(rec);
        startPlan(rec, buildPlan(rec, logicalOf(rec.play.name), {}));
      }
      if (rec.play) enterFrame(rec, rec.play, 320);
      evictOtherStages(rec);
      spawnEffectOn(rec, "sparkle", { count: 8, manual: true });
      if (!planBusy(rec) && dog.intent !== "sleep") {
        startPlan(rec, buildPlan(rec, "wakeStretch", {}));
      }
    }
    var key = stateKeyOf(view);
    var changed = key !== rec.stateKey;
    var spotChanged = dog.spot !== rec.spot;
    rec.stateKey = key;
    rec.spot = dog.spot;
    rec.baseClip = base;
    if (planBusy(rec) || rec.queued || rec.pendingSwitch) {
      if (dog.intent !== "sleep" && dog.intent !== "hide") {
        ensureLoop();
        return;
      }
      rec.plan = null;
      rec.play = null;
      rec.queued = null;
      rec.pendingSwitch = null;
      rec.idleBusy = false;
      rec.pose = currentPoseEstimate(rec);
    }
    if (!rec.idleBusy && rec.play && rec.play.clip.loop !== "once") {
      if (dog.facing !== rec.facing && Math.abs(rec.rootVel) < 0.02 &&
          rec.play.targetX == null) {
        setFacing(rec, dog.facing);
      }
    }
    if (rec.play && rec.plan && rec.plan.action &&
        rec.play.clip.loop === "once" &&
        dog.intent !== "sleep" && dog.intent !== "hide") {
      ensureLoop();
      return;
    }
    if (rec.play && rec.play.clip.loop === "once" && !changed &&
        !rec.idleBusy) {
      ensureLoop();
      return;
    }
    var dist = Math.abs(target - rec.rootX);
    var canTravel = dog.posture !== "sleep" && dog.posture !== "lie" &&
      dog.posture !== "roll" && !dog.activity &&
      ["sleep", "hide"].indexOf(dog.intent) < 0;
    if (((spotChanged || changed) && canTravel && dist > 0.075 &&
        base !== "eatFood" && base !== "drink") ||
        (spotChanged && canTravel && dist > 0.14)) {
      var gaitClip = dist > 0.3 || dog.intent === "seek" ||
        dog.intent === "play" ? "trot" : "walk";
      if (rec.play && logicalOf(rec.play.name) === gaitClip &&
          rec.play.targetX != null) {
        rec.play.targetX = target;
        ensureLoop();
        return;
      }
      rec.idleBusy = false;
      rec.pose = currentPoseEstimate(rec);
      var travelPlan = buildPlan(rec, gaitClip,
        { targetX: target, durationMs: 4200 });
      var savedPose = rec.pose;
      rec.pose = "move";
      var tail = buildPlan(rec, base, {});
      rec.pose = savedPose;
      travelPlan.steps = travelPlan.steps.concat(tail.steps);
      travelPlan.name = gaitClip;
      startPlan(rec, travelPlan);
    } else if (changed || !rec.play ||
        logicalOf(rec.play.name) !== logicalOf(resolveClipName(rec, base))) {
      if (!(rec.idleBusy && rec.play && rec.play.clip.loop === "once")) {
        rec.idleBusy = false;
        var hintDur = null;
        if (dog.clip === base && view.behaviour.stepLeft > 0) {
          hintDur = Math.round(view.behaviour.stepLeft * 1000);
        } else if (dog.clip === base && view.behaviour.microLeft > 0) {
          hintDur = Math.round(view.behaviour.microLeft * 1000);
        }
        rec.pose = currentPoseEstimate(rec);
        var baseClip = manifest.clips[resolveClipName(rec, base)];
        startPlan(rec, buildPlan(rec, base,
          hintDur && baseClip && baseClip.loop !== "once"
            ? { durationMs: hintDur } : {}));
      }
    }
    ensureLoop();
  }
  function stateKeyOf(view) {
    var d = view.dog;
    var b = view.behaviour || {};
    return [d.intent, d.posture, d.expression, d.spot, d.micro || "",
      d.clip || "", d.phase || "", b.step == null ? "" : b.step,
      d.activity ? d.activity.kind + ":" + (d.activity.route || "") : ""]
      .join("|");
  }
  function performanceOf(state) {
    var dog = state && state.dog && typeof state.dog === "object" ? state.dog : null;
    var perf = dog && dog.performance && typeof dog.performance === "object" ?
      dog.performance : null;
    return perf && typeof perf.id === "number" ? perf : null;
  }
  function animateForAction(action, state, beforeState) {
    if (!action || typeof action.type !== "string") return false;
    var rec = lastRec;
    if (!rec || typeof document === "undefined") {
      pendingAction = { action: action, state: state, beforeState: beforeState };
      return true;
    }
    var view = normalise(state);
    rec.baseClip = baseClipFor(view);
    var perf = performanceOf(state);
    var perfFresh = perf && perf.id !== rec.lastPerfId;
    var perfMatches = perfFresh && (perf.type === action.type ||
      (action.type === "play" && perf.type === "play") ||
      (action.type === "groom" && perf.type === "groom") ||
      (action.type === "train" && perf.type === "train") ||
      (action.type === "walk" && perf.type === "walk") ||
      (action.type === "feed" && perf.type === "feed") ||
      (action.type === "treat" && perf.type === "treat") ||
      (action.type === "water" && perf.type === "water") ||
      (action.type === "decorate" && perf.type === "decorate") ||
      (action.type === "returnVisit" && perf.type === "returnVisit"));
    if (perf && perf.id === rec.currentPerfId && perf.type === action.type &&
        animationBusy(rec)) {
      return rec.seq ? rec.seq.name : rec.play ? rec.play.name : true;
    }
    var p = perfMatches ? perf : null;
    var outcome = p ? p.outcome : null;
    var variant = p ? p.variant : null;
    var refusal = p ? p.refusal : null;
    var name = null;
    var opts = {};
    function play(n, o) { name = n; opts = o || {}; }
    var keyBits = [action.type, action.kind || action.cue || action.zone ||
      action.food || action.route || action.item || ""];
    opts.key = keyBits.join(":");
    if (p) {
      opts.perf = p;
      opts.variant = variant;
      opts.outcome = outcome;
      opts.cue = p.cue || action.cue || null;
      opts.route = p.route || action.route || null;
      opts.pace = p.pace || null;
      opts.events = p.events || null;
      if (p.item && has(ITEMS, p.item)) opts.item = p.item;
      var attempt = null;
      if (Array.isArray(p.phases)) {
        for (var phi = 0; phi < p.phases.length; phi++) {
          if (p.phases[phi].name === "attempt") attempt = p.phases[phi];
        }
      }
      if (attempt && typeof attempt.x === "number") opts.perfX = attempt.x;
    }
    switch (action.type) {
      case "pet": {
        var zones = { head: "petHead", ear: "petEar", side: "petSide",
          belly: "petBelly", paw: "petPaw", tail: "petTail" };
        if (view.dog.expression === "annoyed" && view.dog.intent !== "sleep") {
          play("refusePet", opts);
        } else if (view.dog.intent === "sleep") {
          play("dreamTwitch", opts);
        } else {
          play(zones[action.zone] || "petSide",
            Object.assign(opts, { durationMs: 2700 }));
        }
        break;
      }
      case "feed":
        play(refusal ? "refuseFood" : "eatFood",
          Object.assign(opts, { item: action.food || opts.item || "kibble" }));
        break;
      case "treat":
        if (variant === "timed-reward") play("praise", opts);
        else if (variant === "begging" || view.dog.posture === "beg") {
          play("treatCatch", opts);
        } else play("treatFloor", opts);
        break;
      case "water":
        play(outcome === "refusal" ? "refuseDrink" : "drink", opts);
        break;
      case "groom": {
        var kind = (p && p.groomKind) || action.kind || "brush";
        if (variant === "nails-too-tired") play("dreamTwitch", opts);
        else if (variant === "already-dry") play("refuseGroom", opts);
        else if (kind === "bath") play("bathSession", opts);
        else if (kind === "dry") play("drySession", opts);
        else if (kind === "paws") {
          play("pawWipeSession", Object.assign(opts, {
            cues: variant === "paws-muddy" ?
              [{ kind: "effect", name: "mud", opts: { count: 6 } }] : undefined
          }));
        } else if (kind === "nails") play("nailTrimSession", opts);
        else play("brushSession", opts);
        break;
      }
      case "call":
        if (view.dog.intent === "sleep") play("dreamTwitch", opts);
        else play("callCome", opts);
        break;
      case "rest":
        if (view.dog.intent === "play") play("bringToy", opts);
        else play("circleBed", opts);
        break;
      case "play": {
        var pk = action.kind || "fetch";
        if (variant === "too-tired") play("refusePlay", opts);
        else if (variant === "needs-out") play("waitDoor", opts);
        else if (variant === "watch") play("watch", opts);
        else if (variant === "drop") play("dropToy", opts);
        else if (pk === "tug") play("tugSession", opts);
        else if (pk === "puzzle") play("puzzleSession", opts);
        else if (pk === "hide") play("hideSeek", opts);
        else play("fetch", opts);
        break;
      }
      case "walk":
        if (outcome === "refusal" && variant === "rain") {
          play("waitDoor", Object.assign(opts, { durationMs: 2600,
            cues: [{ kind: "effect", name: "droplet", opts: { count: 7 } }] }));
        } else if (outcome === "refusal" && variant === "heat") {
          play("pant", Object.assign(opts, { durationMs: 2600 }));
        } else if (outcome === "refusal") play("refuseWalk", opts);
        else play("walkOuting", Object.assign(opts,
          { route: opts.route || action.route || "street" }));
        break;
      case "train": {
        var cueName = (p && p.cue) || action.cue || "sit";
        opts.cue = cueName;
        var trainMap = { name: "trainName", sit: "trainSit", paw: "trainPaw",
          spin: "trainSpin", roll: "trainRoll", come: "trainCome" };
        if (variant && /too-tired|needs-out/.test(variant)) {
          play(variant.indexOf("needs-out") >= 0 ? "waitDoor" : "dreamTwitch", opts);
        } else if (outcome === "partial" || /offered-paw/.test(variant || "")) {
          play(/offered-paw/.test(variant || "") ? "trainPaw" : "trainPartial", opts);
        } else if (outcome === "miss") play("trainMiss", opts);
        else play(trainMap[cueName] || "trainSit", opts);
        break;
      }
      case "praise":
        if (view.dog.intent === "sleep") play("dreamTwitch", opts);
        else play("praise", opts);
        break;
      case "decorate": {
        var item = (p && p.decorItem) || action.item || "";
        if (outcome === "partial" && /unchanged|unknown/.test(variant || "")) {
          play("investigateDecor", opts);
        } else if (action.value === false || /removed/.test(variant || "")) {
          play("investigateDecor", opts);
        } else if (item === "box") play("enterBox", opts);
        else if (item === "toyBox") play("noseToyBox", opts);
        else if (item === "plant") play("sniffPlant", opts);
        else if (item === "bowl") {
          play("waitBowl", Object.assign(opts, { durationMs: 2600 }));
        } else if (item === "rug") play("rollOver", opts);
        else if (item === "blanket" || item === "bedSpot") play("circleBed", opts);
        else play("investigateDecor", opts);
        break;
      }
      case "returnVisit":
        play("returnVisit", opts);
        break;
      default:
        play("headTilt", opts);
    }
    opts.action = true;
    if (action.type === "call" || action.type === "praise" ||
        action.type === "pet") opts.urgent = true;
    if (p) rec.lastPerfId = p.id;
    var result = requestClip(rec, name, opts);
    ensureLoop();
    return result === false ? false : name;
  }


  function clipNames() {
    var names = [];
    for (var k in manifest.clips) names.push(k);
    for (var s in SEQUENCES) if (!manifest.clips[s]) names.push(s);
    return names;
  }
  function perfPhase(rec) {
    var plan = rec.plan;
    if (!plan || !plan.perf || !Array.isArray(plan.perf.phases)) return null;
    var elapsed = (rec.time - plan.startedAt) * 1000;
    var at = 0;
    for (var i = 0; i < plan.perf.phases.length; i++) {
      var phase = plan.perf.phases[i];
      var dur = num(phase.durationMs, 0);
      if (elapsed < at + dur) {
        return { name: phase.name || null, index: i, atMs: at,
          durationMs: dur, elapsedMs: Math.round(elapsed) };
      }
      at += dur;
    }
    return { name: "done", index: plan.perf.phases.length, atMs: at,
      durationMs: 0, elapsedMs: Math.round(elapsed) };
  }
  BM.renderDog = updateDog;
  BM.updateDog = updateDog;
  BM.playClip = function (name, options) {
    if (!manifest) loadManifest();
    if (!clipExists(name)) return false;
    if (!lastRec || typeof document === "undefined") {
      pendingClip = { name: name, opts: options || {} };
      return true;
    }
    var playOpts = {};
    for (var k in options) playOpts[k] = options[k];
    playOpts.action = true;
    if (!playOpts.key) playOpts.key = name;
    var ok = requestClip(lastRec, name, playOpts);
    ensureLoop();
    return ok !== false;
  };
  BM.setIntent = function (intent, options) {
    var map = {
      idle: "idleStand", explore: "explore", watch: "watch",
      askOut: "askOut", beg: "beg", eat: "eatFood", drink: "drink",
      groomSelf: "groomSelf", groomed: "brush", bath: "bath",
      play: "playBow", fetch: "fetch", tug: "tug", puzzle: "puzzle",
      hide: "hide", seek: "seek", train: "train", rest: "idleLie",
      sleep: "sleep", walk: "walk", hike: "trot"
    };
    return BM.playClip(map[intent] || "idleStand", options || {});
  };
  BM.spawnItem = function (name, options) {
    if (!lastRec || typeof document === "undefined") return false;
    var itemOpts = {};
    for (var ik in options) itemOpts[ik] = options[ik];
    itemOpts.manual = true;
    var ok = spawnItemOn(lastRec, name, itemOpts);
    ensureLoop();
    return ok;
  };
  BM.spawnEffect = function (name, options) {
    if (!lastRec || typeof document === "undefined") return false;
    var fxOpts = {};
    for (var fk in options) fxOpts[fk] = options[fk];
    fxOpts.manual = true;
    var ok = spawnEffectOn(lastRec, name, fxOpts);
    ensureLoop();
    return ok;
  };
  BM.animateForAction = animateForAction;
  BM.setRootHandler = function (fn) {
    rootHandler = typeof fn === "function" ? fn : null;
    if (lastRec) {
      lastRec.lastRootSent = null;
      sendRoot(lastRec, true);
      computeTransform(lastRec);
      lastRec.forceDraw = true;
      draw(lastRec);
    }
  };
  BM.setRootBounds = function (minX, maxX) {
    var rec = lastRec;
    if (!rec || typeof minX !== "number" || typeof maxX !== "number" ||
        !isFinite(minX) || !isFinite(maxX)) return false;
    var lo = clamp(Math.min(minX, maxX), 0, 0.5);
    var hi = clamp(Math.max(minX, maxX), 0.5, 1);
    var changed = Math.abs(lo - rec.rootMin) > 0.0005 ||
      Math.abs(hi - rec.rootMax) > 0.0005;
    rec.rootMin = lo;
    rec.rootMax = hi;
    var clamped = clampRoot(rec, rec.rootX);
    if (rec.play && rec.play.targetX != null) {
      rec.play.targetX = clampRoot(rec, rec.play.targetX);
    }
    if (rec.plan) {
      for (var i = 0; i < rec.plan.steps.length; i++) {
        if (rec.plan.steps[i].targetX != null) {
          rec.plan.steps[i].targetX =
            clampRoot(rec, rec.plan.steps[i].targetX);
        }
      }
    }
    if (Math.abs(clamped - rec.rootX) > 0.0005) {
      rec.rootX = clamped;
      rec.rootVel = 0;
      rec.accel = 0;
      sendRoot(rec, true);
      rec.forceDraw = true;
      ensureLoop();
    } else if (changed) {
      rec.forceDraw = true;
    }
    return true;
  };
  BM.getAnimationState = function () {
    var rec = lastRec;
    return {
      clip: rec ? (rec.plan ? rec.plan.name :
        rec.play ? rec.play.name : null) : null,
      stepClip: rec && rec.play ? rec.play.name : null,
      logicalClip: rec && rec.play ? logicalOf(rec.play.name) : null,
      variant: rec && rec.play ? variantLetter(rec.play.clip) : "",
      anchor: rec ? rec.anchor || null : null,
      activeScale: rec ? r3(num(rec.corrScale, 1)) : 1,
      frame: rec && rec.play ? rec.play.frame : 0,
      frameCount: rec && rec.play ? rec.play.clip.frames.length : 0,
      pose: rec ? rec.pose : "stand",
      entryPose: rec && rec.play ? rec.play.clip.entry : null,
      exitPose: rec && rec.play ? rec.play.clip.exit : null,
      family: rec && rec.play ? rec.play.clip.family : null,
      bridge: !!(rec && rec.play && rec.play.step.bridge),
      planSteps: rec && rec.plan
        ? rec.plan.steps.map(function (s) { return s.name; }) : [],
      planIndex: rec && rec.plan ? rec.plan.i : -1,
      rootX: rec ? r3(rec.rootX) : 0.5,
      rootVelocity: rec ? r3(rec.rootVel) : 0,
      rotation: rec ? r3(rec.lastRot || 0) : 0,
      facing: rec ? rec.facing : 1,
      visualFacing: rec ? rec.visualFacing : 1,
      turning: !!(rec && rec.turn),
      gait: rec ? rec.gait : "idle",
      stage: rec ? rec.stageName : "puppy",
      intent: rec ? rec.intent : "idle",
      items: rec ? rec.items.length : 0,
      effects: rec ? rec.particles.length : 0,
      activeItems: rec ? rec.items.length : 0,
      activeEffects: rec ? rec.particles.length : 0,
      quality: rec ? rec.quality : 0,
      renderScale: rec ? r3(rec.dogScale) : 1,
      mainScale: rec ? r3(rec.dpr) : 1,
      mountW: rec ? r3(rec.mountW) : 0,
      mountH: rec ? r3(rec.mountH) : 0,
      unitW: rec ? r3(rec.unitW) : 0,
      unitH: rec ? r3(rec.unitH) : 0,
      originX: rec ? r3(rec.originX) : 0,
      originY: rec ? r3(rec.originY) : 0,
      layerW: rec ? r3(rec.layerW) : 0,
      rootMin: rec ? r3(rec.rootMin) : 0.26,
      rootMax: rec ? r3(rec.rootMax) : 0.74,
      scaleX: rec ? r3(rec.view.scaleX) : 1,
      scaleY: rec ? r3(rec.view.scaleY) : 1,
      cell: rec && rec.frameCurr && sheetGeom(rec.frameCurr.key)
        ? r3(sheetGeom(rec.frameCurr.key).cellW) : null,
      cellH: rec && rec.frameCurr && sheetGeom(rec.frameCurr.key)
        ? r3(sheetGeom(rec.frameCurr.key).cellH) : null,
      workEma: rec ? r3(rec.workEma) : 0,
      frameEma: rec ? r3(rec.frameEma) : 0,
      busy: rec ? animationBusy(rec) : false,
      busyKey: rec ? busyKey(rec) : null,
      queued: rec && rec.queued ? rec.queued.key : null,
      pendingSwitch: rec && rec.pendingSwitch ? rec.pendingSwitch.key : null,
      performanceId: rec ? rec.currentPerfId || null : null,
      currentPerformanceId: rec ? rec.currentPerfId || null : null,
      performancePhase: rec ? perfPhase(rec) : null,
      manifestReady: manifestReady,
      hints: rec && rec.hints ? {
        pace: r3(rec.hints.pace), gait: rec.hints.gait || null,
        headHeight: r3(rec.hints.headHeight),
        micro: rec.hints.micro || null,
        phase: rec.hints.phase || null, fatigue: r3(rec.hints.fatigue)
      } : null,
      clips: clipNames(),
      clipNames: clipNames()
    };
  };
  BM.animationBusy = function () {
    return lastRec ? animationBusy(lastRec) : false;
  };
  BM.isAnimationBusy = BM.animationBusy;
  BM.isBusy = BM.animationBusy;
  BM.onAnimationDone = function (cb) {
    if (typeof cb !== "function") return function () { };
    doneCallbacks.push(cb);
    return function () {
      var i = doneCallbacks.indexOf(cb);
      if (i >= 0) doneCallbacks.splice(i, 1);
    };
  };
  BM.currentSequenceKey = function () {
    return lastRec ? busyKey(lastRec) : null;
  };
  BM.bridgePath = function (fromPose, toPose) {
    if (!manifest) loadManifest();
    return bridgePath(fromPose, toPose);
  };
  BM.animationCoverage = function () {
    var out = {};
    for (var k in COVERAGE) {
      out[k] = {
        clip: COVERAGE[k].clip,
        items: COVERAGE[k].items.slice(),
        effects: COVERAGE[k].effects.slice()
      };
    }
    return out;
  };
  BM.animationClips = function () {
    if (!manifest) loadManifest();
    var out = {};
    for (var k in manifest.clips) {
      var c = manifest.clips[k];
      out[k] = { frames: c.frames.length, durationMs: c.dur,
        loop: c.loop, gait: c.gait, family: c.family,
        entry: c.entry, exit: c.exit, bridge: c.bridge,
        tongue: c.tongue, interruptible: c.interruptible,
        variantOf: c.variantOf, variant: variantLetter(c),
        weight: c.weight, tags: c.tags.slice(), fps: r3(c.fps),
        scale: c.scale };
    }
    for (var s in SEQUENCES) {
      if (!out[s]) out[s] = { frames: 0, steps: SEQUENCES[s]({}).length,
        loop: "sequence", gait: null };
    }
    return out;
  };
  BM.seedRandom = function (seed) {
    var value = 0;
    if (typeof seed === "number" && isFinite(seed)) {
      value = Math.floor(Math.abs(seed)) >>> 0;
    } else {
      var text = String(seed == null ? "" : seed);
      for (var i = 0; i < text.length; i++) {
        value = (Math.imul(value, 31) + text.charCodeAt(i)) >>> 0;
      }
    }
    rngState = value || 0x9E3779B9;
    return rngState;
  };
  BM.graphInfo = function () {
    if (!manifest) loadManifest();
    var rec = lastRec;
    var baseClips = 0;
    var variantClips = 0;
    var paintedFps = {};
    var name;
    for (name in manifest.clips) {
      var clip = manifest.clips[name];
      if (clip.variantOf) variantClips++;
      else baseClips++;
    }
    for (name in logicalVariants) {
      var entry = {};
      if (manifest.clips[name]) entry.base = r3(manifest.clips[name].fps);
      var variants = logicalVariants[name];
      for (var i = 0; i < variants.length; i++) {
        var variant = manifest.clips[variants[i]];
        if (variant) entry["@" + variantLetter(variant)] = r3(variant.fps);
      }
      paintedFps[name] = entry;
    }
    var transitEdges = 0;
    for (var e = 0; e < graphEdges.length; e++) {
      if (graphEdges[e].transit) transitEdges++;
    }
    var bounds = rec ? rootBounds(rec) : [0.26, 0.74];
    return {
      version: manifest.version,
      manifestReady: manifestReady,
      packsLoaded: packStats.loaded.slice(),
      packsFailed: packStats.failed.slice(),
      packsSkippedEntries: packStats.skipped + declaredSkipped,
      packsDuplicateEntries: packStats.duplicates,
      anchors: Object.keys(anchorsById).length,
      edges: graphEdges.length,
      transitEdges: transitEdges,
      syncPoints: syncTotal,
      clips: baseClips + variantClips,
      baseClips: baseClips,
      variantClips: variantClips,
      logicalClips: Object.keys(logicalVariants).length,
      denseEdges: denseEdgeCount,
      paintedFps: paintedFps,
      residentSheets: residentSheetKeys(),
      residentBytes: residentBytes(),
      sheetCap: MAX_DOG_SHEETS,
      byteCap: MAX_DOG_BYTES,
      quality: rec ? rec.quality : 0,
      history: rec && rec.history
        ? rec.history.slice(-16).map(function (item) { return item.id; })
        : [],
      current: rec ? {
        clip: rec.play ? rec.play.name : null,
        logical: rec.play ? logicalOf(rec.play.name) : null,
        variant: rec.play ? variantLetter(rec.play.clip) : "",
        anchor: rec.anchor || null,
        scale: r3(num(rec.corrScale, 1)),
        targetScale: r3(num(rec.corrScaleTarget, 1)),
        offset: [r3((rec.corrOffset || [0, 0])[0]),
          r3((rec.corrOffset || [0, 0])[1])],
        bounds: [r3(bounds[0]), r3(bounds[1])]
      } : null,
      lastRoute: rec ? rec.lastRoute : null,
      lastSwitch: rec ? rec.lastSwitch : null
    };
  };
  loadManifest();
  if (typeof module !== "undefined" && module.exports) module.exports = BM;
})();
