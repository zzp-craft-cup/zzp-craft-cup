// Team application form API (used by apply.html).
//   GET  /apply/me?t=<link token>   -> who you are + your pending application
//   POST /apply  multipart: data = JSON { t, teamName, players[5] }, shot0..shot4 = account screenshots
//
// The link token comes from the Discord bot ([참가 신청] -> agree), so the
// site knows the captain's Discord account without a separate login.
// Screenshots are not stored here: they go straight onto the staff review
// message in Discord, and only the attachment ids are kept (app.shots).
import { json, readToken } from "./util.js";
import { getJson, putApp, listApps, isApplyOpen, applyDeadlinePassed, isEmblemId, emblemsTaken } from "./store.js";
import { readState } from "./state.js";
import { dapiFiles, reviewCard, reviewButtons } from "./discord.js";
import { COPY } from "./copy.js";

const ROLES = ["팀장", "팀원", "팀원", "팀원", "후보"];
const UID_RE = /^\d{1,20}$/;
const SHOT_MAX_BYTES = 5 * 1024 * 1024;
const shotName = (i, type) => `p${i + 1}.` + (/png/.test(type) ? "png" : /webp/.test(type) ? "webp" : "jpg");

async function who(env, t) {
  return readToken(t, "apply", env.SESSION_SECRET);
}

function norm(s) {
  return String(s || "").trim().toLowerCase().replace(/\s+/g, "");
}

export async function handleApplyMe(request, env) {
  const t = new URL(request.url).searchParams.get("t");
  const me = await who(env, t);
  if (!me) return json({ ok: false, error: "expired" }, 401, env);
  const appId = await env.JELKUP.get("appby:" + me.uid);
  const app = appId ? await getJson(env, "app:" + appId) : null;
  const own = app && app.status === "pending" ? app.id : null;
  const { state } = await readState(env);
  const emblems = [...emblemsTaken(await listApps(env), state, own)].sort();
  return json({
    emblems,
    ok: true,
    user: { id: me.uid, name: me.name },
    open: await isApplyOpen(env),
    approved: !!(await env.JELKUP.get("captain:" + me.uid)),
    application: app && app.status !== "approved"
      ? { status: app.status, teamName: app.teamName, players: app.players, reason: app.reason || "", shots: (app.shots || []).map(Boolean), emblem: app.status === "pending" ? app.emblem || null : null }
      : null,
  }, 200, env);
}

// Returns { teamName, players } or { errors: { field: code } }.
export function validate(body) {
  const errors = {};
  const teamName = String((body && body.teamName) || "").trim();
  if (!teamName) errors.teamName = "required";
  else if (teamName.length > 30) errors.teamName = "too_long";

  const raw = Array.isArray(body && body.players) ? body.players : [];
  const players = ROLES.map((role, i) => {
    const p = raw[i] || {};
    return { role, nick: String(p.nick || "").trim(), uid: String(p.uid || "").replace(/\s+/g, "").replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)) };
  });
  const seen = {};
  players.forEach((p, i) => {
    const optional = i === 4;
    if (optional && !p.nick && !p.uid) return;
    if (!p.nick) errors[`p${i}.nick`] = "required";
    else if (p.nick.length > 24) errors[`p${i}.nick`] = "too_long";
    if (!p.uid) errors[`p${i}.uid`] = "required";
    else if (!UID_RE.test(p.uid)) errors[`p${i}.uid`] = "uid_format";
    else if (seen[p.uid] !== undefined) errors[`p${i}.uid`] = "uid_dup_in_form";
    else seen[p.uid] = i;
  });
  return Object.keys(errors).length ? { errors, players } : { teamName, players };
}

async function readBody(request) {
  const type = request.headers.get("Content-Type") || "";
  if (!type.includes("multipart/form-data")) return { body: await request.json(), files: [] };
  const fd = await request.formData();
  const files = ROLES.map((_, i) => {
    const f = fd.get("shot" + i);
    return f && typeof f === "object" && f.size ? f : null;
  });
  return { body: JSON.parse(fd.get("data") || "null"), files };
}

// Which slots need a new upload, which keep the one already on the review message.
function checkShots(players, files, editing, errors) {
  const kept = (editing && editing.shots) || [];
  return players.map((p, i) => {
    if (!p.nick) return null; // empty substitute slot
    const f = files[i];
    if (f) {
      if (!/^image\//.test(f.type || "")) errors[`p${i}.shot`] = "shot_bad";
      else if (f.size > SHOT_MAX_BYTES) errors[`p${i}.shot`] = "shot_too_big";
      return { file: f };
    }
    if (kept[i]) return { keep: kept[i] };
    errors[`p${i}.shot`] = "shot_required";
    return null;
  });
}

// Post or edit the staff review message with the screenshots attached, in slot order.
async function sendReview(env, app, editing, plan) {
  const card = { embeds: [reviewCard(app, editing ? COPY.review.edited : null, env.SITE_URL)], components: reviewButtons(app.id) };
  const attachments = [], files = [];
  plan.forEach((s, i) => {
    if (!s) return;
    if (s.keep) { attachments.push({ id: s.keep.id }); return; }
    const filename = shotName(i, s.file.type);
    attachments.push({ id: files.length, filename });
    files.push({ blob: s.file, filename });
  });
  card.attachments = attachments;
  const msg = editing && app.review
    ? await dapiFiles(env, "PATCH", `/channels/${app.review.channelId}/messages/${app.review.messageId}`, card, files)
    : await dapiFiles(env, "POST", `/channels/${env.DISCORD_REVIEW_CHANNEL_ID}/messages`, card, files);
  if (!(editing && app.review)) app.review = { channelId: env.DISCORD_REVIEW_CHANNEL_ID, messageId: msg.id };
  // remember attachment ids per slot so a later edit can keep them
  const byName = new Map((msg.attachments || []).map((a) => [a.filename, a.id]));
  app.shots = plan.map((s, i) => {
    if (!s) return null;
    if (s.keep) return byName.has(s.keep.filename) ? { id: byName.get(s.keep.filename), filename: s.keep.filename } : s.keep;
    const filename = shotName(i, s.file.type);
    return byName.has(filename) ? { id: byName.get(filename), filename } : null;
  });
}

export async function handleApply(request, env) {
  let body, files;
  try { ({ body, files } = await readBody(request)); } catch (e) { return json({ ok: false, error: "bad_json" }, 400, env); }
  const me = await who(env, body && body.t);
  if (!me) return json({ ok: false, error: "expired" }, 401, env);
  if (!(await isApplyOpen(env))) return json({ ok: false, error: "closed" }, 403, env);
  if (await env.JELKUP.get("captain:" + me.uid)) return json({ ok: false, error: "already_approved" }, 409, env);

  const prevId = await env.JELKUP.get("appby:" + me.uid);
  const prev = prevId ? await getJson(env, "app:" + prevId) : null;
  const editing = prev && prev.status === "pending" ? prev : null;

  const v = validate(body);
  const shotErrors = {};
  const plan = checkShots(v.players, files, editing, shotErrors);
  // the emblem is fixed once submitted; a pending application keeps the one it has
  const emblem = editing && editing.emblem ? editing.emblem : body && body.emblem;
  if (!isEmblemId(emblem)) shotErrors.emblem = "emblem_required";
  if (v.errors || Object.keys(shotErrors).length) {
    return json({ ok: false, error: "invalid", fields: { ...(v.errors || {}), ...shotErrors } }, 400, env);
  }

  // Clashes with other teams (pending/approved applications + teams already on the site).
  const allApps = await listApps(env);
  const others = allApps.filter(
    (a) => (a.status === "pending" || a.status === "approving" || a.status === "approved") && a.id !== (editing && editing.id)
  );
  const takenNames = new Set(others.map((a) => norm(a.teamName)));
  const takenUids = new Set(others.flatMap((a) => a.uids || []));
  const { state } = await readState(env);
  if (applyDeadlinePassed(state)) return json({ ok: false, error: "closed" }, 403, env);
  for (const t of Object.values(state.teams || {})) {
    takenNames.add(norm(t.name));
    (t.players || []).forEach((p) => p.uid && takenUids.add(p.uid));
  }
  const fields = {};
  if (takenNames.has(norm(v.teamName))) fields.teamName = "name_taken";
  v.players.forEach((p, i) => { if (p.uid && takenUids.has(p.uid)) fields[`p${i}.uid`] = "uid_taken"; });
  const takenEmblems = emblemsTaken(allApps, state, editing && editing.id);
  if (!(editing && editing.emblem) && takenEmblems.has(emblem)) fields.emblem = "emblem_taken";
  if (Object.keys(fields).length) return json({ ok: false, error: "invalid", fields, taken: [...takenEmblems].sort() }, 409, env);

  const now = Date.now();
  const app = editing || {
    id: now.toString(36) + Math.random().toString(36).slice(2, 6),
    status: "pending",
    createdAt: now,
    captain: { id: me.uid, name: me.name },
  };
  app.teamName = v.teamName;
  app.players = v.players;
  app.emblem = emblem;
  app.updatedAt = now;

  await sendReview(env, app, editing, plan);
  await putApp(env, app);
  await env.JELKUP.put("appby:" + me.uid, app.id);
  return json({ ok: true, status: "pending", edited: !!editing }, 200, env);
}
