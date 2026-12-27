import { ChannelType, Client, DiscordAPIError, Guild, PermissionFlagsBits as P, type GuildTextBasedChannel } from "discord.js";
import { describe, expect, it } from "vitest";
import { FACTIONS } from "../factions";
import { ensureFactionSetup, KEYS, named, roomName, type Kind, type SetupOptions, type Team } from "./team-setup";

/** The real discord.js, talking to a server that lives in this file and refuses what Discord would refuse. */

const TEAMS: Team[] = FACTIONS.map(({ slug, name, color, motto }) => ({ slug, name, color, motto })).sort((a, b) => a.name.localeCompare(b.name));
const GUILD = "1200000000000000001", BOT = "1200000000000000002", BOTROLE = "1200000000000000003";
const HIDDEN = 1 << 17;
const sum = (...bits: bigint[]) => String(bits.reduce((a, b) => a | b, BigInt(0)));
const EVERYONE = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AddReactions, P.SendMessagesInThreads, P.CreatePublicThreads, P.EmbedLinks];
const SKEETS = [...EVERYONE, P.ManageChannels, P.ManageRoles, P.ManageThreads, P.PinMessages];
const SECRET = [{ id: GUILD, type: 0, allow: "0", deny: sum(P.ViewChannel) }];

type Raw = { id: string; name: string; type?: number; parent_id?: string | null; permission_overwrites?: { id: string; type: number; allow: string; deny: string }[]; [key: string]: unknown };

function server(o: { roles?: Partial<Raw>[]; channels?: Partial<Raw>[]; powers?: bigint[]; refuse?: (method: string, path: string, body: Raw) => string | undefined } = {}) {
  let last = 1300000000000000000;
  const id = () => String((last += 4096));
  const role = (r: Partial<Raw>) => ({ id: id(), name: "", permissions: "0", position: 1, color: 0, colors: { primary_color: 0, secondary_color: null, tertiary_color: null }, hoist: false, managed: false, mentionable: false, flags: 0, ...r }) as Raw;
  const channel = (c: Partial<Raw>) => ({ id: id(), guild_id: GUILD, type: 0, name: "", position: 0, permission_overwrites: [], parent_id: null, topic: null, nsfw: false, flags: 0, ...c }) as Raw;
  const calls: { method: string; path: string; body: Raw }[] = [];
  const roles = [role({ id: GUILD, name: "@everyone", permissions: sum(...EVERYONE), position: 0 }), role({ id: BOTROLE, name: "Skeets", permissions: sum(...(o.powers ?? SKEETS)), position: 90, managed: true, tags: { bot_id: BOT } }), ...(o.roles ?? []).map(role)];
  const channels = (o.channels ?? []).map(channel);

  const client = new Client({ intents: [] });
  const answer = (method: string) => async (path: string, { body: sent }: { body?: Raw } = {}) => {
    // Sent as text, the way it really travels.
    const body = sent && (JSON.parse(JSON.stringify(sent, (_, v) => (typeof v === "bigint" ? String(v) : v))) as Raw);
    calls.push({ method, path, body: body! });
    // Real requests take a moment, which is when two at once would trip over each other.
    await new Promise((done) => setTimeout(done, 1));
    const no = o.refuse?.(method, path, body!);
    if (no) throw new DiscordAPIError({ code: 50013, message: no }, 50013, 403, method, path, {});
    if (method === "POST" && path.endsWith("/roles")) return role({ ...body, permissions: "0" });
    if (method === "POST" && path.endsWith("/channels")) {
      for (const rule of body!.permission_overwrites ?? []) if ((BigInt(rule.allow) | BigInt(rule.deny)) & ~BigInt(sum(...(o.powers ?? SKEETS)))) throw new DiscordAPIError({ code: 50013, message: "Missing Permissions" }, 50013, 403, method, path, {});
      return channel(body!);
    }
    if (method === "PUT") {
      const [, room, who] = path.match(/channels\/(\d+)\/permissions\/(\d+)/)!;
      const c = guild.channels.cache.get(room) as GuildTextBasedChannel & { permissionOverwrites: { _add: (r: unknown) => void } };
      c.permissionOverwrites._add({ id: who, ...body });
      return;
    }
    if (method === "PATCH") return;
    throw new Error(`Nobody expected ${method} ${path}`);
  };
  Object.assign(client, { rest: { get: answer("GET"), post: answer("POST"), put: answer("PUT"), patch: answer("PATCH"), delete: answer("DELETE") }, user: { id: BOT } });
  const guild = Reflect.construct(Guild, [client, { id: GUILD, name: "Hypertime", owner_id: "1", roles, channels, emojis: [], stickers: [], features: [], members: [{ user: { id: BOT, username: "Skeets", discriminator: "0" }, roles: [BOTROLE], joined_at: new Date().toISOString() }], threads: [], presences: [], voice_states: [], stage_instances: [], guild_scheduled_events: [], soundboard_sounds: [] }]) as Guild;
  client.guilds.cache.set(GUILD, guild);

  const saved = new Map<string, { kind: Kind; id: string }>();
  const posts = new Set<string>();
  let line: Promise<unknown> = Promise.resolve();
  const run = (opts: SetupOptions = {}, teams = TEAMS, home: string | null = null) => {
    const work = () =>
      ensureFactionSetup(
        guild, teams,
        { ids: new Map([...saved].map(([k, v]) => [k, v.id])), keep: async (key, kind, value) => void saved.set(key, { kind, id: value }) },
        { home, names: ["pick-your-roles", "roles"], standing: async (_, m) => posts.has(m), post: async () => { const m = id(); posts.add(m); return m; } },
        opts,
      );
    const mine = line.then(work, work);
    line = mine;
    return mine;
  };
  const room = (name: string) => [...guild.channels.cache.values()].find((c) => c.name === name) as GuildTextBasedChannel & { parentId: string | null };
  const theRole = (name: string) => guild.roles.cache.find((r) => r.name === name)!;
  const writes = () => calls.filter((c) => c.method !== "GET");
  return { guild, calls, saved, posts, run, room, role: theRole, writes, clear: () => void (calls.length = 0) };
}
const keys = (items: { key: string }[]) => items.map((i) => i.key).sort();

describe("a server with nothing in it", () => {
  it("gets a category, eighteen roles, nineteen channels and one picker, all written down", async () => {
    const s = server();
    const r = await s.run();
    expect(r.warnings).toEqual([]);
    expect(r.created).toHaveLength(1 + 18 + 19 + 1);
    expect(s.saved.size).toBe(39);
    expect(s.writes().filter((c) => c.path.endsWith("/roles"))).toHaveLength(18);
    expect(s.writes().filter((c) => c.path.endsWith("/channels"))).toHaveLength(20);
    const home = s.room("FACTIONS");
    expect([...s.guild.channels.cache.values()].filter((c) => c.parentId === home.id)).toHaveLength(19);
    for (const f of FACTIONS) {
      expect(s.role(f.name).colors.primaryColor, f.name).toBe(parseInt(f.color.slice(1), 16));
      expect(s.role(f.name).permissions.bitfield).toBe(BigInt(0));
    }
  });

  it("lets everybody read a team's channel and only the team write in it", async () => {
    const s = server({ roles: [{ name: "Moderator" }] });
    await s.run();
    const room = s.room("hive");
    const [team, other, all, staff] = [s.role("H.I.V.E."), s.role("Cadmus"), s.guild.roles.everyone, s.role("Moderator")].map((r) => room.permissionsFor(r));
    for (const who of [team, other, all, staff]) expect(who.has([P.ViewChannel, P.ReadMessageHistory])).toBe(true);
    for (const who of [team, staff]) expect(who.has([P.SendMessages, P.AddReactions, P.SendMessagesInThreads])).toBe(true);
    for (const who of [other, all]) expect(who.any([P.SendMessages, P.SendMessagesInThreads, P.CreatePublicThreads])).toBe(false);
    const picker = s.room("role-picker").permissionsFor(s.guild.roles.everyone);
    expect([picker.has(P.ViewChannel), picker.has(P.SendMessages)]).toEqual([true, false]);
    expect(s.room("role-picker").permissionsFor(s.guild.members.me!).has([P.SendMessages, P.ViewChannel])).toBe(true);
  });

  it("changes nothing the second time", async () => {
    const s = server();
    await s.run();
    s.clear();
    const r = await s.run();
    expect([r.created, r.adopted, r.gone, r.waiting, r.warnings, r.notes]).toEqual([[], [], [], [], [], []]);
    expect(r.ok).toHaveLength(39);
    expect(s.writes()).toEqual([]);
  });

  it("makes one of everything when it is asked twice at once", async () => {
    const s = server();
    const [a, b] = await Promise.all([s.run(), s.run()]);
    expect([a.created.length, b.created.length, b.ok.length]).toEqual([39, 0, 39]);
    expect(s.guild.channels.cache.size).toBe(20);
  });

  it("only says what it would do on a dry run", async () => {
    const s = server();
    const r = await s.run({ dryRun: true });
    expect(r.created).toHaveLength(39);
    expect([s.writes().length, s.saved.size, s.posts.size]).toEqual([0, 0, 0]);
  });

  it("does nothing at all without permission", async () => {
    for (const [powers, need] of [[EVERYONE, ["Manage Channels", "Manage Roles"]], [[...EVERYONE, P.ManageRoles], ["Manage Channels"]], [[...EVERYONE, P.ManageChannels], ["Manage Roles"]]] as const) {
      const s = server({ powers: [...powers] });
      const r = await s.run();
      expect([r.error, r.required, s.writes().length, s.saved.size]).toEqual(["MISSING_PERMISSIONS", need, 0, 0]);
    }
  });
});

describe("what a server already has", () => {
  it("is recognised under emoji, dividers, other lettering and older names", () => {
    const found = (names: string[], slug: string) => named(names.map((name, i) => ({ id: String(i), name })), TEAMS.find((t) => t.slug === slug)!)?.name;
    expect(found(["general", "💯┃young-justice"], "young-justice")).toBe("💯┃young-justice");
    expect(found(["🦸・𝗷𝘂𝘀𝘁𝗶𝗰𝗲-𝗹𝗲𝗮𝗴𝘂𝗲"], "justice-league")).toBe("🦸・𝗷𝘂𝘀𝘁𝗶𝗰𝗲-𝗹𝗲𝗮𝗴𝘂𝗲");
    expect(found(["💚┃green-lanterns"], "lantern-corps")).toBe("💚┃green-lanterns");
    expect(found(["Green Lantern Corps"], "lantern-corps")).toBe("Green Lantern Corps");
    expect(found(["🔺┃titans", "teen-titans"], "titans")).toBe("teen-titans");
    expect(found(["🔺┃titans"], "titans")).toBe("🔺┃titans");
    expect(found(["legion-of-super-heroes"], "legion-of-superheroes")).toBe("legion-of-super-heroes");
    expect(found(["1️⃣┃the-birds-of-prey-hq"], "birds-of-prey")).toBe("1️⃣┃the-birds-of-prey-hq");
    expect(found(["𝐇.𝐈.𝐕.𝐄."], "hive")).toBe("𝐇.𝐈.𝐕.𝐄.");
    // One team's channel is never taken for another's.
    expect(found(["justice-league-dark", "justice-league-international", "young-justice"], "justice-league")).toBeUndefined();
    expect(found(["legion-of-doom"], "legion-of-superheroes")).toBeUndefined();
    expect(found(["suicide-squad-memes", "titans-tower-story"], "suicide-squad")).toBeUndefined();
  });

  it("an existing channel gets its missing role, and nothing else about it changes", async () => {
    const s = server({ channels: [{ name: "💯┃young-justice", topic: "Ours", permission_overwrites: SECRET }] });
    const r = await s.run();
    const room = s.room("💯┃young-justice");
    expect(s.guild.channels.cache.filter((c) => c.name.includes("young-justice")).size).toBe(1);
    expect(keys(r.adopted)).toContain(KEYS.channel("young-justice"));
    expect(keys(r.created)).toContain(KEYS.role("young-justice"));
    expect(room.permissionsFor(s.role("Young Justice")).has([P.ViewChannel, P.SendMessages])).toBe(true);
    expect(room.permissionsFor(s.guild.roles.everyone).has(P.ViewChannel)).toBe(false);
    expect(s.writes().filter((c) => c.path.includes(room.id))).toHaveLength(1);
    expect(r.notes.join()).toContain(`Stayed private, as before: <#${room.id}>`);
    s.clear();
    await s.run();
    expect(s.writes()).toEqual([]);
  });

  it("a channel its team can already use is not touched", async () => {
    const jl = { id: "1250000000000000001", name: "Justice League", colors: { primary_color: 0xff0000, secondary_color: null, tertiary_color: null } };
    const rules = [...SECRET, { id: jl.id, type: 0, allow: sum(P.ViewChannel, P.SendMessages), deny: "0" }];
    const s = server({ roles: [jl], channels: [{ name: "justice-league", permission_overwrites: rules }, { name: "cadmus" }] });
    const r = await s.run();
    expect(s.writes().filter((c) => c.path.includes("/permissions/") || c.method === "PATCH")).toEqual([]);
    expect(s.role("Justice League").colors.primaryColor).toBe(0xff0000);
    expect(r.notes.join()).toMatch(/Kept the color it already had: Justice League/);
    expect(keys(r.adopted)).toEqual(expect.arrayContaining([KEYS.role("justice-league"), KEYS.channel("justice-league"), KEYS.channel("cadmus")]));
  });

  it("is still known after somebody renames it", async () => {
    const s = server();
    await s.run();
    const [room, role] = [s.room("cadmus"), s.role("Cadmus")];
    room.name = "🧬┃the-lab";
    role.name = "Lab rats";
    s.clear();
    const r = await s.run();
    expect([r.created, s.writes()]).toEqual([[], []]);
    expect(r.ok.find((i) => i.key === KEYS.channel("cadmus"))?.id).toBe(room.id);
  });

  it("comes back when it is asked for, and stays deleted when Skeets merely restarts", async () => {
    const s = server();
    await s.run();
    const [room, role] = [s.room("cadmus"), s.role("Cadmus")];
    s.guild.channels.cache.delete(room.id);
    s.guild.roles.cache.delete(role.id);
    s.clear();
    const quiet = await s.run({ remake: false });
    expect([keys(quiet.gone), quiet.created, s.writes()]).toEqual([[KEYS.channel("cadmus"), KEYS.role("cadmus")], [], []]);
    const asked = await s.run();
    expect(keys(asked.created)).toEqual([KEYS.channel("cadmus"), KEYS.role("cadmus")]);
    expect(s.room("cadmus").permissionsFor(s.role("Cadmus")).has(P.SendMessages)).toBe(true);
  });

  it("a role that had to be made again gets back into its channel", async () => {
    const s = server();
    await s.run();
    s.guild.roles.cache.delete(s.role("Cadmus").id);
    const r = await s.run();
    expect(keys(r.created)).toEqual([KEYS.role("cadmus")]);
    expect(s.room("cadmus").permissionsFor(s.role("Cadmus")).has(P.SendMessages)).toBe(true);
  });

  it("a deleted category is made again only when a channel needs one, and nobody is moved", async () => {
    const s = server();
    await s.run();
    const old = s.room("FACTIONS").id;
    s.guild.channels.cache.delete(old);
    const before = [...s.guild.channels.cache.values()].map((c) => [c.name, c.parentId]);
    s.clear();
    expect((await s.run()).created).toEqual([]);
    expect([...s.guild.channels.cache.values()].map((c) => [c.name, c.parentId])).toEqual(before);
    s.guild.channels.cache.delete(s.room("cadmus").id);
    expect(keys((await s.run()).created)).toEqual([KEYS.category, KEYS.channel("cadmus")]);
  });

  it("keeps the order it is in unless it is asked to sort", async () => {
    const cat = { id: "1260000000000000001", name: "── TEAMS ──", type: ChannelType.GuildCategory };
    const mixed = [...FACTIONS].reverse().map((f, i) => ({ name: `⭐┃${roomName(f)}`, parent_id: cat.id, position: i }));
    const s = server({ channels: [cat, ...mixed] });
    const r = await s.run();
    expect(keys(r.adopted)).toEqual(expect.arrayContaining([KEYS.category, ...FACTIONS.map((f) => KEYS.channel(f.slug))]));
    expect(s.writes().filter((c) => c.method === "PATCH")).toEqual([]);
    s.clear();
    await s.run({ reorder: true });
    const [moved] = s.writes().filter((c) => c.method === "PATCH");
    const order = (moved.body as unknown as { id: string; position: number }[]).sort((a, b) => a.position - b.position).map((m) => s.guild.channels.cache.get(m.id)!.name).filter((n) => n.includes("┃"));
    expect(order).toEqual([...order].sort());
    expect(order).toHaveLength(18);
  });

  it("new channels join a category that is mostly teams, and keep out whoever it keeps out", async () => {
    const cat = { id: "1260000000000000001", name: "headquarters", type: ChannelType.GuildCategory, permission_overwrites: SECRET };
    const s = server({ channels: [cat, { name: "titans", parent_id: cat.id }, { name: "justice-league", parent_id: cat.id }, { name: "legion-of-doom", parent_id: cat.id }] });
    await s.run();
    expect(s.room("FACTIONS")).toBeUndefined();
    expect(s.room("cadmus").parentId).toBe(cat.id);
    expect(s.room("cadmus").permissionsFor(s.guild.roles.everyone).has(P.ViewChannel)).toBe(false);
    expect(s.room("cadmus").permissionsFor(s.role("Cadmus")).has([P.ViewChannel, P.SendMessages])).toBe(true);
  });

  it("a place where the role menus already are is the picker", async () => {
    const s = server({ channels: [{ id: "1260000000000000009", name: "🏷️┃pick-your-roles" }] });
    const r = await s.run({}, TEAMS, "1260000000000000009");
    expect(s.room("role-picker")).toBeUndefined();
    expect(s.posts.size).toBe(0);
    expect(keys(r.adopted)).toContain(KEYS.picker);
  });

  it("staff can point at any role and channel", async () => {
    const s = server({ roles: [{ id: "1250000000000000007", name: "Bat Brats" }], channels: [{ id: "1260000000000000007", name: "the-cave", permission_overwrites: SECRET }] });
    const r = await s.run({ adopt: [{ key: KEYS.role("young-justice"), id: "1250000000000000007" }, { key: KEYS.channel("young-justice"), id: "1260000000000000007" }] });
    expect(keys(r.adopted)).toEqual([KEYS.channel("young-justice"), KEYS.role("young-justice")]);
    expect([s.role("Young Justice"), s.room("young-justice")]).toEqual([undefined, undefined]);
    expect(s.room("the-cave").permissionsFor(s.role("Bat Brats")).has([P.ViewChannel, P.SendMessages])).toBe(true);
  });
});

describe("private channels Skeets cannot read", () => {
  const veiled = (id: string, parent_id: string | null = null) => ({ id, name: "", flags: HIDDEN, parent_id, permission_overwrites: SECRET });

  it("hold back new channels, but not new roles, until staff have answered", async () => {
    const s = server({ channels: [{ name: "general" }, { name: "justice-league" }, veiled("1260000000000000001"), veiled("1260000000000000002")] });
    const r = await s.run();
    expect(r.hidden).toEqual(["1260000000000000001", "1260000000000000002"]);
    expect(r.created.every((c) => c.key.startsWith("role:"))).toBe(true);
    expect(r.created).toHaveLength(18);
    expect(r.waiting).toHaveLength(18); // seventeen teams and the picker
    expect(s.guild.channels.cache.size).toBe(4);
    const after = await s.run({ known: r.hidden });
    expect([after.waiting, after.created.filter((c) => c.key.startsWith("channel:")).length]).toEqual([[], 18]);
  });

  it("are recognised once Skeets is let in", async () => {
    const s = server({ channels: [veiled("1260000000000000001")] });
    await s.run();
    const room = s.guild.channels.cache.get("1260000000000000001")!;
    Reflect.get(room, "_patch").call(room, { id: room.id, name: "🔺┃titans", flags: 0, permission_overwrites: [...SECRET, { id: BOT, type: 1, allow: sum(P.ViewChannel), deny: "0" }] });
    const r = await s.run();
    expect(keys(r.adopted)).toEqual([KEYS.channel("titans")]);
    expect(s.room("teen-titans")).toBeUndefined();
    expect(r.waiting).toEqual([]);
    expect(r.created.filter((c) => c.key.startsWith("channel:"))).toHaveLength(18);
  });

  it("do not matter once every team has its channel", async () => {
    const s = server();
    await s.run();
    const room = s.room("cadmus");
    Reflect.get(room, "_patch").call(room, { id: room.id, name: "", flags: HIDDEN, permission_overwrites: SECRET });
    s.clear();
    const r = await s.run();
    expect([r.waiting, r.created, r.hidden, s.writes()]).toEqual([[], [], [], []]);
  });
});

describe("when Discord says no", () => {
  it("the rest carries on, and the next try picks up where it left off", async () => {
    let broken = true;
    const s = server({ refuse: (m, p, b) => (broken && m === "POST" && b.name === "cadmus" ? "Missing Access" : undefined) });
    const r = await s.run();
    expect(r.created).toHaveLength(38);
    expect(r.warnings).toEqual(["I could not make #cadmus. Discord said: Missing Access."]);
    broken = false;
    expect(keys((await s.run()).created)).toEqual([KEYS.channel("cadmus")]);
  });

  it("a channel its role could not be let into is tried again", async () => {
    let broken = true;
    const s = server({ channels: [{ name: "young-justice", permission_overwrites: SECRET }], refuse: (m) => (broken && m === "PUT" ? "Missing Access" : undefined) });
    const r = await s.run();
    expect(r.warnings).toHaveLength(1);
    expect(s.saved.has(KEYS.channel("young-justice"))).toBe(false);
    broken = false;
    expect((await s.run()).warnings).toEqual([]);
    expect(s.room("young-justice").permissionsFor(s.role("Young Justice")).has(P.ViewChannel)).toBe(true);
  });

  it("works on a server where Skeets is an administrator", async () => {
    const s = server({ powers: [P.Administrator] });
    const r = await ensureFactionSetup(s.guild, TEAMS.slice(0, 1), { ids: new Map(), keep: async () => undefined }, { home: null, names: [], standing: async () => true, post: async () => "1" }, { dryRun: true });
    expect(r.error).toBeUndefined();
    expect(r.created.length).toBeGreaterThan(3);
  });
});
