/* 절크컵 S2 참가 신청서
   디스코드 봇이 준 본인 전용 링크(?t=...)로만 열립니다. */
(function () {
  "use strict";

  var WORKER_BASE = "https://api.zzp-craft-cup.workers.dev";
  // local testing only: http://localhost:5173/apply?t=...&api=http://localhost:8787
  var qs = new URLSearchParams(location.search);
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && qs.get("api")) WORKER_BASE = qs.get("api");
  var TOKEN = qs.get("t") || "";

  // ⚠ 화면 문구 초안 — 운영진 승인 전
  var COPY = {
    title: "참가 신청서",
    sub: "팀장이 팀 전체를 한 번에 신청해요.",
    who: function (n) { return n + " 님으로 신청해요"; },
    whoHint: "디스코드 계정",
    team: "팀",
    teamName: "팀명",
    roster: "선수 명단",
    load: "S1 명단 불러오기",
    loadNone: "선택 안 함",
    nick: "게임 닉네임",
    uid: "UID",
    optional: "선택",
    submit: "신청하기",
    resubmit: "수정해서 다시 신청",
    sending: "보내는 중…",
    pendingBadge: "검토 중",
    rejectedBadge: "반려됨",
    rejectedWhy: function (r) { return "반려 사유: " + r; },
    editingNote: "검토 전까지는 내용을 고쳐서 다시 낼 수 있어요.",
    doneTitle: "신청이 접수됐어요",
    doneBody: "운영진 확인 후 디스코드에 팀 채널이 열려요.",
    doneEdited: "수정한 내용으로 다시 접수됐어요",
    noToken: "디스코드에서 [참가 신청] 버튼을 눌러 들어와 주세요.",
    expired: "링크 시간이 지났어요. 디스코드에서 [참가 신청]을 다시 눌러 주세요.",
    closed: "지금은 참가 신청 기간이 아니에요.",
    approved: "이미 참가가 확정된 팀이에요. 디스코드 팀 채널을 확인해 주세요.",
    netErr: "연결에 문제가 있어요. 잠시 후 다시 시도해 주세요.",
    fieldErr: {
      required: "입력해 주세요",
      too_long: "너무 길어요",
      uid_format: "숫자만 입력해 주세요",
      uid_dup_in_form: "같은 UID가 두 번 들어갔어요",
      uid_taken: "다른 팀에 이미 등록된 UID예요",
      name_taken: "이미 있는 팀명이에요",
    },
  };
  var ROLES = ["팀장", "팀원", "팀원", "팀원", "후보"];

  var root = document.getElementById("ap");
  var me = null, s1Teams = [], errors = {}, busy = false;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function stateView(badge, title, body, extra) {
    root.innerHTML = '<div class="ap-state">' + (badge || "") +
      '<div class="big">' + esc(title) + "</div>" + (body ? "<p>" + esc(body) + "</p>" : "") + (extra || "") + "</div>";
  }

  function readForm() {
    var players = ROLES.map(function (_, i) {
      return {
        nick: (document.getElementById("p" + i + "-nick") || {}).value || "",
        uid: (document.getElementById("p" + i + "-uid") || {}).value || "",
      };
    });
    return { teamName: (document.getElementById("teamName") || {}).value || "", players: players };
  }

  // same rules as the worker, so most mistakes show before sending
  function check(f) {
    var e = {}, seen = {};
    var name = f.teamName.trim();
    if (!name) e.teamName = "required"; else if (name.length > 30) e.teamName = "too_long";
    f.players.forEach(function (p, i) {
      var nick = p.nick.trim(), uid = p.uid.trim();
      if (i === 4 && !nick && !uid) return;
      if (!nick) e["p" + i + ".nick"] = "required"; else if (nick.length > 24) e["p" + i + ".nick"] = "too_long";
      if (!uid) e["p" + i + ".uid"] = "required";
      else if (!/^\d{5,20}$/.test(uid)) e["p" + i + ".uid"] = "uid_format";
      else if (seen[uid] !== undefined) e["p" + i + ".uid"] = "uid_dup_in_form";
      else seen[uid] = i;
    });
    return e;
  }

  function field(id, label, value, key, attrs) {
    var code = errors[key];
    return '<label class="f"><span class="l">' + esc(label) + "</span>" +
      '<input id="' + id + '" value="' + esc(value) + '" autocomplete="off" ' + (attrs || "") + (code ? ' class="bad"' : "") + ">" +
      '<div class="err" data-err="' + key + '">' + (code ? esc(COPY.fieldErr[code] || code) : "") + "</div></label>";
  }

  function renderForm(prefill) {
    var app = me.application;
    var data = prefill || (app ? { teamName: app.teamName, players: app.players } : { teamName: "", players: [] });
    var banner = "";
    if (app && app.status === "pending") {
      banner = '<div class="ap-card"><span class="ap-badge">' + COPY.pendingBadge + '</span> <span class="ap-note">' + esc(COPY.editingNote) + "</span></div>";
    } else if (app && app.status === "rejected") {
      banner = '<div class="ap-card"><span class="ap-badge warn">' + COPY.rejectedBadge + '</span> <span class="ap-note">' + esc(COPY.rejectedWhy(app.reason)) + "</span></div>";
    }
    var loadSel = s1Teams.length
      ? '<select id="s1load"><option value="">' + esc(COPY.load) + "</option>" +
        s1Teams.map(function (t, i) { return '<option value="' + i + '">' + esc(t.name) + "</option>"; }).join("") + "</select>"
      : "";

    root.innerHTML =
      '<div class="ap-who"><span class="dot"></span><div><b>' + esc(COPY.who(me.user.name)) + "</b><br><span>" + esc(COPY.whoHint) + "</span></div></div>" +
      "<h1>" + esc(COPY.title) + '</h1><p class="ap-sub">' + esc(COPY.sub) + "</p>" + banner +
      '<div class="ap-card"><h2>' + esc(COPY.team) + "</h2>" + field("teamName", COPY.teamName, data.teamName, "teamName", 'maxlength="30"') + "</div>" +
      '<div class="ap-card"><h2>' + esc(COPY.roster) + loadSel + "</h2>" +
      ROLES.map(function (role, i) {
        var p = (data.players && data.players[i]) || {};
        return '<div class="pl' + (i === 0 ? " cap" : "") + '"><div class="r">' + role + (i === 4 ? "<small>" + COPY.optional + "</small>" : "") + "</div>" +
          field("p" + i + "-nick", COPY.nick, p.nick || "", "p" + i + ".nick", 'maxlength="24"') +
          field("p" + i + "-uid", COPY.uid, p.uid || "", "p" + i + ".uid", 'inputmode="numeric" maxlength="20"') + "</div>";
      }).join("") + "</div>" +
      '<div class="ap-actions"><button class="primary" id="send"' + (busy ? " disabled" : "") + ">" +
      esc(busy ? COPY.sending : (app && app.status === "pending" ? COPY.resubmit : COPY.submit)) + "</button>" +
      '<span class="ap-note" id="formMsg"></span></div>';

    document.getElementById("send").onclick = submit;
    var sel = document.getElementById("s1load");
    if (sel) sel.onchange = function () {
      var t = s1Teams[+sel.value];
      if (!t) return;
      errors = {};
      renderForm({ teamName: t.name, players: t.players });
    };
    // clear a field's error as soon as it's edited
    root.querySelectorAll("input").forEach(function (inp) {
      inp.addEventListener("input", function () {
        inp.classList.remove("bad");
        var key = inp.id === "teamName" ? "teamName" : inp.id.replace("-", ".");
        var el = root.querySelector('[data-err="' + key + '"]');
        if (el) el.textContent = "";
      });
    });
  }

  async function submit() {
    if (busy) return;
    var f = readForm();
    errors = check(f);
    if (Object.keys(errors).length) { renderForm(f); return; }
    busy = true; renderForm(f);
    try {
      var res = await fetch(WORKER_BASE + "/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ t: TOKEN, teamName: f.teamName, players: f.players }),
      });
      var body = await res.json().catch(function () { return {}; });
      busy = false;
      if (body.ok) {
        stateView('<span class="ap-badge">' + COPY.pendingBadge + "</span>", body.edited ? COPY.doneEdited : COPY.doneTitle, COPY.doneBody, summary(f));
        return;
      }
      if (body.error === "invalid") { errors = body.fields || {}; renderForm(f); return; }
      if (body.error === "expired") return stateView("", COPY.expired);
      if (body.error === "closed") return stateView("", COPY.closed);
      if (body.error === "already_approved") return stateView("", COPY.approved);
      renderForm(f);
      document.getElementById("formMsg").textContent = COPY.netErr;
    } catch (e) {
      busy = false; renderForm(f);
      document.getElementById("formMsg").textContent = COPY.netErr;
    }
  }

  function summary(f) {
    return '<div class="ap-card ap-review"><div class="row"><span>' + esc(f.teamName) + "</span><span></span></div>" +
      f.players.map(function (p, i) {
        if (!p.nick.trim()) return "";
        return '<div class="row num"><span>' + ROLES[i] + " · " + esc(p.nick.trim()) + "</span><span>" + esc(p.uid.trim()) + "</span></div>";
      }).join("") + "</div>";
  }

  async function loadS1() {
    try {
      var s = await (await fetch("data/seasons/s1.json", { cache: "no-store" })).json();
      s1Teams = Object.keys(s.teams || {}).map(function (k) {
        var t = s.teams[k];
        return { name: t.name, players: (t.players || []).map(function (p) { return { nick: p.nick || "", uid: p.uid || "" }; }) };
      }).filter(function (t) { return t.name; }).sort(function (a, b) { return a.name.localeCompare(b.name, "ko"); });
    } catch (e) { s1Teams = []; }
  }

  async function start() {
    if (!TOKEN) return stateView("", COPY.noToken);
    try {
      var res = await fetch(WORKER_BASE + "/apply/me?t=" + encodeURIComponent(TOKEN), { cache: "no-store" });
      var body = await res.json();
      if (!body.ok) return stateView("", COPY.expired);
      me = body;
    } catch (e) {
      return stateView("", COPY.netErr);
    }
    if (me.approved) return stateView("", COPY.approved);
    if (!me.open) return stateView("", COPY.closed);
    await loadS1();
    renderForm();
  }

  start();
})();
