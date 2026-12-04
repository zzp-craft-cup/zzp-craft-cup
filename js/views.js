/* 절크컵 — views: header, pages, match/team drawer (read side). */
"use strict";

/* Sentences shown to visitors. Labels/buttons are inline. */
var COPY = {
  noMatchesYet: "추첨 전",
  noStats: "아직 입력된 기록이 없어요.",
  noNotices: "등록된 공지가 없어요.",
  noRules: "등록된 규정이 없어요.",
  noUpcoming: "예정된 경기가 없어요.",
  noTeams: "아직 등록된 팀이 없어요.",
  noSearch: "검색 결과가 없어요.",
};

var ui = {
  page: "home", round: null, view: "list", statBy: "kills", statRound: "all", teamQ: "",
  sel: null, adminTab: "todo", gameIdx: 0, dirty: false,
};
var PAGES = [
  { id: "home", label: "홈" },
  { id: "bracket", label: "대진표" },
  { id: "schedule", label: "일정", feature: "schedule" },
  { id: "stats", label: "기록" },
  { id: "teams", label: "참가팀" },
  { id: "info", label: "공지·규정", feature: "info" },
];
function pageOn(p) { return !p.feature || S.features[p.feature]; }
function href(page, sid) {
  sid = sid || S.id;
  return "#/" + (sid === LIVE_SEASON ? "" : sid + "/") + page;
}

/* ---------------- bits ---------------- */
function tName(id, st) {
  if (!id) return '<span class="tbd">미정</span>';
  return esc(teamName(id, st));
}
function scoreCell(m) {
  var sc = scorePair(m);
  if (sc) return '<span class="sc num"><b' + (m.winner === "a" ? ' class="w"' : "") + ">" + sc[0] + "</b><em>:</em><b" + (m.winner === "b" ? ' class="w"' : "") + ">" + sc[1] + "</b></span>";
  if (m.winner && m.bye) return '<span class="sc">부전승</span>';
  if (m.winner) return '<span class="sc">승</span>';
  return '<span class="sc pend">VS</span>';
}
function whenText(sc) {
  if (!sc) return "";
  return fmtMd(sc.date) + (sc.time ? " " + sc.time : "");
}
function matchRow(m, st, opts) {
  opts = opts || {};
  var aw = m.winner === "a", bw = m.winner === "b";
  var sc = schedOf(st, m.r, m.i), meta = "";
  if (!m.winner && sc) meta = '<span class="meta on num">' + whenText(sc) + "</span>";
  else meta = '<span class="meta"></span>';
  function side(id, lose, right) {
    var cls = "t" + (right ? " r" : "") + (!id ? " tbd" : lose ? " l" : m.winner ? " w" : "") + (opts.mine && id === opts.mine ? " mine" : "");
    return '<span class="' + cls + '">' + tName(id, st) + "</span>";
  }
  var sel = ui.sel && ui.sel.type === "match" && ui.sel.key === m.key ? " sel" : "";
  return '<div class="m num' + sel + '" data-act="open-match" data-k="' + m.key + '">'
    + '<span class="no">M' + pad2(m.no) + "</span>"
    + side(m.a, bw, true) + scoreCell(m) + side(m.b, aw, false)
    + (opts.noMeta ? "" : meta) + "</div>";
}
// One match as its own card: header (no · map · when), two team halves, score/VS in the middle.
function matchCard(m, st) {
  var ms = mapSeedOf(st, m.r, m.i), sc = schedOf(st, m.r, m.i), pr = scorePair(m);
  function side(id, s) {
    var cls = "mc-t " + s + (!id ? " tbd" : m.winner ? (m.winner === s ? " w" : " l") : "");
    var seed = ms ? (ms.first === s ? 1 : 2) : 0;
    return '<div class="' + cls + '"><span class="sd' + (seed === 1 ? " one" : "") + '">' + (seed ? seed + "시드" : "") + '</span><span class="nm">' + tName(id, st) + "</span></div>";
  }
  var mid = pr ? '<b' + (m.winner === "a" ? ' class="w"' : "") + ">" + pr[0] + "</b><em>:</em><b" + (m.winner === "b" ? ' class="w"' : "") + ">" + pr[1] + "</b>"
    : m.winner ? "<small>" + (m.bye ? "부전승" : "승") + "</small>" : '<span class="vs">VS</span>';
  var stat = m.winner ? '<span class="chip">종료</span>' : sc ? '<span class="chip g">' + whenText(sc) + "</span>" : "";
  var sel = ui.sel && ui.sel.type === "match" && ui.sel.key === m.key ? " sel" : "";
  return '<div class="mc num' + sel + (m.winner ? " done" : "") + '" data-act="open-match" data-k="' + m.key + '">'
    + '<div class="mc-h"><span class="no">M' + pad2(m.no) + '</span><span class="mc-map">' + (ms ? "맵 " + esc(ms.map) : "") + '</span><span class="sp"></span>' + stat + "</div>"
    + '<div class="mc-b">' + side(m.a, "a") + '<div class="mc-mid">' + mid + "</div>" + side(m.b, "b") + "</div></div>";
}
function matchCards(r, st) {
  return '<div class="mcs">' + roundMatches(r, st).map(function (m) { return matchCard(m, st); }).join("") + "</div>";
}
function roundStats(r, st) {
  var ms = roundMatches(r, st);
  var done = ms.filter(function (m) { return m.winner; }).length;
  var sched = ms.filter(function (m) { return !m.winner && schedOf(st, m.r, m.i); }).length;
  return { total: ms.length, done: done, left: ms.length - done, sched: sched };
}
function rtabs(st, cur) {
  var out = '<div class="rtabs">';
  for (var r = 0; r <= F.finalRound; r++) {
    var rs = roundStats(r, st), pct = st.drawn ? Math.round((rs.done / rs.total) * 100) : 0;
    out += '<button class="' + (r === cur ? "on" : "") + '" data-act="round" data-r="' + r + '">' + F.labels[r] + '<i><b style="width:' + pct + '%"></b></i></button>';
  }
  return out + "</div>";
}
function periodText(p) {
  if (!p || (!p.start && !p.end)) return "";
  return (p.start ? fmtMd(p.start) : "") + " ~ " + (p.end ? fmtMd(p.end) : "");
}
function upcoming(st, limit) {
  var out = [], today = todayYmd();
  for (var r = 0; r <= F.finalRound; r++) {
    roundMatches(r, st).forEach(function (m) {
      var sc = schedOf(st, r, m.i);
      if (!m.winner && sc && sc.date >= today) out.push({ m: m, sc: sc });
    });
  }
  out.sort(function (x, y) { return (x.sc.date + (x.sc.time || "99")).localeCompare(y.sc.date + (y.sc.time || "99")); });
  return limit ? out.slice(0, limit) : out;
}
function upRow(x, st) {
  return '<div class="up" data-act="open-match" data-k="' + x.m.key + '"><div class="d num">' + fmtMd(x.sc.date) + "<small>" + (x.sc.time || "시간 미정") + "</small></div>"
    + '<div class="vs">' + tName(x.m.a, st) + "<em>vs</em>" + tName(x.m.b, st) + "</div></div>";
}
function sortedNotices(st) {
  return st.notices.filter(function (n) { return n && n.title; }).slice().sort(function (a, b) {
    if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
    return String(b.date || "").localeCompare(String(a.date || ""));
  });
}

/* ---------------- header / footer ---------------- */
function headerHtml() {
  var nav = PAGES.filter(pageOn).map(function (p) {
    return '<a href="' + href(p.id) + '" class="' + (ui.page === p.id ? "on" : "") + '">' + p.label + "</a>";
  }).join("");
  if (isAdmin && !S.archived) nav += '<a href="#/admin" class="' + (ui.page === "admin" ? "on" : "") + '">관리</a>';
  var seg = SEASON_ORDER.map(function (sid) {
    var pg = ui.page === "admin" ? "home" : ui.page;
    var target = SEASONS[sid], p = PAGES.filter(function (x) { return x.id === pg; })[0];
    if (p && p.feature && !target.features[p.feature]) pg = "home";
    return '<a href="' + href(pg, sid) + '" class="' + (S.id === sid ? "on" : "") + '">' + SEASONS[sid].label + "</a>";
  }).join("");
  var pill = isAdmin && !S.archived ? '<a class="admin-pill" id="savepill" href="#/admin"><i></i>관리자</a>' : "";
  return '<header class="hd"><div class="hd-in">'
    + '<a class="brand" href="' + href("home") + '"><img src="assets/logo.png" alt="절크컵"></a>'
    + '<nav class="nav">' + nav + "</nav>"
    + '<div class="hd-r">' + pill + '<div class="seg">' + seg + "</div></div>"
    + "</div></header>";
}
function footerHtml() {
  return '<footer class="ft"><div class="ft-in"><span>ZZP CRAFT CUP</span><a href="' + YOUTUBE_URL + '" target="_blank" rel="noopener">YouTube</a><span class="sp"></span>'
    + (isAdmin ? '<a href="#" data-act="logout">로그아웃</a>' : '<a href="#/admin">관리자</a>') + "</div></footer>";
}

/* ---------------- hero (S1 logo + gun effect) ---------------- */
function heroBadgeSvg(){
  var ticks = "";
  for(var a=0; a<360; a+=15){
    var rad = a*Math.PI/180;
    var x1 = (150+119*Math.cos(rad)).toFixed(1), y1 = (150+119*Math.sin(rad)).toFixed(1);
    var x2 = (150+128*Math.cos(rad)).toFixed(1), y2 = (150+128*Math.sin(rad)).toFixed(1);
    ticks += '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="rgba(57,209,90,0.22)" stroke-width="1"/>';
  }
  return '<svg width="280" height="280" viewBox="0 0 300 300" fill="none">'
    + '<circle cx="150" cy="150" r="128" stroke="rgba(57,209,90,0.30)" stroke-width="1"/>'
    + '<circle cx="150" cy="150" r="108" stroke="rgba(178,181,150,0.2)" stroke-width="1" stroke-dasharray="3 7"/>'
    + ticks
    + '<path d="M150 42v216M42 150h216" stroke="rgba(57,209,90,0.10)" stroke-width="1"/>'
    + '</svg>';
}
function bulletHoleSvg(n){
  var gid = "bhHalo" + n;
  return '<svg viewBox="0 0 100 100">'
    + '<defs><radialGradient id="'+gid+'" cx="50%" cy="50%" r="50%">'
    +   '<stop offset="0%" stop-color="rgba(50,50,50,0.55)"/>'
    +   '<stop offset="55%" stop-color="rgba(110,110,110,0.26)"/>'
    +   '<stop offset="100%" stop-color="rgba(110,110,110,0)"/>'
    + '</radialGradient></defs>'
    + '<ellipse cx="50" cy="50" rx="46" ry="42" fill="url(#'+gid+')"/>'
    + '<path d="M50 14 L60 28 L78 18 L68 38 L88 40 L66 50 L84 64 L60 56 L64 82 L48 60 L34 84 L32 58 L12 68 L28 48 L10 34 L32 40 L22 16 L42 34 Z" fill="#0a0a0a"/>'
    + '<path d="M18 26 L26 18 L22 30 Z" fill="#0c0c0c" opacity="0.85"/>'
    + '<path d="M82 26 L90 32 L78 34 Z" fill="#0c0c0c" opacity="0.85"/>'
    + '<path d="M76 78 L86 86 L72 84 Z" fill="#0c0c0c" opacity="0.8"/>'
    + '<path d="M50 50 L14 22 M50 50 L86 20 M50 50 L10 62 M50 50 L90 58 M50 50 L44 92 M50 50 L62 94" stroke="#161616" stroke-width="1.3" opacity="0.5"/>'
    + '</svg>';
}

/* ---------------- render pieces ---------------- */

function heroHtml() {
  return '<section class="hero"><div class="hero-logo-wrap">'
    + '<span class="hero-badge"><span class="reticle-seek">' + heroBadgeSvg() + "</span></span>"
    + '<img class="hero-logo" src="assets/logo.png" alt="절크컵">'
    + '<span class="impact-flash flash-1"></span><span class="impact-flash flash-2"></span><span class="impact-flash flash-3"></span>'
    + '<span class="bullet-hole hole-1">' + bulletHoleSvg(1) + "</span>"
    + '<span class="bullet-hole hole-2">' + bulletHoleSvg(2) + "</span>"
    + '<span class="bullet-hole hole-3">' + bulletHoleSvg(3) + "</span>"
    + '</div><div class="hero-en">2026 ZZP CRAFT CUP</div></section>';
}

/* ---------------- home ---------------- */
function viewHome(st) {
  var ph = phase(st), champ = championOf(st), cur = currentRound(st);

  var main;
  if (!st.drawn) {
    var ids = registeredIds(st);
    main = '<div class="card"><div class="card-h"><h3>참가팀</h3><a class="more" href="' + href("teams") + '">전체 보기 ›</a></div>'
      + (ids.length ? '<div class="card-b"><div class="tgrid">' + ids.slice(0, 12).map(function (id) { return teamCard(id, st); }).join("") + "</div></div>"
        : '<div class="empty">' + COPY.noTeams + "</div>")
      + "</div>";
  } else {
    var r0 = ui.round == null ? cur : ui.round;
    var rs = roundStats(r0, st), p = periodOf(st, r0);
    main = '<div class="card">' + rtabs(st, r0)
      + '<div class="rinfo num"><span>' + F.labels[r0] + "</span>" + (periodText(p) ? "<span>" + periodText(p) + "</span>" : "")
      + '<span class="sp"></span><span>' + rs.done + " / " + rs.total + " 종료</span></div>"
      + matchCards(r0, st) + "</div>";
  }

  var side = [];
  function first(h) { return h.replace('<div class="card', '<div class="card first'); }
  if (champ) {
    var fm = getMatch(F.finalRound, 0, st), fs = scorePair(fm);
    side.push(first('<div class="card"><div class="champ"><div class="cup">1</div><div><div class="n">' + esc(teamName(champ, st)) + '</div><div class="s num">' + S.label + " 우승" + (fs ? " · 결승 " + fs[0] + " : " + fs[1] : "") + "</div></div></div></div>"));
  }
  if (ph.key === "live") side.push(first(deadlineCard(st, cur)));
  if (S.features.schedule && st.drawn && !champ) {
    var ups = upcoming(st, 5);
    side.push(first('<div class="card"><div class="card-h"><h3>다가오는 경기</h3><a class="more" href="' + href("schedule") + '">일정 ›</a></div>'
      + (ups.length ? ups.map(function (x) { return upRow(x, st); }).join("") + '<div style="height:8px"></div>' : '<div class="empty">' + COPY.noUpcoming + "</div>") + "</div>"));
  }
  if (!st.drawn && S.features.schedule) side.push(periodsCard(st));
  if (S.features.info) {
    var ns = sortedNotices(st).slice(0, 3);
    if (ns.length) side.push('<div class="card"><div class="card-h"><h3>공지</h3><a class="more" href="' + href("info") + '">전체 ›</a></div>'
      + ns.map(function (n) { return '<a class="nt-mini" href="' + href("info") + '"><div class="tt">' + (n.pinned ? '<span class="chip g">고정</span> ' : "") + esc(n.title) + '</div><div class="dd num">' + esc(n.date || "") + "</div></a>"; }).join("") + "</div>");
  }

  return heroHtml() + '<div class="grid2 home"><div class="col">' + main + '</div><div class="col">' + side.join("") + "</div></div>";
}
function deadlineCard(st, r) {
  var p = periodOf(st, r), rs = roundStats(r, st);
  var big = p && p.end ? dday(p.end) : "—";
  var urgent = p && p.end && daysUntil(p.end) <= 2;
  return '<div class="card"><div class="card-h"><h3>' + F.labels[r] + " 마감</h3></div>"
    + '<div class="dl num"><div class="big' + (urgent ? " urgent" : "") + '">' + big + "</div>"
    + '<div class="bar" style="margin-top:12px"><b style="width:' + Math.round((rs.done / rs.total) * 100) + '%"></b></div>'
    + '<div class="row"><span>기간</span><b>' + (periodText(p) || "미정") + "</b></div>"
    + '<div class="row"><span>남은 경기</span><b>' + rs.left + " / " + rs.total + "</b></div>"
    + '<div class="row"><span>일정 잡힌 경기</span><b>' + rs.sched + "</b></div>"
    + "</div></div>";
}
function periodsCard(st) {
  var rows = "";
  for (var r = 0; r <= F.finalRound; r++) {
    var p = periodOf(st, r);
    rows += '<div class="kv num" style="padding:8px 18px"><span>' + F.labels[r] + "</span><b>" + (periodText(p) || '<span class="faint">미정</span>') + "</b></div>";
  }
  return '<div class="card"><div class="card-h"><h3>라운드 일정</h3><a class="more" href="' + href("schedule") + '">일정 ›</a></div>'
    + rows + '<div style="height:8px"></div>' + "</div>";
}

/* ---------------- bracket ---------------- */
function viewBracket(st) {
  var head = '<div class="ph"><div><h1>대진표</h1></div>'
    + '<div class="ph-r"><div class="viewsw"><button class="' + (ui.view === "list" ? "on" : "") + '" data-act="view" data-v="list">목록</button><button class="' + (ui.view === "tree" ? "on" : "") + '" data-act="view" data-v="tree">트리</button></div></div></div>';
  var r0 = ui.round == null ? currentRound(st) : ui.round;
  var bar = drawBar(st, r0);
  if (!st.drawn) return head + bar + '<div class="card"><div class="empty">' + COPY.noMatchesYet + "</div></div>";
  if (ui.view === "tree") return head + bar + '<div class="card">' + treeHtml(st) + "</div>";
  var rs = roundStats(r0, st), p = periodOf(st, r0);
  return head + bar + '<div class="card">' + rtabs(st, r0)
    + '<div class="rinfo num"><span>' + F.labels[r0] + " · " + rs.total + "경기</span>" + (periodText(p) ? "<span>" + periodText(p) + (p.end ? " · " + dday(p.end) : "") + "</span>" : "")
    + '<span class="sp"></span><span>' + rs.done + " 종료 · " + rs.left + " 남음</span></div>"
    + matchCards(r0, st) + "</div>";
}
// Draw and map·seed controls, shown on the bracket page to admins only.
function drawBar(st, r) {
  if (!canEdit()) return "";
  var b = [];
  if (!st.drawn) b.push('<button class="btn pri" data-act="draw-run">대진 추첨</button>');
  else {
    if (ui.view !== "tree") {
      var has = roundHasMapSeed(st, r);
      b.push('<button class="btn sm pri" data-act="ms-draw" data-r="' + r + '">' + F.labels[r] + " 맵·시드 " + (has ? "다시 뽑기" : "뽑기") + "</button>");
      if (has) b.push('<button class="btn sm" data-act="ms-reset" data-r="' + r + '">' + F.labels[r] + " 맵·시드 초기화</button>");
      b.push('<span class="sp"></span>');
    }
    b.push('<button class="btn sm" data-act="draw-run">다시 추첨</button>', '<button class="btn sm danger" data-act="draw-reset">대진 초기화</button>', '<button class="btn sm ghost" data-act="results-reset">경기 결과 모두 지우기</button>');
  }
  return '<div class="adm-bar"><span class="lbl">운영</span>' + b.join("") + "</div>";
}
function treeHtml(st) {
  var cols = "";
  for (var r = 0; r <= F.finalRound; r++) {
    cols += '<div class="tcol' + (r === F.finalRound ? " final" : "") + '"><h4>' + F.labels[r] + '</h4><div class="tcol-b">';
    roundMatches(r, st).forEach(function (m) {
      var sc = scorePair(m) || [], sel = ui.sel && ui.sel.key === m.key ? " sel" : "";
      function line(id, side, v) {
        var cls = !id ? "tbd" : m.winner ? (m.winner === side ? "w" : "l") : "";
        return '<div><span class="' + cls + '">' + tName(id, st) + "</span><b>" + (v == null ? "" : v) + "</b></div>";
      }
      cols += '<div class="tm num' + sel + '" data-act="open-match" data-k="' + m.key + '">' + line(m.a, "a", sc[0]) + line(m.b, "b", sc[1]) + "</div>";
    });
    cols += "</div></div>";
  }
  return '<div class="tree"><div class="tree-in">' + cols + "</div></div>";
}

/* ---------------- schedule ---------------- */
function viewSchedule(st) {
  var cur = currentRound(st), rows = "";
  for (var r = 0; r <= F.finalRound; r++) {
    var p = periodOf(st, r), rs = roundStats(r, st);
    var isDone = st.drawn && rs.left === 0, isNow = st.drawn && r === cur && !championOf(st);
    rows += '<div class="rp num' + (isNow ? " now" : "") + (isDone ? " done" : "") + '">'
      + '<div class="top"><span class="rl">' + F.labels[r] + '</span><span class="dd">' + (isDone ? '<span class="chip">종료</span>' : p && p.end ? (daysUntil(p.end) < 0 ? '<span class="chip bad">마감</span>' : dday(p.end)) : "") + "</span></div>"
      + '<div class="pd' + (periodText(p) ? "" : " none") + '">' + (periodText(p) || "기간 미정") + "</div>"
      + '<div class="bar"><b style="width:' + (st.drawn ? Math.round((rs.done / rs.total) * 100) : 0) + '%"></b></div>'
      + "</div>";
  }
  var list = [];
  for (var rr = 0; rr <= F.finalRound; rr++) {
    roundMatches(rr, st).forEach(function (m) { var sc = schedOf(st, rr, m.i); if (sc) list.push({ m: m, sc: sc }); });
  }
  list.sort(function (x, y) { return (x.sc.date + (x.sc.time || "99")).localeCompare(y.sc.date + (y.sc.time || "99")); });
  var today = todayYmd(), groups = {}, order = [];
  list.forEach(function (x) { if (!groups[x.sc.date]) { groups[x.sc.date] = []; order.push(x.sc.date); } groups[x.sc.date].push(x); });
  var days = order.map(function (d) {
    return '<div class="daygrp"><h4 class="num' + (d < today ? " past" : "") + '">' + fmtMd(d) + (d === today ? " · 오늘" : "") + "</h4>"
      + groups[d].map(function (x) {
        var m = x.m;
        return '<div class="sr num" data-act="open-match" data-k="' + m.key + '"><span class="tm2">' + (x.sc.time || "—") + '</span><span class="rd">' + F.labels[m.r] + "</span>"
          + '<span class="t r' + (m.winner === "b" ? " l" : m.winner ? " w" : "") + '">' + tName(m.a, st) + "</span>"
          + scoreCell(m)
          + '<span class="t' + (m.winner === "a" ? " l" : m.winner ? " w" : "") + '">' + tName(m.b, st) + "</span></div>";
      }).join("") + "</div>";
  }).join("");
  var side = st.drawn && cur >= 0 && !championOf(st) ? deadlineCard(st, cur) : "";
  return '<div class="ph"><div><h1>일정</h1></div></div>'
    + '<div class="rps">' + rows + "</div>"
    + '<div class="grid2"><div class="col"><div class="card"><div class="card-h"><h3>경기 일정</h3></div>'
    + (days || '<div class="empty">' + COPY.noUpcoming + "</div>") + "</div></div>"
    + '<div class="col">' + side + "</div></div>";
}

/* ---------------- stats ---------------- */
function viewStats(st) {
  var onlyR = ui.statRound === "all" ? null : +ui.statRound;
  var rows = sortRows(statRows(st, onlyR), ui.statBy);
  var pills = '<div class="pills"><button class="' + (ui.statRound === "all" ? "on" : "") + '" data-act="stat-round" data-r="all">전체</button>'
    + F.labels.map(function (l, r) { return '<button class="' + (String(r) === String(ui.statRound) ? "on" : "") + '" data-act="stat-round" data-r="' + r + '">' + l + "</button>"; }).join("") + "</div>";
  var by = '<div class="viewsw"><button class="' + (ui.statBy === "kills" ? "on" : "") + '" data-act="stat-by" data-v="kills">킬</button><button class="' + (ui.statBy === "dmg" ? "on" : "") + '" data-act="stat-by" data-v="dmg">딜량</button></div>';
  var body = rows.length
    ? '<div class="tbl-wrap"><table class="tbl num"><thead><tr><th>#</th><th>선수</th><th class="r hm">경기</th><th class="r">킬</th><th class="r">딜량</th><th class="r hm">평균 딜</th></tr></thead><tbody>'
      + rows.slice(0, 100).map(function (p, i) {
        return '<tr class="' + (i < 3 ? "top" : "") + '"><td class="p">' + (i + 1) + '</td><td><div class="nn">' + esc(p.nick) + '</div><div class="tt">' + esc(teamName(p.teamId, st)) + "</div></td>"
          + '<td class="r off hm">' + p.games + '</td><td class="r ' + (ui.statBy === "kills" ? "on" : "off") + '">' + p.kills + '</td><td class="r ' + (ui.statBy === "dmg" ? "on" : "off") + '">' + p.dmg.toLocaleString() + '</td><td class="r off hm">' + Math.round(p.dmg / Math.max(1, p.games)).toLocaleString() + "</td></tr>";
      }).join("") + "</tbody></table></div>"
    : '<div class="empty">' + COPY.noStats + "</div>";
  var unit = ui.statBy === "kills" ? "킬" : "딜";
  var podium = rows.length >= 3 ? '<div class="podium num">' + rows.slice(0, 3).map(function (p, i) {
    var v = ui.statBy === "kills" ? p.kills : p.dmg.toLocaleString();
    return '<div class="pod p' + (i + 1) + '"><div class="rkn">' + (i + 1) + '위</div><div style="min-width:0"><div class="nn">' + esc(p.nick) + '</div><div class="tt">' + esc(teamName(p.teamId, st)) + '</div></div><div class="vv">' + v + "<small>" + unit + "</small></div></div>";
  }).join("") + "</div>" : "";
  return '<div class="ph"><div><h1>기록</h1></div><div class="ph-r">' + by + "</div></div>"
    + '<div class="filters" style="margin-bottom:20px">' + pills + "</div>"
    + podium + '<div class="card">' + body + "</div>";
}

/* ---------------- teams ---------------- */
function teamCard(id, st) {
  var t = teamOf(id, st), stt = teamStatus(String(id), st);
  var chip = stt.key === "champion" ? '<span class="chip gold">우승</span>'
    : stt.key === "out" ? '<span class="chip">' + F.labels[stt.round] + " 탈락</span>"
    : stt.key === "alive" ? '<span class="chip g">' + F.labels[stt.round] + "</span>" : "";
  var ps = (t.players || []).filter(function (p) { return p.nick; }).map(function (p) {
    return p.role === "팀장" ? "<b>" + esc(p.nick) + "</b>" : esc(p.nick);
  }).join(" · ");
  return '<div class="tc' + (stt.key === "out" ? " out" : "") + '" data-act="open-team" data-id="' + id + '">'
    + '<div class="top"><span class="nm">' + esc(t.name) + "</span>" + chip + "</div>"
    + '<div class="ps">' + (ps || '<span class="faint">—</span>') + "</div></div>";
}
function viewTeams(st) {
  var q = ui.teamQ.trim().toLowerCase();
  var ids = registeredIds(st).filter(function (id) {
    if (!q) return true;
    var t = teamOf(id, st);
    return (t.name + " " + (t.players || []).map(function (p) { return p.nick || ""; }).join(" ")).toLowerCase().indexOf(q) >= 0;
  });
  var total = registeredIds(st).length;
  return '<div class="ph"><div><h1>참가팀</h1><div class="sub num">' + total + " / " + S.teams + "팀</div></div>"
    + '<div class="ph-r"><input class="in search" id="teamq" placeholder="팀명·닉네임 검색" value="' + esc(ui.teamQ) + '"></div></div>'
    + (ids.length ? '<div class="tgrid">' + ids.map(function (id) { return teamCard(id, st); }).join("") + "</div>"
      : '<div class="card"><div class="empty">' + (total ? COPY.noSearch : COPY.noTeams) + "</div></div>");
}

/* ---------------- notices & rules ---------------- */
function viewInfo(st) {
  var ed = canEdit();
  var ns = sortedNotices(st);
  var notices = ns.length ? ns.map(function (n) {
    return '<article class="nt"><div class="hh">' + (n.pinned ? '<span class="chip g">고정</span>' : "") + "<h3>" + esc(n.title) + '</h3><span class="dd num">' + esc(n.date || "") + "</span></div>"
      + '<div class="bd">' + richText(n.body) + "</div>"
      + (ed ? '<div class="ad"><button class="btn sm" data-act="notice-edit" data-id="' + esc(n.id) + '">수정</button><button class="btn sm ghost" data-act="notice-del" data-id="' + esc(n.id) + '">삭제</button></div>' : "")
      + "</article>";
  }).join("") : '<div class="empty">' + COPY.noNotices + "</div>";
  var rules = st.rules.length ? '<ol class="rules">' + st.rules.map(function (r, i) {
    return "<li><div><h4>" + esc(r.title) + '</h4><div class="bd">' + richText(r.body) + "</div></div>"
      + (ed ? '<div class="ad"><button class="x" data-act="rule-move" data-i="' + i + '" data-d="-1" title="위로">↑</button><button class="x" data-act="rule-move" data-i="' + i + '" data-d="1" title="아래로">↓</button><button class="btn sm" data-act="rule-edit" data-i="' + i + '">수정</button><button class="btn sm ghost" data-act="rule-del" data-i="' + i + '">삭제</button></div>' : "<span></span>")
      + "</li>";
  }).join("") + "</ol>" : '<div class="empty">' + COPY.noRules + "</div>";
  return '<div class="ph"><div><h1>공지·규정</h1></div></div>'
    + '<div class="grid2 half">'
    + '<div class="card"><div class="card-h"><h3>공지</h3>' + (ed ? '<button class="btn sm pri" data-act="notice-edit">공지 추가</button>' : "") + "</div>" + notices + "</div>"
    + '<div class="card"><div class="card-h"><h3>규정</h3>' + (ed ? '<button class="btn sm pri" data-act="rule-edit">규정 추가</button>' : "") + "</div>" + rules + "</div>"
    + "</div>";
}

/* ---------------- drawer: match ---------------- */
function drawerMatch(st, key) {
  var p = key.split("-"), r = +p[0], i = +p[1];
  if (!(r >= 0 && r <= F.finalRound && i >= 0 && i < F.counts[r])) return "";
  var m = getMatch(r, i, st), sc = scorePair(m), sched = schedOf(st, r, i), ms = mapSeedOf(st, r, i);
  var head = '<div class="dh"><span class="t num">' + F.labels[r] + " · M" + pad2(m.no) + '</span><button class="x" data-act="close" aria-label="닫기">×</button></div>';
  var big = sc ? '<div class="big num">' + sc[0] + "<em>:</em>" + sc[1] + "</div>"
    : m.winner && m.bye ? '<div class="big vs0">부전승</div>' : '<div class="big vs0">VS</div>';
  function tn(id, side, right) {
    var cls = "tn" + (right ? " r" : "") + (!id ? " tbd" : m.winner && m.winner !== side ? " lose" : m.winner ? " win" : "");
    return '<div class="' + cls + '">' + tName(id, st) + "</div>";
  }
  var chips = [];
  if (m.winner) chips.push('<span class="chip">종료</span>');
  else if (sched) chips.push('<span class="chip g num">' + whenText(sched) + "</span>");
  if (ms) chips.push('<span class="chip num">맵 ' + esc(ms.map) + "</span>", '<span class="chip">1번 시드 · ' + esc(teamName(ms.first === "a" ? m.a : m.b, st) || "") + "</span>");

  var body = '<div class="dvs">' + tn(m.a, "a", true) + big + tn(m.b, "b", false) + "</div>"
    + (chips.length ? '<div class="dmeta">' + chips.join("") + "</div>" : "");

  // info
  var info = '<div class="sec"><div class="kv"><span>라운드 기간</span><b class="num">' + (periodText(periodOf(st, r)) || "미정") + "</b></div>"
    + '<div class="kv"><span>경기 일정</span><b class="num">' + (sched ? whenText(sched) : "미정") + "</b></div></div>";
  body += info;

  if (m.isFinal && m.games && m.games.length) {
    body += '<div class="sec"><div class="sec-h"><span>게임</span></div><div class="games num">'
      + m.games.map(function (g, gi) { return '<span class="' + g + '">' + (gi + 1) + "게임 · " + esc(teamName(g === "a" ? m.a : m.b, st)) + "</span>"; }).join("") + "</div></div>";
  }
  var tot = matchPlayerTotals(m);
  if (tot.a.length || tot.b.length) {
    var mx = Math.max.apply(null, [1].concat(tot.a.concat(tot.b).map(function (x) { return x.dmg; })));
    function side(list, id, won) {
      if (!list.length) return "";
      return '<div class="sec"><div class="sec-h"><span>' + esc(teamName(id, st)) + "</span><span>킬 · 딜량</span></div>"
        + list.sort(function (x, y) { return y.dmg - x.dmg; }).map(function (x) {
          return '<div class="pl num' + (won ? "" : " lb") + '"><span>' + esc(x.nick) + '</span><span class="k">' + x.kills + '</span><span class="d">' + x.dmg.toLocaleString() + '</span><div class="bar"><b style="width:' + (x.dmg / mx) * 100 + '%"></b></div></div>';
        }).join("") + "</div>";
    }
    body += side(tot.a, m.a, m.winner !== "b") + side(tot.b, m.b, m.winner !== "a");
  }
  if (canEdit()) body += adminMatchEditor(st, m);
  return head + '<div class="db">' + body + "</div>";
}

/* ---------------- drawer: team ---------------- */
function drawerTeam(st, id) {
  var t = teamOf(id, st), stt = teamStatus(String(id), st), path = teamPath(String(id), st);
  var chip = stt.key === "champion" ? '<span class="chip gold">우승</span>' : stt.key === "out" ? '<span class="chip">' + F.labels[stt.round] + " 탈락</span>" : stt.key === "alive" ? '<span class="chip g">' + F.labels[stt.round] + " 진행 중</span>" : "";
  var players = (t.players || []).filter(function (p) { return p.nick; }).map(function (p) {
    return '<div class="kv"><span>' + esc(p.role === "후보" ? "후보" : p.role) + "</span><b>" + esc(p.nick) + (canEdit() && p.uid ? ' <span class="faint num" style="font-weight:400">' + esc(p.uid) + "</span>" : "") + "</b></div>";
  }).join("");
  var pathHtml = path.length ? '<div class="sec"><div class="sec-h"><span>경기</span></div><div class="path">'
    + path.map(function (x) { return matchRow(x.m, st, { mine: String(id), noMeta: true }); }).join("") + "</div></div>" : "";
  var head = '<div class="dh"><span class="t">참가팀</span><button class="x" data-act="close" aria-label="닫기">×</button></div>';
  return head + '<div class="db"><div style="display:flex;align-items:center;gap:10px;margin:18px 0 4px"><h2 style="margin:0;font-size:22px">' + esc(t.name) + "</h2>" + chip + "</div>"
    + '<div class="sec"><div class="sec-h"><span>선수</span></div>' + (players || '<div class="faint">—</div>') + "</div>"
    + (canEdit() && t.note ? '<div class="sec"><div class="sec-h"><span>운영 메모</span></div><div class="memo">' + esc(t.note) + "</div></div>" : "")
    + pathHtml
    + (canEdit() ? '<div class="ed-act"><button class="btn sm" data-act="team-edit" data-id="' + id + '">팀 정보 수정</button></div>' : "")
    + "</div>";
}
