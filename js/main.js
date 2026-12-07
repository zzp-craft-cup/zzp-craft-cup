/* 절크컵 — main: routing, render, events, polling. */
"use strict";

var app = document.getElementById("app");
var drawerEl = document.getElementById("drawer");
var scrimEl = document.getElementById("scrim");

/* ---------------- toast ---------------- */
var toastTimer = null;
function toast(msg, action) {
  var el = document.getElementById("toast");
  el.innerHTML = "<span>" + esc(msg) + "</span>" + (action ? '<button type="button">' + esc(action.label) + "</button>" : "");
  if (action) el.querySelector("button").onclick = function () { el.classList.remove("on"); action.run(); };
  el.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove("on"); }, action ? 6000 : 2600);
}
function toastUndo(msg) { toast(msg, { label: "되돌리기", run: undoLast }); }
function setSaveState(s) {
  var p = document.getElementById("savepill");
  if (!p) return;
  p.className = "admin-pill" + (s === "saving" ? " saving" : s === "error" ? " error" : "");
  p.lastChild.textContent = s === "saving" ? "저장 중" : s === "error" ? "저장 실패" : "관리자";
}

/* ---------------- routing ---------------- */
function parseRoute() {
  var parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  var sid = LIVE_SEASON;
  if (parts[0] && SEASONS[parts[0]]) sid = parts.shift();
  var page = parts[0] || "home";
  if (page === "admin") { sid = LIVE_SEASON; ui.adminTab = parts[1] || "todo"; }
  return { sid: sid, page: page };
}
async function route() {
  var rt = parseRoute();
  var seasonChanged = rt.sid !== S.id;
  if (seasonChanged) { setSeason(rt.sid); ui.round = null; ui.statRound = "all"; }
  var p = PAGES.filter(function (x) { return x.id === rt.page; })[0];
  if (rt.page !== "admin" && (!p || !pageOn(p))) { location.replace(href("home")); return; }
  if (ui.page !== rt.page) { ui.round = ui.nextRound != null ? ui.nextRound : null; ui.schedCenter = true; window.scrollTo(0, 0); }
  ui.nextRound = null;
  ui.page = rt.page;
  closeDrawer(true);
  if (seasonCache[S.id]) { state = seasonCache[S.id]; loaded = true; render(); }
  else {
    loaded = false; render();
    var st = await fetchSeasonState(S.id);
    if (rt.sid !== S.id) return; // user moved on
    state = st || normalizeState({});
    loaded = true; render();
  }
}

/* ---------------- render ---------------- */
function pageHtml() {
  if (!loaded) return '<div class="empty" style="padding:80px 0">불러오는 중…</div>';
  switch (ui.page) {
    case "bracket": return viewBracket(state);
    case "schedule": return viewSchedule(state);
    case "stats": return viewStats(state);
    case "teams": return viewTeams(state);
    case "info": return viewInfo(state);
    case "rules": return viewRules(state);
    case "admin": return viewAdmin(state);
    default: return viewHome(state);
  }
}
var SEARCH_IDS = ["teamq", "bkq", "statq", "ruleq"];
// Replace everything in `root` with `html`, but leave the focused search box itself in place.
// Swapping the box out while Korean (IME) input is mid-syllable splits it into loose letters
// (ㅁㅓㄹㅅ…), so only its surroundings are replaced. Returns false if the new page has a
// different shape around the box (then the caller does a plain replace).
function patchAround(root, html, keepEl) {
  var tpl = document.createElement("template");
  tpl.innerHTML = html;
  var path = [];
  for (var n = keepEl; n && n !== root; n = n.parentNode) path.unshift(n);
  if (!path.length || path[0].parentNode !== root || !keepEl.id) return false;
  var kids = function (p) { return Array.prototype.slice.call(p.childNodes); };
  // at each level, the new node standing where the old one is: the child that is or holds the box
  var oldP = root, newP = tpl.content, plan = [];
  for (var i = 0; i < path.length; i++) {
    var twin = kids(newP).filter(function (c) { return c.nodeType === 1 && (c.id === keepEl.id || c.querySelector("#" + keepEl.id)); })[0];
    if (!twin || twin.nodeName !== path[i].nodeName) return false;
    plan.push([oldP, newP, path[i], twin]);
    oldP = path[i]; newP = twin;
  }
  plan.forEach(function (s) {
    var parent = s[0], keepChild = s[2], twin = s[3], before = true;
    kids(parent).forEach(function (k) { if (k !== keepChild) parent.removeChild(k); });
    kids(s[1]).forEach(function (k) {
      if (k === twin) { before = false; return; }
      if (before) parent.insertBefore(k, keepChild); else parent.appendChild(k);
    });
    if (keepChild === keepEl) return; // the box keeps its own value and state
    Array.prototype.slice.call(keepChild.attributes).forEach(function (a) { if (!twin.hasAttribute(a.name)) keepChild.removeAttribute(a.name); });
    Array.prototype.slice.call(twin.attributes).forEach(function (a) { if (keepChild.getAttribute(a.name) !== a.value) keepChild.setAttribute(a.name, a.value); });
  });
  return true;
}
function render() {
  var focusId = document.activeElement && document.activeElement.id, caret = null, keep = SEARCH_IDS.indexOf(focusId) >= 0;
  if (keep) caret = document.activeElement.selectionStart;
  var html = headerHtml() + '<main class="wrap">' + pageHtml() + "</main>" + footerHtml();
  if (!(keep && patchAround(app, html, document.activeElement))) {
    app.innerHTML = html;
    if (keep) { var q = document.getElementById(focusId); if (q) { q.focus(); if (caret != null) q.setSelectionRange(caret, caret); } }
  }
  afterRender();
  renderDrawer();
  document.title = "절크컵 " + S.label + " · ZZP CRAFT CUP";
}
function renderDrawer() {
  if (!ui.sel || !loaded) { drawerEl.classList.remove("on"); scrimEl.classList.remove("on"); return; }
  var keep = drawerEl.scrollTop;
  drawerEl.innerHTML = ui.sel.type === "match" ? drawerMatch(state, ui.sel.key) : drawerTeam(state, ui.sel.id);
  drawerEl.scrollTop = keep;
  drawerEl.classList.add("on"); scrimEl.classList.add("on");
  if (ui.sel.type === "match" && !ui.dirty && !ui.focused) {
    var sa = document.getElementById("ed-sa"), m0 = getMatchByKey(ui.sel.key);
    if (sa && !m0.winner) { ui.focused = true; sa.focus({ preventScroll: true }); }
  }
}
function openDrawer(sel) {
  var same = ui.sel && ui.sel.type === sel.type && ui.sel.key === sel.key && ui.sel.id === sel.id;
  ui.sel = sel; ui.dirty = false; ui.edPick = null; ui.focused = false;
  if (sel.type === "match") {
    var p = sel.key.split("-"), m = getMatch(+p[0], +p[1], state);
    ui.gameIdx = m.isFinal && m.games && m.games.length ? m.games.length - 1 : 0;
  }
  if (!same) drawerEl.scrollTop = 0;
  render();
}
function closeDrawer(silent) {
  if (!ui.sel) return;
  ui.sel = null; ui.dirty = false;
  if (!silent) render(); else renderDrawer();
}

/* ---------------- events ---------------- */
var ACT = {
  "open-match": function (el) { ui.slide = el.dataset.dir || ""; openDrawer({ type: "match", key: el.dataset.k }); ui.slide = ""; },
  "open-team": function (el) { openDrawer({ type: "team", id: el.dataset.id }); },
  close: function () { closeDrawer(); },
  round: function (el) { ui.round = +el.dataset.r; render(); },
  "go-round": function (el) { ui.nextRound = +el.dataset.r; location.hash = href("bracket"); },
  view: function (el) { ui.view = el.dataset.v; render(); },
  "pin-dismiss": function (el) { try { localStorage.setItem("zzp.pinx", el.dataset.id); } catch (e) {} render(); },
  "bk-pick": function (el) {
    ui.bkTeam = el.dataset.id; ui.bkQ = "";
    var path = teamPath(String(el.dataset.id), state); ui.bkFocus = path.length ? path[path.length - 1].m.key : null;
    render();
  },
  "bk-clear": function () { ui.bkTeam = null; render(); var q = document.getElementById("bkq"); if (q) q.focus(); },
  "bk-zoom": function (el) { var v = document.getElementById("bkview"); if (v && ui.bk) bkZoomAt(el.dataset.d === "in" ? 1.3 : 1 / 1.3, v.clientWidth / 2, v.clientHeight / 2); },
  "bk-fit": function () { bkFit(); },
  "sched-day": function (el) { ui.schedDay = el.dataset.d; render(); },
  "rule-jump": function (el) { var t = document.getElementById("rule-" + el.dataset.i); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); },
  "faq-edit": function (el) { editFaq(el.dataset.i != null ? +el.dataset.i : null); },
  "faq-del": function (el) { delFaq(+el.dataset.i); },
  "stat-by": function (el) { ui.statBy = el.dataset.v; render(); },
  "stat-round": function (el) { ui.statRound = el.dataset.r; render(); },
  logout: function (el, e) { e.preventDefault(); dropSession(); undoStack = []; render(); toast("로그아웃했어요"); },
  undo: function () { undoLast(); },
  // admin — drawer
  "ed-pick": function (el) { ui.edPick = el.dataset.s; ui.dirty = true; el.parentNode.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === el); }); },
  "ed-save-result": function () {
    var a = document.getElementById("ed-sa").value.trim(), b = document.getElementById("ed-sb").value.trim(), bye = document.getElementById("ed-bye").checked, ff = document.getElementById("ed-ff").checked, rp = document.getElementById("ed-rp").checked;
    var w = ui.edPick || (getMatchByKey(ui.sel.key).winner);
    if (!w) { toast("승리 팀을 선택해 주세요"); return; }
    if (bye && ff) { toast("부전승과 몰수승 중 하나만 골라 주세요"); return; }
    var score = null;
    if (!bye && !ff && (a !== "" || b !== "")) {
      if (!/^\d+$/.test(a) || !/^\d+$/.test(b)) { toast("점수는 숫자로 입력해 주세요"); return; }
      if ((+a > +b && w === "b") || (+b > +a && w === "a")) { toast("점수와 승리 팀이 맞지 않아요"); return; }
      score = a + ":" + b;
    }
    saveResult(ui.sel.key, w, score, bye, ff, rp);
  },
  "ed-clear": function () { clearResult(ui.sel.key); },
  "todo-round": function (el) { ui.todoRound = +el.dataset.r; render(); },
  "quick-win": function (el, e) { e.stopPropagation(); quickWin(el.dataset.k, el.dataset.s); },
  "final-game": function (el) { finalGame(el.dataset.s); },
  "final-undo": function () { finalUndo(); },
  "ed-game": function (el) { ui.gameIdx = +el.dataset.g; renderDrawer(); },
  "ed-save-stats": function (el) {
    var box = document.getElementById("ed-stats"), m = getMatchByKey(ui.sel.key);
    saveStats(ui.sel.key, m.isFinal, +el.dataset.g, readStats(box, "a"), readStats(box, "b"));
  },
  "ed-save-sched": function () { saveSched(ui.sel.key, document.getElementById("ed-date").value, document.getElementById("ed-time").value, (document.getElementById("ed-room") || {}).value || ""); },
  "ed-sched-clear": function () { saveSched(ui.sel.key, "", ""); },
  "ed-save-memo": function () { saveMemo(ui.sel.key, document.getElementById("ed-memo").value.trim()); },
  // admin — pages
  "save-periods": function () { savePeriods(); },
  "save-apply-close": function () { saveApplyClose(); },
  "apply-toggle": function () { applyToggle(); },
  "save-teams": function () { saveTeamsInline(); },
  "team-edit": function (el) { editTeam(el.dataset.id); },
  "draw-run": function () { runDraw(); },
  "draw-reset": function () { drawReset(); },
  "ms-draw": function (el) { msDraw(+el.dataset.r); },
  "ms-reset": function (el) { msReset(+el.dataset.r); },
  "results-reset": function () { resultsReset(); },
  "notice-edit": function (el) { editNotice(el.dataset.id || null); },
  "notice-del": function (el) { delNotice(el.dataset.id); },
  "rule-edit": function (el) { editRule(el.dataset.i != null ? +el.dataset.i : null); },
  "rule-del": function (el) { delRule(+el.dataset.i); },
  "rule-move": function (el) { moveRule(+el.dataset.i, +el.dataset.d); },
};
function getMatchByKey(key) { var p = key.split("-"); return getMatch(+p[0], +p[1], state); }

document.addEventListener("click", function (e) {
  var el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  var fn = ACT[el.dataset.act];
  if (fn) fn(el, e);
});
scrimEl.addEventListener("click", function () { closeDrawer(); });
// swipe sideways in a match popup to go to the previous or next match of the round
(function () {
  var sx = 0, sy = 0, on = false;
  drawerEl.addEventListener("touchstart", function (e) {
    on = ui.sel && ui.sel.type === "match" && !e.target.closest("input,textarea,select,.ed");
    if (on) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }
  }, { passive: true });
  drawerEl.addEventListener("touchend", function (e) {
    if (!on || !ui.sel || ui.sel.type !== "match") return;
    var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return;
    var p = ui.sel.key.split("-"), r = +p[0], i = +p[1], n = F.counts[r];
    if (n < 2) return;
    ui.slide = dx < 0 ? "l" : "r";
    openDrawer({ type: "match", key: r + "-" + ((i + (dx < 0 ? 1 : -1) + n) % n) });
    ui.slide = "";
  }, { passive: true });
})();
document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !dlgOpen && ui.sel) closeDrawer(); });
document.addEventListener("keydown", function (e) {
  if (e.key !== "Enter" || dlgOpen || e.isComposing) return;
  var t = e.target;
  if (t.id === "ed-sa" || t.id === "ed-sb") { e.preventDefault(); ACT["ed-save-result"](); return; }
  var box = t.closest && t.closest("#ed-stats");
  if (box && t.tagName === "INPUT") {
    e.preventDefault();
    var ins = [].slice.call(box.querySelectorAll(".stin input")), k = ins.indexOf(t);
    if (k >= 0 && k < ins.length - 1) { ins[k + 1].focus(); ins[k + 1].select(); }
    else { var b = box.querySelector('[data-act="ed-save-stats"]'); if (b) b.click(); }
  }
});
document.addEventListener("input", function (e) {
  var t = e.target;
  var key = { teamq: "teamQ", bkq: "bkQ", statq: "statQ", ruleq: "ruleQ" }[t.id];
  if (key) { ui[key] = t.value; render(); return; }
  if (drawerEl.contains(t) || (ui.page === "admin" && app.contains(t))) ui.dirty = true;
  if (t.id === "ed-sa" || t.id === "ed-sb") {
    var a = document.getElementById("ed-sa").value, b = document.getElementById("ed-sb").value;
    if (/^\d+$/.test(a) && /^\d+$/.test(b) && +a !== +b) {
      ui.edPick = +a > +b ? "a" : "b";
      drawerEl.querySelectorAll('[data-act="ed-pick"]').forEach(function (x) { x.classList.toggle("on", x.dataset.s === ui.edPick); });
    }
  }
  var tr = t.closest && t.closest("tr[data-tid]");
  if (tr) { tr.classList.add("dirty"); var sb = document.getElementById("saveteams"); if (sb) sb.disabled = false; }
});
document.addEventListener("change", function (e) {
  if (e.target.id === "statteam") { ui.statTeam = e.target.value; render(); return; }
  var tr = e.target.closest && e.target.closest("tr[data-tid]");
  if (tr) { tr.classList.add("dirty"); ui.dirty = true; var sb = document.getElementById("saveteams"); if (sb) sb.disabled = false; }
});
document.addEventListener("submit", async function (e) {
  if (e.target.id !== "loginf") return;
  e.preventDefault();
  var pass = document.getElementById("pass").value, err = document.getElementById("loginerr");
  if (!pass) return;
  err.textContent = "";
  var r = await adminLogin(pass);
  if (r.ok) { render(); toast("로그인했어요"); }
  else err.textContent = r.error === "wrong" ? "비밀번호가 맞지 않아요" : "서버에 연결하지 못했어요";
});
window.addEventListener("hashchange", route);

/* ---------------- polling ---------------- */
async function poll() {
  if (REHEARSAL || S.archived || !loaded || saving || dlgOpen || ui.dirty || document.hidden || animating || document.getElementById("ceremony")) return;
  var a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.id !== "teamq") return;
  var sid = S.id, st = await fetchSeasonState(sid);
  if (!st || sid !== S.id || saving || ui.dirty) return;
  var fp = JSON.stringify(st);
  if (fp === JSON.stringify(state)) return;
  // the cached public copy can lag a few seconds behind our own save
  if (lastSavedFp && Date.now() - lastSaveAt < 15000 && fp !== lastSavedFp) return;
  state = st; render();
}
setInterval(poll, POLL_MS);
document.addEventListener("visibilitychange", function () { if (!document.hidden) poll(); });

route();
// Team names on emblems are sized with the web font: draw again once it has loaded.
if (document.fonts) document.fonts.ready.then(function () { if (loaded && !dlgOpen) render(); });
