/**
 * zzp-craft-cup-admin worker
 *
 * Holds the GitHub write token server-side so the site's admin never has to
 * paste one into the browser. The browser only ever knows the admin
 * passcode; this worker turns that into a short-lived signed session token,
 * and uses its own GITHUB_TOKEN secret to perform the actual write.
 *
 * Routes:
 *   GET  /public/state                             -> live season JSON (public, cached ~5s)
 *   GET  /state  (Authorization: Bearer <token>)  -> { sha, content } (base64)
 *   POST /login  { passcode }                     -> { ok, token, exp } | 401
 *   POST /save   { token, sha, content }          -> { status: "ok" | "conflict" | "error", detail? }
 *
 * Discord bot + team applications (see discord.js / apply.js):
 *   POST /discord/interactions                      Discord calls this (signed)
 *   POST /discord/panel  { token, channelId, kind } post the [참가 신청] (kind "apply", opens applications)
 *                                                   or [문의하기] (kind "ticket") message
 *   POST /discord/team { token, teamNo, op }         a team removed on the site: op "check" | "delete" its Discord side
 *   POST /discord/apply-open { token, open? }       open / close applications (open left out: just read it) -> { open }
 *   GET  /apply/me?t=    POST /apply                the site's application form
 *
 * /state exists so the admin's "read sha, then write" step goes through our
 * own GITHUB_TOKEN instead of an anonymous api.github.com request — GitHub
 * caches/rate-limits anonymous reads, which was causing spurious "someone
 * else just saved" conflicts and stale-looking reverts for a single admin.
 */

import { json, corsHeaders, timingSafeEqual, signToken, readToken, b64ToUtf8 } from "./util.js";
import { handleInteraction, postPanel, addDeleteButtons, autoCloseApply, syncTeamsFromSite, siteTeamDiscord, registerCommands } from "./discord.js";
import { handleApplyMe, handleApply } from "./apply.js";
import { handleMatchStep, runJob, remindDue } from "./match.js";
import { handlePublicState, forgetPublicState, updateState } from "./state.js";
import { isApplyOpen } from "./store.js";

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12h

async function makeToken(env) {
  const exp = Date.now() + SESSION_TTL_MS;
  return { token: await signToken({ exp }, "admin", env.SESSION_SECRET), exp };
}

async function verifyToken(token, env) {
  return !!(await readToken(token, "admin", env.SESSION_SECRET));
}

async function handleState(request, env) {
  // Was unauthenticated: anyone who found this (public-repo-visible) worker
  // URL could call GET /state and burn the owner's GitHub API rate limit on
  // every request. Only the admin flow (mutateAndSave, always after a
  // successful login) ever needs this endpoint, so require the same session
  // token /save already checks.
  const auth = request.headers.get("Authorization") || "";
  const token = auth.indexOf("Bearer ") === 0 ? auth.slice(7) : "";
  if (!(await verifyToken(token, env))) {
    return json({ error: "unauthorized" }, 401, env);
  }
  const apiUrl = `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${env.DATA_PATH}?ref=${env.GITHUB_BRANCH}&meta=${Date.now()}`;
  let ghRes;
  try {
    ghRes = await fetch(apiUrl, {
      headers: {
        "Authorization": "Bearer " + env.GITHUB_TOKEN,
        "Accept": "application/vnd.github+json",
        "User-Agent": "zzp-craft-cup-admin-worker",
      },
      cf: { cacheTtl: 0, cacheEverything: false },
    });
  } catch (networkErr) {
    return json({ error: "github network error: " + networkErr.message }, 502, env);
  }
  if (!ghRes.ok) {
    let detail = "HTTP " + ghRes.status;
    try { const b = await ghRes.json(); if (b && b.message) detail += ": " + b.message; } catch (e) {}
    return json({ error: detail }, ghRes.status, env);
  }
  const j = await ghRes.json();
  return json({ sha: j.sha, content: j.content }, 200, env);
}

async function handleLogin(request, env) {
  let body;
  try { body = await request.json(); } catch (e) { return json({ ok: false, error: "bad json" }, 400, env); }
  if (!body || typeof body.passcode !== "string" || !timingSafeEqual(body.passcode, env.ADMIN_PASSCODE)) {
    return json({ ok: false, error: "wrong passcode" }, 401, env);
  }
  const { token, exp } = await makeToken(env);
  return json({ ok: true, token, exp }, 200, env);
}

async function handleSave(request, env) {
  let body;
  try { body = await request.json(); } catch (e) { return json({ status: "error", detail: "bad json" }, 400, env); }
  const valid = body && (await verifyToken(body.token, env));
  if (!valid) return json({ status: "error", detail: "session expired — please log in again" }, 401, env);
  if (!body.content || !body.sha) return json({ status: "error", detail: "missing content/sha" }, 400, env);

  const apiUrl = `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${env.DATA_PATH}`;
  let ghRes;
  try {
    ghRes = await fetch(apiUrl, {
      method: "PUT",
      headers: {
        "Authorization": "Bearer " + env.GITHUB_TOKEN,
        "Accept": "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "zzp-craft-cup-admin-worker",
      },
      body: JSON.stringify({
        message: "update state " + new Date().toISOString(),
        content: body.content,
        sha: body.sha,
        branch: env.GITHUB_BRANCH,
      }),
    });
  } catch (networkErr) {
    return json({ status: "error", detail: "github network error: " + networkErr.message }, 502, env);
  }

  if (ghRes.status === 409) return json({ status: "conflict" }, 200, env);
  if (!ghRes.ok) {
    let detail = "HTTP " + ghRes.status;
    try { const b = await ghRes.json(); if (b && b.message) detail += ": " + b.message; } catch (e) {}
    return json({ status: "error", detail }, 200, env);
  }
  return json({ status: "ok" }, 200, env);
}

export default {
  async fetch(request, env, ctx) {
    env = { ...env, _origin: request.headers.get("Origin") || "" };
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders(env) });
    }
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/public/state") return handlePublicState(request, env, ctx, corsHeaders(env));
    if (request.method === "GET" && url.pathname === "/state") return handleState(request, env);
    if (request.method === "POST" && url.pathname === "/login") return handleLogin(request, env);
    if (request.method === "POST" && url.pathname === "/save") {
      const sent = await request.clone().json().catch(() => null);
      const res = await handleSave(request, env);
      ctx.waitUntil(forgetPublicState(request));
      // map·seed / schedule saved on the site -> tell the open match channels
      const saved = await res.clone().json().catch(() => ({}));
      if (saved.status === "ok") {
        ctx.waitUntil(runJob(env, { verb: "sync" }));
        // team names / nicknames edited on the site -> Discord
        let ns = null;
        try { ns = JSON.parse(b64ToUtf8(sent.content)); } catch (e) {}
        if (ns && ns.season === (env.LIVE_SEASON || "s2")) ctx.waitUntil(syncTeamsFromSite(env, ns).catch((e) => console.error("team sync:", e && e.message)));
      }
      return res;
    }
    if (request.method === "POST" && url.pathname === "/discord/interactions") return handleInteraction(request, env, ctx);
    if (request.method === "GET" && url.pathname === "/apply/me") return handleApplyMe(request, env);
    if (request.method === "POST" && url.pathname === "/apply") {
      try {
        return await handleApply(request, env);
      } catch (e) {
        console.error("apply failed:", e && e.message);
        return json({ ok: false, error: "server", detail: String(e && e.message) }, 502, env);
      }
    }
    if (request.method === "POST" && url.pathname === "/discord/team") {
      const body = await request.json().catch(() => null);
      if (!(await verifyToken(body && body.token, env))) return json({ ok: false, error: "unauthorized" }, 401, env);
      const no = String((body && body.teamNo) || "");
      if (!/^\d{1,2}$/.test(no)) return json({ ok: false, error: "teamNo" }, 400, env);
      try {
        return json({ ok: true, ...(await siteTeamDiscord(env, no, body.op === "delete" ? "delete" : "check")) }, 200, env);
      } catch (e) {
        return json({ ok: false, error: e.message }, 502, env);
      }
    }
    if (request.method === "POST" && (url.pathname === "/discord/panel" || url.pathname === "/discord/apply-open")) {
      let body;
      try { body = await request.json(); } catch (e) { return json({ ok: false, error: "bad json" }, 400, env); }
      if (!(await verifyToken(body && body.token, env))) return json({ ok: false, error: "unauthorized" }, 401, env);
      try {
        if (url.pathname === "/discord/panel") await postPanel(env, String(body.channelId || ""), ["ticket", "match", "faq", "help", "rules", "notice"].includes(body.kind) ? body.kind : "apply");
        else if (typeof body.open === "boolean") await env.JELKUP.put("config:applyOpen", body.open ? "1" : "0");
      } catch (e) {
        return json({ ok: false, error: e.message }, 502, env);
      }
      return json({ ok: true, open: await isApplyOpen(env) }, 200, env);
    }
    // Maintenance: whoever can write KV sets config:maintCode, calls once, and the code is spent.
    if (request.method === "POST" && url.pathname.startsWith("/maint/")) {
      const code = await env.JELKUP.get("config:maintCode");
      if (!code || !timingSafeEqual(request.headers.get("X-Maint-Code") || "", code)) return json({ ok: false }, 401, env);
      await env.JELKUP.delete("config:maintCode");
      if (url.pathname === "/maint/commands") return json({ ok: true, commands: (await registerCommands(env)).map((c) => c.name) }, 200, env);
      if (url.pathname === "/maint/open-apply") {
        // One-off before applications open: drop every bot-made team (Discord role, channel, KV),
        // clear the rehearsal entries from state.json, set the deadline, then open.
        const body = await request.json().catch(() => ({}));
        const close = String(body.applyClose || "");
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(close)) return json({ ok: false, error: "applyClose" }, 400, env);
        const dropped = [];
        for (const k of (await env.JELKUP.list({ prefix: "team:" })).keys) {
          const no = k.name.slice(5), t = await siteTeamDiscord(env, no, "check");
          if (t.exists) { await siteTeamDiscord(env, no, "delete"); dropped.push(no + " " + t.name); }
        }
        await updateState(env, (st) => {
          st.teams = {}; st.drawn = false; st.drawnAt = null; st.order = []; st.results = {};
          st.mapSeed = {}; st.mapSeedAt = null; st.applyClose = close;
        }, "open applications: clear rehearsal teams");
        await forgetPublicState(request);
        await env.JELKUP.put("config:applyOpen", "1");
        const apps = (await env.JELKUP.list({ prefix: "app:" })).keys.map((k) => k.name + " " + JSON.stringify(k.metadata || {}));
        return json({ ok: true, dropped, apps, open: await isApplyOpen(env) }, 200, env);
      }
      if (url.pathname === "/maint/delete-buttons") return json({ ok: true, cards: await addDeleteButtons(env) }, 200, env);
      if (url.pathname === "/maint/panel") {
        const body = await request.json().catch(() => ({}));
        if (!["apply", "ticket", "match", "faq", "help", "rules", "notice"].includes(body.kind)) return json({ ok: false, error: "kind" }, 400, env);
        await postPanel(env, String(body.channelId || ""), String(body.kind || ""));
        return json({ ok: true }, 200, env);
      }
      return json({ error: "not found" }, 404, env);
    }
    if (request.method === "POST" && url.pathname === "/internal/match-step") return handleMatchStep(request, env, ctx);
    return json({ error: "not found" }, 404, env);
  },

  // Cron (wrangler.toml [triggers]): 30-minute match reminders, application auto-close.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(remindDue(env));
    ctx.waitUntil(autoCloseApply(env));
  },
};
