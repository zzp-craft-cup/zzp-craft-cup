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

export async function isApplyOpen(env) {
  return (await env.JELKUP.get("config:applyOpen")) === "1";
}
