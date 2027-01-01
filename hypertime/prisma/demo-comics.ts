import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { fromTemplate, type CoverDesign, type TemplateKey } from "../lib/comics/cover-design";
import { createCover, addVariant } from "../lib/comics/covers";
import { addAd, addCredit, addPinUp, saveInterior, saveSplash } from "../lib/comics/inside";
import { addIssue } from "../lib/comics/issues";
import { answerLetter, publishLetter, writeLetter } from "../lib/comics/letters-page";
import { addTradeEntry, createOrder, createTrade, markOfficial, saveEntries, saveBookmark, togglePull } from "../lib/comics/orders";
import { addPicture } from "../lib/comics/pictures";
import { pressIdle, printCover } from "../lib/comics/print";
import { addPick, reportError, settleMonths, vote } from "../lib/comics/prizes";
import { createRun, publishRun, submitRun } from "../lib/comics/runs";
import { newCoverSchema, newRunSchema, splashSchema, issueSchema, type NewRun } from "../lib/comics/schemas";
import { db } from "../lib/db";
import { createPost, createThread } from "../lib/forum";
import type { Viewer } from "../lib/roles";
import { linkNext, lockThread } from "../lib/threads/closing";

type Cast = Record<"bruce" | "clark" | "diana" | "arthur" | "wally" | "hal", { viewer: Viewer; characterId: string }>;
const DAY = 86_400_000;

/** A picture from the forum's own art, big enough for a cover. */
async function art(viewer: Viewer, file: string, use: Parameters<typeof addPicture>[2], alt: string, waiting = false) {
  const picture = await sharp(await readFile(path.join(process.cwd(), "public/art", file))).resize(900, 1350, { fit: "cover", position: "top" }).png().toBuffer();
  const { id } = await addPicture(viewer, new File([new Uint8Array(picture)], "art.png", { type: "image/png" }), use, alt);
  if (!waiting) await db.comicPicture.update({ where: { id }, data: { moderationStatus: "APPROVED" } });
  return id;
}

/** A few comics made from threads, so that the rack is not empty on a development machine. */
export async function demoComics({ bruce, clark, diana, arthur, wally, hal }: Cast, staff: { mod: Viewer; admin: Viewer }, threads: { rain: string; race: string; watch: string; embassy: string }) {
  // Everybody here writes faster than the forum lets them.
  const calm = () => (globalThis as unknown as { rateBuckets?: Map<string, unknown> }).rateBuckets?.clear();
  const story = async (title: string, category: string, posts: [Cast[keyof Cast] | null, string][]) => {
    const by = posts[0][0]!;
    calm();
    const { id } = await createThread(by.viewer, { title, category, characterId: by.characterId, content: posts[0][1] } as Parameters<typeof createThread>[1]);
    for (const [who, content] of posts.slice(1)) {
      calm();
      await createPost((who ?? by).viewer, { threadId: id, characterId: who?.characterId ?? null, content });
    }
    return id;
  };
  const cover = async (viewer: Viewer, runId: string, as: "run" | "issue", id: string, template: TemplateKey, title: string, artId: string | null, change: (d: CoverDesign) => void = () => {}) => {
    const design = fromTemplate(template, { title });
    change(design);
    return (await createCover(viewer, newCoverSchema.parse({ name: `${title} cover`, layout: template, design, artId, runId, use: { as, id } }))).id;
  };
  const make = async (who: Cast[keyof Cast], input: Partial<NewRun> & { title: string }, daysAgo: number) => {
    const { id } = await createRun(who.viewer, newRunSchema.parse({ type: "ONGOING_SERIES", codeRating: "TEEN", ...input }));
    return { id, out: async (status?: "ONGOING" | "COMPLETED") => {
      await submitRun(who.viewer, id);
      await publishRun(id);
      const at = new Date(Date.now() - daysAgo * DAY);
      await db.comicRun.update({ where: { id }, data: { canonizedAt: at, newestAt: at, ...(status && { status, completedAt: status === "COMPLETED" ? at : null }) } });
      await db.comicIssue.updateMany({ where: { runId: id }, data: { publishedAt: at } });
      const { coverId } = await db.comicRun.findUniqueOrThrow({ where: { id }, select: { coverId: true } });
      if (coverId) await printCover(coverId);
    } };
  };
  const issues = async (id: string) => (await db.comicIssue.findMany({ where: { runId: id }, orderBy: { issueNumber: "asc" }, select: { id: true } })).map((i) => i.id);

  // One that uses everything a post can turn into.
  const lamp = await story("A light with nobody under it", "gotham", [
    [bruce, "–The Narrows. Two minutes past three.–\n\nThe lamp in the alley had been out since spring. Tonight it was on.\n\n*Somebody wants me to see this.*\n\nHe came down the wall without a sound, and stopped with one boot above a puddle that did not have any rain in it. It smelled of varnish."],
    [diana, "\"You found it too,\" said Diana. She was sitting on the fire escape with her sword across her knees, and she looked as if she had been there for an hour.\n\n(Do not turn around. The window behind you just closed.)\n\nShe stood up. The iron complained about it."],
    [bruce, "[CLICK]\n\n\"Down.\"\n\nThe lamp burst. For a second the whole alley was white, and in that second he counted them. Four on the roof. One at the end of the alley, holding a brush.\n\n[KRAKOOM!]\n\nWhen the light went the only sound left was glass, still falling."],
    [diana, "!!BRUCE!!\n\nShe came through the smoke with her bracelets up, and two shots rang off them and went looking for somebody else.\n\n\"The one with the brush,\" she said. \"He is painting *us*.\""],
    [bruce, "He was right behind the man when he said it.\n\n\"Put the brush down.\"\n\nThe painting was still wet. It showed an alley, a lamp, and two people in it. In the painting neither of them was standing up.\n\n*Four minutes from now,* he thought. *He is four minutes ahead of us.*"],
    [diana, "\"Then we have four minutes,\" said Diana, and broke the easel over her knee."],
  ]);
  await lockThread(bruce.viewer, lamp, { ending: "CONTINUED", closing: "Four minutes is not very long." });
  const wet = await story("Wet paint", "gotham", [
    [bruce, "–The cave. Later.–\n\nThere were eleven paintings on the table now, and every one of them was of a place that did not exist yet.\n\n\"This one is the harbour,\" he said. \"There is no crane like that in the harbour.\"\n\n[BEEP] [BEEP]\n\nThe computer had found the crane. It was arriving on Thursday."],
    [arthur, "\"Your harbour is full of paint,\" said Arthur, who was standing in the pool and dripping on something expensive. \"I followed it. You will not like where it comes from.\"\n\n(It comes from upstream. It comes from *Arkham*.)"],
    [bruce, "He looked at the last painting for a long time. It was of this room, and there were three people in it.\n\n\"Diana,\" he said. \"How many of us are there?\"\n\n!!GET OUT!!"],
  ]);
  await linkNext(bruce.viewer, { id: lamp, title: "A light with nobody under it", authorId: bruce.viewer.id }, { id: wet, title: "Wet paint" });
  const signal = await make(bruce, { title: "The Bat-Signal Is Wrong", subtitle: "A mystery in the Narrows", series: "Gotham After Dark", type: "ONGOING_SERIES", faction: "gotham-knights", genres: ["Mystery", "Noir"], preset: "CLASSIC_70S", template: "SILVER", threads: [threads.rain, lamp, wet], blurb: "Somebody has replaced the one light in Gotham that everybody trusts. Whoever did it can paint what happens next, and they are never more than four minutes wrong.\n\nA detective story with rain in it." }, 34);
  const [s1, s2, s3] = await issues(signal.id);
  const batArt = await art(bruce.viewer, "portraits/batman.webp", "COVER", "Batman on a rooftop in the rain");
  await cover(bruce.viewer, signal.id, "run", signal.id, "SILVER", "The Bat-Signal Is Wrong", batArt, (d) => ((d.cast.ids = [diana.characterId, bruce.characterId]), (d.dress.price = "25 CENTS")));
  const noir = await cover(bruce.viewer, signal.id, "issue", s2, "NOIR", "The Bat-Signal Is Wrong", batArt, (d) => ((d.dress.number = "2"), (d.logo.subtitle = "A light with nobody under it")));
  await cover(bruce.viewer, signal.id, "issue", s3, "BRONZE", "The Bat-Signal Is Wrong", await art(bruce.viewer, "batman.webp", "COVER", "Batman, painted"), (d) => ((d.dress.number = "3"), (d.logo.subtitle = "Wet paint")));
  await db.comicIssue.update({ where: { id: s1 }, data: { nextIssueTeaser: "The lamp has been out since spring. Tonight it is on." } });
  await db.comicIssue.update({ where: { id: s2 }, data: { title: "A light with nobody under it", nextIssueTeaser: "Eleven paintings. One of them is of this room." } });
  await db.comicIssue.update({ where: { id: s3 }, data: { title: "Wet paint" } });
  await saveSplash(bruce.viewer, s2, splashSchema.parse({ pictureId: await art(bruce.viewer, "worlds-finest.webp", "SPLASH", "Batman and Superman above the city"), caption: "Four minutes from now, somebody will have been right about everything.", style: "FULL_BLEED", focusX: 40, focusY: 30 }));
  await addPinUp(bruce.viewer, s2, { pictureId: await art(bruce.viewer, "portraits/wonder-woman.webp", "PIN_UP", "Wonder Woman with her sword"), caption: "On the fire escape", artistCredit: "The Narrows", pinUpType: "SOLO" });
  await addCredit(bruce.viewer, signal.id, { role: "ART", username: "paradise_isle", name: null });
  await addCredit(bruce.viewer, signal.id, { role: "EDITOR", username: "clocktower", name: null });
  await saveInterior(bruce.viewer, signal.id, { soapbox: { title: "On rain", body: "Somebody asked why it always rains in this comic.\n\nIt does **not** always rain. There are at least two dry pages, and I regret both of them.\n\nThank you for reading.", signature: "The Narrows", pictureId: null } });
  await signal.out("ONGOING");
  const ad = await addAd(bruce.viewer, signal.id, { headline: "Grey Ghost lunch boxes!", body: "Keep your sandwiches in the shadows. Only $1.75, and no returns.", pictureId: null, placement: "MID" });
  await db.comicHouseAd.update({ where: { id: ad.id }, data: { moderationStatus: "APPROVED" } });
  const alt = await cover(bruce.viewer, signal.id, "issue", s1, "INDIE", "Wrong", batArt);
  await addVariant(bruce.viewer, signal.id, { type: "FOIL", label: "The one that glows", coverId: noir, finish: null });
  await addVariant(bruce.viewer, signal.id, { type: "ALT", label: "Two colours", coverId: alt, finish: null });

  const second = await story("Second lap", "central-city", [
    [wally, "\"Best of three,\" said Barry, before he had stopped.\n\n[SKREEEE]\n\n*He is going to say no. He always says no, and then he does it anyway.*"],
    [hal, "\"No,\" said Hal, and did it anyway.\n\nA green chequered flag unrolled across the whole width of the bridge. Somebody on a tram applauded."],
    [wally, "!!CHEATER!!\n\nHe was laughing so hard that he nearly missed the turn at Fifth, and that is why he saw it: a second set of footprints, still smoking, in front of his own."],
  ]);
  await lockThread(wally.viewer, second, { ending: "THE_END", closing: "Hal paid for lunch. He still says that it was a tie." });
  const lunch = await make(wally, { title: "First One to Keystone", subtitle: "Buys lunch", type: "LIMITED_SERIES", codeRating: "ALL_AGES", genres: ["Comedy", "Action"], preset: "NEW_52", template: "MODERN", threads: [threads.race, second], blurb: "One lap. Both bridges. No constructs, and no shortcuts through orbit. It was supposed to take four minutes, and then there was a third set of footprints." }, 20);
  await cover(wally.viewer, lunch.id, "run", lunch.id, "MODERN", "First One to Keystone", await art(wally.viewer, "portraits/flash.webp", "COVER", "The Flash, running"));
  await lunch.out("COMPLETED");

  const shift = await make(clark, { title: "The Three O’Clock Shift", subtitle: "A Watchtower annual", type: "ANNUAL", codeRating: "ALL_AGES", genres: ["Slice of life", "Cosmic"], preset: "SILVER_AGE", template: "GOLDEN", threads: [threads.watch], crossovers: [signal.id], blurb: "Nobody likes the three o’clock shift. This is what happens on it, told by the one person who asks for it." }, 9);
  await cover(clark.viewer, shift.id, "run", shift.id, "GOLDEN", "The Three O’Clock Shift", await art(clark.viewer, "portraits/superman.webp", "COVER", "Superman, looking up"));
  await shift.out();

  const door = await make(diana, { title: "A Door That Opens Inward", type: "ONE_SHOT", codeRating: "MATURE", genres: ["Magic", "Tragedy"], preset: "INDIE_ZINE", template: "CONTEMPORARY", threads: [threads.embassy], crossovers: [signal.id], blurb: "Atlantis sent Themyscira a present, because that is what one does. It is a door, and nobody asked what is behind it." }, 4);
  await cover(diana.viewer, door.id, "run", door.id, "CONTEMPORARY", "A Door That Opens Inward", await art(diana.viewer, "portraits/wonder-woman.webp", "COVER", "Wonder Woman at a door"));
  await door.out();

  const home = await make(bruce, { title: "Nobody Comes Home", codeRating: "ADULTS_ONLY", type: "ARC", genres: ["Horror"], preset: "NOIR", template: "NOIR", threads: [await story("The house on Finger Street", "gotham", [[bruce, "The front door was open, and had been for a week.\n\n*Do not go upstairs.*\n\nHe went upstairs."], [bruce, "\"Hello,\" said the house."]])], blurb: "There is a house on Finger Street, and the lights are always on. It is not kind to anybody in it." }, 2);
  await home.out();

  // Two that wait for the editors: a comic, and a picture.
  const tide = await make(arthur, { title: "High Water", type: "SOLO", genres: ["Action"], template: "BRONZE", threads: [await story("What the harbour kept", "atlantis", [[arthur, "\"Yes,\" said Arthur. \"I talk to fish. This one says that you are lying.\"\n\nThe fish looked smug about it."]])], blurb: "A king, a harbour, and one very smug fish. Somebody has been throwing things into the sea, and the sea has started to throw them back." }, 0);
  await cover(arthur.viewer, tide.id, "run", tide.id, "BRONZE", "High Water", await art(arthur.viewer, "portraits/aquaman.webp", "COVER", "Aquaman in the surf", true));
  await submitRun(arthur.viewer, tide.id);

  // What readers did.
  calm();
  const letter = await writeLetter(wally.viewer, signal.id, { subject: "Page nine", body: "I had to put it down and walk around the room. Then I walked around the building. Then I was in Ohio.\n\nWhen does he find out who has the original?", issueId: s2 });
  await answerLetter(bruce.viewer, letter.id, "In the worst possible way. Thank you for walking back.");
  await publishLetter(bruce.viewer, letter.id);
  await writeLetter(hal.viewer, signal.id, { subject: null, body: "Has anybody considered simply giving him a green lamp? I know a guy.", issueId: null });
  for (const who of [wally, hal, diana]) await togglePull(who.viewer, signal.id);
  await togglePull(wally.viewer, shift.id);
  await saveBookmark(wally.viewer, { runId: signal.id }, { issueId: s1, place: 1, done: true });
  await saveBookmark(wally.viewer, { runId: signal.id }, { issueId: s2, place: 0.3, done: false });
  const { id: order } = await createOrder(hal.viewer, { title: "The night of the wrong light", description: "Everything that happened between the first signal and the last painting, in the order it happened." });
  const [d1] = await issues(door.id);
  const [w1] = await issues(shift.id);
  await saveEntries(hal.viewer, order, { entries: [{ issueId: s1, note: "Start here." }, { issueId: w1, note: "The same night, from very high up." }, { issueId: s2, note: null }, { issueId: d1, note: "Skip this if you want to stay cheerful." }, { issueId: s3, note: null }] });
  await markOfficial(staff.mod, order, true);
  const { id: book } = await createTrade(bruce.viewer, { title: "The Bat-Signal Is Wrong", subtitle: "Volume one: Wet paint", spineText: "The Bat-Signal Is Wrong", backBlurb: "Eleven paintings. Four minutes. One detective who has had enough of both.\n\nCollects issues #1 to #3.", volumeNumber: 1, extras: { pinUps: true, soapbox: true, covers: true } });
  for (const id of [s1, s2, s3]) await addTradeEntry(bruce.viewer, book, id);
  const [bookCover] = await db.comicTradePaperback.findMany({ where: { id: book }, select: { coverId: true } });
  if (bookCover.coverId) await printCover(bookCover.coverId);
  await addPick(staff.mod, { runId: signal.id, blurb: "The best rain on the forum, and a villain who is always four minutes ahead of you." });
  await addPick(staff.mod, { runId: door.id, blurb: "One issue. One door. Read it with the lights on." });
  await reportError(hal.viewer, { runId: signal.id, issueId: s2, description: "The lamp bursts on page three, and on page five somebody is standing in its light.", explanation: "The painter painted it back in." });
  const last = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 20));
  const { coverId } = await db.comicRun.findUniqueOrThrow({ where: { id: lunch.id }, select: { coverId: true } });
  for (const who of [hal, bruce, diana]) await vote(who.viewer, "COVER", coverId!, false, last);
  await settleMonths();
  await addIssue(clark.viewer, shift.id, issueSchema.parse({ threadId: await story("Four in the morning", "gotham", [[clark, "\"It is four in the morning,\" said Clark to the Earth. \"You are doing fine.\"\n\n*Mostly.*"]]), title: "Four in the morning" }));
  await pressIdle();
}
