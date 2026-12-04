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
  if (ui.page !== rt.page) { ui.round = ui.nextRound != null ? ui.nextRound : null; window.scrollTo(0, 0); }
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
    case "admin": return viewAdmin(state);
    default: return viewHome(state);
  }
}
function render() {
  var focusId = document.activeElement && document.activeElement.id, caret = null;
  if (focusId === "teamq") caret = document.activeElement.selectionStart;
  app.innerHTML = headerHtml() + '<main class="wrap">' + (S.archived ? '<div class="notice-banner">' + S.label + " 기록이에요.</div>" : "") + pageHtml() + "</main>" + footerHtml();
  if (focusId === "teamq") { var q = document.getElementById("teamq"); if (q) { q.focus(); if (caret != null) q.setSelectionRange(caret, caret); } }
  renderDrawer();
  document.title = "절크컵 " + S.label + " · ZZP CRAFT CUP";
}
function renderDrawer() {
  if (!ui.sel || !loaded) { drawerEl.classList.remove("on"); scrimEl.classList.remove("on"); return; }
  var keep = drawerEl.scrollTop;
  drawerEl.innerHTML = ui.sel.type === "match" ? drawerMatch(state, ui.sel.key) : drawerTeam(state, ui.sel.id);
  drawerEl.scrollTop = keep;
  drawerEl.classList.add("on"); scrimEl.classList.add("on");
}
function openDrawer(sel) {
  var same = ui.sel && ui.sel.type === sel.type && ui.sel.key === sel.key && ui.sel.id === sel.id;
  ui.sel = sel; ui.dirty = false; ui.edPick = null;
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
  "open-match": function (el) { openDrawer({ type: "match", key: el.dataset.k }); },
  "open-team": function (el) { openDrawer({ type: "team", id: el.dataset.id }); },
  close: function () { closeDrawer(); },
  round: function (el) { ui.round = +el.dataset.r; render(); },
  "go-round": function (el) { ui.nextRound = +el.dataset.r; location.hash = href("bracket"); },
  view: function (el) { ui.view = el.dataset.v; render(); },
  "stat-by": function (el) { ui.statBy = el.dataset.v; render(); },
  "stat-round": function (el) { ui.statRound = el.dataset.r; render(); },
  logout: function (el, e) { e.preventDefault(); dropSession(); undoStack = []; render(); toast("로그아웃했어요"); },
  undo: function () { undoLast(); },
  // admin — drawer
  "ed-pick": function (el) { ui.edPick = el.dataset.s; ui.dirty = true; el.parentNode.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === el); }); },
  "ed-save-result": function () {
    var a = document.getElementById("ed-sa").value.trim(), b = document.getElementById("ed-sb").value.trim(), bye = document.getElementById("ed-bye").checked;
    var w = ui.edPick || (getMatchByKey(ui.sel.key).winner);
    if (!w) { toast("승리 팀을 선택해 주세요"); return; }
    var score = null;
    if (!bye && (a !== "" || b !== "")) {
      if (!/^\d+$/.test(a) || !/^\d+$/.test(b)) { toast("점수는 숫자로 입력해 주세요"); return; }
      if ((+a > +b && w === "b") || (+b > +a && w === "a")) { toast("점수와 승리 팀이 맞지 않아요"); return; }
      score = a + ":" + b;
    }
    saveResult(ui.sel.key, w, score, bye);
  },
  "ed-clear": function () { clearResult(ui.sel.key); },
  "final-game": function (el) { finalGame(el.dataset.s); },
  "final-undo": function () { finalUndo(); },
  "ed-game": function (el) { ui.gameIdx = +el.dataset.g; renderDrawer(); },
  "ed-save-stats": function (el) {
    var box = document.getElementById("ed-stats"), m = getMatchByKey(ui.sel.key);
    saveStats(ui.sel.key, m.isFinal, +el.dataset.g, readStats(box, "a"), readStats(box, "b"));
  },
  "ed-save-sched": function () { saveSched(ui.sel.key, document.getElementById("ed-date").value, document.getElementById("ed-time").value); },
  "ed-sched-clear": function () { saveSched(ui.sel.key, "", ""); },
  "ed-save-memo": function () { saveMemo(ui.sel.key, document.getElementById("ed-memo").value.trim()); },
  // admin — pages
  "save-periods": function () { savePeriods(); },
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
document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !dlgOpen && ui.sel) closeDrawer(); });
document.addEventListener("input", function (e) {
  var t = e.target;
  if (t.id === "teamq") { ui.teamQ = t.value; render(); return; }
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
  if (S.archived || !loaded || saving || dlgOpen || ui.dirty || document.hidden || animating || document.getElementById("ceremony")) return;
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
