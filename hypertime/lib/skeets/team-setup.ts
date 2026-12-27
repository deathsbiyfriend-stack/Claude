import { ChannelFlags, ChannelType, DiscordAPIError, OverwriteType, PermissionFlagsBits as P, PermissionsBitField, type CategoryChannel, type Guild, type GuildBasedChannel, type GuildChannel, type Role } from "discord.js";
import { FACTIONS } from "../factions";
import { plainName } from "./names";
import { plain } from "./text";

/**
 * Gives every team its role and its channel. Whatever the server already has is found and used as it is,
 * and only what is missing gets made. Nothing here ever deletes, renames, recolors or moves anything.
 */

export type Team = { slug: string; name: string; color: string; motto: string };
export type Kind = "ROLE" | "CHANNEL" | "CATEGORY" | "MESSAGE";
/** Which thing on Discord is which, kept in the database so that staff can rename any of them. */
export type Memory = { ids: Map<string, string>; keep: (key: string, kind: Kind, id: string) => Promise<unknown> };
export type Item = { key: string; id: string; name: string };
export type SetupReport = {
  error?: "MISSING_PERMISSIONS";
  /** The permissions Skeets still needs. */
  required?: string[];
  created: Item[];
  adopted: Item[];
  ok: Item[];
  /** Deleted since it was made. Left alone unless somebody asks for it back. */
  gone: Item[];
  /** Not made yet, because one of the `hidden` channels might already be it. */
  waiting: Item[];
  hidden: string[];
  /** Something for staff to put right. */
  warnings: string[];
  /** Something that was left the way it was. */
  notes: string[];
};
/** The message people choose their team from. */
export type Picker = {
  /** Where the role menus are already, if they are anywhere. */
  home: string | null;
  names: readonly string[];
  standing: (channelId: string, messageId: string) => Promise<boolean>;
  post: (channelId: string) => Promise<string>;
};
export type SetupOptions = {
  /** Say what would happen, and change nothing. */
  dryRun?: boolean;
  /** Use exactly these, whatever they are called. */
  adopt?: { key: string; id: string }[];
  /** Put the team channels in alphabetical order. */
  reorder?: boolean;
  /** Bring back what somebody has deleted. */
  remake?: boolean;
  /** Private channels that staff have said belong to no team. */
  known?: readonly string[];
};

export const KEYS = { category: "cat:factions", picker: "channel:role_picker", message: "message:role_picker", role: (slug: string) => `role:faction:${slug}`, channel: (slug: string) => `channel:faction:${slug}` };
export const PICKER_ROOM = "role-picker";
const CATEGORY = "FACTIONS";
const CATEGORY_NAMES = ["factions", "teams", "factionchannels", "teamchannels", "factionrooms", "teamrooms", "teamsfactions", "factionsteams"];

// ---- Recognising things

const squash = (name: string) => plainName(name).replace(/-/g, "");
/** The same, without the words people put around a name: "the-justice-league-hq". */
const loose = (name: string) =>
  plainName(name)
    .replace(/^\d+-/, "")
    .replace(/^(the|team)-/, "")
    .replace(/-(chat|hq|base|lounge|talk|room|team|members?)$/, "")
    .replace(/-/g, "");

const starter = (team: Pick<Team, "slug">) => FACTIONS.find((f) => f.slug === team.slug);
export const roomName = (team: Pick<Team, "slug">) => starter(team)?.room ?? team.slug;
const namesOf = (team: Pick<Team, "slug" | "name">) => [...new Set([roomName(team), team.name, team.slug, ...(starter(team)?.also ?? [])].map(squash))];

/** The role or channel that is this team's, going by its name. The team's proper name beats an older one. */
export function named<T extends { id: string; name: string }>(things: Iterable<T>, team: Pick<Team, "slug" | "name">, taken?: ReadonlySet<string>): T | undefined {
  const free = [...things].filter((t) => !taken?.has(t.id));
  for (const read of [squash, loose]) for (const name of namesOf(team)) for (const t of free) if (read(t.name) === name) return t;
}

const ROOMS: ChannelType[] = [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum, ChannelType.GuildMedia];
/** Discord blanks out the name of a channel Skeets may not see, so he cannot tell what it is. */
const isHidden = (c: GuildBasedChannel) => c.flags.has(ChannelFlags.ChannelObfuscated) && !(c as GuildChannel).viewable;
/** Rooms Skeets knows are there but cannot read the name of, apart from the ones already accounted for. */
export const hiddenRooms = (g: Guild, known: Iterable<string>) => {
  const sorted = new Set(known);
  return [...g.channels.cache.values()].filter((c) => ROOMS.includes(c.type) && isHidden(c) && !sorted.has(c.id)).map((c) => c.id);
};

/** A role Discord controls, or that holds everyone, can never be a team's. */
export const teamRole = (g: Guild, team: Pick<Team, "slug" | "name">, ids: ReadonlyMap<string, string>, taken?: ReadonlySet<string>): Role | undefined =>
  g.roles.cache.get(ids.get(KEYS.role(team.slug)) ?? "") ?? named([...g.roles.cache.values()].filter((r) => r.id !== g.id && !r.managed), team, taken);

// ---- Who may do what

type Rule = { id: string; type: OverwriteType; allow: bigint; deny: bigint };
const NONE = BigInt(0);
const SEE = P.ViewChannel | P.ReadMessageHistory;
const THREADS = P.CreatePublicThreads | P.CreatePrivateThreads | P.SendMessagesInThreads;
const WRITE = P.SendMessages | P.SendMessagesInThreads | P.CreatePublicThreads | P.AddReactions;

/** Lays rules over the ones a category passes on. Whoever a category shuts out stays shut out. */
function layer(base: Rule[], rules: Rule[], mine: bigint): Rule[] {
  const all = new Map(base.map((r) => [r.id, r]));
  for (const r of rules) {
    const was = all.get(r.id);
    all.set(r.id, { ...r, allow: ((was?.allow ?? NONE) & ~r.deny) | r.allow, deny: ((was?.deny ?? NONE) & ~r.allow) | r.deny });
  }
  // Discord refuses a rule about a permission that Skeets does not have himself.
  return [...all.values()].map((r) => ({ ...r, allow: r.allow & mine, deny: r.deny & mine }));
}

function rulesFor(g: Guild, category: CategoryChannel | undefined, writers: string[], extra = NONE) {
  const me = g.members.me!;
  const mine = me.permissions.has(P.Administrator) ? PermissionsBitField.All : me.permissions.bitfield & ~P.ManageRoles;
  const base = [...(category?.permissionOverwrites.cache.values() ?? [])].map((o) => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield }));
  const role = (id: string, allow: bigint, deny = NONE): Rule => ({ id, type: OverwriteType.Role, allow, deny });
  // Skeets is named as well, so making the channel private later does not hide it from him.
  return layer(base, [role(g.id, NONE, P.SendMessages | THREADS), ...writers.map((id) => role(id, SEE | WRITE)), { id: me.id, type: OverwriteType.Member, allow: SEE | P.SendMessages | P.EmbedLinks | extra, deny: NONE }], mine);
}

const REQUIRED = [["Manage Channels", P.ManageChannels], ["Manage Roles", P.ManageRoles]] as const;
/** For a room of its own: nobody sees it but these roles, whatever the category around it says. */
export const privateRules = (g: Guild, readers: string[]) => rulesFor(g, undefined, readers).map((r) => (r.id === g.id ? { ...r, deny: r.deny | P.ViewChannel } : r));
export const lacking = (g: Guild) => REQUIRED.filter(([, p]) => !g.members.me!.permissions.has(p)).map(([name]) => name);

// ---- Doing it

export async function ensureFactionSetup(g: Guild, teams: Team[], memory: Memory, picker: Picker, opts: SetupOptions = {}): Promise<SetupReport> {
  const { dryRun = false, remake = true, known = [] } = opts;
  const report: SetupReport = { created: [], adopted: [], ok: [], gone: [], waiting: [], hidden: [], warnings: [], notes: [] };
  const required = lacking(g);
  if (required.length > 0) return { ...report, error: "MISSING_PERMISSIONS", required };

  const ids = new Map(memory.ids);
  const keep = async (key: string, kind: Kind, id: string) => {
    ids.set(key, id);
    if (!dryRun) await memory.keep(key, kind, id);
  };
  const kindOf = (key: string): Kind => (key.startsWith("role:") ? "ROLE" : key.startsWith("cat:") ? "CATEGORY" : "CHANNEL");
  for (const { key, id } of opts.adopt ?? []) await keep(key, kindOf(key), id);

  const chosen = new Set((opts.adopt ?? []).map((a) => a.key));
  const taken = () => new Set(ids.values());
  const channels = () => [...g.channels.cache.values()].filter((c) => !isHidden(c));
  const rooms = () => channels().filter((c) => ROOMS.includes(c.type));
  report.hidden = hiddenRooms(g, [...known, ...ids.values()]);

  /** Runs one request. What Discord refuses is told to staff, and the rest carries on. */
  const attempt = async <T,>(what: string, work: () => Promise<T>): Promise<T | undefined> => {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof DiscordAPIError)) throw error;
      report.warnings.push(`I could not ${what}. Discord said: ${plain(error.message)}.`);
    }
  };
  const make = async <T extends { id: string }>(key: string, name: string, what: string, work: () => Promise<T>) => {
    if (dryRun) return void report.created.push({ key, name, id: "" });
    const thing = await attempt(what, work);
    if (!thing) return;
    // Written down straight away, so that a restart halfway carries on from here.
    await keep(key, kindOf(key), thing.id);
    report.created.push({ key, name, id: thing.id });
    return thing;
  };

  // Roles
  const roles = new Map<string, Role>();
  const fresh = new Set<string>();
  const recolored: string[] = [];
  for (const team of teams) {
    const key = KEYS.role(team.slug);
    const color = Number.parseInt(team.color.slice(1), 16);
    const saved = g.roles.cache.get(ids.get(key) ?? "");
    let role = saved ?? teamRole(g, team, ids, taken());
    if (role) {
      report[saved && !chosen.has(key) ? "ok" : "adopted"].push({ key, name: role.name, id: role.id });
      if (!saved) await keep(key, "ROLE", role.id);
      if ((!saved || chosen.has(key)) && role.colors.primaryColor !== color) recolored.push(plain(role.name));
    } else if (ids.has(key) && !remake) {
      report.gone.push({ key, name: team.name, id: "" });
    } else role = await make(key, team.name, `make the ${plain(team.name)} role`, () => g.roles.create({ name: team.name, permissions: [], mentionable: true, hoist: false, colors: { primaryColor: color }, reason: "One role for each team on the forum" }));
    if (!role) continue;
    roles.set(team.slug, role);
    if (!saved || chosen.has(key)) fresh.add(team.slug);
  }
  if (recolored.length > 0) report.notes.push(`Kept the color it already had: ${recolored.join(", ")}.`);

  // Channels that exist already
  const missing: Team[] = [];
  const quiet: string[] = [];
  for (const team of teams) {
    const key = KEYS.channel(team.slug);
    const saved = g.channels.cache.get(ids.get(key) ?? "");
    const room = saved ?? named(rooms(), team, taken());
    if (!room) {
      const item = { key, name: roomName(team), id: "" };
      if (ids.has(key) && !remake) report.gone.push(item);
      else if (report.hidden.length > 0) report.waiting.push(item);
      else missing.push(team);
      continue;
    }
    const name = isHidden(room) ? roomName(team) : room.name;
    const isNew = !saved || chosen.has(key);
    const role = roles.get(team.slug);
    let open = true;
    // A role that was only just connected may not be able to use the channel yet. Everything else about it stays as it is.
    if (role && (isNew || fresh.has(team.slug)) && !isHidden(room) && "permissionOverwrites" in room && !room.permissionsFor(role).has(P.ViewChannel | P.SendMessages)) {
      const { allow } = rulesFor(g, undefined, [role.id]).find((r) => r.id === role.id)!;
      const grant = Object.fromEntries(new PermissionsBitField(allow).toArray().map((p) => [p, true]));
      if (!dryRun) open = Boolean(await attempt(`let the ${plain(role.name)} role into <#${room.id}>. Add me to that channel and turn on View Channel`, () => room.permissionOverwrites.edit(role, grant, { reason: "This channel belongs to that team" })));
      if (open) report.notes.push(`${dryRun ? "Would let" : "Let"} the ${plain(role.name)} role into <#${room.id}>.`);
    }
    if (isHidden(room) && isNew) report.warnings.push(`I cannot see into <#${room.id}>, so please check that the ${plain(role?.name ?? team.name)} role can use it.`);
    report[isNew ? "adopted" : "ok"].push({ key, name, id: room.id });
    // Not written down until the role can use it, so that the next try does that too.
    if (!saved && open) await keep(key, "CHANNEL", room.id);
    else if (!saved) ids.set(key, room.id);
    if (isNew && !isHidden(room) && !room.permissionsFor(g.roles.everyone).has(P.ViewChannel)) quiet.push(`<#${room.id}>`);
  }
  if (quiet.length > 0) report.notes.push(`Stayed private, as before: ${quiet.join(", ")}.`);

  // Where new ones go: a category for teams if there is one, or one that is mostly team channels.
  const theirs = () => new Set(teams.map((t) => ids.get(KEYS.channel(t.slug))));
  const homes = channels().filter((c): c is CategoryChannel => c.type === ChannelType.GuildCategory);
  const mostlyTeams = (c: CategoryChannel) => {
    const inside = [...g.channels.cache.values()].filter((x) => x.parentId === c.id);
    return inside.length > 1 && inside.filter((x) => theirs().has(x.id)).length * 3 >= inside.length * 2;
  };
  let category = homes.find((c) => c.id === ids.get(KEYS.category));
  const hadCategory = Boolean(category) && !chosen.has(KEYS.category);
  category ??= CATEGORY_NAMES.map((n) => homes.find((c) => squash(c.name) === n)).find(Boolean) ?? homes.find(mostlyTeams);
  if (category) {
    report[hadCategory ? "ok" : "adopted"].push({ key: KEYS.category, name: category.name, id: category.id });
    if (!hadCategory) await keep(KEYS.category, "CATEGORY", category.id);
  } else if (missing.length > 0) category = await make(KEYS.category, CATEGORY, "make a category for the teams", () => g.channels.create({ name: CATEGORY, type: ChannelType.GuildCategory, reason: "Somewhere for the team channels" }));

  // The place to choose a team. Role menus that are already up are the picker.
  const home = g.channels.cache.get(picker.home ?? "");
  const savedSpot = g.channels.cache.get(ids.get(KEYS.picker) ?? "");
  let spot = home ?? savedSpot ?? picker.names.map((n) => rooms().find((c) => plainName(c.name) === n)).find(Boolean);
  if (spot) {
    const isNew = spot.id !== savedSpot?.id;
    report[isNew ? "adopted" : "ok"].push({ key: KEYS.picker, name: spot.name, id: spot.id });
    if (isNew) await keep(KEYS.picker, "CHANNEL", spot.id);
  } else if (ids.has(KEYS.picker) && !remake) report.gone.push({ key: KEYS.picker, name: PICKER_ROOM, id: "" });
  else if (report.hidden.length > 0) report.waiting.push({ key: KEYS.picker, name: PICKER_ROOM, id: "" });
  else spot = await make(KEYS.picker, PICKER_ROOM, `make #${PICKER_ROOM}`, () => g.channels.create({ name: PICKER_ROOM, type: ChannelType.GuildText, topic: "Choose the team your characters stand with.", parent: category?.id, permissionOverwrites: rulesFor(g, category, [], P.PinMessages), reason: "Somewhere to choose a team" }));

  // Channels that are missing
  const staff = g.roles.cache.find((r) => !r.managed && plainName(r.name) === "moderator");
  for (const t of missing) {
    const role = roles.get(t.slug);
    // Without its role nobody could write in it. The next try makes both.
    if (!role && !dryRun) continue;
    const name = roomName(t);
    await make(KEYS.channel(t.slug), name, `make #${name}`, () => g.channels.create({ name, type: ChannelType.GuildText, topic: t.motto, parent: category?.id, permissionOverwrites: rulesFor(g, category, [role!.id, ...(staff ? [staff.id] : [])]), reason: `The ${t.name} channel` }));
  }

  if (spot && !home) {
    const place = spot;
    const old = ids.get(KEYS.message);
    if (old && (await picker.standing(place.id, old))) report.ok.push({ key: KEYS.message, name: "the team picker", id: old });
    else if (old && !remake) report.gone.push({ key: KEYS.message, name: "the team picker", id: "" });
    else if (dryRun) report.created.push({ key: KEYS.message, name: "the team picker", id: "" });
    else {
      const id = await attempt(`post the team picker in <#${place.id}>`, () => picker.post(place.id));
      if (id) {
        await keep(KEYS.message, "MESSAGE", id);
        report.created.push({ key: KEYS.message, name: "the team picker", id });
      }
    }
  } else if (!spot && dryRun && report.created.some((c) => c.key === KEYS.picker)) report.created.push({ key: KEYS.message, name: "the team picker", id: "" });

  if (opts.reorder && category && !dryRun) await attempt("put the team channels in order", () => sortRooms(g, category, theirs()));
  return report;
}

/** Alphabetical, after whatever else is in the category. */
async function sortRooms(g: Guild, category: CategoryChannel, theirs: ReadonlySet<string | undefined>) {
  const inside = [...category.children.cache.values()].filter((c) => ROOMS.includes(c.type)).sort((a, b) => a.rawPosition - b.rawPosition);
  const wanted = [...inside.filter((c) => !theirs.has(c.id)), ...inside.filter((c) => theirs.has(c.id)).sort((a, b) => plainName(a.name).localeCompare(plainName(b.name)))];
  if (wanted.every((c, i) => c === inside[i])) return;
  const first = Math.min(...inside.map((c) => c.rawPosition));
  await g.channels.setPositions(wanted.map((c, i) => ({ channel: c.id, position: first + i })));
}
