/* 절크컵 — core: config, data model, lookups, persistence.
   Classic script (no build). Shares the global scope with views.js,
   admin.js and main.js, loaded in that order. */
"use strict";

/* ============================================================
   CONFIG
   WORKER_BASE holds the GitHub write token server-side (see worker/).
   It always reads/writes data/state.json = the LIVE season. Finished
   seasons are frozen copies under data/seasons/, read from the site.
   ============================================================ */
var WORKER_BASE = "https://api.zzp-craft-cup.workers.dev";
var IS_LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
// local testing only: ?api=http://localhost:8787 points at a test server
var LOCAL_API = IS_LOCAL && new URLSearchParams(location.search).get("api");
if (LOCAL_API) WORKER_BASE = LOCAL_API;
// ?rehearsal on localhost: admin without a login, saves stay in this tab only. The worker
// address points nowhere, so nothing can reach the live data.
var REHEARSAL = IS_LOCAL && new URLSearchParams(location.search).has("rehearsal");
if (REHEARSAL) WORKER_BASE = "http://127.0.0.1:9";
var POLL_MS = 8000;
var YOUTUBE_URL = "https://www.youtube.com/@-zzp";
var LIVE_URL = YOUTUBE_URL + "/live";
var DEFAULT_MAPS = ["15836805", "14595392", "25183322"];

var SEASONS = {
  s1: { id: "s1", label: "S1", teams: 32, archived: true, dataPath: "data/seasons/s1.json", maps: DEFAULT_MAPS, features: { schedule: false, info: false } },
  s2: { id: "s2", label: "S2", teams: 64, archived: false, dataPath: "data/state.json", maps: DEFAULT_MAPS, features: { schedule: true, info: true }, sponsor: "KRAFTON",
    // home page prize band: [title, amount in won, who gets it]
    prizes: [["우승", 1000000], ["준우승", 400000], ["MVP", 100000], ["씬스틸러상", 50000]],
    prizeNote: "결선 중계 라이브를 시청하고 열심히 응원하시는 분들께도 선물을 드립니다!" },
};
var SEASON_ORDER = ["s2", "s1"];
var LIVE_SEASON = "s2";

/* ---------------- format ---------------- */
function makeFormat(n) {
  var rounds = Math.round(Math.log(n) / Math.LN2), counts = [], labels = [], starts = [], start = 1;
  for (var r = 0; r < rounds; r++) {
    var inRound = n / Math.pow(2, r);
    counts.push(inRound / 2);
    labels.push(inRound === 2 ? "결승" : inRound + "강");
    starts.push(start);
    start += inRound / 2;
  }
  return { teams: n, rounds: rounds, counts: counts, labels: labels, starts: starts, finalRound: rounds - 1, finalKey: (rounds - 1) + "-0", total: n - 1 };
}

var S, F;
function setSeason(id) { S = SEASONS[id] || SEASONS[LIVE_SEASON]; F = makeFormat(S.teams); }
function withSeason(id, fn) { var pS = S, pF = F; setSeason(id); try { return fn(); } finally { S = pS; F = pF; } }
setSeason(LIVE_SEASON);

/* ---------------- small utils ---------------- */
function pad2(n) { return String(n).padStart(2, "0"); }
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function richText(s) {
  return esc(s || "").replace(/(https?:\/\/[^\s<]+)/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener">' + u + "</a>"; }).replace(/\n/g, "<br>");
}
function utf8ToBase64(str) {
  var bytes = new TextEncoder().encode(str), bin = "";
  for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}
function base64ToUtf8(b64) {
  var bin = atob(b64.replace(/\s/g, "")), bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
var WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
function isYmd(s) { return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s); }
function isHm(s) { return typeof s === "string" && /^\d{2}:\d{2}$/.test(s); }
function ymdDate(ymd) { var p = ymd.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
function fmtMd(ymd) { if (!isYmd(ymd)) return ""; var d = ymdDate(ymd); return (d.getMonth() + 1) + "/" + d.getDate() + "(" + WEEKDAYS[d.getDay()] + ")"; }
function todayYmd() { var d = new Date(); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
function daysUntil(ymd) { return Math.round((ymdDate(ymd) - ymdDate(todayYmd())) / 86400000); }
function dday(ymd) { var n = daysUntil(ymd); return n > 0 ? "D-" + n : n === 0 ? "D-DAY" : "마감"; }

/* ---------------- state ---------------- */
// Keeps unknown keys so a save never drops data another version wrote.
function normalizeState(parsed) {
  var st = parsed && typeof parsed === "object" ? clone(parsed) : {};
  function obj(v) { return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }
  st.drawn = !!st.drawn;
  st.drawnAt = st.drawnAt || null;
  st.order = Array.isArray(st.order) ? st.order : [];
  st.results = obj(st.results);
  st.teams = obj(st.teams);
  st.mapSeed = obj(st.mapSeed);
  st.matchNotes = obj(st.matchNotes);
  st.schedule = obj(st.schedule);   // "r-i" -> { date, time }  (optional per match)
  st.periods = obj(st.periods);     // "r"   -> { start, end }  (round window)
  st.applyClose = typeof st.applyClose === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(st.applyClose) ? st.applyClose : ""; // KST

  st.notices = Array.isArray(st.notices) ? st.notices : [];
  st.rules = Array.isArray(st.rules) ? st.rules : [];
  st.faq = Array.isArray(st.faq) ? st.faq : [];
  return st;
}

var state = normalizeState({ season: LIVE_SEASON });
var loaded = false;
var seasonCache = {};

/* ---------------- lookups ---------------- */
function teamOf(id, st) {
  var t = st.teams[String(id)];
  if (t && t.name) return t;
  return { name: "TEAM " + pad2(id), confirmed: false, players: (t && t.players) || [], placeholder: true, note: "" };
}
function teamName(id, st) { return id ? teamOf(id, st).name : null; }
function registeredIds(st) {
  var out = [];
  for (var id = 1; id <= S.teams; id++) { var t = st.teams[String(id)]; if (t && t.name) out.push(id); }
  return out;
}
function matchNo(r, i) { return F.starts[r] + i; }
function recOf(st, key) {
  var rec = st.results[key];
  if (!rec) return null;
  if (typeof rec === "string") return { w: rec, score: null };
  return rec;
}
function getMatch(r, i, st) {
  var isFinal = r === F.finalRound, a, b, rec;
  if (r === 0) {
    a = st.order[2 * i] || null; b = st.order[2 * i + 1] || null;
    rec = recOf(st, "0-" + i);
  } else {
    var m0 = getMatch(r - 1, 2 * i, st), m1 = getMatch(r - 1, 2 * i + 1, st);
    a = winnerId(m0); b = winnerId(m1);
    rec = a && b ? recOf(st, r + "-" + i) : null;
  }
  return { r: r, i: i, key: r + "-" + i, no: matchNo(r, i), a: a, b: b, winner: rec ? rec.w : null, score: rec ? rec.score : null, bye: rec ? !!rec.bye : false, forfeit: rec ? !rec.bye && !!rec.forfeit : false, replay: rec ? !!rec.replay : false, games: isFinal && rec ? rec.games || [] : null, isFinal: isFinal, rec: rec };
}
// Word shown in place of a score when there is none.
function winWord(m, lost) { return m.bye ? "부전승" : m.forfeit ? (lost ? "몰수패" : "몰수승") : lost ? "패" : "승"; }
function winnerId(m) { return m.winner ? (m.winner === "a" ? m.a : m.b) : null; }
function roundMatches(r, st) { var out = []; for (var i = 0; i < F.counts[r]; i++) out.push(getMatch(r, i, st)); return out; }
function championOf(st) { return st.drawn ? winnerId(getMatch(F.finalRound, 0, st)) : null; }

// Score as two numbers for display: "13:5" -> [13,5]; final -> game wins.
function scorePair(m) {
  if (m.isFinal && m.games && m.games.length) {
    var a = m.games.filter(function (g) { return g === "a"; }).length;
    return [a, m.games.length - a];
  }
  if (!m.score) return null;
  var p = String(m.score).split(/[:\-]/).map(function (x) { return parseInt(x, 10); });
  return p.length === 2 && !isNaN(p[0]) && !isNaN(p[1]) ? p : null;
}
function schedOf(st, r, i) {
  var s = st.schedule && st.schedule[r + "-" + i];
  if (!s || !isYmd(s.date)) return null;
  return { date: s.date, time: isHm(s.time) ? s.time : "", room: s.room === "a" || s.room === "b" || s.room === "staff" ? s.room : "" };
}
// Who opens the in-game room for a match: one of the two teams, or staff.
function roomText(m, sc, st) {
  if (!sc || !sc.room) return "";
  return sc.room === "staff" ? "운영진" : teamName(sc.room === "a" ? m.a : m.b, st);
}
// Another staff-opened match at the same date and time (staff can only run one room at once).
function staffClash(st, key, sc) {
  if (!sc || sc.room !== "staff" || !sc.time) return false;
  return Object.keys(st.schedule || {}).some(function (k) {
    if (k === key) return false;
    var p = k.split("-"), o = schedOf(st, +p[0], +p[1]);
    return o && o.room === "staff" && o.date === sc.date && o.time === sc.time && !getMatch(+p[0], +p[1], st).winner;
  });
}
function periodOf(st, r) {
  var p = st.periods && st.periods[String(r)];
  if (!p) return null;
  return { start: isYmd(p.start) ? p.start : "", end: isYmd(p.end) ? p.end : "" };
}
// Application deadline ("YYYY-MM-DDTHH:MM", Korean time); the bot closes applications then, or at 64 teams.
function applyCloseAt(st) { return st.applyClose ? Date.parse(st.applyClose + ":00+09:00") : 0; }
function applyClosed(st) { var t = applyCloseAt(st); return registeredIds(st).length >= S.teams || (t > 0 && Date.now() >= t); }
function mapSeedOf(st, r, i) { return (st.mapSeed && st.mapSeed[r + "-" + i]) || null; }
function noteOf(st, r, i) {
  var raw = st.matchNotes && st.matchNotes[r + "-" + i];
  if (!raw) return "";
  return typeof raw === "string" ? raw : raw.memo || "";
}
// Which round is being played now (first with an unfinished match).
function currentRound(st) {
  if (!st.drawn) return -1;
  for (var r = 0; r <= F.finalRound; r++) {
    var ms = roundMatches(r, st);
    if (ms.some(function (m) { return !m.winner; })) return r;
  }
  return F.finalRound;
}
function phase(st) {
  if (!st.drawn) return { key: "predraw" };
  if (championOf(st)) return { key: "done" };
  return { key: "live", round: currentRound(st) };
}
function teamPath(id, st) {
  var out = [], sid = String(id);
  if (!st.drawn) return out;
  var pos = st.order.indexOf(sid);
  if (pos < 0) return out;
  var i0 = Math.floor(pos / 2);
  for (var r = 0; r <= F.finalRound; r++) {
    var m = getMatch(r, Math.floor(i0 / Math.pow(2, r)), st);
    if (m.a !== sid && m.b !== sid) break;
    var mine = m.a === sid ? "a" : "b";
    out.push({ m: m, mine: mine });
    if (!m.winner || m.winner !== mine) break;
  }
  return out;
}
function teamStatus(id, st) {
  var path = teamPath(id, st);
  if (!path.length) return { key: "pending" };
  var last = path[path.length - 1];
  if (!last.m.winner) return { key: "alive", round: last.m.r };
  if (last.m.winner !== last.mine) return { key: "out", round: last.m.r };
  return { key: "champion" };
}

/* ---------------- stats ---------------- */
function sidesOf(rec) {
  // every per-game stat block of a match: [{a:[...], b:[...]}, ...]
  if (!rec) return [];
  if (rec.gameStats) return rec.gameStats.filter(Boolean);
  return rec.stats ? [rec.stats] : [];
}
function matchPlayerTotals(m) {
  var out = { a: Object.create(null), b: Object.create(null) };
  sidesOf(m.rec).forEach(function (g) {
    ["a", "b"].forEach(function (side) {
      (g[side] || []).forEach(function (p) {
        if (!p || !p.nick || (p.kills == null && p.dmg == null)) return;
        var t = out[side][p.nick] || (out[side][p.nick] = { nick: p.nick, kills: 0, dmg: 0 });
        t.kills += p.kills || 0; t.dmg += p.dmg || 0;
      });
    });
  });
  return { a: Object.values(out.a), b: Object.values(out.b) };
}
function statRows(st, onlyRound) {
  var totals = Object.create(null);
  for (var r = 0; r <= F.finalRound; r++) {
    if (onlyRound != null && r !== onlyRound) continue;
    roundMatches(r, st).forEach(function (m) {
      sidesOf(m.rec).forEach(function (g) {
        [["a", m.a], ["b", m.b]].forEach(function (pair) {
          (g[pair[0]] || []).forEach(function (p) {
            if (!p || !p.nick || !pair[1] || (p.kills == null && p.dmg == null)) return;
            var k = pair[1] + "|" + p.nick;
            var t = totals[k] || (totals[k] = { nick: p.nick, teamId: pair[1], kills: 0, dmg: 0, games: 0 });
            t.kills += p.kills || 0; t.dmg += p.dmg || 0; t.games += 1;
          });
        });
      });
    });
  }
  return Object.values(totals);
}
function sortRows(rows, by) {
  var a2 = by === "dmg" ? "kills" : "dmg";
  return rows.slice().sort(function (x, y) { return (y[by] - x[by]) || (y[a2] - x[a2]); });
}

/* ---------------- admin session ---------------- */
var isAdmin = false, ADMIN_TOKEN = "";
try {
  var _s = sessionStorage.getItem("zzp_admin_session"), _e = Number(sessionStorage.getItem("zzp_admin_exp") || 0);
  if (_s && _e > Date.now()) { isAdmin = true; ADMIN_TOKEN = _s; }
  if (REHEARSAL) { isAdmin = true; ADMIN_TOKEN = ""; }
} catch (e) {}
function canEdit() { return isAdmin && !S.archived; }
function dropSession() {
  isAdmin = false; ADMIN_TOKEN = "";
  try { sessionStorage.removeItem("zzp_admin_session"); sessionStorage.removeItem("zzp_admin_exp"); } catch (e) {}
}
async function adminLogin(pass) {
  var res;
  try {
    res = await fetch(WORKER_BASE + "/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode: pass }) });
  } catch (e) { return { ok: false, error: "network" }; }
  if (res.status === 401) return { ok: false, error: "wrong" };
  var body = await res.json().catch(function () { return null; });
  if (!res.ok || !body || !body.ok) return { ok: false, error: "server" };
  isAdmin = true; ADMIN_TOKEN = body.token;
  try { sessionStorage.setItem("zzp_admin_session", body.token); sessionStorage.setItem("zzp_admin_exp", String(body.exp)); } catch (e) {}
  return { ok: true };
}

/* ---------------- persistence ---------------- */
async function fetchSeasonState(id) {
  var cfg = SEASONS[id];
  try {
    var res = null;
    // live season: straight from the worker (latest save, no redeploy needed)
    // local preview reads the files in the folder (?mock=path for test data)
    var mock = IS_LOCAL && !cfg.archived && new URLSearchParams(location.search).get("mock");
    if (!cfg.archived && (!IS_LOCAL || LOCAL_API)) { try { res = await fetch(WORKER_BASE + "/public/state", { cache: "no-store" }); } catch (e) { res = null; } }
    if (!res || !res.ok) res = await fetch((mock || cfg.dataPath) + "?_=" + Date.now(), { cache: "no-store" });
    if (!res.ok) return null;
    var st = normalizeState(await res.json());
    seasonCache[id] = st;
    return st;
  } catch (e) { return null; }
}

async function fetchShaAndState() {
  var res = await fetch(WORKER_BASE + "/state", { cache: "no-store", headers: { Authorization: "Bearer " + ADMIN_TOKEN } });
  if (res.status === 401) { dropSession(); throw new Error("로그인이 만료됐어요. 다시 로그인해 주세요."); }
  if (!res.ok) throw new Error("불러오기 실패 (HTTP " + res.status + ")");
  var j = await res.json();
  return { sha: j.sha, state: normalizeState(JSON.parse(base64ToUtf8(j.content))) };
}
async function writeState(ns, sha) {
  var res = await fetch(WORKER_BASE + "/save", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: ADMIN_TOKEN, sha: sha, content: utf8ToBase64(JSON.stringify(ns, null, 2)) }),
  });
  if (res.status === 401) { dropSession(); throw new Error("로그인이 만료됐어요. 다시 로그인해 주세요."); }
  var p = await res.json().catch(function () { return null; });
  if (p && p.status === "conflict") return "conflict";
  if (!res.ok || !p || p.status === "error") throw new Error((p && p.detail) || "HTTP " + res.status);
  return "ok";
}

var saving = false;
var undoStack = []; // previous states for one-step undo of the last save
// Read the latest copy, apply `mutate`, write it back. `mutate` returns the
// new state or null to cancel. Retries once on a sha conflict.
async function save(mutate, label) {
  if (!canEdit()) return { status: "denied" };
  if (saving) { toast("저장 중이에요. 잠시 후 다시 해 주세요."); return { status: "busy" }; }
  if (REHEARSAL) {
    var rn = mutate(clone(state));
    if (!rn) return { status: "noop" };
    undoStack.push({ label: label || "", state: state });
    state = rn; seasonCache[S.id] = rn; render(); setSaveState("saved");
    return { status: "ok" };
  }
  saving = true; setSaveState("saving");
  var before = state;
  try {
    for (var attempt = 0; attempt < 2; attempt++) {
      var fresh = await fetchShaAndState();
      if (fresh.state.season !== LIVE_SEASON) throw new Error("서버 데이터가 " + LIVE_SEASON.toUpperCase() + " 파일이 아니에요. 저장을 멈췄어요.");
      var ns = mutate(clone(fresh.state));
      if (!ns) { setSaveState("idle"); return { status: "noop" }; }
      state = ns; seasonCache[S.id] = ns; render();
      var r = await writeState(ns, fresh.sha);
      if (r === "ok") {
        undoStack.push({ label: label || "", state: fresh.state });
        if (undoStack.length > 10) undoStack.shift();
        lastSavedFp = JSON.stringify(ns); lastSaveAt = Date.now();
        setSaveState("saved");
        return { status: "ok" };
      }
    }
    throw new Error("다른 저장과 겹쳤어요. 다시 시도해 주세요.");
  } catch (e) {
    state = before; seasonCache[S.id] = before; render();
    setSaveState("error");
    toast(e.message || String(e));
    return { status: "error" };
  } finally {
    saving = false;
  }
}
async function undoLast() {
  var last = undoStack.pop();
  if (!last) return;
  var prev = last.state;
  var r = await save(function () { return clone(prev); }, "되돌리기");
  if (r.status === "ok") { undoStack.pop(); toast("되돌렸어요"); }
  else undoStack.push(last);
}
var lastSavedFp = null, lastSaveAt = 0;

/* ---------------- map & seed ---------------- */
// Each map at least twice per round (when the round is big enough),
// the rest random; seed 1 goes to a random side.
function generateMapSeed(round) {
  var maps = S.maps, count = F.counts[round];
  var minEach = Math.min(2, Math.floor(count / maps.length)), pool = [];
  maps.forEach(function (map) { for (var k = 0; k < minEach; k++) pool.push(map); });
  while (pool.length < count) pool.push(maps[Math.floor(Math.random() * maps.length)]);
  for (var s = pool.length - 1; s > 0; s--) { var j = Math.floor(Math.random() * (s + 1)); var t = pool[s]; pool[s] = pool[j]; pool[j] = t; }
  var out = {};
  for (var i = 0; i < count; i++) out[round + "-" + i] = { map: pool[i], first: Math.random() < 0.5 ? "a" : "b" };
  // the final is best of 3: one map per game, all different
  if (round === F.finalRound) { var fm = finalMaps(); out[round + "-0"].map = fm[0]; out[round + "-0"].maps = fm; }
  return out;
}
function finalMaps() {
  var m = S.maps.slice();
  for (var s = m.length - 1; s > 0; s--) { var j = Math.floor(Math.random() * (s + 1)); var t = m[s]; m[s] = m[j]; m[j] = t; }
  while (m.length < 3) m.push(S.maps[Math.floor(Math.random() * S.maps.length)]);
  return m.slice(0, 3);
}
// "A" for a single game, "A / B / C" for the final's three games
function mapText(ms) { return ms.maps && ms.maps.length ? ms.maps.join(" / ") : ms.map; }
function roundHasMapSeed(st, round) {
  for (var i = 0; i < F.counts[round]; i++) if (st.mapSeed[round + "-" + i]) return true;
  return false;
}
