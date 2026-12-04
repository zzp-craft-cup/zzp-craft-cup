// Match channels: one private channel per match, in the round's category
// (DISCORD_ROUND_CATEGORY_IDS, 64강 … 결승). Staff open / clean a whole round
// from the 경기 채널 관리 panel.
//
// A Worker invocation may only make a limited number of outgoing requests, so a
// round is done in batches: each batch hands the rest to a fresh invocation of
// this same Worker (service binding SELF -> /internal/match-step).
//
//   match:<r>-<i>  { channelId, a, b }   (KV)
import { COPY } from "./copy.js";
import { getJson, putJson } from "./store.js";
import { readState } from "./state.js";
import { signToken, readToken } from "./util.js";
import { dapi, editOriginal, row, button, channelName, VIEW, MEMBER_PERMS } from "./discord.js";

const TEAMS = 64;
const ROUNDS = Math.log2(TEAMS);
export const ROUND_LABELS = Array.from({ length: ROUNDS }, (_, r) => (TEAMS >> r === 2 ? "결승" : (TEAMS >> r) + "강"));
const BATCH = 8;
const STEP_TTL_MS = 14 * 60 * 1000; // the interaction token we edit lives 15 min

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
// "2026-12-12" -> "12/12(토)", like the site's fmtMd
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
function fmtMd(ymd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd || "")) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  return `${m}/${d}(${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
}
function fmtPeriod(p) {
  if (!p) return "";
  const s = fmtMd(p.start), e = fmtMd(p.end);
  return s && e ? `${s} ~ ${e}` : s ? `${s} ~` : e ? `~ ${e}` : "";
}

const nameOf =(state, id) => (state.teams && state.teams[String(id)] && state.teams[String(id)].name) || "TEAM " + id;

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
// job = { verb: "open"|"clean", r, token (interaction token), noRole: [names] }
export async function runJob(env, job) {
  const ix = { token: job.token };
  try {
    const more = job.verb === "open" ? await openBatch(env, job) : await cleanBatch(env, job);
    if (more) return handOff(env, job, more);
  } catch (err) {
    console.error(err);
    await editOriginal(env, ix, { content: COPY.match.failed(err.message), components: [] }).catch(() => {});
  }
}

async function handOff(env, job, progress) {
  await editOriginal(env, { token: job.token }, { content: progress, components: [] }).catch(() => {});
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
    if (await env.JELKUP.get(`match:${r}-${i}`)) { open++; continue; }
    todo.push({ i, a, b });
  }

  const g = env.DISCORD_GUILD_ID;
  job.noRole = job.noRole || [];
  for (const m of todo.slice(0, BATCH)) {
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
    await putJson(env, `match:${r}-${m.i}`, { channelId: ch.id, a: m.a, b: m.b });
    const roles = teams.filter((t) => t && t.roleId).map((t) => t.roleId);
    const period = state.periods && state.periods[String(r)];
    await dapi(env, "POST", `/channels/${ch.id}/messages`, {
      content: roles.map((id) => `<@&${id}>`).join(" ") || undefined,
      embeds: [{
        title: COPY.match.title(label, m.i + 1),
        description: COPY.match.body(label, names[0], names[1], fmtPeriod(period)),
        color: 0x39d15a,
      }],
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
