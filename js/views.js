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
  bk: null, bkTeam: null, bkQ: "", bkFocus: null, schedDay: null, statQ: "", statTeam: "", ruleQ: "", slide: "",
};
var PAGES = [
  { id: "home", label: "홈" },
  { id: "bracket", label: "대진표" },
  { id: "schedule", label: "일정", feature: "schedule" },
  { id: "stats", label: "기록" },
  { id: "teams", label: "참가팀" },
  { id: "info", label: "공지·FAQ", feature: "info" },
  { id: "rules", label: "규정", feature: "info" },
];
function pageOn(p) { return !p.feature || S.features[p.feature]; }
function href(page, sid) {
  sid = sid || S.id;
  return "#/" + (sid === LIVE_SEASON ? "" : sid + "/") + page;
}

/* ---------------- icons & emblems ---------------- */
var ICONS = {
  crate: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="m3 7.5 9 4.5 9-4.5M12 12v9M7.5 5.2l9 4.6"/>',
  scope: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>',
  mag: '<path d="M9 3h6v4H9zM8 7h8l-1 14H9z"/><path d="M9.5 11h5M9.3 15h5.4"/>',
  helmet: '<path d="M3.5 16a8.5 8.5 0 0 1 17 0v1.5h-17z"/><path d="M2 17.5h20M12 7.5V12M8 9l1.5 3M16 9l-1.5 3"/>',
  chute: '<path d="M2.5 10a9.5 7 0 0 1 19 0"/><path d="M2.5 10 12 19l9.5-9M8 10l4 9 4-9M2.5 10c1.6-1.2 3.6-1.2 5.5 0 1.3-1.2 2.6-1.2 4 0 1.4-1.2 2.7-1.2 4 0 1.9-1.2 3.9-1.2 5.5 0"/>',
  zone: '<circle cx="12" cy="12" r="9.5" stroke-dasharray="2.5 2.5"/><circle cx="14" cy="10.5" r="4.5"/>',
  hole: '<circle cx="12" cy="12" r="2.6"/><path d="M12 2.5v5.5M12 16v5.5M2.5 12H8M16 12h5.5M5.5 5.5 9 9M18.5 18.5 15 15M18.5 5.5 15 9M5.5 18.5 9 15"/>',
  live: '<circle cx="12" cy="12" r="2.4"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>',
  pin: '<path d="M12 21.5s-7-6.3-7-12a7 7 0 0 1 14 0c0 5.7-7 12-7 12z"/><circle cx="12" cy="9.5" r="2.5"/>',
  mega: '<path d="M3 9.5v5h3.5l9 5.5V4L6.5 9.5z"/><path d="M19 8.5a5 5 0 0 1 0 7M6.5 14.5 8 20h3l-1.2-5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20.5 20.5-4.9-4.9"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  crown: '<path d="m3 8 4.5 4.5L12 5l4.5 7.5L21 8l-2 11H5z"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v4M8 21h8M9 18h6"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  chevl: '<path d="m15 5-7 7 7 7"/>',
  chevd: '<path d="m5 9 7 7 7-7"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M17.5 13.6A6.5 6.5 0 0 1 21.5 20"/>',
  level: '<path d="M4 20V14M10 20V9M16 20V4M2.5 20h19"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  book: '<path d="M3.5 4.5H10a2.5 2.5 0 0 1 2 1 2.5 2.5 0 0 1 2-1h6.5v14H14a2 2 0 0 0-2 1.5 2 2 0 0 0-2-1.5H3.5z"/><path d="M12 5.5v14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  warn: '<path d="M12 3.5 22 20.5H2z"/><path d="M12 10v4.5M12 17.5v.5"/>',
};
function ic(n, cls) { return '<svg class="ic' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[n] || "") + "</svg>"; }
var EM_PAL = ["#5b8f6a", "#4f7f8f", "#8a6f4e", "#7d5f86", "#9a5f4a", "#5d7a4a", "#4c6c9a", "#8f7a3e", "#6b6f8a", "#7a4f5c", "#3f8178", "#8b5a3c"];
function hashStr(s) { var h = 7; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function initials(n) {
  var w = String(n).trim().split(/\s+/), d = w.filter(function (x) { return /^\d+$/.test(x); })[0];
  if (d) return d.slice(-2);
  if (/^[A-Za-z]/.test(n)) return (w[0][0] + (w[1] ? w[1][0] : w[0][1] || "")).toUpperCase();
  return Array.from(String(n).trim())[0] || "?";
}
function emColor(id, st) { return EM_PAL[hashStr(teamName(id, st)) % EM_PAL.length]; }
// A team's emblem: its picked template with the team name on the banner,
// or (no pick yet) the first letter on a shield in a colour fixed by its name.
function emblem(id, st, size, off) {
  if (!id) return '<i class="em tbd" style="--s:' + size + 'px" aria-hidden="true"></i>';
  var t = st.teams[String(id)];
  if (t && t.name && emblemValid(t.emblem)) {
    return '<i class="em img' + (off ? " off" : "") + '" style="--s:' + size + 'px">' + emblemSvg(t.emblem, t.name, size <= 64) + "</i>";
  }
  return '<i class="em' + (off ? " off" : "") + '" style="--s:' + size + "px;--c:" + emColor(id, st) + '" aria-hidden="true">' + esc(initials(teamName(id, st))) + "</i>";
}
function stateTag(stt) {
  if (stt.key === "champion") return '<span class="tag y">' + ic("crate") + "우승</span>";
  if (stt.key === "out") return '<span class="tag x">' + ic("hole") + F.labels[stt.round] + "</span>";
  if (stt.key === "alive") return '<span class="tag g">' + F.labels[stt.round] + " 진출</span>";
  return "";
}

/* ---------------- bits ---------------- */
function tName(id, st) {
  if (!id) return '<span class="tbd">미정</span>';
  return esc(teamName(id, st));
}
function scoreCell(m) {
  var sc = scorePair(m);
  if (sc) return '<span class="sc num"><b' + (m.winner === "a" ? ' class="w"' : "") + ">" + sc[0] + "</b><em>:</em><b" + (m.winner === "b" ? ' class="w"' : "") + ">" + sc[1] + "</b></span>";
  if (m.winner && (m.bye || m.forfeit)) return '<span class="sc">' + winWord(m) + "</span>";
  if (m.winner) return '<span class="sc">승</span>';
  return '<span class="sc pend">VS</span>';
}
function whenText(sc) {
  if (!sc) return "";
  return fmtMd(sc.date) + (sc.time ? " " + sc.time : "");
}
// One match as one strip: team | number · score · record cue | team. Winner half tinted.
// admin: tap a team in the bracket to record its win (not the final: that one goes game by game)
function qwOk(m) { return canEdit() && m.a && m.b && !m.isFinal; }
function qwCls(m) { return qwOk(m) ? " qw" : ""; }
function qwAttr(m, s) { return qwOk(m) ? ' data-act="quick-win" data-k="' + m.key + '" data-s="' + s + '"' : ""; }
function matchCard(m, st) {
  var ms = mapSeedOf(st, m.r, m.i), sc = schedOf(st, m.r, m.i), pr = scorePair(m), tot = matchPlayerTotals(m);
  function side(id, s) {
    var lose = m.winner && m.winner !== s;
    var cls = "mc-t " + s + (!id ? " tbd" : m.winner ? (m.winner === s ? " w" : " l") : "");
    var seed = ms ? (ms.first === s ? 1 : 2) : 0;
    return '<div class="' + cls + qwCls(m) + '"' + qwAttr(m, s) + ">" + emblem(id, st, 32, lose) + '<span class="sd' + (seed === 1 ? " one" : "") + '">' + (seed ? seed + "시드" : "") + '</span><span class="nm">' + tName(id, st) + "</span></div>";
  }
  var score = pr ? '<b' + (m.winner === "a" ? ' class="w"' : "") + ">" + pr[0] + "</b><em>:</em><b" + (m.winner === "b" ? ' class="w"' : "") + ">" + pr[1] + "</b>"
    : m.winner ? "<small>" + winWord(m) + "</small>" : '<span class="vs">VS</span>';
  var foot = tot.a.length || tot.b.length
    ? '<span class="foot rec"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13V8M8 13V3M13 13V6"/></svg>기록</span>'
    : !m.winner && sc ? '<span class="foot when">' + whenText(sc) + "</span>" : '<span class="foot"></span>';
  var sel = ui.sel && ui.sel.type === "match" && ui.sel.key === m.key ? " sel" : "";
  return '<div class="mc num' + sel + '" data-act="open-match" data-k="' + m.key + '">'
    + side(m.a, "a")
    + '<div class="mc-mid"><span class="no">M' + pad2(m.no) + '<span class="mc-map">' + (ms ? " · 맵 " + esc(mapText(ms)) : "") + "</span></span>"
    + '<span class="sc">' + score + "</span>" + foot + "</div>"
    + side(m.b, "b") + "</div>";
}
function matchCards(r, st) {
  return '<div class="mcs' + (F.counts[r] <= 4 ? " big" : "") + '">' + roundMatches(r, st).map(function (m) { return matchCard(m, st); }).join("") + "</div>";
}
function roundStats(r, st) {
  var ms = roundMatches(r, st);
  var done = ms.filter(function (m) { return m.winner; }).length;
  var sched = ms.filter(function (m) { return !m.winner && schedOf(st, m.r, m.i); }).length;
  return { total: ms.length, done: done, left: ms.length - done, sched: sched };
}
function rtabs(st, cur) {
  var out = '<div class="rtabs">', now = currentRound(st);
  for (var r = 0; r <= F.finalRound; r++) {
    var rs = roundStats(r, st), state = "", cls = r === cur ? "on" : "";
    if (st.drawn) {
      if (rs.left === 0) { state = "종료"; cls += " done"; }
      else if (r === now) { state = "진행 중 " + rs.done + "/" + rs.total; cls += " now"; }
      else state = "대기";
    }
    out += '<button class="' + cls + '" data-act="round" data-r="' + r + '">' + F.labels[r] + (state ? '<small class="num">' + state + "</small>" : "") + "</button>";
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
function sortedNotices(st) {
  return st.notices.filter(function (n) { return n && n.title; }).slice().sort(function (a, b) {
    if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
    return String(b.date || "").localeCompare(String(a.date || ""));
  });
}
function firstLine(s) { return String(s || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean)[0] || ""; }
// Finished matches with both teams, newest first (by match time when there is one).
function finishedMatches(st) {
  var list = [];
  for (var r = 0; r <= F.finalRound; r++) roundMatches(r, st).forEach(function (m) {
    if (m.winner && m.a && m.b) { var sc = schedOf(st, m.r, m.i); list.push({ m: m, k: (sc ? sc.date + (sc.time || "") : "") + "|" + pad2(m.r) + pad2(m.i) }); }
  });
  list.sort(function (x, y) { return y.k.localeCompare(x.k); });
  return list.map(function (x) { return x.m; });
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
    + '<div class="hd-r">' + pill + '<div class="seg">' + seg + "</div>"
    + '<a class="live-btn" href="' + LIVE_URL + '" target="_blank" rel="noopener"><i></i>라이브</a></div>'
    + "</div></header>";
}
// Sponsor credit (home hero + footer). Text only for now; swap in a logo image here later.
function sponsorHtml(cls) {
  return S.sponsor ? '<div class="sp-by ' + cls + '"><small>후원</small><b>' + esc(S.sponsor) + "</b></div>" : "";
}
function footerHtml() {
  return '<footer class="ft"><div class="ft-in"><img src="assets/logo.png" alt="" class="ft-logo">' + sponsorHtml("ft-sp")
    + '<a href="' + YOUTUBE_URL + '" target="_blank" rel="noopener">유튜브 채널</a><span class="sp"></span>'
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

/* ---------------- home ---------------- */
var hofLoading = {};
// 8강부터 결승까지는 방송 당일 라이브로 진행
function isBroadcast(r) { return !S.archived && r >= F.rounds - 3; }
function liveTag() { return '<span class="onair">방송</span>'; }

function statusLine(st) {
  var ph = phase(st), champ = championOf(st);
  if (champ) return '<p class="status"><span>' + S.label + ' 우승팀 <b class="gold">' + esc(teamName(champ, st)) + "</b></span></p>";
  if (S.archived) return "";
  if (ph.key === "predraw") return "";
  var r = ph.round, p = periodOf(st, r), rs = roundStats(r, st);
  return '<p class="status"><span class="now-dot"></span><b>' + F.labels[r] + " 진행 중</b>"
    + (p && p.end ? '<span class="sep"></span><span class="num">' + (daysUntil(p.end) <= 0 ? "오늘 마감" : fmtMd(p.end) + " 마감 · " + dday(p.end)) + "</span>" : "")
    + '<span class="sep"></span><span class="num">' + rs.done + "/" + rs.total + " 경기 종료</span></p>";
}

function heroHtml(st) {
  var cta = S.archived
    ? '<a class="btn pri lg" href="' + href("bracket") + '">대진표 다시 보기</a><a class="btn lg" href="' + href("stats") + '">개인 기록</a>'
    : '<a class="btn live lg" href="' + LIVE_URL + '" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5L8 5.5Z"/></svg>라이브 보기</a>'
      + '<a class="btn pri lg" href="' + href("bracket") + '">대진표</a>'
      + (S.features.schedule ? '<a class="btn lg" href="' + href("schedule") + '">경기 일정</a>' : "");
  return '<section class="hero">'
    + '<div class="hero-l">'
    +   '<div class="hero-logo-wrap">'
    +     '<span class="hero-badge"><span class="reticle-seek">' + heroBadgeSvg() + "</span></span>"
    +     '<img class="hero-logo" src="assets/logo.png" alt="절크컵">'
    +     '<span class="season-stamp">' + S.label + "</span>"
    +     '<span class="impact-flash flash-1"></span><span class="impact-flash flash-2"></span><span class="impact-flash flash-3"></span>'
    +     '<span class="bullet-hole hole-1">' + bulletHoleSvg(1) + "</span>"
    +     '<span class="bullet-hole hole-2">' + bulletHoleSvg(2) + "</span>"
    +     '<span class="bullet-hole hole-3">' + bulletHoleSvg(3) + "</span>"
    +   "</div>"
    +   sponsorHtml("hero-sp")
    +   statusLine(st)
    +   '<div class="cta">' + cta + "</div>"
    + "</div>"
    + "</section>";
}

// Results crawl along the bottom of the hero, like a broadcast lower third.
function tickerBand(st) {
  var ms = finishedMatches(st).slice(0, 14);
  if (!ms.length) return "";
  var items = ms.map(function (m) {
    var pr = scorePair(m), al = m.winner !== "a", bl = m.winner !== "b";
    return '<button class="tk-i" data-act="open-match" data-k="' + m.key + '"><small>' + F.labels[m.r] + "</small>"
      + emblem(m.a, st, 20, al) + '<span class="' + (al ? "l" : "w") + '">' + esc(teamName(m.a, st)) + "</span>"
      + '<b class="num">' + (pr ? pr[0] + ":" + pr[1] : winWord(m)) + "</b>"
      + '<span class="' + (bl ? "l" : "w") + '">' + esc(teamName(m.b, st)) + "</span>" + emblem(m.b, st, 20, bl) + "</button>";
  }).join("");
  return '<div class="ticker"><span class="tk-l">결과</span><div class="tk-v"><div class="tk-t" style="--d:' + Math.max(24, ms.length * 6) + 's">' + items + '<span class="tk-dup" aria-hidden="true">' + items + "</span></div></div></div>";
}
// The pinned notice as one bar under the hero; closing it hides it for this notice.
function pinDismissKey(n) { return n.id + "|" + n.title; }
function pinBanner(st) {
  var n = sortedNotices(st).filter(function (x) { return x.pinned; })[0];
  if (!n) return "";
  try { if (localStorage.getItem("zzp.pinx") === pinDismissKey(n)) return ""; } catch (e) {}
  var sub = firstLine(n.body);
  return '<div class="pinbar"><a class="pb-main" href="' + href("info") + '"><span class="pb-ic">' + ic("mega") + "</span>"
    + '<span class="pb-tx"><b>' + esc(n.title) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>" + ic("chev", "pb-go") + "</a>"
    + '<button class="pb-x" data-act="pin-dismiss" data-id="' + esc(pinDismissKey(n)) + '" aria-label="공지 닫기">' + ic("x") + "</button></div>";
}

// Flight path: every round as a stop, the plane sits on the one in play.
function flightPath(st) {
  var cur = st.drawn ? currentRound(st) : -1, champ = championOf(st), stops = "";
  for (var r = 0; r <= F.finalRound; r++) {
    var rs = roundStats(r, st), p = periodOf(st, r);
    var done = st.drawn && rs.left === 0, now = r === cur && !champ;
    var when = periodText(p);
    if (p && p.start && p.start === p.end) when = fmtMd(p.start);
    stops += '<button class="stop' + (done ? " done" : now ? " now" : "") + '" data-act="go-round" data-r="' + r + '">'
      + '<span class="pin">' + (now ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15.5v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V8.5l-8 5v2l8-2.5V18l-2 1.5V21l3.5-1 3.5 1v-1.5L13 18v-5l8 2.5Z"/></svg>' : "") + "</span>"
      + '<span class="rl">' + F.labels[r] + (isBroadcast(r) ? liveTag() : "") + "</span>"
      + '<span class="pd num">' + (when || "기간 미정") + "</span>"
      + (st.drawn ? '<span class="cnt num">' + (done ? "종료" : rs.done + " / " + rs.total) + "</span>" : "")
      + "</button>";
  }
  var pct = champ ? 100 : cur < 0 ? 0 : ((cur + (roundStats(cur, st).done / roundStats(cur, st).total)) / F.rounds) * 100;
  return '<section class="sect"><div class="sect-h"><h2>라운드</h2></div>'
    + '<div class="flight"><div class="track"><b style="width:' + pct.toFixed(1) + '%;--p:' + pct.toFixed(1) + '%"></b></div><div class="stops" style="--n:' + F.rounds + '">' + stops + "</div></div></section>";
}

// Prize money for the season (SEASONS[..].prizes). 1,000,000 -> "100만", 50,000 -> "5만".
function manwon(n) { return (n / 10000).toLocaleString() + "만"; }
// Prize money as a foil-stamped match ticket: the winner's prize on the main part,
// the other prizes on the tear-off stub.
function prizeSection(st) {
  var ps = S.prizes;
  if (!ps || !ps.length) return "";
  var won = function (n) { return n.toLocaleString(); };
  var stub = ps.slice(1).map(function (p) {
    return '<div class="tk-r"><small>' + esc(p[0]) + '</small><b class="num">' + won(p[1]) + "<em>원</em></b></div>";
  }).join("");
  return '<section class="sect prize"><div class="tk">'
    + '<div class="tk-main">'
    +   '<div class="tk-head"><span class="tk-ey">절크컵 ' + S.label + " " + esc(ps[0][0]) + " 상금</span>"
    +   '<b class="tk-amt num">' + won(ps[0][1]) + "<small>원</small></b></div>"
    + "</div>"
    + '<div class="tk-stub">' + stub
    +   (S.prizeNote ? '<p class="tk-note">' + esc(S.prizeNote) + "</p>" : "")
    + "</div>"
    // sponsor of the whole ticket: under the main part on wide screens, at the very bottom on phones
    + (S.sponsor ? '<div class="tk-meta"><span><small>후원</small>' + esc(S.sponsor) + "</span></div>" : "")
    + "</div></section>";
}

function nextMatches(st) {
  var ups = upcoming(st, 6);
  var body = ups.length ? ups.map(function (x) {
    var m = x.m;
    return '<button class="nx" data-act="open-match" data-k="' + m.key + '">'
      + '<span class="when num"><b>' + (x.sc.time || "시간 미정") + "</b><small>" + fmtMd(x.sc.date) + "</small></span>"
      + '<span class="vs">' + emblem(m.a, st, 22) + '<span class="' + (m.a ? "" : "tbd") + '">' + tName(m.a, st) + '</span><em>vs</em>' + emblem(m.b, st, 22) + '<span class="' + (m.b ? "" : "tbd") + '">' + tName(m.b, st) + "</span></span>"
      + '<span class="rd">' + F.labels[m.r] + (isBroadcast(m.r) ? liveTag() : "") + "</span></button>";
  }).join("") : '<p class="none">' + (st.drawn ? "잡힌 경기 일정이 아직 없어요." : "대진 추첨이 끝나면 경기 일정이 올라와요.") + "</p>";
  return '<section class="sect"><div class="sect-h"><h2>다음 경기</h2><a class="more" href="' + href("schedule") + '">전체 일정</a></div><div class="nxs">' + body + "</div></section>";
}

function noticeList(st) {
  var ns = sortedNotices(st).filter(function (n) { return !n.pinned; }).slice(0, 4);
  if (!ns.length) return "";
  return '<section class="sect"><div class="sect-h"><h2>공지</h2><a class="more" href="' + href("info") + '">전체 보기</a></div><div class="nts">'
    + ns.map(function (n) { return '<a class="ntl" href="' + href("info") + '"><span class="tt">' + esc(n.title) + '</span><span class="dd num">' + esc(n.date || "") + "</span></a>"; }).join("")
    + "</div></section>";
}

// Earlier seasons' champions, each linking into that season's record.
function hallOfFame() {
  var rows = SEASON_ORDER.filter(function (sid) { return SEASONS[sid].archived; }).map(function (sid) {
    var cs = seasonCache[sid];
    var champ = cs ? withSeason(sid, function () { var c = championOf(cs); return c ? teamName(c, cs) : null; }) : null;
    if (!cs && !hofLoading[sid]) (hofLoading[sid] = 1) && fetchSeasonState(sid).then(function (x) { if (x && !seasonCache[sid]) { seasonCache[sid] = x; } if (ui.page === "home") render(); });
    return '<a class="hof" href="' + href("home", sid) + '"><span class="ss">' + SEASONS[sid].label + '</span>'
      + '<span class="who"><small>우승</small><b>' + (champ ? esc(champ) : cs ? "기록 없음" : "불러오는 중") + "</b></span>"
      + '<span class="go">' + SEASONS[sid].teams + "팀 · 기록 보기</span></a>";
  }).join("");
  return rows ? '<section class="sect"><div class="sect-h"><h2>지난 시즌</h2></div><div class="hofs">' + rows + "</div></section>" : "";
}

// Archived season: the final and the season's top killers.
function archiveBlocks(st) {
  var mf = getMatch(F.finalRound, 0, st), out = "";
  if (mf.a && mf.b) {
    out += '<section class="sect"><div class="sect-h"><h2>결승</h2></div><div class="mcs big champ-row">' + matchCard(mf, st) + "</div></section>";
  }
  var top = sortRows(statRows(st, null), "kills").slice(0, 5);
  if (top.length) out += '<section class="sect"><div class="sect-h"><h2>시즌 킬 순위</h2><a class="more" href="' + href("stats") + '">개인 기록</a></div><ol class="toplist">'
    + top.map(function (p, i) { return '<li class="' + (i === 0 ? "first" : "") + '"><span class="rk num">' + (i + 1) + '</span><span class="nm"><b>' + esc(p.nick) + "</b><small>" + esc(teamName(p.teamId, st)) + '</small></span><span class="v num">' + p.kills + "<small>킬</small></span></li>"; }).join("") + "</ol></section>";
  return out;
}

function viewHome(st) {
  if (S.archived) return heroHtml(st) + tickerBand(st) + '<div class="home-grid">' + archiveBlocks(st) + "</div>";
  return heroHtml(st) + tickerBand(st) + pinBanner(st)
    + flightPath(st)
    + prizeSection(st)
    + '<div class="home-grid">' + (S.features.schedule ? nextMatches(st) : "") + noticeList(st) + "</div>"
    + hallOfFame();
}

/* ---------------- bracket ---------------- */
function viewBracket(st) {
  var views = [["list", "라운드별"], ["tree", "전체 대진"]];
  var head = '<div class="ph"><div><h1>대진표</h1></div>'
    + '<div class="ph-r"><div class="viewsw">' + views.map(function (v) { return '<button class="' + (ui.view === v[0] ? "on" : "") + '" data-act="view" data-v="' + v[0] + '">' + v[1] + "</button>"; }).join("") + "</div></div></div>";
  var r0 = ui.round == null ? currentRound(st) : ui.round;
  if (r0 < 0) r0 = 0;
  var bar = drawBar(st, r0);
  if (!st.drawn) return head + bar + '<div class="pre-draw"><p class="none">대진 추첨이 끝나면 여기에 대진표가 올라와요.</p></div>';
  if (ui.view === "tree") return head + bar + bracketCanvas(st);
  var rs = roundStats(r0, st), p = periodOf(st, r0), when = periodText(p);
  if (p && p.start && p.start === p.end) when = fmtMd(p.start);
  var lead = isBroadcast(r0) ? "방송 당일 라이브로 순서대로 진행" : when ? when + (p.end && rs.left ? " · " + dday(p.end) : "") : "";
  return head + bar + rtabs(st, r0)
    + '<div class="rhead"><h2>' + F.labels[r0] + (isBroadcast(r0) ? liveTag() : "") + '</h2><span class="lead num">' + lead + '</span><span class="sp"></span><span class="cnt num"><b>' + rs.done + "</b> / " + rs.total + " 경기 종료</span></div>"
    + matchCards(r0, st);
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

/* Whole bracket on one canvas: left half and right half meet at the final in the middle.
   Drag to move, wheel or pinch to zoom; the minimap shows where you are. */
var BK = { CW: 178, G: 44, RH: 24, SH: 60, P: 48, TOP: 64 };
var bkPos = {}, bkSize = { w: 0, h: 0 };
function bkLayout() {
  var pos = {}, fr = F.finalRound, step = BK.CW + BK.G, bh = BK.RH * 2;
  for (var r = 0; r < fr; r++) {
    var n = F.counts[r], half = n / 2;
    for (var i = 0; i < n; i++) {
      var side = i < half ? "L" : "R", y;
      if (r === 0) y = (i % half) * BK.SH;
      else y = (pos[(r - 1) + "-" + (2 * i)].y + pos[(r - 1) + "-" + (2 * i + 1)].y) / 2;
      pos[r + "-" + i] = { x: side === "L" ? r * step : (2 * fr - r) * step, y: y, side: side };
    }
  }
  var semis = [pos[(fr - 1) + "-0"], pos[(fr - 1) + "-1"]];
  pos[fr + "-0"] = { x: fr * step, y: semis[0] && semis[1] ? (semis[0].y + semis[1].y) / 2 : 0, side: "C" };
  var w = 2 * fr * step + BK.CW, h = (F.counts[0] / 2 - 1) * BK.SH + bh;
  Object.keys(pos).forEach(function (k) { pos[k].x += BK.P; pos[k].y += BK.P + BK.TOP; });
  return { pos: pos, w: w + 2 * BK.P, h: h + 2 * BK.P + BK.TOP };
}
function bracketCanvas(st) {
  var L = bkLayout(), pos = L.pos, fr = F.finalRound, bh = BK.RH * 2, hot = {};
  bkPos = pos; bkSize = { w: L.w, h: L.h };
  var team = ui.bkTeam && registeredIds(st).indexOf(+ui.bkTeam) >= 0 ? String(ui.bkTeam) : null;
  if (team) teamPath(team, st).forEach(function (x) { hot[x.m.key] = 1; });
  var lines = "", boxes = "", labels = "", mini = "";
  for (var r = 0; r <= fr; r++) {
    roundMatches(r, st).forEach(function (m) {
      var p = pos[m.key];
      if (r < fr) {
        var pk = (r + 1) + "-" + (m.i >> 1), pp = pos[pk], y1 = p.y + bh / 2, y2 = pp.y + bh / 2;
        var sx = p.side === "L" ? p.x + BK.CW : p.x, ex = p.side === "L" ? pp.x : pp.x + BK.CW, mx = (sx + ex) / 2;
        var cls = hot[m.key] && hot[pk] ? "hot" : m.winner ? "adv" : "";
        lines += '<path class="' + cls + '" d="M' + sx + " " + y1 + "H" + mx + "V" + y2 + "H" + ex + '"/>';
      }
      var sc = scorePair(m) || [];
      function row(id, s, v) {
        var cls = !id ? "tbd" : m.winner ? (m.winner === s ? "w" : "l") : "";
        return '<div class="' + cls + qwCls(m) + '"' + qwAttr(m, s) + ">" + emblem(id, st, 16, cls === "l") + "<span>" + tName(id, st) + "</span><b>" + (v == null ? "" : v) + "</b></div>";
      }
      var sel = ui.sel && ui.sel.key === m.key ? " sel" : "";
      boxes += '<div class="bm num' + (hot[m.key] ? " hot" : "") + (r === fr ? " fin" : "") + sel + '" style="left:' + p.x + "px;top:" + p.y + 'px" data-act="open-match" data-k="' + m.key + '">'
        + row(m.a, "a", sc[0]) + row(m.b, "b", sc[1]) + "</div>";
      mini += '<rect x="' + p.x + '" y="' + p.y + '" width="' + BK.CW + '" height="' + bh + '" class="' + (hot[m.key] ? "hot" : m.winner ? "done" : "") + '"/>';
    });
  }
  var step = BK.CW + BK.G;
  for (var c = 0; c < fr; c++) {
    [c * step, (2 * fr - c) * step].forEach(function (x) { labels += '<span class="bk-rl" style="left:' + (x + BK.P) + "px;width:" + BK.CW + 'px">' + F.labels[c] + (isBroadcast(c) ? liveTag() : "") + "</span>"; });
  }
  var fp = pos[fr + "-0"], champ = championOf(st);
  labels += '<span class="bk-rl fin" style="left:' + fp.x + "px;width:" + BK.CW + 'px">' + F.labels[fr] + liveTag() + "</span>";
  var trophy = '<div class="bk-cup' + (champ ? " won" : "") + '" style="left:' + (fp.x + BK.CW / 2) + "px;top:" + (fp.y - 16) + 'px">' + ic("trophy")
    + (champ ? "<b>" + esc(teamName(champ, st)) + "</b>" : "") + "</div>";

  var q = ui.bkQ.trim().toLowerCase(), sug = "";
  if (q) {
    var hits = registeredIds(st).filter(function (id) {
      var t = teamOf(id, st);
      return (t.name + " " + (t.players || []).map(function (p) { return p.nick || ""; }).join(" ")).toLowerCase().indexOf(q) >= 0;
    }).slice(0, 8);
    sug = '<div class="bk-sug">' + (hits.length ? hits.map(function (id) {
      return '<button data-act="bk-pick" data-id="' + id + '">' + emblem(String(id), st, 22) + "<span>" + esc(teamName(String(id), st)) + "</span>" + stateTag(teamStatus(String(id), st)) + "</button>";
    }).join("") : '<p class="none">' + COPY.noSearch + "</p>") + "</div>";
  }
  var picked = team ? '<span class="bk-picked">' + emblem(team, st, 22) + "<b>" + esc(teamName(team, st)) + "</b>" + stateTag(teamStatus(team, st)) + '<button data-act="bk-clear" aria-label="선택 해제">' + ic("x") + "</button></span>" : "";
  var bar = '<div class="bk-bar"><label class="bk-q">' + ic("search") + (picked || '<input id="bkq" class="bare" placeholder="팀 이름으로 지나온 길 찾기" value="' + esc(ui.bkQ) + '" autocomplete="off">') + "</label>"
    + '<div class="bk-ctl"><button data-act="bk-zoom" data-d="in" aria-label="확대">' + ic("plus") + '</button><button data-act="bk-zoom" data-d="out" aria-label="축소">' + ic("minus") + '</button><button data-act="bk-fit" aria-label="전체 보기">' + ic("fit") + "</button></div></div>" + sug;
  return bar + '<div class="bk-view' + (team ? " focus" : "") + '" id="bkview">'
    + '<div class="bk-stage" id="bkstage" style="width:' + L.w + "px;height:" + L.h + 'px">'
    + '<svg class="bk-lines" width="' + L.w + '" height="' + L.h + '">' + lines + "</svg>" + labels + trophy + boxes + "</div>"
    + '<div class="bk-mini" id="bkmini"><svg viewBox="0 0 ' + L.w + " " + L.h + '" preserveAspectRatio="xMidYMid meet">' + mini + '<rect id="bkvp" class="vp"/></svg></div>'
    + '<span class="bk-hint">끌어서 움직이고, 휠이나 두 손가락으로 확대해요</span></div>';
}

/* ---------------- schedule ---------------- */
function viewSchedule(st) {
  var list = [];
  for (var rr = 0; rr <= F.finalRound; rr++) {
    roundMatches(rr, st).forEach(function (m) { var sc = schedOf(st, rr, m.i); if (sc) list.push({ m: m, sc: sc }); });
  }
  list.sort(function (x, y) { return (x.sc.date + (x.sc.time || "99")).localeCompare(y.sc.date + (y.sc.time || "99")); });
  var today = todayYmd(), groups = {}, order = [];
  list.forEach(function (x) { if (!groups[x.sc.date]) { groups[x.sc.date] = []; order.push(x.sc.date); } groups[x.sc.date].push(x); });
  var sel = ui.schedDay && groups[ui.schedDay] ? ui.schedDay
    : groups[today] ? today : order.filter(function (d) { return d >= today; })[0] || order[order.length - 1];
  var chips = order.map(function (d) {
    var dt = ymdDate(d), n = groups[d].length, done = groups[d].every(function (x) { return x.m.winner; });
    return '<button class="dchip' + (d === sel ? " on" : "") + (d < today ? " past" : "") + '" data-act="sched-day" data-d="' + d + '">'
      + '<span class="w">' + (d === today ? "오늘" : WEEKDAYS[dt.getDay()]) + '</span><b class="num">' + (dt.getMonth() + 1) + "." + dt.getDate() + "</b>"
      + "<small>" + (done ? "종료" : n + "경기") + "</small></button>";
  }).join("");
  var rows = sel ? groups[sel].map(function (x) {
    var m = x.m, al = m.winner === "b", bl = m.winner === "a";
    var staffRoom = canEdit() && !m.winner && x.sc.room === "staff";
    return '<div class="sr2 num' + (m.winner ? " done" : "") + '" data-act="open-match" data-k="' + m.key + '"><span class="tm2">' + (x.sc.time || "미정") + (staffRoom ? '<small class="sr-room' + (staffClash(st, m.key, x.sc) ? " clash" : "") + '">운영진 개설</small>' : "") + "</span>"
      + '<span class="rd">' + F.labels[m.r] + " M" + pad2(m.no) + "</span>"
      + '<span class="t r' + (al ? " l" : m.winner ? " w" : "") + '"><span class="nm">' + tName(m.a, st) + "</span>" + emblem(m.a, st, 26, al) + "</span>"
      + scoreCell(m)
      + '<span class="t' + (bl ? " l" : m.winner ? " w" : "") + '">' + emblem(m.b, st, 26, bl) + '<span class="nm">' + tName(m.b, st) + "</span></span></div>";
  }).join("") : "";
  var live = st.drawn && !championOf(st)
    ? '<p class="live-note"><span class="ln-t"><span class="onair">방송</span>' + F.labels[F.rounds - 3] + "부터 결승까지는 방송 당일 라이브로 순서대로 진행돼요.</span>"
      + '<a class="btn live sm" href="' + LIVE_URL + '" target="_blank" rel="noopener">라이브 보기</a></p>' : "";
  return '<div class="ph"><div><h1>일정</h1></div></div>'
    + flightPath(st).replace('<section class="sect">', '<section class="sect first">')
    + '<section class="sect"><div class="sect-h"><h2>경기 일정</h2></div>' + live
    + (order.length ? '<div class="dchips" id="dchips">' + chips + "</div>"
      + '<div class="dayhead"><b>' + fmtMd(sel) + (sel === today ? '<span class="today">오늘</span>' : "") + '</b><span class="num">' + groups[sel].length + "경기</span></div>" + rows
      : '<p class="none">' + COPY.noUpcoming + "</p>") + "</section>";
}

/* ---------------- stats ---------------- */
// One row per player per game, for single-game records.
function statGames(st, onlyRound) {
  var out = [];
  for (var r = 0; r <= F.finalRound; r++) {
    if (onlyRound != null && r !== onlyRound) continue;
    roundMatches(r, st).forEach(function (m) {
      sidesOf(m.rec).forEach(function (g) {
        [["a", m.a], ["b", m.b]].forEach(function (pair) {
          (g[pair[0]] || []).forEach(function (p) {
            if (p && p.nick && pair[1] && (p.kills != null || p.dmg != null)) out.push({ nick: p.nick, teamId: pair[1], kills: p.kills || 0, dmg: p.dmg || 0, m: m });
          });
        });
      });
    });
  }
  return out;
}
var STAT_COLS = { games: "경기", kills: "킬", dmg: "딜량", avg: "평균 딜" };
function statVal(p, k) { return k === "avg" ? p.avg : p[k]; }
function viewStats(st) {
  var onlyR = ui.statRound === "all" ? null : +ui.statRound, by = STAT_COLS[ui.statBy] ? ui.statBy : "kills";
  var all = statRows(st, onlyR).map(function (p) { p.avg = Math.round(p.dmg / Math.max(1, p.games)); return p; });
  all.sort(function (x, y) { return (statVal(y, by) - statVal(x, by)) || (y.dmg - x.dmg) || (y.kills - x.kills); });
  all.forEach(function (p, i) { p.rank = i + 1; });
  var pills = '<div class="pills"><button class="' + (ui.statRound === "all" ? "on" : "") + '" data-act="stat-round" data-r="all">전체</button>'
    + F.labels.map(function (l, r) { return '<button class="' + (String(r) === String(ui.statRound) ? "on" : "") + '" data-act="stat-round" data-r="' + r + '">' + l + "</button>"; }).join("") + "</div>";
  var head = '<div class="ph"><div><h1>기록</h1></div></div><div class="filters" style="margin-bottom:24px">' + pills + "</div>";
  if (!all.length) return head + '<div class="empty">' + COPY.noStats + "</div>";

  // 1) top three as trading cards
  var unit = { kills: "킬", dmg: "딜량", avg: "평균 딜", games: "경기" };
  var cards = '<div class="pcards3">' + all.slice(0, 3).map(function (p, i) {
    return '<div class="pcard t' + (i + 1) + '" data-act="open-team" data-id="' + p.teamId + '"><div class="pc-in">'
      + '<div class="pc-top"><span class="rk num">' + (i + 1) + "</span>" + emblem(p.teamId, st, 28) + "</div>"
      + ic("user", "pc-av") + '<b class="nn">' + esc(p.nick) + '</b><span class="tt">' + esc(teamName(p.teamId, st)) + "</span>"
      + '<div class="pc-v num"><span><b>' + p.kills + "</b><small>킬</small></span><span><b>" + p.dmg.toLocaleString() + "</b><small>딜량</small></span></div>"
      + "</div></div>";
  }).join("") + "</div>";

  // 2) leader boards by category
  var games = statGames(st, onlyR).sort(function (x, y) { return (y.kills - x.kills) || (y.dmg - x.dmg); });
  function board(icon, title, list, val, sub) {
    return '<div class="lb"><h3>' + ic(icon) + title + "</h3>" + list.slice(0, 5).map(function (p, i) {
      return '<div class="lb-r' + (i === 0 ? " first" : "") + '"><span class="rk num">' + (i + 1) + "</span>" + emblem(p.teamId, st, 20)
        + '<span class="nn">' + esc(p.nick) + (sub ? "<small>" + sub(p) + "</small>" : "") + '</span><b class="num">' + val(p) + "</b></div>";
    }).join("") + "</div>";
  }
  function top(k) { return all.slice().sort(function (x, y) { return y[k] - x[k]; }); }
  var boards = '<div class="lbs">'
    + board("scope", "최다 킬", top("kills"), function (p) { return p.kills + "<small>킬</small>"; })
    + board("mag", "최다 딜량", top("dmg"), function (p) { return p.dmg.toLocaleString(); })
    + board("level", "경기당 딜량", top("avg"), function (p) { return p.avg.toLocaleString(); }, function (p) { return p.games + "경기"; })
    + board("hole", "한 경기 최다 킬", games, function (g) { return g.kills + "<small>킬</small>"; }, function (g) { return F.labels[g.m.r] + " M" + pad2(g.m.no); })
    + "</div>";

  // 3) full table: sortable, searchable, team filter, bars in the sorted column
  var q = ui.statQ.trim().toLowerCase(), tf = ui.statTeam;
  var rows = all.filter(function (p) {
    if (tf && String(p.teamId) !== tf) return false;
    return !q || (p.nick + " " + teamName(p.teamId, st)).toLowerCase().indexOf(q) >= 0;
  });
  var mx = Math.max.apply(null, [1].concat(all.map(function (p) { return statVal(p, by); })));
  var teams = []; all.forEach(function (p) { if (teams.indexOf(String(p.teamId)) < 0) teams.push(String(p.teamId)); });
  teams.sort(function (a, b) { return teamName(a, st).localeCompare(teamName(b, st)); });
  var tools = '<div class="tbl-tools"><label class="sbox">' + ic("search") + '<input id="statq" class="bare" placeholder="선수·팀 검색" value="' + esc(ui.statQ) + '" autocomplete="off"></label>'
    + '<select id="statteam" class="in sel"><option value="">팀 전체</option>' + teams.map(function (id) { return '<option value="' + id + '"' + (tf === id ? " selected" : "") + ">" + esc(teamName(id, st)) + "</option>"; }).join("") + "</select></div>";
  function th(k, cls) { return '<th class="r ' + (cls || "") + (by === k ? " on" : "") + '"><button data-act="stat-by" data-v="' + k + '">' + STAT_COLS[k] + (by === k ? ic("chevd") : "") + "</button></th>"; }
  function td(p, k, cls) {
    var v = statVal(p, k), on = by === k;
    return '<td class="r ' + (cls || "") + (on ? " on sbar" : " off") + '"' + (on ? ' style="--w:' + ((v / mx) * 100).toFixed(1) + '%"' : "") + "><span>" + v.toLocaleString() + "</span></td>";
  }
  var table = rows.length ? '<div class="tbl-wrap"><table class="tbl num"><thead><tr><th>#</th><th>선수</th>' + th("games", "hm") + th("kills") + th("dmg") + th("avg", "hm") + "</tr></thead><tbody>"
    + rows.slice(0, 120).map(function (p) {
      var medal = p.rank <= 3 ? '<span class="medal m' + p.rank + '">' + p.rank + "</span>" : p.rank;
      return '<tr data-act="open-team" data-id="' + p.teamId + '"><td class="p">' + medal + '</td><td><div class="who">' + emblem(p.teamId, st, 22) + '<div><div class="nn">' + esc(p.nick) + '</div><div class="tt">' + esc(teamName(p.teamId, st)) + "</div></div></div></td>"
        + td(p, "games", "hm") + td(p, "kills") + td(p, "dmg") + td(p, "avg", "hm") + "</tr>";
    }).join("") + "</tbody></table></div>"
    : '<p class="none">' + COPY.noSearch + "</p>";
  return head + cards
    + '<section class="sect"><div class="sect-h"><h2>분야별 순위</h2></div>' + boards + "</section>"
    + '<section class="sect"><div class="sect-h"><h2>전체 기록</h2></div>' + tools + table + "</section>";
}

/* ---------------- teams ---------------- */
function teamCard(id, st) {
  var t = teamOf(id, st), stt = teamStatus(String(id), st);
  var tag = stateTag(stt) || (t.confirmed ? '<span class="tag g">참가 확정</span>' : "");
  return '<button class="tcard' + (stt.key === "out" ? " out" : stt.key === "champion" ? " champ" : "") + '" data-act="open-team" data-id="' + id + '">'
    + (stt.key === "champion" ? ic("crate", "tc-crate") : "")
    + emblem(String(id), st, 56, stt.key === "out") + '<b class="nm">' + esc(t.name) + "</b>" + tag + "</button>";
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
    + '<div class="ph-r"><label class="sbox">' + ic("search") + '<input class="bare" id="teamq" placeholder="팀명·닉네임 검색" value="' + esc(ui.teamQ) + '" autocomplete="off"></label></div></div>'
    + (ids.length ? '<div class="tgrid2">' + ids.map(function (id) { return teamCard(id, st); }).join("") + "</div>"
      : '<p class="none">' + (total ? COPY.noSearch : COPY.noTeams) + "</p>");
}

/* ---------------- notices & rules ---------------- */
// Picks an icon for a rule from words in its title.
function ruleIcon(title) {
  var t = String(title);
  var map = [[/버그|재경기|튕김/, "warn"], [/승패|동점/, "crown"], [/신고|이의/, "chat"], [/변경|교체|고정/, "lock"], [/팀|인원|구성|명단|선수/, "users"], [/레벨|자격|조건/, "level"], [/지각|노쇼|시간|일정|마감/, "clock"], [/욕설|비매너|제재|실격|금지|부정/, "ban"], [/방송|중계|송출/, "live"], [/맵|시드/, "pin"], [/기록|결과|점수/, "level"], [/경기|방식|진행/, "flag"]];
  for (var i = 0; i < map.length; i++) if (map[i][0].test(t)) return map[i][1];
  return "book";
}
function hl(text, q) {
  var s = esc(text || "");
  if (!q) return s.replace(/\n/g, "<br>");
  var re = new RegExp(esc(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  return s.replace(re, function (x) { return "<mark>" + x + "</mark>"; }).replace(/\n/g, "<br>");
}
// Rule bodies are plain text with a few line marks an admin can type:
// "## " subheading, "- " bullet, "1. " numbered step, "| a | b" table row (first row is the header), "! " note box.
// The first plain line is the clause summary (also the key card text).
function ruleText(body, q) {
  var re = q ? new RegExp(esc(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi") : null;
  function t(x) { var s = esc(x.trim()); return re ? s.replace(re, function (m) { return "<mark>" + m + "</mark>"; }) : s; }
  var out = [], list = null, rows = null, lead = true;
  function flush() {
    if (list) out.push("<" + list.tag + ">" + list.items.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</" + list.tag + ">");
    if (rows) out.push('<div class="rtbl"><table><thead><tr>' + rows[0].map(function (c) { return "<th>" + c + "</th>"; }).join("") + "</tr></thead><tbody>"
      + rows.slice(1).map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + c + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>");
    list = rows = null;
  }
  String(body || "").split("\n").forEach(function (ln) {
    var l = ln.trim(), m;
    if (!l) { flush(); return; }
    if ((m = /^-\s+(.*)$/.exec(l)) || (m = /^\d+\.\s+(.*)$/.exec(l))) {
      var tag = l.charAt(0) === "-" ? "ul" : "ol";
      if (rows || (list && list.tag !== tag)) flush();
      if (!list) list = { tag: tag, items: [] };
      list.items.push(t(m[1])); lead = false; return;
    }
    if (l.charAt(0) === "|") {
      if (list) flush();
      (rows = rows || []).push(l.replace(/^\|/, "").replace(/\|$/, "").split("|").map(t)); lead = false; return;
    }
    flush();
    if ((m = /^##\s*(.*)$/.exec(l))) out.push("<h4>" + t(m[1]) + "</h4>");
    else if ((m = /^!\s*(.*)$/.exec(l))) out.push('<p class="rnote">' + ic("warn") + "<span>" + t(m[1]) + "</span></p>");
    else out.push(lead ? '<p class="rlead">' + t(l) + "</p>" : "<p>" + t(l) + "</p>");
    lead = false;
  });
  flush();
  return out.join("");
}
function viewInfo(st) {
  var ed = canEdit(), ns = sortedNotices(st);
  function noticeAdmin(n) { return ed ? '<div class="ad"><button class="btn sm" data-act="notice-edit" data-id="' + esc(n.id) + '">수정</button><button class="btn sm ghost" data-act="notice-del" data-id="' + esc(n.id) + '">삭제</button></div>' : ""; }
  var top = ns[0] && ns[0].pinned ? ns[0] : null, rest = top ? ns.slice(1) : ns;
  var notices = (top ? '<article class="nbanner">' + ic("mega", "nb-bg") + '<span class="nb-tag">' + ic("pin") + "고정</span><h3>" + esc(top.title) + "</h3>"
      + '<div class="bd">' + richText(top.body) + '</div><span class="dd num">' + esc(top.date || "") + "</span>" + noticeAdmin(top) + "</article>" : "")
    + (rest.length ? '<div class="nlist">' + rest.map(function (n) {
      return '<details class="nrow"><summary><span class="dd num">' + esc(n.date || "") + "</span>" + (n.pinned ? ic("pin", "pn") : "") + "<b>" + esc(n.title) + "</b>" + ic("chevd", "cv") + "</summary>"
        + '<div class="bd">' + richText(n.body) + "</div>" + noticeAdmin(n) + "</details>";
    }).join("") + "</div>" : "");
  if (!ns.length) notices = '<p class="none">' + COPY.noNotices + "</p>";

  var faq = st.faq || [];
  var faqHtml = faq.length || ed ? '<section class="sect"><div class="sect-h"><h2>자주 묻는 질문</h2>' + (ed ? '<button class="btn sm pri" data-act="faq-edit">질문 추가</button>' : "") + "</div>"
    + (faq.length ? '<div class="faqs">' + faq.map(function (f, i) {
      return '<details class="faq" name="faq"><summary class="q"><span>Q</span><b>' + esc(f.q) + "</b>" + ic("chevd", "cv") + '</summary><div class="a"><span>A</span><span class="tx">' + richText(f.a) + "</span></div>"
        + (ed ? '<div class="ad"><button class="btn sm" data-act="faq-edit" data-i="' + i + '">수정</button><button class="btn sm ghost" data-act="faq-del" data-i="' + i + '">삭제</button></div>' : "") + "</details>";
    }).join("") + "</div>" : '<p class="none">운영진이 질문을 추가하면 여기에 보여요.</p>') + "</section>" : "";

  return '<div class="ph"><div><h1>공지·FAQ</h1></div></div>'
    + '<section class="sect first"><div class="sect-h"><h2>공지</h2>' + (ed ? '<button class="btn sm pri" data-act="notice-edit">공지 추가</button>' : "") + "</div>" + notices + "</section>"
    + faqHtml;
}

function viewRules(st) {
  var ed = canEdit();
  var q = ui.ruleQ.trim(), ql = q.toLowerCase();
  var idx = st.rules.map(function (r, i) { return i; }).filter(function (i) {
    var r = st.rules[i]; return !ql || (r.title + " " + r.body).toLowerCase().indexOf(ql) >= 0;
  });
  var keys = st.rules.map(function (r, i) { return i; }).filter(function (i) { return st.rules[i].key; });
  var kcards = !q && keys.length ? '<div class="kcards">' + keys.map(function (i) {
    var r = st.rules[i];
    return '<button class="kc" data-act="rule-jump" data-i="' + i + '"><span class="kc-ic">' + ic(ruleIcon(r.title)) + "</span><b>" + esc(r.title) + "</b><small>" + esc(firstLine(r.body)) + "</small></button>";
  }).join("") + "</div>" : "";
  var toc = '<nav class="rtoc" id="rtoc">' + idx.map(function (i) { return '<button data-act="rule-jump" data-i="' + i + '"><span class="num">' + (i + 1) + "</span>" + esc(st.rules[i].title) + "</button>"; }).join("") + "</nav>";
  var clauses = idx.map(function (i) {
    var r = st.rules[i];
    return '<section class="rcl" id="rule-' + i + '"><div class="rcl-h"><span class="no num">' + (i + 1) + "</span><h3>" + hl(r.title, q) + "</h3>"
      + (ed ? '<div class="ad"><button class="x" data-act="rule-move" data-i="' + i + '" data-d="-1" title="위로">↑</button><button class="x" data-act="rule-move" data-i="' + i + '" data-d="1" title="아래로">↓</button><button class="btn sm" data-act="rule-edit" data-i="' + i + '">수정</button><button class="btn sm ghost" data-act="rule-del" data-i="' + i + '">삭제</button></div>' : "")
      + '</div><div class="bd rtext">' + ruleText(r.body, q) + "</div></section>";
  }).join("");
  var rules = !st.rules.length ? '<p class="none">' + COPY.noRules + "</p>"
    : kcards + (q ? '<p class="rq-n">' + (idx.length ? "‘" + esc(q) + "’ 들어간 조항 " + idx.length + "개" : "‘" + esc(q) + "’ 들어간 조항이 없어요.") + "</p>" : "")
      + (idx.length ? '<div class="rdoc">' + toc + '<div class="rbody">' + clauses + "</div></div>" : "");
  var ruleTools = '<div class="sect-r">' + (st.rules.length ? '<label class="sbox">' + ic("search") + '<input id="ruleq" class="bare" placeholder="규정에서 찾기" value="' + esc(ui.ruleQ) + '" autocomplete="off"></label>' : "")
    + (ed ? '<button class="btn sm pri" data-act="rule-edit">규정 추가</button>' : "") + "</div>";


  return '<div class="ph"><div><h1>규정</h1></div></div>'
    + '<section class="sect first"><div class="sect-h">' + ruleTools + "</div>" + rules + "</section>";
}

/* ---------------- drawer: match ---------------- */
function drawerMatch(st, key) {
  var p = key.split("-"), r = +p[0], i = +p[1];
  if (!(r >= 0 && r <= F.finalRound && i >= 0 && i < F.counts[r])) return "";
  var m = getMatch(r, i, st), sc = scorePair(m), sched = schedOf(st, r, i), ms = mapSeedOf(st, r, i), n = F.counts[r];
  var nav = n > 1 ? '<button class="dnav" data-act="open-match" data-k="' + r + "-" + ((i - 1 + n) % n) + '" data-dir="r" aria-label="이전 경기">' + ic("chevl") + "</button>"
    + '<button class="dnav" data-act="open-match" data-k="' + r + "-" + ((i + 1) % n) + '" data-dir="l" aria-label="다음 경기">' + ic("chev") + "</button>" : "";
  var head = '<div class="dh"><span class="t num">' + F.labels[r] + " · M" + pad2(m.no) + (n > 1 ? "<small>" + (i + 1) + " / " + n + "</small>" : "") + '</span><span class="dh-r">' + nav + '<button class="x" data-act="close" aria-label="닫기">×</button></span></div>';
  var champ = m.isFinal && m.winner;
  function team(id, side) {
    var seed = ms ? (ms.first === side ? 1 : 2) : 0, lose = m.winner && m.winner !== side;
    var cls = "ds-t " + side + (!id ? " tbd" : m.winner ? (m.winner === side ? " w" : " l") : "");
    return '<div class="' + cls + '">' + emblem(id, st, 46, lose) + '<span class="nm">' + tName(id, st) + "</span>" + (seed ? '<span class="sd' + (seed === 1 ? " one" : "") + '">' + seed + "시드</span>" : "") + "</div>";
  }
  var mid = sc ? '<b' + (m.winner === "a" ? ' class="w"' : "") + ">" + sc[0] + "</b><em>:</em><b" + (m.winner === "b" ? ' class="w"' : "") + ">" + sc[1] + "</b>"
    : m.winner ? "<small>" + winWord(m) + "</small>" : '<span class="vs">VS</span>';
  var body = '<div class="dsb num' + (champ ? " champ" : "") + '">' + team(m.a, "a") + '<div class="ds-m">' + mid + "</div>" + team(m.b, "b") + "</div>";

  var tiles = [["라운드 기간", periodText(periodOf(st, r)) || "미정"], ["경기 일정", sched ? whenText(sched) : isBroadcast(r) ? "방송 당일 라이브" : "미정"]];
  if (sched && sched.room && !m.winner) tiles.push(["방 개설", esc(roomText(m, sched, st))]);
  if (ms) tiles.push(["맵", esc(mapText(ms))]);
  if (m.winner && m.replay) tiles.push(["비고", "재경기 결과"]);
  body += '<div class="dtiles num" style="--n:' + tiles.length + '">' + tiles.map(function (t) { return '<div><small>' + t[0] + "</small><b>" + t[1] + "</b></div>"; }).join("") + "</div>";

  if (m.isFinal && m.games && m.games.length) {
    body += '<div class="dsec"><h4>게임</h4><div class="games num">'
      + m.games.map(function (g, gi) { return '<span class="' + g + '">' + (gi + 1) + "게임 · " + esc(teamName(g === "a" ? m.a : m.b, st)) + "</span>"; }).join("") + "</div></div>";
  }
  // players face each other: bars grow out from the centre line; the top damage gets MVP
  var tot = matchPlayerTotals(m);
  if (tot.a.length || tot.b.length) {
    var A = tot.a.sort(function (x, y) { return y.dmg - x.dmg; }), B = tot.b.sort(function (x, y) { return y.dmg - x.dmg; });
    var everyone = A.concat(B), mx = Math.max.apply(null, [1].concat(everyone.map(function (x) { return x.dmg; })));
    var mvp = everyone.slice().sort(function (x, y) { return (y.dmg - x.dmg) || (y.kills - x.kills); })[0];
    function sum(l, k) { return l.reduce(function (s, x) { return s + x[k]; }, 0); }
    function cell(x, side) {
      if (!x) return '<span class="bf-p"></span><span class="bf-b"></span>';
      var isM = x === mvp;
      var who = '<span class="bf-p' + (isM ? " mvp" : "") + '"><b>' + esc(x.nick) + "</b><small>" + (isM ? ic("crown") + "MVP " : "") + x.kills + "킬</small></span>";
      var bi = '<i class="' + (isM ? "mvp" : "") + '" style="width:' + ((x.dmg / mx) * 78).toFixed(1) + '%"></i>', bn = '<em class="num">' + x.dmg.toLocaleString() + "</em>";
      var bar = '<span class="bf-b">' + (side === "a" ? bn + bi : bi + bn) + "</span>";
      return side === "a" ? who + bar : bar + who;
    }
    var rows = "";
    for (var k = 0; k < Math.max(A.length, B.length); k++) rows += '<div class="bf-r">' + cell(A[k], "a") + '<span class="bf-c"></span>' + cell(B[k], "b") + "</div>";
    body += '<div class="dsec"><h4>선수 기록 <small>딜량</small></h4><div class="bf' + (m.winner ? " w" + m.winner : "") + '">'
      + '<div class="bf-h"><span>' + emblem(m.a, st, 20) + "<b>" + tName(m.a, st) + '</b></span><span class="num">' + sum(A, "kills") + "킬 " + sum(A, "dmg").toLocaleString()
      + '</span><span class="bf-c"></span><span class="num">' + sum(B, "dmg").toLocaleString() + " " + sum(B, "kills") + "킬</span><span><b>" + tName(m.b, st) + "</b>" + emblem(m.b, st, 20) + "</span></div>"
      + rows + "</div></div>";
  }
  if (canEdit()) body += adminMatchEditor(st, m);
  return head + '<div class="db' + (ui.slide ? " sl-" + ui.slide : "") + '">' + body + "</div>";
}

/* ---------------- drawer: team ---------------- */
function drawerTeam(st, id) {
  var sid = String(id), t = teamOf(id, st), stt = teamStatus(sid, st), path = teamPath(sid, st);
  var ps = (t.players || []).filter(function (p) { return p.nick; });
  var won = path.filter(function (x) { return x.m.winner === x.mine; }).length, lost = path.filter(function (x) { return x.m.winner && x.m.winner !== x.mine; }).length;
  var last = path[path.length - 1];
  var best = stt.key === "champion" ? "우승" : stt.key === "alive" ? F.labels[stt.round] + " 진출" : stt.key === "out" ? F.labels[stt.round] : "추첨 전";
  var next = "—";
  if (stt.key === "alive" && last && !last.m.winner) { var sc0 = schedOf(st, last.m.r, last.m.i); next = sc0 ? whenText(sc0) : isBroadcast(last.m.r) ? "방송 당일" : "일정 미정"; }
  else if (stt.key === "champion") next = "우승";

  var head = '<div class="dh"><span class="t">참가팀</span><button class="x" data-act="close" aria-label="닫기">×</button></div>';
  var hero = '<div class="th">' + emblem(sid, st, 76, stt.key === "out") + '<div class="th-t">' + (stateTag(stt) || (t.confirmed ? '<span class="tag g">참가 확정</span>' : ""))
    + "<h2>" + esc(t.name) + '</h2><span class="dim">선수 ' + ps.length + "명</span></div></div>"
    + '<div class="dtiles num" style="--n:3"><div><small>최고 성적</small><b>' + best + "</b></div><div><small>전적</small><b>" + won + "승 " + lost + "패</b></div><div><small>다음 경기</small><b>" + next + "</b></div></div>";

  // path as steps left to right; the losing step is shot through
  var steps = "";
  path.forEach(function (x) {
    var m = x.m, opp = x.mine === "a" ? m.b : m.a, pr = scorePair(m), st2 = !m.winner ? "pend" : m.winner === x.mine ? "w" : "l";
    var s = pr ? (x.mine === "a" ? pr[0] + ":" + pr[1] : pr[1] + ":" + pr[0]) : m.winner ? winWord(m, st2 === "l") : "";
    steps += '<button class="tp ' + st2 + '" data-act="open-match" data-k="' + m.key + '"><span class="tp-n">' + (opp ? emblem(opp, st, 28, st2 === "w") : ic("chute")) + (st2 === "l" ? ic("hole", "tp-x") : "") + "</span>"
      + "<b>" + F.labels[m.r] + '</b><span class="tp-o">' + (opp ? "vs " + esc(teamName(opp, st)) : "상대 미정") + '</span><span class="tp-s num">' + (s || (schedOf(st, m.r, m.i) ? whenText(schedOf(st, m.r, m.i)) : "대기")) + "</span></button>";
  });
  if (stt.key === "alive") for (var r = last.m.r + 1; r <= F.finalRound; r++) steps += '<span class="tp ghost"><span class="tp-n">' + ic("chute") + "</span><b>" + F.labels[r] + "</b></span>";
  var pathHtml = steps ? '<div class="dsec"><h4>지나온 경기</h4><div class="tpath" style="--n:' + (path.length + (stt.key === "alive" ? F.finalRound - last.m.r : 0)) + '">' + steps + "</div></div>" : "";

  var rows = statRows(st, null).filter(function (x) { return String(x.teamId) === sid; });
  var players = ps.map(function (p) {
    var s = rows.filter(function (x) { return x.nick === p.nick; })[0], cap = p.role === "팀장";
    // the 5th player is stored as 후보 but shown as 팀원 to the public
    return '<div class="pc' + (cap ? " cap" : "") + '">' + ic(cap ? "helmet" : "user") + "<b>" + esc(p.nick) + "</b><small>" + esc(p.role === "후보" ? "팀원" : p.role || "선수") + "</small>"
      + (s ? '<div class="pc-s num"><span><b>' + s.kills + "</b>킬</span><span><b>" + s.dmg.toLocaleString() + "</b>딜량</span></div>" : '<span class="pc-none">기록 없음</span>') + "</div>";
  }).join("");

  var admin = "";
  if (canEdit()) {
    admin = '<div class="adminbox"><div class="ab-h">' + ic("lock") + '<b>운영진만 보여요</b><button class="btn sm pri" data-act="team-edit" data-id="' + id + '">' + ic("edit") + "수정</button></div>"
      + '<div class="ab-rows">' + ps.map(function (p) {
        return '<div class="ab-r"><span>' + (p.role === "팀장" ? ic("helmet") : ic("user")) + esc(p.nick) + '</span><span class="num">' + esc(p.uid || "UID 없음") + "</span><span>" + (p.note ? "레벨 " + esc(p.note) : "") + "</span></div>";
      }).join("") + "</div>"
      + (t.note ? '<div class="ab-memo">' + ic("chat") + "<span>" + esc(t.note) + "</span></div>" : "") + "</div>";
  }
  return head + '<div class="db">' + hero + pathHtml
    + '<div class="dsec"><h4>선수</h4><div class="pcs">' + (players || '<p class="none">—</p>') + "</div></div>"
    + admin + "</div>";
}

/* ---------------- after render: bracket canvas, schedule chips, rule scrollspy ---------------- */
var bkSpy = null;
function afterRender() {
  bkBind();
  var dc = document.getElementById("dchips");
  if (dc && ui.schedCenter !== false) {
    var on = dc.querySelector(".on");
    if (on) dc.scrollLeft = on.offsetLeft - (dc.clientWidth - on.offsetWidth) / 2;
    ui.schedCenter = false;
  }
  if (bkSpy) { bkSpy.disconnect(); bkSpy = null; }
  var toc = document.getElementById("rtoc");
  if (toc && "IntersectionObserver" in window) {
    bkSpy = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var i = e.target.id.replace("rule-", "");
        toc.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b.dataset.i === i); });
      });
    }, { rootMargin: "-20% 0px -70% 0px" });
    document.querySelectorAll(".rcl").forEach(function (el) { bkSpy.observe(el); });
  }
}
function bkApply() {
  var view = document.getElementById("bkview"), stage = document.getElementById("bkstage"), vp = document.getElementById("bkvp");
  if (!view || !stage || !ui.bk) return;
  var b = ui.bk;
  stage.style.transform = "translate(" + b.x + "px," + b.y + "px) scale(" + b.s + ")";
  if (vp) { vp.setAttribute("x", -b.x / b.s); vp.setAttribute("y", -b.y / b.s); vp.setAttribute("width", view.clientWidth / b.s); vp.setAttribute("height", view.clientHeight / b.s); }
}
function bkFitScale() {
  var view = document.getElementById("bkview");
  return Math.min(view.clientWidth / bkSize.w, view.clientHeight / bkSize.h);
}
function bkFit() {
  var view = document.getElementById("bkview"); if (!view) return;
  var s = bkFitScale();
  ui.bk = { s: s, x: (view.clientWidth - bkSize.w * s) / 2, y: (view.clientHeight - bkSize.h * s) / 2 };
  bkApply();
}
function bkZoomAt(f, cx, cy) {
  var b = ui.bk, ns = Math.min(2, Math.max(bkFitScale() * 0.8, b.s * f));
  b.x = cx - (cx - b.x) * (ns / b.s); b.y = cy - (cy - b.y) * (ns / b.s); b.s = ns;
  bkApply();
}
function bkCenterOn(key, s) {
  var view = document.getElementById("bkview"), p = bkPos[key]; if (!view || !p) return;
  ui.bk = { s: s, x: view.clientWidth / 2 - (p.x + BK.CW / 2) * s, y: view.clientHeight / 2 - (p.y + BK.RH) * s };
  bkApply();
}
function bkBind() {
  var view = document.getElementById("bkview");
  if (!view) return;
  if (ui.bkFocus) { bkCenterOn(ui.bkFocus, Math.max(0.9, bkFitScale())); ui.bkFocus = null; }
  else if (!ui.bk) bkFit(); else bkApply();
  var pts = {}, start = null, moved = false, pinch = null;
  view.addEventListener("pointerdown", function (e) {
    if (e.target.closest(".bk-mini")) return;
    pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(pts);
    if (ids.length === 1) { start = { x: e.clientX, y: e.clientY, bx: ui.bk.x, by: ui.bk.y }; moved = false; }
    if (ids.length === 2) { var a = pts[ids[0]], c = pts[ids[1]]; pinch = { d: Math.hypot(a.x - c.x, a.y - c.y), s: ui.bk.s }; }
  });
  view.addEventListener("pointermove", function (e) {
    if (!pts[e.pointerId]) return;
    pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(pts), rc = view.getBoundingClientRect();
    if (ids.length === 2 && pinch) {
      var a = pts[ids[0]], c = pts[ids[1]], d = Math.hypot(a.x - c.x, a.y - c.y);
      bkZoomAt((pinch.s * d / pinch.d) / ui.bk.s, (a.x + c.x) / 2 - rc.left, (a.y + c.y) / 2 - rc.top); moved = true; return;
    }
    if (!start) return;
    var dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    if (!moved) { moved = true; view.classList.add("drag"); try { view.setPointerCapture(e.pointerId); } catch (x) {} }
    ui.bk.x = start.bx + dx; ui.bk.y = start.by + dy; bkApply();
  });
  function up(e) {
    delete pts[e.pointerId];
    if (Object.keys(pts).length < 2) pinch = null;
    if (!Object.keys(pts).length) { start = null; view.classList.remove("drag"); }
  }
  view.addEventListener("pointerup", up); view.addEventListener("pointercancel", up);
  view.addEventListener("click", function (e) { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  view.addEventListener("wheel", function (e) {
    e.preventDefault();
    var rc = view.getBoundingClientRect();
    bkZoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - rc.left, e.clientY - rc.top);
  }, { passive: false });
  var mini = document.getElementById("bkmini");
  function jump(e) {
    var svg = mini.querySelector("svg"), rc = svg.getBoundingClientRect();
    var sc = Math.min(rc.width / bkSize.w, rc.height / bkSize.h), ox = (rc.width - bkSize.w * sc) / 2, oy = (rc.height - bkSize.h * sc) / 2;
    var sx = (e.clientX - rc.left - ox) / sc, sy = (e.clientY - rc.top - oy) / sc;
    ui.bk.x = view.clientWidth / 2 - sx * ui.bk.s; ui.bk.y = view.clientHeight / 2 - sy * ui.bk.s; bkApply();
  }
  mini.addEventListener("pointerdown", function (e) { e.stopPropagation(); jump(e); mini.setPointerCapture(e.pointerId); mini.onpointermove = jump; });
  mini.addEventListener("pointerup", function () { mini.onpointermove = null; });
}
