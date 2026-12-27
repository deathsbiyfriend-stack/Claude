import { ChannelType, PermissionFlagsBits, SlashCommandBuilder, type BaseInteraction } from "discord.js";
import { ApiError } from "../../api";
import { db } from "../../db";
import { act, choice, type Module } from "../ask";
import { link, row } from "../cards";
import { guild, harmless, memberOf, teamsHere } from "../home";
import { earnedTeams, roleMenu } from "../menus";
import { plainName } from "../names";
import { KEYS } from "../team-setup";
import { noneAreTeams, settleTeams, setupCard } from "../team-rooms";
import { plain } from "../text";

/** Making roles and channels is for whoever runs the server: an administrator, or somebody with a role called Admin. */
async function admitAdmin(i: Pick<BaseInteraction, "user" | "memberPermissions">) {
  if (i.memberPermissions?.has(PermissionFlagsBits.Administrator)) return;
  const { roles } = await memberOf(i.user.id);
  if (!roles.cache.some((r) => plainName(r.name) === "admin")) throw new ApiError(403, "Only an admin of this server may do that. Security protocol. I wrote it.");
}

const names = (list: string[]) => list.map((n) => `**${plain(n)}**`).join(", ");

/** Their team roles, as the server has them right now. */
async function theirs(discordId: string) {
  const [teams, member] = await Promise.all([teamsHere(guild()!), memberOf(discordId)]);
  return { teams, member, held: teams.flatMap((t) => (t.role && member.roles.cache.has(t.role.id) ? [t.role] : [])) };
}

export const faction: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("faction")
        .setDescription("Your team in this server")
        .addSubcommand((s) => s.setName("pick").setDescription("Choose the team your characters stand with"))
        .addSubcommand((s) => s.setName("current").setDescription("See which team you are on"))
        .addSubcommand((s) => s.setName("clear").setDescription("Leave your team in this server"))
        .addSubcommand((s) => s.setName("sync").setDescription("Match your team here to your characters on the forum"))
        .addSubcommand((s) =>
          s
            .setName("setup")
            .setDescription("Admins: give every team a role and a channel. What is there already is kept")
            .addBooleanOption((o) => o.setName("dry-run").setDescription("Only tell me what you would do"))
            .addBooleanOption((o) => o.setName("reorder").setDescription("Put the team channels in alphabetical order"))
            .addStringOption((o) => o.setName("team").setDescription("To use a role or channel you already have, whatever it is called").setAutocomplete(true))
            .addRoleOption((o) => o.setName("role").setDescription("…the role that is this team’s"))
            .addChannelOption((o) => o.setName("channel").setDescription("…the channel that is this team’s").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum)),
        ),
      complete: async (i) => {
        const q = i.options.getFocused().toLowerCase();
        return (await db.faction.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true } })).filter((f) => f.name.toLowerCase().includes(q)).map((f) => choice(f.name, f.slug));
      },
      actions: {
        pick: act({ who: "anyone", run: async (i) => roleMenu(await memberOf(i.user.id), "team") }),
        current: act({
          who: "anyone",
          run: async (i) => {
            const { held } = await theirs(i.user.id);
            return held.length ? `You are with ${names(held.map((r) => r.name))}.` : "None yet. Choose one with `/faction pick`.";
          },
        }),
        clear: act({
          who: "anyone",
          run: async (i) => {
            const { member, held } = await theirs(i.user.id);
            if (held.length === 0) return "You are not on a team, so there is nothing to clear.";
            await member.roles.remove(held.filter((r) => r.editable), "Asked for with /faction clear");
            return `Done. You left ${names(held.map((r) => r.name))} in this server. Your characters on the forum stay where they are, and \`/faction sync\` matches the two again.`;
          },
        }),
        sync: act({
          who: "linked",
          run: async (i) => {
            const mine = (await earnedTeams(i.user.id))!;
            if (mine.approved === 0) return "No approved character yet. Make one on the forum first, and I hand you the team’s role when it is approved.";
            if (mine.teams.size === 0) return { content: "None of your characters are on a team. Join one on the forum, or choose a role yourself with `/faction pick`.", components: [row(link("/factions", "See the teams"))] };
            const { teams, member, held } = await theirs(i.user.id);
            const want = teams.flatMap((t) => (mine.teams.has(t.name) && t.role && harmless(t.role) && t.role.editable ? [t.role] : []));
            if (want.length < mine.teams.size) throw new ApiError(409, "That team has no role I can hand out yet. An admin can run `/faction setup` to put that right.");
            const rest = [...member.roles.cache.values()].filter((r) => r.id !== r.guild.id && !(held.includes(r) && r.editable));
            await member.roles.set([...new Set([...rest, ...want])], "Asked for with /faction sync");
            return `In step with the forum. You are with ${names(want.map((r) => r.name))}.`;
          },
        }),
        setup: act({
          who: "anyone",
          run: async (i) => {
            await admitAdmin(i);
            const [team, role, channel] = [i.options.getString("team"), i.options.getRole("role"), i.options.getChannel("channel")];
            if (Boolean(team) !== Boolean(role || channel)) return "Fill in “team” together with “role” or “channel”, so I know what belongs to whom.";
            if (team && !(await db.faction.findUnique({ where: { slug: team } }))) return "There is no team by that name. Pick one from the list as you type.";
            if (role && (role.id === i.guildId || role.managed)) return "That role belongs to Discord or to a bot, so it cannot be a team’s.";
            const adopt = [...(role ? [{ key: KEYS.role(team!), id: role.id }] : []), ...(channel ? [{ key: KEYS.channel(team!), id: channel.id }] : [])];
            const dryRun = i.options.getBoolean("dry-run") ?? false;
            return setupCard(await settleTeams({ dryRun, adopt, reorder: i.options.getBoolean("reorder") ?? false }), dryRun);
          },
        }),
      },
    },
  ],
  presses: {
    "faction:rest": {
      who: "anyone",
      run: async (i) => {
        await admitAdmin(i);
        await noneAreTeams();
        return setupCard(await settleTeams());
      },
    },
  },
};
