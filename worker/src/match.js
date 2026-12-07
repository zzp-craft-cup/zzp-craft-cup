// Match channels: one private channel per match, in the round's category
// (DISCORD_ROUND_CATEGORY_IDS, 64강 … 결승). Staff open / clean a whole round
// from the 경기 채널 관리 panel.
//
// In a match channel the captains settle the time with [일정 등록] -> the other
// captain's [확인]; that writes the site's schedule. When the site saves map·seed
// or a schedule, the open match channels are told (sync). A cron reminds both
// teams 30 minutes before a scheduled match.
//
// A Worker invocation may only make a limited number of outgoing requests, so a
// round is done in batches: each batch hands the rest to a fresh invocation of
// this same Worker (service binding SELF -> /internal/match-step).
//
//   match:<r>-<i>  { channelId, a, b, names, roles, caps, seedSig, schedSig,
//                    sched: {date,time}, at, reminded, prop: {date,time,by} }
//                  metadata { at, reminded } so the cron needs one list()
import { COPY } from "./copy.js";
import { getJson, putJson } from "./store.js";
import { readState, updateState } from "./state.js";
import { signToken, readToken } from "./util.js";
import { dapi, editOriginal, followUp, row, button, channelName, isStaff, userOf, displayName, VIEW, MEMBER_PERMS } from "./discord.js";

const TEAMS = 64;
const ROUNDS = Math.log2(TEAMS);
export const ROUND_LABELS = Array.from({ length: ROUNDS }, (_, r) => (TEAMS >> r === 2 ? "결승" : (TEAMS >> r) + "강"));
const BATCH = 8;
const STEP_TTL_MS = 14 * 60 * 1000; // the interaction token we edit lives 15 min
const KST_MS = 9 * 3600 * 1000;
const REMIND_BEFORE_MS = 30 * 60 * 1000;
const EPHEMERAL = 64;
// 8강·4강·결승은 방송 당일 라이브로 순서대로 진행: 일정 등록·30분 전 알림 없음
const LIVE_FROM = ROUNDS - 3;
export const isLive = (r) => Number(r) >= LIVE_FROM;
const roundOf = (key) => Number(String(key).split("-")[0]);

// ---------- bracket (same rules as js/core.js getMatch) ----------
function recWinner(state, r, i) {
  const rec = state.results && state.results[`${r}-${i}`];
  return rec ? (typeof rec === "string" ? rec : rec.w) : null;
}
export function teamsOf(state, r, i) {
  if (r === 0) return [(state.order || [])[2 * i] || null, (state.order || [])[2 * i + 1] || null];
  return [winnerOf(state, r - 1, 2 * i), winnerOf(state, r - 1, 2 * i + 1)];
}
function winnerOf(state, r, i) {
  const [a, b] = teamsOf(state, r, i);
  if (r > 0 && !(a && b)) return null;
  const w = recWinner(state, r, i);
  return w === "a" ? a : w === "b" ? b : null;
}
const nameOf = (state, id) => (state.teams && state.teams[String(id)] && state.teams[String(id)].name) || "TEAM " + id;

// ---------- dates (all Korea time) ----------
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const isYmd = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
const isHm = (s) => /^\d{2}:\d{2}$/.test(s || "");
// "2026-12-12" -> "12/12(토)", like the site's fmtMd
function fmtMd(ymd) {
  if (!isYmd(ymd)) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  return `${m}/${d}(${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
}
function fmtPeriod(p) {
  if (!p) return "";
  if (p.start && p.start === p.end) return fmtMd(p.start);
  const s = fmtMd(p.start), e = fmtMd(p.end);
  return s && e ? `${s} ~ ${e}` : s ? `${s} ~` : e ? `~ ${e}` : "";
}
export const fmtWhen = (s) => (s && isYmd(s.date) ? fmtMd(s.date) + (isHm(s.time) ? " " + s.time : "") : "");
function kstAt(s) {
  if (!s || !isYmd(s.date) || !isHm(s.time)) return 0;
  const [y, m, d] = s.date.split("-").map(Number);
  const [hh, mm] = s.time.split(":").map(Number);
  return Date.UTC(y, m - 1, d, hh, mm) - KST_MS;
}
const pad2 = (n) => String(n).padStart(2, "0");

// "12/13", "12-13", "2026-12-13", "12월 13일" + "21:00", "21시", "2130" -> { date, time } | null
export function parseWhen(dateIn, timeIn, now = Date.now()) {
  const dm = String(dateIn || "").match(/^\s*(?:(\d{4})\s*[-./년]\s*)?(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?\s*$/);
  const tm = String(timeIn || "").match(/^\s*(\d{1,2})\s*(?:[:시]\s*(\d{1,2})?\s*분?|(\d{2}))?\s*$/);
  if (!dm || !tm) return null;
  const mo = +dm[2], d = +dm[3], hh = +tm[1], mi = +(tm[2] || tm[3] || 0);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || hh > 23 || mi > 59) return null;
  const today = new Date(now + KST_MS);
  let y = dm[1] ? +dm[1] : today.getUTCFullYear();
  if (!dm[1] && Date.UTC(y, mo - 1, d) < Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) y++;
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCMonth() !== mo - 1) return null; // 2/30 etc.
  return { date: `${y}-${pad2(mo)}-${pad2(d)}`, time: `${pad2(hh)}:${pad2(mi)}` };
}

// ---------- KV record ----------
const recKey = (key) => "match:" + key;
async function saveRec(env, key, rec) {
  await putJson(env, recKey(key), rec, { at: rec.at || 0, reminded: !!rec.reminded });
}
function seedSig(seed) { return seed ? `${seed.map}|${seed.first}` : ""; }
function schedSig(s) { return s && isYmd(s.date) ? `${s.date} ${s.time || ""}${s.room ? " " + s.room : ""}` : ""; }
// who opens the in-game room: "a" / "b" (that team) or "staff"
const ROOMS = { a: "a", b: "b", s: "staff" };
function roomName(room, names) { return room === "a" ? names[0] : room === "b" ? names[1] : room === "staff" ? COPY.match.roomStaff : ""; }
function seedText(seed, rec) {
  const firstIdx = seed.first === "b" ? 1 : 0;
  return COPY.match.seed(seed.map, rec.names[firstIdx], rec.names[1 - firstIdx]);
}

// ---------- panel ----------
export function matchPanel() {
  const rowsOf = (verb, style) => {
    const btns = ROUND_LABELS.map((l, r) => button(`match:${verb}:${r}`, COPY.match[verb](l), style));
    return [row(...btns.slice(0, 3)), row(...btns.slice(3))];
  };
  return {
    embeds: [{ title: COPY.match.panelTitle, description: COPY.match.panelBody, color: 0x39d15a }],
    components: [...rowsOf("open", 3), ...rowsOf("clean", 2)],
  };
}

export function confirmAsk(verb, r) {
  return {
    content: COPY.match[verb + "Ask"](ROUND_LABELS[r]),
    buttons: [row(button(`match:${verb}ok:${r}`, COPY.match[verb + "Go"], verb === "open" ? 3 : 4))],
  };
}

// ---------- jobs ----------
// job = { verb: "open"|"clean"|"sync", r, token (interaction token, none for sync), ... }
const BATCHES = { open: openBatch, clean: cleanBatch, sync: syncBatch };
export async function runJob(env, job) {
  try {
    const more = await BATCHES[job.verb](env, job);
    if (more) return handOff(env, job, more);
  } catch (err) {
    console.error(err);
    if (job.token) await editOriginal(env, job, { content: COPY.match.failed(err.message), components: [] }).catch(() => {});
  }
}

async function handOff(env, job, progress) {
  if (job.token && typeof progress === "string") await editOriginal(env, job, { content: progress, components: [] }).catch(() => {});
  const t = await signToken({ ...job, exp: Date.now() + STEP_TTL_MS }, "matchstep", env.SESSION_SECRET);
  const res = await env.SELF.fetch("https://self/internal/match-step", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t }),
  });
  if (!res.ok) throw new Error("next batch HTTP " + res.status);
}

export async function handleMatchStep(request, env, ctx) {
  const body = await request.json().catch(() => ({}));
  const job = await readToken(body.t, "matchstep", env.SESSION_SECRET);
  if (!job) return new Response("no", { status: 401 });
  ctx.waitUntil(runJob(env, job));
  return new Response(null, { status: 202 });
}

async function openBatch(env, job) {
  const r = job.r;
  const label = ROUND_LABELS[r];
  const { state } = await readState(env);
  if (!state.drawn) return void await editOriginal(env, job, { content: COPY.match.notDrawn, components: [] });
  const parent_id = (env.DISCORD_ROUND_CATEGORY_IDS || "").split(",").map((s) => s.trim())[r] || undefined;

  const count = TEAMS >> (r + 1);
  const todo = [];
  let open = 0, waiting = 0;
  for (let i = 0; i < count; i++) {
    const [a, b] = teamsOf(state, r, i);
    if (!a || !b) { waiting++; continue; }
    if (await env.JELKUP.get(recKey(`${r}-${i}`))) { open++; continue; }
    todo.push({ i, a, b });
  }

  const g = env.DISCORD_GUILD_ID;
  job.noRole = job.noRole || [];
  for (const m of todo.slice(0, BATCH)) {
    const key = `${r}-${m.i}`;
    const teams = [await getJson(env, "team:" + m.a), await getJson(env, "team:" + m.b)];
    const names = [nameOf(state, m.a), nameOf(state, m.b)];
    const overwrites = [
      { id: g, type: 0, deny: String(VIEW) },
      { id: env.DISCORD_APP_ID, type: 1, allow: MEMBER_PERMS },
    ];
    if (env.DISCORD_STAFF_ROLE_ID) overwrites.push({ id: env.DISCORD_STAFF_ROLE_ID, type: 0, allow: MEMBER_PERMS });
    teams.forEach((t, k) => {
      if (t && t.roleId) overwrites.push({ id: t.roleId, type: 0, allow: MEMBER_PERMS });
      else if (!job.noRole.includes(names[k])) job.noRole.push(names[k]);
    });
    const ch = await dapi(env, "POST", `/guilds/${g}/channels`, {
      name: channelName(`${m.i + 1}-${names[0]}-vs-${names[1]}`), type: 0, parent_id, permission_overwrites: overwrites,
    });
    const seed = state.mapSeed && state.mapSeed[key];
    const live = isLive(r);
    const sched = live ? null : state.schedule && state.schedule[key];
    const rec = {
      channelId: ch.id, a: m.a, b: m.b, names,
      roles: teams.map((t) => (t && t.roleId) || null),
      caps: teams.map((t) => (t && t.captainId) || null),
      seedSig: seedSig(seed), schedSig: schedSig(sched),
      sched: sched || null, at: kstAt(sched), reminded: false,
    };
    await saveRec(env, key, rec);
    const roles = rec.roles.filter(Boolean);
    const period = fmtPeriod(state.periods && state.periods[String(r)]);
    const lines = [live ? COPY.match.liveBody(label, names[0], names[1], period) : COPY.match.body(label, names[0], names[1], period)];
    if (seed) lines.push(seedText(seed, rec));
    await dapi(env, "POST", `/channels/${ch.id}/messages`, {
      content: roles.map((id) => `<@&${id}>`).join(" ") || undefined,
      embeds: [{ title: COPY.match.title(label, m.i + 1), description: lines.join("\n\n"), color: 0x39d15a }],
      components: live ? [] : [row(button(`sched:ask:${key}`, COPY.match.schedButton, 1))],
      allowed_mentions: { roles },
    });
    open++;
  }

  if (todo.length > BATCH) return COPY.match.progress(label, open, open + todo.length - BATCH);
  await editOriginal(env, job, { content: COPY.match.opened(label, open, waiting, job.noRole), components: [] });
}

async function cleanBatch(env, job) {
  const r = job.r;
  const label = ROUND_LABELS[r];
  // KV list() can lag behind deletes for a while, so remember what is done.
  job.done = job.done || [];
  const keys = (await env.JELKUP.list({ prefix: `match:${r}-` })).keys.map((k) => k.name).filter((k) => !job.done.includes(k));
  for (const key of keys.slice(0, BATCH * 2)) {
    const m = await getJson(env, key);
    if (m && m.channelId) {
      await dapi(env, "DELETE", `/channels/${m.channelId}`).catch((e) => { if (!/→ 404/.test(e.message)) throw e; });
    }
    await env.JELKUP.delete(key);
    job.done.push(key);
  }
  if (keys.length > BATCH * 2) return COPY.match.cleaning(label, job.done.length);
  await editOriginal(env, job, { content: COPY.match.cleaned(label, job.done.length), components: [] });
}

// After the site saves: tell open match channels about new map·seed or a
// schedule set/changed on the site. Records remember what was already said.
async function syncBatch(env, job) {
  const { state } = await readState(env);
  const keys = (await env.JELKUP.list({ prefix: "match:" })).keys.map((k) => k.name);
  let posts = 0;
  for (const name of keys) {
    const key = name.slice(6);
    const rec = await getJson(env, name);
    if (!rec || !rec.channelId) continue;
    const seed = state.mapSeed && state.mapSeed[key];
    const live = isLive(roundOf(key));
    const sched = live ? null : state.schedule && state.schedule[key];
    const out = [];
    if (seedSig(seed) !== (rec.seedSig || "")) {
      rec.seedSig = seedSig(seed);
      if (seed) out.push(seedText(seed, rec));
    }
    if (schedSig(sched) !== (rec.schedSig || "")) {
      rec.schedSig = schedSig(sched);
      rec.sched = sched || null;
      rec.at = kstAt(sched);
      rec.reminded = false;
      out.push(sched ? COPY.match.schedSet(fmtWhen(sched), roomName(sched.room, rec.names)) : COPY.match.schedCleared);
    }
    if (!out.length) continue;
    if (posts >= BATCH * 2) return true; // the rest next invocation
    await saveRec(env, key, rec);
    await dapi(env, "POST", `/channels/${rec.channelId}/messages`, { content: out.join("\n"), allowed_mentions: { parse: [] } })
      .catch((e) => { if (!/→ 404/.test(e.message)) throw e; });
    posts++;
  }
}

// ---------- schedule buttons (in a match channel) ----------
//   sched:ask:<key>                   [일정 등록] -> modal
//   sched:modal:<key>                 modal submit -> proposal message with [확인]
//   sched:ok:<key>:<yyyymmdd>:<hhmm>  other captain (or staff) confirms -> site schedule
const reply = (data) => Response.json({ type: 4, data });
const ephemeral = (content) => reply({ content, flags: EPHEMERAL, allowed_mentions: { parse: [] } });

function sideOf(rec, userId) { return rec.caps ? rec.caps.indexOf(userId) : -1; }

export async function handleSched(env, ix, ctx, parts) {
  const [, action, key] = parts;
  if (isLive(roundOf(key))) return ephemeral(COPY.match.liveNoSched);
  const rec = await getJson(env, recKey(key));
  if (!rec) return ephemeral(COPY.match.gone);
  const user = userOf(ix);
  const staff = isStaff(ix, env);
  const side = sideOf(rec, user.id);

  if (action === "ask") {
    // first: who opens the room. The pick rides on the modal's id.
    if (side < 0 && !staff) return ephemeral(COPY.match.captainOnly);
    return reply({
      content: COPY.match.roomAsk, flags: EPHEMERAL, allowed_mentions: { parse: [] },
      components: [row(button(`sched:room:${key}:a`, rec.names[0].slice(0, 80), 2), button(`sched:room:${key}:b`, rec.names[1].slice(0, 80), 2), button(`sched:room:${key}:s`, COPY.match.roomStaff, 1))],
    });
  }

  if (action === "room") {
    if (side < 0 && !staff) return ephemeral(COPY.match.captainOnly);
    const room = ROOMS[parts[3]] ? parts[3] : "s";
    return Response.json({
      type: 9,
      data: {
        custom_id: "sched:modal:" + key + ":" + room,
        title: COPY.match.modalTitle,
        components: [
          row({ type: 4, custom_id: "date", style: 1, label: COPY.match.dateLabel, placeholder: "12/13", required: true, max_length: 12 }),
          row({ type: 4, custom_id: "time", style: 1, label: COPY.match.timeLabel, placeholder: "21:00", required: true, max_length: 8 }),
        ],
      },
    });
  }

  if (action === "modal") {
    if (side < 0 && !staff) return ephemeral(COPY.match.captainOnly);
    const field = (id) => ((ix.data.components || []).flatMap((c) => c.components || []).find((c) => c.custom_id === id) || {}).value;
    const when = parseWhen(field("date"), field("time"));
    if (!when) return ephemeral(COPY.match.badWhen);
    const room = ROOMS[parts[3]] || "";
    rec.prop = { ...when, by: side, room };
    await saveRec(env, key, rec);
    const notify = side === 0 ? [rec.caps[1]] : side === 1 ? [rec.caps[0]] : rec.caps;
    const pings = notify.filter(Boolean);
    const by = side >= 0 ? rec.names[side] : displayName(user);
    return reply({
      content: COPY.match.proposed(by, fmtWhen(when), pings, roomName(room, rec.names) || "-", room === "staff"),
      components: [row(button(`sched:ok:${key}:${when.date.replace(/-/g, "")}:${when.time.replace(":", "")}:${parts[3] || ""}`, COPY.match.confirm, 3))],
      allowed_mentions: { users: pings },
    });
  }

  if (action === "ok") {
    const [, , , ymd, hm, rk] = parts;
    const when = { date: `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`, time: `${hm.slice(0, 2)}:${hm.slice(2, 4)}` };
    if (ROOMS[rk]) when.room = ROOMS[rk];
    const p = rec.prop;
    if (!p || p.date !== when.date || p.time !== when.time || (p.room || "") !== (when.room || "")) return ephemeral(COPY.match.stale);
    if (!staff && (side < 0 || side === p.by)) return ephemeral(COPY.match.otherCaptain);
    ctx.waitUntil(confirmSched(env, ix, key, when).catch(async (err) => {
      console.error(err);
      await followUp(env, ix, COPY.match.failed(err.message)).catch(() => {});
    }));
    return Response.json({ type: 6 });
  }
  return ephemeral("?");
}

async function confirmSched(env, ix, key, when) {
  await updateState(env, (state) => {
    state.schedule = state.schedule || {};
    state.schedule[key] = { date: when.date, time: when.time };
    if (when.room) state.schedule[key].room = when.room;
  }, "schedule " + key);
  const rec = await getJson(env, recKey(key));
  if (rec) {
    rec.sched = when;
    rec.schedSig = schedSig(when); // sync won't announce it again
    rec.at = kstAt(when);
    rec.reminded = false;
    delete rec.prop;
    await saveRec(env, key, rec);
  }
  await editOriginal(env, ix, { content: COPY.match.confirmed(fmtWhen(when), displayName(userOf(ix)), rec ? roomName(when.room, rec.names) : ""), components: [], allowed_mentions: { parse: [] } });
}

// ---------- cron: 30 minutes before ----------
export async function remindDue(env, now = Date.now()) {
  const list = await env.JELKUP.list({ prefix: "match:" });
  for (const k of list.keys) {
    const m = k.metadata || {};
    if (!m.at || m.reminded || isLive(roundOf(k.name.slice(6)))) continue;
    if (now < m.at - REMIND_BEFORE_MS || now > m.at) continue; // not yet / already started
    const rec = await getJson(env, k.name);
    if (!rec || rec.reminded || rec.at !== m.at) continue;
    const roles = (rec.roles || []).filter(Boolean);
    await dapi(env, "POST", `/channels/${rec.channelId}/messages`, {
      content: [roles.map((id) => `<@&${id}>`).join(" "), COPY.match.remind(rec.sched.time)].filter(Boolean).join(" "),
      allowed_mentions: { roles },
    }).catch((e) => { if (!/→ 404/.test(e.message)) throw e; });
    rec.reminded = true;
    await saveRec(env, k.name.slice(6), rec);
  }
}
