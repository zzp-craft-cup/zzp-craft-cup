// Team application form API (used by apply.html).
//   GET  /apply/me?t=<link token>   -> who you are + your pending application
//   POST /apply { t, teamName, players[5] }
//
// The link token comes from the Discord bot ([참가 신청] -> agree), so the
// site knows the captain's Discord account without a separate login.
import { json, readToken } from "./util.js";
import { getJson, putApp, listApps, isApplyOpen } from "./store.js";
import { readState } from "./state.js";
import { dapi, reviewCard, reviewButtons } from "./discord.js";
import { COPY } from "./copy.js";

const ROLES = ["팀장", "팀원", "팀원", "팀원", "후보"];
const UID_RE = /^\d{1,20}$/;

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
  return json({
    ok: true,
    user: { id: me.uid, name: me.name },
    open: await isApplyOpen(env),
    approved: !!(await env.JELKUP.get("captain:" + me.uid)),
    application: app && app.status !== "approved"
      ? { status: app.status, teamName: app.teamName, players: app.players, reason: app.reason || "" }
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
  return Object.keys(errors).length ? { errors } : { teamName, players };
}

export async function handleApply(request, env) {
  let body;
  try { body = await request.json(); } catch (e) { return json({ ok: false, error: "bad_json" }, 400, env); }
  const me = await who(env, body && body.t);
  if (!me) return json({ ok: false, error: "expired" }, 401, env);
  if (!(await isApplyOpen(env))) return json({ ok: false, error: "closed" }, 403, env);
  if (await env.JELKUP.get("captain:" + me.uid)) return json({ ok: false, error: "already_approved" }, 409, env);

  const v = validate(body);
  if (v.errors) return json({ ok: false, error: "invalid", fields: v.errors }, 400, env);

  // Clashes with other teams (pending/approved applications + teams already on the site).
  const prevId = await env.JELKUP.get("appby:" + me.uid);
  const prev = prevId ? await getJson(env, "app:" + prevId) : null;
  const editing = prev && prev.status === "pending" ? prev : null;

  const others = (await listApps(env)).filter(
    (a) => (a.status === "pending" || a.status === "approving" || a.status === "approved") && a.id !== (editing && editing.id)
  );
  const takenNames = new Set(others.map((a) => norm(a.teamName)));
  const takenUids = new Set(others.flatMap((a) => a.uids || []));
  const { state } = await readState(env);
  for (const t of Object.values(state.teams || {})) {
    takenNames.add(norm(t.name));
    (t.players || []).forEach((p) => p.uid && takenUids.add(p.uid));
  }
  const fields = {};
  if (takenNames.has(norm(v.teamName))) fields.teamName = "name_taken";
  v.players.forEach((p, i) => { if (p.uid && takenUids.has(p.uid)) fields[`p${i}.uid`] = "uid_taken"; });
  if (Object.keys(fields).length) return json({ ok: false, error: "invalid", fields }, 409, env);

  const now = Date.now();
  const app = editing || {
    id: now.toString(36) + Math.random().toString(36).slice(2, 6),
    status: "pending",
    createdAt: now,
    captain: { id: me.uid, name: me.name },
  };
  app.teamName = v.teamName;
  app.players = v.players;
  app.updatedAt = now;

  const card = { embeds: [reviewCard(app, editing ? COPY.review.edited : null)], components: reviewButtons(app.id) };
  if (editing && app.review) {
    await dapi(env, "PATCH", `/channels/${app.review.channelId}/messages/${app.review.messageId}`, card);
  } else {
    const msg = await dapi(env, "POST", `/channels/${env.DISCORD_REVIEW_CHANNEL_ID}/messages`, card);
    app.review = { channelId: env.DISCORD_REVIEW_CHANNEL_ID, messageId: msg.id };
  }
  await putApp(env, app);
  await env.JELKUP.put("appby:" + me.uid, app.id);
  return json({ ok: true, status: "pending", edited: !!editing }, 200, env);
}
