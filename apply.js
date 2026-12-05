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
    shotHint: "선수마다 닉네임·UID·레벨이 보이는 계정 정보 캡처를 올려 주세요.",
    shotExample: "예시 · 프로필 › 기본 정보",
    shotPick: "계정 캡처 올리기",
    shotChange: "바꾸기",
    shotKept: "올린 캡처 그대로",
    emblem: "엠블럼",
    emblemHint: "선착순이에요. 신청서를 내는 순간 그 팀 것으로 확정돼요.",
    emblemNo: function (id) { return Number(id) + "번 엠블럼"; },
    emblemPick: "이걸로 할게요",
    emblemBack: "다른 거 볼게요",
    emblemChange: "바꾸기",
    emblemLocked: "낸 엠블럼은 바꿀 수 없어요. 바꾸려면 운영진에게 말해 주세요.",
    emblemTaken: "이미 다른 팀이 골랐어요",
    emblemNameHolder: "팀명",
    fieldErr: {
      shot_required: "계정 캡처를 올려 주세요",
      shot_bad: "이미지 파일만 올릴 수 있어요",
      shot_too_big: "이미지가 너무 커요",
      required: "입력해 주세요",
      too_long: "너무 길어요",
      uid_format: "숫자만 입력해 주세요",
      uid_dup_in_form: "같은 UID가 두 번 들어갔어요",
      uid_taken: "다른 팀에 이미 등록된 UID예요",
      name_taken: "이미 있는 팀명이에요",
      emblem_required: "엠블럼을 골라 주세요",
      emblem_taken: "방금 다른 팀이 가져갔어요. 다른 엠블럼을 골라 주세요",
    },
  };
  var ROLES = ["팀장", "팀원", "팀원", "팀원", "팀원"]; // labels only; the 5th is still saved as 후보

  var root = document.getElementById("ap");
  var me = null, errors = {}, busy = false;
  // emblem: pick = chosen template id ("01".."64"); taken = ids other teams hold; gridOpen = list shown
  var pick = null, taken = {}, gridOpen = false;
  // picked screenshots per player slot: { blob, url } (kept across re-renders)
  var shots = [null, null, null, null, null];
  var SHOT_MAX_SIDE = 1600, SHOT_MAX_BYTES = 5 * 1024 * 1024;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function stateView(badge, title, body, extra) {
    root.innerHTML = '<div class="ap-state">' + (badge || "") +
      '<div class="big">' + esc(title) + "</div>" + (body ? "<p>" + esc(body) + "</p>" : "") + (extra || "") + "</div>";
  }

  // drop spaces, turn full-width digits into normal ones
  function cleanUid(v) {
    return v.replace(/\s+/g, "").replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); });
  }

  function readForm() {
    var players = ROLES.map(function (_, i) {
      return {
        nick: (document.getElementById("p" + i + "-nick") || {}).value || "",
        uid: cleanUid((document.getElementById("p" + i + "-uid") || {}).value || ""),
      };
    });
    return { teamName: (document.getElementById("teamName") || {}).value || "", players: players };
  }

  // a screenshot already sent with the pending application, for this slot
  function keptShot(i) {
    var app = me && me.application;
    return !!(app && app.status === "pending" && app.shots && app.shots[i]);
  }

  // same rules as the worker, so most mistakes show before sending
  function check(f) {
    var e = {}, seen = {};
    var name = f.teamName.trim();
    if (!name) e.teamName = "required"; else if (name.length > 30) e.teamName = "too_long";
    if (!lockedEmblem() && !pick) e.emblem = "emblem_required";
    f.players.forEach(function (p, i) {
      var nick = p.nick.trim(), uid = p.uid.trim();
      if (i === 4 && !nick && !uid) return;
      if (!shots[i] && !keptShot(i)) e["p" + i + ".shot"] = "shot_required";
      if (!nick) e["p" + i + ".nick"] = "required"; else if (nick.length > 24) e["p" + i + ".nick"] = "too_long";
      if (!uid) e["p" + i + ".uid"] = "required";
      else if (!/^\d{1,20}$/.test(uid)) e["p" + i + ".uid"] = "uid_format";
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

  function shotSlot(i) {
    var key = "p" + i + ".shot", code = errors[key], s = shots[i];
    var inner;
    if (s) {
      inner = '<img src="' + s.url + '" alt=""><span class="t">' + esc(COPY.shotChange) + "</span>";
    } else if (keptShot(i)) {
      inner = '<span class="ok">✓</span><span class="t">' + esc(COPY.shotKept) + '</span><span class="sub">' + esc(COPY.shotChange) + "</span>";
    } else {
      inner = '<span class="plus">+</span><span class="t">' + esc(COPY.shotPick) + "</span>";
    }
    return '<div class="shot-wrap"><label class="shot' + (s || keptShot(i) ? " has" : "") + (code ? " bad" : "") + '">' +
      '<input type="file" accept="image/*" data-shot="' + i + '" hidden>' + inner + "</label>" +
      '<div class="err" data-err="' + key + '">' + (code ? esc(COPY.fieldErr[code] || code) : "") + "</div></div>";
  }

  // shrink to a JPEG so phone photos upload fast; keep the original if the browser can't decode it
  async function shrink(file) {
    if (!/^image\//.test(file.type || "")) throw new Error("shot_bad");
    try {
      var bmp = await createImageBitmap(file);
      var scale = Math.min(1, SHOT_MAX_SIDE / Math.max(bmp.width, bmp.height));
      var c = document.createElement("canvas");
      c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      var blob = await new Promise(function (ok) { c.toBlob(ok, "image/jpeg", 0.85); });
      if (blob) return blob;
    } catch (e) { /* fall through */ }
    if (file.size > SHOT_MAX_BYTES) throw new Error("shot_too_big");
    return file;
  }

  async function setShot(i, file) {
    var key = "p" + i + ".shot";
    try {
      var blob = await shrink(file);
      if (blob.size > SHOT_MAX_BYTES) throw new Error("shot_too_big");
      if (shots[i]) URL.revokeObjectURL(shots[i].url);
      shots[i] = { blob: blob, url: URL.createObjectURL(blob) };
      delete errors[key];
    } catch (e) {
      errors[key] = e.message === "shot_too_big" ? "shot_too_big" : "shot_bad";
    }
  }

  // the emblem already sent with the pending application: fixed, not re-picked here
  function lockedEmblem() {
    var app = me && me.application;
    return app && app.status === "pending" && app.emblem ? app.emblem : null;
  }

  function emblemCard(teamName) {
    var lock = lockedEmblem(), id = lock || pick, code = errors.emblem;
    var nm = teamName.trim() || COPY.emblemNameHolder;
    var head = '<div class="em-h"><span class="l">' + esc(COPY.emblem) + "</span></div>";
    if (id && !gridOpen) {
      return head + '<div class="em-pick"><div class="em-big" id="emBig">' + emblemSvg(id, nm) + "</div><div class=\"em-side\">" +
        "<b>" + esc(COPY.emblemNo(id)) + "</b>" +
        (lock ? '<p class="ap-note">' + esc(COPY.emblemLocked) + "</p>" : '<button type="button" class="ghost sm" data-em-open>' + esc(COPY.emblemChange) + "</button>") +
        "</div></div>";
    }
    return head + '<p class="ap-hint">' + esc(COPY.emblemHint) + "</p>" +
      '<div class="em-grid' + (code ? " bad" : "") + '">' + EMBLEM_IDS.map(function (k) {
        var off = taken[k];
        return '<button type="button" class="em-cell' + (off ? " off" : "") + (k === pick ? " on" : "") + '" data-em="' + k + '"' +
          (off ? ' disabled title="' + esc(COPY.emblemTaken) + '"' : "") + ' aria-label="' + esc(COPY.emblemNo(k)) + '">' +
          '<img src="' + emblemSrc(k, true) + '" alt="" loading="lazy"></button>';
      }).join("") + "</div>" +
      '<div class="err" data-err="emblem">' + (code ? esc(COPY.fieldErr[code] || code) : "") + "</div>";
  }

  // big preview of one template with the typed team name, then confirm
  function emblemDialog(id) {
    var nm = ((document.getElementById("teamName") || {}).value || "").trim() || COPY.emblemNameHolder;
    var d = document.createElement("div");
    d.className = "em-dlg";
    d.innerHTML = '<div class="em-box" role="dialog" aria-modal="true" aria-label="' + esc(COPY.emblemNo(id)) + '">' +
      '<div class="em-big">' + emblemSvg(id, nm) + "</div><b>" + esc(COPY.emblemNo(id)) + "</b>" +
      '<div class="em-btns"><button type="button" class="ghost" data-x>' + esc(COPY.emblemBack) + '</button>' +
      '<button type="button" class="primary" data-ok>' + esc(COPY.emblemPick) + "</button></div></div>";
    function close() { d.remove(); document.removeEventListener("keydown", key); }
    function key(e) { if (e.key === "Escape") close(); }
    d.addEventListener("click", function (e) {
      if (e.target === d || e.target.closest("[data-x]")) return close();
      if (e.target.closest("[data-ok]")) {
        close();
        var f = readForm();
        pick = id; gridOpen = false; delete errors.emblem;
        renderForm(f);
        var el = document.getElementById("emBig");
        if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    });
    document.addEventListener("keydown", key);
    document.body.appendChild(d);
    d.querySelector("[data-ok]").focus();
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
    root.innerHTML =
      '<div class="ap-who"><span class="dot"></span><div><b>' + esc(COPY.who(me.user.name)) + "</b><br><span>" + esc(COPY.whoHint) + "</span></div></div>" +
      "<h1>" + esc(COPY.title) + '</h1><p class="ap-sub">' + esc(COPY.sub) + "</p>" + banner +
      '<div class="ap-card"><h2>' + esc(COPY.team) + "</h2>" + field("teamName", COPY.teamName, data.teamName, "teamName", 'maxlength="30"') +
      '<div class="em-wrap" id="emWrap">' + emblemCard(data.teamName || "") + "</div></div>" +
      '<div class="ap-card"><h2>' + esc(COPY.roster) + "</h2>" +
      '<p class="ap-hint">' + esc(COPY.shotHint) + "</p>" +
      '<a class="ap-example" href="assets/shot-example.jpg" target="_blank" rel="noopener"><img src="assets/shot-example.jpg" alt="" loading="lazy"><span>' + esc(COPY.shotExample) + "</span></a>" +
      ROLES.map(function (role, i) {
        var p = (data.players && data.players[i]) || {};
        return '<div class="pl' + (i === 0 ? " cap" : "") + '"><div class="r">' + role + (i === 4 ? "<small>" + COPY.optional + "</small>" : "") + "</div>" +
          field("p" + i + "-nick", COPY.nick, p.nick || "", "p" + i + ".nick", 'maxlength="24"') +
          field("p" + i + "-uid", COPY.uid, p.uid || "", "p" + i + ".uid", 'inputmode="numeric" maxlength="20"') +
          shotSlot(i) + "</div>";
      }).join("") + "</div>" +
      '<div class="ap-actions"><button class="primary" id="send"' + (busy ? " disabled" : "") + ">" +
      esc(busy ? COPY.sending : (app && app.status === "pending" ? COPY.resubmit : COPY.submit)) + "</button>" +
      '<span class="ap-note" id="formMsg"></span></div>';

    document.getElementById("send").onclick = submit;
    // emblem: open the list again, or preview one
    document.getElementById("emWrap").addEventListener("click", function (e) {
      if (e.target.closest("[data-em-open]")) { var f = readForm(); gridOpen = true; renderForm(f); return; }
      var b = e.target.closest("[data-em]");
      if (b && !b.disabled) emblemDialog(b.dataset.em);
    });
    // the picked emblem shows the team name as it's typed
    document.getElementById("teamName").addEventListener("input", function (e) {
      var big = document.getElementById("emBig"), id = lockedEmblem() || pick;
      if (big && id) big.innerHTML = emblemSvg(id, e.target.value.trim() || COPY.emblemNameHolder);
    });
    // screenshots: re-render with what's typed so far, so nothing is lost
    root.querySelectorAll("input[data-shot]").forEach(function (inp) {
      inp.addEventListener("change", async function () {
        if (!inp.files || !inp.files[0]) return;
        var f = readForm();
        await setShot(Number(inp.dataset.shot), inp.files[0]);
        renderForm(f);
      });
    });
    // clear a field's error as soon as it's edited
    root.querySelectorAll("input:not([type=file])").forEach(function (inp) {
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
      var fd = new FormData();
      fd.append("data", JSON.stringify({ t: TOKEN, teamName: f.teamName, players: f.players, emblem: lockedEmblem() || pick }));
      shots.forEach(function (s, i) { if (s) fd.append("shot" + i, s.blob, "shot" + i + ".jpg"); });
      var res = await fetch(WORKER_BASE + "/apply", { method: "POST", body: fd });
      var body = await res.json().catch(function () { return {}; });
      busy = false;
      if (body.ok) {
        stateView('<span class="ap-badge">' + COPY.pendingBadge + "</span>", body.edited ? COPY.doneEdited : COPY.doneTitle, COPY.doneBody, summary(f));
        return;
      }
      if (body.taken) setTaken(body.taken);
      if (body.error === "invalid") {
        errors = body.fields || {};
        if (errors.emblem === "emblem_taken") { pick = null; gridOpen = true; }
        renderForm(f);
        var first = root.querySelector(".bad, .em-grid.bad");
        if (first) first.scrollIntoView({ block: "center", behavior: "smooth" });
        return;
      }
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

  function setTaken(list) {
    taken = {};
    (list || []).forEach(function (k) { taken[k] = true; });
  }

  function summary(f) {
    var id = lockedEmblem() || pick;
    return '<div class="ap-card ap-review">' + (id ? '<div class="em-big done">' + emblemSvg(id, f.teamName.trim()) + "</div>" : "") +
      '<div class="row"><span>' + esc(f.teamName) + "</span><span></span></div>" +
      f.players.map(function (p, i) {
        if (!p.nick.trim()) return "";
        return '<div class="row num"><span>' + ROLES[i] + " · " + esc(p.nick.trim()) + "</span><span>" + esc(p.uid.trim()) + "</span></div>";
      }).join("") + "</div>";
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
    setTaken(me.emblems);
    if (!me.open) return stateView("", COPY.closed);
    renderForm();
  }

  start();
})();
