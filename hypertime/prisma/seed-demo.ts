/**
 * Fills a development database with players, characters, threads and a fight in progress, so there
 * is something to look at. Every account uses the password below, so never run this on a live site.
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "../lib/db";
import { challenge, resolve, respond } from "../lib/combat";
import { award, getRanks } from "../lib/economy";
import { createPost, createThread } from "../lib/forum";
import { dropCharacter } from "../lib/claims";
import { review } from "../lib/moderation";
import { DEFAULT_STYLE, type ProfileStyle } from "../lib/profile-style";
import { DEFAULT_SETTINGS } from "../lib/settings";
import { usualScale } from "../lib/scale/canon";
import { calculateTotal, getRank } from "../lib/stats";
import type { StatBlock } from "../lib/attributes";
import type { DamageType, ExtraKey, Origin, Resistance, Weakness } from "../lib/powers";
import type { Viewer } from "../lib/roles";
import type { ReachKey, SupportKind, TwistKey } from "../lib/support";
import type { AbilityType, Attribute, Role } from "../generated/prisma/enums";
import { demoComics } from "./demo-comics";
import { demoPhones } from "./demo-phone";
import { demoAtlas } from "./demo-atlas";
import { demoSkirmishes } from "./demo-skirmish";
import { seedCore } from "./seed";

export const DEMO_PASSWORD = "hypertime-demo";

if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "yes") {
  console.error("Demo accounts share a public password, so this will not run in production.");
  process.exit(1);
}

const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
const as = (u: { id: string; username: string; email: string; role: Role; coins: number }): Viewer => ({ ...u, boostCoins: 0, boosterTier: 0, avatarUrl: null, settings: DEFAULT_SETTINGS, needsConfirm: false });

async function user(username: string, role: Role, bio: string, avatar: string, themeSongUrl: string | null = null) {
  const row = await db.user.create({ data: { username, email: `${username.replace(/_/g, ".")}@example.com`, passwordHash: hash, role, bio, avatarUrl: `/art/portraits/${avatar}.webp`, themeSongUrl, emailConfirmedAt: new Date() } });
  return as(row);
}

type Sheet = {
  name: string; alias?: string; species: string; portrait: string; faction?: string; subs?: string[]; stats: number[]; backstory: string;
  abilities: [name: string, type: AbilityType, attribute: Attribute, cost: number, cooldown: number, description: string, make?: Make][];
  weaknesses?: Weakness[]; resistances?: Resistance[];
};
type Make = { damageType?: DamageType; extra?: ExtraKey; origin?: Origin; sources?: string[]; support?: SupportKind; reach?: ReachKey; lasts?: number; twist?: TwistKey };

async function character(owner: Viewer, s: Sheet) {
  const [strength, speed, intelligence, durability, energy, combat] = s.stats;
  const stats: StatBlock = { strength, speed, intelligence, durability, energy, combat };
  const total = calculateTotal(stats);
  const teams = await Promise.all((s.faction ? [s.faction, ...(s.subs ?? [])] : []).map((slug) => db.faction.findUniqueOrThrow({ where: { slug } })));
  const usual = usualScale(s);
  return db.character.create({
    data: {
      scaleBy: "LIST", restraint: usual?.restraint,
      userId: owner.id, weaknesses: s.weaknesses ?? [], resistances: s.resistances ?? [], name: s.name, alias: s.alias, species: s.species, backstory: s.backstory, portraitUrl: `/art/portraits/${s.portrait}.webp`,
      stats: { create: { ...stats, scale: usual?.scale, total, rank: getRank(total, await getRanks()).rankName } },
      abilities: { create: s.abilities.map(([name, type, attribute, cost, cooldown, description, make]) => ({ name, type, attribute, cost, cooldown, description, ...make })) },
      memberships: { create: teams.map((t, place) => ({ factionId: t.id, place })) },
    },
  });
}

async function main() {
  if (await db.user.findUnique({ where: { username: "keystone_kid" } })) {
    console.log("Demo data is already here.");
    return;
  }
  await seedCore();

  const admin = await user("oracle_desk", "ADMIN", "Keeps the lights on. Ask me about house rulings before you write a retcon.", "john-stewart");
  const mod = await user("clocktower", "MODERATOR", "Queue moderator. If I send something back there will always be a reason attached.", "hawkgirl");
  const kid = await user("keystone_kid", "USER", "Speedsters since 2011. Always up for a race thread.", "wally-west", "/audio/central-city-run.mp3");
  const lantern = await user("lanternlight", "USER", "Space cops, bad jokes, long posts.", "green-lantern", "/audio/watchtower-orbit.mp3");
  const narrows = await user("the_narrows", "USER", "Slow-burn detective stories. One reply a week, but it will be a good one.", "batman", "/audio/gotham-rain.mp3");
  const isle = await user("paradise_isle", "USER", "Myth nerd. Will absolutely bring up the Eleusinian Mysteries.", "wonder-woman", "/audio/themyscira-dawn.mp3");
  const daily = await user("great_caesars_ghost", "USER", "Hope is a genre.", "superman");
  const deep = await user("deepcurrent", "USER", "Yes, he talks to fish. Move on.", "aquaman");

  const flash = await character(kid, {
    name: "Barry Allen", alias: "The Flash", species: "Human (metahuman)", portrait: "flash", faction: "justice-league", stats: [22, 92, 34, 26, 38, 18],
    backstory: "A forensic scientist with the Central City police, late for everything until the night lightning came through the lab skylight and threw him into a shelf of chemicals.\n\nHe still works the cases. The speed gets him to a scene before the smoke clears, but it is the patience that closes the file. He has been running from one empty kitchen since he was nine years old, and lately he has started to suspect that he could reach it, if he only ran *back* far enough.\n\nHe knows exactly what that would cost. He has done the maths twice.",
    abilities: [["Infinite mass punch", "ACTIVE", "SPEED", 18, 3, "One step around the city, all of it behind his fist.", { damageType: "kinetic", extra: "pierce25" }], ["Lightning throw", "ACTIVE", "SPEED", 8, 1, "Pulls the charge off his own wake and pitches it.", { damageType: "electric" }], ["Speed Force conduit", "PASSIVE", "SPEED", 0, 0, "The faster he goes, the less the world pushes back."], ["Run", "TRAVEL", "SPEED", 0, 0, "Anywhere with ground, and some places without."]],
    weaknesses: [{ kind: "broad", type: "cold", why: "Nothing slows him down like absolute zero." }],
    resistances: [{ type: "electric", tier: "minor", origin: "innate", from: "sheet" }],
  });
  const hal = await character(lantern, {
    name: "Hal Jordan", alias: "Green Lantern", species: "Human", portrait: "green-lantern", faction: "lantern-corps", stats: [24, 34, 20, 38, 76, 32],
    backstory: "Test pilot out of Coast City. His father went down with his plane in front of him, and Hal has spent his life flying straight at the thing that scares him so that it never gets to pick the moment.\n\nThe ring chose him for that. It has never quite forgiven him for the rest: the insubordination, the rent, the way he treats a mission briefing as a suggestion. Sector 2814 is quieter with him in it, in the sense that everyone is listening for what he will do next.",
    abilities: [["Construct strike", "ACTIVE", "ENERGY", 14, 0, "Usually a boxing glove. Occasionally a freight train.", { damageType: "kinetic", origin: "gear", sources: ["Willpower"] }], ["Emerald barrage", "ACTIVE", "ENERGY", 28, 3, "Everything the ring has, all at once.", { damageType: "radiation", extra: "pierce50", origin: "gear", sources: ["Willpower"] }], ["Overwhelming will", "PASSIVE", "ENERGY", 0, 0, "The ring runs on nerve, and he has plenty."], ["Ring flight", "TRAVEL", "ENERGY", 0, 0, "Orbit in under a minute."]],
    weaknesses: [{ kind: "broad", type: "mental", why: "The ring is only as steady as the person wearing it." }, { kind: "suppress", source: "Yellow light", why: "Fear gets into the ring, and the ring goes dark." }],
    resistances: [{ type: "radiation", tier: "minor", origin: "gear", from: "sheet" }],
  });
  const bruce = await character(narrows, {
    name: "Bruce Wayne", alias: "Batman", species: "Human", portrait: "batman", faction: "justice-league", subs: ["gotham-knights"], stats: [30, 28, 88, 32, 24, 74],
    backstory: "Everyone in Gotham knows what happened in the alley. Fewer know about the eleven years after it: the teachers he outlasted, the ones who threw him out, the winter in a monastery where nobody would tell him what the lesson was.\n\nHe came home with a plan. The plan has a car now, and a cave, and more children than he meant to have. He does not think of it as a war. Wars end.",
    abilities: [["Prepared for this", "ACTIVE", "INTELLIGENCE", 10, 2, "He worked out how to beat you before you met.", { damageType: "kinetic", extra: "stunned", origin: "gear" }], ["Smoke and batarangs", "ACTIVE", "COMBAT", 6, 0, "You will hear the cape after it is over.", { damageType: "kinetic", origin: "gear" }], ["Field kit", "SUPPORT", "INTELLIGENCE", 9, 2, "Four pouches of it are for other people.", { support: "mend", reach: "both", origin: "gear" }], ["Master strategist", "PASSIVE", "INTELLIGENCE", 0, 0, "Four contingencies deep."], ["Peak conditioning", "PASSIVE", "COMBAT", 0, 0, "No powers. No excuses either."]],
    weaknesses: [{ kind: "broad", type: "magical", why: "He has never found a plan for it that he trusts." }],
    resistances: [{ type: "mental", tier: "minor", origin: "innate", from: "sheet" }],
  });
  const diana = await character(isle, {
    name: "Diana of Themyscira", alias: "Wonder Woman", species: "Amazon", portrait: "wonder-woman", faction: "justice-league", stats: [72, 48, 36, 62, 30, 84],
    backstory: "Her mother shaped her from clay, or her father was Zeus, depending on which story the island is telling that century. Diana has stopped asking. She won the contest, took the armour and came to Man's World as an ambassador, which has turned out to involve a great deal of hitting things.\n\nShe would rather talk. She will always offer first. She has noticed that people tend to remember only what happens after they say no.",
    abilities: [["Lasso of Truth", "ACTIVE", "COMBAT", 12, 2, "Unbreakable. It is the honesty that hurts.", { damageType: "magical", extra: "weakened", origin: "gear", sources: ["Truth"] }], ["Bracelet clash", "ACTIVE", "STRENGTH", 18, 3, "The shockwave clears a street.", { damageType: "sonic", origin: "gear" }], ["Bracelets raised", "SUPPORT", "COMBAT", 8, 2, "Nothing gets past them, and there is room behind her.", { support: "shield", reach: "both", lasts: 2, origin: "gear" }], ["Trained by Antiope", "PASSIVE", "COMBAT", 0, 0, "A thousand years of drills, in one lifetime."], ["Flight", "TRAVEL", "SPEED", 0, 0, "A gift from Hermes."]],
    weaknesses: [{ kind: "broad", type: "biological", why: "Poison has worked on her before, and it will again." }],
    resistances: [{ type: "magical", tier: "major", origin: "innate", from: "sheet" }],
  });
  const clark = await character(daily, {
    name: "Clark Kent", alias: "Superman", species: "Kryptonian", portrait: "superman", faction: "justice-league", stats: [104, 78, 40, 98, 60, 42],
    backstory: "Raised on a farm outside Smallville by two people who found a child in a field and never once asked him to be anything but kind.\n\nHe files copy at the Daily Planet under his own name because he wants to know what is happening to people, not just what is falling on them. He is the strongest man on Earth. He thinks about that every time he shakes somebody's hand.",
    abilities: [["Heat vision", "ACTIVE", "ENERGY", 16, 1, "He can read by it, or cut a girder.", { damageType: "heat", extra: "burning" }], ["Hold nothing back", "ACTIVE", "STRENGTH", 30, 4, "He has used this three times in his life.", { damageType: "kinetic", extra: "ultimate" }], ["Stand behind me", "SUPPORT", "DURABILITY", 6, 2, "People have been doing it for years.", { support: "guard", reach: "ally", lasts: 2, origin: "innate" }], ["Yellow sun", "PASSIVE", "DURABILITY", 0, 0, "On a clear day, very little gets through."], ["Flight", "TRAVEL", "SPEED", 0, 0, "Up, up and so on."]],
    weaknesses: [{ kind: "broad", type: "magical", why: "Being strong is no help against it at all." }, { kind: "specific", source: "Kryptonite", why: "A piece of home, and it is killing him." }],
    resistances: [{ type: "heat", tier: "minor", origin: "innate", from: "sheet" }, { type: "cold", tier: "minor", origin: "innate", from: "shop" }],
  });
  const arthur = await character(deep, {
    name: "Arthur Curry", alias: "Aquaman", species: "Atlantean and human", portrait: "aquaman", stats: [54, 30, 20, 60, 24, 40],
    backstory: "A lighthouse keeper's son and a queen's heir, at home in neither place for long. The surface thinks he is a joke and Atlantis thinks he is a tourist.\n\nHe rules seventy per cent of the planet. He would like, just once, to be asked about that instead of the fish.",
    abilities: [["Trident of Neptune", "ACTIVE", "STRENGTH", 10, 1, "Older than the throne."], ["Call the deep", "ACTIVE", "ENERGY", 20, 3, "Something very large is on its way."], ["Built for pressure", "PASSIVE", "DURABILITY", 0, 0, "Eleven thousand metres down, unassisted."]],
  });
  const john = await character(lantern, {
    name: "John Stewart", alias: "Green Lantern", species: "Human", portrait: "john-stewart", faction: "lantern-corps", stats: [16, 14, 20, 17, 24, 8],
    backstory: "Marine first, architect second, Lantern third, and he brings all of it to work. Other Lanterns' constructs are outlines. John's have load-bearing walls and wiring, because he cannot make a thing without knowing how it stands up.\n\nHe carries Xanshi with him. He does not talk about it, and he will not let a rookie be careless around him.",
    abilities: [["Engineered construct", "ACTIVE", "ENERGY", 10, 1, "Built right, from the foundations.", { damageType: "kinetic", origin: "gear", sources: ["Willpower"] }], ["Hard-light shelter", "SUPPORT", "ENERGY", 10, 3, "Load-bearing walls, wiring, and room for everybody.", { support: "shield", reach: "all", lasts: 2, origin: "gear", sources: ["Willpower"] }], ["Marine discipline", "PASSIVE", "ENERGY", 0, 0, "The ring does what it is told."]],
    weaknesses: [{ kind: "broad", type: "sonic", why: "Xanshi ended with a sound, and he still hears it." }, { kind: "suppress", source: "Yellow light", why: "Fear gets into the ring, and the ring goes dark." }],
  });
  for (const c of [flash, hal, bruce, diana, clark, arthur, john]) await review(mod, { targetType: "CHARACTER", targetId: c.id, action: "APPROVE" });

  const jonn = await character(isle, {
    name: "J'onn J'onzz", alias: "Martian Manhunter", species: "Green Martian", portrait: "martian-manhunter", faction: "justice-league", stats: [22, 12, 24, 18, 15, 8],
    backstory: "The last son of Mars came to Earth by accident and stayed on purpose. He took a dead detective's name and finished the man's cases for him.\n\nHe has been the quiet voice in the League's head since the first mission. He eats biscuits. He misses his daughter. He is, by most measures, the most powerful person in any room, and he will be the last to mention it.",
    abilities: [["Martian vision", "ACTIVE", "ENERGY", 12, 2, "Not quite heat, not quite light.", { damageType: "radiation" }], ["Telepathy", "PASSIVE", "INTELLIGENCE", 0, 0, "He tries not to listen."], ["Intangibility", "TRAVEL", "ENERGY", 0, 0, "Walls are a courtesy."]],
    weaknesses: [{ kind: "broad", type: "heat", why: "Every Martian is afraid of fire, and he watched why." }],
    resistances: [{ type: "mental", tier: "minor", origin: "innate", from: "sheet" }],
  });
  const vic = await character(kid, {
    name: "Victor Stone", alias: "Cyborg", species: "Human (cybernetic)", portrait: "cyborg", faction: "titans", stats: [18, 13, 26, 17, 17, 8],
    backstory: "Star quarterback, reluctant science project, and the only person on the team who can feel the internet. He is unbeatable and can hack every computer on Earth instantly including Batman's and nothing can stop him.",
    abilities: [["White noise cannon", "ACTIVE", "INTELLIGENCE", 14, 2, "Loud in every sense."]],
  });
  await review(mod, { targetType: "CHARACTER", targetId: vic.id, action: "DENY", comment: "Great start, and the Titans need him. Two changes, please: \"nothing can stop him\" has to go, because other players need a way to win, and I would love a second paragraph about his father. Resubmit whenever you are ready." });
  void jonn;

  const post = async (viewer: Viewer, threadId: string, characterId: string | null, content: string, parentId?: string) => (await createPost(viewer, { threadId, characterId, content, parentId })).id;
  const thread = async (viewer: Viewer, input: Parameters<typeof createThread>[1]) => (await createThread(viewer, input)).id;

  const rain = await thread(narrows, {
    title: "The man who sold the Bat-Signal", category: "gotham", characterId: bruce.id, themeSongUrl: "/audio/gotham-rain.mp3",
    content: "The signal had been on for forty minutes before he reached the roof, and it was wrong.\n\nNot broken. *Wrong.* The bulb was a quarter-tone too yellow. The housing bolts were new. He stood in the rain with one glove on the casing and felt the warmth coming off it, and understood that this was not the light Gordon had bolted here eleven years ago.\n\n\"Jim,\" he said, without turning around. \"Where is the original?\"\n\nBehind him, very slowly, somebody who was not Jim Gordon began to clap.",
  });
  const r1 = await post(isle, rain, diana.id, "Diana had come to Gotham to return a book.\n\nShe was three rooftops away when she heard the applause, and there was something in the rhythm of it that made her set the book down, carefully, under the lip of a water tower where the rain would not reach.\n\n\"Bruce,\" she said into the comm. \"You have company on the north stair as well. Four of them. They are wearing police jackets and none of them are breathing hard.\"\n\nShe loosened the lasso at her hip. \"I would like to know who sells a man his own signal.\"");
  await post(narrows, rain, bruce.id, "\"Stay high,\" he told her, which was as close as he came to *thank you*.\n\nTo the figure by the stairwell he said nothing at all. Silence was a tool. Most people would pay almost anything to fill it.", r1);
  await post(deep, rain, null, "((Loving this. If you need someone to turn up from the harbour side with bad news, Arthur is free next week. @the_narrows))");

  const race = await thread(kid, {
    title: "First one to Keystone buys lunch", category: "central-city", characterId: flash.id, themeSongUrl: "/audio/central-city-run.mp3",
    content: "\"You are *flying*,\" Barry said. \"That is the whole problem. It is a race. It has the word *foot* in it.\"\n\nHe was sitting on the parapet of the Central City bridge with a paper bag of burgers going cold beside him, which for a speedster counted as a significant act of patience. Across the river Keystone was all smokestacks and evening light.\n\n\"One lap. Both bridges. No constructs, no shortcuts through orbit.\" He grinned. \"Unless you would rather settle it the other way.\"",
  });
  await post(lantern, race, hal.id, "Hal hung in the air about four feet above the railing with his arms folded and one eyebrow up.\n\n\"The other way,\" he repeated. A green boxing glove the size of a delivery van formed over his shoulder and flexed its fingers. \"Barry. Buddy. I thought you would never ask.\"");
  const fight = await challenge(lantern, { threadId: race, attackerId: hal.id, defenderId: flash.id });
  await respond(kid, { encounterId: fight.id, accept: true });
  const abilities = await db.ability.findMany({ where: { characterId: { in: [flash.id, hal.id] } } });
  const ab = (name: string) => ({ type: "ability" as const, abilityId: abilities.find((a) => a.name === name)!.id });
  const turn = async (viewer: Viewer, me: string, foe: string, action: Parameters<typeof resolve>[1]["action"], narration: string) => {
    await resolve(viewer, { encounterId: fight.id, attackerId: me, defenderId: foe, action, narration });
  };
  await turn(kid, flash.id, hal.id, ab("Lightning throw"), "The bag of burgers did not have time to fall over.\n\nBarry went once around the bridge pylons, picked up everything the air would give him, and let go of it underhand.");
  await turn(lantern, hal.id, flash.id, ab("Construct strike"), "\"Ow,\" said Hal, smoking slightly, and swung the glove.");
  await turn(kid, flash.id, hal.id, ab("Infinite mass punch"), "There is a trick to it. You go the long way round. Barry took the coast road, waved at somebody in Coast City, and came back with all of it in his right hand.");
  await turn(lantern, hal.id, flash.id, { type: "defend" }, "Hal put a wall up, and then, because he had learned something in the last four seconds, he put up another one behind it.");

  const embassy = await thread(isle, {
    title: "An embassy needs a door", category: "themyscira", characterId: diana.id, themeSongUrl: "/audio/themyscira-dawn.mp3",
    content: "The Senate of the Amazons had argued for nine days about whether the new embassy should have a door that opened outward.\n\nIt was not about the door. Everybody knew it was not about the door. Diana stood in the unfinished hall with sawdust on her sandals and listened to her aunt explain, for the third time that morning, that a door which opens outward is an *invitation*.\n\n\"Yes,\" said Diana. \"That is why I drew it that way.\"",
  });
  await post(daily, embassy, clark.id, "The knock came from the outside, which settled at least one part of the question.\n\n\"Sorry,\" said Clark, ducking under a scaffold with a notebook in one hand and a pie in the other. \"I know I am early. I am here for the *Planet*. The pie is from my mother, and it is not for the record.\"");

  const watch = await thread(daily, {
    title: "Monitor duty, 03:00", category: "watchtower", characterId: clark.id, themeSongUrl: "/audio/watchtower-orbit.mp3",
    content: "Nobody liked the three o'clock shift except Clark, who had grown up getting out of bed for cows.\n\nThe Earth turned under the big window. He had his boots up on the console, which Bruce would know about by morning, and he was most of the way through a crossword when the board lit up in a colour he had never seen it use.\n\nNot red. Red was invasions. This was a slow, patient violet, over the middle of the Pacific, and it was *blinking in time with his heartbeat*.\n\n**Open thread.** Anyone on the Watchtower roster can jump in.",
  });
  await post(deep, watch, arthur.id, "\"That is not in the ocean,\" said Arthur from the doorway. He was dripping on the floor and did not appear to care. \"I came up to tell you. That is where the ocean *stops*.\"");
  await db.thread.update({ where: { id: watch }, data: { pinned: true } });

  await thread(lantern, {
    title: "Roll call, Sector 2814", category: "oa", characterId: hal.id, factionId: (await db.faction.findUniqueOrThrow({ where: { slug: "lantern-corps" } })).id,
    content: "\"All right, rookies,\" said Hal, to a line of eleven new Lanterns, one of whom was a gas. \"Who can tell me what the ring *cannot* do?\"\n\nThere was a thoughtful silence.\n\n\"Correct,\" he said. \"That was a trick question. The answer is *your paperwork*.\"",
  });

  const plot = await thread(admin, {
    title: "Read this first: how fights work here", category: "plotting",
    content: "Short version: **agree it, then roll it out.**\n\n1. Challenge someone from inside a thread. Nothing starts until they accept.\n2. Whoever has the higher Speed goes first. There are no dice, so the same move always does the same damage, and the log shows the sum.\n3. Your numbers post straight away. Your writing goes through the queue like any other post, so the fight never stalls while a moderator is asleep.\n4. Losing is allowed. The best threads on this site are about someone getting back up.\n\nThe full rules are on the rules page. Ask questions below.",
  });
  await db.thread.update({ where: { id: plot }, data: { pinned: true } });
  await post(kid, plot, null, "Can I pick which attribute an ability uses? I want Barry's lightning to run off Speed, not Energy.");
  await post(admin, plot, null, "Yes. You choose it when you build the ability, and the cost still comes out of Energy either way.");

  await createPost(deep, { threadId: embassy, characterId: arthur.id, content: "Arthur had brought a gift, because one did. It was a door. It opened inward.\n\n\"From Atlantis,\" he said, straight-faced. \"With our compliments.\"" });
  await createThread(narrows, { title: "Looking for: a Two-Face with patience", category: "plotting", content: "I have a slow courtroom arc in mind, about six threads, with Harvey as counsel for the defence. Needs someone who enjoys writing dialogue and does not mind losing the first trial. Message me here and we can work out the shape of it." });

  await db.announcement.createMany({
    data: [
      { authorId: admin.id, pinned: true, title: "The Violet Hour: our first site-wide event", content: "Something has opened in the middle of the Pacific, and it knows Superman's heartbeat. Every board will feel it by the end of the month.\n\nStart in **Monitor duty, 03:00** on the Watchtower board. Any approved character can take part, whatever their rank." },
      { authorId: mod.id, title: "What we look for in a backstory", content: "Two paragraphs is plenty. Tell us what your character wants and what gets in the way. The one thing we always send back is a power with no way to beat it." },
    ],
  });

  await db.codexEntry.update({ where: { title: "Hypertime" }, data: { annotation: "On this forum, Hypertime is the ground rule. Every version of a character happened somewhere, so two players may both write a Batman as long as they are not in the same thread. Say which one you mean in your backstory." } });
  await db.codexEntry.update({ where: { title: "Kryptonite" }, data: { annotation: "Green kryptonite can be used in a story only if the Kryptonian's player agrees beforehand. In a fight, an attack made of it hits a Kryptonian harder if their sheet says so." } });

  // Some spending money and a few purchases, through the same ledger the shop uses.
  for (const u of [kid, lantern, narrows, isle, daily, deep, mod, admin]) await award(u.id, 420, "Founding member bonus", `demo:${u.id}`);
  const items = await db.shopItem.findMany();
  const give = async (u: Viewer, sku: string, characterId?: string) => {
    const item = items.find((i) => i.sku === sku)!;
    await db.inventory.create({ data: { userId: u.id, itemId: item.id, equipped: item.cosmeticType === "BANNER" || item.cosmeticType === "SCENE" } });
    if (characterId && item.cosmeticType) await db.characterCosmetic.create({ data: { characterId, itemId: item.id, type: item.cosmeticType } });
  };
  await give(kid, "outfit-scarlet", flash.id); await give(kid, "emblem-bolt", flash.id); await give(kid, "health-pack"); await give(kid, "rank-token");
  // The Flash starts mid-fight and cannot rank up yet, so Batman has a token to try it with.
  await give(narrows, "rank-token");
  await give(lantern, "outfit-emerald", hal.id); await give(lantern, "emblem-ring", hal.id); await give(lantern, "banner-oa");
  await give(narrows, "outfit-night", bruce.id); await give(narrows, "banner-gotham");
  await give(isle, "outfit-amazon", diana.id); await give(isle, "weapon-sword", diana.id); await give(isle, "emblem-star", diana.id);
  await give(daily, "outfit-metropolis", clark.id); await give(daily, "emblem-shield", clark.id); await give(daily, "banner-worlds-finest");
  await give(deep, "weapon-trident", arthur.id); await give(deep, "emblem-wave", arthur.id);

  // Two profiles that show what the customize page can do.
  await give(lantern, "scene-lantern"); await give(kid, "scene-speed");
  const look = (u: Viewer, style: Partial<ProfileStyle>) => db.user.update({ where: { id: u.id }, data: { style: { ...DEFAULT_STYLE, ...style } } });
  await look(lantern, { accent: "#2fae60", name: "glow", frame: "hexagon", backdrop: "grid", tagline: "In brightest day, in blackest night." });
  await look(kid, { accent: "#e5383b", name: "comic", frame: "burst", backdrop: "speed", tagline: "Too slow." });

  // And someone who was given up, for the announcements page.
  const shayera = await character(deep, {
    name: "Shayera Hol", alias: "Hawkgirl", species: "Thanagarian", portrait: "hawkgirl", stats: [22, 16, 12, 19, 9, 21],
    backstory: "She came to Earth as a scout for an invasion and stayed because of the people she was meant to report on. Neither side has entirely forgiven her, and she would think less of them if they had.",
    abilities: [["Nth metal mace", "ACTIVE", "STRENGTH", 8, 1, "It does not care whether you are magic."]],
  });
  await review(mod, { targetType: "CHARACTER", targetId: shayera.id, action: "APPROVE" });
  await dropCharacter(deep, shayera.id);

  // Two against two on the training deck, and a fight that still needs people.
  await demoSkirmishes({ bruce: { viewer: narrows, characterId: bruce.id }, diana: { viewer: isle, characterId: diana.id }, clark: { viewer: daily, characterId: clark.id }, arthur: { viewer: deep, characterId: arthur.id }, john: { viewer: lantern, characterId: john.id } });

  // A day on their phones.
  const cast = { bruce: { viewer: narrows, characterId: bruce.id }, clark: { viewer: daily, characterId: clark.id }, diana: { viewer: isle, characterId: diana.id }, arthur: { viewer: deep, characterId: arthur.id }, wally: { viewer: kid, characterId: flash.id }, hal: { viewer: lantern, characterId: hal.id } };
  await demoPhones(cast);

  // Where all of them are.
  await demoAtlas({ bruce: cast.bruce, clark: cast.clark, diana: cast.diana, arthur: cast.arthur, barry: { viewer: kid, characterId: flash.id }, hal: { viewer: lantern, characterId: hal.id }, john: { viewer: lantern, characterId: john.id } }, mod);

  // And what became of it all, in print.
  await demoComics(cast, { mod, admin }, { rain, race, watch, embassy });

  console.log(`Demo data ready. Sign in as keystone.kid@example.com (player), clocktower@example.com (moderator) or oracle.desk@example.com (admin). Password: ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
