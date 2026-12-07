/* 절크컵 — admin: dialogs, match editor, admin page, mutations, draw. */
"use strict";

/* ---------------- dialog ---------------- */
var dlgOpen = false;
// Resolves with the dialog root (to read fields) on OK, null on cancel.
function dialog(o) {
  return new Promise(function (resolve) {
    var el = document.createElement("div");
    el.className = "dlg";
    el.innerHTML = '<div class="dlg-b' + (o.wide ? " wide" : "") + '" role="dialog" aria-modal="true">'
      + "<h3>" + esc(o.title) + "</h3>" + (o.text ? "<p>" + esc(o.text) + "</p>" : "")
      + (o.fields ? '<div class="fields">' + o.fields + "</div>" : "")
      + '<div class="dlg-act">' + (o.cancel === false ? "" : '<button class="btn ghost" data-d="no">' + esc(o.cancel || "취소") + "</button>")
      + '<button class="btn ' + (o.danger ? "danger" : "pri") + '" data-d="ok">' + esc(o.ok || "확인") + "</button></div></div>";
    document.body.appendChild(el);
    dlgOpen = true;
    var first = el.querySelector("input,textarea,select");
    (first || el.querySelector('[data-d="ok"]')).focus();
    function done(v) { dlgOpen = false; el.remove(); document.removeEventListener("keydown", onKey, true); resolve(v); }
    function onKey(e) {
      if (e.key === "Escape") { e.stopPropagation(); done(null); }
      if (e.key === "Enter" && e.target.tagName === "INPUT" && e.target.type !== "checkbox") { e.preventDefault(); tryOk(); }
    }
    function tryOk() {
      if (o.validate) { var err = o.validate(el); if (err) { toast(err); return; } }
      done(el);
    }
    el.addEventListener("click", function (e) {
      if (e.target === el) return done(null);
      var b = e.target.closest("[data-d]");
      if (!b) return;
      if (b.dataset.d === "ok") tryOk(); else done(null);
    });
    document.addEventListener("keydown", onKey, true);
  });
}
function confirmDlg(title, text, ok, danger) {
  return dialog({ title: title, text: text, ok: ok, danger: danger }).then(function (r) { return !!r; });
}
function val(root, id) { var e = root.querySelector("#" + id); return e ? (e.type === "checkbox" ? e.checked : e.value.trim()) : ""; }

/* ---------------- mutations ---------------- */
function clearDownstream(ns, r, i) {
  var nr = r + 1, ni = Math.floor(i / 2);
  while (nr <= F.finalRound) { delete ns.results[nr + "-" + ni]; ni = Math.floor(ni / 2); nr++; }
}
function changesDownstream(st, r, i) {
  var nr = r + 1, ni = Math.floor(i / 2), n = 0;
  while (nr <= F.finalRound) { if (st.results[nr + "-" + ni]) n++; ni = Math.floor(ni / 2); nr++; }
  return n;
}
async function saveResult(key, w, score, bye, forfeit, replay) {
  var p = key.split("-"), r = +p[0], i = +p[1];
  var prev = recOf(state, key);
  if (prev && prev.w && prev.w !== w && changesDownstream(state, r, i)) {
    if (!(await confirmDlg("승리 팀 변경", "다음 라운드에 이미 입력된 결과가 있어요.\n바꾸면 이어지는 경기 결과가 지워져요.", "바꾸기", true))) return;
  }
  var r1 = await save(function (ns) {
    var rec = recOf(ns, key) || {};
    var changed = rec.w !== w;
    rec.w = w; rec.bye = !!bye; rec.score = bye || forfeit ? null : score || null;
    if (forfeit) rec.forfeit = true; else delete rec.forfeit;
    if (replay) rec.replay = true; else delete rec.replay;
    if (bye || forfeit) { delete rec.stats; delete rec.statsSaved; }
    ns.results[key] = rec;
    if (changed) clearDownstream(ns, r, i);
    return ns;
  }, "결과");
  if (r1.status === "ok") { ui.dirty = false; toastUndo("결과를 저장했어요"); }
}
async function clearResult(key) {
  var p = key.split("-"), r = +p[0], i = +p[1];
  var n = changesDownstream(state, r, i);
  if (!(await confirmDlg("결과 지우기", n ? "이어지는 라운드 결과도 함께 지워져요." : "이 경기의 결과와 기록을 지울까요?", "지우기", true))) return;
  var r1 = await save(function (ns) { delete ns.results[key]; clearDownstream(ns, r, i); return ns; }, "결과 지우기");
  if (r1.status === "ok") { ui.dirty = false; toastUndo("결과를 지웠어요"); }
}
async function finalGame(slot) {
  var r1 = await save(function (ns) {
    var rec = recOf(ns, F.finalKey) || { games: [], w: null };
    if (rec.w) return null;
    var games = (rec.games || []).concat([slot]);
    var a = games.filter(function (g) { return g === "a"; }).length, b = games.length - a;
    rec.w = a >= 2 ? "a" : b >= 2 ? "b" : null;
    rec.games = games; rec.score = null;
    ns.results[F.finalKey] = rec;
    return ns;
  }, "결승 게임");
  if (r1.status === "ok") { ui.gameIdx = Math.max(0, (recOf(state, F.finalKey).games || []).length - 1); toastUndo("게임 결과를 저장했어요"); }
}
async function finalUndo() {
  if (!(await confirmDlg("마지막 게임 취소", "마지막으로 입력한 결승 게임을 지울까요?", "지우기", true))) return;
  await save(function (ns) {
    var rec = recOf(ns, F.finalKey);
    if (!rec || !rec.games || !rec.games.length) return null;
    rec.games = rec.games.slice(0, -1);
    if (rec.gameStats) rec.gameStats = rec.gameStats.slice(0, rec.games.length);
    rec.w = null;
    if (!rec.games.length && !(rec.gameStats || []).length) delete ns.results[F.finalKey]; else ns.results[F.finalKey] = rec;
    return ns;
  }, "결승 취소");
  ui.gameIdx = 0;
}
async function saveStats(key, isFinal, gameIdx, a, b) {
  var r1 = await save(function (ns) {
    var rec = recOf(ns, key) || { w: null, score: null };
    if (isFinal) {
      var gs = (rec.gameStats || []).slice();
      gs[gameIdx] = { a: a, b: b };
      rec.gameStats = gs;
    } else rec.stats = { a: a, b: b };
    rec.statsSaved = true;
    ns.results[key] = rec;
    return ns;
  }, "기록");
  if (r1.status === "ok") { ui.dirty = false; toastUndo("기록을 저장했어요"); }
}
async function saveSched(key, date, time, room) {
  if (time && !date) { toast("날짜를 함께 입력해 주세요"); return; }
  var r1 = await save(function (ns) {
    if (date) { ns.schedule[key] = { date: date, time: time || "" }; if (room) ns.schedule[key].room = room; } else delete ns.schedule[key];
    return ns;
  }, "일정");
  if (r1.status === "ok") { ui.dirty = false; toastUndo(date ? "일정을 저장했어요" : "일정을 지웠어요"); }
}
async function saveMemo(key, memo) {
  var r1 = await save(function (ns) {
    var prev = ns.matchNotes[key];
    var next = prev && typeof prev === "object" ? clone(prev) : {};
    next.memo = memo;
    if (!memo && Object.keys(next).every(function (k) { return k === "memo" || !next[k]; })) delete ns.matchNotes[key];
    else ns.matchNotes[key] = next;
    return ns;
  }, "메모");
  if (r1.status === "ok") { ui.dirty = false; toast("메모를 저장했어요"); }
}

/* ---------------- quick win (tap a team in the bracket) ---------------- */
async function quickWin(key, s) {
  var m = getMatchByKey(key);
  if (!m || !m.a || !m.b || m.isFinal) return;
  var sc = scorePair(m) || ["", ""];
  var root = await dialog({
    title: teamName(s === "a" ? m.a : m.b, state) + " 승",
    text: "M" + pad2(m.no) + " · " + F.labels[m.r],
    fields: '<div class="score-in num"><span class="tn r">' + esc(teamName(m.a, state)) + '</span><input class="in" id="qw-a" inputmode="numeric" value="' + sc[0] + '"><em>:</em><input class="in" id="qw-b" inputmode="numeric" value="' + sc[1] + '"><span class="tn">' + esc(teamName(m.b, state)) + "</span></div>",
    ok: "저장",
    validate: function (el) {
      var a = val(el, "qw-a"), b = val(el, "qw-b");
      if (a === "" && b === "") return "";
      if (!/^\d+$/.test(a) || !/^\d+$/.test(b)) return "점수는 숫자로 입력해 주세요";
      if ((+a > +b && s === "b") || (+b > +a && s === "a")) return "점수와 승리 팀이 맞지 않아요";
      return "";
    },
  });
  if (!root) return;
  var a = val(root, "qw-a"), b = val(root, "qw-b");
  saveResult(key, s, a !== "" && b !== "" ? a + ":" + b : null, false, false, !!m.replay);
}

/* ---------------- match editor (drawer) ---------------- */
function rosterNicks(id, st, rec, side) {
  var out = [];
  (teamOf(id, st).players || []).forEach(function (p) { if (p.nick && out.indexOf(p.nick) < 0) out.push(p.nick); });
  sidesOf(rec).forEach(function (g) { (g[side] || []).forEach(function (p) { if (p && p.nick && out.indexOf(p.nick) < 0) out.push(p.nick); }); });
  return out;
}
function adminMatchEditor(st, m) {
  var key = m.key, out = '<div class="sec"><div class="sec-h"><span>관리</span></div>';
  if (m.a && m.b) {
    if (m.isFinal) {
      var games = m.games || [];
      out += '<div class="ed"><div class="sec-h"><span>결승 게임 (2선승)</span></div>'
        + (games.length ? '<div class="games num" style="margin-bottom:10px">' + games.map(function (g, gi) { return '<span class="' + g + '">' + (gi + 1) + "게임 · " + esc(teamName(g === "a" ? m.a : m.b, st)) + "</span>"; }).join("") + "</div>" : "")
        + (!m.winner ? '<div class="pick"><button data-act="final-game" data-s="a">' + esc(teamName(m.a, st)) + ' 승</button><button data-act="final-game" data-s="b">' + esc(teamName(m.b, st)) + " 승</button></div>" : "")
        + '<div class="ed-act">' + (games.length ? '<button class="btn sm ghost" data-act="final-undo">마지막 게임 취소</button>' : "") + "</div></div>";
    } else {
      var sc = scorePair(m) || ["", ""], pick = ui.edPick || m.winner || "";
      out += '<div class="ed"><div class="sec-h"><span>결과</span></div>'
        + '<div class="score-in num"><span class="tn r">' + esc(teamName(m.a, st)) + '</span><input class="in" id="ed-sa" inputmode="numeric" value="' + sc[0] + '"><em>:</em><input class="in" id="ed-sb" inputmode="numeric" value="' + sc[1] + '"><span class="tn">' + esc(teamName(m.b, st)) + "</span></div>"
        + '<div class="fl" style="margin-top:12px">승리 팀</div><div class="pick"><button class="' + (pick === "a" ? "on" : "") + '" data-act="ed-pick" data-s="a">' + esc(teamName(m.a, st)) + '</button><button class="' + (pick === "b" ? "on" : "") + '" data-act="ed-pick" data-s="b">' + esc(teamName(m.b, st)) + "</button></div>"
        + '<details class="ed-more"' + (m.bye || m.forfeit || m.replay ? " open" : "") + "><summary>부전승 · 몰수승 · 재경기</summary><div>"
        + '<label class="chk"><input type="checkbox" id="ed-bye"' + (m.bye ? " checked" : "") + "> 부전승</label>"
        + '<label class="chk"><input type="checkbox" id="ed-ff"' + (m.forfeit ? " checked" : "") + "> 몰수승</label>"
        + '<label class="chk"><input type="checkbox" id="ed-rp"' + (m.replay ? " checked" : "") + "> 재경기</label></div></details>"
        + '<div class="ed-act"><span class="sp"></span>'
        + (m.winner ? '<button class="btn sm ghost" data-act="ed-clear">결과 지우기</button>' : "")
        + '<button class="btn sm pri" data-act="ed-save-result">결과 저장</button></div></div>';
    }
    if (!m.bye && !m.forfeit) {
      var isF = m.isFinal, gcount = isF ? Math.max(1, (m.games || []).length) : 1, gi = isF ? Math.min(ui.gameIdx || 0, gcount - 1) : 0;
      var src = isF ? ((m.rec && m.rec.gameStats) || [])[gi] : m.rec && m.rec.stats;
      function rows(side, id) {
        var nicks = rosterNicks(id, st, m.rec, side);
        var have = {};
        ((src && src[side]) || []).forEach(function (p) { if (p && p.nick) have[p.nick] = p; });
        return '<div class="st-team">' + emblem(id, st, 22) + "<b>" + esc(teamName(id, st)) + "</b></div>"
          + '<div class="stin hd2"><span>선수</span><span>킬</span><span>딜량</span></div>'
          + nicks.map(function (n, k) {
            var p = have[n] || {};
            return '<div class="stin" data-side="' + side + '" data-nick="' + esc(n) + '"><span class="nk">' + esc(n) + '</span><input class="in num" inputmode="numeric" data-f="kills" value="' + (p.kills != null ? p.kills : "") + '"><input class="in num" inputmode="numeric" data-f="dmg" value="' + (p.dmg != null ? p.dmg : "") + '"></div>';
          }).join("");
      }
      out += '<div class="ed" id="ed-stats"><div class="sec-h"><span>선수 기록</span></div>'
        + (isF ? '<div class="gtabs pills">' + Array.apply(null, Array(gcount)).map(function (_, k) { return '<button class="' + (k === gi ? "on" : "") + '" data-act="ed-game" data-g="' + k + '">' + (k + 1) + "게임</button>"; }).join("") + "</div>" : "")
        + rows("a", m.a) + rows("b", m.b)
        + '<div class="ed-act"><button class="btn sm pri" data-act="ed-save-stats" data-g="' + gi + '">기록 저장</button></div></div>';
    }
  }
  var s = schedOf(st, m.r, m.i) || { date: "", time: "", room: "" };
  var roomOpts = [["", "방 개설 미정"], ["a", "방 개설: " + teamName(m.a, st)], ["b", "방 개설: " + teamName(m.b, st)], ["staff", "방 개설: 운영진"]].map(function (o) {
    return '<option value="' + o[0] + '"' + (s.room === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>";
  }).join("");
  out += '<div class="ed"><div class="sec-h"><span>경기 일정</span></div><div class="frow"><input class="in" type="date" id="ed-date" value="' + s.date + '"><input class="in" type="time" id="ed-time" value="' + s.time + '"></div>'
    + '<div class="frow"><select class="in" id="ed-room">' + roomOpts + "</select></div>"
    + (staffClash(st, m.key, s) ? '<p class="ed-warn">같은 시간에 운영진이 방을 여는 다른 경기가 있어요.</p>' : "")
    + '<div class="ed-act">' + (s.date ? '<button class="btn sm ghost" data-act="ed-sched-clear">일정 지우기</button>' : "") + '<button class="btn sm pri" data-act="ed-save-sched">일정 저장</button></div></div>';
  out += '<div class="ed"><div class="sec-h"><span>운영 메모</span></div><textarea class="in" id="ed-memo" rows="3">' + esc(noteOf(st, m.r, m.i)) + "</textarea>"
    + '<div class="ed-act"><button class="btn sm pri" data-act="ed-save-memo">메모 저장</button></div></div>';
  return out + "</div>";
}
function readStats(root, side) {
  var out = [];
  root.querySelectorAll('.stin[data-side="' + side + '"]').forEach(function (row) {
    var k = row.querySelector('[data-f="kills"]').value.trim(), d = row.querySelector('[data-f="dmg"]').value.trim();
    if (k === "" && d === "") return;
    out.push({ nick: row.dataset.nick, kills: parseInt(k, 10) || 0, dmg: parseInt(d.replace(/,/g, ""), 10) || 0 });
  });
  return out;
}

/* ---------------- admin page ---------------- */
var ADMIN_TABS = [
  { id: "todo", label: "할 일" },
  { id: "periods", label: "라운드 기간" },
  { id: "teams", label: "팀" },
];
function viewAdmin(st) {
  if (!isAdmin) {
    return '<div class="card login"><h2>관리자 로그인</h2><form id="loginf"><input class="in" type="password" id="pass" placeholder="비밀번호" autocomplete="current-password">'
      + '<div class="err" id="loginerr"></div><button class="btn pri" style="width:100%" type="submit">로그인</button></form></div>';
  }
  var tabs = '<div class="atabs">' + ADMIN_TABS.map(function (t) { return '<a href="#/admin/' + t.id + '" class="' + (ui.adminTab === t.id ? "on" : "") + '">' + t.label + "</a>"; }).join("")
    + '<a href="' + href("info") + '">공지·FAQ ›</a><a href="' + href("rules") + '">규정 ›</a></div>';
  var body = ui.adminTab === "periods" ? adminPeriods(st) : ui.adminTab === "teams" ? adminTeams(st) : adminTodo(st);
  return '<div class="ph"><div><h1>관리</h1></div><div class="ph-r">' + (undoStack.length ? '<button class="btn sm" data-act="undo">마지막 저장 되돌리기</button>' : "") + "</div></div>" + tabs + body;
}

function todoItems(st) {
  var items = [], today = todayYmd();
  if (!st.drawn) {
    var regs = registeredIds(st), unconf = regs.filter(function (id) { return !teamOf(id, st).confirmed; }).length;
    items.push({ pr: 0, link: href("bracket"), t: "대진 추첨 전", why: "등록 " + regs.length + " / " + S.teams + "팀" });
    if (unconf) items.push({ pr: 1, act: "tab", tab: "teams", t: "확정 안 된 팀 " + unconf + "개", why: "" });
    if (!periodOf(st, 0) || !periodOf(st, 0).end) items.push({ pr: 2, act: "tab", tab: "periods", t: F.labels[0] + " 기간 미정", why: "" });
    return items;
  }
  var r = currentRound(st);
  if (championOf(st)) return items;
  var p = periodOf(st, r), dl = p && p.end ? daysUntil(p.end) : null;
  if (!p || !p.end) items.push({ pr: 0, act: "tab", tab: "periods", t: F.labels[r] + " 기간 미정", why: "" });
  if (!roundHasMapSeed(st, r)) items.push({ pr: 1, link: href("bracket"), t: F.labels[r] + " 맵/시드 미배정", why: "" });
  roundMatches(r, st).forEach(function (m) {
    if (m.winner || !m.a || !m.b) return;
    var sc = schedOf(st, r, m.i), vs = esc(teamName(m.a, st)) + ' <span class="faint">vs</span> ' + esc(teamName(m.b, st));
    if (sc && sc.date < today) items.push({ pr: 2, key: m.key, vs: vs, no: m.no, t: "결과 미입력", why: whenText(sc) + " 경기", urgent: true });
    else if (sc && sc.date === today) items.push({ pr: 3, key: m.key, vs: vs, no: m.no, t: "오늘 경기", why: whenText(sc) });
    else if (!sc) items.push({ pr: 4, key: m.key, vs: vs, no: m.no, t: "일정 미정", why: dl != null && dl <= 2 ? "마감 " + dday(p.end) : "", urgent: dl != null && dl <= 2 });
    else items.push({ pr: 5, key: m.key, vs: vs, no: m.no, t: "예정", why: whenText(sc) });
  });
  items.sort(function (a, b) { return a.pr - b.pr || (a.no || 0) - (b.no || 0); });
  return items;
}
function adminTodo(st) {
  var cur = currentRound(st);
  // before the draw, and after the final: the short list is all there is
  if (!st.drawn || championOf(st)) {
    var items = todoItems(st);
    var pre = items.map(function (it) {
      return '<a class="td-alert" href="' + (it.link || "#/admin/" + it.tab) + '"><b>' + esc(it.t) + "</b>" + (it.why ? '<span class="dim">' + esc(it.why) + "</span>" : "") + '<span class="faint">›</span></a>';
    }).join("");
    return '<div class="td">' + (pre || '<div class="empty">남은 할 일이 없어요.</div>') + "</div>";
  }
  var r = ui.todoRound != null && ui.todoRound <= cur ? ui.todoRound : cur;
  var today = todayYmd(), p = periodOf(st, r), ms = roundMatches(r, st);
  var G = { late: [], today: [], none: [], soon: [], done: [] };
  ms.forEach(function (m) {
    if (m.winner) { G.done.push(m); return; }
    if (!m.a || !m.b) return;
    var sc = schedOf(st, r, m.i);
    if (!sc) G.none.push(m);
    else if (sc.date < today) G.late.push(m);
    else if (sc.date === today) G.today.push(m);
    else G.soon.push(m);
  });
  function byTime(a, b) { var x = schedOf(st, r, a.i), y = schedOf(st, r, b.i); return (x.date + x.time).localeCompare(y.date + y.time) || a.no - b.no; }
  G.today.sort(byTime); G.soon.sort(byTime); G.late.sort(byTime);
  var dl = p && p.end ? daysUntil(p.end) : null;

  // round switcher: only rounds that have started
  var rt = "";
  for (var k = 0; k <= cur; k++) rt += '<button class="' + (k === r ? "on" : "") + '" data-act="todo-round" data-r="' + k + '">' + F.labels[k] + "</button>";

  // one bar for the whole round
  var segs = [["done", G.done.length], ["soon", G.soon.length + G.today.length], ["none", G.none.length], ["late", G.late.length]];
  var bar = segs.map(function (x) { return x[1] ? '<i class="k-' + x[0] + '" style="flex:' + x[1] + '"></i>' : ""; }).join("");
  var leg = [["done", "끝", G.done.length], ["soon", "예정", G.soon.length + G.today.length], ["none", "일정 미정", G.none.length], ["late", "결과 미입력", G.late.length]]
    .map(function (x) { return '<span class="k-' + x[0] + '"><i></i>' + x[1] + " <b>" + x[2] + "</b></span>"; }).join("");
  var head = '<div class="td-h"><div class="td-rt">' + rt + "</div>"
    + '<div class="td-t"><h2>' + F.labels[r] + '</h2><span class="dim num">' + (p && p.start ? fmtMd(p.start) + " ~ " + fmtMd(p.end) : "기간 미정") + "</span>"
    + (dl != null && r === cur ? '<span class="td-dd num' + (dl <= 2 ? " hot" : "") + '">' + dday(p.end) + "</span>" : "")
    + '<span class="td-n num"><b>' + G.done.length + "</b> / " + ms.length + " 경기 끝</span></div>"
    + '<div class="td-bar">' + bar + '</div><div class="td-leg num">' + leg + "</div></div>";

  var alerts = "";
  if (r === cur && (!p || !p.end)) alerts += '<a class="td-alert" href="#/admin/periods"><b>' + F.labels[r] + ' 기간 미정</b><span class="dim">라운드 기간을 먼저 정해 주세요</span><span class="faint">›</span></a>';
  if (r === cur && !roundHasMapSeed(st, r)) alerts += '<a class="td-alert" href="' + href("bracket") + '"><b>' + F.labels[r] + ' 맵/시드 미배정</b><span class="dim">대진표에서 추첨해 주세요</span><span class="faint">›</span></a>';

  function side(id, w) { return '<span class="td-tm' + (w === false ? " l" : w ? " w" : "") + '">' + emblem(id, st, 22, w === false) + "<span>" + tName(id, st) + "</span></span>"; }
  function row(m, kind) {
    var sc = schedOf(st, r, m.i), right;
    if (kind === "done") right = scoreCell(m);
    else right = '<span class="td-when num">' + (sc && sc.room === "staff" ? '<span class="td-room' + (staffClash(st, m.key, sc) ? " clash" : "") + '">' + (staffClash(st, m.key, sc) ? "운영진 개설 (시간 겹침)" : "운영진 개설") + "</span>" : "")
      + (sc ? (kind === "today" ? (sc.time || "시간 미정") : whenText(sc)) : "—") + "</span>";
    var wa = m.winner ? m.winner === "a" : null, wb = m.winner ? m.winner === "b" : null;
    return '<div class="td-r k-' + kind + '" data-act="open-match" data-k="' + m.key + '"><span class="td-no num">M' + pad2(m.no) + "</span>"
      + side(m.a, wa) + '<span class="td-vs">vs</span>' + side(m.b, wb) + right + "</div>";
  }
  function sec(kind, title, list, hint, open) {
    if (!list.length) return "";
    var body = '<div class="td-l">' + list.map(function (m) { return row(m, kind); }).join("") + "</div>";
    var h = '<span class="td-s-t"><i></i>' + title + ' <b class="num">' + list.length + "</b></span>" + (hint ? '<span class="td-hint">' + hint + "</span>" : "");
    if (open != null) return '<details class="td-s k-' + kind + '"' + (open ? " open" : "") + '><summary>' + h + '<span class="faint td-more">펼치기</span></summary>' + body + "</details>";
    return '<section class="td-s k-' + kind + '"><div class="td-s-h">' + h + "</div>" + body + "</section>";
  }
  var urgent = dl != null && dl <= 2 && r === cur;
  var out = sec("late", "결과 미입력", G.late, "경기 날짜가 지났어요")
    + sec("today", "오늘 경기", G.today, "")
    + sec("none", "일정 미정", G.none, urgent ? "라운드 마감 " + dday(p.end) + ", 팀에 일정 등록을 요청해 주세요" : "")
    + sec("soon", "예정", G.soon, "")
    + sec("done", "끝난 경기", G.done, "", r !== cur);
  return '<div class="td">' + head + alerts + out + "</div>";
}

function adminApply(st) {
  if (ui.applyOpen === undefined) { ui.applyOpen = null; applyOpenCall(); }
  var v = st.applyClose || "", d = v.slice(0, 10), t = v.slice(11), open = ui.applyOpen;
  var stateTxt = open === true ? "받는 중" : open === false ? "닫힘" : "";
  return '<div class="card" style="margin-bottom:16px"><div class="card-h"><h3>참가 신청' + (stateTxt ? ' <span class="dim" style="font-weight:600;font-size:14px">' + stateTxt + "</span>" : "") + "</h3>"
    + '<span class="ac-b">' + (open === null ? "" : '<button class="btn sm" data-act="apply-toggle">' + (open ? "지금 닫기" : "다시 열기") + "</button>")
    + '<button class="btn sm pri" data-act="save-apply-close">저장</button></span></div>'
    + '<div class="prow num" style="border-top:0;padding-top:0"><span class="rl">마감</span><input class="in" type="date" id="ac-d" value="' + d + '"><input class="in" type="time" id="ac-t" value="' + t + '"><span class="dd faint">' + (d ? dday(d) : "") + "</span></div>"
    + '<p class="faint" style="margin:0;padding:4px 22px 18px;font-size:13px">마감 시각이 되거나 64팀이 확정되면 봇이 신청을 닫아요.</p></div>';
}
async function applyOpenCall(open) {
  var body = { token: ADMIN_TOKEN };
  if (typeof open === "boolean") body.open = open;
  try {
    var res = await fetch(WORKER_BASE + "/discord/apply-open", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    var j = await res.json();
    if (!res.ok || !j.ok) throw new Error(j.error || "HTTP " + res.status);
    ui.applyOpen = !!j.open;
  } catch (e) {
    if (typeof open === "boolean") toast("신청 상태를 바꾸지 못했어요: " + e.message);
  }
  if (ui.adminTab === "periods") render();
}
async function applyToggle() {
  var open = !ui.applyOpen;
  if (open && applyClosed(state)) { toast(registeredIds(state).length >= S.teams ? "64팀이 모두 찼어요" : "마감 시각이 지났어요. 마감 시각을 먼저 바꿔 주세요"); return; }
  if (!(await confirmDlg(open ? "신청 다시 열기" : "신청 닫기", open ? "디스코드 [참가 신청] 버튼으로 다시 신청할 수 있어요." : "디스코드 [참가 신청] 버튼과 신청서 제출이 막혀요. 검토 중인 신청서는 그대로 처리할 수 있어요.", open ? "열기" : "닫기", !open))) return;
  await applyOpenCall(open);
  toast(ui.applyOpen ? "참가 신청을 열었어요" : "참가 신청을 닫았어요");
}
async function saveApplyClose() {
  var d = document.getElementById("ac-d").value, t = document.getElementById("ac-t").value;
  if (t && !d) { toast("날짜를 함께 입력해 주세요"); return; }
  var v = d ? d + "T" + (t || "23:59") : "";
  var r1 = await save(function (ns) { if (v) ns.applyClose = v; else delete ns.applyClose; return ns; }, "신청 마감");
  if (r1.status === "ok") { ui.dirty = false; toastUndo(v ? "신청 마감 시각을 저장했어요" : "신청 마감 시각을 지웠어요"); }
}

function adminPeriods(st) {
  var rows = "";
  for (var r = 0; r <= F.finalRound; r++) {
    var p = periodOf(st, r) || { start: "", end: "" };
    rows += '<div class="prow num"><span class="rl">' + F.labels[r] + '</span><input class="in" type="date" data-ps="' + r + '" value="' + p.start + '"><input class="in" type="date" data-pe="' + r + '" value="' + p.end + '"><span class="dd faint">' + (p.end ? dday(p.end) : "") + "</span></div>";
  }
  return (st.drawn ? "" : adminApply(st)) + '<div class="card"><div class="card-h"><h3>라운드 기간</h3><button class="btn sm pri" data-act="save-periods">저장</button></div>'
    + '<div class="prow" style="border-top:0;padding-top:0"><span></span><span class="fl" style="margin:0">시작</span><span class="fl" style="margin:0">마감</span><span></span></div>'
    + rows + "</div>";
}
async function savePeriods() {
  var vals = {}, bad = null;
  for (var r = 0; r <= F.finalRound; r++) {
    var s = document.querySelector('[data-ps="' + r + '"]').value, e = document.querySelector('[data-pe="' + r + '"]').value;
    if (s && e && e < s) bad = F.labels[r];
    vals[r] = { start: s, end: e };
  }
  if (bad) { toast(bad + ": 마감일이 시작일보다 빨라요"); return; }
  var r1 = await save(function (ns) {
    Object.keys(vals).forEach(function (r) {
      if (vals[r].start || vals[r].end) ns.periods[r] = vals[r]; else delete ns.periods[r];
    });
    return ns;
  }, "라운드 기간");
  if (r1.status === "ok") { ui.dirty = false; toastUndo("라운드 기간을 저장했어요"); }
}

function adminTeams(st) {
  var rows = "";
  for (var id = 1; id <= S.teams; id++) {
    var raw = st.teams[String(id)], t = raw && raw.name ? raw : null;
    var ps = t ? (t.players || []).filter(function (p) { return p.nick; }).map(function (p) { return esc(p.nick); }).join(", ") : "";
    rows += '<tr data-tid="' + id + '"><td class="no num">' + id + '</td><td><input class="in" data-tn="' + id + '" value="' + esc(t ? t.name : "") + '" placeholder="빈 슬롯"></td>'
      + '<td style="text-align:center"><input type="checkbox" class="chk" style="accent-color:var(--g);width:16px;height:16px" data-tc="' + id + '"' + (t && t.confirmed ? " checked" : "") + "></td>"
      + '<td class="dim" style="max-width:340px;overflow:hidden;text-overflow:ellipsis;font-size:13px">' + (ps || '<span class="faint">—</span>') + "</td>"
      + '<td><button class="btn sm" data-act="team-edit" data-id="' + id + '">선수</button></td></tr>';
  }
  var regs = registeredIds(st).length, conf = registeredIds(st).filter(function (id) { return teamOf(id, st).confirmed; }).length;
  return '<div class="card"><div class="card-h"><h3 class="num">등록 ' + regs + " · 확정 " + conf + " / " + S.teams + '</h3><button class="btn sm pri" data-act="save-teams" id="saveteams" disabled>변경 저장</button></div>'
    + '<div class="tbl-wrap"><table class="tbl ttbl"><thead><tr><th>#</th><th>팀명</th><th style="text-align:center">확정</th><th>선수</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div></div>";
}
async function saveTeamsInline() {
  var changes = [];
  document.querySelectorAll("tr.dirty[data-tid]").forEach(function (tr) {
    var id = tr.dataset.tid;
    changes.push({ id: id, name: tr.querySelector("[data-tn]").value.trim(), confirmed: tr.querySelector("[data-tc]").checked });
  });
  if (!changes.length) return;
  var r1 = await save(function (ns) {
    changes.forEach(function (c) {
      var t = ns.teams[c.id];
      if (!c.name) { if (t && !(t.players || []).some(function (p) { return p.nick; })) delete ns.teams[c.id]; else if (t) { t.name = ""; t.confirmed = false; } return; }
      if (!t) t = ns.teams[c.id] = { name: "", confirmed: false, note: "", players: [] };
      t.name = c.name; t.confirmed = c.confirmed;
    });
    return ns;
  }, "팀");
  if (r1.status === "ok") {
    ui.dirty = false; toastUndo("팀 " + changes.length + "개를 저장했어요");
    await discordCleanup(changes.filter(function (c) { return !c.name; }).map(function (c) { return c.id; }));
  }
}
// A team taken off the site may still have its Discord role and channel: offer to remove them.
async function teamDiscordCall(teamNo, op) {
  var res = await fetch(WORKER_BASE + "/discord/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: ADMIN_TOKEN, teamNo: String(teamNo), op: op }) });
  var j = await res.json().catch(function () { return {}; });
  if (!res.ok || !j.ok) throw new Error(j.error || "HTTP " + res.status);
  return j;
}
async function discordCleanup(ids) {
  for (var k = 0; k < ids.length; k++) {
    var info;
    try { info = await teamDiscordCall(ids[k], "check"); } catch (e) { continue; }
    if (!info.exists) continue;
    if (!(await confirmDlg("디스코드 정리", "디스코드에 '" + info.name + "' 팀 역할과 팀 채널이 남아 있어요.\n함께 지울까요? 팀원 별명도 원래대로 돌아가고, 신청 카드도 지워져요.", "지우기", true))) continue;
    try { await teamDiscordCall(ids[k], "delete"); toast("디스코드에서도 '" + info.name + "' 팀을 지웠어요"); }
    catch (e) { toast("디스코드 정리에 실패했어요: " + e.message); }
  }
}
var ROLES = ["팀장", "팀원", "팀원", "팀원", "후보"];
// Staff can set or change a team's emblem (applicants can't once they've submitted).
// Emblems other teams on the site already use are greyed out.
function emblemField(id, t) {
  var cur = emblemValid(t.emblem) ? t.emblem : "", used = {};
  Object.keys(state.teams).forEach(function (k) { var o = state.teams[k]; if (k !== String(id) && o && o.name && emblemValid(o.emblem)) used[o.emblem] = o.name; });
  return '<div><label class="fl">엠블럼</label><input type="hidden" id="tf-em" value="' + cur + '">'
    + '<div class="tf-em"><div class="tf-em-pv" id="tf-em-pv">' + (cur ? emblemSvg(cur, t.name, false) : '<span class="faint">없음</span>') + "</div>"
    + '<div class="tf-em-grid"><button type="button" class="tf-em-c none' + (cur ? "" : " on") + '" data-em="">없음</button>'
    + EMBLEM_IDS.map(function (k) {
      return '<button type="button" class="tf-em-c' + (k === cur ? " on" : "") + '" data-em="' + k + '"' + (used[k] ? ' disabled title="' + esc(used[k]) + ' 팀이 쓰는 중"' : ' title="' + Number(k) + '번"') + '><img src="' + emblemSrc(k, true) + '" alt="" loading="lazy"></button>';
    }).join("") + "</div></div></div>";
}
function wireEmblemField(el) {
  if (!el) return;
  var input = el.querySelector("#tf-em"), pv = el.querySelector("#tf-em-pv"), nm = el.querySelector("#tf-name");
  function draw() { pv.innerHTML = input.value ? emblemSvg(input.value, nm.value.trim(), false) : '<span class="faint">없음</span>'; }
  el.addEventListener("click", function (e) {
    var b = e.target.closest("[data-em]");
    if (!b || b.disabled) return;
    input.value = b.dataset.em;
    el.querySelectorAll("[data-em]").forEach(function (x) { x.classList.toggle("on", x === b); });
    draw();
  });
  nm.addEventListener("input", draw);
}
async function editTeam(id) {
  var t = state.teams[String(id)] || { name: "", confirmed: false, note: "", players: [] };
  var fields = '<div class="frow" style="grid-template-columns:1fr auto;align-items:end"><div><label class="fl">팀명</label><input class="in" id="tf-name" value="' + esc(t.name || "") + '"></div><label class="chk" style="padding-bottom:10px"><input type="checkbox" id="tf-conf"' + (t.confirmed ? " checked" : "") + "> 확정</label></div>"
    + ROLES.map(function (role, k) {
      var p = (t.players || [])[k] || {};
      return '<div style="display:grid;grid-template-columns:40px 1fr 1fr 1fr;gap:6px;align-items:center"><span class="fl" style="margin:0">' + role + '</span><input class="in" id="tf-n' + k + '" placeholder="닉네임" value="' + esc(p.nick || "") + '"><input class="in num" id="tf-u' + k + '" placeholder="UID" value="' + esc(p.uid || "") + '"><input class="in" id="tf-x' + k + '" placeholder="메모" value="' + esc(p.note || "") + '"></div>';
    }).join("")
    + '<div><label class="fl">운영 메모</label><textarea class="in" id="tf-note" rows="2">' + esc(t.note || "") + "</textarea></div>"
    + emblemField(id, t);
  var pending = dialog({ title: "#" + id + " 팀 정보", fields: fields, ok: "저장", wide: true });
  wireEmblemField(document.querySelector(".dlg:last-of-type"));
  var root = await pending;
  if (!root) return;
  var data = { name: val(root, "tf-name"), confirmed: val(root, "tf-conf"), note: val(root, "tf-note"), players: ROLES.map(function (role, k) { return { role: role, nick: val(root, "tf-n" + k), uid: val(root, "tf-u" + k), note: val(root, "tf-x" + k) }; }) };
  var em = val(root, "tf-em");
  if (emblemValid(em)) data.emblem = em;
  if (!data.name && data.players.some(function (p) { return p.nick; })) { toast("팀명을 입력해 주세요"); return; }
  var r1 = await save(function (ns) {
    if (!data.name) delete ns.teams[String(id)]; else ns.teams[String(id)] = data;
    return ns;
  }, "팀 정보");
  if (r1.status === "ok") { toastUndo("팀 정보를 저장했어요"); if (!data.name) await discordCleanup([id]); }
}

async function msReset(r) {
  if (!(await confirmDlg(F.labels[r] + " 맵·시드 초기화", "배정을 지울까요?", "지우기", true))) return;
  await save(function (ns) { for (var i = 0; i < F.counts[r]; i++) delete ns.mapSeed[r + "-" + i]; return ns; }, "맵·시드 초기화");
}
async function resultsReset() {
  if (!(await confirmDlg("모든 경기 결과 지우기", "대진은 그대로 두고 결과와 기록만 모두 지워요.", "모두 지우기", true))) return;
  var r1 = await save(function (ns) { ns.results = {}; return ns; }, "결과 초기화");
  if (r1.status === "ok") toastUndo("모든 결과를 지웠어요");
}
async function drawReset() {
  if (!(await confirmDlg("대진 초기화", "대진과 모든 경기 결과가 사라지고 추첨 전으로 돌아가요.", "초기화", true))) return;
  var r1 = await save(function (ns) { ns.drawn = false; ns.drawnAt = null; ns.order = []; ns.results = {}; ns.mapSeed = {}; ns.mapSeedAt = null; return ns; }, "대진 초기화");
  if (r1.status === "ok") toastUndo("대진을 초기화했어요");
}

/* ---------------- notices & rules ---------------- */
async function editNotice(id) {
  var n = id ? state.notices.filter(function (x) { return x && x.id === id; })[0] : null;
  var root = await dialog({
    title: n ? "공지 수정" : "공지 추가", ok: "저장", wide: true,
    fields: '<div><label class="fl">제목</label><input class="in" id="nf-t" value="' + esc(n ? n.title : "") + '"></div>'
      + '<div class="frow" style="grid-template-columns:180px 1fr;align-items:end"><div><label class="fl">날짜</label><input class="in" type="date" id="nf-d" value="' + esc(n ? n.date : todayYmd()) + '"></div><label class="chk" style="padding-bottom:10px"><input type="checkbox" id="nf-p"' + (n && n.pinned ? " checked" : "") + "> 맨 위 고정</label></div>"
      + '<div><label class="fl">내용</label><textarea class="in" id="nf-b" rows="8">' + esc(n ? n.body : "") + "</textarea></div>",
    validate: function (root) { return val(root, "nf-t") ? null : "제목을 입력해 주세요"; },
  });
  if (!root) return;
  var item = { id: id || "n" + Date.now(), date: val(root, "nf-d"), pinned: val(root, "nf-p"), title: val(root, "nf-t"), body: root.querySelector("#nf-b").value };
  var r1 = await save(function (ns) {
    var idx = ns.notices.findIndex(function (x) { return x && x.id === item.id; });
    if (idx >= 0) ns.notices[idx] = item; else ns.notices.push(item);
    return ns;
  }, "공지");
  if (r1.status === "ok") toastUndo("공지를 저장했어요");
}
async function delNotice(id) {
  var n = state.notices.filter(function (x) { return x && x.id === id; })[0];
  if (!n || !(await confirmDlg("공지 삭제", "‘" + n.title + "’ 공지를 삭제할까요?", "삭제", true))) return;
  var r1 = await save(function (ns) { ns.notices = ns.notices.filter(function (x) { return !(x && x.id === id); }); return ns; }, "공지 삭제");
  if (r1.status === "ok") toastUndo("공지를 삭제했어요");
}
async function editRule(i) {
  var r = i != null ? state.rules[i] : null;
  var root = await dialog({
    title: r ? "규정 수정" : "규정 추가", ok: "저장", wide: true,
    fields: '<div><label class="fl">제목</label><input class="in" id="rf-t" value="' + esc(r ? r.title : "") + '"></div><div><label class="fl">내용</label><textarea class="in" id="rf-b" rows="8">' + esc(r ? r.body : "") + "</textarea></div>"
      + '<label class="chk"><input type="checkbox" id="rf-k"' + (r && r.key ? " checked" : "") + "> 맨 위 핵심 카드로도 보이기 (내용 첫 줄이 카드 설명이 돼요)</label>",
    validate: function (root) { return val(root, "rf-t") ? null : "제목을 입력해 주세요"; },
  });
  if (!root) return;
  var item = { title: val(root, "rf-t"), body: root.querySelector("#rf-b").value }, expected = r ? r.title : null;
  if (val(root, "rf-k")) item.key = true;
  var r1 = await save(function (ns) {
    if (r) { if (!ns.rules[i] || ns.rules[i].title !== expected) return null; ns.rules[i] = item; } else ns.rules.push(item);
    return ns;
  }, "규정");
  if (r1.status === "ok") toastUndo("규정을 저장했어요");
}
async function delRule(i) {
  var r = state.rules[i];
  if (!r || !(await confirmDlg("규정 삭제", "‘" + r.title + "’ 규정을 삭제할까요?", "삭제", true))) return;
  var r1 = await save(function (ns) { if (!ns.rules[i] || ns.rules[i].title !== r.title) return null; ns.rules.splice(i, 1); return ns; }, "규정 삭제");
  if (r1.status === "ok") toastUndo("규정을 삭제했어요");
}
async function moveRule(i, d) {
  var to = i + d, r = state.rules[i];
  if (!r || to < 0 || to >= state.rules.length) return;
  await save(function (ns) {
    if (!ns.rules[i] || ns.rules[i].title !== r.title || to >= ns.rules.length) return null;
    var x = ns.rules[i]; ns.rules[i] = ns.rules[to]; ns.rules[to] = x; return ns;
  }, "규정 순서");
}

async function editFaq(i) {
  var f = i != null ? state.faq[i] : null;
  var root = await dialog({
    title: f ? "질문 수정" : "질문 추가", ok: "저장", wide: true,
    fields: '<div><label class="fl">질문</label><input class="in" id="ff-q" value="' + esc(f ? f.q : "") + '"></div><div><label class="fl">답</label><textarea class="in" id="ff-a" rows="5">' + esc(f ? f.a : "") + "</textarea></div>",
    validate: function (root) { return val(root, "ff-q") ? null : "질문을 입력해 주세요"; },
  });
  if (!root) return;
  var item = { q: val(root, "ff-q"), a: root.querySelector("#ff-a").value }, expected = f ? f.q : null;
  var r1 = await save(function (ns) {
    ns.faq = Array.isArray(ns.faq) ? ns.faq : [];
    if (f) { if (!ns.faq[i] || ns.faq[i].q !== expected) return null; ns.faq[i] = item; } else ns.faq.push(item);
    return ns;
  }, "질문");
  if (r1.status === "ok") toastUndo("질문을 저장했어요");
}
async function delFaq(i) {
  var f = state.faq[i];
  if (!f || !(await confirmDlg("질문 삭제", "‘" + f.q + "’ 질문을 삭제할까요?", "삭제", true))) return;
  var r1 = await save(function (ns) { if (!ns.faq || !ns.faq[i] || ns.faq[i].q !== f.q) return null; ns.faq.splice(i, 1); return ns; }, "질문 삭제");
  if (r1.status === "ok") toastUndo("질문을 삭제했어요");
}

/* ---------------- draw ceremony ---------------- */
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
var animating = false; // a draw animation is running on the page: polling must not re-render
function burst(el, n) {
  if (!window.confetti) return;
  try {
    var b = el ? el.getBoundingClientRect() : null;
    window.confetti(b ? { particleCount: n || 14, spread: 42, startVelocity: 20, gravity: 1.1, colors: ["#39d15a", "#eef1e6", "#279143"],
      origin: { x: (b.left + b.width / 2) / innerWidth, y: (b.top + b.height / 2) / innerHeight } }
      : { particleCount: 140, spread: 100, startVelocity: 38, origin: { x: 0.5, y: 0.3 }, colors: ["#39d15a", "#eef1e6", "#279143", "#6be88a", "#e7bc5c"] });
  } catch (e) {}
}
// Shuffle delays that start fast and slow down (~totalMs per reveal).
function cycleDelays(totalMs) {
  var out = [], d = 42, t = 0;
  while (t < totalMs) { out.push(d); t += d; d = Math.min(d * 1.18, 240); }
  return out;
}
function drawSound() {
  var ctx = null, on = true;
  try { on = localStorage.getItem("zzp.drawSound") !== "0"; } catch (e) {}
  function ac() { if (!ctx) { var C = window.AudioContext || window.webkitAudioContext; if (C) ctx = new C(); } return ctx; }
  function tone(freq, dur, type, vol, when) {
    if (!on) return; var a = ac(); if (!a) return;
    var t = a.currentTime + (when || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || "square"; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  return {
    on: function () { return on; },
    toggle: function () { on = !on; try { localStorage.setItem("zzp.drawSound", on ? "1" : "0"); } catch (e) {} if (on) ac(); },
    tick: function (p) { tone(520 + p * 520, 0.03, "square", 0.025); },
    beat: function (n) { tone(n === 1 ? 660 : 440, 0.16, "triangle", 0.12); },
    lock: function () { tone(110, 0.28, "sine", 0.35); tone(880, 0.22, "triangle", 0.08, 0.02); },
    match: function () { [523, 659, 784].forEach(function (f, i) { tone(f, 0.5, "triangle", 0.07, i * 0.07); }); },
    finale: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.9, "triangle", 0.08, i * 0.12); }); },
  };
}
async function runDraw() {
  if (animating) return;
  var wasDrawn = state.drawn;
  if (wasDrawn) {
    if (!(await confirmDlg("다시 추첨", "지금까지의 대진과 경기 결과가 모두 사라져요.", "다시 추첨", true))) return;
  } else {
    var empty = S.teams - registeredIds(state).length;
    if (empty > 0 && !(await confirmDlg("빈 슬롯 " + empty + "개", "그대로 추첨할까요?", "추첨"))) return;
  }
  var ids = [];
  for (var k = 1; k <= S.teams; k++) ids.push(String(k));
  for (var s = ids.length - 1; s > 0; s--) { var j = Math.floor(Math.random() * (s + 1)); var t = ids[s]; ids[s] = ids[j]; ids[j] = t; }
  var N = S.teams / 2, skip = false;
  var delays = cycleDelays(N > 16 ? 560 : 820).concat([230, 330, 470]); // a slow last few ticks before it stops
  var manual = false, waitNext = null;
  try { manual = localStorage.getItem("zzp.drawManual") === "1"; } catch (e) {}
  var snd = drawSound();

  var ov = document.createElement("div");
  ov.id = "ceremony";
  var grid = "";
  for (var g = 0; g < N; g++) grid += '<div class="cer-g" id="cg' + g + '"><span class="n num">M' + pad2(g + 1) + '</span><div class="cer-chip" id="cc' + 2 * g + '">미정</div><div class="cer-chip" id="cc' + (2 * g + 1) + '">미정</div></div>';
  ov.innerHTML = '<div class="cer-tools"><button class="btn sm ghost" id="csnd"></button><button class="btn sm ghost" id="cman"></button><button class="btn sm ghost" id="cskip">건너뛰기 ▸▸</button></div>'
    + '<div class="cer-flash" id="cfl"></div><div class="cer-cd" id="ccd"></div>'
    + '<div class="cer-eyebrow">' + S.label + ' DRAW EVENT LIVE</div>'
    + '<div class="cer-count num"><b id="cn">01</b><span> / ' + N + ' 매치</span></div>'
    + '<div class="cer-stage" id="cst"><div class="cer-card" id="ca"><div class="tag">1번 시드</div><div class="cer-em" id="ea"></div><div class="nm" id="na">대기중…</div></div><div class="cer-vs">VS</div><div class="cer-card" id="cb"><div class="tag">2번 시드</div><div class="cer-em" id="eb"></div><div class="nm" id="nb">대기중…</div></div></div>'
    + '<div class="cer-next" id="cnext"></div>'
    + '<div class="cer-grid' + (N > 16 ? " dense" : "") + '">' + grid + '</div><div class="cer-end" id="cend"></div>';
  document.body.appendChild(ov);
  document.body.style.overflow = "hidden";
  animating = true;
  var skipBtn = ov.querySelector("#cskip"), sndBtn = ov.querySelector("#csnd"), manBtn = ov.querySelector("#cman"), nextEl = ov.querySelector("#cnext");
  function tools() { sndBtn.textContent = snd.on() ? "🔊 소리 켜짐" : "🔇 소리 꺼짐"; manBtn.textContent = manual ? "한 매치씩" : "자동 진행"; }
  tools();
  sndBtn.onclick = function () { snd.toggle(); tools(); };
  manBtn.onclick = function () { manual = !manual; try { localStorage.setItem("zzp.drawManual", manual ? "1" : "0"); } catch (e) {} tools(); if (!manual && waitNext) waitNext(); };
  skipBtn.onclick = function () { skip = true; if (waitNext) waitNext(); };
  function onKey(e) { if ((e.key === " " || e.key === "Enter") && waitNext) { e.preventDefault(); waitNext(); } }
  document.addEventListener("keydown", onKey);
  function close() { document.removeEventListener("keydown", onKey); ov.remove(); document.body.style.overflow = ""; animating = false; }
  function next() {
    // one match at a time: the host talks, then Space (or the button) starts the next
    return new Promise(function (ok) {
      nextEl.innerHTML = '<button class="btn pri" id="cgo2">다음 매치 ▸</button><span class="faint">Space</span>';
      nextEl.querySelector("#cgo2").onclick = function () { waitNext(); };
      waitNext = function () { waitNext = null; nextEl.innerHTML = ""; ok(); };
    });
  }

  var stage = ov.querySelector("#cst"), ca = ov.querySelector("#ca"), cb = ov.querySelector("#cb"), na = ov.querySelector("#na"), nb = ov.querySelector("#nb"),
    ea = ov.querySelector("#ea"), eb = ov.querySelector("#eb"), flash = ov.querySelector("#cfl");

  // 3 · 2 · 1 before the first match
  var cd = ov.querySelector("#ccd");
  for (var c3 = 3; c3 >= 1 && !skip; c3--) {
    cd.innerHTML = "<b>" + c3 + "</b>"; cd.className = "cer-cd on"; snd.beat(c3);
    await sleep(820); cd.className = "cer-cd";
  }
  if (!skip) { cd.innerHTML = "<b>DRAW!</b>"; cd.className = "cer-cd on go"; snd.lock(); await sleep(700); }
  cd.remove();

  async function reveal(card, nameEl, emEl, idx) {
    var pool = ids.slice(idx);
    card.classList.remove("locked"); card.classList.add("cycling");
    for (var d = 0; d < delays.length && !skip; d++) {
      var pick = pool[Math.floor(Math.random() * pool.length)];
      nameEl.textContent = teamName(pick, state); emEl.innerHTML = emblem(pick, state, 84);
      card.classList.toggle("slow", d >= delays.length - 3);
      snd.tick(d / delays.length);
      await sleep(delays[d]);
    }
    nameEl.textContent = teamName(ids[idx], state); emEl.innerHTML = emblem(ids[idx], state, 84);
    card.classList.remove("cycling", "slow"); card.classList.add("locked");
    if (!skip) {
      snd.lock(); burst(card, 26);
      flash.classList.remove("on"); void flash.offsetWidth; flash.classList.add("on");
      ov.classList.remove("shake"); void ov.offsetWidth; ov.classList.add("shake");
    }
    await sleep(skip ? 0 : 420);
  }
  for (var mi = 0; mi < N; mi++) {
    ov.querySelector("#cn").textContent = pad2(mi + 1);
    if (!skip) {
      na.textContent = "대기중…"; nb.textContent = "대기중…"; ea.innerHTML = ""; eb.innerHTML = "";
      ca.classList.remove("locked"); cb.classList.remove("locked");
      stage.classList.remove("rise", "impact"); void stage.offsetWidth; stage.classList.add("rise");
      await reveal(ca, na, ea, 2 * mi); await reveal(cb, nb, eb, 2 * mi + 1);
      if (!skip) { snd.match(); stage.classList.add("vs-hit"); await sleep(900); stage.classList.remove("vs-hit"); }
      if (manual && !skip && mi < N - 1) await next();
      stage.classList.add("impact");
      await sleep(skip ? 0 : 200);
    }
    [2 * mi, 2 * mi + 1].forEach(function (x) { var c = ov.querySelector("#cc" + x); c.innerHTML = emblem(ids[x], state, 18) + "<span>" + esc(teamName(ids[x], state)) + "</span>"; c.classList.add("filled"); });
    var ge = ov.querySelector("#cg" + mi);
    ge.classList.add("done");
    if (!skip) { ge.scrollIntoView({ block: "nearest", behavior: "smooth" }); stage.classList.remove("impact"); await sleep(200); }
    else await sleep(15);
  }
  ov.querySelector(".cer-tools").remove(); nextEl.remove();
  if (!skip) { snd.finale(); burst(); setTimeout(function () { burst(); }, 350); }
  stage.classList.remove("rise", "impact");
  stage.innerHTML = '<div class="cer-done">' + F.labels[0] + " 대진 확정!</div>";

  var end = ov.querySelector("#cend");
  end.innerHTML = '<div class="chicken">WINNER WINNER CHICKEN DINNER — 행운을 빕니다</div><div class="cer-save" id="csave"></div><div class="cer-act" id="cact"></div>';
  end.scrollIntoView({ block: "center", behavior: "smooth" });
  var st = end.querySelector("#csave"), act = end.querySelector("#cact");
  async function attempt() {
    st.className = "cer-save"; st.innerHTML = '<span class="spin"></span>저장하는 중…'; act.innerHTML = "";
    var r1 = await save(function (ns) {
      if (ns.drawn && !wasDrawn) return null; // drawn somewhere else meanwhile
      ns.drawn = true; ns.drawnAt = new Date().toISOString(); ns.order = ids; ns.results = {}; ns.mapSeed = {}; ns.mapSeedAt = null;
      return ns;
    }, "대진 추첨");
    if (r1.status === "ok") {
      st.className = "cer-save ok"; st.textContent = "저장했어요";
      act.innerHTML = '<button class="btn pri" id="cgo">대진표 확인하기</button>';
      act.querySelector("#cgo").onclick = function () { close(); ui.round = 0; ui.view = "list"; if (ui.page === "bracket") render(); else location.hash = href("bracket"); window.scrollTo(0, 0); };
      burst();
    } else if (r1.status === "noop") {
      st.className = "cer-save err"; st.textContent = "그사이 다른 곳에서 추첨했어요. 기존 대진을 그대로 둬요.";
      act.innerHTML = '<button class="btn" id="ccl">닫기</button>';
      act.querySelector("#ccl").onclick = close;
    } else {
      st.className = "cer-save err"; st.textContent = "저장하지 못했어요";
      act.innerHTML = '<button class="btn pri" id="cre">다시 저장</button><button class="btn ghost" id="ccl">닫기 (저장 안 됨)</button>';
      act.querySelector("#cre").onclick = attempt;
      act.querySelector("#ccl").onclick = close;
    }
  }
  attempt();
}

/* ---------------- map·seed draw ---------------- */
// Shuffles every card of the round on the bracket page, then lays the result down card by card.
function setCardSeed(card, map, first) {
  var m = card.querySelector(".mc-map"); if (m) m.textContent = "맵 " + map;
  ["a", "b"].forEach(function (s) {
    var sd = card.querySelector(".mc-t." + s + " .sd");
    if (!sd) return;
    sd.textContent = (first === s ? 1 : 2) + "시드"; sd.classList.toggle("one", first === s);
  });
}
async function shuffleMapSeed(r, fresh) {
  var cards = Array.prototype.slice.call(document.querySelectorAll('.mc[data-k^="' + r + '-"]'));
  if (!cards.length) return;
  cards.forEach(function (c) { c.classList.remove("placed"); c.classList.add("shuf"); });
  function spin() {
    cards.forEach(function (c) { if (c.classList.contains("shuf")) setCardSeed(c, r === F.finalRound ? finalMaps().join(" / ") : S.maps[Math.floor(Math.random() * S.maps.length)], Math.random() < 0.5 ? "a" : "b"); });
  }
  spin();
  var timer = setInterval(spin, 70);
  await sleep(1300);
  var step = Math.max(28, Math.min(110, 1600 / cards.length));
  for (var i = 0; i < cards.length; i++) {
    var c = cards[i], v = fresh[c.dataset.k];
    c.classList.remove("shuf");
    if (v) setCardSeed(c, mapText(v), v.first);
    c.classList.add("placed");
    await sleep(step);
  }
  clearInterval(timer);
  await sleep(350);
}
async function msDraw(r) {
  if (animating) return;
  if (roundHasMapSeed(state, r) && !(await confirmDlg(F.labels[r] + " 맵·시드 다시 뽑기", "기존 배정이 사라져요.", "다시 뽑기", true))) return;
  ui.round = r; ui.view = "list"; ui.sel = null; render();
  var fresh = generateMapSeed(r);
  animating = true;
  try { await shuffleMapSeed(r, fresh); } finally { animating = false; }
  var r1 = await save(function (ns) { Object.keys(fresh).forEach(function (k) { ns.mapSeed[k] = fresh[k]; }); ns.mapSeedAt = new Date().toISOString(); return ns; }, "맵·시드");
  if (r1.status === "ok") { burst(); toastUndo(F.labels[r] + " 맵·시드를 배정했어요"); }
}
