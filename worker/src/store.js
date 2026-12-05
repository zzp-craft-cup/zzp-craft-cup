// Private data kept in Cloudflare KV (binding: JELKUP), NOT in the public
// state.json: applications, Discord ids, team channel/role ids.
//
//   app:<id>          application  { id, status, teamName, players, captain, ... }
//   appby:<userId>    latest application id of a captain
//   team:<teamNo>     { teamNo, name, roleId, channelId, captainId, players, links }
//   captain:<userId>  teamNo of an approved captain
//   config:applyOpen  "1" while applications are open

export async function getJson(env, key) {
  const v = await env.JELKUP.get(key);
  return v ? JSON.parse(v) : null;
}

export async function putJson(env, key, value, metadata) {
  await env.JELKUP.put(key, JSON.stringify(value), metadata ? { metadata } : undefined);
}

export async function putApp(env, app) {
  // metadata lets duplicate checks scan every application with one list().
  await putJson(env, "app:" + app.id, app, {
    status: app.status,
    teamName: app.teamName,
    captainId: app.captain.id,
    uids: app.players.map((p) => p.uid).filter(Boolean),
    emblem: app.emblem || null,
  });
}

export async function listApps(env) {
  const out = [];
  let cursor;
  do {
    const page = await env.JELKUP.list({ prefix: "app:", cursor });
    for (const k of page.keys) out.push({ id: k.name.slice(4), ...(k.metadata || {}) });
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

// state.applyClose is "YYYY-MM-DDTHH:MM" in Korean time (set on the admin page).
export function applyDeadlinePassed(state, now = Date.now()) {
  const s = state && state.applyClose;
  if (!s || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return false;
  return now >= Date.parse(s + ":00+09:00");
}

export function teamCount(state) {
  return Object.values((state && state.teams) || {}).filter((t) => t && t.name).length;
}

// Team emblems: 64 template ids "01".."64" (images in the site's assets/emblems/).
export const isEmblemId = (v) => typeof v === "string" && /^(0[1-9]|[1-5]\d|6[0-4])$/.test(v);

// Emblems held by other teams: pending applications (held from submission) and
// teams on the site (approved, or set by staff). Rejected/deleted ones are free again.
export function emblemsTaken(apps, state, exceptAppId) {
  const out = new Set();
  for (const a of apps) {
    if ((a.status === "pending" || a.status === "approving") && a.id !== exceptAppId && a.emblem) out.add(a.emblem);
  }
  for (const t of Object.values((state && state.teams) || {})) if (t && t.name && isEmblemId(t.emblem)) out.add(t.emblem);
  return out;
}

export async function isApplyOpen(env) {
  return (await env.JELKUP.get("config:applyOpen")) === "1";
}
