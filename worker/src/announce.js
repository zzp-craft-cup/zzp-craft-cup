// Staff announcements written and edited from Discord through the bot.
//   /안내                         slash command -> form -> embed posted in this channel
//   (message) 앱 > 안내 수정       right-click a bot message -> same form, filled in -> edits it
//   (message) 앱 > 새로 올리기     right-click a bot message -> same form, filled in -> posted again at the
//                                  bottom of the channel (buttons too, no "(수정됨)"), the old one deleted
// Forms (modals): ann:new, ann:edit:<channelId>:<messageId>, ann:renew:<channelId>:<messageId>
import { COPY } from "./copy.js";

const EPHEMERAL = 64;
const DEFAULT_COLOR = 0x39d15a;
const NAMED = { 초록: 0x39d15a, 노랑: 0xe7bc5c, 빨강: 0xe5484d, 파랑: 0x3b82f6, 보라: 0x8b5cf6, 주황: 0xf97316, 검정: 0x23272a, 회색: 0x6b7280 };
// MANAGE_MESSAGES: who sees the commands by default (server settings > 연동 can change it)
const STAFF_PERMS = String(1n << 13n);

export const ANNOUNCE_COMMANDS = [
  { name: COPY.ann.cmd, description: COPY.ann.cmdDesc, type: 1, default_member_permissions: STAFF_PERMS, dm_permission: false },
  { name: COPY.ann.editCmd, type: 3, default_member_permissions: STAFF_PERMS, dm_permission: false },
  { name: COPY.ann.repostCmd, type: 3, default_member_permissions: STAFF_PERMS, dm_permission: false },
];

const reply = (content) => Response.json({ type: 4, data: { content, flags: EPHEMERAL } });

function parseColor(v) {
  v = String(v || "").trim();
  if (!v) return DEFAULT_COLOR;
  if (NAMED[v] !== undefined) return NAMED[v];
  const m = v.replace(/^#/, "").match(/^[0-9a-f]{6}$/i);
  return m ? parseInt(m[0], 16) : null;
}
function colorText(n) {
  if (n == null || n === DEFAULT_COLOR) return "";
  const name = Object.keys(NAMED).find((k) => NAMED[k] === n);
  return name || "#" + n.toString(16).padStart(6, "0");
}

function form(customId, title, v) {
  v = v || {};
  const input = (id, label, style, max, required, value, placeholder) => ({
    type: 1,
    components: [{
      type: 4, custom_id: id, label, style, max_length: max, required,
      ...(value ? { value: String(value).slice(0, max) } : {}),
      ...(placeholder ? { placeholder } : {}),
    }],
  });
  return Response.json({
    type: 9,
    data: {
      custom_id: customId,
      title,
      components: [
        input("title", COPY.ann.fTitle, 1, 256, false, v.title),
        input("body", COPY.ann.fBody, 2, 4000, true, v.body),
        input("color", COPY.ann.fColor, 1, 10, false, v.color, COPY.ann.fColorHint),
        input("image", COPY.ann.fImage, 1, 500, false, v.image, "https://"),
        input("content", COPY.ann.fContent, 2, 1000, false, v.content, COPY.ann.fContentHint),
      ],
    },
  });
}

// A copy of a message that can be sent again: drop what Discord adds (ids, sizes, proxy urls).
const pick = (o, keys) => { const r = {}; for (const k of keys) if (o && o[k] != null && o[k] !== "") r[k] = o[k]; return r; };
function cleanComponents(list) {
  return (list || []).map((c) => {
    const { id, ...rest } = c;
    if (rest.components) rest.components = cleanComponents(rest.components);
    return rest;
  });
}
export function copyMessage(m) {
  const embeds = (m.embeds || []).map((e) => {
    const o = pick(e, ["title", "description", "url", "color", "timestamp"]);
    if (e.image && e.image.url) o.image = { url: e.image.url };
    if (e.thumbnail && e.thumbnail.url) o.thumbnail = { url: e.thumbnail.url };
    if (e.footer && e.footer.text) o.footer = pick(e.footer, ["text", "icon_url"]);
    if (e.author && e.author.name) o.author = pick(e.author, ["name", "url", "icon_url"]);
    if (e.fields && e.fields.length) o.fields = e.fields.map((f) => pick(f, ["name", "value", "inline"]));
    return o;
  });
  return {
    content: m.content || "",
    embeds,
    components: cleanComponents(m.components),
    allowed_mentions: { parse: [] }, // posting again shouldn't ping @everyone a second time
  };
}

function readForm(ix) {
  const out = {};
  for (const r of ix.data.components || []) for (const c of r.components || []) out[c.custom_id] = (c.value || "").trim();
  return out;
}

// The message body for a filled-in form, or { error }.
export function buildMessage(f) {
  const color = parseColor(f.color);
  if (color == null) return { error: COPY.ann.badColor };
  if (f.image && !/^https:\/\/\S+$/i.test(f.image)) return { error: COPY.ann.badImage };
  const embed = { description: f.body, color };
  if (f.title) embed.title = f.title;
  if (f.image) embed.image = { url: f.image };
  return {
    msg: {
      content: f.content || "",
      embeds: [embed],
      // @everyone / roles / people written in the line above the box do ping
      allowed_mentions: { parse: ["everyone", "roles", "users"] },
    },
  };
}

// Returns a Response, or null if this interaction isn't an announcement one.
export async function handleAnnounce(ix, env, ctx, { isStaff, dapi, editOriginal }) {
  const name = ix.data && ix.data.name;
  const id = (ix.data && ix.data.custom_id) || "";
  const mine = (ix.type === 2 && [COPY.ann.cmd, COPY.ann.editCmd, COPY.ann.repostCmd].includes(name)) || (ix.type === 5 && id.startsWith("ann:"));
  if (!mine) return null;
  if (!isStaff(ix, env)) return reply(COPY.review.staffOnly);

  if (ix.type === 2 && name === COPY.ann.cmd) return form("ann:new", COPY.ann.newTitle);

  if (ix.type === 2) {
    const m = ix.data.resolved && ix.data.resolved.messages && ix.data.resolved.messages[ix.data.target_id];
    if (!m || !m.author || m.author.id !== env.DISCORD_APP_ID) return reply(COPY.ann.notBot);
    const e = (m.embeds || [])[0];
    if (!e) return reply(COPY.ann.noEmbed);
    const renew = name === COPY.ann.repostCmd;
    return form(`ann:${renew ? "renew" : "edit"}:${m.channel_id}:${m.id}`, renew ? COPY.ann.renewTitle : COPY.ann.editTitle, {
      title: e.title, body: e.description, color: colorText(e.color), image: e.image && e.image.url, content: m.content,
    });
  }

  // form submitted: answer at once ("thinking…", only the writer sees it), post after
  const built = buildMessage(readForm(ix));
  if (built.error) return reply(built.error);
  const parts = id.split(":");
  ctx.waitUntil((async () => {
    let note;
    try {
      if (parts[1] === "new") { await dapi(env, "POST", `/channels/${ix.channel_id}/messages`, built.msg); note = COPY.ann.posted; }
      else if (parts[1] === "renew") {
        // keep the old message's buttons; post the new one first, then delete the old
        const old = await dapi(env, "GET", `/channels/${parts[2]}/messages/${parts[3]}`);
        const msg = { ...built.msg, components: copyMessage(old).components };
        if (!/@everyone|@here|<@/.test(msg.content || "") || msg.content === old.content) msg.allowed_mentions = { parse: [] }; // no repeat ping
        await dapi(env, "POST", `/channels/${parts[2]}/messages`, msg);
        await dapi(env, "DELETE", `/channels/${parts[2]}/messages/${parts[3]}`);
        note = COPY.ann.reposted;
      } else { await dapi(env, "PATCH", `/channels/${parts[2]}/messages/${parts[3]}`, built.msg); note = COPY.ann.edited; }
    } catch (e) {
      note = COPY.ann.failed(e.message);
    }
    await editOriginal(env, ix, { content: note }).catch(() => {});
  })());
  return Response.json({ type: 5, data: { flags: EPHEMERAL } });
}
