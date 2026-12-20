"use strict";

/* ==========================================================================
   1. D3 MOTION PRO SPRING PHYSICS & UI MOMENTS MICRO-INTERACTION ENGINE
   ========================================================================== */
var SPRING_PRESETS = {
  follow: { stiffness: 900, damping: 50 },
  settle: { stiffness: 280, damping: 22 },
  soft:   { stiffness: 260, damping: 24 },
  lead:   { stiffness: 620, damping: 36 },
  trail:  { stiffness: 190, damping: 19 },
  pop:    { stiffness: 520, damping: 16 }
};

function prefersReducedMotion() {
  return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function createSpring(initial, preset) {
  var src = typeof preset === "string" ? (SPRING_PRESETS[preset] || SPRING_PRESETS.settle) : preset;
  var cfg = { stiffness: src.stiffness, damping: src.damping };
  var x = initial || 0, v = 0, target = x;
  return {
    get value() { return x; },
    get velocity() { return v; },
    setTarget: function (next, overridePreset) {
      target = next;
      if (overridePreset) {
        var c = typeof overridePreset === "string" ? SPRING_PRESETS[overridePreset] : overridePreset;
        if (c) { cfg.stiffness = c.stiffness; cfg.damping = c.damping; }
      }
    },
    snap: function (next) { x = next; target = next; v = 0; },
    step: function (dt) {
      dt = Math.min(0.05, Math.max(0.001, dt || 1 / 60));
      var steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      var h = dt / steps;
      for (var i = 0; i < steps; i++) {
        var force = -cfg.stiffness * (x - target) - cfg.damping * v;
        v += force * h;
        x += v * h;
      }
      return x;
    },
    isSettled: function (eps) {
      eps = eps || 0.08;
      return Math.abs(x - target) < eps && Math.abs(v) < eps;
    }
  };
}

/* Dual-edge rubber-spring indicator for topnav, mobile Rubber Dock, and segmented controls */
var pillControllers = new WeakMap();
function syncSpringPill(container, pillEl, activeBtn, instant) {
  if (!container || !pillEl) return;
  if (!activeBtn || container.offsetParent === null) {
    pillEl.style.opacity = "0";
    return;
  }
  var cr = container.getBoundingClientRect();
  var br = activeBtn.getBoundingClientRect();
  if (br.width <= 0 || cr.width <= 0) {
    pillEl.style.opacity = "0";
    return;
  }
  /* Skip gliding pill if flex items wrapped onto multiple rows */
  var btns = container.querySelectorAll("button");
  var wrapped = false;
  if (btns.length > 1) {
    var firstTop = btns[0].getBoundingClientRect().top;
    for (var i = 1; i < btns.length; i++) {
      if (Math.abs(btns[i].getBoundingClientRect().top - firstTop) > 6) { wrapped = true; break; }
    }
  }
  if (wrapped) {
    container.classList.remove("has-pill");
    pillEl.style.opacity = "0";
    return;
  }
  container.classList.add("has-pill");

  var padLeft = parseFloat(getComputedStyle(container).borderLeftWidth) || 0;
  var targetL = br.left - cr.left - padLeft;
  var targetR = targetL + br.width;

  var ctrl = pillControllers.get(pillEl);
  if (!ctrl) {
    ctrl = { sL: createSpring(targetL, "lead"), sR: createSpring(targetR, "trail"), raf: 0, lastT: 0, inited: false };
    pillControllers.set(pillEl, ctrl);
  }

  pillEl.style.opacity = "1";
  if (instant || !ctrl.inited || prefersReducedMotion()) {
    ctrl.sL.snap(targetL);
    ctrl.sR.snap(targetR);
    ctrl.inited = true;
    pillEl.style.transform = "translate3d(" + targetL.toFixed(1) + "px,0,0)";
    pillEl.style.width = Math.max(0, targetR - targetL).toFixed(1) + "px";
    return;
  }

  /* Assign faster lead spring to the edge heading toward target, slower trail spring to lagging edge */
  var movingRight = targetL >= ctrl.sL.value;
  ctrl.sL.setTarget(targetL, movingRight ? "trail" : "lead");
  ctrl.sR.setTarget(targetR, movingRight ? "lead" : "trail");

  if (!ctrl.raf) {
    ctrl.lastT = performance.now();
    var tick = function (now) {
      var dt = (now - ctrl.lastT) / 1000;
      ctrl.lastT = now;
      var l = ctrl.sL.step(dt);
      var r = ctrl.sR.step(dt);
      var w = Math.max(8, r - l);
      pillEl.style.transform = "translate3d(" + l.toFixed(2) + "px,0,0)";
      pillEl.style.width = w.toFixed(2) + "px";
      if (!ctrl.sL.isSettled(0.12) || !ctrl.sR.isSettled(0.12)) {
        ctrl.raf = requestAnimationFrame(tick);
      } else {
        ctrl.raf = 0;
        pillEl.style.transform = "translate3d(" + targetL.toFixed(1) + "px,0,0)";
        pillEl.style.width = Math.max(0, targetR - targetL).toFixed(1) + "px";
      }
    };
    ctrl.raf = requestAnimationFrame(tick);
  }
}

/* Magnetic pointer-follow primary CTA (desktop fine pointer only) */
function bindMagneticButtons() {
  if (prefersReducedMotion()) return;
  if (!(window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches)) return;
  document.querySelectorAll(".btn-magnetic").forEach(function (btn) {
    if (btn._magBound) return;
    btn._magBound = true;
    var sx = createSpring(0, "follow"), sy = createSpring(0, "follow");
    var raf = 0, lastT = 0;
    var inner = btn.querySelector(".btn-inner");
    function loop(now) {
      var dt = (now - lastT) / 1000;
      lastT = now;
      var x = sx.step(dt), y = sy.step(dt);
      btn.style.transform = "translate3d(" + x.toFixed(2) + "px," + y.toFixed(2) + "px,0)";
      if (inner) inner.style.transform = "translate3d(" + (x * 0.35).toFixed(2) + "px," + (y * 0.35).toFixed(2) + "px,0)";
      if (!sx.isSettled(0.05) || !sy.isSettled(0.05)) {
        raf = requestAnimationFrame(loop);
      } else {
        raf = 0;
        if (Math.abs(x) < 0.1 && Math.abs(y) < 0.1) {
          btn.style.transform = "";
          if (inner) inner.style.transform = "";
        }
      }
    }
    function start() { if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(loop); } }
    btn.addEventListener("pointermove", function (e) {
      var r = btn.getBoundingClientRect();
      var dx = e.clientX - (r.left + r.width / 2);
      var dy = e.clientY - (r.top + r.height / 2);
      sx.setTarget(Math.max(-7, Math.min(7, dx * 0.16)), "follow");
      sy.setTarget(Math.max(-5, Math.min(5, dy * 0.16)), "follow");
      start();
    });
    btn.addEventListener("pointerleave", function () {
      sx.setTarget(0, "settle");
      sy.setTarget(0, "settle");
      start();
    });
  });
}

/* UI Moments radial micro-burst particles for correct practice answer */
function spawnBurst(anchorEl) {
  if (!anchorEl || prefersReducedMotion()) return;
  var r = anchorEl.getBoundingClientRect();
  var cx = r.left + r.width / 2;
  var cy = r.top + r.height / 2;
  var count = 7;
  for (var i = 0; i < count; i++) {
    var angle = (Math.PI * 2 * i) / count - Math.PI / 2;
    var dist = 20 + (i % 2) * 8;
    var dot = document.createElement("span");
    dot.className = "burst-dot";
    dot.style.left = (cx - 3) + "px";
    dot.style.top = (cy - 3) + "px";
    dot.style.setProperty("--bx", (Math.cos(angle) * dist).toFixed(1) + "px");
    dot.style.setProperty("--by", (Math.sin(angle) * dist).toFixed(1) + "px");
    document.body.appendChild(dot);
    (function (el) { setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 520); })(dot);
  }
}

function hydrateSegPills(instant) {
  document.querySelectorAll(".seg[data-spring-seg]").forEach(function (seg) {
    var pill = seg.querySelector(".seg-pill");
    var active = seg.querySelector("button.on");
    syncSpringPill(seg, pill, active, instant);
  });
}

/* ==========================================================================
   2. DATA, METADATA & ON-DEMAND BANK LOADER
   ========================================================================== */
var BANK = null, BANK_PROMISE = null, PAKETS = [], QS = [];
var BANK_META = {
  total: 5760,
  pakets: 121,
  tryoutCount: 10,
  bagCounts: [1505, 2780, 1475],
  topicCounts: [12, 17, 7]
};
var BAG = ["TWK", "TIU", "TKP"];
var BAG_FULL = ["Wawasan Kebangsaan", "Intelegensia Umum", "Karakteristik Pribadi"];
var PG = { TWK: 65, TIU: 80, TKP: 166 };
var MAXS = { TWK: 150, TIU: 175, TKP: 225 };
var TARGET_SEC = { TWK: 50, TIU: 80, TKP: 45 };
var LET = ["A", "B", "C", "D", "E"];
var byBag = [[], [], []], byTopic = {}, tryoutPakets = [], topicCodeMap = {};

function ensureBank() {
  if (BANK) return Promise.resolve(BANK);
  if (BANK_PROMISE) return BANK_PROMISE;
  BANK_PROMISE = fetch("assets/bank.json")
    .then(function (r) { if (!r.ok) throw new Error("bank"); return r.json(); })
    .then(function (data) {
      BANK = data;
      PAKETS = data.pakets || [];
      QS = (data.q || []).map(function (row, i) { row._i = i; return row; });
      byBag = [[], [], []];
      byTopic = {};
      topicCodeMap = {};
      QS.forEach(function (q) {
        byBag[q[1]].push(q);
        var k = q[1] + "|" + q[2];
        (byTopic[k] = byTopic[k] || []).push(q);
      });
      BAG.forEach(function (bn, b) {
        var tps = Object.keys(byTopic)
          .filter(function (k) { return +k.split("|")[0] === b; })
          .map(function (k) { return k.split("|")[1]; })
          .sort();
        tps.forEach(function (tp, idx) {
          topicCodeMap[b + "|" + tp] = bn + "-" + String(idx + 1).padStart(2, "0");
        });
      });
      tryoutPakets = PAKETS.map(function (p, i) { return i; }).filter(function (i) { return PAKETS[i].indexOf("TRYOUT") === 0; });
      BANK_META.total = QS.length;
      BANK_META.pakets = PAKETS.length;
      BANK_META.tryoutCount = tryoutPakets.length;
      BANK_META.bagCounts = [byBag[0].length, byBag[1].length, byBag[2].length];
      BANK_META.topicCounts = BAG.map(function (_, b) {
        return Object.keys(byTopic).filter(function (k) { return +k.split("|")[0] === b; }).length;
      });
      return BANK;
    })
    .catch(function (err) { BANK_PROMISE = null; throw err; });
  return BANK_PROMISE;
}

function withBank(fn, showInline) {
  if (BANK) { fn(); return; }
  var slowToast = null;
  if (showInline && app) {
    app.innerHTML = '<div class="bank-loading-bar" role="status">Menyiapkan ' + fmtNum(BANK_META.total) + " soal SKD…</div>";
  } else {
    slowToast = setTimeout(function () { toast("Menyiapkan bank soal…"); }, 180);
  }
  ensureBank()
    .then(function () {
      if (slowToast) clearTimeout(slowToast);
      hideToast();
      fn();
    })
    .catch(function () {
      if (slowToast) clearTimeout(slowToast);
      if (showInline && app) {
        app.innerHTML = '<div class="empty">Bank soal gagal dimuat. Periksa koneksimu, lalu coba lagi.<div style="margin-top:.85rem"><button type="button" class="btn brand sm" onclick="go(\'' + ROUTE + '\')">Coba Lagi</button></div></div>';
      } else {
        toast("Bank soal gagal dimuat. Periksa koneksi internetmu.");
      }
    });
}

function qid(q) { return q._i; }
function isBest(q, pick) {
  if (pick == null || pick === undefined) return false;
  if (q[8]) return q[8][pick] === Math.max.apply(null, q[8]);
  return pick === q[6];
}
function scoreOf(q, pick) {
  if (pick == null || pick === undefined) return 0;
  if (q[1] === 2) { if (q[8]) return q[8][pick] || 0; return pick === q[6] ? 5 : 1; }
  return pick === q[6] ? 5 : 0;
}
function isImageOnlyOpts(q) {
  return Array.isArray(q[5]) && q[5].length === 5 && q[5].every(function (o) { return String(o || "").trim() === ""; });
}
function hasPlaceholderOpts(q) { return q[5].some(function (o) { return String(o).indexOf("[pilihan gambar") === 0; }); }
function isPlayable(q) { return !(hasPlaceholderOpts(q) && !q[10]); }
function playablePool(pool) { return pool.filter(isPlayable); }

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function jsArg(s) { return esc(String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/'/g, "\\'")); }
function fmtNum(n) { return Number(n || 0).toLocaleString("id-ID"); }
function dispPaket(name) { return String(name || "").replace(/ — /g, " · "); }

/* ==========================================================================
   3. STATE (localStorage + Smart Merge + Autosave + JSON Backup)
   ========================================================================== */
var LSKEY = "lolosin.v1";
var S = null;
function freshState() {
  return { v: 1, ans: {}, review: {}, hist: [], days: {}, daily: {}, est: {}, toBest: {}, bookmarks: {}, drillBag: null, updatedAt: 0 };
}
function loadState() {
  try {
    var raw = localStorage.getItem(LSKEY);
    if (raw) {
      var p = JSON.parse(raw);
      if (p && p.v === 1) {
        var m = freshState();
        Object.keys(m).forEach(function (k) { if (p[k] !== undefined && p[k] !== null) m[k] = p[k]; });
        S = m;
        return;
      }
    }
  } catch (e) {}
  S = freshState();
}
function save() {
  S.updatedAt = Date.now();
  try { localStorage.setItem(LSKEY, JSON.stringify(S)); } catch (e) {}
  if (typeof scheduleCloudSync === "function") scheduleCloudSync();
}
function mergeStates(local, cloud) {
  var m = freshState();
  var aL = (local && local.ans) || {}, aC = (cloud && cloud.ans) || {};
  var ids = {};
  Object.keys(aL).forEach(function (k) { ids[k] = 1; });
  Object.keys(aC).forEach(function (k) { ids[k] = 1; });
  Object.keys(ids).forEach(function (id) {
    var x = aL[id], y = aC[id];
    if (x && !y) m.ans[id] = x;
    else if (!x && y) m.ans[id] = y;
    else {
      var newer = (y.last || 0) > (x.last || 0) ? y : x;
      m.ans[id] = {
        n: Math.max(x.n || 0, y.n || 0),
        best: Math.max(x.best || 0, y.best || 0),
        sec: Math.max(x.sec || 0, y.sec || 0),
        secN: Math.max(x.secN || 0, y.secN || 0),
        last: Math.max(x.last || 0, y.last || 0) || newer.last || 0
      };
    }
  });
  var rL = (local && local.review) || {}, rC = (cloud && cloud.review) || {};
  var rids = {};
  Object.keys(rL).forEach(function (k) { rids[k] = 1; });
  Object.keys(rC).forEach(function (k) { rids[k] = 1; });
  Object.keys(rids).forEach(function (id) {
    var x = rL[id], y = rC[id];
    if (x && !y) m.review[id] = x;
    else if (!x && y) m.review[id] = y;
    else m.review[id] = x.due <= y.due ? x : y;
  });
  var hMap = {};
  ((local && local.hist) || []).concat((cloud && cloud.hist) || []).forEach(function (h) {
    if (h && h.id && !hMap[h.id]) hMap[h.id] = h;
  });
  m.hist = Object.keys(hMap).map(function (k) { return hMap[k]; }).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); }).slice(0, 60);

  var dL = (local && local.days) || {}, dC = (cloud && cloud.days) || {};
  Object.keys(dL).forEach(function (k) { m.days[k] = dL[k]; });
  Object.keys(dC).forEach(function (k) { m.days[k] = Math.max(m.days[k] || 0, dC[k] || 0); });

  var dlL = (local && local.daily) || {}, dlC = (cloud && cloud.daily) || {};
  Object.keys(dlL).forEach(function (k) { m.daily[k] = dlL[k]; });
  Object.keys(dlC).forEach(function (k) { if (!m.daily[k] || (dlC[k] && dlC[k].done)) m.daily[k] = dlC[k]; });

  var eL = (local && local.est) || {}, eC = (cloud && cloud.est) || {};
  BAG.forEach(function (b) {
    if (eL[b] && eC[b]) m.est[b] = (eC[b].ts || 0) > (eL[b].ts || 0) ? eC[b] : eL[b];
    else if (eL[b] || eC[b]) m.est[b] = eL[b] || eC[b];
  });

  var tL = (local && local.toBest) || {}, tC = (cloud && cloud.toBest) || {};
  Object.keys(tL).forEach(function (k) { m.toBest[k] = tL[k]; });
  Object.keys(tC).forEach(function (k) { m.toBest[k] = Math.max(m.toBest[k] || 0, tC[k] || 0); });

  var bL = (local && local.bookmarks) || {}, bC = (cloud && cloud.bookmarks) || {};
  Object.keys(bL).forEach(function (k) { if (bL[k]) m.bookmarks[k] = bL[k]; });
  Object.keys(bC).forEach(function (k) { if (bC[k]) m.bookmarks[k] = bC[k]; });

  m.drillBag = local && local.drillBag != null ? local.drillBag : (cloud && cloud.drillBag != null ? cloud.drillBag : null);
  m.updatedAt = Math.max((local && local.updatedAt) || 0, (cloud && cloud.updatedAt) || 0, Date.now());
  return m;
}

function todayStr(d) {
  d = d || new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function addDays(str, n) {
  var p = str.split("-");
  var d = new Date(+p[0], +p[1] - 1, +p[2]);
  d.setDate(d.getDate() + n);
  return todayStr(d);
}
function recordAnswer(q, pick, sec, inReview, skipSave) {
  if (pick == null || pick === undefined) return false;
  var id = qid(q), a = S.ans[id] || (S.ans[id] = { n: 0, best: 0, sec: 0, secN: 0, last: 0 });
  var best = isBest(q, pick);
  a.n++;
  if (best) a.best++;
  if (sec != null && sec > 0) {
    a.sec = (a.sec || 0) + Math.min(300, Math.round(sec));
    a.secN = (a.secN || 0) + 1;
  }
  a.last = Date.now();
  var t = todayStr();
  S.days[t] = (S.days[t] || 0) + 1;
  var rv = S.review[id];
  if (!best) {
    if (rv) { rv.streak = 0; rv.due = addDays(t, 1); }
    else S.review[id] = { due: addDays(t, 1), streak: 0 };
  } else if (inReview && rv) {
    rv.streak = (rv.streak || 0) + 1;
    if (rv.streak >= 2) delete S.review[id];
    else rv.due = addDays(t, 3);
  }
  if (!skipSave) save();
  return best;
}
function toggleBookmark(qIndex) {
  if (!S.bookmarks) S.bookmarks = {};
  if (S.bookmarks[qIndex]) { delete S.bookmarks[qIndex]; toast("Dihapus dari daftar simpanan."); }
  else { S.bookmarks[qIndex] = Date.now(); toast("Soal disimpan."); }
  save();
  var btn = document.querySelector('[data-bm="' + qIndex + '"]');
  if (btn) {
    var on = !!S.bookmarks[qIndex];
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.innerHTML = BM_ICO(on) + (on ? "Tersimpan" : "Simpan");
  }
}
function dueReview() { var t = todayStr(); return Object.keys(S.review).filter(function (id) { return S.review[id] && S.review[id].due <= t; }); }
function upcomingReview() { var t = todayStr(); return Object.keys(S.review).filter(function (id) { return S.review[id] && S.review[id].due > t; }); }
function allReviewIds() { return Object.keys(S.review).filter(function (id) { return !!S.review[id]; }); }
function streakDays() {
  var n = 0, cur = todayStr();
  if (!S.days[cur]) cur = addDays(cur, -1);
  while (S.days[cur]) { n++; cur = addDays(cur, -1); }
  return n;
}
function completedTryoutCount() {
  var set = {};
  (S.hist || []).forEach(function (h) { if (h && h.mode === "tryout" && h.paket != null) set[h.paket] = 1; });
  Object.keys(S.toBest || {}).forEach(function (k) { if (S.toBest[k]) set[k] = 1; });
  return Object.keys(set).length;
}

/* Autosave sesi */
var SESKEY = "lolosin.session", SESKEY2 = "lolosin.sessions";
function loadSessionSaves() {
  var list = [];
  try {
    var r = localStorage.getItem(SESKEY2);
    if (r) {
      var p = JSON.parse(r);
      if (Array.isArray(p)) list = p.filter(function (x) { return x && Array.isArray(x.items) && x.items.length && x.label; });
    }
  } catch (e) {}
  if (!list.length) {
    try {
      var r2 = localStorage.getItem(SESKEY);
      if (r2) {
        var o = JSON.parse(r2);
        if (o && Array.isArray(o.items) && o.items.length && o.label) { o.sid = o.sid || "legacy1"; list = [o]; }
      }
    } catch (e) {}
  }
  return list;
}
function storeSessionSaves(list) { try { localStorage.setItem(SESKEY2, JSON.stringify(list)); localStorage.removeItem(SESKEY); } catch (e) {} }
function saveSession() {
  if (typeof SES === "undefined" || !SES) return;
  if (!SES.sid) SES.sid = "s" + Date.now().toString(36) + Math.floor(Math.random() * 9999);
  try {
    var obj = {
      sid: SES.sid, kind: SES.kind, mode: SES.mode, label: SES.label,
      items: SES.items.map(function (q) { return qid(q); }),
      idx: SES.idx, picks: SES.picks || {}, secs: SES.secs || {}, flags: SES.flags || {}, struck: SES.struck || {},
      inReview: !!SES.inReview, dur: SES.dur || 0, left: SES.left != null ? SES.left : (SES.dur || 0),
      paket: SES.paket != null ? SES.paket : null, ts: Date.now()
    };
    var list = loadSessionSaves().filter(function (x) { return x.sid !== SES.sid; });
    list.unshift(obj);
    if (list.length > 5) list.length = 5;
    storeSessionSaves(list);
  } catch (e) {}
}
function clearSessionSave(sid) {
  var target = sid || (typeof SES !== "undefined" && SES && SES.sid ? SES.sid : null);
  if (!target) { storeSessionSaves([]); return; }
  storeSessionSaves(loadSessionSaves().filter(function (x) { return x.sid !== target; }));
}
function clearAllSessions() { storeSessionSaves([]); }
function discardSavedSession(sid) {
  clearSessionSave(sid);
  closeSheet();
  if (ROUTE === "home") renderHome();
  toast("Sesi tertunda dibuang.");
}
function resumeSession(sid) {
  withBank(function () {
    var saves = loadSessionSaves();
    var d = saves.filter(function (x) { return !sid || x.sid === sid; })[0] || saves[0];
    if (!d) { toast("Tidak ada sesi tersimpan."); return; }
    var items = d.items.map(function (id) { return QS[+id]; }).filter(Boolean);
    if (!items.length) { clearSessionSave(d.sid); return; }
    var idx = Math.max(0, Math.min(d.idx || 0, items.length - 1));
    ROUTE = d.mode === "tryout" ? "tryout" : "latihan";
    setNav();
    if (d.kind === "exam") {
      SES = {
        sid: d.sid, kind: "exam", mode: d.mode, label: d.label, items: items, idx: idx,
        picks: d.picks || {}, secs: d.secs || {}, flags: d.flags || {}, struck: d.struck || {},
        dur: d.dur || 0, left: Math.max(1, d.left || d.dur || 1), paket: d.paket != null ? d.paket : null,
        qStart: Date.now(), navFilter: "all", navBag: -1
      };
      renderExam(true);
      startTimer(SES.left, examTick, examTimeUp);
    } else {
      SES = {
        sid: d.sid, kind: "practice", mode: d.mode, label: d.label, items: items, idx: idx,
        picks: d.picks || {}, secs: d.secs || {}, inReview: !!d.inReview, t0: Date.now()
      };
      renderPractice(true);
    }
    toast("Sesi dilanjutkan dari soal " + (idx + 1) + ".");
  }, false);
}
function leaveTo(target) { saveSession(); SES = null; stopTimer(); closeSheet(); go(target); }

/* Backup JSON */
var pendingImport = null;
function exportProgress() {
  var payload = { app: "lolosin", kind: "cadangan-progres", exportedAt: new Date().toISOString(), data: S };
  var json = JSON.stringify(payload, null, 2);
  var fname = "lolosin-progres-" + todayStr() + ".json";
  try {
    if (window.LolosinAndroid && typeof window.LolosinAndroid.exportJson === "function") {
      window.LolosinAndroid.exportJson(fname, json);
      toast("Membuka dialog simpan cadangan…");
      return;
    }
    var blob = new Blob([json], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    toast("Cadangan progres diunduh.");
  } catch (e) { toast("Ekspor gagal di browser ini."); }
}
function importProgressFile(input) {
  var f = input.files && input.files[0];
  input.value = "";
  if (!f) return;
  var rd = new FileReader();
  rd.onload = function () {
    try {
      var p = JSON.parse(String(rd.result || ""));
      var d = p && p.data ? p.data : p;
      if (!d || d.v !== 1 || typeof d.ans !== "object" || typeof d.review !== "object") throw new Error("format");
      var merged = freshState();
      Object.keys(merged).forEach(function (k) { if (d[k] !== undefined && d[k] !== null) merged[k] = d[k]; });
      pendingImport = merged;
      openSheet("Impor cadangan progres",
        '<p class="muted small">File cadangan memuat <b>' + fmtNum(Object.keys(merged.ans).length) + " soal tercatat</b> dan <b>" + merged.hist.length + " riwayat sesi</b>. Pilih cara memulihkannya.</p>" +
        '<div class="grid" style="margin-top:.9rem">' +
        '<button type="button" class="btn brand block" onclick="doImportProgress(true)">Gabungkan dengan progres saat ini</button>' +
        '<button type="button" class="btn ghost block" onclick="doImportProgress(false)">Ganti seluruh progres di perangkat ini</button>' +
        '<button type="button" class="btn ghost block" onclick="closeSheet()">Batal</button></div>');
    } catch (e) { toast("File itu bukan cadangan progres Lolosin yang valid."); }
  };
  rd.onerror = function () { toast("File cadangan tidak bisa dibaca."); };
  rd.readAsText(f);
}
function doImportProgress(mergeMode) {
  if (!pendingImport) return;
  S = mergeMode ? mergeStates(S, pendingImport) : pendingImport;
  pendingImport = null;
  save();
  clearAllSessions();
  closeSheet();
  go("home");
  toast(mergeMode ? "Progres digabungkan." : "Progres dipulihkan.");
}

/* Pengingat Review */
var NOTIFKEY = "lolosin.notify";
function notifState() { try { return localStorage.getItem(NOTIFKEY) || ""; } catch (e) { return ""; } }
function notifReady() { return ("Notification" in window) && Notification.permission === "granted" && notifState() === "on"; }
function enableNotif() {
  if (!("Notification" in window)) { toast("Browser ini tidak mendukung notifikasi."); return; }
  Notification.requestPermission().then(function (p) {
    if (p === "granted") { try { localStorage.setItem(NOTIFKEY, "on"); } catch (e) {} toast("Pengingat review aktif."); maybeNotify(true); }
    else toast("Izin notifikasi tidak diberikan.");
    if (ROUTE === "stats") renderStats();
  });
}
function disableNotif() { try { localStorage.setItem(NOTIFKEY, "off"); } catch (e) {} toast("Pengingat review dimatikan."); if (ROUTE === "stats") renderStats(); }
function maybeNotify(force) {
  if (!notifReady()) return;
  var due = dueReview().length;
  if (!due) return;
  var last = "";
  try { last = localStorage.getItem(NOTIFKEY + ".last") || ""; } catch (e) {}
  if (!force && last === todayStr()) return;
  try {
    new Notification("Lolosin · Utang Review", { body: due + " soal yang pernah salah sudah jatuh tempo untuk diulang hari ini." });
    localStorage.setItem(NOTIFKEY + ".last", todayStr());
  } catch (e) {}
}

/* ==========================================================================
   4. MASTERY & ADAPTIVE SELECTION
   ========================================================================== */
function topicStats(bagIdx, topic) {
  var n = 0, best = 0, sec = 0, secN = 0, last = 0;
  (byTopic[bagIdx + "|" + topic] || []).forEach(function (q) {
    var a = S.ans[qid(q)];
    if (a) {
      n += a.n || 0; best += a.best || 0;
      if (a.sec > 0) { sec += a.sec; secN += a.secN || a.n || 1; }
      last = Math.max(last, a.last || 0);
    }
  });
  return { n: n, best: best, sec: sec, secN: secN, last: last };
}
function mastery(bagIdx, topic) {
  var st = topicStats(bagIdx, topic);
  if (st.n < 3) return null;
  var acc = st.best / st.n;
  var avg = st.secN > 0 ? st.sec / st.secN : 0;
  var spd = avg > 0 ? Math.min(1, TARGET_SEC[BAG[bagIdx]] / avg) : 0.85;
  var rec = Math.max(0, 1 - (Date.now() - st.last) / 86400000 / 30);
  return Math.round(100 * (0.65 * acc + 0.2 * spd + 0.15 * rec));
}
function weakTopics(bagFilter) {
  if (!BANK) return [];
  var out = [];
  Object.keys(byTopic).forEach(function (k) {
    var p = k.split("|"), b = +p[0];
    if (bagFilter != null && b !== bagFilter) return;
    var m = mastery(b, p[1]);
    if (m !== null && m < 80) out.push({ bag: b, topic: p[1], m: m });
  });
  out.sort(function (a, b) { return a.m - b.m; });
  return out;
}
function shuffle(arr, seedFn) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor((seedFn ? seedFn() : Math.random()) * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function seedRand(seed) { var x = seed; return function () { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; }; }
function hashStr(s) { var h = 0; for (var i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) | 0; } return Math.abs(h); }
function pickSmart(pool, n, opts) {
  opts = opts || {};
  var t = todayStr();
  var due = [], weak = [], fresh = [], rest = [], mastered = [];
  var weakSet = {};
  weakTopics().forEach(function (w) { weakSet[w.bag + "|" + w.topic] = true; });
  playablePool(pool).forEach(function (q) {
    var id = qid(q), a = S.ans[id];
    if (a && a.best >= 2 && a.n >= 2 && a.best === a.n) { mastered.push(q); return; }
    if (S.review[id] && S.review[id].due <= t && !opts.skipReview) due.push(q);
    else if (weakSet[q[1] + "|" + q[2]]) weak.push(q);
    else if (!a) fresh.push(q);
    else rest.push(q);
  });
  var out = [];
  var buckets = [due, shuffle(weak), shuffle(fresh), shuffle(rest)];
  if (opts.includeMastered || (due.length + weak.length + fresh.length + rest.length) < n) buckets.push(shuffle(mastered));
  buckets.forEach(function (b) { b.forEach(function (q) { if (out.length < n) out.push(q); }); });
  return out;
}

/* ==========================================================================
   5. RICH CONTENT SANITIZER & RENDERER
   ========================================================================== */
var app = document.getElementById("app");
var RICH_TAGS = { svg: 1, g: 1, polygon: 1, rect: 1, circle: 1, ellipse: 1, line: 1, polyline: 1, path: 1, defs: 1, use: 1, text: 1, div: 1, span: 1, b: 1, strong: 1, i: 1, em: 1, br: 1, p: 1, table: 1, thead: 1, tbody: 1, tr: 1, th: 1, td: 1 };
var SVG_ATTRS = { viewBox: 1, fill: 1, stroke: 1, "stroke-width": 1, "stroke-linejoin": 1, "stroke-linecap": 1, "stroke-dasharray": 1, transform: 1, points: 1, x: 1, y: 1, x1: 1, y1: 1, x2: 1, y2: 1, cx: 1, cy: 1, r: 1, rx: 1, ry: 1, width: 1, height: 1, d: 1, opacity: 1, "fill-opacity": 1, "stroke-opacity": 1, "text-anchor": 1, "font-size": 1, "font-weight": 1, "font-family": 1 };

function sanitizeRich(html, maxDim) {
  var doc = new DOMParser().parseFromString(String(html), "text/html");
  function clean(node, inSvg) {
    Array.prototype.slice.call(node.childNodes).forEach(function (ch) {
      if (ch.nodeType === 3) return;
      if (ch.nodeType !== 1) { node.removeChild(ch); return; }
      var tag = ch.tagName.toLowerCase();
      if (!RICH_TAGS[tag]) {
        clean(ch, inSvg);
        while (ch.firstChild) node.insertBefore(ch.firstChild, ch);
        node.removeChild(ch);
        return;
      }
      var svgCtx = inSvg || tag === "svg";
      Array.prototype.slice.call(ch.attributes || []).forEach(function (a) {
        if (!(svgCtx && SVG_ATTRS[a.name])) ch.removeAttribute(a.name);
      });
      clean(ch, svgCtx);
    });
  }
  clean(doc.body, false);
  Array.prototype.slice.call(doc.querySelectorAll("svg")).forEach(function (sv) {
    var vb = (sv.getAttribute("viewBox") || "").split(/\s+/).map(Number);
    var w = vb.length === 4 && vb[2] > 0 ? vb[2] : 60, hh = vb.length === 4 && vb[3] > 0 ? vb[3] : 60;
    var sc = Math.min(1, maxDim / Math.max(w, hh));
    sv.setAttribute("width", String(Math.max(28, Math.round(w * sc))));
    sv.setAttribute("height", String(Math.max(28, Math.round(hh * sc))));
    sv.setAttribute("role", "img");
    sv.setAttribute("aria-label", "Figur soal");
    var tile = doc.createElement("span");
    tile.setAttribute("class", "figtile");
    sv.parentNode.insertBefore(tile, sv);
    tile.appendChild(sv);
  });
  return doc.body.innerHTML;
}
var RICH_MARK = /<\/?(svg|div|span|table|thead|tbody|tr|td|th|b|strong|i|em|br|p)\b/;
function richInline(text, maxDim) {
  var t = String(text == null ? "" : text);
  return RICH_MARK.test(t) ? sanitizeRich(t, maxDim) : esc(t);
}
var TAIL_DOT_RE = /\.\s+(?=(?:\d+\.\s+)?(?:Siapa(?:kah)?|Manakah|Apakah|Berapa(?:kah)?|Bagaimana|Kapan|Di mana|Jika|Berdasarkan|Hubungan|Urutan|Susunan|Pernyataan|Banyaknya|Kesimpulan|Jawaban:|Jadi,|Kubus\s*\(|Kegiatan yang|Rak yang|Peserta\b|[A-Z][a-z]+ (?:dapat|ditempatkan|berada|mengantre|duduk|bekerja)))/;
var TAIL_NODOT_RE = /\s+(?=(?:Siapa(?:kah)?|Manakah|Hubungan(?:\s+yang|\s+antara)|Jawaban:|Kubus\s*\(|Kegiatan yang|Rak yang|Peserta topik|[A-Z][a-z]+ ditempatkan di)\b)/;
function splitTailClause(s) {
  var str = String(s || "").trim();
  var m = str.match(TAIL_DOT_RE);
  if (m && m.index > 6) return { item: str.slice(0, m.index + 1).trim(), tail: str.slice(m.index + m[0].length).trim() };
  var m2 = str.match(TAIL_NODOT_RE);
  if (m2 && m2.index > 2) return { item: str.slice(0, m2.index).trim(), tail: str.slice(m2.index).trim() };
  return { item: str, tail: "" };
}
function formatStructuredText(text, maxDim, isBahas) {
  var t = String(text == null ? "" : text).trim();
  if (!t || RICH_MARK.test(t)) return richInline(t, maxDim);
  if (t.indexOf("•") >= 0) {
    var rawParts = t.split(/\s*•\s*/);
    if (rawParts.length >= 3) {
      var intro = rawParts[0].trim();
      var items = rawParts.slice(1).map(function (x) { return x.trim(); }).filter(Boolean);
      if (items.length >= 2) {
        var tail = "";
        var lastSp = splitTailClause(items[items.length - 1]);
        if (lastSp.tail) { items[items.length - 1] = lastSp.item; tail = lastSp.tail; }
        var out = '<div class="q-struct">';
        if (intro) out += '<p class="q-intro">' + esc(intro) + "</p>";
        out += '<ul class="qlist">' + items.map(function (it) { return "<li>" + esc(it) + "</li>"; }).join("") + "</ul>";
        if (tail) out += '<p class="q-ask">' + esc(tail) + "</p>";
        return out + "</div>";
      }
    }
  }
  if (!isBahas && t.indexOf("\n") < 0 && /Premis\s*1\s*:/i.test(t) && /Premis\s*2\s*:/i.test(t)) {
    var pIdx = t.search(/Premis\s*1\s*:/i);
    var pIntro = t.slice(0, pIdx).trim();
    var pParts = t.slice(pIdx).split(/(?=Premis\s*\d+\s*:)/i).map(function (x) { return x.trim(); }).filter(Boolean);
    if (pParts.length >= 2) {
      var pTail = "";
      var lastP = splitTailClause(pParts[pParts.length - 1]);
      if (lastP.tail) { pParts[pParts.length - 1] = lastP.item; pTail = lastP.tail; }
      else {
        var kIdx = pParts[pParts.length - 1].search(/\.\s+(?=Diberikan\b|Kesimpulan\b|Simpulan\b)/);
        if (kIdx > 0) { pTail = pParts[pParts.length - 1].slice(kIdx + 2).trim(); pParts[pParts.length - 1] = pParts[pParts.length - 1].slice(0, kIdx + 1).trim(); }
      }
      var pOut = '<div class="q-struct">';
      if (pIntro) pOut += '<p class="q-intro">' + esc(pIntro) + "</p>";
      pOut += '<div class="q-premis">' + pParts.map(function (pr) {
        var ci = pr.indexOf(":");
        return "<div><b>" + esc(pr.slice(0, ci + 1)) + "</b>" + esc(pr.slice(ci + 1)) + "</div>";
      }).join("") + "</div>";
      if (pTail) pOut += '<p class="q-ask">' + esc(pTail) + "</p>";
      return pOut + "</div>";
    }
  }
  if (!isBahas && t.indexOf("\n") < 0 && /:\s*\(1\)\s+/.test(t) && /\(2\)\s+/.test(t) && !/paragraf|teks berikut|bacaan berikut/i.test(t.slice(0, 80))) {
    var cIdx = t.search(/:\s*\(1\)\s+/);
    var cIntro = t.slice(0, cIdx + 1).trim();
    var cItems = t.slice(cIdx + 1).trim().split(/\s*(?=\(\d+\)\s+)/).map(function (x) { return x.replace(/^\(\d+\)\s*/, "").trim(); }).filter(Boolean);
    if (cItems.length >= 2) {
      var cTail = "";
      var lastC = splitTailClause(cItems[cItems.length - 1]);
      if (lastC.tail) { cItems[cItems.length - 1] = lastC.item; cTail = lastC.tail; }
      return '<div class="q-struct"><p class="q-intro">' + esc(cIntro) + '</p><ol class="qlist">' +
        cItems.map(function (it) { return "<li>" + esc(it) + "</li>"; }).join("") + "</ol>" +
        (cTail ? '<p class="q-ask">' + esc(cTail) + "</p>" : "") + "</div>";
    }
  }
  return esc(t);
}
function parseTable(t) {
  var idx = t.indexOf("[tabel]");
  if (idx < 0) return null;
  var pre = t.slice(0, idx).trim(), rest = t.slice(idx + 7);
  var segs = rest.split(";");
  function cellsOf(s) { return s.split("|").map(function (c) { return c.trim(); }); }
  function tryParse(header, firstRow, startIdx) {
    var n = header.length;
    if (n < 2) return null;
    var rows = [];
    if (firstRow) { if (firstRow.length !== n) return null; rows.push(firstRow); }
    var i = startIdx;
    while (i < segs.length) { var c = cellsOf(segs[i]); if (c.length !== n) break; rows.push(c); i++; }
    if (!rows.length) return null;
    return { header: header, rows: rows, tail: segs.slice(i) };
  }
  var headCells = cellsOf(segs[0]);
  var r = tryParse(headCells, null, 1);
  if (!r) {
    for (var p = 0; p < headCells.length && !r; p++) {
      var ci = headCells[p].indexOf(": ");
      if (ci > 0) r = tryParse(headCells.slice(0, p).concat([headCells[p].slice(0, ci).trim()]), [headCells[p].slice(ci + 2).trim()].concat(headCells.slice(p + 1)), 1);
    }
  }
  if (!r) return null;
  var lastRow = r.rows[r.rows.length - 1], cell = lastRow[lastRow.length - 1], closing = "";
  for (var s = 0; s < cell.length; s++) {
    if (cell.charAt(s) !== " ") continue;
    var val = cell.slice(0, s);
    if (val.length > 24) break;
    var rem = cell.slice(s + 1);
    if (rem && /[A-Z]/.test(rem.charAt(0)) && (rem.indexOf(": ") >= 0 || /\.\.\.\.$/.test(rem) || rem.split(/\s+/).length >= 4)) {
      if (val.length > 1 && val.charAt(val.length - 1) === ".") val = val.slice(0, -1);
      lastRow[lastRow.length - 1] = val; closing = rem; break;
    }
  }
  var tailTxt = r.tail.map(function (x) { return x.trim(); }).filter(Boolean).join("; ");
  if (tailTxt) closing = closing ? closing + " " + tailTxt : tailTxt;
  var html = "";
  if (pre) html += "<div>" + richInline(pre, 240) + "</div>";
  html += '<div class="tblwrap" tabindex="0" role="region" aria-label="Tabel data soal"><table class="qtable"><thead><tr>' +
    r.header.map(function (c) { return '<th scope="col">' + esc(c) + "</th>"; }).join("") + "</tr></thead><tbody>" +
    r.rows.map(function (row) { return "<tr>" + row.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>"; }).join("") +
    "</tbody></table></div>";
  if (closing) html += "<div>" + richInline(closing, 240) + "</div>";
  return html;
}
function stemHTML(q) {
  var t = String(q[4] == null ? "" : q[4]);
  var gi = t.indexOf("[gambar]");
  var mainPart = gi >= 0 ? t.slice(0, gi) : t;
  var desc = gi >= 0 ? t.slice(gi + 8).trim() : null;
  var out = "";
  if (mainPart.indexOf("[tabel]") >= 0) {
    var tbl = parseTable(mainPart);
    out += tbl ? tbl : formatStructuredText(mainPart, 240, false);
  } else if (mainPart.trim()) out += formatStructuredText(mainPart, 240, false);
  if (q[10]) {
    var src = "assets/img/" + encodeURIComponent(q[10]);
    out += '<div class="fig-wrap"><button type="button" class="figtile zoomable" onclick="if(!this.classList.contains(\'img-err\'))openImgLightbox(\'' + jsArg(src) + '\',\'Gambar soal\')" aria-label="Perbesar gambar soal"><img src="' + src + '" alt="Gambar soal" loading="lazy" onerror="markImgErr(this)"></button></div>';
  } else if (desc) {
    out += '<div class="figpanel"><span class="figpanel-t">Deskripsi gambar soal</span><p>' + esc(desc) + "</p></div>";
  }
  if (hasPlaceholderOpts(q) && !q[10]) out += '<div class="fig-note">Gambar pada soal ini belum tersedia di bank soal.</div>';
  return out;
}
function optHTML(o) {
  var t = String(o == null ? "" : o);
  if (t.indexOf("[pilihan gambar") === 0) return '<span class="figmiss">Gambar belum tersedia</span>';
  if (t.indexOf("[gambar]") === 0) return '<span class="optdesc">' + esc(t.slice(8).trim()) + "</span>";
  return richInline(t, 150);
}
function bahasHTML(t) { return formatStructuredText(t, 240, true); }
function bahasImgHTML(q) {
  if (!q[11]) return "";
  var src = "assets/img/" + encodeURIComponent(q[11]);
  return '<div class="fig-wrap"><button type="button" class="figtile zoomable" onclick="if(!this.classList.contains(\'img-err\'))openImgLightbox(\'' + jsArg(src) + '\',\'Gambar pembahasan\')" aria-label="Perbesar gambar pembahasan"><img src="' + src + '" alt="Gambar pembahasan" loading="lazy" onerror="markImgErr(this)"></button></div>';
}
function markImgErr(img) {
  var p = img && img.parentElement;
  if (!p || p.classList.contains("img-err")) return;
  p.classList.add("img-err"); p.classList.remove("zoomable");
  var s = document.createElement("span");
  s.className = "figtile-err-msg";
  s.textContent = "Gambar gagal dimuat. Periksa koneksi atau muat ulang halaman.";
  p.appendChild(s);
}
function previewText(t) {
  return String(t == null ? "" : t).replace(/<[^>]*>/g, " ").replace(/\[tabel\]/g, " ").replace(/\[gambar\]/g, " ").replace(/\s+/g, " ").trim();
}

/* ==========================================================================
   6. DIALOGS (WITH FOCUS RESTORE), LIGHTBOX, TOAST, THEME & NAVIGATION
   ========================================================================== */
var sheetDlg = document.getElementById("sheetDlg");
var sheetBox = document.getElementById("sheetBox");
var lightboxDlg = document.getElementById("lightboxDlg");
var lbBox = document.getElementById("lbBox");
var toastTimer = null;
var lastFocusBeforeDlg = null;

function toast(msg) {
  var el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2800);
}
function hideToast() {
  var el = document.getElementById("toast");
  if (el) el.classList.remove("show");
  if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
}
function restoreDlgFocus() {
  var el = lastFocusBeforeDlg;
  lastFocusBeforeDlg = null;
  if (el && el.isConnected && typeof el.focus === "function") {
    try { el.focus({ preventScroll: true }); } catch (e) {}
  }
}
sheetDlg.addEventListener("close", restoreDlgFocus);
lightboxDlg.addEventListener("close", restoreDlgFocus);

function openSheet(title, bodyHtml) {
  if (!sheetDlg.open) lastFocusBeforeDlg = document.activeElement;
  sheetBox.innerHTML =
    '<div class="sheet-head"><h2 id="sheetTitle">' + esc(title) +
    '</h2><button type="button" class="sheet-close" onclick="closeSheet()" aria-label="Tutup dialog">✕</button></div>' + bodyHtml;
  if (!sheetDlg.open) {
    if (typeof sheetDlg.showModal === "function") sheetDlg.showModal();
    else sheetDlg.setAttribute("open", "");
  }
}
function closeSheet() {
  if (sheetDlg.open) {
    if (typeof sheetDlg.close === "function") sheetDlg.close();
    else { sheetDlg.removeAttribute("open"); restoreDlgFocus(); }
  }
}
function openImgLightbox(src, alt) {
  if (!lightboxDlg.open) lastFocusBeforeDlg = document.activeElement;
  lbBox.innerHTML = '<img src="' + esc(src) + '" alt="' + esc(alt || "Gambar") + '">';
  if (!lightboxDlg.open) {
    if (typeof lightboxDlg.showModal === "function") lightboxDlg.showModal();
    else lightboxDlg.setAttribute("open", "");
  }
}
function closeLightbox() {
  if (lightboxDlg.open) {
    if (typeof lightboxDlg.close === "function") lightboxDlg.close();
    else { lightboxDlg.removeAttribute("open"); restoreDlgFocus(); }
  }
}
if (!("closedBy" in HTMLDialogElement.prototype)) {
  [sheetDlg, lightboxDlg].forEach(function (dlg) {
    var downOut = false;
    function isOut(e) { var r = dlg.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; }
    dlg.addEventListener("pointerdown", function (e) { downOut = isOut(e); });
    dlg.addEventListener("pointerup", function (e) { if (downOut && isOut(e)) dlg.close(); });
  });
}

var THEME = document.documentElement.getAttribute("data-theme") || "terang";
var FS_IDX = parseInt(document.documentElement.getAttribute("data-fscale") || "1", 10);
if (!(FS_IDX >= 0 && FS_IDX <= 3)) FS_IDX = 1;
var THEME_META = {
  terang: { label: "Terang", color: "#F6F4EF", ico: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>' },
  sepia: { label: "Sepia", color: "#EFE5D2", ico: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 0 4 4.5z"/></svg>' },
  gelap: { label: "Gelap", color: "#0E0E11", ico: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>' }
};
function setTheme(t) {
  if (!THEME_META[t]) return;
  THEME = t;
  var root = document.documentElement;
  root.classList.add("theme-switching");
  root.setAttribute("data-theme", t);
  root.style.colorScheme = t === "gelap" ? "dark" : "light";
  void root.offsetWidth;
  requestAnimationFrame(function () { root.classList.remove("theme-switching"); });
  var m = document.getElementById("metaThemeColor");
  if (m) m.setAttribute("content", THEME_META[t].color);
  try { localStorage.setItem("lolosin.theme", t); } catch (e) {}
  if (window.LolosinAndroid && typeof window.LolosinAndroid.setTheme === "function") {
    try { window.LolosinAndroid.setTheme(t, THEME_META[t].color); } catch (e) {}
  }
  syncThemeUI();
}
function cycleTheme() { var order = ["terang", "sepia", "gelap"]; setTheme(order[(order.indexOf(THEME) + 1) % order.length]); }
function syncThemeUI() {
  var tm = THEME_META[THEME] || THEME_META.terang;
  var qi = document.getElementById("themeQuickIco"), ql = document.getElementById("themeQuickLbl");
  if (qi) qi.innerHTML = tm.ico;
  if (ql) ql.textContent = tm.label;
  document.querySelectorAll("[data-tbtn]").forEach(function (b) {
    var on = b.getAttribute("data-tbtn") === THEME;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  syncFsUI();
}
function themeSegHTML() {
  return '<div class="theme-seg" role="group" aria-label="Pilih tema baca">' +
    [["terang", "Terang"], ["sepia", "Sepia"], ["gelap", "Gelap"]].map(function (t) {
      return '<button type="button" data-tbtn="' + t[0] + '" onclick="setTheme(\'' + t[0] + '\')" aria-pressed="' + (THEME === t[0]) + '" class="' + (THEME === t[0] ? "on" : "") + '">' + t[1] + "</button>";
    }).join("") + "</div>";
}
function fsCtlHTML() {
  return '<div class="fs-ctl" role="group" aria-label="Ukuran teks soal">' +
    '<button type="button" data-fsbtn="-1" onclick="bumpFs(-1)" aria-label="Perkecil teks soal"' + (FS_IDX <= 0 ? " disabled" : "") + ">A−</button>" +
    '<button type="button" data-fsbtn="1" onclick="bumpFs(1)" aria-label="Perbesar teks soal"' + (FS_IDX >= 3 ? " disabled" : "") + ">A+</button></div>";
}
function bumpFs(d) {
  FS_IDX = Math.max(0, Math.min(3, FS_IDX + d));
  document.documentElement.setAttribute("data-fscale", String(FS_IDX));
  try { localStorage.setItem("lolosin.fscale", String(FS_IDX)); } catch (e) {}
  syncFsUI();
}
function syncFsUI() {
  document.querySelectorAll("[data-fsbtn]").forEach(function (b) {
    var d = +b.getAttribute("data-fsbtn");
    b.disabled = d < 0 ? FS_IDX <= 0 : FS_IDX >= 3;
  });
}
function openDisplaySettings() {
  openSheet("Tampilan",
    '<div><span class="flabel">Tema baca</span>' + themeSegHTML() + "</div>" +
    '<div style="margin-top:.95rem"><span class="flabel">Ukuran teks soal</span>' + fsCtlHTML() + "</div>" +
    '<div style="margin-top:1.15rem"><button type="button" class="btn brand block" onclick="closeSheet()">Selesai</button></div>');
  syncThemeUI();
}

var navMenu = document.getElementById("nav-menu");
var navToggle = document.getElementById("navToggle");
var hasPopoverApi = !!(navMenu && typeof navMenu.hidePopover === "function");
if (hasPopoverApi) {
  navMenu.addEventListener("toggle", function (e) {
    if (navToggle) navToggle.setAttribute("aria-expanded", e.newState === "open" ? "true" : "false");
  });
} else if (navMenu && navToggle) {
  navToggle.removeAttribute("popovertarget");
  navToggle.addEventListener("click", function () {
    var open = navMenu.classList.toggle("is-open");
    navToggle.setAttribute("aria-expanded", open ? "true" : "false");
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && navMenu.classList.contains("is-open")) {
      navMenu.classList.remove("is-open");
      navToggle.setAttribute("aria-expanded", "false");
      navToggle.focus();
    }
  });
}
function closeNavPopover() {
  if (!navMenu) return;
  if (hasPopoverApi) { try { if (navMenu.matches(":popover-open")) navMenu.hidePopover(); } catch (e) {} }
  else { navMenu.classList.remove("is-open"); if (navToggle) navToggle.setAttribute("aria-expanded", "false"); }
}

var ROUTE = "home";
var ROUTE_TITLES = { home: "Beranda", latihan: "Latihan", tryout: "Try Out SKD", materi: "Rumus & Materi", bahas: "Pembahasan", stats: "Statistik" };
function syncNavPills(instant) {
  var topNav = document.getElementById("topNav"), topPill = document.getElementById("topNavPill");
  if (topNav && topPill) syncSpringPill(topNav, topPill, topNav.querySelector('button[data-nav="' + ROUTE + '"]'), instant);
  var botNav = document.getElementById("botNavIn"), botPill = document.getElementById("botNavPill");
  if (botNav && botPill) syncSpringPill(botNav, botPill, botNav.querySelector('button[data-nav="' + ROUTE + '"]'), instant);
}
window.addEventListener("resize", function () { syncNavPills(true); hydrateSegPills(true); });

function setNav(instant) {
  document.querySelectorAll("[data-nav]").forEach(function (b) {
    if (b.tagName === "BUTTON") {
      var on = b.getAttribute("data-nav") === ROUTE;
      b.classList.toggle("on", on);
      if (on) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
  });
  syncNavPills(instant);
  if (!SES) document.title = (ROUTE_TITLES[ROUTE] || "Beranda") + " — Lolosin";
}
function setFocus(on) { document.body.classList.toggle("in-session", !!on); }

document.querySelectorAll("[data-nav]").forEach(function (b) {
  b.addEventListener("click", function (e) {
    e.preventDefault();
    var target = b.getAttribute("data-nav");
    closeNavPopover();
    if (SES) {
      openSheet("Sesi belum selesai",
        '<p class="muted small">Kamu masih di tengah sesi <b>' + esc(SES.label) + "</b>. Jawaban tersimpan otomatis agar bisa dilanjutkan dari Beranda.</p>" +
        '<div class="grid" style="margin-top:.95rem">' +
        '<button type="button" class="btn brand block" onclick="leaveTo(\'' + target + '\')">Keluar dan simpan sesi</button>' +
        '<button type="button" class="btn ghost block" onclick="closeSheet()">Tetap di sesi</button></div>');
      return;
    }
    stopTimer();
    go(target);
  });
});

window.__lolosinBack = function () {
  if (lightboxDlg.open) { closeLightbox(); return "handled"; }
  if (sheetDlg.open) { closeSheet(); return "handled"; }
  if (SES) { if (SES.kind === "exam") quitExam(); else quitSession(); return "handled"; }
  if (ROUTE !== "home") { go("home"); return "handled"; }
  return "exit";
};
window.addEventListener("beforeunload", function (e) { if (SES) { saveSession(); e.preventDefault(); e.returnValue = ""; } });
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "hidden" && SES) saveSession();
  else if (document.visibilityState === "visible" && SES && SES.kind === "exam" && TIMER_END) {
    var left = Math.max(0, Math.ceil((TIMER_END - Date.now()) / 1000));
    examTick(left, true);
    if (left <= 0) { stopTimer(); examTimeUp(); }
  }
});

function go(route) {
  ROUTE = route;
  setNav(false);
  setFocus(false);
  window.scrollTo(0, 0);
  if (route === "home") renderHome();
  else if (route === "materi") renderMateri();
  else if (route === "latihan") withBank(renderLatihan, true);
  else if (route === "tryout") withBank(renderTryoutList, true);
  else if (route === "bahas") withBank(renderBahasList, true);
  else if (route === "stats") withBank(renderStats, true);
  try { app.focus({ preventScroll: true }); } catch (e) {}
}

/* ==========================================================================
   7. ICONS & SHARED VISUAL FRAGMENTS
   ========================================================================== */
var ICONS = {
  kesiapan: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
  daily:    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18M9 16l2 2 4-4"/>',
  cepat:    '<path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5z"/>',
  review:   '<path d="M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6"/>',
  drill:    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  tryout:   '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 0 4 4.5z"/><path d="M8 7h8M8 11h5"/>',
  search:   '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  materi:   '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M9 7h7M9 11h5"/>',
  bahas:    '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  kopi:     '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M6 2v2M10 2v2M14 2v2"/>',
  arrow:    '<path d="m9 18 6-6-6-6"/>',
  grid:     '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'
};
var CHEVL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
var CHEVR = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
var FLAGICO = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/></svg>';
var STRIKEICO = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><line x1="4" y1="12" x2="20" y2="12"/></svg>';

function ico(name, size) {
  size = size || 20;
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || "") + "</svg>";
}
function BM_ICO(on) {
  return '<svg width="14" height="14" viewBox="0 0 24 24" fill="' + (on ? "currentColor" : "none") + '" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
}
function bagChip(b) { return '<span class="chip bag-' + BAG[b] + '">' + BAG[b] + "</span>"; }
function figTag(q) { return q[9] || q[10] ? '<span class="chip amber sm">Bergambar</span>' : ""; }
function rulerHTML(pct, tickPct, cls, label) {
  var safePct = Math.max(0, Math.min(100, pct));
  var safeTick = Math.max(10, Math.min(90, tickPct));
  return '<div class="ruler"><div class="bar' + (cls ? " " + cls : "") + '"><i style="width:' + safePct + '%"></i><span class="tick" style="left:' + tickPct + '%"></span></div><span class="rlab" style="left:' + safeTick + '%">' + esc(label) + "</span></div>";
}

function countUp(el, from, to, dur) {
  if (!el) return;
  if (prefersReducedMotion()) { el.textContent = fmtNum(to); return; }
  var start = null, done = false;
  function step(ts) {
    if (!start) start = ts;
    var p = Math.min(1, (ts - start) / dur);
    var e = 1 - Math.pow(1 - p, 3);
    el.textContent = fmtNum(Math.round(from + (to - from) * e));
    if (p < 1) requestAnimationFrame(step);
    else done = true;
  }
  requestAnimationFrame(step);
  setTimeout(function () { if (!done) el.textContent = fmtNum(to); }, dur + 100);
}

/* ==========================================================================
   8. BERANDA (HERO COMMAND BENTO + VISUAL PG GAUGES + SPOTLIGHT MODE DECK)
   ========================================================================== */
function continueAction() {
  var due = dueReview();
  if (due.length) {
    return {
      tag: "Prioritas hari ini",
      label: "Review " + due.length + " soal salah",
      desc: "Jatuh tempo hari ini · lunas setelah 2 kali benar berurutan",
      btn: "Mulai Review",
      fn: "startReview()",
      secBtn: "Latihan Cepat",
      secFn: "showCepat()"
    };
  }
  if (!S.est.TWK && !S.est.TIU && !S.est.TKP) {
    return {
      tag: "Langkah pertama",
      label: "Tes Kesiapan SKD",
      desc: "30 soal diagnostik (±20 menit) dari 5.760 bank soal untuk memetakan skor awal dan topik terlemahmu.",
      btn: "Mulai Tes",
      fn: "startKesiapan()",
      secBtn: "5 Soal Cepat",
      secFn: "startCepat(5)"
    };
  }
  var w = weakTopics();
  if (w.length) {
    return {
      tag: "Topik terlemah",
      label: "Drilling " + w[0].topic,
      desc: BAG[w[0].bag] + " · penguasaan " + w[0].m + "/100 · sesi fokus 10 soal dengan pembahasan langsung.",
      btn: "Mulai Drilling",
      fn: "startDrilling(" + w[0].bag + ",'" + jsArg(w[0].topic) + "',10)",
      secBtn: "Try Out CAT",
      secFn: "go('tryout')"
    };
  }
  return {
    tag: "Jaga ritme",
    label: "Latihan Cepat 10 Soal",
    desc: "Campuran adaptif TWK, TIU & TKP dengan pembahasan instan tiap nomor.",
    btn: "Mulai Latihan",
    fn: "startCepat(10)",
    secBtn: "Try Out CAT",
    secFn: "go('tryout')"
  };
}

function pgGaugeCard(b) {
  var code = BAG[b], e = S.est[code], maxS = MAXS[code], pg = PG[code];
  var barCls = code.toLowerCase();
  var scoreTxt, pct = 0, statusHtml, warn = false;
  if (!e) {
    scoreTxt = '<span class="muted">—</span><span class="pg-sub"> /' + maxS + "</span>";
    statusHtml = '<span class="pg-status quiet">Belum diukur</span>';
  } else {
    var score = Math.round(e.score);
    var kurang = score >= pg ? 0 : Math.ceil((pg - score) / 5);
    warn = kurang > 0;
    pct = Math.min(100, Math.round((score / maxS) * 100));
    var isDiag = e.from === "Tes Kesiapan";
    var margin = isDiag ? Math.max(10, Math.round((score * 0.15) / 5) * 5) : 0;
    var lo = Math.max(0, score - margin), hi = Math.min(maxS, score + margin);
    scoreTxt = (isDiag ? lo + "–" + hi : String(score)) + '<span class="pg-sub"> /' + maxS + "</span>";
    statusHtml = warn
      ? '<span class="pg-status status-warn">−' + kurang + " soal lagi</span>"
      : '<span class="pg-status status-ok">+' + (score - pg) + " aman</span>";
  }

  var bagWeak = weakTopics(b)[0];
  var drillBtn = bagWeak
    ? '<button type="button" class="pg-drill-link" onclick="startDrilling(' + b + ",'" + jsArg(bagWeak.topic) + '\',10)">Drilling</button>'
    : '<button type="button" class="pg-drill-link" onclick="drillBag=' + b + ';S.drillBag=' + b + ';save();go(\'latihan\')">Latih ' + code + "</button>";

  return (
    '<section class="pg-card">' +
    '<div class="pg-top"><div class="pg-title-group">' + bagChip(b) + '<span class="pg-full">' + BAG_FULL[b] + "</span></div>" +
    '<span class="xs-txt quiet num pg-cnt">' + fmtNum(BANK_META.bagCounts[b]) + " soal</span></div>" +
    '<div class="pg-score-row"><div class="pg-big">' + scoreTxt + "</div></div>" +
    rulerHTML(pct, Math.round((pg / maxS) * 100), warn ? "warn" : barCls, "PG " + pg) +
    '<div class="pg-foot">' + statusHtml + drillBtn + "</div>" +
    "</section>"
  );
}

function renderHome() {
  var due = dueReview().length;
  var upcoming = upcomingReview().length;
  var st = streakDays();
  var totalDone = Object.keys(S.ans).length;
  var toDone = completedTryoutCount();
  var ca = continueAction();
  var dailyDone = !!(S.daily[todayStr()] && S.daily[todayStr()].done);
  var saves = loadSessionSaves();

  /* Readiness ring stats: passing grade sections passed (0..3) or total score /550 */
  var measured = 0, passed = 0, totalEst = 0;
  BAG.forEach(function (code) {
    if (S.est[code]) {
      measured++;
      var s = Math.round(S.est[code].score);
      totalEst += s;
      if (s >= PG[code]) passed++;
    }
  });
  var circ = 2 * Math.PI * 26;
  var ringPct = measured === 0 ? 0 : Math.max(0.08, Math.min(1, totalEst / 550));
  var ringOffset = (circ * (1 - ringPct)).toFixed(1);
  var ringLabel = measured === 0 ? "0/3" : (measured === 3 ? String(totalEst) : passed + "/3");
  var ringTitle = measured === 0
    ? "Posisi Passing Grade"
    : (passed === 3 ? "Semua bagian di atas PG" : passed + " dari 3 bagian di atas PG");
  var ringSub = measured === 0
    ? "Ukur dulu lewat Tes Kesiapan atau Try Out"
    : "Skor proyeksi " + totalEst + "/550 · " + toDone + "/" + BANK_META.tryoutCount + " Try Out";

  var h = '<div class="view-enter">';

  if (saves.length && !SES) {
    h += '<section class="card due" style="margin-bottom:1rem"><div class="pg-head"><h2 class="ct">Lanjutkan sesi tertunda</h2><span class="chip amber sm">' + saves.length + "</span></div>" +
      saves.map(function (sv) {
        return '<div class="trow stack-sm"><div><b>' + esc(sv.label) + '</b><div class="muted xs-txt">Soal ' + (sv.idx + 1) + "/" + sv.items.length + " · " + Object.keys(sv.picks || {}).length + " dijawab" +
          (sv.kind === "exam" ? ' · sisa <span class="num">' + fmtTime(sv.left || sv.dur) + "</span>" : "") +
          '</div></div><span class="trow-acts" style="display:flex;gap:.45rem">' +
          '<button type="button" class="btn brand sm" onclick="resumeSession(\'' + jsArg(sv.sid) + '\')">Lanjutkan</button>' +
          '<button type="button" class="btn ghost sm" onclick="discardSavedSession(\'' + jsArg(sv.sid) + '\')">Buang</button></span></div>';
      }).join("") + "</section>";
  }

  /* Hero Command Bento */
  h += '<section class="hero-bento">' +
    '<div class="hero-copy">' +
    '<div class="hero-meta-row"><span class="chip ok">' + esc(ca.tag) + '</span><span class="hero-date">' + new Date().toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) + "</span></div>" +
    "<h1>" + esc(ca.label) + "</h1>" +
    '<p class="hero-desc">' + esc(ca.desc) + "</p>" +
    '<div class="hero-acts">' +
    '<button type="button" class="btn brand btn-magnetic" onclick="' + ca.fn + '"><span class="btn-inner">' + esc(ca.btn) + "</span></button>" +
    '<button type="button" class="btn ghost" onclick="' + ca.secFn + '">' + esc(ca.secBtn) + "</button>" +
    "</div></div>" +
    '<aside class="hero-pod" aria-label="Ringkasan kesiapan SKD">' +
    '<div class="readiness-head">' +
    '<div class="ring-wrap" aria-hidden="true">' +
    '<svg class="ring-svg" viewBox="0 0 64 64"><circle class="ring-track" cx="32" cy="32" r="26"/><circle class="ring-fill' + (measured === 0 ? " is-empty" : (passed < 3 ? " warn" : "")) + '" cx="32" cy="32" r="26" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + ringOffset + '"/></svg>' +
    '<span class="ring-val">' + ringLabel + "</span></div>" +
    '<div class="readiness-meta"><span class="readiness-title">' + esc(ringTitle) + '</span><span class="readiness-sub">' + esc(ringSub) + "</span></div>" +
    "</div>" +
    '<div class="pod-stats">' +
    '<div class="pod-stat' + (due ? " warn" : "") + '"><span class="k">Review</span><span class="v">' + (due ? due : (upcoming ? upcoming + " bsk" : "0")) + "</span></div>" +
    '<div class="pod-stat"><span class="k">Streak</span><span class="v">' + st + " hr</span></div>" +
    '<div class="pod-stat"><span class="k">Terlatih</span><span class="v">' + fmtNum(totalDone) + "</span></div>" +
    "</div></aside></section>";

  /* Passing Grade SKD Visual Deck */
  h += '<div class="sec-head"><h2>Passing Grade SKD</h2><button type="button" class="btn ghost xs" onclick="go(\'stats\')">Statistik</button></div>' +
    '<div class="pg-deck">' + pgGaugeCard(0) + pgGaugeCard(1) + pgGaugeCard(2) + "</div>";

  /* Curated Mode Latihan Bento */
  var revDesc = due ? due + " soal jatuh tempo hari ini" : (upcoming ? upcoming + " terjadwal besok" : "Antrean bersih · SRS 2× benar");
  h += '<div class="sec-head"><h2>Mode Latihan</h2><button type="button" class="btn ghost xs" onclick="go(\'bahas\')">Pembahasan</button></div>' +
    '<div class="spotlight-grid">' +
    '<button type="button" class="mode-spot ' + (dailyDone ? "is-brand" : "is-amber") + '" onclick="' + (dailyDone ? "toast('Daily Challenge hari ini sudah selesai.')" : "startDaily()") + '">' +
    '<span class="mode-ic ' + (dailyDone ? "brand" : "amber") + '">' + ico("daily", 21) + "</span>" +
    '<span class="m-body"><span class="m-title">Daily Challenge ' + (dailyDone ? '<span class="chip ok sm">Selesai</span>' : '<span class="chip amber sm">Hari ini</span>') + '</span><span class="m-desc">' + (dailyDone ? "Target harian hari ini tuntas" : "10 soal acak harian · TWK, TIU & TKP") + "</span></span>" +
    '<span class="m-chev">' + ico("arrow", 18) + "</span></button>" +

    '<button type="button" class="mode-spot is-brand" onclick="go(\'tryout\')">' +
    '<span class="mode-ic brand">' + ico("tryout", 21) + "</span>" +
    '<span class="m-body"><span class="m-title">Try Out CAT <span class="chip sm num">' + toDone + "/" + BANK_META.tryoutCount + ' paket</span></span><span class="m-desc">Simulasi penuh 110 soal · 100 menit · skor PG otomatis</span></span>' +
    '<span class="m-chev">' + ico("arrow", 18) + "</span></button>" +
    "</div>";

  function toolTile(ic, title, desc, fn, icCls, extraCls, badge) {
    return '<button type="button" class="mode-tile' + (extraCls ? " " + extraCls : "") + '" onclick="' + fn + '">' +
      '<span class="mode-ic' + (icCls ? " " + icCls : "") + '">' + ico(ic, 20) + "</span>" +
      '<span class="m-body"><span class="m-title">' + esc(title) + (badge ? " " + badge : "") + '</span><span class="m-desc">' + esc(desc) + "</span></span>" +
      '<span class="m-chev">' + ico("arrow", 17) + "</span></button>";
  }

  h += '<div class="mode-grid">' +
    toolTile("drill", "Drilling per Topik", "Fokus 1 tipe soal · 36 topik", "go('latihan')", "brand", "", "") +
    toolTile("cepat", "Latihan Cepat", "5–50 soal adaptif instan", "showCepat()", "", "", "") +
    toolTile("review", "Utang Review", revDesc, "startReview()", due ? "amber" : "", due ? "is-due" : "", due ? '<span class="chip amber sm">' + due + "</span>" : "") +
    toolTile("kesiapan", "Tes Kesiapan", "30 soal · ±20 menit · diagnostik", "startKesiapan()", "", "", "") +
    toolTile("search", "Jelajahi Bank Soal", "Cari & simpan dari " + fmtNum(BANK_META.total) + " soal", "renderJelajah()", "", "", "") +
    toolTile("materi", "Rumus & Materi", "Konsep inti, langkah & jebakan umum", "go('materi')", "brand", "", "") +
    "</div>";

  var signed = typeof FB !== "undefined" && FB && FB.user;
  h += '<footer class="dash-foot">' +
    '<div class="frow">' +
    '<span class="xs-txt muted">' + (signed ? "Tersinkron ke " + esc(FB.user.email || "akunmu") + "." : "Progres tersimpan lokal · login opsional.") + "</span>" +
    '<span class="foot-acts">' +
    '<button type="button" class="btn ghost xs" onclick="exportProgress()">Ekspor JSON</button>' +
    '<button type="button" class="btn ghost xs" onclick="document.getElementById(\'impFileHome\').click()">Impor JSON</button></span>' +
    '<input type="file" id="impFileHome" accept="application/json,.json" style="display:none" onchange="importProgressFile(this)">' +
    "</div>" +
    '<a class="foot-link" href="https://saweria.co/Bumbha" target="_blank" rel="noopener">' + ico("kopi", 15) + "Traktir Kopi</a>" +
    "</footer></div>";

  app.innerHTML = h;
  bindMagneticButtons();
}

function showCepat() {
  openSheet("Latihan Cepat",
    '<p class="muted small">Soal dipilih adaptif memprioritaskan review jatuh tempo dan topik lemah.</p>' +
    '<div class="grid" style="margin-top:.75rem">' +
    '<button type="button" class="btn ghost block" onclick="closeSheet();startCepat(5)">5 soal · ±5 menit</button>' +
    '<button type="button" class="btn brand block" onclick="closeSheet();startCepat(10)">10 soal · ±10 menit</button>' +
    '<button type="button" class="btn ghost block" onclick="closeSheet();startCepat(20)">20 soal · ±20 menit</button>' +
    '<button type="button" class="btn ghost block" onclick="closeSheet();startCepat(50)">50 soal · ±45 menit</button></div>');
}

/* ==========================================================================
   9. RUMUS & MATERI (DESKTOP SPLIT INSPECTOR + MOBILE EXPAND)
   ========================================================================== */
var MATERI_DATA = null, MATERI_PROMISE = null, MATERI_CAT = "SEMUA", MATERI_Q = "", MATERI_OPEN = null;
function loadMateri() {
  if (MATERI_DATA) return Promise.resolve(MATERI_DATA);
  if (MATERI_PROMISE) return MATERI_PROMISE;
  MATERI_PROMISE = fetch("assets/materi.json")
    .then(function (r) { if (!r.ok) throw new Error("materi"); return r.json(); })
    .then(function (data) { if (!data || !Array.isArray(data.categories)) throw new Error("materi"); MATERI_DATA = data; return data; })
    .catch(function (err) { MATERI_PROMISE = null; throw err; });
  return MATERI_PROMISE;
}
function setMateriCat(cat) { MATERI_CAT = cat; renderMateri(); }
function setMateriQuery(q) { MATERI_Q = q || ""; updateMateriList(); }
function selectMateri(id) {
  var isDesktop = window.matchMedia && window.matchMedia("(min-width: 58rem)").matches;
  MATERI_OPEN = (!isDesktop && MATERI_OPEN === id) ? null : id;
  updateMateriList();
}
function materiMatches(cat, group, topic) {
  if (MATERI_CAT !== "SEMUA" && MATERI_CAT !== cat.id) return false;
  var q = MATERI_Q.trim().toLowerCase();
  if (!q) return true;
  var hay = [cat.id, cat.label, group.name, topic.title, topic.summary]
    .concat(topic.points || [], topic.steps || [], topic.traps || [], [topic.example || ""])
    .join(" ").toLowerCase();
  return q.split(/\s+/).every(function (word) { return hay.indexOf(word) >= 0; });
}
function materiDetailHTML(topic, catId) {
  function list(items) { return "<ul>" + (items || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; }
  var bagIdx = BAG.indexOf(catId);
  return '<section class="materi-block"><h3>Poin kunci</h3>' + list(topic.points) + "</section>" +
    '<section class="materi-block"><h3>Cara mengerjakan</h3>' + list(topic.steps) + "</section>" +
    '<section class="materi-note"><h3>Jebakan umum</h3>' + list(topic.traps) + "</section>" +
    (topic.example ? '<div class="materi-example"><b>Contoh:</b> ' + esc(topic.example.replace(/^Contoh:\s*/, "")) + "</div>" : "") +
    (bagIdx >= 0 ? '<div style="margin-top:1rem"><button type="button" class="btn soft sm" onclick="drillBag=' + bagIdx + ';S.drillBag=' + bagIdx + ';save();go(\'latihan\')">Buka Drilling ' + catId + "</button></div>" : "");
}
function materiWorkspaceHTML() {
  if (!MATERI_DATA) return '<div class="bank-loading-bar" role="status">Memuat Rumus &amp; Materi…</div>';
  var visible = [], listHtml = "";
  MATERI_DATA.categories.forEach(function (cat) {
    (cat.groups || []).forEach(function (group) {
      var topics = (group.topics || []).filter(function (topic) { return materiMatches(cat, group, topic); });
      topics.forEach(function (tp) { visible.push({ cat: cat, group: group, topic: tp }); });
    });
  });
  if (!visible.length) return '<div class="empty"><b>Topik tidak ditemukan.</b><p class="muted small">Coba kata kunci lain atau pilih kategori Semua.</p></div>';
  var active = visible.filter(function (v) { return v.topic.id === MATERI_OPEN; })[0];
  var isDesktop = window.matchMedia && window.matchMedia("(min-width: 58rem)").matches;
  if (!active && isDesktop) { active = visible[0]; MATERI_OPEN = active.topic.id; }

  MATERI_DATA.categories.forEach(function (cat) {
    (cat.groups || []).forEach(function (group) {
      var topics = (group.topics || []).filter(function (topic) { return materiMatches(cat, group, topic); });
      if (!topics.length) return;
      listHtml += '<section class="materi-group"><h2>' + esc(group.name) + ' <span class="chip bag-' + esc(cat.id) + '">' + esc(cat.id) + '</span></h2><div class="materi-list">';
      topics.forEach(function (topic) {
        var open = MATERI_OPEN === topic.id;
        listHtml += '<article class="materi-topic' + (open ? " open" : "") + '">' +
          '<button type="button" class="materi-head" aria-expanded="' + open + '" onclick="selectMateri(\'' + jsArg(topic.id) + '\')">' +
          '<span class="materi-head-main"><span class="materi-title">' + esc(topic.title) + '</span><span class="materi-summary">' + esc(topic.summary) + "</span></span>" +
          '<svg class="materi-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>' +
          "</button>" + (open ? '<div class="materi-detail-inline">' + materiDetailHTML(topic, cat.id) + "</div>" : "") + "</article>";
      });
      listHtml += "</div></section>";
    });
  });

  var inspectorHtml = active
    ? '<aside class="inspector-pane materi-inspector-desk" aria-label="Detail materi terpilih"><div class="pg-head"><h2>' + esc(active.topic.title) + '</h2><span class="chip bag-' + esc(active.cat.id) + '">' + esc(active.cat.id) + '</span></div><p class="muted small" style="margin-bottom:.75rem">' + esc(active.topic.summary) + "</p>" + materiDetailHTML(active.topic, active.cat.id) + "</aside>"
    : '<aside class="inspector-pane materi-inspector-desk"><p class="muted small">Pilih salah satu topik di kiri untuk membaca ringkasan rumus, langkah kerja, dan jebakan umumnya.</p></aside>';

  return '<p class="xs-txt muted" aria-live="polite" style="margin:0 0 .75rem">' + visible.length + ' topik ditampilkan</p><div class="split-workspace"><div>' + listHtml + "</div>" + inspectorHtml + "</div>";
}
function updateMateriList() { var el = document.getElementById("materiList"); if (el) el.innerHTML = materiWorkspaceHTML(); }
function renderMateri() {
  var cats = [["SEMUA", "Semua"], ["TIU", "TIU"], ["TWK", "TWK"], ["TKP", "TKP"]];
  var h = '<div class="view-enter"><h1>Rumus &amp; Materi</h1>' +
    '<p class="muted small" style="max-width:62ch">Pelajari konsep inti, langkah pengerjaan, dan jebakan yang sering muncul sebelum masuk latihan.</p>' +
    '<div class="materi-tools"><div><label class="flabel" for="materiSearch">Cari topik</label>' +
    '<input type="search" id="materiSearch" value="' + esc(MATERI_Q) + '" placeholder="Mis. silogisme, Pancasila, pelayanan publik" autocomplete="off" oninput="setMateriQuery(this.value)"></div>' +
    '<div class="seg" data-spring-seg role="group" aria-label="Filter kategori materi"><span class="seg-pill" aria-hidden="true"></span>' +
    cats.map(function (c) {
      return '<button type="button" class="' + (MATERI_CAT === c[0] ? "on" : "") + '" aria-pressed="' + (MATERI_CAT === c[0]) + '" onclick="setMateriCat(\'' + c[0] + '\')">' + c[1] + "</button>";
    }).join("") + '</div></div><div id="materiList">' + materiWorkspaceHTML() + "</div></div>";
  app.innerHTML = h;
  hydrateSegPills(false);
  if (!MATERI_DATA) {
    loadMateri().then(function () { if (ROUTE === "materi") updateMateriList(); })
      .catch(function () {
        if (ROUTE !== "materi") return;
        var el = document.getElementById("materiList");
        if (el) el.innerHTML = '<div class="empty"><b>Materi gagal dimuat.</b><p class="muted small">Periksa koneksimu lalu coba lagi.</p><button type="button" class="btn brand sm" onclick="renderMateri()">Coba Lagi</button></div>';
      });
  }
}

/* ==========================================================================
   10. LATIHAN HUB & DRILLING CARDS
   ========================================================================== */
var drillBag = 0;
function renderLatihan() {
  if (S.drillBag != null && drillBag === 0) drillBag = S.drillBag;
  var due = dueReview().length, upc = upcomingReview().length;
  var h = '<div class="view-enter"><h1>Latihan & Drilling</h1><p class="muted small">Fokus drilling satu topik hingga penguasaan di atas 80/100, atau pilih mode cepat di bawah.</p>';

  h += '<div class="sec-head" style="margin-top:1.1rem"><h2>Drilling per Topik</h2>' +
    '<div class="seg" data-spring-seg role="group" aria-label="Pilih bagian drilling"><span class="seg-pill" aria-hidden="true"></span>' +
    BAG.map(function (b, i) {
      return '<button type="button" class="' + (drillBag === i ? "on" : "") + '" aria-pressed="' + (drillBag === i) + '" onclick="drillBag=' + i + ";S.drillBag=" + i + ';save();renderLatihan()">' + b + " · " + fmtNum(byBag[i].length) + "</button>";
    }).join("") + "</div></div>";

  var topics = Object.keys(byTopic).filter(function (k) { return +k.split("|")[0] === drillBag; }).map(function (k) { return k.split("|")[1]; });
  topics.sort(function (a, b) {
    var ma = mastery(drillBag, a), mb = mastery(drillBag, b);
    if (ma === null && mb === null) return a.localeCompare(b);
    if (ma === null) return 1; if (mb === null) return -1;
    return ma - mb;
  });

  h += '<div class="topic-grid">';
  topics.forEach(function (tp) {
    var pool = playablePool(byTopic[drillBag + "|" + tp] || []);
    var m = mastery(drillBag, tp);
    var badge = m === null ? "" : (m >= 80 ? '<span class="chip ok sm num">' + m + "/100</span>" : '<span class="chip amber sm num">' + m + "/100</span>");
    h += '<div class="topic-card"><div class="topic-meta"><div class="topic-top"><b>' + esc(tp) + '</b> <span class="muted xs-txt num">' + fmtNum(pool.length) + " soal</span> " + badge + "</div>" +
      (m !== null ? '<div class="bar' + (m < 80 ? " warn" : "") + '" style="margin:.48rem 0 0;max-width:14rem"><i style="width:' + m + '%"></i><span class="tick" style="left:80%"></span></div>' : "") +
      '</div><button type="button" class="btn ' + (m !== null && m < 80 ? "brand" : "soft") + ' xs" onclick="showDrillSize(' + drillBag + ",'" + jsArg(tp) + '\')">Latih</button></div>';
  });
  h += "</div>";

  function quickTile(ic, title, desc, fn, icCls, extraCls, badge) {
    return '<button type="button" class="mode-tile' + (extraCls ? " " + extraCls : "") + '" onclick="' + fn + '">' +
      '<span class="mode-ic' + (icCls ? " " + icCls : "") + '">' + ico(ic, 19) + "</span>" +
      '<span class="m-body"><span class="m-title">' + esc(title) + (badge ? " " + badge : "") + '</span><span class="m-desc">' + esc(desc) + "</span></span>" +
      '<span class="m-chev">' + ico("arrow", 16) + "</span></button>";
  }
  h += '<div class="sec-head"><h2>Mode Latihan Lainnya</h2></div>' +
    '<div class="mode-grid">' +
    quickTile("review", "Utang Review", due ? due + " jatuh tempo" : (upc ? upc + " besok" : "Antrean bersih"), "startReview()", due ? "amber" : "", due ? "is-due" : "", due ? '<span class="chip amber sm">' + due + "</span>" : "") +
    quickTile("cepat", "Latihan Cepat", "5–50 soal adaptif", "showCepat()", "brand", "", "") +
    quickTile("kesiapan", "Tes Kesiapan", "30 soal · ±20 menit", "startKesiapan()", "", "", "") +
    quickTile("search", "Jelajahi Soal", "Cari & saring " + fmtNum(BANK_META.total) + " soal", "renderJelajah()", "", "", "") +
    quickTile("bahas", "Pembahasan", "Riwayat sesi & arsip topik", "go('bahas')", "", "", "") +
    quickTile("materi", "Rumus & Materi", "Ringkasan konsep inti", "go('materi')", "brand", "", "") +
    "</div></div>";
  app.innerHTML = h;
  hydrateSegPills(false);
}

/* ==========================================================================
   11. JELAJAHI BANK SOAL
   ========================================================================== */
var jState = { q: "", bag: -1, paket: -1, topic: "", bmOnly: false, shown: 30 };
var jDebounce = null;
function renderJelajah() {
  withBank(function () {
    ROUTE = "latihan"; setNav(false); setFocus(false);
    document.title = "Jelajahi Soal — Lolosin";
    var bmCount = Object.keys(S.bookmarks || {}).length;
    var h = '<div class="view-enter"><button type="button" class="btn ghost xs" onclick="go(\'latihan\')" style="margin-bottom:.65rem">' + CHEVL + " Latihan</button>" +
      "<h1>Jelajahi Bank Soal</h1>" +
      '<div class="filters" style="margin:.85rem 0 .7rem">' +
      '<div><label class="flabel" for="jq">Cari kata di soal atau pembahasan</label><input type="search" id="jq" placeholder="Mis. BPUPKI, silogisme, deret…" value="' + esc(jState.q) + '"></div>' +
      '<div><label class="flabel" for="jbag">Bagian</label><select id="jbag"><option value="-1">Semua bagian</option>' + BAG.map(function (b, i) { return '<option value="' + i + '"' + (jState.bag === i ? " selected" : "") + ">" + b + "</option>"; }).join("") + "</select></div>" +
      '<div><label class="flabel" for="jpaket">Paket</label><select id="jpaket"><option value="-1">Semua paket</option>' + PAKETS.map(function (p, i) { return '<option value="' + i + '"' + (jState.paket === i ? " selected" : "") + ">" + esc(dispPaket(p)) + "</option>"; }).join("") + "</select></div>" +
      '<div><label class="flabel" for="jtopic">Topik</label><select id="jtopic"><option value="">Semua topik</option></select></div></div>' +
      '<div style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;margin-bottom:.75rem">' +
      '<button type="button" class="nav-pill' + (jState.bmOnly ? " on" : "") + '" id="jBmBtn" onclick="jState.bmOnly=!jState.bmOnly;jState.shown=30;this.classList.toggle(\'on\',jState.bmOnly);drawJ()">Hanya Tersimpan (' + bmCount + ")</button>" +
      '<button type="button" class="nav-pill" onclick="resetJ()">Reset Filter</button></div>' +
      '<div id="jtools"></div><div id="jlist" class="grid"></div><div id="jmore" style="margin-top:1rem"></div></div>';
    app.innerHTML = h;
    var topicSel = document.getElementById("jtopic");
    function fillTopics() {
      var set = {};
      QS.forEach(function (q) { if (jState.bag === -1 || q[1] === jState.bag) set[q[2]] = 1; });
      topicSel.innerHTML = '<option value="">Semua topik</option>' + Object.keys(set).sort().map(function (t) { return "<option" + (jState.topic === t ? " selected" : "") + ">" + esc(t) + "</option>"; }).join("");
    }
    fillTopics();
    function apply() {
      jState.q = document.getElementById("jq").value.trim().toLowerCase();
      jState.bag = +document.getElementById("jbag").value;
      jState.paket = +document.getElementById("jpaket").value;
      jState.topic = topicSel.value; jState.shown = 30; drawJ();
    }
    document.getElementById("jq").addEventListener("input", function () { if (jDebounce) clearTimeout(jDebounce); jDebounce = setTimeout(apply, 180); });
    document.getElementById("jbag").addEventListener("change", function () { jState.bag = +this.value; fillTopics(); apply(); });
    document.getElementById("jpaket").addEventListener("change", apply);
    topicSel.addEventListener("change", apply);
    drawJ();
  }, true);
}
function resetJ() { jState = { q: "", bag: -1, paket: -1, topic: "", bmOnly: false, shown: 30 }; renderJelajah(); }
function jFiltered() {
  return QS.filter(function (q) {
    if (jState.bmOnly && !(S.bookmarks && S.bookmarks[qid(q)])) return false;
    if (jState.bag >= 0 && q[1] !== jState.bag) return false;
    if (jState.paket >= 0 && q[0] !== jState.paket) return false;
    if (jState.topic && q[2] !== jState.topic) return false;
    if (jState.q && (q[4] + " " + (q[7] || "")).toLowerCase().indexOf(jState.q) < 0) return false;
    return true;
  });
}
function qDetailHTML(q) {
  var imgOnly = isImageOnlyOpts(q), bm = !!(S.bookmarks && S.bookmarks[qid(q)]);
  var optsHtml = q[5].map(function (o, i) {
    return '<div class="opt' + (isBest(q, i) ? " right" : "") + '"><span class="lt">' + LET[i] + "</span>" +
      (imgOnly ? "" : '<span class="opt-txt">' + optHTML(o) + "</span>") +
      (q[8] ? '<span class="skor num">' + q[8][i] + " pt</span>" : "") + "</div>";
  }).join("");
  return '<details class="qex"><summary><div class="kv">' + bagChip(q[1]) + '<span class="chip sm">' + esc(q[2]) + "</span>" + figTag(q) + "</div>" +
    '<div class="qex-prev">' + esc(previewText(q[4]).slice(0, 185)) + (previewText(q[4]).length > 185 ? "…" : "") + "</div></summary>" +
    '<div style="display:flex;justify-content:flex-end;margin-top:.35rem"><button type="button" class="bm-btn' + (bm ? " on" : "") + '" data-bm="' + qid(q) + '" aria-pressed="' + bm + '" onclick="toggleBookmark(' + qid(q) + ')">' + BM_ICO(bm) + (bm ? "Tersimpan" : "Simpan") + "</button></div>" +
    '<div class="qtext" style="margin-top:.35rem">' + stemHTML(q) + '</div><div class="opts' + (imgOnly ? " ljk-strip" : "") + '">' + optsHtml + "</div>" +
    (q[7] || q[11]
      ? '<div class="fb ok"><p class="fb-t">Pembahasan · Kunci ' + LET[q[6]] + '</p><div class="bahas">' + bahasHTML(q[7]) + bahasImgHTML(q) + "</div></div>"
      : '<p class="muted small" style="margin-top:.7rem">Kunci jawaban: <b>' + LET[q[6]] + "</b>. Pembahasan tertulis belum tersedia.</p>") + "</details>";
}
function drawJ() {
  var list = jFiltered();
  var tools = document.getElementById("jtools"), el = document.getElementById("jlist"), more = document.getElementById("jmore");
  var th = '<div style="display:flex;align-items:center;justify-content:space-between;gap:.65rem;flex-wrap:wrap;margin-bottom:.75rem"><p class="muted small" style="margin:0"><b>' + fmtNum(list.length) + "</b> soal ditemukan.</p>";
  if (list.length) {
    if (jState.paket >= 0) th += '<button type="button" class="btn brand sm" onclick="startPaketLatihan(' + jState.paket + ')">Latih paket ini (' + fmtNum(list.length) + " soal)</button>";
    else { var take = Math.min(20, list.length); th += '<button type="button" class="btn soft sm" onclick="startFilteredPractice(' + take + ')">Latih ' + take + " soal dari hasil ini</button>"; }
  }
  tools.innerHTML = th + "</div>";
  el.innerHTML = list.slice(0, jState.shown).map(qDetailHTML).join("") || '<div class="empty">Tidak ada soal yang cocok.<div style="margin-top:.85rem"><button type="button" class="btn ghost sm" onclick="resetJ()">Reset Filter</button></div></div>';
  more.innerHTML = list.length > jState.shown ? '<button type="button" class="btn ghost block" onclick="jState.shown+=30;drawJ()">Muat 30 soal lagi (' + fmtNum(list.length - jState.shown) + " tersisa)</button>" : "";
}
function startFilteredPractice(n) {
  var list = playablePool(jFiltered());
  if (!list.length) { toast("Tidak ada soal siap latih di filter ini."); return; }
  var items = pickSmart(list, n, { includeMastered: true });
  var lbl = jState.bmOnly ? "Latihan Soal Tersimpan" : (jState.topic ? "Latihan · " + jState.topic : "Latihan Hasil Filter");
  startPractice({ mode: "cepat", label: lbl, items: items });
}

/* ==========================================================================
   12. SESSION ENGINE (PRACTICE + EXAM CAT + TACTILE MICRO-FEEDBACK)
   ========================================================================== */
var SES = null, TIMER = null, TIMER_END = 0, LAST_TICK_SAVE = 0;
function stopTimer() { if (TIMER) { clearInterval(TIMER); TIMER = null; } TIMER_END = 0; }
function startTimer(sec, onTick, onEnd) {
  stopTimer();
  TIMER_END = Date.now() + Math.max(1, sec) * 1000;
  LAST_TICK_SAVE = Date.now();
  onTick(sec, true);
  TIMER = setInterval(function () {
    var left = Math.max(0, Math.ceil((TIMER_END - Date.now()) / 1000));
    onTick(left, false);
    if (left <= 0) { stopTimer(); onEnd(); }
  }, 500);
}
function fmtTime(s) { s = Math.max(0, Math.floor(s || 0)); return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); }

function startPractice(cfg) {
  SES = { sid: "s" + Date.now().toString(36) + Math.floor(Math.random() * 9999), kind: "practice", mode: cfg.mode, label: cfg.label, items: cfg.items, idx: 0, picks: {}, secs: {}, inReview: !!cfg.inReview, t0: Date.now() };
  renderPractice(true);
}
function practiceStats() {
  var ok = 0, bad = 0;
  SES.items.forEach(function (q) { var p = SES.picks[qid(q)]; if (p !== undefined) { if (isBest(q, p)) ok++; else bad++; } });
  return { ok: ok, bad: bad, done: ok + bad };
}
function renderPractice(scrollTop, justPickedIdx) {
  setFocus(true);
  document.title = SES.label + " — Lolosin";
  var q = SES.items[SES.idx], total = SES.items.length, id = qid(q);
  var picked = SES.picks[id], answered = picked !== undefined;
  var st = practiceStats(), imgOnly = isImageOnlyOpts(q), bm = !!(S.bookmarks && S.bookmarks[id]);
  var pct = Math.round((st.done / Math.max(1, total)) * 100);

  var h = '<div class="sesswrap prac-mode">' +
    '<div class="sess-top"><div class="row">' +
    '<button type="button" class="btn ghost xs" onclick="quitSession()" aria-label="Keluar dari sesi latihan">' + CHEVL + '<span class="sess-quit-t">Keluar</span></button>' +
    '<h1 class="sess-h"><span class="sess-h-short">' + esc(SES.label.replace(/^Tryout SKD · /, "Tryout ")) + '</span><span class="sess-h-full">' + esc(SES.label) + "</span></h1>" +
    '<span class="sess-stat num" aria-label="' + st.ok + " benar, " + st.bad + ' belum tepat"><span class="status-ok">✓ ' + st.ok + '</span><span style="opacity:.4">·</span><span class="status-bad">✗ ' + st.bad + "</span></span>" +
    '<span class="sess-disp-desk">' + fsCtlHTML() + '<button type="button" class="btn ghost xs" onclick="cycleTheme()" aria-label="Ganti tema baca" title="Ganti tema">' + (THEME_META[THEME] || THEME_META.terang).ico + "</button></span>" +
    '<button type="button" class="btn ghost xs sess-disp-mob" onclick="openDisplaySettings()" aria-label="Pengaturan tampilan dan ukuran teks">Aa</button>' +
    '</div><div class="prog" aria-hidden="true"><i style="width:' + pct + '%"></i></div></div>' +
    '<div class="prac-wrap"><article class="qcard"><div class="qhead">' +
    '<span class="qnum num">Soal ' + (SES.idx + 1) + " / " + total + "</span>" +
    bagChip(q[1]) + '<span class="chip sm">' + esc(q[2]) + "</span>" + figTag(q) +
    (SES.inReview && answered && isBest(q, picked) ? '<span class="chip ok sm">Tuntas</span>' : "") +
    '<span class="qhead-acts"><button type="button" class="bm-btn' + (bm ? " on" : "") + '" data-bm="' + id + '" aria-pressed="' + bm + '" onclick="toggleBookmark(' + id + ')">' + BM_ICO(bm) + (bm ? "Tersimpan" : "Simpan") + "</button></span>" +
    '</div><div class="qtext">' + stemHTML(q) + '</div><div class="opts' + (imgOnly ? " ljk-strip" : "") + '">';

  q[5].forEach(function (o, i) {
    var cls = "opt";
    if (answered) {
      if (isBest(q, i)) { cls += " right"; if (justPickedIdx === i) cls += " just-right"; }
      else if (picked === i) { cls += " wrong"; if (justPickedIdx === i) cls += " just-wrong"; }
    } else if (picked === i) cls += " sel";
    h += '<button type="button" data-popt="' + i + '" class="' + cls + '" ' + (answered ? "disabled" : "") + ' onclick="pickPractice(' + i + ')">' +
      '<span class="lt">' + LET[i] + "</span>" +
      (imgOnly ? "" : '<span class="opt-txt">' + optHTML(o) + "</span>") +
      (answered && q[8] ? '<span class="skor num">' + q[8][i] + " pt</span>" : "") + "</button>";
  });
  h += "</div>";

  if (answered) {
    var best = isBest(q, picked);
    var bestOptTxt = imgOnly ? "" : ". " + optHTML(q[5][q[6]]);
    h += '<div class="fb ' + (best ? "ok" : "bad") + '" id="fbPanel">' +
      '<p class="fb-t">' + (best ? "Tepat" : "Belum tepat") +
      (q[1] === 2 ? ' <span class="chip sm">Skor ' + scoreOf(q, picked) + "/5</span>" : "") +
      (!best ? ' <span class="chip amber sm">+ Utang Review</span>' : "") + "</p>" +
      '<p class="small">Kunci: <b>' + LET[q[6]] + bestOptTxt + "</b></p>" +
      (q[7] || q[11] ? '<div class="bahas">' + bahasHTML(q[7]) + bahasImgHTML(q) + "</div>" : "") + "</div>";
  }
  h += "</article>" +
    '<p class="kbd-hint">Pintasan keyboard: <kbd>A</kbd>–<kbd>E</kbd> pilih jawaban · <kbd>←</kbd> <kbd>→</kbd> / <kbd>Enter</kbd> pindah soal · <kbd>N</kbd> daftar soal</p></div>' +
    '<div class="sess-bar"><div class="sess-bar-in">' +
    '<button type="button" class="btn ghost xs" ' + (SES.idx > 0 ? "" : "disabled") + ' onclick="navPractice(-1)" aria-label="Soal sebelumnya">' + CHEVL + "</button>" +
    '<button type="button" class="btn ghost xs" onclick="openPracticeNavSheet()" aria-label="Buka daftar nomor soal">' + ico("grid", 15) + '<span class="num">' + (SES.idx + 1) + "/" + total + "</span></button>" +
    '<span style="flex:1"></span>' +
    (answered && SES.mode === "drilling" ? '<button type="button" class="btn soft xs" onclick="soalSejenis()">+ Soal Sejenis</button>' : "") +
    (SES.idx < total - 1
      ? '<button type="button" class="btn go xs" ' + (answered ? "" : "disabled") + ' onclick="navPractice(1)">Berikutnya' + CHEVR + "</button>"
      : '<button type="button" class="btn go xs" ' + (answered ? "" : "disabled") + ' onclick="finishPractice()">Selesai</button>') +
    "</div></div></div>";

  app.innerHTML = h;
  if (scrollTop) window.scrollTo(0, 0);
  syncThemeUI();
  saveSession();
  if (justPickedIdx != null && isBest(q, justPickedIdx)) {
    var lt = document.querySelector('[data-popt="' + justPickedIdx + '"] .lt');
    if (lt) spawnBurst(lt);
  }
}
function navPractice(delta) { var next = SES.idx + delta; if (next < 0 || next >= SES.items.length) return; SES.idx = next; SES.t0 = Date.now(); renderPractice(true); }
function jumpPractice(i) { closeSheet(); SES.idx = i; SES.t0 = Date.now(); renderPractice(true); }
function openPracticeNavSheet() {
  var html = '<div class="legend"><span><i style="background:var(--ok-solid);border-color:var(--ok-solid)"></i>Tepat</span><span><i style="background:var(--bad-solid);border-color:var(--bad-solid)"></i>Belum tepat</span><span><i style="background:var(--surface)"></i>Belum dijawab</span></div>' +
    '<div class="navgrid" role="group" aria-label="Daftar nomor soal">' +
    SES.items.map(function (qq, i) {
      var p = SES.picks[qid(qq)], dn = p !== undefined, ok = dn && isBest(qq, p);
      return '<button type="button" class="' + (dn ? (ok ? "ok-c" : "bad-c") : "") + (i === SES.idx ? " cur" : "") + '" aria-label="Soal ' + (i + 1) + '"' + (i === SES.idx ? ' aria-current="true"' : "") + ' onclick="jumpPractice(' + i + ')">' + (i + 1) + "</button>";
    }).join("") + "</div>";
  openSheet("Daftar Soal (" + SES.items.length + ")", html);
}
function pickPractice(i) {
  var q = SES.items[SES.idx], id = qid(q);
  if (SES.picks[id] !== undefined) return;
  var sec = Math.min(300, Math.max(1, Math.round((Date.now() - SES.t0) / 1000)));
  SES.picks[id] = i; SES.secs[id] = sec;
  recordAnswer(q, i, sec, SES.inReview, false);
  var y = window.scrollY;
  renderPractice(false, i);
  window.scrollTo(0, y);
  var fb = document.getElementById("fbPanel");
  if (fb && fb.getBoundingClientRect().bottom > window.innerHeight - 64) fb.scrollIntoView({ behavior: "smooth", block: "nearest" });
}
function soalSejenis() {
  var q = SES.items[SES.idx];
  var pool = playablePool(byTopic[q[1] + "|" + q[2]] || []).filter(function (x) { return qid(x) !== qid(q) && SES.items.indexOf(x) < 0; });
  var picks = pickSmart(pool, 1, { includeMastered: true });
  if (!picks.length) { toast("Tidak ada soal sejenis lain yang tersisa di topik ini."); return; }
  SES.items.splice(SES.idx + 1, 0, picks[0]);
  SES.idx++; SES.t0 = Date.now();
  renderPractice(true);
  toast("Soal sejenis ditambahkan.");
}
function quitSession() {
  openSheet("Keluar dari sesi latihan?",
    '<p class="muted small">Semua jawaban yang sudah dipilih tetap tercatat. Sesi tersimpan otomatis agar bisa dilanjutkan dari Beranda.</p>' +
    '<div class="grid" style="margin-top:.95rem">' +
    '<button type="button" class="btn brand block" onclick="closeSheet();pausePractice()">Keluar, lanjutkan nanti</button>' +
    '<button type="button" class="btn ghost block" onclick="closeSheet();endPracticeHere()">Akhiri &amp; buang sisa sesi</button>' +
    '<button type="button" class="btn ghost block" onclick="closeSheet()">Tetap berlatih</button></div>');
}
function pausePractice() { saveSession(); SES = null; go("home"); toast("Sesi tersimpan di Beranda."); }
function endPracticeHere() { clearSessionSave(); SES = null; go("home"); }
function finishPractice() {
  var items = SES.items, answered = 0, bestN = 0, secSum = 0, perBag = {};
  items.forEach(function (q) {
    var id = qid(q);
    if (SES.picks[id] !== undefined) {
      answered++; if (isBest(q, SES.picks[id])) bestN++;
      secSum += SES.secs[id] || 0;
      var b = BAG[q[1]]; perBag[b] = perBag[b] || { n: 0, b: 0 }; perBag[b].n++;
      if (isBest(q, SES.picks[id])) perBag[b].b++;
    }
  });
  var sess = { id: Date.now(), ts: Date.now(), mode: SES.mode, label: SES.label, items: items.map(function (q) { return { q: qid(q), pick: SES.picks[qid(q)] !== undefined ? SES.picks[qid(q)] : null, sec: SES.secs[qid(q)] || 0, flag: false }; }) };
  S.hist.unshift(sess); if (S.hist.length > 60) S.hist.length = 60;
  if (SES.mode === "daily") S.daily[todayStr()] = { done: true, ts: Date.now() };
  save();
  var avg = answered ? Math.round(secSum / answered) : 0;
  var acc = answered ? Math.round((bestN / answered) * 100) : 0;
  var h = '<div class="view-enter"><h1>Sesi Selesai</h1><p class="muted small">' + esc(SES.label) + "</p>" +
    '<div class="grid c3" style="margin-top:1rem">' +
    '<section class="card"><h2 class="ct">Akurasi</h2><div class="pg-big num" style="margin-top:.3rem"><span data-countup="' + acc + '">0</span>%</div><p class="muted xs-txt">' + bestN + " jawaban tepat dari " + answered + " soal.</p></section>" +
    '<section class="card"><h2 class="ct">Rata-rata waktu</h2><div class="pg-big num" style="margin-top:.3rem"><span data-countup="' + avg + '">0</span><span class="pg-sub"> dtk/soal</span></div><p class="muted xs-txt">Target: TWK 50 · TIU 80 · TKP 45 dtk.</p></section>' +
    '<section class="card"><h2 class="ct">Antrean Review</h2><div class="pg-big num" style="margin-top:.3rem">' + allReviewIds().length + '<span class="pg-sub"> soal</span></div><p class="muted xs-txt">' + dueReview().length + " jatuh tempo, " + upcomingReview().length + " mendatang.</p></section></div>" +
    '<section class="card" style="margin-top:.9rem"><h2 class="ct" style="margin-bottom:.5rem">Ringkasan per Bagian</h2>' +
    Object.keys(perBag).map(function (b) { return '<div class="trow"><span>' + bagChip(BAG.indexOf(b)) + '</span><span class="num"><b>' + perBag[b].b + "</b> / " + perBag[b].n + " tepat</span></div>"; }).join("") + "</section>" +
    '<div class="sess-nav"><button type="button" class="btn ghost" onclick="go(\'home\')">Ke Beranda</button><span class="sp"></span><button type="button" class="btn brand" onclick="openBahas(' + sess.id + ')">Lihat Pembahasan</button></div></div>';
  clearSessionSave(); SES = null; setFocus(false); document.title = "Hasil Sesi — Lolosin";
  app.innerHTML = h; window.scrollTo(0, 0);
  document.querySelectorAll("[data-countup]").forEach(function (el) { countUp(el, 0, +el.getAttribute("data-countup"), 520); });
}

/* Exam Mode (Tes Kesiapan & Try Out CAT) */
var TICK_HTML = null;
function tickGridHTML() {
  if (!TICK_HTML) { var s = ""; for (var i = 0; i < 110; i++) s += "<i" + (i % 10 === 9 ? ' class="maj"' : "") + "></i>"; TICK_HTML = s; }
  return TICK_HTML;
}
function recordExamQuestionTime() {
  if (!SES || SES.kind !== "exam" || !SES.qStart) return;
  var q = SES.items[SES.idx]; if (!q) return;
  var id = qid(q), elapsed = Math.round((Date.now() - SES.qStart) / 1000);
  if (elapsed > 0) { SES.secs = SES.secs || {}; SES.secs[id] = Math.min(300, (SES.secs[id] || 0) + Math.min(180, elapsed)); }
  SES.qStart = Date.now();
}
function startExam(cfg) {
  SES = { sid: "s" + Date.now().toString(36) + Math.floor(Math.random() * 9999), kind: "exam", mode: cfg.mode, label: cfg.label, items: cfg.items, idx: 0, picks: {}, secs: {}, flags: {}, struck: {}, dur: cfg.dur, left: cfg.dur, paket: cfg.paket != null ? cfg.paket : null, qStart: Date.now(), navFilter: "all", navBag: -1 };
  renderExam(true);
  startTimer(cfg.dur, examTick, examTimeUp);
}
function examTick(left, forceSave) {
  if (!SES || SES.kind !== "exam") return;
  if (SES.left === left && !forceSave) return;
  SES.left = left;
  var el = document.getElementById("timerEl");
  if (el) { el.textContent = fmtTime(left); el.classList.toggle("low", left <= 300); el.classList.toggle("is-warning", left <= 600 && left > 300); }
  var now = Date.now();
  if (forceSave || now - LAST_TICK_SAVE >= 6000) { LAST_TICK_SAVE = now; saveSession(); }
}
function examTimeUp() { toast("Waktu habis! Jawaban dikumpulkan otomatis."); finishExam(); }
function quitExam() {
  recordExamQuestionTime();
  openSheet("Keluar dari ujian?",
    '<p class="muted small">Progresmu tersimpan otomatis: <b>' + Object.keys(SES.picks).length + " dari " + SES.items.length + '</b> soal terjawab, sisa waktu <b class="num">' + fmtTime(SES.left || SES.dur) + "</b>.</p>" +
    '<div class="grid" style="margin-top:.95rem">' +
    '<button type="button" class="btn brand block" onclick="closeSheet();pauseExam()">Keluar, lanjutkan nanti</button>' +
    '<button type="button" class="btn amber block" onclick="closeSheet();finishExam()">Kumpulkan sekarang</button>' +
    '<button type="button" class="btn ghost block" onclick="closeSheet()">Tetap di ujian</button></div>');
}
function pauseExam() { recordExamQuestionTime(); saveSession(); stopTimer(); SES = null; go("home"); toast("Sesi ujian tersimpan di Beranda."); }
function buildExamNavHTML(inSheet) {
  var total = SES.items.length, doneN = Object.keys(SES.picks).length, flagN = 0;
  Object.keys(SES.flags).forEach(function (k) { if (SES.flags[k]) flagN++; });
  var unansN = total - doneN, isFull = total === 110;
  var f = SES.navFilter || "all", fb = SES.navBag != null ? SES.navBag : -1;
  var h = '<div class="nav-stats"><div class="nav-stat-box"><b class="status-ok">' + doneN + '</b><span>Dijawab</span></div><div class="nav-stat-box"><b>' + unansN + '</b><span>Kosong</span></div><div class="nav-stat-box"><b class="status-warn">' + flagN + "</b><span>Ragu</span></div></div>";
  if (isFull) {
    h += '<div class="nav-pills bag-tabs" role="group" aria-label="Lompat bagian">' +
      [[-1, "Semua"], [0, "TWK"], [1, "TIU"], [2, "TKP"]].map(function (x) {
        return '<button type="button" class="nav-pill' + (fb === x[0] ? " on" : "") + '" onclick="setExamNavBag(' + x[0] + "," + (inSheet ? "true" : "false") + ')">' + x[1] + "</button>";
      }).join("") + "</div>";
  }
  h += '<div class="nav-pills" role="group" aria-label="Filter nomor soal">' +
    [["all", "Semua"], ["todo", "Belum (" + unansN + ")"], ["flag", "Ragu (" + flagN + ")"]].map(function (x) {
      return '<button type="button" class="nav-pill' + (f === x[0] ? " on" : "") + '" onclick="setExamNavFilter(\'' + x[0] + "'," + (inSheet ? "true" : "false") + ')">' + x[1] + "</button>";
    }).join("") + "</div>";
  var btns = "";
  SES.items.forEach(function (qq, i) {
    var id = qid(qq), dn = SES.picks[id] !== undefined, fl = !!SES.flags[id];
    if (fb >= 0 && qq[1] !== fb) return;
    if (f === "todo" && dn) return;
    if (f === "flag" && !fl) return;
    btns += '<button type="button" data-nav-i="' + i + '" class="' + (dn ? "done" : "") + (fl ? " flg" : "") + (i === SES.idx ? " cur" : "") + '" aria-label="Soal ' + (i + 1) + '"' + (i === SES.idx ? ' aria-current="true"' : "") + ' onclick="jumpExam(' + i + ')">' + (i + 1) + (fl ? '<span class="dot" aria-hidden="true"></span>' : "") + "</button>";
  });
  h += '<div class="navgrid" role="group" aria-label="Daftar nomor soal">' + (btns || '<p class="muted xs-txt" style="grid-column:1/-1;text-align:center;padding:.8rem 0">Tidak ada soal di filter ini.</p>') + "</div>";
  h += '<div class="legend"><span><i style="background:var(--go-bg);border-color:var(--go-bg)"></i>Dijawab</span><span><i style="background:var(--surface)"></i>Kosong</span><span><i style="background:var(--amber);border-color:var(--amber)"></i>Ragu</span></div>';
  return h;
}
function setExamNavFilter(f, inSheet) { SES.navFilter = f; if (inSheet) openExamNavSheet(); else { var side = document.getElementById("examSideInner"); if (side) side.innerHTML = buildExamNavHTML(false); } }
function setExamNavBag(b, inSheet) { SES.navBag = b; if (inSheet) openExamNavSheet(); else { var side = document.getElementById("examSideInner"); if (side) side.innerHTML = buildExamNavHTML(false); } }
function openExamNavSheet() { openSheet("Navigator Soal (" + Object.keys(SES.picks).length + "/" + SES.items.length + ")", buildExamNavHTML(true)); }
function updateTickGrid() {
  var tg = document.getElementById("tickGrid"); if (!tg || !SES) return;
  var cells = tg.children;
  for (var i = 0; i < SES.items.length && i < cells.length; i++) {
    var id = qid(SES.items[i]);
    cells[i].classList.toggle("on", SES.picks[id] !== undefined);
    cells[i].classList.toggle("flg", !!SES.flags[id]);
    cells[i].classList.toggle("cur", i === SES.idx);
  }
}
function renderExam(scrollTop) {
  setFocus(true);
  document.title = SES.label + " — Lolosin";
  var q = SES.items[SES.idx], total = SES.items.length, id = qid(q);
  var doneN = Object.keys(SES.picks).length, flagged = !!SES.flags[id], imgOnly = isImageOnlyOpts(q);
  var struckMap = (SES.struck && SES.struck[id]) || {}, left = SES.left || SES.dur;

  var h = '<div class="sesswrap">' +
    '<div class="sess-top"><div class="row">' +
    '<button type="button" class="btn ghost xs" onclick="quitExam()" aria-label="Keluar dari ujian">' + CHEVL + '<span class="sess-quit-t">Keluar</span></button>' +
    '<h1 class="sess-h"><span class="sess-h-short">' + esc(SES.label.replace(/^Tryout SKD · /, "Tryout ")) + '</span><span class="sess-h-full">' + esc(SES.label) + "</span></h1>" +
    '<span class="sess-disp-desk">' + fsCtlHTML() + '<button type="button" class="btn ghost xs" onclick="cycleTheme()" aria-label="Ganti tema baca" title="Ganti tema">' + (THEME_META[THEME] || THEME_META.terang).ico + "</button></span>" +
    '<button type="button" class="btn ghost xs sess-disp-mob" onclick="openDisplaySettings()" aria-label="Pengaturan tampilan dan ukuran teks">Aa</button>' +
    '<span class="timer num' + (left <= 300 ? " low" : left <= 600 ? " is-warning" : "") + '" id="timerEl" aria-label="Sisa waktu">' + fmtTime(left) + "</span>" +
    '<button type="button" class="btn amber xs" onclick="confirmFinishExam()">Kumpul</button></div>' +
    (total === 110 ? '<div class="tickgrid" id="tickGrid" aria-hidden="true">' + tickGridHTML() + "</div>" : '<div class="prog" aria-hidden="true"><i id="examProgBar" style="width:' + Math.round((doneN / Math.max(1, total)) * 100) + '%"></i></div>') +
    '</div><div class="exam-layout"><div class="exam-main"><article class="qcard"><div class="qhead">' +
    '<span class="qnum num">Soal ' + (SES.idx + 1) + " / " + total + "</span>" +
    bagChip(q[1]) + '<span class="chip sm">' + esc(q[2]) + "</span>" + figTag(q) +
    '<span id="flagBadgeSlot">' + (flagged ? '<span class="chip amber sm">Ragu-ragu</span>' : "") + "</span></div>" +
    '<div class="qtext">' + stemHTML(q) + '</div><div class="opts' + (imgOnly ? " ljk-strip" : "") + '" id="examOpts">';

  q[5].forEach(function (o, i) {
    var sel = SES.picks[id] === i, st = !!struckMap[i];
    if (imgOnly) {
      h += '<button type="button" data-opt-i="' + i + '" class="opt' + (sel ? " sel" : "") + '" aria-pressed="' + sel + '" onclick="pickExam(' + i + ')"><span class="lt">' + LET[i] + "</span></button>";
    } else {
      h += '<div class="opt-row"><button type="button" data-opt-i="' + i + '" class="opt' + (sel ? " sel" : "") + (st ? " struck" : "") + '" aria-pressed="' + sel + '" onclick="pickExam(' + i + ')">' +
        '<span class="lt">' + LET[i] + '</span><span class="opt-txt">' + optHTML(o) + "</span></button>" +
        '<button type="button" data-strike-i="' + i + '" class="strike-btn' + (st ? " on" : "") + '" aria-pressed="' + st + '" aria-label="Coret opsi ' + LET[i] + '" title="Coret opsi ' + LET[i] + '" onclick="toggleStrike(' + i + ')">' + STRIKEICO + "</button></div>";
    }
  });
  h += "</article>" +
    '<p class="kbd-hint">Pintasan keyboard: <kbd>A</kbd>–<kbd>E</kbd> pilih · <kbd>F</kbd> tandai ragu · <kbd>←</kbd> <kbd>→</kbd> pindah soal · <kbd>N</kbd> daftar soal</p></div>' +
    '<aside class="exam-side" aria-label="Navigator soal CAT"><div class="nav-panel"><div class="pg-head" style="margin-bottom:.2rem"><h2 class="ct">Navigator Soal</h2><span class="num xs-txt muted" id="sideDoneLbl">' + doneN + "/" + total + '</span></div><div id="examSideInner">' + buildExamNavHTML(false) + "</div></div></aside></div>" +
    '<div class="sess-bar"><div class="sess-bar-in">' +
    '<button type="button" id="flagBarBtn" class="btn ghost xs sb-flag' + (flagged ? " on" : "") + '" onclick="toggleFlag()" aria-pressed="' + flagged + '" aria-label="Tandai ragu-ragu">' + FLAGICO + '<span class="sb-flag-t">Ragu</span></button>' +
    '<button type="button" class="btn ghost xs" id="navOpenBtn" onclick="openExamNavSheet()" aria-label="Buka navigator soal">' + ico("grid", 15) + '<span class="num" id="barDoneLbl">' + doneN + "/" + total + "</span></button>" +
    '<button type="button" class="btn ghost xs" ' + (SES.idx > 0 ? "" : "disabled") + ' onclick="navExam(-1)" aria-label="Soal sebelumnya">' + CHEVL + "</button>" +
    '<span style="flex:1"></span>' +
    (SES.idx < total - 1 ? '<button type="button" class="btn go xs" onclick="navExam(1)">Berikutnya' + CHEVR + "</button>" : '<button type="button" class="btn amber xs" onclick="confirmFinishExam()">Kumpulkan Ujian</button>') +
    "</div></div></div>";
  app.innerHTML = h;
  if (scrollTop) window.scrollTo(0, 0);
  syncThemeUI();
  updateTickGrid();
  saveSession();
}
function navExam(delta) { var next = SES.idx + delta; if (next < 0 || next >= SES.items.length) return; recordExamQuestionTime(); SES.idx = next; renderExam(true); }
function jumpExam(i) { closeSheet(); recordExamQuestionTime(); SES.idx = i; renderExam(true); }
function pickExam(i) {
  var q = SES.items[SES.idx], id = qid(q);
  SES.picks[id] = i;
  document.querySelectorAll("#examOpts [data-opt-i]").forEach(function (btn) {
    var on = (+btn.getAttribute("data-opt-i")) === i;
    btn.classList.toggle("sel", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
  syncExamLiveChrome();
  saveSession();
}
function toggleStrike(i) {
  var id = qid(SES.items[SES.idx]);
  SES.struck = SES.struck || {}; SES.struck[id] = SES.struck[id] || {};
  SES.struck[id][i] = !SES.struck[id][i];
  var on = !!SES.struck[id][i];
  var opt = document.querySelector('#examOpts [data-opt-i="' + i + '"]');
  var sb = document.querySelector('#examOpts [data-strike-i="' + i + '"]');
  if (opt) opt.classList.toggle("struck", on);
  if (sb) { sb.classList.toggle("on", on); sb.setAttribute("aria-pressed", on ? "true" : "false"); }
  saveSession();
}
function toggleFlag() {
  var id = qid(SES.items[SES.idx]);
  SES.flags[id] = !SES.flags[id];
  var fl = !!SES.flags[id];
  var fb = document.getElementById("flagBarBtn"); if (fb) { fb.classList.toggle("on", fl); fb.setAttribute("aria-pressed", fl ? "true" : "false"); }
  var slot = document.getElementById("flagBadgeSlot"); if (slot) slot.innerHTML = fl ? '<span class="chip amber sm">Ragu-ragu</span>' : "";
  syncExamLiveChrome();
  saveSession();
}
function syncExamLiveChrome() {
  var total = SES.items.length, doneN = Object.keys(SES.picks).length;
  var bd = document.getElementById("barDoneLbl"); if (bd) bd.textContent = doneN + "/" + total;
  var sd = document.getElementById("sideDoneLbl"); if (sd) sd.textContent = doneN + "/" + total;
  var pb = document.getElementById("examProgBar"); if (pb) pb.style.width = Math.round((doneN / Math.max(1, total)) * 100) + "%";
  var side = document.getElementById("examSideInner"); if (side) side.innerHTML = buildExamNavHTML(false);
  updateTickGrid();
}
function confirmFinishExam() {
  recordExamQuestionTime();
  var total = SES.items.length, doneN = Object.keys(SES.picks).length, left = SES.left || 0, flagN = 0;
  Object.keys(SES.flags).forEach(function (k) { if (SES.flags[k]) flagN++; });
  var unans = total - doneN;
  openSheet("Kumpulkan ujian sekarang?",
    '<p class="muted small">Terjawab <b>' + doneN + " dari " + total + "</b> soal" + (unans ? " (<b>" + unans + " belum dijawab</b>)" : "") + (flagN ? ", <b>" + flagN + " ditandai ragu</b>" : "") + '. Sisa waktu <b class="num">' + fmtTime(left) + "</b>.</p>" +
    '<div class="grid" style="margin-top:.95rem">' +
    '<button type="button" class="btn amber block" onclick="closeSheet();finishExam()">Ya, kumpulkan sekarang</button>' +
    '<button type="button" class="btn ghost block" onclick="closeSheet()" autofocus>Kembali periksa soal</button></div>');
}
function examScores() {
  var per = { TWK: { score: 0, benar: 0, n: 0 }, TIU: { score: 0, benar: 0, n: 0 }, TKP: { score: 0, benar: 0, n: 0 } }, perTopic = {};
  SES.items.forEach(function (q) {
    var id = qid(q), b = BAG[q[1]], pick = SES.picks[id], sec = (SES.secs && SES.secs[id]) || null;
    per[b].n++; per[b].score += scoreOf(q, pick); if (isBest(q, pick)) per[b].benar++;
    var k = b + "|" + q[2]; perTopic[k] = perTopic[k] || { n: 0, b: 0 }; perTopic[k].n++; if (isBest(q, pick)) perTopic[k].b++;
    recordAnswer(q, pick, sec, false, true);
  });
  return { per: per, perTopic: perTopic };
}
function finishExam() {
  recordExamQuestionTime(); stopTimer(); clearSessionSave();
  var sc = examScores();
  var sess = { id: Date.now(), ts: Date.now(), mode: SES.mode, label: SES.label, paket: SES.paket != null ? SES.paket : null, items: SES.items.map(function (q) { var id = qid(q); return { q: id, pick: SES.picks[id] !== undefined ? SES.picks[id] : null, sec: (SES.secs && SES.secs[id]) || 0, flag: !!SES.flags[id] }; }), scores: { TWK: sc.per.TWK.score, TIU: sc.per.TIU.score, TKP: sc.per.TKP.score } };
  S.hist.unshift(sess); if (S.hist.length > 60) S.hist.length = 60;
  if (SES.mode === "kesiapan") {
    S.est.TWK = { score: sc.per.TWK.score * 3, ts: Date.now(), from: "Tes Kesiapan" };
    S.est.TIU = { score: Math.round(sc.per.TIU.score * 3.5), ts: Date.now(), from: "Tes Kesiapan" };
    S.est.TKP = { score: Math.round(sc.per.TKP.score * 4.5), ts: Date.now(), from: "Tes Kesiapan" };
  } else if (SES.mode === "tryout") {
    BAG.forEach(function (b) { S.est[b] = { score: sc.per[b].score, ts: Date.now(), from: SES.label }; });
    var tot = sc.per.TWK.score + sc.per.TIU.score + sc.per.TKP.score;
    if (SES.paket != null && (!S.toBest[SES.paket] || tot > S.toBest[SES.paket])) S.toBest[SES.paket] = tot;
  }
  save(); renderResult(sess, sc); SES = null;
}
function renderResult(sess, sc) {
  setFocus(false); ROUTE = sess.mode === "tryout" ? "tryout" : "latihan"; setNav(false);
  document.title = "Hasil " + sess.label + " — Lolosin";
  var isDiag = sess.mode === "kesiapan";
  var evalScores = isDiag ? { TWK: sess.scores.TWK * 3, TIU: Math.round(sess.scores.TIU * 3.5), TKP: Math.round(sess.scores.TKP * 4.5) } : sess.scores;
  var rawTotal = sess.scores.TWK + sess.scores.TIU + sess.scores.TKP;
  var evalTotal = evalScores.TWK + evalScores.TIU + evalScores.TKP;
  var allPass = BAG.every(function (b) { return evalScores[b] >= PG[b]; });

  var h = '<div class="view-enter"><h1>Hasil ' + esc(sess.label) + "</h1>" +
    '<section class="card" style="margin:.9rem 0"><div class="pg-head"><span class="muted small">' + (isDiag ? "Proyeksi Skor SKD (dari 30 soal)" : "Skor Total Simulasi SKD") + '</span><span class="chip ' + (allPass ? "ok" : "amber") + '">' + (allPass ? "Memenuhi Ambang Batas" : "Perlu Penguatan") + "</span></div>" +
    '<div class="pg-big num" style="font-size:clamp(2rem,1.6rem + 1.8vw,2.7rem);margin:.25rem 0"><span data-countup="' + evalTotal + '">0</span><span class="pg-sub"> / 550</span></div>' +
    (isDiag ? '<p class="small muted">Skor mentah: <b class="num">' + rawTotal + "/150</b> (TWK " + sess.scores.TWK + "/50 · TIU " + sess.scores.TIU + "/50 · TKP " + sess.scores.TKP + "/50).</p>" : "") +
    '<p class="small">' + (allPass ? "Ketiga bagian melewati passing grade resmi SKD. Pertahankan ritme latihanmu!" : "Fokuskan drilling pada bagian yang masih di bawah ambang batas di bawah ini.") + "</p></section>" +
    '<div class="pg-deck">';
  BAG.forEach(function (b, idx) {
    var s = evalScores[b], pass = s >= PG[b], kurang = pass ? 0 : Math.ceil((PG[b] - s) / 5);
    h += '<section class="pg-card"><div class="pg-top"><div class="pg-title-group">' + bagChip(idx) + '<span class="pg-full">' + BAG_FULL[idx] + '</span></div><span class="chip ' + (pass ? "ok" : "bad") + ' sm">' + (pass ? "Lolos PG" : "Di bawah PG") + "</span></div>" +
      '<div class="pg-big num"><span data-countup="' + s + '">0</span><span class="pg-sub"> / PG ' + PG[b] + "</span></div>" +
      rulerHTML(Math.min(100, Math.round((s / MAXS[b]) * 100)), Math.round((PG[b] / MAXS[b]) * 100), pass ? b.toLowerCase() : "warn", "PG " + PG[b]) +
      '<p class="xs-txt muted" style="margin:0">' + (pass ? "Unggul +" + (s - PG[b]) + " poin dari ambang batas." : "Kurang sekitar " + kurang + " soal benar lagi.") + "</p></section>";
  });
  h += "</div>";
  if (sc) {
    var rows = Object.keys(sc.perTopic).map(function (k) { var p = k.split("|"); return { bag: p[0], topic: p[1], n: sc.perTopic[k].n, b: sc.perTopic[k].b }; }).sort(function (a, b) { return a.b / a.n - b.b / b.n; });
    h += '<section class="card" style="margin-top:1rem"><h2 class="ct">Analisis per Topik</h2><p class="muted xs-txt">Diurutkan dari akurasi terendah.</p>' +
      rows.map(function (r) {
        var pct = Math.round((r.b / r.n) * 100);
        return '<div class="trow"><div style="flex:1;min-inline-size:0"><div class="kv">' + bagChip(BAG.indexOf(r.bag)) + "<b>" + esc(r.topic) + '</b><span class="num xs-txt muted">' + r.b + "/" + r.n + " · " + pct + '%</span></div><div class="bar' + (pct < 80 ? " warn" : "") + '" style="max-width:16rem"><i style="width:' + pct + '%"></i><span class="tick" style="left:80%"></span></div></div><button type="button" class="btn soft xs" onclick="startDrilling(' + BAG.indexOf(r.bag) + ",'" + jsArg(r.topic) + '\',10)">Drilling</button></div>';
      }).join("") + "</section>";
  }
  h += '<div class="sess-nav"><button type="button" class="btn ghost" onclick="go(\'home\')">Ke Beranda</button><span class="sp"></span><button type="button" class="btn brand" onclick="openBahas(' + sess.id + ')">Buka Pembahasan Lengkap</button></div></div>';
  app.innerHTML = h; window.scrollTo(0, 0);
  document.querySelectorAll("[data-countup]").forEach(function (el) { countUp(el, 0, +el.getAttribute("data-countup"), 560); });
}

/* Keyboard shortcuts */
document.addEventListener("keydown", function (e) {
  if (!SES || sheetDlg.open || lightboxDlg.open) return;
  var tag = (e.target && e.target.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  var k = e.key.toLowerCase();
  var optIdx = ["a", "b", "c", "d", "e"].indexOf(k);
  if (optIdx < 0) optIdx = ["1", "2", "3", "4", "5"].indexOf(k);
  if (optIdx >= 0) { e.preventDefault(); if (SES.kind === "exam") pickExam(optIdx); else pickPractice(optIdx); return; }
  if (e.key === "ArrowRight" || (e.key === "Enter" && SES.kind === "practice")) {
    if (SES.kind === "practice") { if (SES.picks[qid(SES.items[SES.idx])] === undefined) return; e.preventDefault(); if (SES.idx < SES.items.length - 1) navPractice(1); else finishPractice(); }
    else { e.preventDefault(); if (SES.idx < SES.items.length - 1) navExam(1); }
    return;
  }
  if (e.key === "ArrowLeft") { e.preventDefault(); if (SES.kind === "practice") navPractice(-1); else navExam(-1); return; }
  if (k === "f" && SES.kind === "exam") { e.preventDefault(); toggleFlag(); return; }
  if (k === "n") { e.preventDefault(); if (SES.kind === "exam") openExamNavSheet(); else openPracticeNavSheet(); }
});

/* Mode Starters */
function startKesiapan() {
  withBank(function () {
    var items = [];
    [0, 1, 2].forEach(function (b) { items = items.concat(pickSmart(playablePool(byBag[b]), 10, { includeMastered: true })); });
    ROUTE = "latihan"; setNav(false);
    startExam({ mode: "kesiapan", label: "Tes Kesiapan", items: shuffle(items), dur: 20 * 60 });
  }, false);
}
function showDrillSize(bagIdx, topic) {
  withBank(function () {
    var pool = playablePool(byTopic[bagIdx + "|" + topic] || []), avail = pool.length;
    if (!avail) { toast("Belum ada soal siap latih untuk topik ini."); return; }
    if (avail <= 5) { startDrilling(bagIdx, topic, avail); return; }
    var sizes = [5, 10, 20, 50].filter(function (n) { return n < avail; });
    if (sizes.indexOf(avail) < 0 && avail <= 50) sizes.push(avail);
    if (!sizes.length) sizes = [avail];
    openSheet("Drilling " + BAG[bagIdx] + " · " + topic,
      '<p class="muted small">Tersedia <b>' + fmtNum(avail) + ' soal</b> untuk topik ini. Pilih ukuran sesi:</p><div class="grid" style="margin-top:.85rem">' +
      sizes.map(function (n) {
        var rec = n === 10 || (avail < 10 && n === avail);
        return '<button type="button" class="btn ' + (rec ? "brand" : "ghost") + ' block" onclick="closeSheet();startDrilling(' + bagIdx + ",'" + jsArg(topic) + "'," + n + ')">' + n + " soal · ±" + n + " menit" + (rec ? " (Disarankan)" : "") + "</button>";
      }).join("") + "</div>");
  }, false);
}
function startDrilling(bagIdx, topic, n) {
  withBank(function () {
    var pool = playablePool(byTopic[bagIdx + "|" + topic] || []);
    var items = pickSmart(pool, Math.min(n || 10, pool.length), { includeMastered: true });
    if (!items.length) { toast("Soal tidak tersedia."); return; }
    ROUTE = "latihan"; setNav(false);
    startPractice({ mode: "drilling", label: "Drilling · " + BAG[bagIdx] + " " + topic, items: items });
  }, false);
}
function startCepat(n) {
  withBank(function () {
    var items = pickSmart(QS, n, { includeMastered: true });
    ROUTE = "latihan"; setNav(false);
    startPractice({ mode: "cepat", label: "Latihan Cepat " + items.length + " Soal", items: items });
  }, false);
}
function startDaily() {
  if (S.daily[todayStr()] && S.daily[todayStr()].done) { toast("Daily Challenge hari ini sudah selesai."); return; }
  withBank(function () {
    var rnd = seedRand(hashStr("lolosin-" + todayStr())), quotas = [3, 4, 3], items = [];
    quotas.forEach(function (n, b) { items = items.concat(shuffle(playablePool(byBag[b]), function () { return rnd(); }).slice(0, n)); });
    ROUTE = "latihan"; setNav(false);
    startPractice({ mode: "daily", label: "Daily Challenge · " + new Date().toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }), items: shuffle(items, function () { return rnd(); }) });
  }, false);
}
function startReview(early) {
  var dueIds = early ? allReviewIds() : dueReview();
  if (!dueIds.length) {
    var upc = upcomingReview().length;
    openSheet(upc ? "Belum jatuh tempo hari ini" : "Antrean review bersih",
      '<p class="muted small">' + (upc ? "Ada <b>" + upc + " soal</b> terjadwal untuk besok/mendatang (+1 → +3 hari). Mau latih lebih awal?" : "Belum ada soal salah di antrean. Setiap jawaban kurang tepat otomatis masuk ke sini sampai 2 kali benar berurutan.") + "</p>" +
      '<div class="grid" style="margin-top:.9rem">' +
      (upc ? '<button type="button" class="btn brand block" onclick="closeSheet();startReview(true)">Latih ' + Math.min(20, upc) + " soal terjadwal sekarang</button>" : '<button type="button" class="btn brand block" onclick="closeSheet();go(\'latihan\')">Cari soal untuk dilatih</button>') +
      '<button type="button" class="btn ghost block" onclick="closeSheet()">Tutup</button></div>');
    return;
  }
  withBank(function () {
    var items = shuffle(dueIds.map(function (id) { return QS[+id]; }).filter(Boolean)).slice(0, 20);
    ROUTE = "latihan"; setNav(false);
    startPractice({ mode: "review", label: "Utang Review · " + items.length + " soal", items: items, inReview: true });
  }, false);
}
function startPaketLatihan(paketIdx) {
  withBank(function () {
    var items = QS.filter(function (q) { return q[0] === paketIdx; }).sort(function (a, b) { return a[3] - b[3]; });
    ROUTE = "latihan"; setNav(false);
    startPractice({ mode: "paket", label: "Latihan · " + dispPaket(PAKETS[paketIdx]), items: items });
  }, false);
}

/* ==========================================================================
   13. TRY OUT CAT DECK
   ========================================================================== */
function renderTryoutList() {
  var doneCount = 0, nextRecPi = -1;
  tryoutPakets.forEach(function (pi) {
    if (S.hist.some(function (h) { return h.mode === "tryout" && h.paket === pi; })) doneCount++;
    else if (nextRecPi < 0) nextRecPi = pi;
  });
  var pctDone = Math.round((doneCount / Math.max(1, tryoutPakets.length)) * 100);
  var h = '<div class="view-enter"><div class="pg-head"><h1>Try Out SKD</h1><span class="chip num">' + doneCount + "/" + tryoutPakets.length + " paket selesai</span></div>" +
    '<p class="muted small">Format CAT resmi: 110 soal · 100 menit · 30 TWK (PG 65) · 35 TIU (PG 80) · 45 TKP (PG 166)</p>' +
    '<div class="bar" style="margin:.7rem 0 1.15rem" aria-hidden="true"><i style="width:' + pctDone + '%"></i></div>' +
    '<div class="grid c2">';

  tryoutPakets.forEach(function (pi) {
    var best = S.toBest[pi], last = null;
    for (var i = 0; i < S.hist.length; i++) { if (S.hist[i].mode === "tryout" && S.hist[i].paket === pi) { last = S.hist[i]; break; } }
    var done = !!last, isRec = pi === nextRecPi;
    var sc = last && last.scores ? last.scores : null;
    var tot = sc ? sc.TWK + sc.TIU + sc.TKP : null;
    var pass = sc ? BAG.every(function (b) { return sc[b] >= PG[b]; }) : false;
    var badge = done
      ? '<span class="chip ' + (pass ? "ok" : "amber") + ' sm">' + (pass ? "Lolos PG" : "Selesai") + "</span>"
      : (isRec ? '<span class="chip ok sm">Berikutnya</span>' : '<span class="chip sm">Belum</span>');

    h += '<section class="card to-card' + (isRec ? " next-rec" : "") + '">' +
      '<div class="to-top"><div><h2 class="ct">' + esc(dispPaket(PAKETS[pi].replace(/^TRYOUT — /, ""))) + "</h2>" +
      (sc ? '<div class="muted xs-txt num" style="margin-top:3px">TWK ' + sc.TWK + " · TIU " + sc.TIU + " · TKP " + sc.TKP + "</div>" : '<div class="muted xs-txt" style="margin-top:3px">110 soal · 100 menit · CAT</div>') +
      "</div>" + badge + "</div>" +
      (tot != null ? '<div class="kv"><span class="chip ' + (pass ? "ok" : "amber") + ' sm num">Skor ' + tot + "/550</span>" + (best && best > tot ? '<span class="chip sm num">Terbaik ' + best + "</span>" : "") + "</div>" : "") +
      '<div class="to-acts"><button type="button" class="btn ' + (isRec ? "brand" : (done ? "soft" : "ghost")) + ' sm" onclick="startTryout(' + pi + ')">' + (done ? "Ulangi Paket" : "Mulai Try Out") + "</button>" +
      (done ? '<button type="button" class="btn ghost sm" onclick="openBahas(' + last.id + ')">Pembahasan</button>' : "") + "</div></section>";
  });
  h += "</div></div>";
  app.innerHTML = h;
}
function startTryout(pi) {
  withBank(function () {
    var items = QS.filter(function (q) { return q[0] === pi; }).sort(function (a, b) { return a[3] - b[3]; });
    ROUTE = "tryout"; setNav(false);
    startExam({ mode: "tryout", label: dispPaket(PAKETS[pi].replace(/^TRYOUT — /, "")), items: items, dur: 100 * 60, paket: pi });
  }, false);
}

/* ==========================================================================
   14. PEMBAHASAN
   ========================================================================== */
var bahasBrowse = { bag: 0, topic: "", shown: 20, q: "" }, bbDebounce = null;
function renderBahasList() {
  var h = '<div class="view-enter"><h1>Pembahasan</h1>';
  if (S.hist.length) {
    h += '<div class="sec-head" style="margin-top:1rem"><h2>Riwayat Sesi</h2></div><div class="card">';
    S.hist.slice(0, 6).forEach(function (s) {
      var n = s.items.length, b = s.items.filter(function (it) { return QS[it.q] && isBest(QS[it.q], it.pick); }).length;
      h += '<div class="trow"><div><b>' + esc(s.label) + '</b><div class="muted xs-txt">' + b + "/" + n + " tepat" + (s.scores ? ' · <b class="num">' + (s.scores.TWK + s.scores.TIU + s.scores.TKP) + " pt</b>" : "") + '</div></div><button type="button" class="btn soft xs" onclick="openBahas(' + s.id + ')">Buka</button></div>';
    });
    h += "</div>";
  }
  h += '<div class="sec-head"><h2>Per Topik</h2><div class="seg" data-spring-seg role="group" aria-label="Pilih bagian"><span class="seg-pill" aria-hidden="true"></span>' +
    BAG.map(function (b, i) { return '<button type="button" class="' + (bahasBrowse.bag === i ? "on" : "") + '" aria-pressed="' + (bahasBrowse.bag === i) + '" onclick="bahasBrowse.bag=' + i + ";bahasBrowse.topic='';bahasBrowse.shown=20;renderBahasList()\">" + b + "</button>"; }).join("") +
    '</div></div><div class="grid c2" style="margin-bottom:.75rem">' +
    '<div><label class="flabel" for="bbSearch">Cari soal</label><input type="search" id="bbSearch" placeholder="Kata kunci…" value="' + esc(bahasBrowse.q) + '"></div>' +
    '<div><label class="flabel" for="bbTopic">Topik</label><select id="bbTopic"></select></div></div>' +
    '<div id="bbTools"></div><div id="bbList" class="grid"></div><div id="bbMore" style="margin-top:1rem"></div></div>';
  app.innerHTML = h;
  hydrateSegPills(false);

  var topics = Object.keys(byTopic).filter(function (k) { return +k.split("|")[0] === bahasBrowse.bag; }).map(function (k) { return k.split("|")[1]; }).sort();
  if (!bahasBrowse.topic || topics.indexOf(bahasBrowse.topic) < 0) bahasBrowse.topic = topics[0] || "";
  var sel = document.getElementById("bbTopic");
  sel.innerHTML = topics.map(function (t) { return "<option" + (bahasBrowse.topic === t ? " selected" : "") + ">" + esc(t) + "</option>"; }).join("");
  sel.addEventListener("change", function () { bahasBrowse.topic = sel.value; bahasBrowse.shown = 20; drawBahasBrowse(); });
  var bbSearch = document.getElementById("bbSearch");
  bbSearch.addEventListener("input", function () {
    if (bbDebounce) clearTimeout(bbDebounce);
    bbDebounce = setTimeout(function () { bahasBrowse.q = bbSearch.value.trim().toLowerCase(); bahasBrowse.shown = 20; drawBahasBrowse(); }, 180);
  });
  drawBahasBrowse();
}
function drawBahasBrowse() {
  var el = document.getElementById("bbList"), more = document.getElementById("bbMore"), tools = document.getElementById("bbTools");
  if (!el) return;
  var pool = bahasBrowse.q
    ? byBag[bahasBrowse.bag].filter(function (q) { return (previewText(q[4]) + " " + (q[7] || "")).toLowerCase().indexOf(bahasBrowse.q) >= 0; }).slice().sort(function (a, b) { return a[0] - b[0] || a[3] - b[3]; })
    : (byTopic[bahasBrowse.bag + "|" + bahasBrowse.topic] || []).slice().sort(function (a, b) { return a[0] - b[0] || a[3] - b[3]; });
  if (tools) {
    tools.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap;margin-bottom:.7rem">' +
      '<span class="muted xs-txt"><b>' + fmtNum(pool.length) + "</b> soal" + (bahasBrowse.q ? " cocok di " + BAG[bahasBrowse.bag] : " pada topik " + esc(bahasBrowse.topic)) + "</span>" +
      (!bahasBrowse.q && bahasBrowse.topic ? '<button type="button" class="btn soft xs" onclick="showDrillSize(' + bahasBrowse.bag + ",'" + jsArg(bahasBrowse.topic) + '\')">Drilling Topik Ini</button>' : "") + "</div>";
  }
  el.innerHTML = pool.length ? pool.slice(0, bahasBrowse.shown).map(qDetailHTML).join("") : '<div class="empty">Tidak ada soal untuk kriteria ini.</div>';
  more.innerHTML = pool.length > bahasBrowse.shown ? '<button type="button" class="btn ghost block" onclick="bahasBrowse.shown+=20;drawBahasBrowse()">Muat 20 lagi (' + fmtNum(pool.length - bahasBrowse.shown) + " tersisa)</button>" : "";
}
var bahasFilter = "semua", bahasSess = null;
function openBahas(id) {
  withBank(function () {
    bahasSess = S.hist.filter(function (s) { return s.id === id; })[0];
    if (!bahasSess) { toast("Sesi tidak ditemukan."); return; }
    bahasFilter = "semua"; ROUTE = "bahas"; setNav(false); renderBahasDetail();
  }, true);
}
function renderBahasDetail() {
  var s = bahasSess;
  document.title = "Pembahasan " + s.label + " — Lolosin";
  var counts = { semua: s.items.length, benar: 0, salah: 0, ditandai: 0 };
  s.items.forEach(function (it) {
    var q = QS[it.q]; if (!q) return;
    if (it.pick === null || !isBest(q, it.pick)) counts.salah++; else counts.benar++;
    if (it.flag) counts.ditandai++;
  });
  var h = '<div class="view-enter"><button type="button" class="btn ghost xs" onclick="go(\'bahas\')" style="margin-bottom:.65rem">' + CHEVL + " Semua pembahasan</button>" +
    "<h1>Pembahasan · " + esc(s.label) + "</h1>" +
    '<div class="seg" data-spring-seg role="group" aria-label="Saring pembahasan" style="margin:.75rem 0 1rem"><span class="seg-pill" aria-hidden="true"></span>' +
    [["semua", "Semua"], ["benar", "Tepat"], ["salah", "Salah/Kosong"], ["ditandai", "Ragu"]].map(function (f) {
      return '<button type="button" class="' + (bahasFilter === f[0] ? "on" : "") + '" aria-pressed="' + (bahasFilter === f[0]) + '" onclick="bahasFilter=\'' + f[0] + '\';renderBahasDetail()">' + f[1] + " (" + counts[f[0]] + ")</button>";
    }).join("") + '</div><div class="grid">';
  var shown = 0;
  s.items.forEach(function (it, idx) {
    var q = QS[it.q]; if (!q) return;
    var best = isBest(q, it.pick);
    if (bahasFilter === "benar" && !best) return;
    if (bahasFilter === "salah" && best) return;
    if (bahasFilter === "ditandai" && !it.flag) return;
    shown++;
    var imgOnly = isImageOnlyOpts(q), bm = !!(S.bookmarks && S.bookmarks[qid(q)]);
    h += '<article class="rev-item"><div class="kv" style="margin-bottom:.6rem"><span class="chip sm num">No. ' + (idx + 1) + "</span>" + bagChip(q[1]) + '<span class="chip sm">' + esc(q[2]) + "</span>" + figTag(q) +
      (it.flag ? '<span class="chip amber sm">Ragu</span>' : "") + '<span class="chip ' + (best ? "ok" : "bad") + ' sm">' + (it.pick === null ? "Kosong" : (best ? "Tepat" : "Belum tepat")) + "</span>" +
      '<span style="margin-inline-start:auto"><button type="button" class="bm-btn' + (bm ? " on" : "") + '" data-bm="' + qid(q) + '" aria-pressed="' + bm + '" onclick="toggleBookmark(' + qid(q) + ')">' + BM_ICO(bm) + (bm ? "Tersimpan" : "Simpan") + "</button></span></div>" +
      '<div class="qtext">' + stemHTML(q) + '</div><div class="opts' + (imgOnly ? " ljk-strip" : "") + '">' +
      q[5].map(function (o, i) {
        var cls = "opt"; if (isBest(q, i)) cls += " right"; else if (it.pick === i) cls += " wrong";
        return '<div class="' + cls + '"><span class="lt">' + LET[i] + "</span>" +
          (imgOnly ? (it.pick === i ? '<span class="xs-txt" style="font-weight:660">Pilihanmu</span>' : "") : '<span class="opt-txt">' + optHTML(o) + (it.pick === i ? " <b>(jawabanmu)</b>" : "") + "</span>") +
          (q[8] ? '<span class="skor num">' + q[8][i] + " pt</span>" : "") + "</div>";
      }).join("") + "</div>" +
      (q[7] || q[11] ? '<div class="fb ok"><p class="fb-t">Pembahasan · Kunci ' + LET[q[6]] + '</p><div class="bahas">' + bahasHTML(q[7]) + bahasImgHTML(q) + "</div></div>" : '<p class="muted small" style="margin-top:.7rem">Kunci: <b>' + LET[q[6]] + "</b>.</p>") + "</article>";
  });
  if (!shown) h += '<div class="empty">Tidak ada soal pada filter ini.</div>';
  app.innerHTML = h + "</div></div>";
  hydrateSegPills(false);
  window.scrollTo(0, 0);
}

/* ==========================================================================
   15. STATISTIK (WITH DESKTOP INSPECTOR) & PENGATURAN
   ========================================================================== */
var STATS_SEL_KEY = null;
function selectStatsTopic(key) { STATS_SEL_KEY = key; renderStats(); }
function renderStats() {
  var totalAns = Object.keys(S.ans).length, attempts = 0, bestN = 0;
  Object.keys(S.ans).forEach(function (id) { attempts += S.ans[id].n || 0; bestN += S.ans[id].best || 0; });
  var due = dueReview(), upc = upcomingReview();
  var examHist = S.hist.filter(function (s) { return s.scores; });

  var topicEntries = [];
  BAG.forEach(function (bname, b) {
    Object.keys(byTopic).filter(function (k) { return +k.split("|")[0] === b; }).map(function (k) { return k.split("|")[1]; }).sort().forEach(function (tp) {
      var st = topicStats(b, tp);
      if (st.n > 0) topicEntries.push({ key: b + "|" + tp, bag: b, bname: bname, topic: tp, st: st, m: mastery(b, tp) });
    });
  });
  topicEntries.sort(function (a, b) {
    if (a.m === null && b.m === null) return b.st.n - a.st.n;
    if (a.m === null) return 1; if (b.m === null) return -1;
    return a.m - b.m;
  });
  if (topicEntries.length && (!STATS_SEL_KEY || !topicEntries.some(function (t) { return t.key === STATS_SEL_KEY; }))) STATS_SEL_KEY = topicEntries[0].key;
  var selTopic = topicEntries.filter(function (t) { return t.key === STATS_SEL_KEY; })[0] || null;

  var h = '<div class="view-enter"><div class="pg-head"><h1>Statistik &amp; Pengaturan</h1><button type="button" class="btn ghost xs" onclick="go(\'bahas\')">Pembahasan</button></div>';

  if (!topicEntries.length && !examHist.length) {
    h += '<section class="card" style="margin-top:.85rem"><div class="trow stack-sm"><div><b>Belum ada riwayat latihan</b><div class="muted xs-txt" style="margin-top:2px">Mulai Tes Kesiapan untuk memetakan skor awal dan topik terlemah.</div></div><button type="button" class="btn brand sm" onclick="startKesiapan()">Mulai Tes Kesiapan</button></div></section>';
  } else {
    h += '<div class="grid c3" style="margin-top:.9rem">' +
      '<section class="card"><span class="xs-txt muted">Soal Terlatih</span><div class="pg-big num" style="margin-top:.2rem">' + fmtNum(totalAns) + '<span class="pg-sub"> /' + fmtNum(BANK_META.total) + "</span></div></section>" +
      '<section class="card"><span class="xs-txt muted">Akurasi Keseluruhan</span><div class="pg-big num" style="margin-top:.2rem">' + (attempts ? Math.round((bestN / attempts) * 100) + "%" : "—") + "</div></section>" +
      '<section class="card"><span class="xs-txt muted">Streak · Antrean Review</span><div class="pg-big num" style="margin-top:.2rem">' + streakDays() + ' hr <span class="pg-sub">· ' + due.length + (upc.length ? "+" + upc.length : "") + "</span></div></section></div>";

    if (examHist.length) {
      h += '<section class="card" style="margin-top:.95rem"><h2 class="ct" style="margin-bottom:.45rem">Riwayat Skor Simulasi</h2>' +
        examHist.slice(0, 6).map(function (s) {
          var tot = s.scores.TWK + s.scores.TIU + s.scores.TKP;
          return '<div class="trow"><b>' + esc(s.label) + '</b><span class="num xs-txt">TWK <b>' + s.scores.TWK + "</b> · TIU <b>" + s.scores.TIU + "</b> · TKP <b>" + s.scores.TKP + "</b> · <b>" + tot + "</b></span></div>";
        }).join("") + "</section>";
    }

    if (topicEntries.length) {
      var listHtml = '<div class="grid" style="gap:.5rem">' + topicEntries.map(function (t) {
        var acc = Math.round((t.st.best / Math.max(1, t.st.n)) * 100);
        var isSel = selTopic && selTopic.key === t.key;
        return '<button type="button" class="mast-item' + (isSel ? " sel" : "") + '" onclick="selectStatsTopic(\'' + jsArg(t.key) + '\')">' +
          '<div class="pg-head" style="margin:0"><div class="kv">' + bagChip(t.bag) + "<b>" + esc(t.topic) + '</b></div><span class="num xs-txt">' + (t.m !== null ? "<b>" + t.m + "</b>/100" : t.st.n + "/3 · " + acc + "%") + "</span></div>" +
          '<div class="bar' + (t.m !== null && t.m < 80 ? " warn" : "") + '" style="margin:.15rem 0 0"><i style="width:' + (t.m !== null ? t.m : acc) + '%"></i><span class="tick" style="left:80%"></span></div></button>';
      }).join("") + "</div>";

      var inspHtml = "";
      if (selTopic) {
        var sAcc = Math.round((selTopic.st.best / Math.max(1, selTopic.st.n)) * 100);
        var sAvg = selTopic.st.secN > 0 ? Math.round(selTopic.st.sec / selTopic.st.secN) : null;
        inspHtml = '<aside class="inspector-pane" aria-label="Detail topik terpilih"><div class="pg-head"><h2>' + esc(selTopic.topic) + "</h2>" + bagChip(selTopic.bag) + "</div>" +
          '<dl class="inspector-kv">' +
          '<div><dt>Penguasaan</dt><dd class="num">' + (selTopic.m !== null ? selTopic.m + " / 100" : "Butuh " + (3 - selTopic.st.n) + " soal lagi") + "</dd></div>" +
          '<div><dt>Akurasi</dt><dd class="num">' + sAcc + "% (" + selTopic.st.best + "/" + selTopic.st.n + ")</dd></div>" +
          '<div><dt>Rata-rata waktu</dt><dd class="num">' + (sAvg != null ? sAvg + " dtk" : "—") + "</dd></div>" +
          '<div><dt>Target kecepatan</dt><dd class="num">≤ ' + TARGET_SEC[selTopic.bname] + " dtk/soal</dd></div></dl>" +
          '<button type="button" class="btn brand sm block" onclick="showDrillSize(' + selTopic.bag + ",'" + jsArg(selTopic.topic) + '\')">Drilling Topik Ini</button></aside>';
      }
      h += '<div class="sec-head"><h2>Penguasaan per Topik</h2><span class="xs-txt muted">' + topicEntries.length + ' topik tercatat</span></div><div class="split-workspace">' + listHtml + inspHtml + "</div>";
    }
  }

  var signed = typeof FB !== "undefined" && FB && FB.user, notifOn = notifReady();
  h += '<div class="sec-head"><h2>Pengaturan</h2></div><section class="card">' +
    '<div class="set-row"><div><b>Tampilan</b><div class="muted xs-txt">Tema baca &amp; ukuran huruf soal</div></div><div class="set-acts">' + themeSegHTML() + fsCtlHTML() + "</div></div>" +
    '<div class="set-row"><div><b>Akun</b><div class="muted xs-txt" id="syncStatus">' + (signed ? esc(FB.user.email || "Tersinkron") : "Mode tamu (lokal)") + '</div></div><div class="set-acts">' + (signed ? '<button type="button" class="btn ghost xs" onclick="doSignOut()">Keluar</button>' : '<button type="button" class="btn brand xs" onclick="openAccount()">Masuk</button>') + "</div></div>" +
    '<div class="set-row"><div><b>Cadangan Data</b><div class="muted xs-txt">Ekspor atau impor file JSON</div></div><div class="set-acts"><button type="button" class="btn ghost xs" onclick="exportProgress()">Ekspor</button><button type="button" class="btn ghost xs" onclick="document.getElementById(\'impFile\').click()">Impor</button><input type="file" id="impFile" accept="application/json,.json" style="display:none" onchange="importProgressFile(this)"></div></div>' +
    '<div class="set-row"><div><b>Notifikasi Review</b><div class="muted xs-txt">' + (notifOn ? "Aktif" : "Nonaktif") + '</div></div><div class="set-acts">' + (notifOn ? '<button type="button" class="btn ghost xs" onclick="disableNotif()">Matikan</button>' : '<button type="button" class="btn soft xs" onclick="enableNotif()">Aktifkan</button>') + "</div></div>" +
    '<div class="set-row"><div><b>Reset Progres</b><div class="muted xs-txt">Hapus riwayat lokal di perangkat ini</div></div><div class="set-acts"><button type="button" class="btn danger-ghost xs" onclick="confirmReset()">Reset</button></div></div>' +
    "</section></div>";
  app.innerHTML = h;
  syncThemeUI();
}
function confirmReset() {
  openSheet("Reset progres?", '<p class="muted small">Semua riwayat, streak, dan antrean review di perangkat ini akan dihapus permanen.</p><div class="grid" style="margin-top:.9rem"><button type="button" class="btn ghost block" onclick="closeSheet()" autofocus>Batal</button><button type="button" class="btn danger block" onclick="doReset()">Ya, reset progres</button></div>');
}
function doReset() { S = freshState(); save(); clearAllSessions(); closeSheet(); go("home"); toast("Progres direset."); }

/* ==========================================================================
   16. FIREBASE SYNC (OPSIONAL, LAZY ON DEMAND)
   ========================================================================== */
var FB = null;
function syncStatusText() {
  if (FB && FB.user) return (FB.user.email || "Tersinkron") + (FB.lastSync ? " · " + new Date(FB.lastSync).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "");
  return "Mode tamu (lokal)";
}
function refreshAccountUI() {
  var b = document.getElementById("acctBtn");
  if (b) { if (FB && FB.user) { b.textContent = (FB.user.email || "Akun").split("@")[0]; b.classList.add("signed"); } else { b.textContent = "Masuk"; b.classList.remove("signed"); } }
  if (SES) return;
  if (ROUTE === "stats" && BANK) renderStats();
  else if (ROUTE === "home") renderHome();
}
function scheduleCloudSync() { if (!FB || !FB.user || !FB.mod) return; if (FB.syncTimer) clearTimeout(FB.syncTimer); FB.syncTimer = setTimeout(pushCloud, 1500); }
function pushCloud() {
  if (!FB || !FB.user || !FB.mod) return;
  var payload; try { payload = JSON.parse(JSON.stringify(S)); } catch (e) { return; }
  payload.updatedAt = Date.now(); S.updatedAt = payload.updatedAt;
  try { localStorage.setItem(LSKEY, JSON.stringify(S)); } catch (e) {}
  FB.mod.setDoc(FB.mod.doc(FB.db, "progress", FB.user.uid), payload).then(function () {
    FB.lastSync = Date.now();
    var el = document.getElementById("syncStatus"); if (el) el.textContent = syncStatusText();
  }).catch(function () {});
}
function handleSignIn(user) {
  FB.user = user;
  FB.mod.getDoc(FB.mod.doc(FB.db, "progress", user.uid)).then(function (snap) {
    if (snap.exists()) { S = mergeStates(S, snap.data() || {}); try { localStorage.setItem(LSKEY, JSON.stringify(S)); } catch (e) {} pushCloud(); toast("Progres disinkronkan."); }
    else { pushCloud(); toast("Masuk berhasil. Progres tersinkron ke akunmu."); }
    closeSheet(); refreshAccountUI();
  }).catch(function () { toast("Masuk berhasil, sinkronisasi tertunda. Progres lokal tetap aman."); closeSheet(); refreshAccountUI(); });
}
function initFirebase() {
  if (FB && FB.readyPromise) return FB.readyPromise;
  FB = { user: null, mod: null, auth: null, db: null, lastSync: 0, syncTimer: 0, readyPromise: null, failed: false };
  var cfg = { apiKey: "AIzaSyC5q4kzrvflno6Id0d6Oea9QHEmN0tcHaw", authDomain: "lolosin-f2e94.firebaseapp.com", projectId: "lolosin-f2e94", storageBucket: "lolosin-f2e94.firebasestorage.app", messagingSenderId: "556261537717", appId: "1:556261537717:web:bb9f936cb1db8b841a0bfc" };
  var base = "https://www.gstatic.com/firebasejs/10.12.2/";
  FB.readyPromise = Promise.all([import(base + "firebase-app.js"), import(base + "firebase-auth.js"), import(base + "firebase-firestore.js")])
    .then(function (mods) {
      var appFb = mods[0].initializeApp(cfg);
      FB.mod = { doc: mods[2].doc, getDoc: mods[2].getDoc, setDoc: mods[2].setDoc, GoogleAuthProvider: mods[1].GoogleAuthProvider, signInWithPopup: mods[1].signInWithPopup, signInWithRedirect: mods[1].signInWithRedirect, getRedirectResult: mods[1].getRedirectResult, signInWithEmailAndPassword: mods[1].signInWithEmailAndPassword, createUserWithEmailAndPassword: mods[1].createUserWithEmailAndPassword, signOut: mods[1].signOut, onAuthStateChanged: mods[1].onAuthStateChanged, initializeAuth: mods[1].initializeAuth, getAuth: mods[1].getAuth, setPersistence: mods[1].setPersistence, browserLocalPersistence: mods[1].browserLocalPersistence, indexedDBLocalPersistence: mods[1].indexedDBLocalPersistence, browserPopupRedirectResolver: mods[1].browserPopupRedirectResolver };
      FB.db = mods[2].getFirestore(appFb);
      var authReady;
      try { FB.auth = FB.mod.initializeAuth(appFb, { persistence: [FB.mod.browserLocalPersistence, FB.mod.indexedDBLocalPersistence], popupRedirectResolver: FB.mod.browserPopupRedirectResolver }); authReady = Promise.resolve(); }
      catch (e) { FB.auth = FB.mod.getAuth(appFb); authReady = FB.mod.setPersistence(FB.auth, FB.mod.browserLocalPersistence).catch(function () {}); }
      return authReady.then(function () {
        FB.mod.onAuthStateChanged(FB.auth, function (user) {
          if (user) { try { localStorage.setItem("lolosin.fbhint", "1"); } catch (e) {} handleSignIn(user); }
          else { var was = FB.user; FB.user = null; try { localStorage.removeItem("lolosin.fbhint"); } catch (e) {} if (was) toast("Kamu keluar. Progres lokal tetap tersimpan."); refreshAccountUI(); }
        });
        var hadRedir = false;
        try { hadRedir = sessionStorage.getItem("lolosin.gredir") === "1"; if (hadRedir) sessionStorage.removeItem("lolosin.gredir"); } catch (e) {}
        FB.mod.getRedirectResult(FB.auth).then(function (res) {
          if (res && res.user) return;
          if (hadRedir) setTimeout(function () { if (!FB.user) toast("Login Google belum tuntas."); }, 1800);
        }).catch(function (e) { toast(authErrMsg(e)); });
        return true;
      });
    }).catch(function () { if (FB) FB.failed = true; return false; });
  return FB.readyPromise;
}
function authErr(msg) { var el = document.getElementById("authErr"); if (el) el.textContent = msg; else toast(msg); }
function authErrMsg(e) {
  var c = (e && e.code) || "";
  if (c === "auth/invalid-credential" || c === "auth/user-not-found" || c === "auth/wrong-password") return "Email atau kata sandi salah.";
  if (c === "auth/email-already-in-use") return "Email ini sudah terdaftar. Coba masuk saja.";
  if (c === "auth/weak-password") return "Kata sandi minimal 6 karakter.";
  if (c === "auth/invalid-email") return "Format email tidak valid.";
  if (c === "auth/popup-closed-by-user") return "Jendela masuk Google ditutup sebelum selesai.";
  if (c === "auth/unauthorized-domain") return "Domain (" + (location.hostname || "ini") + ") belum terdaftar untuk login Google.";
  if (c === "auth/network-request-failed") return "Koneksi bermasalah. Periksa internetmu.";
  return "Gagal masuk. Coba lagi sebentar lagi.";
}
function ensureFb(cb) { initFirebase().then(function (ok) { if (!ok || !FB.auth) { authErr("Layanan masuk sedang tidak tersedia (offline)."); return; } cb(); }); }
function openAccount() {
  if (FB && FB.user) {
    openSheet("Akun Lolosin", '<p class="muted small">Masuk sebagai <b>' + esc(FB.user.email || "") + '</b>.</p><p class="muted xs-txt" id="syncStatus">' + esc(syncStatusText()) + '</p><div class="grid" style="margin-top:.95rem"><button type="button" class="btn ghost block" onclick="doSignOut()">Keluar Akun</button><button type="button" class="btn brand block" onclick="closeSheet()">Tutup</button></div>');
    return;
  }
  openSheet("Masuk ke Lolosin",
    '<p class="muted small">Login opsional — semua fitur tetap gratis tanpa akun. Masuk untuk sinkronisasi lintas perangkat.</p>' +
    '<div class="grid" style="margin-top:.85rem"><button type="button" class="btn brand block" onclick="doGoogleSignIn()">Lanjutkan dengan Google</button></div>' +
    '<p class="muted xs-txt" style="text-align:center;margin:.85rem 0 .4rem">atau dengan email</p>' +
    '<form onsubmit="event.preventDefault();doEmailAuth(false)">' +
    '<div><label class="flabel" for="authEmail">Email</label><input type="email" id="authEmail" autocomplete="email" required placeholder="nama@email.com"></div>' +
    '<div style="margin-top:.6rem"><label class="flabel" for="authPass">Kata sandi</label><input type="password" id="authPass" autocomplete="current-password" required minlength="6" placeholder="Minimal 6 karakter"></div>' +
    '<p class="xs-txt" id="authErr" role="alert" style="color:var(--bad);min-height:1.25em;margin:.5rem 0"></p>' +
    '<div style="display:flex;gap:.55rem;flex-wrap:wrap"><button type="submit" class="btn brand" style="flex:1">Masuk</button><button type="button" class="btn ghost" style="flex:1" onclick="doEmailAuth(true)">Daftar Baru</button></div></form>');
}
function preferRedirect() {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(navigator.userAgent || "") || (window.matchMedia && matchMedia("(pointer: coarse)").matches);
}
function startGoogleRedirect(prov) {
  try { sessionStorage.setItem("lolosin.gredir", "1"); } catch (e) {}
  FB.mod.signInWithRedirect(FB.auth, prov).catch(function (e) { try { sessionStorage.removeItem("lolosin.gredir"); } catch (err) {} authErr(authErrMsg(e)); });
}
function doGoogleSignIn() {
  authErr("");
  ensureFb(function () {
    var prov = new FB.mod.GoogleAuthProvider();
    if (preferRedirect()) { startGoogleRedirect(prov); return; }
    FB.mod.signInWithPopup(FB.auth, prov).catch(function (e) {
      var c = (e && e.code) || "";
      if (c === "auth/popup-blocked" || c === "auth/cancelled-popup-request" || c === "auth/operation-not-supported-in-this-environment") { authErr("Mengalihkan ke login Google…"); startGoogleRedirect(prov); }
      else authErr(authErrMsg(e));
    });
  });
}
function doEmailAuth(signup) {
  var em = ((document.getElementById("authEmail") || {}).value || "").trim(), pw = (document.getElementById("authPass") || {}).value || "";
  if (!em || !pw) { authErr("Isi email dan kata sandi dulu."); return; }
  if (pw.length < 6) { authErr("Kata sandi minimal 6 karakter."); return; }
  authErr("");
  ensureFb(function () { (signup ? FB.mod.createUserWithEmailAndPassword(FB.auth, em, pw) : FB.mod.signInWithEmailAndPassword(FB.auth, em, pw)).catch(function (e) { authErr(authErrMsg(e)); }); });
}
function doSignOut() { if (FB && FB.auth) FB.mod.signOut(FB.auth).catch(function () { toast("Gagal keluar."); }); }

/* ==========================================================================
   17. INIT (INSTANT FIRST PAINT)
   ========================================================================== */
function init() {
  loadState();
  syncThemeUI();
  setNav(true);
  renderHome();
  requestAnimationFrame(function () { syncNavPills(true); });
  maybeNotify(false);
  try {
    if (localStorage.getItem("lolosin.fbhint") === "1" || sessionStorage.getItem("lolosin.gredir") === "1") initFirebase();
  } catch (e) {}
}
init();
