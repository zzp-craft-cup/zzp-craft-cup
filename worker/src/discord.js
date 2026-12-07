// Discord bot: HTTP interactions endpoint (no gateway connection needed).
//
// Flow
//   panel button  apply:start          -> notice (only the clicker sees it)
//   notice button apply:agree          -> personal 30-min link to apply.html
//   review card   review:ok:<appId>    -> create team role + channel, add captain
//                 review:no:<appId>    -> reason modal -> DM captain
//   team channel  team:add:<no>:<cap>  -> user picker -> role -> who-is-who picker
//                 team:remove:<no>:<cap> -> user picker -> role removed
import { COPY } from "./copy.js";
import { signToken } from "./util.js";
import { getJson, putJson, putApp, isApplyOpen, applyDeadlinePassed, teamCount } from "./store.js";
import { updateState, readState } from "./state.js";
import { ROUND_LABELS, confirmAsk, runJob, matchPanel, handleSched } from "./match.js";
import { handleAnnounce, ANNOUNCE_COMMANDS } from "./announce.js";

const API = "https://discord.com/api/v10";
const EPHEMERAL = 64;
export const VIEW = 1n << 10n, SEND = 1n << 11n, HISTORY = 1n << 16n, ATTACH = 1n << 15n, EMBED = 1n << 14n;
export const MEMBER_PERMS = String(VIEW | SEND | HISTORY | ATTACH | EMBED);
const MAX_TEAMS = 64;
const APPLY_LINK_TTL_MS = 30 * 60 * 1000;

// ---------- REST ----------
export async function dapi(env, method, path, body) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(API + path, {
      method,
      headers: {
        "Authorization": "Bot " + env.DISCORD_BOT_TOKEN,
        "User-Agent": "DiscordBot (https://zzp-craft-cup.github.io, 1)",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429) {
      const j = await res.json().catch(() => ({}));
      await new Promise((ok) => setTimeout(ok, Math.ceil((j.retry_after || 1) * 1000)));
      continue;
    }
    if (res.status === 204) return null;
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      throw new Error(`Discord ${method} ${path} → ${res.status} ${t.slice(0, 200)}`);
    }
    return res.json();
  }
  throw new Error(`Discord ${method} ${path} → rate limited`);
}

// Same as dapi, with file uploads: payload goes in payload_json, files as files[n]
// (n matches the attachments[].id given in the payload).
export async function dapiFiles(env, method, path, payload, files) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const fd = new FormData();
    fd.append("payload_json", JSON.stringify(payload));
    files.forEach((f, n) => fd.append(`files[${n}]`, f.blob, f.filename));
    const res = await fetch(API + path, {
      method,
      headers: {
        "Authorization": "Bot " + env.DISCORD_BOT_TOKEN,
        "User-Agent": "DiscordBot (https://zzp-craft-cup.github.io, 1)",
      },
      body: fd,
    });
    if (res.status === 429) {
      const j = await res.json().catch(() => ({}));
      await new Promise((ok) => setTimeout(ok, Math.ceil((j.retry_after || 1) * 1000)));
      continue;
    }
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      throw new Error(`Discord ${method} ${path} → ${res.status} ${t.slice(0, 200)}`);
    }
    return res.json();
  }
  throw new Error(`Discord ${method} ${path} → rate limited`);
}

// Interaction webhooks (editing an ephemeral message, follow-ups) use the
// interaction token, not the bot token.
async function hook(env, ix, method, suffix, body) {
  const res = await fetch(`${API}/webhooks/${env.DISCORD_APP_ID}/${ix.token}${suffix}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Discord webhook ${method} → ${res.status}`);
}
export const editOriginal = (env, ix, body) => hook(env, ix, "PATCH", "/messages/@original", body);
export const followUp = (env, ix, content) =>
  hook(env, ix, "POST", "", { content, flags: EPHEMERAL, allowed_mentions: { parse: [] } });

// ---------- signature ----------
function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

async function verifySignature(request, env, body) {
  const sig = request.headers.get("X-Signature-Ed25519");
  const ts = request.headers.get("X-Signature-Timestamp");
  if (!sig || !ts || !env.DISCORD_PUBLIC_KEY) return false;
  try {
    const key = await crypto.subtle.importKey(
      "raw", hexToBytes(env.DISCORD_PUBLIC_KEY), { name: "Ed25519" }, false, ["verify"]
    );
    return await crypto.subtle.verify("Ed25519", key, hexToBytes(sig), new TextEncoder().encode(ts + body));
  } catch (e) {
    return false;
  }
}

// ---------- 참가자 role (shared by every confirmed player) ----------
// Found by name (COPY.team.participantRole) and remembered in KV; if the server has no such
// role, nothing happens. Failures never stop approve / add / remove.
async function participantRoleId(env) {
  const cached = await env.JELKUP.get("config:participantRoleId");
  if (cached) return cached;
  const roles = await dapi(env, "GET", `/guilds/${env.DISCORD_GUILD_ID}/roles`).catch(() => []);
  // compare letters only, so emoji / spaces in the role name can't cause a miss
  const bare = (s) => String(s || "").replace(/[^\p{L}\p{N}]/gu, "");
  const r = (roles || []).find((x) => x.name === COPY.team.participantRole)
    || (roles || []).find((x) => bare(x.name) === bare(COPY.team.participantRole));
  if (r) await env.JELKUP.put("config:participantRoleId", r.id);
  return r ? r.id : null;
}
async function setParticipant(env, userIds, on) {
  const id = await participantRoleId(env);
  if (!id) return;
  for (const u of userIds) {
    await dapi(env, on ? "PUT" : "DELETE", `/guilds/${env.DISCORD_GUILD_ID}/members/${u}/roles/${id}`).catch(async (e) => {
      if (/→ 404 .*Unknown Role/.test(e.message)) await env.JELKUP.delete("config:participantRoleId"); // role deleted: look again next time
    });
  }
}

// Everyone the bot put on a team: captain, people added with [팀원 추가], people mapped to a player.
const teamUserIds = (team) =>
  [...new Set([team.captainId, ...(team.members || []), ...Object.keys(team.links || {})].filter(Boolean))];

// ---------- helpers ----------
const reply = (data) => Response.json({ type: 4, data });
const replyEphemeral = (content, components) =>
  reply({ content, flags: EPHEMERAL, components: components || [], allowed_mentions: { parse: [] } });
const updateMessage = (data) => Response.json({ type: 7, data });
const deferUpdate = () => Response.json({ type: 6 });

export const row = (...components) => ({ type: 1, components });
export const button = (custom_id, label, style) => ({ type: 2, custom_id, label, style: style || 1 });
const linkButton = (url, label) => ({ type: 2, style: 5, url, label });

export function userOf(ix) {
  return (ix.member && ix.member.user) || ix.user;
}
export function displayName(u) {
  return (u && (u.global_name || u.username)) || "";
}
export function isStaff(ix, env) {
  const m = ix.member;
  if (!m) return false;
  if (env.DISCORD_STAFF_ROLE_ID && (m.roles || []).includes(env.DISCORD_STAFF_ROLE_ID)) return true;
  try { return (BigInt(m.permissions || "0") & 8n) === 8n; } catch (e) { return false; }
}

export function teamNick(teamName, nick) {
  const s = `[${teamName}] ${nick}`;
  return s.length <= 32 ? s : s.slice(0, 32);
}

export function channelName(teamName) {
  const s = teamName.toLowerCase().replace(/\s+/g, "-").replace(/[^\p{L}\p{N}_-]/gu, "");
  return (s || "team").slice(0, 90);
}

// Run slow work after answering Discord (it must hear back within 3s).
function later(ctx, ix, env, work) {
  ctx.waitUntil(
    work().catch(async (err) => {
      console.error(err);
      try { await followUp(env, ix, COPY.review.failed(err.message)); } catch (e) {}
    })
  );
}

// ---------- review card ----------
export function reviewCard(app, note, site) {
  // numbered to match the attached screenshots (p1.jpg … p5.jpg)
  const lines = app.players
    .map((p, i) => (p.nick ? `${i + 1}. ${p.role} · **${p.nick}** \`${p.uid}\`` : ""))
    .filter(Boolean)
    .join("\n");
  const fields = [
    { name: COPY.review.captain, value: `<@${app.captain.id}> (${app.captain.name})` },
  ];
  if (app.emblem) fields.push({ name: COPY.review.emblem, value: COPY.review.emblemNo(app.emblem), inline: true });
  return {
    thumbnail: app.emblem && site ? { url: `${site}/assets/emblems/${app.emblem}.png` } : undefined,
    title: COPY.review.title(app.teamName),
    description: lines,
    color: 0x39d15a,
    fields,
    footer: note ? { text: note } : undefined,
    timestamp: new Date(app.updatedAt || app.createdAt).toISOString(),
  };
}

export function reviewButtons(appId) {
  return [row(button("review:ok:" + appId, COPY.review.approve, 3), button("review:no:" + appId, COPY.review.reject, 4))];
}

async function editReviewCard(env, app, statusText, components) {
  if (!app.review) return;
  const embed = reviewCard(app, null, env.SITE_URL);
  embed.color = app.status === "approved" ? 0x39d15a : 0x5e6553;
  embed.fields.push({ name: "​", value: statusText });
  await dapi(env, "PATCH", `/channels/${app.review.channelId}/messages/${app.review.messageId}`, {
    embeds: [embed],
    components: components || [],
  });
}

const deleteButtons = (appId) => [row(button("review:del:" + appId, COPY.review.del, 4))];

// One-off: put [팀 삭제] on cards approved before the button existed.
export async function addDeleteButtons(env) {
  const done = [];
  let cursor;
  do {
    const page = await env.JELKUP.list({ prefix: "app:", cursor });
    for (const k of page.keys) {
      if (!k.metadata || k.metadata.status !== "approved") continue;
      const app = await getJson(env, k.name);
      if (!app || !app.review) continue;
      await dapi(env, "PATCH", `/channels/${app.review.channelId}/messages/${app.review.messageId}`, {
        components: deleteButtons(app.id),
      });
      done.push(app.teamName);
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return done;
}

// ---------- approve ----------
// First category (from a comma-separated id list) that still has room.
async function pickCategory(env, list = env.DISCORD_TEAM_CATEGORY_IDS) {
  const ids = (list || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!ids.length) return undefined;
  const channels = await dapi(env, "GET", `/guilds/${env.DISCORD_GUILD_ID}/channels`);
  for (const id of ids) {
    if (channels.filter((c) => c.parent_id === id).length < 50) return id;
  }
  throw new Error("categories are full (50 channels each)");
}

async function approve(env, ix, appId) {
  const app = await getJson(env, "app:" + appId);
  if (!app || app.status !== "pending") return followUp(env, ix, COPY.review.notPending);
  app.status = "approving";
  await putApp(env, app);

  const g = env.DISCORD_GUILD_ID;
  let role, channel;
  try {
    role = await dapi(env, "POST", `/guilds/${g}/roles`, { name: app.teamName, permissions: "0", mentionable: false });
    const parent_id = await pickCategory(env);
    const overwrites = [
      { id: g, type: 0, deny: String(VIEW) },
      { id: role.id, type: 0, allow: MEMBER_PERMS },
      { id: env.DISCORD_APP_ID, type: 1, allow: MEMBER_PERMS },
    ];
    if (env.DISCORD_STAFF_ROLE_ID) overwrites.push({ id: env.DISCORD_STAFF_ROLE_ID, type: 0, allow: MEMBER_PERMS });
    channel = await dapi(env, "POST", `/guilds/${g}/channels`, {
      name: channelName(app.teamName), type: 0, parent_id, permission_overwrites: overwrites,
    });

    // Register the team on the public site (lowest free number 1..64).
    const players = app.players.map((p) => ({ role: p.role, nick: p.nick, uid: p.uid, note: "" }));
    let nowFull = false;
    const teamNo = await updateState(env, (state) => {
      state.teams = state.teams || {};
      for (let n = 1; n <= MAX_TEAMS; n++) {
        if (!state.teams[String(n)]) {
          state.teams[String(n)] = { name: app.teamName, confirmed: true, note: "", players };
          // skip if staff already gave this emblem to another team on the site
          if (app.emblem && !Object.values(state.teams).some((t) => t && t.emblem === app.emblem)) state.teams[String(n)].emblem = app.emblem;
          nowFull = teamCount(state) >= MAX_TEAMS;
          return String(n);
        }
      }
      throw new Error("FULL");
    }, "approve team " + app.teamName);

    await dapi(env, "PUT", `/guilds/${g}/members/${app.captain.id}/roles/${role.id}`);
    await setParticipant(env, [app.captain.id], true);
    await dapi(env, "PATCH", `/guilds/${g}/members/${app.captain.id}`, { nick: teamNick(app.teamName, app.players[0].nick) })
      .catch(() => {}); // owner / higher-role members can't be renamed — fine

    await dapi(env, "POST", `/channels/${channel.id}/messages`, {
      content: COPY.team.welcome(app.captain.id, app.teamName),
      allowed_mentions: { users: [app.captain.id] },
      components: [row(
        button(`team:add:${teamNo}:${app.captain.id}`, COPY.team.add, 1),
        button(`team:remove:${teamNo}:${app.captain.id}`, COPY.team.remove, 2),
      )],
    });

    await putJson(env, "team:" + teamNo, {
      teamNo, name: app.teamName, roleId: role.id, channelId: channel.id,
      captainId: app.captain.id, players: app.players, links: { [app.captain.id]: 0 },
    });
    await env.JELKUP.put("captain:" + app.captain.id, teamNo);

    app.status = "approved";
    app.teamNo = teamNo;
    app.updatedAt = Date.now();
    await putApp(env, app);
    await editReviewCard(env, app, COPY.review.approvedBy(displayName(userOf(ix)), teamNo), deleteButtons(app.id));
    if (nowFull) await closeApply(env, COPY.review.autoClosedFull);
  } catch (err) {
    // undo the half-made Discord bits so the card can simply be pressed again
    if (channel) await dapi(env, "DELETE", `/channels/${channel.id}`).catch(() => {});
    if (role) await dapi(env, "DELETE", `/guilds/${g}/roles/${role.id}`).catch(() => {});
    app.status = "pending";
    await putApp(env, app);
    if (err.message === "FULL") return followUp(env, ix, COPY.review.full);
    throw err;
  }
}

async function reject(env, ix, appId, reason) {
  const app = await getJson(env, "app:" + appId);
  if (!app || app.status !== "pending") return followUp(env, ix, COPY.review.notPending);
  app.status = "rejected";
  app.reason = reason;
  app.updatedAt = Date.now();
  await putApp(env, app);
  await editReviewCard(env, app, COPY.review.rejectedBy(displayName(userOf(ix)), reason));
  try {
    const dm = await dapi(env, "POST", "/users/@me/channels", { recipient_id: app.captain.id });
    await dapi(env, "POST", `/channels/${dm.id}/messages`, { content: COPY.dm.rejected(app.teamName, reason) });
  } catch (e) {
    // captain has DMs closed — staff still sees the reason on the card
  }
}

// ---------- delete an approved team ----------
// Removes everything approve() made: role, team channel, members' [팀명] nicknames,
// the team on the site, the KV records and the review card. Not after the draw.
async function deleteTeam(env, ix, appId) {
  const app = await getJson(env, "app:" + appId);
  if (!app || app.status !== "approved") return editOriginal(env, ix, { content: COPY.review.notPending, components: [] });
  const g = env.DISCORD_GUILD_ID;
  const teamNo = app.teamNo;
  const team = teamNo ? await getJson(env, "team:" + teamNo) : null;

  if (teamNo) {
    await updateState(env, (state) => {
      if (state.drawn) throw new Error(COPY.review.delAfterDraw);
      const t = state.teams && state.teams[String(teamNo)];
      if (t && t.name === app.teamName) delete state.teams[String(teamNo)];
    }, "delete team " + app.teamName);
  }

  await dropDiscordTeam(env, teamNo, team, app);
  await editOriginal(env, ix, { content: COPY.review.deleted(app.teamName), components: [] });
}

const gone = (p) => p.catch((e) => { if (!/→ 404/.test(e.message)) throw e; });

// Everything approve() made on Discord / in KV for one team (the site entry is not touched).
async function dropDiscordTeam(env, teamNo, team, app) {
  const g = env.DISCORD_GUILD_ID;
  if (team) {
    await setParticipant(env, teamUserIds(team), false);
    for (const id of Object.keys(team.links || {})) {
      await dapi(env, "PATCH", `/guilds/${g}/members/${id}`, { nick: null }).catch(() => {});
    }
    if (team.channelId) await gone(dapi(env, "DELETE", `/channels/${team.channelId}`));
    if (team.roleId) await gone(dapi(env, "DELETE", `/guilds/${g}/roles/${team.roleId}`));
    await env.JELKUP.delete("team:" + teamNo);
  }
  if (!app) return;
  if ((await env.JELKUP.get("captain:" + app.captain.id)) === String(teamNo)) await env.JELKUP.delete("captain:" + app.captain.id);
  if ((await env.JELKUP.get("appby:" + app.captain.id)) === app.id) await env.JELKUP.delete("appby:" + app.captain.id);
  await env.JELKUP.delete("app:" + app.id);
  if (app.review) await gone(dapi(env, "DELETE", `/channels/${app.review.channelId}/messages/${app.review.messageId}`));
}

async function appOfTeam(env, team, teamNo) {
  const id = team && team.captainId ? await env.JELKUP.get("appby:" + team.captainId) : null;
  const app = id ? await getJson(env, "app:" + id) : null;
  return app && String(app.teamNo) === String(teamNo) ? app : null;
}

// Admin page: a team was removed on the site -> look up / clean up its Discord side.
export async function siteTeamDiscord(env, teamNo, op) {
  const team = await getJson(env, "team:" + teamNo);
  if (!team) return { exists: false };
  if (op === "delete") {
    await dropDiscordTeam(env, teamNo, team, await appOfTeam(env, team, teamNo));
    return { exists: false, deleted: true };
  }
  return { exists: true, name: team.name };
}

// After every admin save: names / nicknames changed on the site go to Discord too
// (role, team channel, members' [팀명] 닉 nicknames, the bot's own copy).
// config:teamSig remembers what was last synced, so unchanged teams cost nothing.
export async function syncTeamsFromSite(env, state) {
  const teams = (state && state.teams) || {};
  const sig = {};
  for (const [no, t] of Object.entries(teams)) {
    if (t && t.name) sig[no] = [t.name].concat((t.players || []).map((p) => (p && p.nick) || "")).join("\u0001");
  }
  const prev = (await getJson(env, "config:teamSig")) || {};
  const changed = Object.keys(sig).filter((no) => sig[no] !== prev[no]);
  const g = env.DISCORD_GUILD_ID;
  for (const no of changed) {
    const team = await getJson(env, "team:" + no);
    if (!team) continue; // added by hand on the site, no Discord side
    const t = teams[no];
    const uids = new Set((team.players || []).map((p) => p.uid).filter(Boolean));
    if (uids.size && !(t.players || []).some((p) => p && p.uid && uids.has(p.uid))) continue; // a different team now sits in this slot
    const players = (team.players || []).map((p, i) => {
      const s = (t.players || [])[i];
      return s ? { ...p, nick: s.nick || "", uid: s.uid || "" } : p;
    });
    const renamed = t.name !== team.name;
    const nickChanged = (i) => renamed || (players[i] && team.players[i] && players[i].nick !== team.players[i].nick);
    if (renamed) {
      if (team.roleId) await gone(dapi(env, "PATCH", `/guilds/${g}/roles/${team.roleId}`, { name: t.name }));
      if (team.channelId) await gone(dapi(env, "PATCH", `/channels/${team.channelId}`, { name: channelName(t.name) }));
    }
    for (const [userId, idx] of Object.entries(team.links || {})) {
      if (!nickChanged(idx) || !players[idx] || !players[idx].nick) continue;
      await dapi(env, "PATCH", `/guilds/${g}/members/${userId}`, { nick: teamNick(t.name, players[idx].nick) }).catch(() => {});
    }
    team.name = t.name;
    team.players = players;
    await putJson(env, "team:" + no, team);
    const app = await appOfTeam(env, team, no);
    if (app) {
      app.teamName = t.name;
      app.players = app.players.map((p, i) => (players[i] ? { ...p, nick: players[i].nick, uid: players[i].uid } : p));
      await putApp(env, app);
    }
  }
  await putJson(env, "config:teamSig", sig);
}

// ---------- team members ----------
async function addMembers(env, ix, teamNo, userIds) {
  const team = await getJson(env, "team:" + teamNo);
  if (!team) throw new Error("team " + teamNo + " not found");
  for (const id of userIds) {
    await dapi(env, "PUT", `/guilds/${env.DISCORD_GUILD_ID}/members/${id}/roles/${team.roleId}`);
  }
  await setParticipant(env, userIds, true);
  team.members = [...new Set([...(team.members || []), ...userIds])];
  await putJson(env, "team:" + teamNo, team);
  const users = (ix.data.resolved && ix.data.resolved.users) || {};
  const options = team.players
    .map((p, i) => ({ label: `${p.role} · ${p.nick}`.slice(0, 100), value: String(i) }))
    .filter((o, i) => team.players[i].nick);
  await editOriginal(env, ix, {
    content: COPY.team.mapAsk,
    components: userIds.slice(0, 5).map((id) => row({
      type: 3,
      custom_id: `team:map:${teamNo}:${id}`,
      placeholder: COPY.team.mapPlaceholder(displayName(users[id]) || id).slice(0, 150),
      options,
    })),
  });
  await dapi(env, "POST", `/channels/${team.channelId}/messages`, {
    content: COPY.team.added(userIds),
    allowed_mentions: { users: userIds },
  });
}

async function mapMember(env, ix, teamNo, userId, idx) {
  const team = await getJson(env, "team:" + teamNo);
  if (!team || !team.players[idx]) throw new Error("player not found");
  team.links = team.links || {};
  for (const k of Object.keys(team.links)) if (team.links[k] === idx) delete team.links[k];
  team.links[userId] = idx;
  await putJson(env, "team:" + teamNo, team);
  await dapi(env, "PATCH", `/guilds/${env.DISCORD_GUILD_ID}/members/${userId}`, {
    nick: teamNick(team.name, team.players[idx].nick),
  }).catch(() => {});
  await followUp(env, ix, COPY.team.mapped(userId, team.players[idx].nick));
}

async function removeMembers(env, ix, teamNo, userIds) {
  const team = await getJson(env, "team:" + teamNo);
  if (!team) throw new Error("team " + teamNo + " not found");
  const g = env.DISCORD_GUILD_ID;
  for (const id of userIds) {
    await dapi(env, "DELETE", `/guilds/${g}/members/${id}/roles/${team.roleId}`).catch(() => {});
    if (team.links && id in team.links) {
      delete team.links[id];
      await dapi(env, "PATCH", `/guilds/${g}/members/${id}`, { nick: null }).catch(() => {});
    }
  }
  // only people who were on this team lose 참가자 (not someone from another team picked by mistake)
  const mine = new Set(teamUserIds(team));
  await setParticipant(env, userIds.filter((id) => mine.has(id)), false);
  team.members = (team.members || []).filter((id) => !userIds.includes(id));
  await putJson(env, "team:" + teamNo, team);
  await editOriginal(env, ix, { content: COPY.team.removed(userIds), components: [] });
}

// ---------- support tickets ----------
// [문의하기] in the 문의 channel -> a private channel (opener + staff) in
// DISCORD_TICKET_CATEGORY_IDS (first one with room). One room per person: pressing again links back to it.
// No close button — staff delete old rooms by hand; a deleted room is
// simply recreated next time.
async function openTicket(env, ix) {
  const user = userOf(ix);
  const existing = await env.JELKUP.get("ticket:" + user.id);
  if (existing) {
    const still = await dapi(env, "GET", `/channels/${existing}`).catch(() => null);
    if (still) return editOriginal(env, ix, { content: COPY.ticket.already(existing) });
  }
  const parent_id = env.DISCORD_TICKET_CATEGORY_IDS
    ? await pickCategory(env, env.DISCORD_TICKET_CATEGORY_IDS)
    : (await dapi(env, "GET", `/channels/${ix.channel_id}`)).parent_id || undefined;
  const overwrites = [
    { id: env.DISCORD_GUILD_ID, type: 0, deny: String(VIEW) },
    { id: user.id, type: 1, allow: MEMBER_PERMS },
    { id: env.DISCORD_APP_ID, type: 1, allow: MEMBER_PERMS },
  ];
  if (env.DISCORD_STAFF_ROLE_ID) overwrites.push({ id: env.DISCORD_STAFF_ROLE_ID, type: 0, allow: MEMBER_PERMS });
  const ch = await dapi(env, "POST", `/guilds/${env.DISCORD_GUILD_ID}/channels`, {
    name: channelName("문의-" + (user.global_name || user.username)),
    type: 0,
    parent_id,
    permission_overwrites: overwrites,
  });
  await env.JELKUP.put("ticket:" + user.id, ch.id);
  await dapi(env, "POST", `/channels/${ch.id}/messages`, {
    content: COPY.ticket.welcomePing(user.id, env.DISCORD_STAFF_ROLE_ID),
    embeds: [{ title: COPY.ticket.welcomeTitle, description: COPY.ticket.welcomeBody, color: 0x39d15a }],
    allowed_mentions: { users: [user.id], roles: env.DISCORD_STAFF_ROLE_ID ? [env.DISCORD_STAFF_ROLE_ID] : [] },
  });
  await editOriginal(env, ix, { content: COPY.ticket.opened(ch.id) });
}

// ---------- entry ----------
export async function handleInteraction(request, env, ctx) {
  const body = await request.text();
  if (!(await verifySignature(request, env, body))) return new Response("bad signature", { status: 401 });
  const ix = JSON.parse(body);

  if (ix.type === 1) return Response.json({ type: 1 }); // PING

  const ann = await handleAnnounce(ix, env, ctx, { isStaff, dapi, editOriginal });
  if (ann) return ann;

  const id = (ix.data && ix.data.custom_id) || "";
  const parts = id.split(":");
  const user = userOf(ix);

  if (ix.type === 3) {
    // ----- buttons & selects -----
    if (id === "apply:start") {
      if (!(await isApplyOpen(env))) return replyEphemeral(COPY.closed);
      if (await env.JELKUP.get("captain:" + user.id)) return replyEphemeral(COPY.alreadyApproved);
      return replyEphemeral(COPY.notice.body, [row(button("apply:agree", COPY.notice.agree, 3))]);
    }
    if (id === "apply:agree") {
      const token = await signToken(
        { uid: user.id, name: displayName(user), exp: Date.now() + APPLY_LINK_TTL_MS },
        "apply", env.SESSION_SECRET
      );
      const url = `${env.SITE_URL}/apply?t=${encodeURIComponent(token)}`;
      return updateMessage({ content: COPY.link.body, components: [row(linkButton(url, COPY.link.button))] });
    }
    if (parts[0] === "review") {
      if (!isStaff(ix, env)) return replyEphemeral(COPY.review.staffOnly);
      const appId = parts[2];
      if (parts[1] === "ok") {
        later(ctx, ix, env, () => approve(env, ix, appId));
        return deferUpdate();
      }
      if (parts[1] === "del") {
        const app = await getJson(env, "app:" + appId);
        if (!app || app.status !== "approved") return replyEphemeral(COPY.review.notPending);
        return replyEphemeral(COPY.review.delAsk(app.teamName), [row(button("review:delok:" + appId, COPY.review.delConfirm, 4))]);
      }
      if (parts[1] === "delok") {
        later(ctx, ix, env, () => deleteTeam(env, ix, appId));
        return updateMessage({ content: COPY.review.deleting, components: [] });
      }
      if (parts[1] === "no") {
        return Response.json({
          type: 9,
          data: {
            custom_id: "review:reason:" + appId,
            title: COPY.review.reasonTitle,
            components: [row({
              type: 4, custom_id: "reason", style: 2, label: COPY.review.reasonLabel,
              required: true, max_length: 300,
            })],
          },
        });
      }
    }
    if (parts[0] === "match") {
      if (!isStaff(ix, env)) return replyEphemeral(COPY.review.staffOnly);
      const r = parseInt(parts[2], 10);
      if (!(r >= 0 && r < ROUND_LABELS.length)) return replyEphemeral("?");
      if (parts[1] === "open" || parts[1] === "clean") {
        const ask = confirmAsk(parts[1], r);
        return replyEphemeral(ask.content, ask.buttons);
      }
      if (parts[1] === "openok" || parts[1] === "cleanok") {
        const verb = parts[1].slice(0, -2);
        ctx.waitUntil(runJob(env, { verb, r, token: ix.token }));
        return updateMessage({ content: COPY.match.working, components: [] });
      }
    }
    if (parts[0] === "sched") return handleSched(env, ix, ctx, parts);
    if (parts[0] === "faq") {
      if (parts[1] === "open") {
        later(ctx, ix, env, () => faqMenu(env, ix, null));
        return Response.json({ type: 5, data: { flags: EPHEMERAL } });
      }
      if (parts[1] === "pick") {
        const i = parseInt((ix.data.values || [])[0], 10);
        later(ctx, ix, env, () => faqMenu(env, ix, i >= 0 ? i : null));
        return deferUpdate();
      }
    }
    if (parts[0] === "ticket") {
      if (parts[1] === "open") {
        later(ctx, ix, env, () => openTicket(env, ix));
        return Response.json({ type: 5, data: { flags: EPHEMERAL } });
      }
    }
    if (parts[0] === "team") {
      const [, action, teamNo, captainId] = parts;
      if (action === "add" || action === "remove") {
        if (user.id !== captainId && !isStaff(ix, env)) return replyEphemeral(COPY.team.captainOnly);
        return replyEphemeral(action === "add" ? COPY.team.pickAdd : COPY.team.pickRemove, [row({
          type: 5,
          custom_id: `team:${action === "add" ? "pick" : "unpick"}:${teamNo}`,
          placeholder: COPY.team.pickPlaceholder,
          min_values: 1,
          max_values: 5,
        })]);
      }
      if (action === "pick") {
        later(ctx, ix, env, () => addMembers(env, ix, teamNo, ix.data.values || []));
        return deferUpdate();
      }
      if (action === "unpick") {
        later(ctx, ix, env, () => removeMembers(env, ix, teamNo, ix.data.values || []));
        return deferUpdate();
      }
      if (action === "map") {
        const userId = parts[3];
        const idx = parseInt((ix.data.values || [])[0], 10);
        later(ctx, ix, env, () => mapMember(env, ix, teamNo, userId, idx));
        return deferUpdate();
      }
    }
  }

  if (ix.type === 5 && parts[0] === "sched") return handleSched(env, ix, ctx, parts);
  if (ix.type === 5 && parts[0] === "review" && parts[1] === "reason") {
    if (!isStaff(ix, env)) return replyEphemeral(COPY.review.staffOnly);
    const reason = ix.data.components[0].components[0].value.trim();
    later(ctx, ix, env, () => reject(env, ix, parts[2], reason));
    return deferUpdate();
  }

  return replyEphemeral("?");
}

// ---------- FAQ: the site's questions, answered privately to whoever asks ----------
async function faqMenu(env, ix, pick) {
  const { state } = await readState(env);
  const faq = (state.faq || []).filter((f) => f && f.q).slice(0, 25); // a menu holds 25
  if (!faq.length) return editOriginal(env, ix, { content: COPY.faq.none, embeds: [], components: [] });
  const f = pick != null ? faq[pick] : null;
  const menu = {
    type: 3, custom_id: "faq:pick", placeholder: COPY.faq.placeholder,
    options: faq.map((x, i) => ({ label: x.q.slice(0, 100), value: String(i), default: i === pick })),
  };
  return editOriginal(env, ix, {
    content: f ? "" : COPY.faq.pick,
    embeds: f ? [{ title: ("Q. " + f.q).slice(0, 256), description: String(f.a || "").slice(0, 4000), color: 0x39d15a }] : [],
    components: [row(menu), row(linkButton(env.SITE_URL + "/#/info", COPY.faq.site))],
  });
}

// ---------- automatic close: 64 teams, or the deadline set on the admin page ----------
async function closeApply(env, note) {
  if (!(await isApplyOpen(env))) return false;
  await env.JELKUP.put("config:applyOpen", "0");
  await dapi(env, "POST", `/channels/${env.DISCORD_REVIEW_CHANNEL_ID}/messages`, { content: note }).catch(() => {});
  return true;
}

// Cron: only reads state.json while applications are open.
export async function autoCloseApply(env, now = Date.now()) {
  if (!(await isApplyOpen(env))) return;
  const { state } = await readState(env);
  if (teamCount(state) >= MAX_TEAMS) await closeApply(env, COPY.review.autoClosedFull);
  else if (applyDeadlinePassed(state, now)) await closeApply(env, COPY.review.autoClosedTime);
}

// ---------- admin: post the panel / open-close applications ----------
export async function postPanel(env, channelId, kind) {
  if (kind === "match") {
    await dapi(env, "POST", `/channels/${channelId}/messages`, matchPanel());
    return;
  }
  if (kind === "notice") {
    // intro, then the poster on its own, then the rest; earlier copies by the bot are replaced
    const N = COPY.notice, titles = N.cards.map((c) => c.title).concat(N.siteTitle);
    const posterName = "zzp-s2-poster." + N.poster.split(".").pop();
    const img = await fetch(env.SITE_URL + "/" + N.poster); // fetched first: a missing poster posts nothing
    if (!img.ok) throw new Error("poster " + img.status);
    const blob = await img.blob();
    const msgs = (await dapi(env, "GET", `/channels/${channelId}/messages?limit=100`)) || [];
    for (const m of msgs) {
      const mine = m.author && m.author.id === env.DISCORD_APP_ID;
      const card = (m.embeds || []).some((e) => titles.includes(e.title));
      const poster = (m.attachments || []).some((a) => a.filename === posterName);
      if (mine && (card || poster)) await dapi(env, "DELETE", `/channels/${channelId}/messages/${m.id}`);
    }
    const post = (c) => dapi(env, "POST", `/channels/${channelId}/messages`, { embeds: [{ title: c.title, description: c.body, color: 0x39d15a }] });
    await post(N.cards[0]);
    await dapiFiles(env, "POST", `/channels/${channelId}/messages`, { attachments: [{ id: 0, filename: posterName }] }, [{ blob, filename: posterName }]);
    for (const c of N.cards.slice(1)) await post(c);
    await dapi(env, "POST", `/channels/${channelId}/messages`, {
      embeds: [{ title: N.siteTitle, description: N.siteBody, color: 0x39d15a }],
      components: [row(linkButton(env.SITE_URL, N.siteButton))],
    });
    return;
  }
  if (kind === "rules") {
    // replace the bot's own earlier rules cards in this channel, then post the five in order
    const R = COPY.rules, titles = R.cards.map((c) => c.title).concat(R.fullTitle);
    const msgs = (await dapi(env, "GET", `/channels/${channelId}/messages?limit=100`)) || [];
    for (const m of msgs) {
      if (m.author && m.author.id === env.DISCORD_APP_ID && (m.embeds || []).some((e) => titles.includes(e.title))) {
        await dapi(env, "DELETE", `/channels/${channelId}/messages/${m.id}`);
      }
    }
    for (const c of R.cards) {
      await dapi(env, "POST", `/channels/${channelId}/messages`, { embeds: [{ title: c.title, description: c.body, color: 0x39d15a }] });
    }
    await dapi(env, "POST", `/channels/${channelId}/messages`, {
      embeds: [{ title: R.fullTitle, description: R.fullBody, color: 0x39d15a }],
      components: [row(linkButton(env.SITE_URL + "/#/rules", R.fullButton))],
    });
    return;
  }
  if (kind === "help") {
    // take down the bot's own earlier 문의 / FAQ cards in this channel, then post the pair fresh
    const titles = [COPY.faq.panelTitle, COPY.ticket.panelTitle];
    const msgs = (await dapi(env, "GET", `/channels/${channelId}/messages?limit=100`)) || [];
    for (const m of msgs) {
      if (m.author && m.author.id === env.DISCORD_APP_ID && (m.embeds || []).some((e) => titles.includes(e.title))) {
        await dapi(env, "DELETE", `/channels/${channelId}/messages/${m.id}`);
      }
    }
    await postPanel(env, channelId, "faq");
    await postPanel(env, channelId, "ticket");
    return;
  }
  if (kind === "faq") {
    await dapi(env, "POST", `/channels/${channelId}/messages`, {
      embeds: [{ title: COPY.faq.panelTitle, description: COPY.faq.panelBody, color: 0x39d15a }],
      components: [row({ ...button("faq:open", COPY.faq.open, 3), emoji: { name: COPY.faq.openEmoji } })],
    });
    return;
  }
  if (kind === "ticket") {
    await dapi(env, "POST", `/channels/${channelId}/messages`, {
      embeds: [{ title: COPY.ticket.panelTitle, description: COPY.ticket.panelBody, color: 0x39d15a }],
      components: [row({ ...button("ticket:open", COPY.ticket.open, 3), emoji: { name: COPY.ticket.openEmoji } })],
    });
    return;
  }
  await dapi(env, "POST", `/channels/${channelId}/messages`, {
    embeds: [{ title: COPY.panel.title, description: COPY.panel.body, color: 0x39d15a }],
    components: [row(button("apply:start", COPY.panel.button, 3))],
  });
  await env.JELKUP.put("config:applyOpen", "1");
}

// ---------- admin: register the bot's slash / right-click commands in the server ----------
export async function registerCommands(env) {
  return dapi(env, "PUT", `/applications/${env.DISCORD_APP_ID}/guilds/${env.DISCORD_GUILD_ID}/commands`, ANNOUNCE_COMMANDS);
}
