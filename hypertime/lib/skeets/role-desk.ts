import { DiscordAPIError, RESTJSONErrorCodes as Code, type Guild, type Role } from "discord.js";
import { COLOR, embed } from "./cards";
import type { RoleDesk, RoleDone, RoleRow } from "./handle";
import { canHandOut, channelFor, forgetRole, FORUM_ROLES, forumRole, getSettings, guild, isLeftOut, LEFT_OUT, rolesLike, roleOf, saveRole, saveSettings, sight, teamsHere, usedBy, wrongWith } from "./home";
import { CHOICES, inTurn, MENUS, OWN_MENUS, roleFor } from "./menus";
import { plain } from "./text";

/** Admin, Discord: which role is behind each choice in the menus. Every change here is an admin's own. */

const PLAYER = FORUM_ROLES[0];
const known = (choice: string) => choice === PLAYER || CHOICES.includes(choice);
const behind = (g: Guild, choice: string) => (choice === PLAYER ? forumRole(g) : roleOf(g, choice));
/** Discord's own order, the one staff see in Server Settings. */
const inOrder = (g: Guild) => [...g.roles.cache.values()].filter((r) => r.id !== g.id && !r.managed).sort((a, b) => b.comparePositionTo(a));

export async function roleDesk(): Promise<RoleDesk | null> {
  const g = guild();
  if (!g?.available) return null;
  const [people, teams] = await Promise.all([g.roles.fetchMemberCounts().catch(() => null), teamsHere(g)]);
  const count = (r: Role) => (people ? Number(people.get(r.id) ?? 0) : null);
  const rooms = (r: Role) => g.channels.cache.filter((c) => "permissionOverwrites" in c && c.permissionOverwrites.cache.has(r.id)).map((c) => c.name);
  const team = new Set(teams.flatMap((t) => t.role?.id ?? []));

  const rowFor = (choice: string, emoji?: string): RoleRow => {
    const role = behind(g, choice);
    const wrong = role && wrongWith(role);
    return {
      choice,
      emoji: emoji ?? null,
      leftOut: isLeftOut(choice),
      role: role && { id: role.id, name: role.name, people: count(role) },
      wrong: wrong ? `${role!.name} ${wrong}` : null,
      doubles: role ? rolesLike(g, choice).filter((r) => r.id !== role.id && !team.has(r.id) && canHandOut(r)).map((r) => ({ id: r.id, name: r.name, people: count(r), rooms: rooms(r) })) : [],
    };
  };
  const groups = [
    { label: "Everyone who links their account", rows: [rowFor(PLAYER, "🔗")] },
    ...OWN_MENUS.map((key) => ({ label: MENUS[key].label, rows: MENUS[key].options().map((o) => rowFor(o.name, "emoji" in o ? (o.emoji as string) : undefined)) })),
  ];
  const taken = new Set([...team, ...groups.flatMap((x) => x.rows.flatMap((r) => r.role?.id ?? []))]);
  return {
    making: getSettings().making,
    groups,
    free: inOrder(g).filter((r) => !taken.has(r.id) && canHandOut(r)).map((r) => ({ id: r.id, name: r.name })),
    // Staff roles are nobody's business here, but one that only sits too high is easily put right.
    tooHigh: inOrder(g).filter((r) => !taken.has(r.id) && !canHandOut(r) && /above Skeets/.test(wrongWith(r) ?? "")).map((r) => r.name),
    teams: { all: teams.length, ready: teams.filter((t) => t.role).length },
  };
}

const lost = "Skeets cannot reach your server right now. Try again in a minute.";

/** Puts a role behind a choice: one the server has, a new one, or none at all. */
export async function putRole(choice: string, to: string): Promise<RoleDone> {
  const g = guild();
  if (!g?.available) return { error: lost };
  if (!known(choice)) return { error: "That choice does not exist any more. Reload the page." };
  if (to === LEFT_OUT) {
    await saveRole(choice, LEFT_OUT);
    return {};
  }
  if (to === "new") {
    if (!g.members.me!.permissions.has("ManageRoles")) return { error: "Skeets may not make roles. Give the Skeets role the Manage Roles permission first." };
    if (behind(g, choice)) return { error: `${choice} has a role already. Reload the page.` };
    await forgetRole(choice);
    const option = OWN_MENUS.flatMap((key): { name: string; color?: number; open?: boolean }[] => MENUS[key].options()).find((o) => o.name === choice) ?? { name: choice };
    try {
      // If the server has one that fits after all, it is used and nothing is made.
      return { role: (await roleFor(g, option, "An admin asked for it on the forum")).name };
    } catch (error) {
      if (error instanceof DiscordAPIError) return { error: `Discord did not allow it. It said: ${error.message}` };
      throw error;
    }
  }
  const role = g.roles.cache.get(to);
  if (!role) return { error: "That role is not in your server any more. Reload the page." };
  const wrong = wrongWith(role);
  if (role.managed || role.id === g.id || wrong) return { error: `${role.name} ${wrong ?? "belongs to Discord or to a bot, so nobody can hand it out."}` };
  const other = usedBy(role.id, choice) ?? [PLAYER, ...CHOICES].find((c) => c !== choice && behind(g, c)?.id === role.id);
  if (other) return { error: `${role.name} is used for another choice already.` };
  if ((await teamsHere(g)).some((t) => t.role?.id === role.id)) return { error: `${role.name} belongs to a team.` };
  await saveRole(choice, role.id);
  return { role: role.name };
}

/**
 * Gives everybody with a second role for the same thing the one the menus use, and then deletes the second. Only ever
 * when an admin asks for it. If anything goes wrong on the way, the second role stays, so nobody can end up with neither.
 */
export const foldRole = (choice: string, from: string, by: string): Promise<RoleDone> =>
  inTurn(async () => {
    const g = guild();
    if (!g?.available) return { error: lost };
    const to = known(choice) ? behind(g, choice) : null;
    const old = to && rolesLike(g, choice).find((r) => r.id === from && r.id !== to.id);
    if (!to || !old || (await teamsHere(g)).some((t) => t.role?.id === from)) return { error: "Your server changed in the meantime. Reload the page and look again." };
    const wrong = [to, old].map((r) => wrongWith(r) && `${r.name} ${wrongWith(r)}`).find(Boolean);
    if (wrong) return { error: wrong };
    if (!sight.arrivals) return { error: "Skeets cannot see who has which role yet. Further up this page it says how to turn that on." };
    let moved = 0;
    try {
      let after: string | undefined;
      for (;;) {
        const page = await g.members.list({ limit: 1000, after, cache: false });
        for (const m of page.values()) {
          if (!m.roles.cache.has(old.id) || m.roles.cache.has(to.id)) continue;
          await m.roles.add(to, `${old.name} and ${to.name} are the same`).catch((error) => {
            // They left the server a moment ago.
            if (!(error instanceof DiscordAPIError) || error.code !== Code.UnknownMember) throw error;
          });
          moved++;
        }
        if (page.size < 1000) break;
        after = page.lastKey();
      }
      const { name } = old;
      await old.delete(`Everybody who had it has ${to.name} now`);
      await channelFor("log")
        .channel?.send({ allowedMentions: { parse: [] }, embeds: [embed("Two roles became one", COLOR.quiet).setDescription(`**${plain(by)}** gave everybody with **${plain(name)}** the **${plain(to.name)}** role instead, and deleted ${plain(name)}.`)] })
        .catch(() => null);
      return { role: to.name, moved };
    } catch (error) {
      if (!(error instanceof DiscordAPIError)) throw error;
      return { error: `Discord stopped halfway, so ${old.name} is still there and nobody lost anything. It said: ${error.message}. Try again in a minute.` };
    }
  });

export async function letMake(making: boolean): Promise<RoleDone> {
  await saveSettings({ making });
  return {};
}
