import type { GuildTextBasedChannel } from "discord.js";
import { db } from "../db";
import { button, COLOR, embed, row, type Card } from "./cards";
import { channelFor, edit, getSettings, guild, PLACES, savedIds, saveSettings, shutOut } from "./home";
import { inTurn, MENU_KEYS, rolePanels } from "./menus";
import { ensureFactionSetup, hiddenRooms, KEYS, lacking, teamRole, type Item, type Picker, type SetupOptions, type SetupReport } from "./team-setup";
import { clip, count, plain, stack } from "./text";

/** Keeps the server's team roles and channels in step with the teams on the forum. team-setup.ts decides what that takes. */

const teamList = () => db.faction.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true, color: true, motto: true } });
const teamPanel = () => rolePanels()[MENU_KEYS.indexOf("team")].card;

const picker = (): Picker => ({
  home: getSettings().panels?.channelId ?? null,
  names: PLACES.roles.names,
  standing: (channelId, messageId) => edit({ channelId, messageId }, teamPanel()),
  post: async (channelId) => {
    const message = await (guild()!.channels.cache.get(channelId) as GuildTextBasedChannel).send(teamPanel());
    // Handy, but the message is just as good without it.
    await message.pin().catch(() => null);
    return message.id;
  },
});

/** One at a time, and never while somebody's pick is making a role. */
export const settleTeams = (opts: SetupOptions = {}): Promise<SetupReport> =>
  inTurn(async () => {
    const g = guild()!;
    const [teams, ids] = await Promise.all([teamList(), savedIds(g)]);
    const keep = (key: string, kind: string, discordId: string) => {
      const what = { kind, discordId, lastCheckedAt: new Date() };
      return db.discordConfig.upsert({ where: { guildId_key: { guildId: g.id, key } }, create: { guildId: g.id, key, ...what }, update: what });
    };
    return ensureFactionSetup(g, teams, { ids, keep }, picker(), { known: getSettings().teams.known, ...opts });
  });

/** Staff say that no private channel Skeets cannot read belongs to a team. */
export async function noneAreTeams() {
  const { teams } = getSettings();
  await saveSettings({ teams: { ...teams, known: [...new Set([...teams.known, ...hiddenRooms(guild()!, [])])] } });
}

// ---- Telling staff

const isRole = (i: Item) => i.key.startsWith("role:");
const isRoom = (i: Item) => i.key.startsWith("channel:") || i.key.startsWith("cat:");
const nameOf = (i: Item) => (i.key === KEYS.category ? `the ${plain(i.name)} category` : i.id && i.key.startsWith("channel:") ? `<#${i.id}>` : plain(i.name));
const listed = (items: Item[]) => items.map(nameOf).join(", ");

export function setupCard(r: SetupReport, dry = false): Card {
  if (r.error) return { embeds: [embed("I need permission first", COLOR.gold).setDescription(`Give the Skeets role **${r.required!.join("** and **")}**. It is in Server Settings, Roles, Skeets, Permissions. I changed nothing, and I start by myself within a minute of getting it.`)] };
  const split = (role: string, room: string, items: Item[]) => [[role, items.filter(isRole)], [room, items.filter(isRoom)]].flatMap(([words, some]) => (some.length ? [`**${words}:** ${listed(some as Item[])}`] : []));
  const calm = r.waiting.length === 0 && r.warnings.length === 0;
  const lines = [
    ...(dry ? ["Nothing has changed yet. This is what I would do.\n"] : []),
    ...split("New roles", "New channels", r.created),
    ...split("Roles you already had", "Channels you already had", r.adopted),
    ...(r.ok.length ? [`**Already in place:** ${[["role", r.ok.filter(isRole).length], ["channel", r.ok.filter((i) => i.key.startsWith("channel:")).length]].flatMap(([what, n]) => (n ? [count(n as number, what as string)] : [])).join(" and ")}`] : []),
    ...(r.gone.length ? [`**Deleted by somebody, so I left them:** ${listed(r.gone)}. \`/faction setup\` brings them back.`] : []),
    ...(r.notes.length ? ["", ...r.notes] : []),
    ...(r.warnings.length ? ["", ...r.warnings.slice(0, 8).map((w) => `⚠️ ${w}`)] : []),
    ...(r.waiting.length
      ? [
          `\n**One question before I make ${count(r.waiting.length, "more channel")}**\nThese private channels are hidden from me, so I cannot tell whether one of them belongs to a team already: ${r.hidden.slice(0, 40).map((id) => `<#${id}>`).join(" ")}`,
          "If one does, add me to it in its permissions and turn on View Channel. I find it within a minute. If none of them do, press the button and I make the rest.",
        ]
      : []),
  ];
  return {
    embeds: [embed(r.waiting.length ? "Is one of these a team channel?" : calm ? "Every team has its place" : "Almost there", calm ? COLOR.green : COLOR.gold).setDescription(stack(lines.map((l) => clip(l, 1900))))],
    components: r.waiting.length && !dry ? [row(button("faction:rest", "None of these. Make the rest"))] : [],
  };
}

// ---- By himself

let seen = "";
let again = Infinity;

/** Runs when Skeets wakes up, and when a team, a role, a hidden channel or what staff chose has changed since. */
export async function teamRooms() {
  const g = guild()!;
  // While Discord is having trouble the server looks empty. That is no reason to build it again.
  if (!g.available || lacking(g).length > 0) return;
  const look = async () => {
    const [teams, ids] = await Promise.all([teamList(), savedIds(g)]);
    return JSON.stringify([teams.map((t) => [t.slug, t.name, teamRole(g, t, ids)?.id]), [...ids].sort(), hiddenRooms(g, [...getSettings().teams.known, ...ids.values()])]);
  };
  if ((await look()) === seen && Date.now() < again) return;
  const report = await settleTeams({ remake: false });
  seen = await look();
  again = report.warnings.length > 0 ? Date.now() + 60 * 60_000 : Infinity;

  console.log(`Skeets checked the teams: ${report.created.length} made, ${report.adopted.length} found, ${report.ok.length} in place, ${report.waiting.length} waiting.`);
  const { teams } = getSettings();
  const asked = report.waiting.length + report.warnings.length > 0 ? JSON.stringify([report.waiting.map((w) => w.key), report.warnings]) : "";
  const news = report.created.length + report.adopted.length > 0 || (asked !== "" && asked !== teams.asked);
  if (asked !== teams.asked) await saveSettings({ teams: { ...teams, asked } });
  const { channel } = channelFor("log");
  if (news && channel && !shutOut(channel)) await channel.send({ ...setupCard(report), allowedMentions: { parse: [] } });
}
