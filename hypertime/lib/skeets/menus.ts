import { StringSelectMenuBuilder, type Guild, type GuildMember, type Role } from "discord.js";
import { ApiError } from "../api";
import { activeBan } from "../ban-rules";
import { db } from "../db";
import { at, button, COLOR, embed, hex, row, type Card } from "./cards";
import { canHandOut, FORUM_ROLES, forumRole, getSettings, guild, isLeftOut, rememberRoles, roleNamed, roleOf, rolesLike, saveRole, teamsHere, wasDeleted } from "./home";
import { plain } from "./text";

/**
 * The roles people give themselves. Behind every choice is a role the server has, found by its name and
 * then remembered, or chosen by an admin. A choice without a role is left out, unless an admin lets Skeets
 * make what is missing. Then he makes it the first time somebody picks it, without any power.
 */

type Option = {
  name: string;
  emoji?: string;
  about?: string;
  color?: number;
  /** Anybody may ping the role. Only for roles people take because they want to be called by other players. */
  open?: boolean;
  /** Only for teams, which have a memory of their own. */
  role?: Role | null;
};
type Menu = {
  label: string;
  emoji: string;
  /** What the picture in the channel is followed by. */
  about: string;
  color: number;
  /** Choosing one lets go of the last. */
  single?: boolean;
  options: (g: Guild) => Option[] | Promise<Option[]>;
};

const ZONES: [name: string, zone: string][] = [
  ["Hawaii time", "Pacific/Honolulu"], ["Alaska time", "America/Anchorage"], ["Pacific time", "America/Los_Angeles"], ["Mountain time", "America/Denver"], ["Central time", "America/Chicago"], ["Eastern time", "America/New_York"], ["Atlantic time", "America/Halifax"],
  ["Brazil time", "America/Sao_Paulo"], ["Argentina time", "America/Argentina/Buenos_Aires"], ["UK and Ireland time", "Europe/London"], ["West Africa time", "Africa/Lagos"], ["Central Europe time", "Europe/Paris"], ["Eastern Europe time", "Europe/Athens"], ["South Africa time", "Africa/Johannesburg"], ["East Africa time", "Africa/Nairobi"],
  ["Gulf time", "Asia/Dubai"], ["Pakistan time", "Asia/Karachi"], ["India time", "Asia/Kolkata"], ["Indochina time", "Asia/Bangkok"], ["Philippines and Singapore time", "Asia/Manila"], ["Japan and Korea time", "Asia/Tokyo"], ["Eastern Australia time", "Australia/Sydney"], ["New Zealand time", "Pacific/Auckland"],
];
const clock = (timeZone: string) => new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long", hour: "numeric", minute: "2-digit" }).format(new Date());

const COLORS: Option[] = [
  { name: "Speed Force red", emoji: "🔴", color: 0xf04a5a }, { name: "Mercenary orange", emoji: "🟠", color: 0xf08a3c }, { name: "Amazon gold", emoji: "🟡", color: 0xffc629 }, { name: "Lantern green", emoji: "🟢", color: 0x26c268 }, { name: "Atlantean teal", emoji: "🌊", color: 0x2cc5c3 },
  { name: "Kryptonian blue", emoji: "🔵", color: 0x4c9dff }, { name: "Star Sapphire violet", emoji: "🟣", color: 0xb27bff }, { name: "Harley pink", emoji: "🩷", color: 0xff7ab8 }, { name: "Trench coat tan", emoji: "🟤", color: 0xc9a27a }, { name: "Gotham slate", emoji: "🌑", color: 0x8f9cc9 }, { name: "Fortress ice", emoji: "🧊", color: 0xbfe6ff },
];

export const MENUS = {
  team: {
    label: "Your teams",
    emoji: "🛡️",
    about: "Pick every team you want to be part of, as many as you like, and change them any time. Each role lets you write in that team’s channel. The teams of your approved characters come by themselves, their main team and their sub-teams.",
    color: 0x19b3b1,
    // Discord shows at most 25 options.
    options: async (g) => (await teamsHere(g)).slice(0, 25).map((t) => ({ name: t.name, color: hex(t.color), open: true, role: t.role })),
  },
  color: { label: "Name color", emoji: "🎨", about: "Pick the color of your name.", color: 0xf08a3c, single: true, options: () => COLORS },
  pings: {
    label: "Pings",
    emoji: "🔔",
    about: "Pick what you want to be called for. Nothing else will ping you.",
    color: COLOR.gold,
    options: () => [
      { name: "Event pings", emoji: "🌋", about: "Site-wide stories everyone can join" },
      { name: "Free character pings", emoji: "🎭", about: "When somebody from DC opens up again" },
      { name: "Fight pings", emoji: "⚔️", about: "When two characters start swinging" },
      { name: "Gaming Ping", emoji: "🎮", about: "When somebody wants to play a game together", open: true },
      { name: "Partnerships", emoji: "🤝", about: "When we team up with another server" },
    ],
  },
  requests: {
    label: "Connections and RP requests",
    emoji: "🤝",
    about: "Pick what other players can call you for. Anybody can ping these two when they are looking for somebody to write with.",
    color: COLOR.red,
    options: () => [
      { name: "Connections", emoji: "🔗", about: "Friends, rivals, family and exes for your character", open: true },
      { name: "RP requests", emoji: "🎬", about: "When somebody is looking for a scene", open: true },
    ],
  },
  zone: { label: "Time zone", emoji: "🕒", about: "So your writing partners know when you are awake.", color: COLOR.gold, single: true, options: () => ZONES.map(([name, zone]) => ({ name, about: `It is ${clock(zone)} there` })) },
  pronouns: {
    label: "Gender and pronouns",
    emoji: "💚",
    about: "Pick as many as you like, or none.",
    color: COLOR.green,
    options: () => ["Woman", "Man", "Nonbinary", "Genderfluid", "She/her", "He/him", "They/them", "Any pronouns", "Ask my pronouns"].map((name) => ({ name })),
  },
  // Everyone has to be 18 or older, so there is nothing younger to pick.
  age: { label: "Age", emoji: "⏳", about: "We are 18+ only. Pick your age group if you want to share it.", color: COLOR.blue, single: true, options: () => ["18 to 24", "25 to 34", "35 or over"].map((name) => ({ name })) },
  messages: {
    label: "Messages",
    emoji: "✉️",
    about: "Tell people whether they can message you privately.",
    color: 0xc9a227,
    single: true,
    options: () => [{ name: "DMs open", emoji: "📬", about: "Message me any time" }, { name: "Ask to DM", emoji: "✋", about: "Ask me in the server first" }, { name: "DMs closed", emoji: "📪", about: "Please do not message me" }],
  },
  writing: {
    label: "How you write",
    emoji: "✍️",
    about: "Helps you find somebody who writes the way you do.",
    color: COLOR.red,
    options: () => [
      { name: "Short replies", about: "A few lines at a time" }, { name: "Long replies", about: "Several paragraphs at a time" }, { name: "Writes daily", about: "Most days" }, { name: "Writes weekly", about: "Once or twice a week" },
      { name: "New to roleplay", about: "Still learning, and happy to be shown" }, { name: "Helps beginners", about: "Glad to write with somebody new" },
    ],
  },
} satisfies Record<string, Menu>;
export type MenuKey = keyof typeof MENUS;
export const MENU_KEYS = Object.keys(MENUS) as MenuKey[];
export const isMenu = (key: string | undefined): key is MenuKey => Boolean(key && Object.hasOwn(MENUS, key));

type Own = Exclude<MenuKey, "team">;
/** The menus whose roles an admin can choose. Teams are set up with /faction setup. */
export const OWN_MENUS = MENU_KEYS.filter((key): key is Own => key !== "team");
/** Every choice in those menus. */
export const CHOICES: string[] = OWN_MENUS.flatMap((key) => MENUS[key].options().map((o) => o.name));

/** Once a minute, so that a role keeps its place in the menus when somebody renames it. */
export const settleRoles = async () => rememberRoles(guild()!, [FORUM_ROLES[0], ...CHOICES]);

type Ready = Option & {
  role: Role | null;
  /** One of the same name that Skeets made before he knew the server's own. Whoever has it counts as having chosen this, and gets the right one the next time they change anything. */
  copy: Role | null;
};

/** The options of a menu, each with its role. One whose role has power or is above Skeets is left out, and so is one without a role, unless he may make it. */
async function optionsOf(g: Guild, key: MenuKey): Promise<Ready[]> {
  const menu: Menu = MENUS[key];
  const { making } = getSettings();
  return (await menu.options(g)).flatMap((o) => {
    const role = key === "team" ? (o.role ?? null) : roleOf(g, o.name);
    if (role ? !canHandOut(role) : !making || isLeftOut(o.name)) return [];
    const copy = key === "team" || !role ? null : (rolesLike(g, o.name).find((r) => r.id !== role.id && r.name === o.name && canHandOut(r)) ?? null);
    return [{ ...o, role, copy }];
  });
}
const holds = (member: GuildMember, o: Ready) => [o.role, o.copy].some((r) => r && member.roles.cache.has(r.id));

/** The teams on the forum that this person's approved characters are on. Null when their account is not connected. */
export async function earnedTeams(discordId: string): Promise<{ approved: number; teams: Set<string> } | null> {
  const link = await db.discordLink.findUnique({
    where: { discordId },
    select: { user: { select: { bans: { where: activeBan(), take: 1, select: { id: true } }, characters: { where: { approved: true, isNpc: false }, select: { memberships: { select: { faction: { select: { name: true } } } } } } } } },
  });
  if (!link) return null;
  const approved = link.user.bans.length > 0 ? [] : link.user.characters;
  return { approved: approved.length, teams: new Set(approved.flatMap((c) => c.memberships.map((m) => m.faction.name))) };
}

const buttonFor = (id: string, key: MenuKey) => button(`${id}:${key}`, MENUS[key].label).setEmoji(MENUS[key].emoji);

/** Everything they have chosen, and a button for each menu. */
export async function rolesHub(member: GuildMember): Promise<Card> {
  const g = guild()!;
  const lines = await Promise.all(
    MENU_KEYS.map(async (key) => {
      const has = (await optionsOf(g, key)).filter((o) => holds(member, o)).map((o) => plain(o.name));
      return `${MENUS[key].emoji} **${MENUS[key].label}:** ${has.join(", ") || "none yet"}`;
    }),
  );
  const buttons = MENU_KEYS.map((key) => buttonFor("roles:menu", key));
  return { content: "", embeds: [embed("Your roles").setDescription(`${lines.join("\n")}\n\nChange any of them whenever you like.`)], components: [row(...buttons.slice(0, 5)), row(...buttons.slice(5))] };
}

/** One menu, with what they already have filled in. */
export async function roleMenu(member: GuildMember, key: MenuKey, said = ""): Promise<Card> {
  const m: Menu = MENUS[key];
  const options = await optionsOf(guild()!, key);
  const back = row(button("roles:hub", "All my roles"));
  if (options.length === 0) return { content: "There is nothing here I can hand out yet. An admin can choose the roles on the forum, under Admin, Discord.", embeds: [], components: [back] };
  const has = options.filter((o) => holds(member, o));
  const filled = new Set(m.single ? has.slice(0, 1) : has);
  const menu = new StringSelectMenuBuilder()
    .setCustomId(`roles:set:${key}`)
    .setPlaceholder(m.single ? "Choose one, or none" : "Choose as many as you like")
    .setMinValues(0)
    .setMaxValues(m.single ? 1 : options.length)
    .addOptions(
      options.map((o) => ({ label: o.name.slice(0, 100), value: o.name.slice(0, 100), default: filled.has(o), ...(o.about && { description: o.about.slice(0, 100) }), ...(o.emoji && { emoji: o.emoji }) })),
    );
  return { content: said, embeds: [embed(m.label, m.color).setDescription(m.about)], components: [row(menu), back] };
}

export const artFor = (name: MenuKey | "welcome" | "rules" | "guide" | "wanted") => at(`/art/roles/${name}.webp`);

/** What a channel gets: a picture, a line about it and a button. */
export const rolePanels = (): { key: MenuKey; card: Card }[] =>
  MENU_KEYS.map((key) => ({ key, card: { embeds: [embed(MENUS[key].label, MENUS[key].color).setDescription(MENUS[key].about).setImage(artFor(key))], components: [row(buttonFor("roles:open", key).setLabel("Choose"))] } }));

// ---- Making and giving

let line: Promise<unknown> = Promise.resolve();
/** One at a time, so two people picking the same new role do not end up with one each. */
export const inTurn = <T,>(work: () => Promise<T>): Promise<T> => {
  const mine = line.then(work, work);
  line = mine.catch(() => null);
  return mine;
};

/** Makes a role for a choice and remembers it, unless there is one by now. */
export const roleFor = (g: Guild, option: Pick<Option, "name" | "color" | "open">, reason = "Chosen for the first time with /roles") =>
  inTurn(async () => {
    const team = !CHOICES.includes(option.name) && option.name !== FORUM_ROLES[0];
    const found = team ? roleNamed(g, option.name) : option.name === FORUM_ROLES[0] ? forumRole(g) : roleOf(g, option.name);
    if (found) return found;
    const role = await g.roles.create({ name: option.name, permissions: [], mentionable: option.open ?? false, hoist: false, ...(option.color !== undefined && { colors: { primaryColor: option.color } }), reason });
    if (!team) await saveRole(option.name, role.id);
    return role;
  });

/** Found under either of its names, or made if the server never had either. One that staff deleted stays gone. */
export async function makeForumRole(g: Guild) {
  const role = forumRole(g);
  if (role || isLeftOut(FORUM_ROLES[0]) || (wasDeleted(g, FORUM_ROLES[0]) && !getSettings().making)) return role;
  return roleFor(g, { name: FORUM_ROLES[0] }, "For everyone who has used /link");
}

/** Discord colors a name by the highest role that has one, so these go straight under Skeets, above the teams. */
async function raiseColors(g: Guild) {
  const top = g.members.me!.roles.highest;
  const under = [...g.roles.cache.values()].filter((r) => r.id !== g.id && r.comparePositionTo(top) < 0).sort((a, b) => a.comparePositionTo(b));
  const colors = new Set(COLORS.map((c) => roleOf(g, c.name)?.id));
  const order = [...under.filter((r) => !colors.has(r.id)), ...under.filter((r) => colors.has(r.id))];
  if (order.every((r, i) => r === under[i])) return;
  await g.roles.setPositions(order.map((r, i) => ({ role: r.id, position: i + 1 }))).catch((error) => console.error("Skeets could not move the color roles:", error.message));
}

export async function chooseRoles(member: GuildMember, key: MenuKey, chosen: Set<string>): Promise<string> {
  const g = guild()!;
  if (!g.members.me!.permissions.has("ManageRoles")) throw new ApiError(403, "I am not allowed to hand out roles yet. An admin can give the Skeets role the Manage Roles permission.");
  const options = await optionsOf(g, key);
  const want: Role[] = [];
  for (const o of options) if (chosen.has(o.name)) want.push(o.role ?? (await roleFor(g, o)));
  if (key === "color" && want.length) await inTurn(() => raiseColors(g));
  // A team that came with a character is not theirs to lose here. It goes when the character leaves the team.
  const earned = key === "team" ? (await earnedTeams(member.id))?.teams : undefined;
  const others = options.flatMap((o) => (o.role && !chosen.has(o.name) && member.roles.cache.has(o.role.id) ? [{ role: o.role, stays: Boolean(earned?.has(o.name)) }] : []));
  const copies = options.flatMap((o) => (o.copy && member.roles.cache.has(o.copy.id) ? [o.copy] : []));
  const add = want.filter((r) => !member.roles.cache.has(r.id));
  const remove = [...others.filter((o) => !o.stays).map((o) => o.role), ...copies];
  // Both at once: a second request would work from the list as it was before the first.
  if (add.length || remove.length) await member.roles.set([...member.roles.cache.values()].filter((r) => r.id !== g.id && !remove.includes(r)).concat(add), "Chosen with /roles");

  const names = want.map((r) => `**${plain(r.name)}**`).join(", ");
  const kept = others.filter((o) => o.stays).map((o) => `**${plain(o.role.name)}**`);
  if (kept.length > 0) return `Done. ${names ? `You have ${names}, and you keep` : "You keep"} ${kept.join(", ")}, because a character of yours is on ${kept.length > 1 ? "those teams" : "that team"}.`;
  if (key !== "color" || !want[0]) return names ? `Done. You have ${names}.` : "Done. You have none of these now.";
  const mine = want[0];
  const over = [...member.roles.cache.values()].filter((r) => r.id !== mine.id && !remove.includes(r) && r.colors.primaryColor && r.comparePositionTo(mine) > 0).sort((a, b) => b.comparePositionTo(a))[0];
  return `Done. You have ${names}.${over ? ` Your ${plain(over.name)} role is higher in the server’s list, so its color still shows.` : ""}`;
}
