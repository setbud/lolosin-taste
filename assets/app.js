"use strict";

/* ==========================================================================
   1. SPATIAL ENGINE BRIDGE (DEFENSIVE ADAPTER FOR window.LolosinSpatial)
   ========================================================================== */
function prefersReducedMotion() {
  return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function sp() {
  return window.LolosinSpatial || null;
}
function hasSp(fn) {
  var s = sp();
  return !!(s && typeof s[fn] === "function");
}

var _lastAmbientKey = "";
function spAmbient(mode, opts) {
  var key = mode + "|" + ((opts && opts.route) || "") + "|" + (opts && opts.progress != null ? Math.round(opts.progress * 100) : "");
  if (key === _lastAmbientKey) return;
  _lastAmbientKey = key;
  if (hasSp("setAmbientMode")) {
    try { sp().setAmbientMode(mode, opts || {}); } catch (e) {}
  }
}

function spRefreshTheme() {
  if (hasSp("refreshTheme")) {
    try { sp().refreshTheme(); } catch (e) {}
  }
}

function spHydrateSegPills(instant) {
  if (hasSp("hydrateSegPills")) {
    try { sp().hydrateSegPills(!!instant); } catch (e) {}
  }
}

function spSyncNavPills(route, instant) {
  if (hasSp("syncNavPills")) {
    try { sp().syncNavPills(route, !!instant); } catch (e) {}
  }
}

function spAttachInteractions(root) {
  var scope = root || app;
  if (hasSp("attachMagnetic")) {
    try { sp().attachMagnetic(scope); } catch (e) {}
  }
  if (hasSp("attachSpecular")) {
    try { sp().attachSpecular(scope); } catch (e) {}
  }
}

function spBurstCorrect(el) {
  if (!el || prefersReducedMotion()) return;
  if (hasSp("burstCorrect")) {
    try { sp().burstCorrect(el); } catch (e) {}
  }
}

function spRecoilWrong(el) {
  if (!el || prefersReducedMotion()) return;
  if (hasSp("recoilWrong")) {
    try { sp().recoilWrong(el); } catch (e) {}
  }
}

function spCountUp(el, from, to, dur) {
  if (!el) return;
  if (hasSp("countUp")) {
    try { sp().countUp(el, from, to, dur); return; } catch (e) {}
  }
  if (prefersReducedMotion()) { el.textContent = fmtNum(to); return; }
  var start = null, done = false;
  dur = dur || 520;
  function step(ts) {
    if (!start) start = ts;
    var p = Math.min(1, (ts - start) / dur);
    var e = 1 - Math.pow(1 - p, 3);
    el.textContent = fmtNum(Math.round(from + (to - from) * e));
    if (p < 1) requestAnimationFrame(step);
    else done = true;
  }
  requestAnimationFrame(step);
  setTimeout(function () { if (!done) el.textContent = fmtNum(to); }, dur + 120);
}

function spSetIslandMode(mode) {
  if (hasSp("setIslandMode")) {
    try { sp().setIslandMode(mode); } catch (e) {}
  }
  var island = document.getElementById("morphIsland");
  var navSlot = document.getElementById("islandNavSlot");
  var sessSlot = document.getElementById("islandSessionSlot");
  var rail = document.getElementById("islandProgressRail");
  var isSess = mode === "session";
  if (island) island.setAttribute("data-island-mode", isSess ? "session" : "nav");
  if (navSlot) navSlot.hidden = isSess;
  if (sessSlot) sessSlot.hidden = !isSess;
  if (rail) rail.hidden = !isSess;
}

function openCmdLens() {
  if (hasSp("openCommandLens")) {
    try { sp().openCommandLens(); return; } catch (e) {}
  }
  openCmdLensFallback();
}
function closeCmdLens(opts) {
  if (hasSp("closeCommandLens")) {
    try { sp().closeCommandLens(opts); return; } catch (e) {}
  }
  closeCmdLensFallback();
}
function isCmdLensOpen() {
  if (hasSp("isCommandLensOpen")) {
    try { return !!sp().isCommandLensOpen(); } catch (e) {}
  }
  return !!(cmdLensDlg && cmdLensDlg.open);
}

/* ==========================================================================
   2. DATA, METADATA & ON-DEMAND BANK LOADER (ZERO EAGER 3.8MB FETCH)
   ========================================================================== */
var BANK = null, BANK_PROMISE = null, PAKETS = [], QS = [];
var BANK_META = {
  total: 5760,
  pakets: 121,
  tryoutCount: 10,
  bagCounts: [1505, 2780, 1475],
  topicCounts: [12, 17, 7],
  materiCount: 68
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
      if (showInline && !SES) {
        window.scrollTo(0, 0);
        requestAnimationFrame(function () { if (!SES) window.scrollTo(0, 0); });
      }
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
   3. STATE (lolosin.v1 localStorage + Smart Merge + Autosave + JSON Backup)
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
  document.querySelectorAll('[data-bm="' + qIndex + '"]').forEach(function (btn) {
    var on = !!S.bookmarks[qIndex];
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.innerHTML = BM_ICO(on) + (on ? "Tersimpan" : "Simpan");
  });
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
function completedTryoutSet() {
  var set = {};
  (S.hist || []).forEach(function (h) { if (h && h.mode === "tryout" && h.paket != null) set[h.paket] = 1; });
  Object.keys(S.toBest || {}).forEach(function (k) { if (S.toBest[k]) set[k] = 1; });
  return set;
}
function completedTryoutCount() {
  return Object.keys(completedTryoutSet()).length;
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
    setNav(true);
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
function leaveTo(target) {
  if (SES && SES.kind === "exam") recordExamQuestionTime();
  saveSession();
  SES = null;
  stopTimer();
  closeSheet();
  go(target);
}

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
   5. RICH CONTENT SANITIZER & RENDERER (SVG, TABLES, WEBP, PREMIS, LJK)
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
   6. DIALOGS (WCAG FOCUS RESTORE), LIGHTBOX, TOAST, THEME & NAVIGATION
   ========================================================================== */
var sheetDlg = document.getElementById("sheetDlg");
var sheetBox = document.getElementById("sheetBox");
var lightboxDlg = document.getElementById("lightboxDlg");
var lbBox = document.getElementById("lbBox");
var cmdLensDlg = document.getElementById("cmdLensDlg");
var toastTimer = null;
var lastFocusBeforeDlg = null;

function toast(msg) {
  var el = document.getElementById("toast");
  if (!el) return;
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
if (sheetDlg) sheetDlg.addEventListener("close", restoreDlgFocus);
if (lightboxDlg) lightboxDlg.addEventListener("close", restoreDlgFocus);

function openSheet(title, bodyHtml) {
  if (!sheetDlg || !sheetBox) return;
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
  if (sheetDlg && sheetDlg.open) {
    if (typeof sheetDlg.close === "function") sheetDlg.close();
    else { sheetDlg.removeAttribute("open"); restoreDlgFocus(); }
  }
}
function openImgLightbox(src, alt) {
  if (!lightboxDlg || !lbBox) return;
  if (!lightboxDlg.open) lastFocusBeforeDlg = document.activeElement;
  lbBox.innerHTML = '<img src="' + esc(src) + '" alt="' + esc(alt || "Gambar") + '">';
  if (!lightboxDlg.open) {
    if (typeof lightboxDlg.showModal === "function") lightboxDlg.showModal();
    else lightboxDlg.setAttribute("open", "");
  }
}
function closeLightbox() {
  if (lightboxDlg && lightboxDlg.open) {
    if (typeof lightboxDlg.close === "function") lightboxDlg.close();
    else { lightboxDlg.removeAttribute("open"); restoreDlgFocus(); }
  }
}
if (!("closedBy" in HTMLDialogElement.prototype)) {
  [sheetDlg, lightboxDlg, cmdLensDlg].forEach(function (dlg) {
    if (!dlg) return;
    var downOut = false;
    function isOut(e) { var r = dlg.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; }
    dlg.addEventListener("pointerdown", function (e) { downOut = isOut(e); });
    dlg.addEventListener("pointerup", function (e) { if (downOut && isOut(e) && dlg.open) dlg.close(); });
  });
}

/* 3 Adaptive Future Optical Themes (WCAG AA >= 5.19:1) */
var THEME = document.documentElement.getAttribute("data-theme") || "terang";
var FS_IDX = parseInt(document.documentElement.getAttribute("data-fscale") || "1", 10);
if (!(FS_IDX >= 0 && FS_IDX <= 3)) FS_IDX = 1;
var THEME_META = {
  terang: { label: "Terang", color: "#F5F4F0", ico: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>' },
  sepia:  { label: "Sepia",  color: "#EFE6D5", ico: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 0 4 4.5z"/></svg>' },
  gelap:  { label: "Gelap",  color: "#08090A", ico: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>' }
};
function setTheme(t) {
  if (!THEME_META[t]) return;
  THEME = t;
  var root = document.documentElement;
  root.classList.add("theme-switching");
  root.setAttribute("data-theme", t);
  root.style.colorScheme = t === "gelap" ? "dark" : "light";
  void root.offsetWidth;
  requestAnimationFrame(function () {
    root.classList.remove("theme-switching");
    spRefreshTheme();
  });
  var m = document.getElementById("metaThemeColor");
  if (m) m.setAttribute("content", THEME_META[t].color);
  try { localStorage.setItem("lolosin.theme", t); } catch (e) {}
  if (window.LolosinAndroid && typeof window.LolosinAndroid.setTheme === "function") {
    try { window.LolosinAndroid.setTheme(t, THEME_META[t].color); } catch (e) {}
  }
  spRefreshTheme();
  syncThemeUI();
}
function cycleTheme() { var order = ["terang", "sepia", "gelap"]; setTheme(order[(order.indexOf(THEME) + 1) % order.length]); }
function syncThemeUI() {
  var tm = THEME_META[THEME] || THEME_META.terang;
  var qi = document.getElementById("themeQuickIco"), ql = document.getElementById("themeQuickLbl");
  if (qi) qi.innerHTML = tm.ico;
  if (ql) ql.textContent = tm.label;
  var stBtn = document.getElementById("sessThemeBtn");
  if (stBtn) stBtn.innerHTML = tm.ico;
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
  openSheet("Tampilan Optik",
    '<div><span class="flabel">Tema baca</span>' + themeSegHTML() + "</div>" +
    '<div style="margin-top:.95rem"><span class="flabel">Ukuran teks soal</span>' + fsCtlHTML() + "</div>" +
    '<div style="margin-top:1.15rem"><button type="button" class="btn brand block" onclick="closeSheet()">Selesai</button></div>');
  syncThemeUI();
}

/* Native Popover Menu + Fallback */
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
var ROUTE_TITLES = { home: "Beranda", latihan: "Latihan", tryout: "Try Out CAT", materi: "Rumus & Materi", bahas: "Pembahasan", stats: "Statistik" };

function syncNavPills(instant) {
  spSyncNavPills(ROUTE, instant);
}
window.addEventListener("resize", function () {
  syncNavPills(true);
  spHydrateSegPills(true);
});

function setNav(instant) {
  document.querySelectorAll("[data-nav]").forEach(function (b) {
    if (b.tagName === "BUTTON" && !b.classList.contains("brand")) {
      var on = b.getAttribute("data-nav") === ROUTE;
      b.classList.toggle("on", on);
      if (on) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
  });
  syncNavPills(instant);
  if (!SES) document.title = (ROUTE_TITLES[ROUTE] || "Beranda") + " — Lolosin";
}

function setFocus(on) {
  var active = !!on;
  document.body.classList.toggle("in-session", active);
  if (!active) {
    spSetIslandMode("nav");
    var sessSlot = document.getElementById("islandSessionSlot");
    var rail = document.getElementById("islandProgressRail");
    if (sessSlot) sessSlot.innerHTML = "";
    if (rail) rail.innerHTML = "";
    requestAnimationFrame(function () { syncNavPills(true); });
  } else {
    spSetIslandMode("session");
  }
}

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

/* Android WebView Back Priority: Lightbox -> Command Lens -> Sheet -> Session -> Home -> Exit */
window.__lolosinBack = function () {
  if (lightboxDlg && lightboxDlg.open) { closeLightbox(); return "handled"; }
  if (isCmdLensOpen()) { closeCmdLens(); return "handled"; }
  if (sheetDlg && sheetDlg.open) { closeSheet(); return "handled"; }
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
  setFocus(false);
  setNav(false);
  spAmbient("idle", { route: route });
  window.scrollTo(0, 0);
  if (route === "home") renderHome();
  else if (route === "materi") renderMateri();
  else if (route === "latihan") withBank(renderLatihan, true);
  else if (route === "tryout") withBank(renderTryoutList, true);
  else if (route === "bahas") withBank(renderBahasList, true);
  else if (route === "stats") withBank(renderStats, true);
  try { app.focus({ preventScroll: true }); } catch (e) {}
  requestAnimationFrame(function () {
    if (!SES && ROUTE === route) window.scrollTo(0, 0);
  });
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
  stats:    '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  theme:    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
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
function tryoutSegmentsHTML(toDone) {
  var total = BANK_META.tryoutCount || 10;
  var doneSet = completedTryoutSet();
  var out = '<div class="tryout-segments" aria-hidden="true">';
  var nextMarked = false;
  for (var i = 0; i < total; i++) {
    var isDone = false;
    if (tryoutPakets.length === total) {
      isDone = !!doneSet[tryoutPakets[i]];
    } else {
      isDone = i < toDone;
    }
    var cls = "to-seg";
    if (isDone) cls += " is-done";
    else if (!nextMarked) { cls += " is-next"; nextMarked = true; }
    out += '<span class="' + cls + '"></span>';
  }
  return out + "</div>";
}

function runwayRowHTML(ic, title, desc, meta, fn, icCls, extraCls) {
  return '<button type="button" class="runway-row' + (extraCls ? " " + extraCls : "") + '" data-specular onclick="' + fn + '">' +
    '<span class="runway-ic' + (icCls ? " " + icCls : "") + '">' + ico(ic, 19) + "</span>" +
    '<span class="runway-body"><span class="runway-title">' + esc(title) + '</span><span class="runway-desc">' + esc(desc) + "</span></span>" +
    (meta ? '<span class="runway-meta num">' + meta + "</span>" : "") +
    '<span class="m-chev">' + ico("arrow", 16) + "</span></button>";
}

/* ==========================================================================
   8. SPATIAL COMMAND LENS (Ctrl+K / '/' — INSTANT FUZZY JUMP)
   ========================================================================== */
var CMD_ITEMS = [];
var CMD_QUERY = "";
var CMD_RUN_LOCK = false;
var CMD_PENDING_FN = null;
var CMD_FALLBACK_IDX = 0;

function fuzzySubseq(query, text) {
  var qi = 0;
  for (var i = 0; i < text.length && qi < query.length; i++) {
    if (text.charCodeAt(i) === query.charCodeAt(qi)) qi++;
  }
  return qi === query.length;
}

function buildCommandCatalog() {
  var items = [];
  var due = dueReview().length;
  var dailyDone = !!(S.daily[todayStr()] && S.daily[todayStr()].done);
  var toDone = completedTryoutCount();

  /* Group 1: Mode Cepat */
  items.push({
    id: "mode-kesiapan", group: "Mode Cepat", ico: "kesiapan",
    title: "Tes Kesiapan SKD",
    sub: "30 soal diagnostik · ±20 menit · petakan skor awal",
    meta: "Diagnostik",
    kw: "tes kesiapan diagnostik awal 30 soal passing grade pg",
    run: function () { startKesiapan(); }
  });
  items.push({
    id: "mode-cepat", group: "Mode Cepat", ico: "cepat",
    title: "Latihan Cepat 10 Soal",
    sub: "Campuran adaptif TWK, TIU & TKP dengan pembahasan instan",
    meta: "±10 mnt",
    kw: "latihan cepat adaptif kilat campuran",
    run: function () { startCepat(10); }
  });
  items.push({
    id: "mode-daily", group: "Mode Cepat", ico: "daily",
    title: "Daily Challenge",
    sub: dailyDone ? "Target harian hari ini sudah tuntas" : "10 soal harian · TWK, TIU & TKP",
    meta: dailyDone ? "Selesai" : "Hari ini",
    kw: "daily challenge harian tantangan",
    run: function () { startDaily(); }
  });
  items.push({
    id: "mode-review", group: "Mode Cepat", ico: "review",
    title: "Utang Review (SRS)",
    sub: due ? due + " soal salah jatuh tempo hari ini" : "Ulang soal salah hingga 2× benar berurutan",
    meta: due ? due + " soal" : "SRS",
    kw: "utang review srs salah ulang antrean",
    run: function () { startReview(); }
  });
  items.push({
    id: "mode-jelajah", group: "Mode Cepat", ico: "search",
    title: "Jelajahi Bank Soal",
    sub: "Cari kata kunci, saring paket, dan buka soal tersimpan",
    meta: fmtNum(BANK_META.total) + " soal",
    kw: "jelajahi bank soal cari filter bookmark simpanan",
    run: function () { renderJelajah(); }
  });

  /* Group 2: Try Out CAT (10 Pakets) */
  var doneSet = completedTryoutSet();
  for (var t = 1; t <= BANK_META.tryoutCount; t++) {
    (function (num) {
      var pad = String(num).padStart(2, "0");
      var pi = tryoutPakets.length >= num ? tryoutPakets[num - 1] : null;
      var best = pi != null ? S.toBest[pi] : null;
      var label = pi != null && PAKETS[pi] ? dispPaket(PAKETS[pi].replace(/^TRYOUT — /, "")) : ("Try Out Paket " + pad);
      items.push({
        id: "to-" + num, group: "Try Out CAT", ico: "tryout",
        title: label,
        sub: "110 soal · 100 menit · simulasi CAT resmi",
        meta: best ? "Terbaik " + best : (pi != null && doneSet[pi] ? "Selesai" : "Paket " + pad),
        kw: "tryout try out cat simulasi paket " + num + " " + pad + " to" + num + " to" + pad,
        run: function () { startTryoutByNum(num); }
      });
    })(t);
  }

  /* Group 3: Drilling Topik (36 Topics when BANK loaded) */
  if (BANK) {
    BAG.forEach(function (bn, b) {
      Object.keys(byTopic)
        .filter(function (k) { return +k.split("|")[0] === b; })
        .map(function (k) { return k.split("|")[1]; })
        .sort()
        .forEach(function (tp) {
          var pool = playablePool(byTopic[b + "|" + tp] || []);
          var m = mastery(b, tp);
          items.push({
            id: "drill-" + b + "-" + tp, group: "Drilling per Topik", ico: "drill",
            title: tp,
            sub: bn + " · " + fmtNum(pool.length) + " soal siap latih",
            meta: m !== null ? m + "/100" : bn,
            kw: "drilling topik latihan " + bn + " " + BAG_FULL[b] + " " + tp,
            run: function () { showDrillSize(b, tp); }
          });
        });
    });
  }

  /* Group 4: Rumus & Materi (68 Topics when MATERI_DATA loaded) */
  if (MATERI_DATA && Array.isArray(MATERI_DATA.categories)) {
    MATERI_DATA.categories.forEach(function (cat) {
      (cat.groups || []).forEach(function (group) {
        (group.topics || []).forEach(function (tp) {
          items.push({
            id: "mat-" + tp.id, group: "Rumus & Materi", ico: "materi",
            title: tp.title,
            sub: cat.id + " · " + group.name + " — " + String(tp.summary || "").slice(0, 74),
            meta: cat.id,
            kw: "rumus materi konsep " + cat.id + " " + group.name + " " + tp.title + " " + (tp.summary || ""),
            run: function () { openMateriTopic(tp.id, cat.id); }
          });
        });
      });
    });
  }

  /* Group 5: Navigasi & Tampilan */
  items.push({ id: "nav-home", group: "Navigasi & Tampilan", ico: "grid", title: "Beranda", sub: "Instrumen Passing Grade & aksi utama", meta: "Halaman", isPrimaryRoute: true, aliases: ["beranda", "home"], kw: "beranda home utama dashboard", run: function () { go("home"); } });
  items.push({ id: "nav-latihan", group: "Navigasi & Tampilan", ico: "drill", title: "Latihan & Drilling", sub: "36 topik adaptif TWK, TIU & TKP", meta: "Halaman", isPrimaryRoute: true, aliases: ["latihan", "drilling"], kw: "latihan drilling topik", run: function () { go("latihan"); } });
  items.push({ id: "nav-tryout", group: "Navigasi & Tampilan", ico: "tryout", title: "Try Out CAT", sub: toDone + "/" + BANK_META.tryoutCount + " paket simulasi selesai", meta: "Halaman", isPrimaryRoute: true, aliases: ["try out", "tryout", "try out cat", "cat"], kw: "tryout try out cat ujian simulasi", run: function () { go("tryout"); } });
  items.push({ id: "nav-materi", group: "Navigasi & Tampilan", ico: "materi", title: "Rumus & Materi", sub: "68 ringkasan konsep, langkah & jebakan umum", meta: "Halaman", isPrimaryRoute: true, aliases: ["materi", "rumus", "rumus & materi"], kw: "rumus materi catatan rangkuman", run: function () { go("materi"); } });
  items.push({ id: "nav-bahas", group: "Navigasi & Tampilan", ico: "bahas", title: "Pembahasan", sub: "Riwayat sesi & arsip pembahasan per topik", meta: "Halaman", isPrimaryRoute: true, aliases: ["pembahasan", "bahas"], kw: "pembahasan bahas riwayat arsip kunci", run: function () { go("bahas"); } });
  items.push({ id: "nav-stats", group: "Navigasi & Tampilan", ico: "stats", title: "Statistik & Pengaturan", sub: "Analisis penguasaan, ekspor JSON & akun", meta: "Halaman", isPrimaryRoute: true, aliases: ["statistik", "pengaturan", "stats", "statistik & pengaturan"], kw: "statistik pengaturan settings ekspor impor reset akun", run: function () { go("stats"); } });

  [["terang", "Tema Terang · Sunlit Alabaster"], ["gelap", "Tema Gelap · Obsidian Ceramic"], ["sepia", "Tema Sepia · Solar Paper"]].forEach(function (th) {
    items.push({
      id: "theme-" + th[0], group: "Navigasi & Tampilan", ico: "theme",
      title: th[1],
      sub: THEME === th[0] ? "Tema aktif saat ini" : "Ganti skema warna optik seketika",
      meta: THEME === th[0] ? "Aktif" : "Tema",
      kw: "tema theme tampilan warna " + th[0] + " " + th[1],
      safeInSession: true,
      run: function () { setTheme(th[0]); toast("Tema " + THEME_META[th[0]].label + " aktif."); }
    });
  });

  return items;
}

function filterCommandCatalog(rawQuery) {
  var catalog = buildCommandCatalog();
  var q = String(rawQuery || "").trim().toLowerCase();
  if (!q) {
    /* Curated instant view when query is empty */
    var out = [];
    catalog.forEach(function (it) {
      if (it.group === "Mode Cepat") out.push(it);
    });
    /* Top 2 Try Out packets (prefer next uncompleted) */
    var toAdded = 0;
    catalog.forEach(function (it) {
      if (it.group === "Try Out CAT" && toAdded < 2) { out.push(it); toAdded++; }
    });
    /* Top 3 weakest Drilling topics if bank already loaded */
    if (BANK) {
      weakTopics().slice(0, 3).forEach(function (w) {
        var found = catalog.filter(function (x) { return x.id === "drill-" + w.bag + "-" + w.topic; })[0];
        if (found) out.push(found);
      });
    }
    /* Key navigation & display */
    catalog.forEach(function (it) {
      if (it.group === "Navigasi & Tampilan") out.push(it);
    });
    return out;
  }

  var tokens = q.split(/\s+/).filter(Boolean);
  var scored = [];
  catalog.forEach(function (it) {
    var tl = it.title.toLowerCase();
    var hay = (it.title + " " + it.sub + " " + it.meta + " " + it.kw).toLowerCase();
    var sc = 0;

    if (it.isPrimaryRoute) {
      var aliases = it.aliases || [];
      var exactAlias = aliases.some(function (a) { return a === q; });
      var prefixAlias = q.length >= 2 && aliases.some(function (a) { return a.indexOf(q) === 0; });
      if (tl === q || exactAlias) sc += 220;
      else if (tl.indexOf(q) === 0 || prefixAlias) sc += 170;
      else if (tl.indexOf(q) >= 0) sc += 95;
    } else {
      if (tl === q) sc += 140;
      else if (tl.indexOf(q) === 0) sc += 100;
      else if (tl.indexOf(q) >= 0) sc += 72;
    }

    var allTokens = tokens.every(function (tk) { return hay.indexOf(tk) >= 0; });
    if (allTokens) sc += 48;
    else if (q.length >= 2 && fuzzySubseq(q.replace(/\s+/g, ""), tl.replace(/\s+/g, ""))) sc += 22;

    if (sc > 0) scored.push({ item: it, score: sc });
  });
  scored.sort(function (a, b) { return b.score - a.score; });
  return scored.slice(0, 32).map(function (s) { return s.item; });
}

function renderCommandResults(query) {
  CMD_QUERY = query == null ? CMD_QUERY : String(query);
  var container = document.getElementById("cmdResults");
  if (!container) return;

  var filtered = filterCommandCatalog(CMD_QUERY);
  if (!filtered.length) {
    CMD_ITEMS = [];
    var loadingHint = (!BANK || !MATERI_DATA) ? " Sedang memuat indeks lengkap 36 topik & 68 materi…" : " Coba kata kunci seperti silogisme, Pancasila, Paket 01, atau tema gelap.";
    container.innerHTML = '<div class="cmd-empty">Tidak ada hasil untuk <b>' + esc(CMD_QUERY) + "</b>." + loadingHint + "</div>";
    return;
  }

  var groups = [], groupMap = {};
  filtered.forEach(function (it) {
    if (!groupMap[it.group]) { groupMap[it.group] = []; groups.push(it.group); }
    groupMap[it.group].push(it);
  });

  /* Re-index CMD_ITEMS strictly in rendered DOM order so keyboard index == click index */
  var ordered = [];
  var html = "";
  groups.forEach(function (gName) {
    html += '<div class="cmd-group-label">' + esc(gName) + "</div>";
    groupMap[gName].forEach(function (it) {
      var idx = ordered.length;
      ordered.push(it);
      var active = idx === 0;
      html += '<button type="button" class="cmd-item' + (active ? " is-active" : "") + '" role="option" aria-selected="' + active + '" data-cmd-idx="' + idx + '" onclick="runCommandByIdx(' + idx + ')">' +
        '<span class="cmd-item-ico" aria-hidden="true">' + ico(it.ico, 17) + "</span>" +
        '<span class="cmd-item-main"><span class="cmd-item-title">' + esc(it.title) + '</span><span class="cmd-item-sub">' + esc(it.sub) + "</span></span>" +
        (it.meta ? '<span class="cmd-item-meta num">' + esc(it.meta) + "</span>" : "") +
        "</button>";
    });
  });
  CMD_ITEMS = ordered;

  container.innerHTML = html;
  CMD_FALLBACK_IDX = 0;
  if (hasSp("setCommandActiveIndex")) {
    try { sp().setCommandActiveIndex(0, true); } catch (e) {}
  }
}

function runCommandByIdx(idx) {
  if (CMD_RUN_LOCK) return;
  var item = CMD_ITEMS[idx];
  if (!item) return;
  CMD_RUN_LOCK = true;
  setTimeout(function () { CMD_RUN_LOCK = false; }, 140);

  closeCmdLens({ skipRestore: true });
  if (SES && !item.safeInSession) {
    CMD_PENDING_FN = item.run;
    openSheet("Sesi belum selesai",
      '<p class="muted small">Kamu masih di tengah sesi <b>' + esc(SES.label) + "</b>. Simpan sesi ini sebelum membuka <b>" + esc(item.title) + "</b>?</p>" +
      '<div class="grid" style="margin-top:.95rem">' +
      '<button type="button" class="btn brand block" onclick="confirmPendingCommand()">Simpan sesi &amp; lanjutkan</button>' +
      '<button type="button" class="btn ghost block" onclick="closeSheet()">Tetap di sesi</button></div>');
    return;
  }
  try { item.run(); } catch (e) {}
  if (!item.safeInSession && !SES) {
    window.scrollTo(0, 0);
    requestAnimationFrame(function () { if (!SES) window.scrollTo(0, 0); });
  }
}

function confirmPendingCommand() {
  var fn = CMD_PENDING_FN;
  CMD_PENDING_FN = null;
  if (SES && SES.kind === "exam") recordExamQuestionTime();
  saveSession();
  SES = null;
  stopTimer();
  closeSheet();
  if (typeof fn === "function") fn();
}

function onCmdLensOpen() {
  if (lightboxDlg && lightboxDlg.open) closeLightbox();
  if (sheetDlg && sheetDlg.open) closeSheet();
  CMD_QUERY = "";
  var inp = document.getElementById("cmdInput");
  if (inp) inp.value = "";
  renderCommandResults("");
  /* Lazily warm bank & materi in background so all 36 topics & 68 materi become searchable */
  if (!BANK) {
    ensureBank().then(function () {
      if (isCmdLensOpen()) renderCommandResults(CMD_QUERY);
    }).catch(function () {});
  }
  if (!MATERI_DATA) {
    loadMateri().then(function () {
      if (isCmdLensOpen()) renderCommandResults(CMD_QUERY);
    }).catch(function () {});
  }
}
function onCmdLensQuery(q) {
  renderCommandResults(q);
}
function onCmdLensSelect(btnEl) {
  if (!btnEl) return;
  var idx = parseInt(btnEl.getAttribute("data-cmd-idx"), 10);
  if (!isNaN(idx)) runCommandByIdx(idx);
}

/* Fallback if spatial-engine.js failed to load */
function openCmdLensFallback() {
  if (!cmdLensDlg) return;
  if (!cmdLensDlg.open) lastFocusBeforeDlg = document.activeElement;
  onCmdLensOpen();
  if (!cmdLensDlg.open) {
    if (typeof cmdLensDlg.showModal === "function") cmdLensDlg.showModal();
    else cmdLensDlg.setAttribute("open", "");
  }
  var inp = document.getElementById("cmdInput");
  if (inp) try { inp.focus(); } catch (e) {}
}
function closeCmdLensFallback() {
  if (cmdLensDlg && cmdLensDlg.open) {
    if (typeof cmdLensDlg.close === "function") cmdLensDlg.close();
    else { cmdLensDlg.removeAttribute("open"); restoreDlgFocus(); }
  }
}
function bindCommandLensFallback() {
  if (!cmdLensDlg) return;
  cmdLensDlg.addEventListener("close", restoreDlgFocus);
  var inp = document.getElementById("cmdInput");
  if (inp) {
    inp.addEventListener("input", function () { onCmdLensQuery(inp.value); });
    inp.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeCmdLensFallback();
        return;
      }
      var btns = cmdLensDlg.querySelectorAll(".cmd-item");
      if (!btns.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        CMD_FALLBACK_IDX = (CMD_FALLBACK_IDX + (e.key === "ArrowDown" ? 1 : -1) + btns.length) % btns.length;
        btns.forEach(function (b, i) {
          var on = i === CMD_FALLBACK_IDX;
          b.classList.toggle("is-active", on);
          b.setAttribute("aria-selected", on ? "true" : "false");
          if (on) b.scrollIntoView({ block: "nearest" });
        });
      } else if (e.key === "Enter") {
        e.preventDefault();
        onCmdLensSelect(btns[CMD_FALLBACK_IDX]);
      }
    });
  }
  document.addEventListener("keydown", function (e) {
    var tag = (e.target && e.target.tagName) || "";
    var typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || !!(e.target && e.target.isContentEditable);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (isCmdLensOpen()) closeCmdLensFallback();
      else if (!(sheetDlg && sheetDlg.open) && !(lightboxDlg && lightboxDlg.open)) openCmdLensFallback();
    } else if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (!(sheetDlg && sheetDlg.open) && !(lightboxDlg && lightboxDlg.open) && !isCmdLensOpen()) {
        e.preventDefault();
        openCmdLensFallback();
      }
    }
  });
}

/* ==========================================================================
   9. BERANDA — 2035 SPATIAL HORIZON COMMAND DECK + ORBITAL PG ASTROLABE
   ========================================================================== */
function continueAction() {
  var due = dueReview();
  if (due.length) {
    return {
      label: "Review " + due.length + " soal salah",
      desc: "Jatuh tempo hari ini · otomatis lunas setelah 2 kali benar berurutan.",
      btn: "Mulai Review",
      fn: "startReview()",
      secBtn: "Latihan Cepat",
      secFn: "showCepat()"
    };
  }
  if (!S.est.TWK && !S.est.TIU && !S.est.TKP) {
    return {
      label: "Tes Kesiapan SKD",
      desc: "30 soal diagnostik (±20 menit) dari 5.760 bank soal untuk memetakan skor awal dan ambang batasmu.",
      btn: "Mulai Tes Kesiapan",
      fn: "startKesiapan()",
      secBtn: "5 Soal Cepat",
      secFn: "startCepat(5)"
    };
  }
  var w = weakTopics();
  if (w.length) {
    return {
      label: "Drilling " + w[0].topic,
      desc: BAG[w[0].bag] + " · penguasaan " + w[0].m + "/100 · sesi fokus 10 soal dengan pembahasan langsung.",
      btn: "Mulai Drilling",
      fn: "startDrilling(" + w[0].bag + ",'" + jsArg(w[0].topic) + "',10)",
      secBtn: "Try Out CAT",
      secFn: "go('tryout')"
    };
  }
  return {
    label: "Latihan Cepat 10 Soal",
    desc: "Campuran adaptif TWK, TIU & TKP dengan pembahasan instan tiap nomor.",
    btn: "Mulai Latihan",
    fn: "startCepat(10)",
    secBtn: "Try Out CAT",
    secFn: "go('tryout')"
  };
}

function buildOrbitalData() {
  var measured = 0, passed = 0, totalEst = 0;
  var sections = BAG.map(function (code, b) {
    var e = S.est[code];
    var score = e ? Math.round(e.score) : null;
    if (score !== null) {
      measured++;
      totalEst += score;
      if (score >= PG[code]) passed++;
    }
    var bagWeak = weakTopics(b)[0] || null;
    return {
      idx: b,
      code: code,
      full: BAG_FULL[b],
      score: score,
      pg: PG[code],
      max: MAXS[code],
      count: BANK_META.bagCounts[b],
      isDiag: !!(e && e.from === "Tes Kesiapan"),
      weakTopic: bagWeak ? bagWeak.topic : null,
      weakMastery: bagWeak ? bagWeak.m : null
    };
  });
  return {
    sections: sections,
    measured: measured,
    passed: passed,
    totalEst: totalEst,
    toDone: completedTryoutCount(),
    toTotal: BANK_META.tryoutCount
  };
}

function mountOrbitalFallback(el, data) {
  if (!el) return;
  var h = '<div class="orbital-head"><h2 class="ct">Kalibrasi Passing Grade</h2><button type="button" class="btn ghost xs" onclick="go(\'stats\')">Statistik</button></div>' +
    '<div class="orbital-sectors">' +
    data.sections.map(function (sec) {
      var warn = sec.score !== null && sec.score < sec.pg;
      var status = sec.score === null ? "Belum diukur" : (warn ? "−" + Math.ceil((sec.pg - sec.score) / 5) + " soal lagi" : "+" + (sec.score - sec.pg) + " aman");
      return '<button type="button" class="orbital-sector" data-orbital-idx="' + sec.idx + '" onclick="drillBag=' + sec.idx + ';S.drillBag=' + sec.idx + ';save();go(\'latihan\')">' +
        bagChip(sec.idx) + '<span class="num"><b>' + (sec.score !== null ? sec.score : "—") + "</b> /" + sec.max + '</span><span class="xs-txt muted">' + esc(status) + "</span></button>";
    }).join("") +
    '</div><div class="orbital-foot"><span class="xs-txt muted">' + (data.measured ? "Skor proyeksi " + data.totalEst + "/550" : "Ukur skor awal lewat Tes Kesiapan") +
    '</span><button type="button" class="btn soft xs" onclick="startKesiapan()">Tes Kesiapan</button></div>';
  el.innerHTML = h;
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

  var h = '<div class="view-enter">';

  /* 1. Pending Session Ribbon */
  if (saves.length && !SES) {
    h += '<section class="resume-ribbon" data-specular><div class="resume-head"><h2 class="ct">Lanjutkan sesi tertunda</h2><span class="chip amber sm num">' + saves.length + "</span></div>" +
      saves.map(function (sv) {
        return '<div class="trow stack-sm"><div><b>' + esc(sv.label) + '</b><div class="muted xs-txt">Soal ' + (sv.idx + 1) + "/" + sv.items.length + " · " + Object.keys(sv.picks || {}).length + " dijawab" +
          (sv.kind === "exam" ? ' · sisa <span class="num">' + fmtTime(sv.left || sv.dur) + "</span>" : "") +
          '</div></div><span class="trow-acts" style="display:flex;gap:.45rem">' +
          '<button type="button" class="btn brand sm" onclick="resumeSession(\'' + jsArg(sv.sid) + '\')">Lanjutkan</button>' +
          '<button type="button" class="btn ghost sm" onclick="discardSavedSession(\'' + jsArg(sv.sid) + '\')">Buang</button></span></div>';
      }).join("") + "</section>";
  }

  /* 2. Spatial Command Stage (Frameless H1 Left + Tri-Axis Orbital PG Astrolabe Right) */
  h += '<section class="horizon-stage">' +
    '<div class="horizon-command">' +
    '<h1 class="horizon-h1">' + esc(ca.label) + "</h1>" +
    '<p class="horizon-desc">' + esc(ca.desc) + "</p>" +
    '<div class="horizon-acts">' +
    '<button type="button" class="btn brand btn-magnetic" onclick="' + ca.fn + '"><span class="btn-inner">' + esc(ca.btn) + "</span></button>" +
    '<button type="button" class="btn ghost" onclick="' + ca.secFn + '">' + esc(ca.secBtn) + "</button>" +
    '<button type="button" class="horizon-cmd-hint" onclick="openCmdLens()" aria-label="Buka lensa pencarian cepat dengan Ctrl+K">Tekan <kbd>Ctrl K</kbd> untuk lompat cepat</button>' +
    "</div>" +
    '<dl class="telemetry-strip" aria-label="Ringkasan progres">' +
    '<div class="tele-cell' + (due ? " is-warn" : "") + '"><dt>Review</dt><dd class="num">' + (due ? due : (upcoming ? upcoming + " bsk" : "0")) + "</dd></div>" +
    '<div class="tele-cell"><dt>Streak</dt><dd class="num">' + st + " hr</dd></div>" +
    '<div class="tele-cell"><dt>Terlatih</dt><dd class="num">' + fmtNum(totalDone) + '<span class="tele-sub"> /' + fmtNum(BANK_META.total) + "</span></dd></div>" +
    '<div class="tele-cell"><dt>Try Out</dt><dd class="num">' + toDone + '<span class="tele-sub"> /' + BANK_META.tryoutCount + "</span></dd></div>" +
    "</dl></div>" +
    '<div class="horizon-instrument"><section class="orbital-deck" id="orbitalPG" aria-label="Instrumen Passing Grade SKD" data-specular></section></div>' +
    "</section>";

  /* 3. Horizon Dual Channels (Try Out 10-Segment Rail + Daily/Review Rhythm Pulse) */
  var revDesc = due ? due + " soal jatuh tempo hari ini" : (upcoming ? upcoming + " soal terjadwal besok" : "Antrean bersih · 2× benar lunas");
  var nextToPad = String(Math.min(BANK_META.tryoutCount, toDone + 1)).padStart(2, "0");

  h += '<section class="channel-pair" aria-label="Kanal utama latihan">' +
    '<button type="button" class="channel-plate is-tryout" data-specular onclick="go(\'tryout\')">' +
    '<div class="channel-top"><span class="channel-title">Try Out CAT Resmi</span><span class="chip sm num">' + toDone + "/" + BANK_META.tryoutCount + " paket</span></div>" +
    '<p class="channel-sub">110 soal · 100 menit · TWK 65 · TIU 80 · TKP 166</p>' +
    tryoutSegmentsHTML(toDone) +
    '<div class="channel-foot"><span class="channel-cta">' + (toDone < BANK_META.tryoutCount ? "Lanjut Paket " + nextToPad : "Ulangi Simulasi") + '</span><span class="m-chev">' + ico("arrow", 17) + "</span></div>" +
    "</button>" +

    '<div class="channel-plate is-rhythm" data-specular>' +
    '<button type="button" class="rhythm-row' + (dailyDone ? " is-done" : " is-active") + '" onclick="' + (dailyDone ? "toast('Daily Challenge hari ini sudah selesai.')" : "startDaily()") + '">' +
    '<span class="rhythm-ic ' + (dailyDone ? "brand" : "amber") + '">' + ico("daily", 19) + "</span>" +
    '<span class="rhythm-body"><span class="rhythm-title">Daily Challenge ' + (dailyDone ? '<span class="chip ok sm">Selesai</span>' : '<span class="chip amber sm">Hari ini</span>') + '</span><span class="rhythm-desc">' + (dailyDone ? "Target harian hari ini tuntas" : "10 soal harian · TWK, TIU & TKP") + "</span></span>" +
    '<span class="m-chev">' + ico("arrow", 16) + "</span></button>" +

    '<button type="button" class="rhythm-row' + (due ? " is-due" : "") + '" onclick="startReview()">' +
    '<span class="rhythm-ic ' + (due ? "amber" : "") + '">' + ico("review", 19) + "</span>" +
    '<span class="rhythm-body"><span class="rhythm-title">Utang Review (SRS) ' + (due ? '<span class="chip amber sm num">' + due + "</span>" : "") + '</span><span class="rhythm-desc">' + esc(revDesc) + "</span></span>" +
    '<span class="m-chev">' + ico("arrow", 16) + "</span></button>" +
    "</div></section>";

  /* 4. Precision Instrument Runway */
  var totalTopics = BANK_META.topicCounts[0] + BANK_META.topicCounts[1] + BANK_META.topicCounts[2];
  h += '<section class="runway-section">' +
    '<div class="sec-head"><h2>Instrumen Latihan &amp; Referensi</h2><button type="button" class="btn ghost xs" onclick="openCmdLens()">Lensa Cepat (Ctrl+K)</button></div>' +
    '<div class="runway-list">' +
    runwayRowHTML("drill", "Drilling per Topik", "Fokus satu tipe soal sampai penguasaan di atas 80/100", totalTopics + " topik", "go('latihan')", "brand", "") +
    runwayRowHTML("cepat", "Latihan Cepat", "Campuran adaptif memprioritaskan review dan topik lemah", "5–50 soal", "showCepat()", "", "") +
    runwayRowHTML("kesiapan", "Tes Kesiapan", "Diagnostik awal memetakan skor dan ambang batas SKD", "30 soal · 20 mnt", "startKesiapan()", "", "") +
    runwayRowHTML("search", "Jelajahi Bank Soal", "Cari kata kunci, saring paket, dan simpan soal penting", fmtNum(BANK_META.total) + " soal", "renderJelajah()", "", "") +
    runwayRowHTML("materi", "Rumus & Materi", "Konsep inti, langkah pengerjaan, dan jebakan umum", BANK_META.materiCount + " topik", "go('materi')", "brand", "") +
    runwayRowHTML("bahas", "Pembahasan & Arsip", "Tinjau riwayat sesi serta kunci lengkap per topik", "Riwayat & Arsip", "go('bahas')", "", "") +
    "</div></section>";

  /* 5. Architectural Footer */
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

  /* Mount Interactive Tri-Axis Orbital Passing Grade Astrolabe */
  var orbEl = document.getElementById("orbitalPG");
  var orbData = buildOrbitalData();
  if (orbEl) {
    if (hasSp("mountOrbitalPG")) {
      try {
        sp().mountOrbitalPG(orbEl, orbData, {
          onDrill: function (bagIdx, weakTopic) {
            if (weakTopic) startDrilling(bagIdx, weakTopic, 10);
            else {
              drillBag = bagIdx;
              S.drillBag = bagIdx;
              save();
              go("latihan");
            }
          },
          onStartDiag: function () { startKesiapan(); }
        });
      } catch (e) { mountOrbitalFallback(orbEl, orbData); }
    } else {
      mountOrbitalFallback(orbEl, orbData);
    }
  }
  spAttachInteractions(app);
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
   10. RUMUS & MATERI (SPLIT OPTICAL LENS + MOBILE ACCORDION)
   ========================================================================== */
var MATERI_DATA = null, MATERI_PROMISE = null, MATERI_CAT = "SEMUA", MATERI_Q = "", MATERI_OPEN = null;
function loadMateri() {
  if (MATERI_DATA) return Promise.resolve(MATERI_DATA);
  if (MATERI_PROMISE) return MATERI_PROMISE;
  MATERI_PROMISE = fetch("assets/materi.json")
    .then(function (r) { if (!r.ok) throw new Error("materi"); return r.json(); })
    .then(function (data) {
      if (!data || !Array.isArray(data.categories)) throw new Error("materi");
      MATERI_DATA = data;
      var cnt = 0;
      data.categories.forEach(function (c) { (c.groups || []).forEach(function (g) { cnt += (g.topics || []).length; }); });
      if (cnt > 0) BANK_META.materiCount = cnt;
      return data;
    })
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
function openMateriTopic(topicId, catId) {
  MATERI_CAT = "SEMUA";
  MATERI_Q = "";
  MATERI_OPEN = topicId;
  ROUTE = "materi";
  setFocus(false);
  setNav(false);
  spAmbient("idle", { route: "materi" });
  renderMateri();
  loadMateri().then(function () {
    if (ROUTE !== "materi") return;
    MATERI_OPEN = topicId;
    updateMateriList();
    var btn = document.querySelector('[data-materi-id="' + topicId + '"]');
    if (btn) btn.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
  }).catch(function () {});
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
    (bagIdx >= 0 ? '<div style="margin-top:1rem"><button type="button" class="btn soft sm" onclick="drillBag=' + bagIdx + ';S.drillBag=' + bagIdx + ';save();go(\'latihan\')">Buka Drilling ' + esc(catId) + "</button></div>" : "");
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
          '<button type="button" class="materi-head" data-materi-id="' + esc(topic.id) + '" aria-expanded="' + open + '" onclick="selectMateri(\'' + jsArg(topic.id) + '\')">' +
          '<span class="materi-head-main"><span class="materi-title">' + esc(topic.title) + '</span><span class="materi-summary">' + esc(topic.summary) + "</span></span>" +
          '<svg class="materi-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>' +
          "</button>" + (open ? '<div class="materi-detail-inline">' + materiDetailHTML(topic, cat.id) + "</div>" : "") + "</article>";
      });
      listHtml += "</div></section>";
    });
  });

  var inspectorHtml = active
    ? '<aside class="inspector-pane materi-inspector-desk" data-specular aria-label="Detail materi terpilih"><div class="pg-head"><h2>' + esc(active.topic.title) + '</h2><span class="chip bag-' + esc(active.cat.id) + '">' + esc(active.cat.id) + '</span></div><p class="muted small" style="margin-bottom:.75rem">' + esc(active.topic.summary) + "</p>" + materiDetailHTML(active.topic, active.cat.id) + "</aside>"
    : '<aside class="inspector-pane materi-inspector-desk" data-specular><p class="muted small">Pilih salah satu topik di kiri untuk membaca ringkasan rumus, langkah kerja, dan jebakan umumnya.</p></aside>';

  return '<p class="xs-txt muted" aria-live="polite" style="margin:0 0 .75rem">' + visible.length + ' topik ditampilkan</p><div class="split-workspace"><div>' + listHtml + "</div>" + inspectorHtml + "</div>";
}
function updateMateriList() {
  var el = document.getElementById("materiList");
  if (el) { el.innerHTML = materiWorkspaceHTML(); spAttachInteractions(el); }
}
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
  spHydrateSegPills(false);
  spAttachInteractions(app);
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
   11. LATIHAN & DRILLING (MASTERY RUNWAY + COMPACT QUICK MODES)
   ========================================================================== */
var drillBag = 0;
function renderLatihan() {
  if (S.drillBag != null && drillBag === 0) drillBag = S.drillBag;
  var due = dueReview().length, upc = upcomingReview().length;
  var h = '<div class="view-enter"><h1>Latihan &amp; Drilling</h1><p class="muted small">Target penguasaan ≥ 80/100 per topik sebelum masuk simulasi penuh.</p>';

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
    h += '<div class="topic-card" data-specular><div class="topic-meta"><div class="topic-top"><b>' + esc(tp) + '</b> <span class="muted xs-txt num">' + fmtNum(pool.length) + " soal</span> " + badge + "</div>" +
      (m !== null ? '<div class="bar' + (m < 80 ? " warn" : "") + '" style="margin:.48rem 0 0;max-width:14rem"><i style="width:' + m + '%"></i><span class="tick" style="left:80%"></span></div>' : "") +
      '</div><button type="button" class="btn ' + (m !== null && m < 80 ? "brand" : "soft") + ' xs" onclick="showDrillSize(' + drillBag + ",'" + jsArg(tp) + '\')">Latih</button></div>';
  });
  h += "</div>";

  h += '<div class="sec-head"><h2>Mode Latihan Lainnya</h2></div>' +
    '<div class="runway-list compact">' +
    runwayRowHTML("review", "Utang Review", due ? due + " soal jatuh tempo hari ini" : (upc ? upc + " terjadwal besok" : "Antrean bersih · SRS 2× benar"), due ? due + " soal" : "SRS", "startReview()", due ? "amber" : "", due ? "is-due" : "") +
    runwayRowHTML("cepat", "Latihan Cepat", "Pilih 5–50 soal campuran adaptif instan", "5–50 soal", "showCepat()", "brand", "") +
    runwayRowHTML("kesiapan", "Tes Kesiapan", "Diagnostik 30 soal · ±20 menit", "30 soal", "startKesiapan()", "", "") +
    runwayRowHTML("search", "Jelajahi Bank Soal", "Cari, saring paket, dan buka simpanan", fmtNum(BANK_META.total) + " soal", "renderJelajah()", "", "") +
    runwayRowHTML("bahas", "Pembahasan", "Riwayat sesi & arsip kunci per topik", "Arsip", "go('bahas')", "", "") +
    runwayRowHTML("materi", "Rumus & Materi", "Konsep inti, langkah & jebakan umum", BANK_META.materiCount + " topik", "go('materi')", "brand", "") +
    "</div></div>";

  app.innerHTML = h;
  spHydrateSegPills(false);
  spAttachInteractions(app);
}

/* ==========================================================================
   12. JELAJAHI BANK SOAL
   ========================================================================== */
var jState = { q: "", bag: -1, paket: -1, topic: "", bmOnly: false, shown: 30 };
var jDebounce = null;
function renderJelajah() {
  withBank(function () {
    ROUTE = "latihan"; setFocus(false); setNav(false);
    spAmbient("idle", { route: "jelajah" });
    document.title = "Jelajahi Bank Soal — Lolosin";
    var bmCount = Object.keys(S.bookmarks || {}).length;
    var h = '<div class="view-enter"><button type="button" class="btn ghost xs" onclick="go(\'latihan\')" style="margin-bottom:.65rem">' + CHEVL + " Latihan</button>" +
      "<h1>Jelajahi Bank Soal</h1>" +
      '<div class="filters" style="margin:.85rem 0 .7rem">' +
      '<div><label class="flabel" for="jq">Cari kata di soal atau pembahasan</label><input type="search" id="jq" placeholder="Mis. BPUPKI, silogisme, deret…" value="' + esc(jState.q) + '"></div>' +
      '<div><label class="flabel" for="jbag">Bagian</label><select id="jbag"><option value="-1">Semua bagian</option>' + BAG.map(function (b, i) { return '<option value="' + i + '"' + (jState.bag === i ? " selected" : "") + ">" + b + "</option>"; }).join("") + "</select></div>" +
      '<div><label class="flabel" for="jpaket">Paket</label><select id="jpaket"><option value="-1">Semua paket</option>' + PAKETS.map(function (p, i) { return '<option value="' + i + '"' + (jState.paket === i ? " selected" : "") + ">" + esc(dispPaket(p)) + "</option>"; }).join("") + "</select></div>" +
      '<div><label class="flabel" for="jtopic">Topik</label><select id="jtopic"><option value="">Semua topik</option></select></div></div>' +
      '<div style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;margin-bottom:.75rem">' +
      '<button type="button" class="nav-pill' + (jState.bmOnly ? " on" : "") + '" id="jBmBtn" aria-pressed="' + jState.bmOnly + '" onclick="jState.bmOnly=!jState.bmOnly;jState.shown=30;this.classList.toggle(\'on\',jState.bmOnly);this.setAttribute(\'aria-pressed\',jState.bmOnly?\'true\':\'false\');drawJ()">Hanya Tersimpan (' + bmCount + ")</button>" +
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
  if (!tools || !el || !more) return;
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
   13. FOCUS-TUNNEL SESSION ENGINE (PRACTICE + EXAM CAT + MORPH-ISLAND HUD)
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

function hydrateSessionIsland(slotHtml, railHtml) {
  var slot = document.getElementById("islandSessionSlot");
  var rail = document.getElementById("islandProgressRail");
  if (slot) slot.innerHTML = slotHtml;
  if (rail) rail.innerHTML = railHtml;
  setFocus(true);
}

/* --- Practice Focus Tunnel --- */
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
  document.title = SES.label + " — Lolosin";
  var q = SES.items[SES.idx], total = SES.items.length, id = qid(q);
  var picked = SES.picks[id], answered = picked !== undefined;
  var st = practiceStats(), imgOnly = isImageOnlyOpts(q), bm = !!(S.bookmarks && S.bookmarks[id]);
  var pct = Math.round((st.done / Math.max(1, total)) * 100);

  /* Hydrate Floating Morph-Island Telemetry */
  var islandHtml =
    '<button type="button" class="btn ghost xs" onclick="quitSession()" aria-label="Keluar dari sesi latihan">' + CHEVL + '<span class="sess-quit-t">Keluar</span></button>' +
    '<h1 class="sess-h"><span class="sess-h-short">' + esc(SES.label.replace(/^Tryout SKD · /, "Tryout ")) + '</span><span class="sess-h-full">' + esc(SES.label) + "</span></h1>" +
    '<span class="sess-stat num" aria-label="' + st.ok + " benar, " + st.bad + ' belum tepat"><span class="status-ok">✓ ' + st.ok + '</span><span class="sess-sep" aria-hidden="true">·</span><span class="status-bad">✗ ' + st.bad + "</span></span>" +
    '<span class="sess-disp-desk">' + fsCtlHTML() + '<button type="button" id="sessThemeBtn" class="btn ghost xs" onclick="cycleTheme()" aria-label="Ganti tema baca" title="Ganti tema">' + (THEME_META[THEME] || THEME_META.terang).ico + "</button></span>" +
    '<button type="button" class="btn ghost xs sess-disp-mob" onclick="openDisplaySettings()" aria-label="Pengaturan tampilan dan ukuran teks">Aa</button>';
  var railHtml = '<div class="prog"><i id="examProgBar" style="width:' + pct + '%"></i></div>';
  hydrateSessionIsland(islandHtml, railHtml);
  spAmbient("focus", { route: "practice", progress: st.done / Math.max(1, total) });

  var h = '<div class="sesswrap prac-mode">' +
    '<div class="prac-wrap"><article class="qcard" data-specular><div class="qhead">' +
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
  spAttachInteractions(app);

  /* Kinetic feedback on newly selected answer */
  if (justPickedIdx != null) {
    if (isBest(q, justPickedIdx)) {
      var lt = document.querySelector('[data-popt="' + justPickedIdx + '"] .lt') || document.querySelector('[data-popt="' + justPickedIdx + '"]');
      if (lt) spBurstCorrect(lt);
    } else {
      var wrongBtn = document.querySelector('[data-popt="' + justPickedIdx + '"]');
      if (wrongBtn) spRecoilWrong(wrongBtn);
    }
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
  if (fb && fb.getBoundingClientRect().bottom > window.innerHeight - 64) {
    fb.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "nearest" });
  }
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
    '<dl class="telemetry-strip is-boxed" style="margin-top:1rem" aria-label="Ringkasan hasil sesi">' +
    '<div class="tele-cell"><dt>Akurasi</dt><dd class="num"><span data-countup="' + acc + '">0</span>%</dd><span class="xs-txt muted">' + bestN + " tepat dari " + answered + " soal</span></div>" +
    '<div class="tele-cell"><dt>Rata-rata waktu</dt><dd class="num"><span data-countup="' + avg + '">0</span><span class="tele-sub"> dtk</span></dd><span class="xs-txt muted">Target: TWK 50 · TIU 80 · TKP 45</span></div>' +
    '<div class="tele-cell"><dt>Antrean Review</dt><dd class="num">' + allReviewIds().length + '<span class="tele-sub"> soal</span></dd><span class="xs-txt muted">' + dueReview().length + " jatuh tempo · " + upcomingReview().length + " mendatang</span></div>" +
    "</dl>" +
    '<section class="card" data-specular style="margin-top:.95rem"><h2 class="ct" style="margin-bottom:.5rem">Ringkasan per Bagian</h2>' +
    Object.keys(perBag).map(function (b) { return '<div class="trow"><span>' + bagChip(BAG.indexOf(b)) + '</span><span class="num"><b>' + perBag[b].b + "</b> / " + perBag[b].n + " tepat</span></div>"; }).join("") + "</section>" +
    '<div class="sess-nav"><button type="button" class="btn ghost" onclick="go(\'home\')">Ke Beranda</button><span class="sp"></span><button type="button" class="btn brand" onclick="openBahas(' + sess.id + ')">Lihat Pembahasan</button></div></div>';

  clearSessionSave(); SES = null; setFocus(false); setNav(false); document.title = "Hasil Sesi — Lolosin";
  spAmbient(acc >= 80 && answered > 0 ? "celebrate" : "idle", { route: "result" });
  app.innerHTML = h; window.scrollTo(0, 0);
  spAttachInteractions(app);
  document.querySelectorAll("[data-countup]").forEach(function (el) { spCountUp(el, 0, +el.getAttribute("data-countup"), 540); });
}

/* --- Exam Focus Tunnel (Tes Kesiapan & Try Out CAT) --- */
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
function examAmbientMode(left) {
  if (left <= 300) return "danger";
  if (left <= 600) return "warn";
  return "exam";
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
  spAmbient(examAmbientMode(left), { route: "exam", progress: Object.keys(SES.picks).length / Math.max(1, SES.items.length) });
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
  document.title = SES.label + " — Lolosin";
  var q = SES.items[SES.idx], total = SES.items.length, id = qid(q);
  var doneN = Object.keys(SES.picks).length, flagged = !!SES.flags[id], imgOnly = isImageOnlyOpts(q);
  var struckMap = (SES.struck && SES.struck[id]) || {}, left = SES.left || SES.dur;

  /* Hydrate Floating Morph-Island Exam Telemetry + Razor Rail */
  var islandHtml =
    '<button type="button" class="btn ghost xs" onclick="quitExam()" aria-label="Keluar dari ujian">' + CHEVL + '<span class="sess-quit-t">Keluar</span></button>' +
    '<h1 class="sess-h"><span class="sess-h-short">' + esc(SES.label.replace(/^Tryout SKD · /, "Tryout ")) + '</span><span class="sess-h-full">' + esc(SES.label) + "</span></h1>" +
    '<span class="sess-disp-desk">' + fsCtlHTML() + '<button type="button" id="sessThemeBtn" class="btn ghost xs" onclick="cycleTheme()" aria-label="Ganti tema baca" title="Ganti tema">' + (THEME_META[THEME] || THEME_META.terang).ico + "</button></span>" +
    '<button type="button" class="btn ghost xs sess-disp-mob" onclick="openDisplaySettings()" aria-label="Pengaturan tampilan dan ukuran teks">Aa</button>' +
    '<span class="timer num' + (left <= 300 ? " low" : left <= 600 ? " is-warning" : "") + '" id="timerEl" aria-label="Sisa waktu">' + fmtTime(left) + "</span>" +
    '<button type="button" class="btn amber xs" onclick="confirmFinishExam()">Kumpul</button>';
  var railHtml = total === 110
    ? '<div class="tickgrid" id="tickGrid">' + tickGridHTML() + "</div>"
    : '<div class="prog"><i id="examProgBar" style="width:' + Math.round((doneN / Math.max(1, total)) * 100) + '%"></i></div>';

  hydrateSessionIsland(islandHtml, railHtml);
  spAmbient(examAmbientMode(left), { route: "exam", progress: doneN / Math.max(1, total) });

  var h = '<div class="sesswrap exam-mode"><div class="exam-layout"><div class="exam-main"><article class="qcard" data-specular><div class="qhead">' +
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
  h += "</div></article>" +
    '<p class="kbd-hint">Pintasan keyboard: <kbd>A</kbd>–<kbd>E</kbd> pilih · <kbd>R</kbd>/<kbd>F</kbd> tandai ragu · <kbd>←</kbd> <kbd>→</kbd> pindah soal · <kbd>N</kbd> daftar soal</p></div>' +
    '<aside class="exam-side" aria-label="Navigator soal CAT"><div class="nav-panel" data-specular><div class="pg-head" style="margin-bottom:.2rem"><h2 class="ct">Navigator Soal</h2><span class="num xs-txt muted" id="sideDoneLbl">' + doneN + "/" + total + '</span></div><div id="examSideInner">' + buildExamNavHTML(false) + "</div></div></aside></div>" +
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
  spAttachInteractions(app);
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
  spAmbient(examAmbientMode(SES.left || SES.dur), { route: "exam", progress: doneN / Math.max(1, total) });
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

  spAmbient(allPass ? "celebrate" : "idle", { route: "result" });

  var h = '<div class="view-enter"><h1>Hasil ' + esc(sess.label) + "</h1>" +
    '<section class="card result-hero" data-specular style="margin:.9rem 0"><div class="pg-head"><span class="muted small">' + (isDiag ? "Proyeksi Skor SKD (dari 30 soal)" : "Skor Total Simulasi SKD") + '</span><span class="chip ' + (allPass ? "ok" : "amber") + '">' + (allPass ? "Memenuhi Ambang Batas" : "Perlu Penguatan") + "</span></div>" +
    '<div class="pg-big num" style="font-size:clamp(2.1rem,1.6rem + 2vw,2.9rem);margin:.25rem 0"><span data-countup="' + evalTotal + '">0</span><span class="pg-sub"> / 550</span></div>' +
    (isDiag ? '<p class="small muted">Skor mentah: <b class="num">' + rawTotal + "/150</b> (TWK " + sess.scores.TWK + "/50 · TIU " + sess.scores.TIU + "/50 · TKP " + sess.scores.TKP + "/50).</p>" : "") +
    '<p class="small">' + (allPass ? "Ketiga bagian melewati passing grade resmi SKD. Pertahankan ritme latihanmu." : "Fokuskan drilling pada bagian yang masih di bawah ambang batas di bawah ini.") + "</p></section>" +
    '<div class="pg-deck">';
  BAG.forEach(function (b, idx) {
    var s = evalScores[b], pass = s >= PG[b], kurang = pass ? 0 : Math.ceil((PG[b] - s) / 5);
    h += '<section class="pg-card" data-specular><div class="pg-top"><div class="pg-title-group">' + bagChip(idx) + '<span class="pg-full">' + BAG_FULL[idx] + '</span></div><span class="chip ' + (pass ? "ok" : "bad") + ' sm">' + (pass ? "Lolos PG" : "Di bawah PG") + "</span></div>" +
      '<div class="pg-big num"><span data-countup="' + s + '">0</span><span class="pg-sub"> / PG ' + PG[b] + "</span></div>" +
      rulerHTML(Math.min(100, Math.round((s / MAXS[b]) * 100)), Math.round((PG[b] / MAXS[b]) * 100), pass ? b.toLowerCase() : "warn", "PG " + PG[b]) +
      '<p class="xs-txt muted" style="margin:0">' + (pass ? "Unggul +" + (s - PG[b]) + " poin dari ambang batas." : "Kurang sekitar " + kurang + " soal benar lagi.") + "</p></section>";
  });
  h += "</div>";
  if (sc) {
    var rows = Object.keys(sc.perTopic).map(function (k) { var p = k.split("|"); return { bag: p[0], topic: p[1], n: sc.perTopic[k].n, b: sc.perTopic[k].b }; }).sort(function (a, b) { return a.b / a.n - b.b / b.n; });
    h += '<section class="card" data-specular style="margin-top:1rem"><h2 class="ct">Analisis per Topik</h2><p class="muted xs-txt">Diurutkan dari akurasi terendah.</p>' +
      rows.map(function (r) {
        var pct = Math.round((r.b / r.n) * 100);
        return '<div class="trow"><div style="flex:1;min-inline-size:0"><div class="kv">' + bagChip(BAG.indexOf(r.bag)) + "<b>" + esc(r.topic) + '</b><span class="num xs-txt muted">' + r.b + "/" + r.n + " · " + pct + '%</span></div><div class="bar' + (pct < 80 ? " warn" : "") + '" style="max-width:16rem"><i style="width:' + pct + '%"></i><span class="tick" style="left:80%"></span></div></div><button type="button" class="btn soft xs" onclick="startDrilling(' + BAG.indexOf(r.bag) + ",'" + jsArg(r.topic) + '\',10)">Drilling</button></div>';
      }).join("") + "</section>";
  }
  h += '<div class="sess-nav"><button type="button" class="btn ghost" onclick="go(\'home\')">Ke Beranda</button><span class="sp"></span><button type="button" class="btn brand" onclick="openBahas(' + sess.id + ')">Buka Pembahasan Lengkap</button></div></div>';
  app.innerHTML = h; window.scrollTo(0, 0);
  spAttachInteractions(app);
  document.querySelectorAll("[data-countup]").forEach(function (el) { spCountUp(el, 0, +el.getAttribute("data-countup"), 580); });
}

/* Session Keyboard Shortcuts (A-E, 1-5, R/F, N, Arrows, Enter) */
document.addEventListener("keydown", function (e) {
  if (!SES || (sheetDlg && sheetDlg.open) || (lightboxDlg && lightboxDlg.open) || isCmdLensOpen()) return;
  var tag = (e.target && e.target.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;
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
  if ((k === "f" || k === "r") && SES.kind === "exam") { e.preventDefault(); toggleFlag(); return; }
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
   14. TRY OUT CAT DECK (ARCHITECTURAL SIMULATION PLATES)
   ========================================================================== */
function renderTryoutList() {
  var doneCount = 0, nextRecPi = -1;
  tryoutPakets.forEach(function (pi) {
    if (S.hist.some(function (h) { return h.mode === "tryout" && h.paket === pi; })) doneCount++;
    else if (nextRecPi < 0) nextRecPi = pi;
  });

  var h = '<div class="view-enter"><div class="pg-head"><h1>Try Out CAT</h1><span class="chip num">' + doneCount + "/" + tryoutPakets.length + " paket selesai</span></div>" +
    '<div class="cat-spec-strip" data-specular>' +
    '<div class="cat-spec-pills">' +
    '<span class="cat-spec-item num"><b>110</b> Soal</span>' +
    '<span class="cat-spec-item num"><b>100</b> Menit</span>' +
    '<span class="cat-spec-item num">TWK PG <b>65</b></span>' +
    '<span class="cat-spec-item num">TIU PG <b>80</b></span>' +
    '<span class="cat-spec-item num">TKP PG <b>166</b></span>' +
    "</div>" +
    tryoutSegmentsHTML(doneCount) +
    "</div>" +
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

    var miniBars = "";
    if (sc) {
      miniBars = '<div class="to-pg-bars">' + BAG.map(function (b) {
        var val = sc[b], ok = val >= PG[b], pct = Math.min(100, Math.round((val / MAXS[b]) * 100));
        return '<div class="to-pg-mini"><span class="to-pg-lbl">' + b + ' <b class="num">' + val + '</b></span><span class="bar ' + (ok ? b.toLowerCase() : "warn") + '"><i style="width:' + pct + '%"></i></span></div>';
      }).join("") + "</div>";
    }

    h += '<section class="to-plate' + (isRec ? " is-next" : "") + '" data-specular>' +
      '<div class="to-top"><div><h2 class="ct">' + esc(dispPaket(PAKETS[pi].replace(/^TRYOUT — /, ""))) + "</h2>" +
      (!sc ? '<div class="muted xs-txt" style="margin-top:3px">110 soal · 100 menit · 30 TWK · 35 TIU · 45 TKP</div>' : "") +
      "</div>" + badge + "</div>" +
      miniBars +
      (tot != null ? '<div class="kv"><span class="chip ' + (pass ? "ok" : "amber") + ' sm num">Skor ' + tot + "/550</span>" + (best && best > tot ? '<span class="chip sm num">Terbaik ' + best + "</span>" : "") + "</div>" : "") +
      '<div class="to-acts"><button type="button" class="btn ' + (isRec ? "brand" : (done ? "soft" : "ghost")) + ' sm" onclick="startTryout(' + pi + ')">' + (done ? "Ulangi Paket" : "Mulai Try Out") + "</button>" +
      (done ? '<button type="button" class="btn ghost sm" onclick="openBahas(' + last.id + ')">Pembahasan</button>' : "") + "</div></section>";
  });
  h += "</div></div>";
  app.innerHTML = h;
  spAttachInteractions(app);
}
function startTryout(pi) {
  withBank(function () {
    var items = QS.filter(function (q) { return q[0] === pi; }).sort(function (a, b) { return a[3] - b[3]; });
    ROUTE = "tryout"; setNav(false);
    startExam({ mode: "tryout", label: dispPaket(PAKETS[pi].replace(/^TRYOUT — /, "")), items: items, dur: 100 * 60, paket: pi });
  }, false);
}
function startTryoutByNum(num) {
  withBank(function () {
    var pi = tryoutPakets[num - 1];
    if (pi == null) { go("tryout"); return; }
    startTryout(pi);
  }, false);
}

/* ==========================================================================
   15. PEMBAHASAN (RIWAYAT SESI + ARSIP PER TOPIK + DETAIL REVIEW)
   ========================================================================== */
var bahasBrowse = { bag: 0, topic: "", shown: 20, q: "" }, bbDebounce = null;
function renderBahasList() {
  var h = '<div class="view-enter"><h1>Pembahasan</h1>';
  if (S.hist.length) {
    h += '<div class="sec-head" style="margin-top:1rem"><h2>Riwayat Sesi</h2></div><section class="card" data-specular>';
    S.hist.slice(0, 6).forEach(function (s) {
      var n = s.items.length, b = s.items.filter(function (it) { return QS[it.q] && isBest(QS[it.q], it.pick); }).length;
      h += '<div class="trow"><div><b>' + esc(s.label) + '</b><div class="muted xs-txt">' + b + "/" + n + " tepat" + (s.scores ? ' · <b class="num">' + (s.scores.TWK + s.scores.TIU + s.scores.TKP) + " pt</b>" : "") + '</div></div><button type="button" class="btn soft xs" onclick="openBahas(' + s.id + ')">Buka</button></div>';
    });
    h += "</section>";
  }
  h += '<div class="sec-head"><h2>Arsip per Topik</h2><div class="seg" data-spring-seg role="group" aria-label="Pilih bagian"><span class="seg-pill" aria-hidden="true"></span>' +
    BAG.map(function (b, i) { return '<button type="button" class="' + (bahasBrowse.bag === i ? "on" : "") + '" aria-pressed="' + (bahasBrowse.bag === i) + '" onclick="bahasBrowse.bag=' + i + ";bahasBrowse.topic='';bahasBrowse.shown=20;renderBahasList()\">" + b + "</button>"; }).join("") +
    '</div></div><div class="grid c2" style="margin-bottom:.75rem">' +
    '<div><label class="flabel" for="bbSearch">Cari soal</label><input type="search" id="bbSearch" placeholder="Kata kunci…" value="' + esc(bahasBrowse.q) + '"></div>' +
    '<div><label class="flabel" for="bbTopic">Topik</label><select id="bbTopic"></select></div></div>' +
    '<div id="bbTools"></div><div id="bbList" class="grid"></div><div id="bbMore" style="margin-top:1rem"></div></div>';
  app.innerHTML = h;
  spHydrateSegPills(false);
  spAttachInteractions(app);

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
    bahasFilter = "semua"; ROUTE = "bahas"; setFocus(false); setNav(false); renderBahasDetail();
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
  spHydrateSegPills(false);
  window.scrollTo(0, 0);
}

/* ==========================================================================
   16. STATISTIK (WITH STICKY INSPECTOR) & PENGATURAN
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
    h += '<section class="card" data-specular style="margin-top:.85rem"><div class="trow stack-sm"><div><b>Belum ada riwayat latihan</b><div class="muted xs-txt" style="margin-top:2px">Mulai Tes Kesiapan untuk memetakan skor awal dan topik terlemah.</div></div><button type="button" class="btn brand sm" onclick="startKesiapan()">Mulai Tes Kesiapan</button></div></section>';
  } else {
    h += '<dl class="telemetry-strip is-boxed" style="margin-top:.9rem" aria-label="Ringkasan statistik">' +
      '<div class="tele-cell"><dt>Soal Terlatih</dt><dd class="num">' + fmtNum(totalAns) + '<span class="tele-sub"> /' + fmtNum(BANK_META.total) + "</span></dd></div>" +
      '<div class="tele-cell"><dt>Akurasi Keseluruhan</dt><dd class="num">' + (attempts ? Math.round((bestN / attempts) * 100) + "%" : "—") + "</dd></div>" +
      '<div class="tele-cell' + (due.length ? " is-warn" : "") + '"><dt>Streak · Antrean Review</dt><dd class="num">' + streakDays() + ' hr <span class="tele-sub">· ' + due.length + (upc.length ? "+" + upc.length : "") + "</span></dd></div>" +
      "</dl>";

    if (examHist.length) {
      h += '<section class="card" data-specular style="margin-top:.95rem"><h2 class="ct" style="margin-bottom:.45rem">Riwayat Skor Simulasi</h2>' +
        examHist.slice(0, 6).map(function (s) {
          var tot = s.scores.TWK + s.scores.TIU + s.scores.TKP;
          return '<div class="trow"><b>' + esc(s.label) + '</b><span class="num xs-txt">TWK <b>' + s.scores.TWK + "</b> · TIU <b>" + s.scores.TIU + "</b> · TKP <b>" + s.scores.TKP + "</b> · <b>" + tot + "</b></span></div>";
        }).join("") + "</section>";
    }

    if (topicEntries.length) {
      var listHtml = '<div class="grid" style="gap:.5rem">' + topicEntries.map(function (t) {
        var acc = Math.round((t.st.best / Math.max(1, t.st.n)) * 100);
        var isSel = selTopic && selTopic.key === t.key;
        return '<button type="button" class="mast-item' + (isSel ? " sel" : "") + '" aria-pressed="' + isSel + '" onclick="selectStatsTopic(\'' + jsArg(t.key) + '\')">' +
          '<div class="pg-head" style="margin:0"><div class="kv">' + bagChip(t.bag) + "<b>" + esc(t.topic) + '</b></div><span class="num xs-txt">' + (t.m !== null ? "<b>" + t.m + "</b>/100" : t.st.n + "/3 · " + acc + "%") + "</span></div>" +
          '<div class="bar' + (t.m !== null && t.m < 80 ? " warn" : "") + '" style="margin:.15rem 0 0"><i style="width:' + (t.m !== null ? t.m : acc) + '%"></i><span class="tick" style="left:80%"></span></div></button>';
      }).join("") + "</div>";

      var inspHtml = "";
      if (selTopic) {
        var sAcc = Math.round((selTopic.st.best / Math.max(1, selTopic.st.n)) * 100);
        var sAvg = selTopic.st.secN > 0 ? Math.round(selTopic.st.sec / selTopic.st.secN) : null;
        inspHtml = '<aside class="inspector-pane" data-specular aria-label="Detail topik terpilih"><div class="pg-head"><h2>' + esc(selTopic.topic) + "</h2>" + bagChip(selTopic.bag) + "</div>" +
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
  h += '<div class="sec-head"><h2>Pengaturan</h2></div><section class="card" data-specular>' +
    '<div class="set-row"><div><b>Tampilan Optik</b><div class="muted xs-txt">Tema baca &amp; ukuran huruf soal</div></div><div class="set-acts">' + themeSegHTML() + fsCtlHTML() + "</div></div>" +
    '<div class="set-row"><div><b>Akun</b><div class="muted xs-txt" id="syncStatus">' + (signed ? esc(FB.user.email || "Tersinkron") : "Mode tamu (lokal)") + '</div></div><div class="set-acts">' + (signed ? '<button type="button" class="btn ghost xs" onclick="doSignOut()">Keluar</button>' : '<button type="button" class="btn brand xs" onclick="openAccount()">Masuk</button>') + "</div></div>" +
    '<div class="set-row"><div><b>Cadangan Data</b><div class="muted xs-txt">Ekspor atau impor file JSON</div></div><div class="set-acts"><button type="button" class="btn ghost xs" onclick="exportProgress()">Ekspor</button><button type="button" class="btn ghost xs" onclick="document.getElementById(\'impFile\').click()">Impor</button><input type="file" id="impFile" accept="application/json,.json" style="display:none" onchange="importProgressFile(this)"></div></div>' +
    '<div class="set-row"><div><b>Notifikasi Review</b><div class="muted xs-txt">' + (notifOn ? "Aktif" : "Nonaktif") + '</div></div><div class="set-acts">' + (notifOn ? '<button type="button" class="btn ghost xs" onclick="disableNotif()">Matikan</button>' : '<button type="button" class="btn soft xs" onclick="enableNotif()">Aktifkan</button>') + "</div></div>" +
    '<div class="set-row"><div><b>Reset Progres</b><div class="muted xs-txt">Hapus riwayat lokal di perangkat ini</div></div><div class="set-acts"><button type="button" class="btn danger-ghost xs" onclick="confirmReset()">Reset</button></div></div>' +
    "</section></div>";
  app.innerHTML = h;
  syncThemeUI();
  spAttachInteractions(app);
}
function confirmReset() {
  openSheet("Reset progres?", '<p class="muted small">Semua riwayat, streak, dan antrean review di perangkat ini akan dihapus permanen.</p><div class="grid" style="margin-top:.9rem"><button type="button" class="btn ghost block" onclick="closeSheet()" autofocus>Batal</button><button type="button" class="btn danger block" onclick="doReset()">Ya, reset progres</button></div>');
}
function doReset() { S = freshState(); save(); clearAllSessions(); closeSheet(); go("home"); toast("Progres direset."); }

/* ==========================================================================
   17. FIREBASE SYNC (OPSIONAL, LAZY ON DEMAND)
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
   18. INIT (INSTANT ZERO-SPINNER FIRST PAINT + SPATIAL FIELD BOOT)
   ========================================================================== */
function init() {
  loadState();

  /* Boot Spatial Optical Horizon & Command Lens */
  if (hasSp("initField")) {
    try { sp().initField(document.getElementById("opticalField")); } catch (e) {}
  }
  if (hasSp("bindCommandLens")) {
    try {
      sp().bindCommandLens(cmdLensDlg, {
        onOpen: onCmdLensOpen,
        onQuery: onCmdLensQuery,
        onSelect: onCmdLensSelect
      });
    } catch (e) { bindCommandLensFallback(); }
  } else {
    bindCommandLensFallback();
  }

  syncThemeUI();
  setFocus(false);
  setNav(true);
  spAmbient("idle", { route: "home" });
  renderHome();
  requestAnimationFrame(function () { syncNavPills(true); });
  maybeNotify(false);

  try {
    if (localStorage.getItem("lolosin.fbhint") === "1" || sessionStorage.getItem("lolosin.gredir") === "1") initFirebase();
  } catch (e) {}
}
init();
