// Read / write data/state.json through the GitHub contents API, with a
// retry loop for the "someone else saved first" (sha mismatch) case.
import { utf8ToB64, b64ToUtf8 } from "./util.js";

function ghHeaders(env) {
  return {
    "Authorization": "Bearer " + env.GITHUB_TOKEN,
    "Accept": "application/vnd.github+json",
    "User-Agent": "zzp-craft-cup-admin-worker",
  };
}

function contentsUrl(env) {
  return `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${env.DATA_PATH}`;
}

export async function readState(env) {
  // The extra query keeps this from sharing a Cloudflare cache entry with the
  // raw (file-only) fetch in handlePublicState, which has no sha/content.
  const res = await fetch(contentsUrl(env) + "?ref=" + env.GITHUB_BRANCH + "&meta=" + Date.now(), {
    headers: ghHeaders(env),
    cf: { cacheTtl: 0, cacheEverything: false },
  });
  if (!res.ok) throw new Error("state read HTTP " + res.status);
  const j = await res.json();
  if (typeof j.content !== "string") throw new Error("state read: no content in GitHub reply");
  return { sha: j.sha, state: JSON.parse(b64ToUtf8(j.content)) };
}

async function writeState(env, state, sha, message) {
  const res = await fetch(contentsUrl(env), {
    method: "PUT",
    headers: { ...ghHeaders(env), "Content-Type": "application/json" },
    body: JSON.stringify({
      message,
      content: utf8ToB64(JSON.stringify(state, null, 2)),
      sha,
      branch: env.GITHUB_BRANCH,
    }),
  });
  if (res.status === 409) return "conflict";
  if (!res.ok) throw new Error("state write HTTP " + res.status);
  return "ok";
}

// `mutate(state)` changes `state` in place and returns any value. It may run
// more than once (on conflict), so it must not have side effects of its own.
// Throwing from it aborts without writing.
export async function updateState(env, mutate, message) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { sha, state } = await readState(env);
    const live = env.LIVE_SEASON || "s2";
    if (state.season !== live) throw new Error("state.json is not the " + live + " season file");
    const value = await mutate(state);
    const r = await writeState(env, state, sha, message);
    if (r === "ok") return value;
    await new Promise((ok) => setTimeout(ok, 400 * (attempt + 1)));
  }
  throw new Error("state write kept conflicting");
}

// Public, read-only copy of the live season for the site. Cached for a few
// seconds per Cloudflare location so many viewers polling every few seconds
// cost only a handful of GitHub API calls. The site reads this instead of
// its own deployed copy, so a save shows up without redeploying the site.
const PUBLIC_TTL_S = 5;

export async function handlePublicState(request, env, ctx, corsHeaders) {
  const cache = caches.default;
  const key = new Request(new URL("/public/state", request.url).toString());
  let res = await cache.match(key);
  if (!res) {
    const gh = await fetch(contentsUrl(env) + "?ref=" + env.GITHUB_BRANCH + "&raw=" + Date.now(), {
      headers: { ...ghHeaders(env), "Accept": "application/vnd.github.raw+json" },
      cf: { cacheTtl: 0, cacheEverything: false },
    });
    if (!gh.ok) return new Response(JSON.stringify({ error: "HTTP " + gh.status }), { status: 502, headers: { "Content-Type": "application/json", ...corsHeaders } });
    res = new Response(await gh.text(), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=" + PUBLIC_TTL_S },
    });
    ctx.waitUntil(cache.put(key, res.clone()));
  }
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(corsHeaders)) out.headers.set(k, v);
  return out;
}

// Drop this location's cached copy right after a save, so the admin who
// just saved sees their change on the next poll.
export async function forgetPublicState(request) {
  try { await caches.default.delete(new Request(new URL("/public/state", request.url).toString())); } catch (e) {}
}
