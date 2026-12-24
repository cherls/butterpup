(function () {
  var root = typeof window !== "undefined" ? window : globalThis;
  var BM = root.BM || (root.BM = {});
  var store = typeof WeakMap !== "undefined" ? new WeakMap() : null;

  var CSS = [
    ".bmr{position:absolute;inset:0;overflow:hidden;pointer-events:none;container-type:size;background:radial-gradient(46% 52% at 78% 30%,rgba(255,236,196,.95),rgba(255,236,196,0) 70%),linear-gradient(180deg,#f3dfc2 0%,#ecd2ae 58%,#c98f5c 58.5%,#a96f3e 100%)}",
    ".bmr-stage{position:absolute;inset:0}",
    ".bmr-room{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 64%;display:block;user-select:none;-webkit-user-drag:none}",
    ".bmr-room.bmr-missing{display:none}",
    "@container (max-aspect-ratio:4/5){.bmr-room{object-position:46% 62%}}",
    "@container (min-aspect-ratio:7/5){.bmr-room{object-position:50% 72%}}",
    ".bmr-prop{position:absolute;transform:translateX(-50%) translateY(10px) scale(.94);opacity:0;visibility:hidden;transition:opacity .5s ease,visibility 0s linear .58s,transform .62s cubic-bezier(.34,1.35,.45,1)}",
    ".bmr-prop.bmr-on{transform:translateX(-50%) translateY(0) scale(1);opacity:1;visibility:visible;transition:opacity .45s ease,visibility 0s,transform .62s cubic-bezier(.34,1.35,.45,1)}",
    ".bmr-prop::before{content:'';position:absolute;left:3%;right:3%;bottom:-3%;height:13%;max-height:30px;border-radius:50%;background:radial-gradient(50% 50% at 50% 50%,var(--bmr-shadow,rgba(59,36,20,.42)),rgba(59,36,20,0) 72%);filter:blur(5px);opacity:var(--bmr-shadow-o,1);z-index:0;transform-origin:50% 50%;transition:opacity .45s ease,transform .62s ease}",
    ".bmr-prop.bmr-enter{animation:bmr-enter .68s cubic-bezier(.34,1.3,.45,1) both}",
    ".bmr-prop.bmr-leave{animation:bmr-leave .56s ease both}",
    ".bmr-prop.bmr-hop{animation:bmr-hop .62s cubic-bezier(.34,1.25,.45,1) both}",
    ".bmr-prop.bmr-bed-move{animation:bmr-bed-arc .86s cubic-bezier(.45,.05,.25,1) both}",
    ".bmr-prop.bmr-enter::before{animation:bmr-shadow-in .68s ease both}",
    ".bmr-prop.bmr-leave::before{animation:bmr-shadow-out .56s ease both}",
    ".bmr-prop.bmr-hop::before,.bmr-prop.bmr-bed-move::before{animation:bmr-shadow-lift .82s ease both}",
    ".bmr-souvenir.bmr-enter{animation:bmr-enter .68s cubic-bezier(.34,1.3,.45,1) both}",
    ".bmr-souvenir.bmr-leave{animation:bmr-leave .56s ease both}",
    ".bmr-bed>.bmr-blanket.bmr-blanket-enter{animation:bmr-blanket-enter .68s cubic-bezier(.34,1.3,.45,1) both}",
    ".bmr-bed>.bmr-blanket.bmr-blanket-leave{animation:bmr-blanket-leave .56s ease both}",
    ".bmr-plant.bmr-on>img{transform-origin:50% 96%;animation:bmr-plant-sway 5.6s ease-in-out infinite alternate}",
    ".bmr-bowl::after{content:'';position:absolute;left:24%;right:24%;top:16%;height:20%;border-radius:50%;z-index:2;pointer-events:none;background:radial-gradient(50% 50% at 38% 42%,rgba(255,255,255,.92),rgba(168,216,238,.52) 46%,rgba(168,216,238,0) 74%);opacity:0;transform:translateX(-4%) scaleX(.86);transition:opacity .5s ease}",
    ".bmr-bowl.bmr-on::after{opacity:.82;animation:bmr-water 2.8s ease-in-out infinite alternate}",
    ".bmr-toybox.bmr-on>img{transform-origin:50% 96%;animation:bmr-toybox-bob 4.4s ease-in-out infinite}",
    ".bmr-toybox::after{content:'';position:absolute;right:13%;top:4%;width:17%;aspect-ratio:1;border-radius:50%;z-index:2;pointer-events:none;background:radial-gradient(circle at 34% 30%,rgba(255,255,255,.9),rgba(255,255,255,0) 34%),linear-gradient(135deg,#e88a6a,#c4553b);box-shadow:inset -3px -4px 6px rgba(90,40,24,.28),0 3px 5px rgba(59,36,20,.22);opacity:0;transform:translateY(8px) scale(.8);transition:opacity .45s ease,transform .55s cubic-bezier(.34,1.35,.45,1)}",
    ".bmr-toybox.bmr-on::after{opacity:1;transform:translateY(0) scale(1);animation:bmr-toy-bob 2.7s ease-in-out infinite}",
    ".bmr-ball.bmr-on>img{transform-origin:50% 92%;animation:bmr-ball-bob 2.4s ease-in-out infinite}",
    ".bmr-rope.bmr-on>img,.bmr-puzzle.bmr-on>img{transform-origin:50% 92%;animation:bmr-toy-wiggle 3.1s ease-in-out infinite}",
    ".bmr-box.bmr-on>img{transform-origin:50% 96%}",
    ".bmr-prop>img{position:relative;z-index:1;display:block;width:100%;height:auto;user-select:none;-webkit-user-drag:none;filter:var(--bmr-prop-filter,none) drop-shadow(0 3px 3px rgba(59,36,20,.18))}",
    ".bmr-prop.bmr-missing,.bmr-bed>.bmr-blanket.bmr-missing,.bmr-souvenir.bmr-missing{opacity:0 !important;visibility:hidden !important}",
    ".bmr-rug{left:48%;bottom:1.5%;width:59%;z-index:2}",
    ".bmr-rug>img{transform:scaleY(.68);transform-origin:50% 100%}",
    ".bmr-rug::before{left:8%;right:8%;bottom:2%;height:10%;opacity:.55}",
    ".bmr-plant{left:10%;bottom:4%;width:10.5%;z-index:3}",
    ".bmr-box{left:24.5%;bottom:1.8%;width:15%;z-index:6}",
    ".bmr-toybox{left:89.5%;bottom:4.5%;width:17%;z-index:4}",
    ".bmr-bed{left:66%;bottom:4.5%;width:32%;z-index:5}",
    ".bmr-bowl{left:91.5%;bottom:1.6%;width:14%;z-index:8}",
    ".bmr-ball{left:59%;bottom:2%;width:9%;z-index:9}",
    ".bmr-rope{left:50%;bottom:2.2%;width:17%;z-index:9}",
    ".bmr-puzzle{left:50%;bottom:2.2%;width:15%;z-index:9}",
    ".bmr-bed,.bmr-ball,.bmr-rope,.bmr-puzzle{transition:opacity .5s ease,visibility 0s linear .58s,transform .62s cubic-bezier(.34,1.35,.45,1),left .82s cubic-bezier(.45,.05,.25,1),bottom .82s cubic-bezier(.45,.05,.25,1),width .82s cubic-bezier(.45,.05,.25,1)}",
    ".bmr-bed.bmr-on,.bmr-ball.bmr-on,.bmr-rope.bmr-on,.bmr-puzzle.bmr-on{transition:opacity .45s ease,visibility 0s,transform .62s cubic-bezier(.34,1.35,.45,1),left .82s cubic-bezier(.45,.05,.25,1),bottom .82s cubic-bezier(.45,.05,.25,1),width .82s cubic-bezier(.45,.05,.25,1)}",
    ".bmr-bed>.bmr-blanket{position:absolute;right:1%;bottom:-7%;width:38%;z-index:2;display:block;height:auto;transform:rotate(7deg) translateY(12px) scale(.92);opacity:0;visibility:hidden;transition:opacity .5s ease,visibility 0s linear .58s,transform .62s cubic-bezier(.34,1.35,.45,1);filter:drop-shadow(0 4px 4px rgba(59,36,20,.25));user-select:none;-webkit-user-drag:none}",
    ".bmr-bed>.bmr-blanket.bmr-on{transform:rotate(3deg) translateY(0) scale(1);opacity:1;visibility:visible;transition:opacity .45s ease,visibility 0s,transform .62s cubic-bezier(.34,1.35,.45,1)}",
    ".bmr-souvenir{position:absolute;z-index:6;transform:translateX(-50%) translateY(10px) scale(.92);opacity:0;visibility:hidden;transition:opacity .5s ease,visibility 0s linear .58s,transform .62s cubic-bezier(.34,1.35,.45,1);filter:drop-shadow(0 3px 3px rgba(59,36,20,.3))}",
    ".bmr-souvenir.bmr-on{transform:translateX(-50%) translateY(0) scale(1);opacity:1;visibility:visible;transition:opacity .45s ease,visibility 0s,transform .62s cubic-bezier(.34,1.35,.45,1)}",
    ".bmr-souvenir::before{content:'';position:absolute;left:4%;right:4%;bottom:-4%;height:14%;border-radius:50%;background:radial-gradient(50% 50% at 50% 50%,rgba(59,36,20,.4),rgba(59,36,20,0) 72%);filter:blur(4px)}",
    ".bmr-souvenir>img{position:relative;display:block;width:100%;height:auto;user-select:none;-webkit-user-drag:none}",
    ".bmr-stick{left:38%;bottom:2%;width:7%}",
    ".bmr-leaf{left:46.5%;bottom:1.6%;width:11%}",
    ".bmr-shaft{position:absolute;left:28%;top:2%;width:70%;height:94%;z-index:10;clip-path:polygon(50% 6.4%,95.7% 6.4%,65.7% 87.2%,5.7% 95.7%);mix-blend-mode:screen;filter:blur(10px);opacity:0;animation:bmr-light-drift 11s ease-in-out infinite alternate}",
    ".bmr-patch{position:absolute;left:34%;bottom:6%;width:58%;height:24%;z-index:10;border-radius:50%;transform:rotate(-6deg);mix-blend-mode:screen;filter:blur(8px);opacity:0;animation:bmr-patch-drift 13s ease-in-out infinite alternate}",
    ".bmr-lamp{position:absolute;left:0;top:0;width:38%;height:44%;z-index:14;border-radius:50%;background:radial-gradient(50% 50% at 42% 42%,rgba(255,220,160,.95),rgba(255,190,110,.5) 38%,rgba(255,180,95,.16) 62%,rgba(255,180,95,0) 76%);mix-blend-mode:screen;filter:blur(4px);opacity:0}",
    ".bmr-tint{position:absolute;inset:0;z-index:11}",
    ".bmr-season{position:absolute;inset:0;z-index:11}",
    ".bmr-night{position:absolute;left:30%;top:0;width:70%;height:62%;z-index:13;overflow:hidden;opacity:0;-webkit-mask-image:linear-gradient(90deg,transparent,#000 14%);mask-image:linear-gradient(90deg,transparent,#000 14%);background:radial-gradient(circle at 82% 16%,rgba(246,240,214,.95) 0 14px,rgba(246,240,214,.35) 22px,rgba(246,240,214,0) 46px),radial-gradient(circle at 18% 22%,rgba(255,255,255,.9) 0 1.3px,transparent 2.4px),radial-gradient(circle at 38% 12%,rgba(255,255,255,.8) 0 1.1px,transparent 2.2px),radial-gradient(circle at 56% 28%,rgba(255,255,255,.85) 0 1.4px,transparent 2.6px),radial-gradient(circle at 68% 10%,rgba(255,255,255,.75) 0 1px,transparent 2px),radial-gradient(circle at 92% 38%,rgba(255,255,255,.8) 0 1.2px,transparent 2.3px),radial-gradient(circle at 28% 44%,rgba(255,255,255,.55) 0 1px,transparent 2px),linear-gradient(180deg,rgba(8,16,46,.9),rgba(16,30,72,.84) 55%,rgba(24,38,80,.78)),linear-gradient(90deg,rgba(10,18,48,0),rgba(10,18,48,.55) 16%,rgba(10,18,48,0) 34%)}",
    ".bmr-window{position:absolute;left:32%;top:3%;width:68%;height:61%;z-index:15;overflow:hidden;border-radius:4px;clip-path:inset(0 round 4px);opacity:0;visibility:hidden;transition:opacity .9s ease,visibility 0s linear .9s}",
    ".bmr-window.bmr-on{opacity:1;visibility:visible;transition:opacity .9s ease,visibility 0s}",
    ".bmr-window[data-p='rainLayer']{background:linear-gradient(180deg,rgba(96,118,138,.34),rgba(96,118,138,.22));-webkit-mask-image:linear-gradient(90deg,transparent,#000 9%),linear-gradient(180deg,#000 90%,transparent);-webkit-mask-composite:source-in;mask-image:linear-gradient(90deg,transparent,#000 9%),linear-gradient(180deg,#000 90%,transparent);mask-composite:intersect}",
    ".bmr-window[data-p='snowLayer']{background:linear-gradient(180deg,rgba(218,234,246,.36),rgba(228,240,250,.26));-webkit-mask-image:linear-gradient(90deg,transparent,#000 9%);mask-image:linear-gradient(90deg,transparent,#000 9%)}",
    ".bmr-window[data-p='petalLayer']{background:linear-gradient(180deg,rgba(255,244,220,.10),rgba(255,244,220,0))}",
    ".bmr-droplets{position:absolute;inset:0;background-image:radial-gradient(circle at 18% 24%,rgba(235,246,252,.9) 0 1.6px,transparent 2.6px),radial-gradient(circle at 42% 58%,rgba(235,246,252,.85) 0 2px,transparent 3.2px),radial-gradient(circle at 68% 32%,rgba(235,246,252,.9) 0 1.5px,transparent 2.5px),radial-gradient(circle at 84% 70%,rgba(235,246,252,.8) 0 2.2px,transparent 3.4px),radial-gradient(circle at 30% 82%,rgba(235,246,252,.8) 0 1.7px,transparent 2.8px),radial-gradient(circle at 56% 14%,rgba(235,246,252,.85) 0 1.4px,transparent 2.4px);background-size:120px 150px,170px 190px,140px 160px,190px 210px,150px 180px,110px 140px}",
    ".bmr-rain-drop{position:absolute;top:-14%;width:2px;height:15%;border-radius:2px;background:linear-gradient(180deg,rgba(210,232,246,0),rgba(210,232,246,.85));transform:rotate(11deg);animation:bmr-rainfall .72s linear infinite}",
    ".bmr-snow-flake{position:absolute;top:-6%;border-radius:50%;background:rgba(255,255,255,.94);box-shadow:0 0 4px rgba(255,255,255,.8);animation:bmr-snowfall linear infinite}",
    ".bmr-petal{position:absolute;top:-6%;width:7px;height:5px;border-radius:70% 30% 70% 30%;animation:bmr-petals linear infinite}",
    ".bmr-shimmer{position:absolute;left:52%;top:34%;width:46%;height:58%;z-index:14;opacity:0;visibility:hidden;transition:opacity .9s ease,visibility 0s linear .9s;background:repeating-linear-gradient(96deg,rgba(255,255,255,0) 0 16px,rgba(255,244,214,.32) 20px,rgba(255,255,255,0) 30px);-webkit-mask-image:radial-gradient(60% 60% at 55% 45%,#000 30%,transparent 78%);mask-image:radial-gradient(60% 60% at 55% 45%,#000 30%,transparent 78%);filter:blur(2px);animation:bmr-shimmer 2.6s ease-in-out infinite alternate}",
    ".bmr-shimmer.bmr-on{opacity:1;visibility:visible;transition:opacity .9s ease,visibility 0s}",
    ".bmr-dust{position:absolute;inset:0;z-index:15;opacity:0}",
    ".bmr-dust span{position:absolute;width:3px;height:3px;border-radius:50%;background:rgba(255,242,216,.9);animation:bmr-dust 7s ease-in-out infinite alternate}",
    ".bmr-vignette{position:absolute;inset:0;z-index:16;background:radial-gradient(88% 82% at 50% 42%,rgba(59,36,20,0) 68%,rgba(59,36,20,.13) 100%)}",
    "@keyframes bmr-rainfall{from{transform:translate3d(0,0,0) rotate(11deg)}to{transform:translate3d(-26px,340px,0) rotate(11deg);transform:translate3d(-26px,78cqh,0) rotate(11deg)}}",
    "@keyframes bmr-snowfall{0%{transform:translate3d(0,0,0)}50%{transform:translate3d(-12px,150px,0);transform:translate3d(-12px,36cqh,0)}100%{transform:translate3d(6px,320px,0);transform:translate3d(6px,72cqh,0)}}",
    "@keyframes bmr-petals{0%{transform:translate3d(0,0,0) rotate(0deg)}50%{transform:translate3d(-18px,150px,0) rotate(150deg);transform:translate3d(-18px,36cqh,0) rotate(150deg)}100%{transform:translate3d(4px,320px,0) rotate(310deg);transform:translate3d(4px,72cqh,0) rotate(310deg)}}",
    "@keyframes bmr-shimmer{from{transform:translateY(7px) skewX(-2deg)}to{transform:translateY(-9px) skewX(2.5deg)}}",
    "@keyframes bmr-dust{from{transform:translateY(5px);opacity:.15}to{transform:translateY(-11px);opacity:.75}}",
    ".bmr-route{position:absolute;inset:0;z-index:17;overflow:hidden;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .7s ease,visibility 0s linear .7s}",
    ".bmr-route.bmr-on{opacity:1;visibility:visible;transition:opacity .7s ease,visibility 0s}",
    ".bmr-route-bit{position:absolute;width:9px;height:6px;border-radius:80% 20% 80% 20%;opacity:0;animation:bmr-route-drift linear infinite}",
    ".bmr[data-route='street'] .bmr-route-bit{width:7px;height:7px;border-radius:50%;background:rgba(255,246,220,.9);box-shadow:0 0 8px rgba(255,230,180,.75)}",
    ".bmr[data-route='park'] .bmr-route-bit{background:rgba(116,170,86,.92)}",
    ".bmr[data-route='trail'] .bmr-route-bit{background:rgba(196,124,58,.94)}",
    ".bmr[data-route='stream'] .bmr-route-bit{width:6px;height:9px;border-radius:60% 60% 70% 70%;background:rgba(190,232,250,.95);box-shadow:0 0 9px rgba(150,215,245,.8)}",
    ".bmr-route-ring{position:absolute;width:54px;height:16px;border:2px solid rgba(190,232,250,.75);border-radius:50%;opacity:0;transform:translateX(-50%) scale(.35);animation:bmr-route-ring 2.2s ease-out infinite}",
    ".bmr[data-route='street'] .bmr-route-ring{border-color:rgba(205,226,238,.5);animation-duration:3s}",
    ".bmr[data-route='park'] .bmr-route-ring,.bmr[data-route='trail'] .bmr-route-ring{display:none}",
    "@keyframes bmr-enter{0%{transform:translateX(-50%) translateY(18px) scale(.88) rotate(-1.4deg);opacity:0}52%{transform:translateX(-50%) translateY(-8px) scale(1.035) rotate(.7deg);opacity:1}74%{transform:translateX(-50%) translateY(2px) scale(.99) rotate(-.25deg);opacity:1}100%{transform:translateX(-50%) translateY(0) scale(1) rotate(0deg);opacity:1}}",
    "@keyframes bmr-leave{0%{transform:translateX(-50%) translateY(0) scale(1) rotate(0deg);opacity:1}34%{transform:translateX(-50%) translateY(-6px) scale(1.025) rotate(.6deg);opacity:1}100%{transform:translateX(-50%) translateY(16px) scale(.88) rotate(-1deg);opacity:0}}",
    "@keyframes bmr-hop{0%{transform:translateX(-50%) translateY(0) scale(1,1) rotate(0deg)}38%{transform:translateX(-50%) translateY(-16px) scale(.97,1.04) rotate(-2deg)}68%{transform:translateX(-50%) translateY(1px) scale(1.04,.94) rotate(1deg)}100%{transform:translateX(-50%) translateY(0) scale(1,1) rotate(0deg)}}",
    "@keyframes bmr-bed-arc{0%{transform:translateX(-50%) translateY(0) scale(1) rotate(0deg)}42%{transform:translateX(-50%) translateY(-22px) scale(1.025) rotate(-1.1deg)}72%{transform:translateX(-50%) translateY(3px) scale(.995,.97) rotate(.45deg)}100%{transform:translateX(-50%) translateY(0) scale(1) rotate(0deg)}}",
    "@keyframes bmr-blanket-enter{0%{transform:rotate(9deg) translateY(16px) scale(.88);opacity:0}55%{transform:rotate(1deg) translateY(-6px) scale(1.04);opacity:1}100%{transform:rotate(3deg) translateY(0) scale(1);opacity:1}}",
    "@keyframes bmr-blanket-leave{0%{transform:rotate(3deg) translateY(0) scale(1);opacity:1}36%{transform:rotate(1deg) translateY(-5px) scale(1.03);opacity:1}100%{transform:rotate(8deg) translateY(14px) scale(.9);opacity:0}}",
    "@keyframes bmr-shadow-in{0%{opacity:0;transform:scaleX(.55)}55%{opacity:.55;transform:scaleX(.86)}100%{opacity:1;transform:scaleX(1)}}",
    "@keyframes bmr-shadow-out{0%{opacity:1;transform:scaleX(1)}100%{opacity:0;transform:scaleX(.55)}}",
    "@keyframes bmr-shadow-lift{0%,100%{opacity:1;transform:scaleX(1)}42%{opacity:.48;transform:scaleX(.78)}72%{opacity:.92;transform:scaleX(1.05)}}",
    "@keyframes bmr-plant-sway{from{transform:rotate(-1.15deg)}to{transform:rotate(1.25deg)}}",
    "@keyframes bmr-water{from{transform:translateX(-5%) scaleX(.84);opacity:.55}to{transform:translateX(5%) scaleX(1.04);opacity:.95}}",
    "@keyframes bmr-toybox-bob{0%,100%{transform:translateY(0) scale(1,1)}50%{transform:translateY(-1.2%) scale(.998,1.008)}}",
    "@keyframes bmr-toy-bob{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-7px) rotate(5deg)}}",
    "@keyframes bmr-ball-bob{0%,100%{transform:translateY(0) rotate(0deg) scale(1,1)}42%{transform:translateY(-9%) rotate(14deg) scale(.98,1.03)}68%{transform:translateY(1%) rotate(3deg) scale(1.04,.94)}}",
    "@keyframes bmr-toy-wiggle{0%,100%{transform:rotate(-1deg) translateY(0)}50%{transform:rotate(1.2deg) translateY(-1.5%)}}",
    "@keyframes bmr-light-drift{from{transform:translateX(-1.4%) skewX(-1deg)}to{transform:translateX(1.6%) skewX(1.2deg)}}",
    "@keyframes bmr-patch-drift{from{transform:rotate(-6deg) translateX(-2%) scaleX(.96)}to{transform:rotate(-4.5deg) translateX(2.5%) scaleX(1.05)}}",
    "@keyframes bmr-route-drift{0%{transform:translate3d(28px,-18px,0) rotate(0deg);opacity:0}14%{opacity:.92}82%{opacity:.85}100%{transform:translate3d(-150px,120px,0) rotate(300deg);opacity:0}}",
    "@keyframes bmr-route-ring{0%{transform:translateX(-50%) scale(.32);opacity:0}28%{opacity:.85}100%{transform:translateX(-50%) scale(1.45);opacity:0}}",
    ".bmr-window:not(.bmr-on) *,.bmr-route:not(.bmr-on) *,.bmr-dust:not(.bmr-on) span{animation-play-state:paused}",
    ".bmr-paused .bmr-plant>img,.bmr-paused .bmr-bowl::after,.bmr-paused .bmr-toybox>img,.bmr-paused .bmr-toybox::after,.bmr-paused .bmr-ball>img,.bmr-paused .bmr-rope>img,.bmr-paused .bmr-puzzle>img,.bmr-paused .bmr-shaft,.bmr-paused .bmr-patch,.bmr-paused .bmr-shimmer,.bmr-paused .bmr-dust span{animation-play-state:paused}",
    ".bmr-hidden *{animation-play-state:paused !important}",
    "@media (prefers-reduced-motion: reduce){.bmr *{animation:none !important;transition:none !important}.bmr-route-bit{opacity:.45}.bmr-route-ring{opacity:.35;transform:translateX(-50%) scale(1)}}"
  ].join("\n");

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function rgba(c, a) {
    return "rgba(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + "," + clamp(Math.round(a * 100) / 100, 0, 1).toFixed(2) + ")";
  }
  function mixC(a, b, t) {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }
  function present(room, key) {
    if (!(key in room)) return true;
    var value = room[key];
    return value !== false && value !== null && value !== 0 && value !== "" && value !== "none";
  }

  var PHASES = [
    [0, 0.72, 0.92, 0.04, -2, [255, 190, 122], 0.12, 0.06, 0.9, [255, 205, 150], 0.94],
    [5, 0.74, 0.94, 0.04, -2, [255, 196, 132], 0.11, 0.08, 0.85, [255, 210, 160], 0.88],
    [7, 0.96, 1.08, 0.11, 0, [255, 170, 92], 0.07, 0.42, 0.25, [255, 190, 120], 0.12],
    [9.5, 1.0, 1.01, 0, 0, [255, 228, 178], 0, 0.38, 0, [255, 232, 186], 0],
    [15, 1.0, 1.01, 0, 0, [255, 220, 168], 0, 0.36, 0, [255, 226, 176], 0],
    [17.5, 0.97, 1.12, 0.12, -1, [255, 146, 76], 0.07, 0.48, 0.3, [255, 162, 92], 0.08],
    [19, 0.82, 1.02, 0.09, -3, [216, 154, 112], 0.1, 0.16, 0.65, [242, 182, 140], 0.55],
    [20.5, 0.72, 0.92, 0.04, -2, [255, 190, 122], 0.12, 0.06, 0.9, [255, 205, 150], 0.94],
    [24, 0.72, 0.92, 0.04, -2, [255, 190, 122], 0.12, 0.06, 0.9, [255, 205, 150], 0.94]
  ];

  function phaseAt(hour) {
    var i = 0;
    while (i < PHASES.length - 2 && hour > PHASES[i + 1][0]) i++;
    var a = PHASES[i], b = PHASES[i + 1];
    var t = clamp((hour - a[0]) / Math.max(0.01, b[0] - a[0]), 0, 1);
    return {
      bright: lerp(a[1], b[1], t),
      sat: lerp(a[2], b[2], t),
      sepia: lerp(a[3], b[3], t),
      hue: lerp(a[4], b[4], t),
      tint: mixC(a[5], b[5], t),
      tintA: lerp(a[6], b[6], t),
      shaft: lerp(a[7], b[7], t),
      lamp: lerp(a[8], b[8], t),
      light: mixC(a[9], b[9], t),
      night: lerp(a[10], b[10], t)
    };
  }

  function phaseName(hour) {
    if (hour < 5.5 || hour >= 20) return "night";
    if (hour < 8) return "dawn";
    if (hour < 16.5) return "day";
    if (hour < 18.75) return "evening";
    return "dusk";
  }

  var SEASON_WASH = {
    spring: [[150, 200, 130], 0.04],
    summer: [[255, 210, 120], 0.03],
    autumn: [[210, 120, 50], 0.06],
    winter: [[190, 215, 235], 0.05]
  };

  var BED_SPOTS = {
    window: { left: 66, bottom: 4.5, width: 32, z: 5 },
    rug: { left: 47, bottom: 3, width: 34, z: 6 },
    centre: { left: 52, bottom: 1.2, width: 36, z: 7 },
    corner: { left: 25, bottom: 5, width: 30, z: 5 }
  };


  var sampledRoom = null;
  var sampleStarted = false;
  var lastLight = null;
  var lastTarget = null;
  var lastWindowRect = null;

  function smoothstep(a, b, v) {
    var t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function lum(c) { return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; }

  function sampleRoomImage() {
    if (sampleStarted || typeof Image === "undefined" ||
        typeof document === "undefined") return;
    sampleStarted = true;
    var img = new Image();
    img.onload = function () {
      try {
        var cv = document.createElement("canvas");
        cv.width = 96; cv.height = 44;
        var cx = cv.getContext("2d", { willReadFrequently: true });
        if (!cx) return;
        cx.drawImage(img, 0, 0, 96, 44);
        function region(x0, y0, x1, y1) {
          var d = cx.getImageData(Math.floor(x0 * 96), Math.floor(y0 * 44),
            Math.max(1, Math.floor((x1 - x0) * 96)),
            Math.max(1, Math.floor((y1 - y0) * 44))).data;
          var r = 0, g = 0, b = 0, n = 0;
          for (var i = 0; i < d.length; i += 16) {
            r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
          }
          return n ? [r / n, g / n, b / n] : [255, 240, 220];
        }
        sampledRoom = {
          window: region(0.6, 0.04, 0.97, 0.48),
          wall: region(0.03, 0.08, 0.2, 0.55),
          floor: region(0.18, 0.78, 0.85, 0.97),
          lamp: region(0.02, 0.1, 0.14, 0.32)
        };
        if (lastTarget) lastTarget.sampled = sampledRoom;
      } catch (e) { }
    };
    img.src = "assets/room.webp";
  }

  function computeLighting(state) {
    state = state || {};
    var time = state.time || {};
    var dog = state.dog || {};
    var hour = typeof time.hour === "number" && isFinite(time.hour) ?
      ((time.hour % 24) + 24) % 24 : 12;
    var season = seasonOf(time);
    var weather = ["clear", "rain", "snow", "heat"].indexOf(time.weather) >= 0 ?
      time.weather : "clear";
    var dogX = typeof dog.x === "number" && isFinite(dog.x) ? clamp(dog.x, 0, 1) : 0.5;
    var phase = phaseAt(hour);
    var bright = phase.bright, sat = phase.sat, sepia = phase.sepia, hue = phase.hue;
    var tint = phase.tint.slice(), tintA = phase.tintA;
    var shaft = phase.shaft, lamp = phase.lamp, light = phase.light.slice();
    if (season === "autumn") { sepia += 0.02; sat *= 1.02; }
    else if (season === "winter") { bright *= 1.01; }
    else if (season === "spring") { sat *= 1.02; }
    else if (season === "summer") { sat *= 1.02; bright *= 1.005; }
    if (weather === "rain") {
      bright *= 0.94; sat *= 0.94; sepia *= 0.5;
      tint = mixC(tint, [116, 140, 158], 0.35);
      tintA = clamp(tintA + 0.03, 0, 0.14);
      shaft *= 0.25;
      lamp = Math.max(lamp, 0.38);
      light = mixC(light, [190, 208, 220], 0.5);
    } else if (weather === "snow") {
      bright *= 1.02; sat *= 0.97;
      tint = mixC(tint, [212, 230, 242], 0.2);
      tintA = clamp(tintA - 0.01, 0, 0.12);
      shaft *= 0.4;
      light = mixC(light, [232, 244, 252], 0.5);
    } else if (weather === "heat") {
      bright *= 1.02; sat *= 1.06; sepia += 0.04;
      tint = mixC(tint, [255, 170, 84], 0.3);
      tintA = clamp(tintA + 0.02, 0, 0.1);
      shaft = clamp(shaft * 1.25, 0, 0.58);
      lamp = 0;
      light = mixC(light, [255, 220, 152], 0.4);
    }
    sepia = clamp(sepia, 0, 0.14);
    sat = clamp(sat, 0.8, 1.16);
    var winProx = smoothstep(0.3, 0.88, dogX);
    var lampProx = 1 - smoothstep(0.12, 0.62, dogX);
    var winGain = 1, lampGain = 1, bounce = [214, 176, 132];
    if (sampledRoom) {
      winGain = clamp(lum(sampledRoom.window) /
        Math.max(0.12, lum(sampledRoom.wall)), 0.8, 1.35);
      lampGain = clamp(lum(sampledRoom.lamp) /
        Math.max(0.12, lum(sampledRoom.wall)), 0.8, 1.3);
      bounce = mixC(sampledRoom.floor, sampledRoom.wall, 0.45);
      tint = mixC(tint, bounce, 0.08);
    }
    var night = clamp(phase.night, 0, 1);
    var dirI = clamp((shaft * (0.5 + 0.7 * winProx) +
      night * 0.1 * winProx) * winGain, 0, 0.85);
    var lampI = clamp(lamp * (0.42 + 0.8 * lampProx) * lampGain, 0, 0.9);
    var dogBright = clamp(bright + lampI * (0.04 + night * 0.08) +
      dirI * 0.03, 0.72, 1.04);
    var dogSat = clamp(sat * (1 - night * 0.05), 0.82, 1.14);
    var dogHue = hue - night * 2 + (weather === "rain" ? -2 : 0);
    var dogTint = mixC(tint, bounce, 0.22);
    if (night > 0.3) dogTint = mixC(dogTint, [255, 196, 128], night * 0.45);
    var dogTintA = clamp(tintA * 0.6 + night * 0.04, 0, 0.14);
    var rimI = clamp(dirI * 0.85 + night * 0.16 * winProx, 0, 0.8);
    var shadowCol = mixC([61, 36, 23], [40, 44, 66], night * 0.5);
    var wash = weather === "snow" ? SEASON_WASH.winter : SEASON_WASH[season];
    return {
      hour: hour, phase: phaseName(hour), season: season, weather: weather,
      dogX: dogX, night: night,
      roomBright: bright, roomSat: sat, roomSepia: clamp(sepia, 0, 0.14),
      roomHue: hue, tint: tint, tintA: tintA, shaft: shaft, lamp: lamp,
      light: light, wash: wash[0], washA: wash[1] * (0.2 + night * 0.8),
      brightness: dogBright, saturation: dogSat,
      contrast: clamp(1.01 - night * 0.02 + dirI * 0.02, 0.98, 1.04),
      sepia: clamp(sepia * (1 - night * 0.5), 0, 0.14), hue: dogHue,
      dogTint: dogTint, dogTintA: dogTintA,
      directional: { intensity: dirI, color: light, side: 1 },
      lampLight: { intensity: lampI, color: [255, 196, 128], side: -1 },
      rim: { intensity: rimI, color: mixC(light, [255, 255, 255], 0.35), side: 1 },
      shadow: { color: shadowCol,
        opacity: clamp(0.92 - night * 0.34 + dirI * 0.18, 0.42, 1) },
      luminance: clamp(dogBright * (1 - dogTintA * (1 - lum(dogTint)) * 0.7) +
        dirI * 0.03 + lampI * 0.02, 0, 1.2),
      sampled: sampledRoom
    };
  }

  function mixLight(a, b, t) {
    if (!a) return b;
    var out = {};
    var keys = ["hour", "dogX", "night", "roomBright", "roomSat", "roomSepia",
      "roomHue", "tintA", "shaft", "lamp", "washA", "brightness", "saturation",
      "contrast", "sepia", "hue", "dogTintA", "luminance"];
    for (var i = 0; i < keys.length; i++) out[keys[i]] = lerp(a[keys[i]], b[keys[i]], t);
    out.phase = b.phase; out.season = b.season; out.weather = b.weather;
    out.tint = mixC(a.tint, b.tint, t);
    out.light = mixC(a.light, b.light, t);
    out.wash = mixC(a.wash, b.wash, t);
    out.dogTint = mixC(a.dogTint, b.dogTint, t);
    function sub(k) {
      return { intensity: lerp(a[k].intensity, b[k].intensity, t),
        color: mixC(a[k].color, b[k].color, t), side: b[k].side };
    }
    out.directional = sub("directional");
    out.lampLight = sub("lampLight");
    out.rim = sub("rim");
    out.shadow = { color: mixC(a.shadow.color, b.shadow.color, t),
      opacity: lerp(a.shadow.opacity, b.shadow.opacity, t) };
    out.sampled = b.sampled || a.sampled;
    return out;
  }

  function q2(v) { return (Math.round(v * 100) / 100).toFixed(2); }

  function paintLighting(rec, mount, L) {
    var p = rec.p;
    var cache = rec.paintCache || (rec.paintCache = {});
    function w(key, el, prop, val) {
      if (cache[key] === val) return;
      cache[key] = val;
      el.style[prop] = val;
    }
    w("stageFilter", p.stage, "filter",
      "brightness(" + q2(L.roomBright) + ") saturate(" + q2(L.roomSat) +
      ") sepia(" + q2(L.roomSepia) + ") hue-rotate(" +
      Math.round(L.roomHue) + "deg) contrast(" +
      q2(clamp(1.01 - L.night * 0.01, 1, 1.01)) + ")");
    w("tintBg", p.tint, "backgroundColor", rgba(L.tint, L.tintA));
    w("washBg", p.seasonWash, "backgroundColor", rgba(L.wash, L.washA));
    w("shaftBg", p.shaft, "background",
      "linear-gradient(215deg," + rgba(L.light, 0.85) + "," +
      rgba(L.light, 0.28) + " 55%," + rgba(L.light, 0) + " 88%)");
    w("shaftO", p.shaft, "opacity", q2(L.shaft));
    w("patchBg", p.patch, "background",
      "radial-gradient(50% 50% at 50% 50%," + rgba(L.light, 0.8) + "," +
      rgba(L.light, 0) + " 72%)");
    w("patchO", p.patch, "opacity",
      q2(L.shaft * (L.weather === "heat" ? 1 : 0.72)));
    w("lampO", p.lamp, "opacity", q2(L.lamp));
    w("nightO", p.night, "opacity", q2(clamp(L.night, 0, 1)));
    w("dustO", p.dust, "opacity", q2(clamp(L.shaft * 1.4, 0, 0.75)));
    var host = mount.parentNode || mount;
    if (host.style && host.style.setProperty) {
      var shadow = rgba(L.shadow.color, 0.42 * L.shadow.opacity);
      if (cache.hostShadow !== shadow) {
        cache.hostShadow = shadow;
        host.style.setProperty("--bmr-shadow", shadow);
      }
      var shadowO = q2(L.shadow.opacity);
      if (cache.hostShadowO !== shadowO) {
        cache.hostShadowO = shadowO;
        host.style.setProperty("--bmr-shadow-o", shadowO);
      }
      var propFilter = "brightness(" + q2(1 + L.night * 0.03) +
        ") saturate(" + q2(1 - L.night * 0.02) + ")";
      if (cache.hostPropFilter !== propFilter) {
        cache.hostPropFilter = propFilter;
        host.style.setProperty("--bmr-prop-filter", propFilter);
      }
    }
    lastLight = L;
  }

  function lightKey(L) {
    function q(v) { return Math.round(v * 100); }
    function c(col) {
      return (Math.round(col[0]) >> 2) + "," + (Math.round(col[1]) >> 2) +
        "," + (Math.round(col[2]) >> 2);
    }
    return [q(L.roomBright), q(L.roomSat), q(L.roomSepia),
      Math.round(L.roomHue), q(L.tintA), q(L.shaft), q(L.lamp), q(L.night),
      q(L.washA), c(L.tint), c(L.light), c(L.wash), L.weather].join("|");
  }

  function lightSettled(rec) {
    var a = rec.lightCur, b = rec.lightTarget;
    if (!a || !b) return true;
    return Math.abs(a.brightness - b.brightness) < 0.005 &&
      Math.abs(a.night - b.night) < 0.005 &&
      Math.abs(a.shaft - b.shaft) < 0.005 &&
      Math.abs(a.lamp - b.lamp) < 0.005 &&
      Math.abs(a.tintA - b.tintA) < 0.005 &&
      Math.abs(a.roomBright - b.roomBright) < 0.005;
  }

  function scheduleLight(rec, mount) {
    if (rec.lightTimer) return;
    if (typeof document !== "undefined" && document.hidden) {
      rec.lightCur = rec.lightTarget;
      paintLighting(rec, mount, rec.lightCur);
      return;
    }
    var now = Date.now();
    if (!rec.lightAt) rec.lightAt = now;
    var wait = rec.lastPaintAt ?
      Math.max(0, 100 - (now - rec.lastPaintAt)) : 0;
    rec.lightTimer = setTimeout(function () {
      rec.lightTimer = null;
      if (!rec.lightTarget || !rec.root || rec.root.parentNode !== mount) return;
      if (typeof document !== "undefined" && document.hidden) {
        rec.lightCur = rec.lightTarget;
        paintLighting(rec, mount, rec.lightCur);
        rec.lightAt = 0;
        return;
      }
      var at = Date.now();
      var dt = rec.lightAt ? clamp((at - rec.lightAt) / 1000, 0, 0.3) : 0.1;
      rec.lightAt = at;
      var k = 1 - Math.exp(-dt / 0.85);
      rec.lightCur = mixLight(rec.lightCur, rec.lightTarget, k);
      if (lightSettled(rec)) {
        rec.lightCur = rec.lightTarget;
        paintLighting(rec, mount, rec.lightCur);
        rec.lastPaintAt = at;
        rec.lightAt = 0;
        return;
      }
      paintLighting(rec, mount, rec.lightCur);
      rec.lastPaintAt = at;
      scheduleLight(rec, mount);
    }, wait);
  }


  function particles(kind) {
    var out = "", i, size;
    if (kind === "rain") {
      out = '<div class="bmr-droplets"></div>';
      for (i = 0; i < 30; i++) {
        out += '<span class="bmr-rain-drop" style="left:' + (rnd(i + 1) * 104 - 2).toFixed(1) + "%;animation-delay:-" + (rnd(i + 60) * 0.72).toFixed(2) + "s;animation-duration:" + (0.58 + rnd(i + 110) * 0.3).toFixed(2) + 's"></span>';
      }
    } else if (kind === "snow") {
      for (i = 0; i < 28; i++) {
        size = 2.5 + rnd(i + 180) * 3.5;
        out += '<span class="bmr-snow-flake" style="left:' + (rnd(i + 240) * 100).toFixed(1) + "%;width:" + size.toFixed(1) + "px;height:" + size.toFixed(1) + "px;opacity:" + (0.55 + rnd(i + 300) * 0.45).toFixed(2) + ";animation-delay:-" + (rnd(i + 360) * 7).toFixed(2) + "s;animation-duration:" + (4.5 + rnd(i + 420) * 3.5).toFixed(2) + 's"></span>';
      }
    } else if (kind === "petals") {
      for (i = 0; i < 12; i++) {
        out += '<span class="bmr-petal" style="left:' + (rnd(i + 500) * 100).toFixed(1) + "%;animation-delay:-" + (rnd(i + 560) * 8).toFixed(2) + "s;animation-duration:" + (5.5 + rnd(i + 620) * 3.5).toFixed(2) + 's"></span>';
      }
    } else if (kind === "dust") {
      for (i = 0; i < 8; i++) {
        out += '<span style="left:' + (42 + rnd(i + 700) * 48).toFixed(1) + "%;top:" + (18 + rnd(i + 760) * 58).toFixed(1) + "%;animation-delay:-" + (rnd(i + 820) * 7).toFixed(2) + 's"></span>';
      }
    } else if (kind === "route") {
      for (i = 0; i < 18; i++) {
        out += '<span class="bmr-route-bit" style="left:' + (8 + rnd(i + 900) * 96).toFixed(1) + "%;top:" + (8 + rnd(i + 960) * 66).toFixed(1) + "%;animation-delay:-" + (rnd(i + 1020) * 6).toFixed(2) + "s;animation-duration:" + (3.6 + rnd(i + 1080) * 3.2).toFixed(2) + 's"></span>';
      }
      for (i = 0; i < 7; i++) {
        out += '<span class="bmr-route-ring" style="left:' + (12 + rnd(i + 1140) * 80).toFixed(1) + "%;bottom:" + (2 + rnd(i + 1200) * 9).toFixed(1) + "%;animation-delay:-" + (rnd(i + 1260) * 2.4).toFixed(2) + 's"></span>';
      }
    }
    return out;
  }

  function prop(name, file, w, h, lazy) {
    return '<div class="bmr-prop bmr-' + name + '" data-p="' + name +
      '"><img src="assets/' + file + '" alt="" draggable="false" width="' + w +
      '" height="' + h + '" decoding="async"' +
      (lazy ? ' loading="lazy"' : "") + "></div>";
  }

  function markup() {
    return '<div class="bmr" data-p="root" aria-hidden="true">' +
      '<div class="bmr-stage" data-p="stage">' +
      '<img class="bmr-room" data-p="roomImg" src="assets/room.webp" alt="" draggable="false" width="1024" height="469">' +
      prop("rug", "rug.webp", 294, 188, false) +
      prop("plant", "plant.webp", 210, 282, false) +
      prop("box", "box.webp", 201, 208, false) +
      prop("toybox", "toybox.webp", 230, 240, false) +
      '<div class="bmr-prop bmr-bed" data-p="bed"><img src="assets/bed.webp" alt="" draggable="false" width="392" height="264" decoding="async">' +
      '<img class="bmr-blanket" data-p="blanket" src="assets/blanket.webp" alt="" draggable="false" width="262" height="236" decoding="async"></div>' +
      prop("bowl", "bowl.webp", 159, 117, false) +
      prop("ball", "ball.webp", 92, 102, true) +
      prop("rope", "rope.webp", 132, 220, true) +
      prop("puzzle", "puzzle.webp", 272, 206, true) +
      '<div class="bmr-souvenir bmr-stick" data-p="stick"><img src="assets/rope.webp" alt="" draggable="false" width="132" height="220" decoding="async" loading="lazy"></div>' +
      '<div class="bmr-souvenir bmr-leaf" data-p="leaf"><img src="assets/puzzle.webp" alt="" draggable="false" width="272" height="206" decoding="async" loading="lazy"></div>' +
      "</div>" +
      '<div class="bmr-shaft" data-p="shaft"></div>' +
      '<div class="bmr-patch" data-p="patch"></div>' +
      '<div class="bmr-tint" data-p="tint"></div>' +
      '<div class="bmr-season" data-p="seasonWash"></div>' +
      '<div class="bmr-night" data-p="night"></div>' +
      '<div class="bmr-lamp" data-p="lamp"></div>' +
      '<div class="bmr-window" data-p="rainLayer"></div>' +
      '<div class="bmr-window" data-p="snowLayer"></div>' +
      '<div class="bmr-window" data-p="petalLayer"></div>' +
      '<div class="bmr-shimmer" data-p="shimmer"></div>' +
      '<div class="bmr-dust" data-p="dust"></div>' +
      '<div class="bmr-route" data-p="routeLayer"></div>' +
      '<div class="bmr-vignette"></div>' +
      "</div>";
  }

  function ensureStyle(mount) {
    var doc = mount.ownerDocument || (typeof document !== "undefined" ? document : null);
    if (!doc) return;
    var style = doc.getElementById("bm-room-style");
    if (!style) {
      style = doc.createElement("style");
      style.id = "bm-room-style";
      (doc.head || mount).appendChild(style);
    }
    if (style.textContent !== CSS) style.textContent = CSS;
  }

  function getRec(mount) {
    if (store) return store.get(mount);
    return mount.__bmRoom || null;
  }
  function setRec(mount, rec) {
    if (store) store.set(mount, rec);
    else mount.__bmRoom = rec;
  }

  function setOn(el, on) {
    if (!el) return;
    on = !!on;
    if (el.classList.contains("bmr-on") !== on) {
      el.classList.toggle("bmr-on", on);
    }
  }

  function setLayer(rec, name, layer, on, clearDelay) {
    setOn(layer, on);
    if (!rec.built) rec.built = {};
    if (!rec.clearTimers) rec.clearTimers = {};
    if (on) {
      if (rec.clearTimers[name]) {
        clearTimeout(rec.clearTimers[name]);
        rec.clearTimers[name] = null;
      }
      if (!rec.built[name]) {
        layer.innerHTML = particles(name);
        rec.built[name] = true;
        if (name === "petals") {
          rec.petals = layer.querySelectorAll(".bmr-petal");
          rec.petalColour = null;
        }
      }
    } else if (rec.built[name] && clearDelay && !rec.clearTimers[name]) {
      rec.clearTimers[name] = setTimeout(function () {
        rec.clearTimers[name] = null;
        if (!layer.classList.contains("bmr-on")) {
          layer.innerHTML = "";
          rec.built[name] = false;
          if (name === "petals") rec.petals = [];
        }
      }, clearDelay);
    }
  }

  function setData(el, key, value) {
    if (!el || !el.dataset) return;
    if (value === null) {
      if (key in el.dataset) delete el.dataset[key];
    } else if (el.dataset[key] !== value) {
      el.dataset[key] = value;
    }
  }

  function setStyleVal(el, prop, value) {
    if (el && el.style[prop] !== value) el.style[prop] = value;
  }

  function pulse(el, className, duration, delay) {
    if (!el || !el.classList) return;
    if (el.__bmrTimer) {
      clearTimeout(el.__bmrTimer);
      el.__bmrTimer = null;
    }
    if (el.__bmrRaf && typeof cancelAnimationFrame !== "undefined") {
      cancelAnimationFrame(el.__bmrRaf);
      el.__bmrRaf = null;
    }
    var classes = ["bmr-enter", "bmr-leave", "bmr-hop", "bmr-bed-move",
      "bmr-blanket-enter", "bmr-blanket-leave"];
    var had = false;
    for (var i = 0; i < classes.length; i++) {
      if (el.classList.contains(classes[i])) had = true;
    }
    el.classList.remove.apply(el.classList, classes);
    function start() {
      el.__bmrRaf = null;
      el.style.animationDelay = delay ? delay + "ms" : "";
      el.classList.add(className);
      el.__bmrTimer = setTimeout(function () {
        el.classList.remove(className);
        el.style.animationDelay = "";
        el.__bmrTimer = null;
      }, duration + (delay || 0) + 60);
    }
    if (had && typeof requestAnimationFrame !== "undefined") {
      el.__bmrRaf = requestAnimationFrame(start);
    } else {
      start();
    }
  }

  function syncDecor(rec, key, el, on, delay) {
    var prev = rec.prev || {};
    var was = prev[key];
    setOn(el, on);
    if (was === undefined) {
      if (on) pulse(el, key === "blanket" ? "bmr-blanket-enter" : "bmr-enter", 680, delay || 0);
    } else if (was !== !!on) {
      if (on) {
        pulse(el, key === "blanket" ? "bmr-blanket-enter" : "bmr-enter", 680, 0);
      } else {
        pulse(el, key === "blanket" ? "bmr-blanket-leave" : "bmr-leave", 560, 0);
      }
    }
    prev[key] = !!on;
    rec.prev = prev;
  }

  function seasonOf(time) {
    if (time && SEASON_WASH[time.season]) return time.season;
    var month = time && typeof time.month === "number" ? time.month : new Date().getMonth() + 1;
    if (month === 12 || month <= 2) return "winter";
    if (month <= 5) return "spring";
    if (month <= 8) return "summer";
    return "autumn";
  }

  function layoutWindow(rec, mount) {
    var w = mount.clientWidth || rec.mountW || 0;
    var h = mount.clientHeight || rec.mountH || 0;
    if (!w || !h) return;
    rec.mountW = w;
    rec.mountH = h;
    var aspect = w / h;
    var imageAspect = 1536 / 704;
    var posX = aspect <= 0.8 ? 0.46 : 0.5;
    var posY = aspect <= 0.8 ? 0.62 : aspect >= 1.4 ? 0.72 : 0.64;
    var visX = Math.min(1, aspect / imageAspect);
    var visY = Math.min(1, imageAspect / aspect);
    var x0 = (1 - visX) * posX;
    var y0 = (1 - visY) * posY;
    var left = clamp((0.43 - x0) / visX, 0, 1);
    var right = clamp((0.99 - x0) / visX, 0, 1);
    var top = clamp((0.03 - y0) / visY, 0, 1);
    var bottom = clamp((0.64 - y0) / visY, 0, 1);
    var key = [left, top, right, bottom].map(function (v) {
      return Math.round(v * 2000);
    }).join("|");
    if (rec.windowKey === key) return;
    rec.windowKey = key;
    var layers = [rec.p.rainLayer, rec.p.snowLayer, rec.p.petalLayer,
      rec.p.night];
    for (var i = 0; i < layers.length; i++) {
      if (!layers[i]) continue;
      layers[i].style.left = (left * 100).toFixed(2) + "%";
      layers[i].style.top = (top * 100).toFixed(2) + "%";
      layers[i].style.width = Math.max(0, (right - left) * 100).toFixed(2) + "%";
      layers[i].style.height = Math.max(0, (bottom - top) * 100).toFixed(2) + "%";
    }
    rec.windowRect = { left: left, top: top, right: right, bottom: bottom };
    lastWindowRect = rec.windowRect;
  }

  function apply(rec, mount, state) {
    layoutWindow(rec, mount);
    var p = rec.p;
    var time = state.time || {};
    var room = state.room || {};
    var dog = state.dog || {};
    var hour = typeof time.hour === "number" && isFinite(time.hour) ? ((time.hour % 24) + 24) % 24 : 12;
    var season = seasonOf(time);
    var weather = ["clear", "rain", "snow", "heat"].indexOf(time.weather) >= 0 ? time.weather : "clear";
    var bedSpot = BED_SPOTS[room.bedSpot] ? room.bedSpot : "window";
    var bedVisible = present(room, "bedSpot");

    var spot = BED_SPOTS[bedSpot];
    var prevBedSpot = rec.prev ? rec.prev.bedSpot : undefined;
    if (prevBedSpot !== bedSpot) {
      p.bed.style.left = spot.left + "%";
      p.bed.style.bottom = spot.bottom + "%";
      p.bed.style.width = spot.width + "%";
      p.bed.style.zIndex = String(spot.z);
    }
    syncDecor(rec, "bed", p.bed, bedVisible, 120);
    if (prevBedSpot !== undefined && prevBedSpot !== bedSpot && bedVisible) {
      pulse(p.bed, "bmr-bed-move", 860, 0);
      if (bedVisible && present(room, "blanket")) {
        pulse(p.blanket, "bmr-blanket-enter", 680, 90);
      }
    }
    if (!rec.prev) rec.prev = {};
    rec.prev.bedSpot = bedSpot;
    syncDecor(rec, "blanket", p.blanket, bedVisible && present(room, "blanket"), 210);
    syncDecor(rec, "rug", p.rug, present(room, "rug"), 0);
    syncDecor(rec, "toybox", p.toybox, present(room, "toyBox"), 180);
    syncDecor(rec, "plant", p.plant, present(room, "plant"), 60);
    syncDecor(rec, "bowl", p.bowl, present(room, "bowl"), 240);
    syncDecor(rec, "box", p.box, present(room, "box"), 90);

    var intent = typeof dog.intent === "string" ? dog.intent : "idle";
    var dogX = typeof dog.x === "number" && isFinite(dog.x) ? clamp(dog.x, 0, 1) : 0.5;
    var facing = dog.facing < 0 ? -1 : 1;
    var nearDog = clamp(dogX * 100 + facing * 19, 13, 87);
    var settled = intent === "sleep" || intent === "rest" || intent === "hide" || intent === "askOut";
    var ballOn = intent === "fetch" || intent === "play" || (!settled && present(room, "toyBox"));
    var ballLeft = intent === "fetch" || intent === "play" ? nearDog : 59;
    var prevBallLeft = rec.prev ? rec.prev.ballLeft : undefined;
    var prevRopeLeft = rec.prev ? rec.prev.ropeLeft : undefined;
    var prevPuzzleLeft = rec.prev ? rec.prev.puzzleLeft : undefined;
    ballLeft = Math.round(ballLeft * 10) / 10;
    if (prevBallLeft !== ballLeft) p.ball.style.left = ballLeft + "%";
    setStyleVal(p.ball, "bottom",
      (intent === "fetch" || intent === "play" ? 3 : 2) + "%");
    syncDecor(rec, "ball", p.ball, ballOn, 300);
    if (ballOn && prevBallLeft !== undefined && Math.abs(prevBallLeft - ballLeft) > 4) {
      pulse(p.ball, "bmr-hop", 620, 0);
    }
    rec.prev.ballLeft = ballLeft;
    nearDog = Math.round(nearDog * 10) / 10;
    if (prevRopeLeft !== nearDog) p.rope.style.left = nearDog + "%";
    syncDecor(rec, "rope", p.rope, intent === "tug", 0);
    if (intent === "tug" && prevRopeLeft !== undefined && Math.abs(prevRopeLeft - nearDog) > 4) {
      pulse(p.rope, "bmr-hop", 620, 0);
    }
    rec.prev.ropeLeft = nearDog;
    if (prevPuzzleLeft !== nearDog) p.puzzle.style.left = nearDog + "%";
    syncDecor(rec, "puzzle", p.puzzle, intent === "puzzle", 0);
    if (intent === "puzzle" && prevPuzzleLeft !== undefined &&
      Math.abs(prevPuzzleLeft - nearDog) > 4) {
      pulse(p.puzzle, "bmr-hop", 620, 0);
    }
    rec.prev.puzzleLeft = nearDog;

    var inventory = state.inventory || {};
    var souvenirs = Array.isArray(inventory.souvenirs) ? inventory.souvenirs : [];
    var names = souvenirs.map(function (item) {
      if (typeof item === "string") return item;
      if (item && typeof item === "object") return item.kind || item.type || item.label || item.name || "";
      return "";
    }).join(" ").toLowerCase();
    var hasLeaf = names.indexOf("leaf") >= 0;
    var hasStick = names.indexOf("stick") >= 0 || !!inventory.stick || (souvenirs.length > 0 && !hasLeaf);
    syncDecor(rec, "stick", p.stick, hasStick, 330);
    syncDecor(rec, "leaf", p.leaf, hasLeaf, 360);

    var L = computeLighting(state);
    rec.lightTarget = L;
    lastTarget = L;
    sampleRoomImage();
    var key = lightKey(L);
    if (!rec.lightCur) {
      rec.lightCur = L;
      rec.lightKey = key;
      paintLighting(rec, mount, L);
    } else if (key !== rec.lightKey) {
      rec.lightKey = key;
      scheduleLight(rec, mount);
    } else if (!lightSettled(rec)) {
      scheduleLight(rec, mount);
    }
    setLayer(rec, "dust", p.dust, L.shaft > 0.01, 0);
    setLayer(rec, "rain", p.rainLayer, weather === "rain", 1000);
    var snowOn = weather === "snow" || (season === "winter" && weather === "clear");
    setLayer(rec, "snow", p.snowLayer, snowOn, 1000);
    setStyleVal(p.snowLayer, "opacity",
      snowOn ? (weather === "snow" ? "1" : "0.4") : "0");
    var petalOn = weather === "clear" && (season === "spring" || season === "autumn");
    setLayer(rec, "petals", p.petalLayer, petalOn, 1000);
    setStyleVal(p.petalLayer, "opacity", petalOn ? "0.85" : "0");
    if (petalOn) {
      var petalColour = season === "autumn" ? "rgba(217,123,54,.9)" : "rgba(242,184,205,.92)";
      if (rec.petalColour !== petalColour) {
        rec.petalColour = petalColour;
        for (var i = 0; i < rec.petals.length; i++) {
          rec.petals[i].style.background = petalColour;
        }
      }
    }
    setOn(p.shimmer, weather === "heat");

    var activity = dog.activity && typeof dog.activity === "object" ? dog.activity : null;
    var route = activity && ["street", "park", "trail", "stream"].indexOf(activity.route) >= 0
      ? activity.route : activity ? "street" : "";
    setLayer(rec, "route", p.routeLayer, !!activity, 800);
    setData(rec.root, "route", route || null);
    setData(mount, "season", season);
    setData(mount, "weather", weather);
    setData(mount, "bedSpot", bedSpot);
    setData(mount, "phase", phaseName(hour));
    setData(mount, "spot", typeof dog.spot === "string" ? dog.spot : "centre");
    setData(mount, "route", route || null);
  }

  function watchImages(mount, rec) {
    var imgs = mount.querySelectorAll("img");
    for (var i = 0; i < imgs.length; i++) {
      (function (img) {
        function mark() {
          var target = img === rec.p.roomImg ? img : (img.classList.contains("bmr-blanket") ? img : img.parentNode);
          if (target && target.classList) target.classList.add("bmr-missing");
        }
        function clear() {
          var target = img === rec.p.roomImg ? img : (img.classList.contains("bmr-blanket") ? img : img.parentNode);
          if (target && target.classList) target.classList.remove("bmr-missing");
        }
        if (img.addEventListener) {
          img.addEventListener("error", mark);
          img.addEventListener("load", clear);
        }
        if (img.complete && img.naturalWidth === 0 && img.src) mark();
      })(imgs[i]);
    }
  }

  BM.renderRoom = function (mount, state) {
    if (!mount || typeof document === "undefined") return;
    ensureStyle(mount);
    var rec = getRec(mount);
    if (rec && rec.root && rec.root.parentNode === mount) {
      apply(rec, mount, state || {});
      return;
    }
    mount.innerHTML = markup();
    var parts = {};
    var nodes = mount.querySelectorAll("[data-p]");
    for (var i = 0; i < nodes.length; i++) {
      var name = nodes[i].getAttribute("data-p");
      if (!parts[name]) parts[name] = nodes[i];
    }
    rec = { root: parts.root, p: parts, petals: [], prev: null,
      mountW: mount.clientWidth || 0, mountH: mount.clientHeight || 0 };
    setRec(mount, rec);
    watchImages(mount, rec);
    if (typeof ResizeObserver !== "undefined") {
      rec.ro = new ResizeObserver(function (entries) {
        var rect = entries[0] && entries[0].contentRect;
        if (!rect) return;
        rec.mountW = rect.width;
        rec.mountH = rect.height;
        layoutWindow(rec, mount);
      });
      rec.ro.observe(mount);
    }
    if (typeof document !== "undefined" && document.addEventListener) {
      if (document.hidden && rec.root) rec.root.classList.add("bmr-hidden");
      document.addEventListener("visibilitychange", function () {
        if (!rec.root || rec.root.parentNode !== mount) return;
        rec.root.classList.toggle("bmr-hidden", !!document.hidden);
        if (document.hidden && rec.lightTarget) {
          rec.lightCur = rec.lightTarget;
          paintLighting(rec, mount, rec.lightCur);
          rec.lightAt = 0;
        }
      });
    }
    apply(rec, mount, state || {});
  };

  BM.computeLighting = computeLighting;
  BM.lightingState = function () {
    var T = lastTarget || lastLight || computeLighting({});
    var L = T;
    return {
      phase: L.phase, weather: L.weather, season: L.season, hour: L.hour,
      dogX: L.dogX, night: L.night,
      brightness: L.brightness, saturation: L.saturation,
      contrast: L.contrast, sepia: L.sepia, hue: L.hue,
      tint: L.dogTint.slice(), tintAlpha: L.dogTintA,
      directional: { intensity: L.directional.intensity,
        color: L.directional.color.slice(), side: L.directional.side },
      lamp: { intensity: L.lampLight.intensity,
        color: L.lampLight.color.slice(), side: L.lampLight.side },
      rim: { intensity: L.rim.intensity, color: L.rim.color.slice(),
        side: L.rim.side },
      shadow: { color: L.shadow.color.slice(), opacity: L.shadow.opacity },
      luminance: L.luminance,
      targetBrightness: T.brightness, targetLuminance: T.luminance,
      settled: !lastLight ||
        Math.abs(lastLight.brightness - T.brightness) < 0.003,
      windowRect: lastWindowRect,
      sampled: L.sampled ? {
        window: L.sampled.window.slice(), wall: L.sampled.wall.slice(),
        floor: L.sampled.floor.slice(), lamp: L.sampled.lamp.slice()
      } : null
    };
  };

  BM.updateRoom = function (mount, state) {
    if (!mount || typeof document === "undefined") return;
    var rec = getRec(mount);
    if (!rec || !rec.root || rec.root.parentNode !== mount) {
      BM.renderRoom(mount, state);
      return;
    }
    apply(rec, mount, state || {});
  };
})();
