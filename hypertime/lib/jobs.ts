import { settleBoosters } from "./boosters/settle";
import { db } from "./db";
import { DRAFT_DAYS } from "./draft-sync";
import { notify } from "./notify";
import { RULES } from "./rules";

const DAY = 24 * 60 * 60_000;
export const QUIET_THREAD_DAYS = 7;

/** Locks threads nobody has answered in a week. Pinned threads stay open. */
export async function lockQuietThreads(now = new Date()) {
  const week = new Date(now.getTime() - QUIET_THREAD_DAYS * DAY);
  const { lockQuiet } = await import("./threads/closing");
  const threads = await db.thread.findMany({
    where: {
      locked: false,
      pinned: false,
      lastPostAt: { lt: week },
      // Somebody who opens one again gets another week.
      OR: [{ reopenedAt: null }, { reopenedAt: { lt: week } }],
      // Somebody may still be on their way.
      encounters: { none: { kind: { in: ["BOSS", "SKIRMISH"] }, status: { in: ["CHALLENGED", "ACTIVE"] } } },
      posts: { none: { isOpening: false, moderationStatus: { not: "DENIED" } } },
      AND: { posts: { some: { isOpening: true, moderationStatus: "APPROVED" } } },
    },
    select: { id: true, title: true, authorId: true },
  });
  let locked = 0;
  for (const thread of threads) if (await lockQuiet(thread, QUIET_THREAD_DAYS)) locked++;
  return locked;
}

/** Nobody took them on in two months, so the wanted list lets go of them. Asking again takes a moment. */
export async function expireWanted(now = new Date()) {
  const old = await db.wantedCharacter.findMany({ where: { createdAt: { lt: new Date(now.getTime() - RULES.wantedDays * DAY) } } });
  for (const wish of old) {
    const { count } = await db.wantedCharacter.deleteMany({ where: { id: wish.id, createdAt: wish.createdAt } });
    if (count > 0) await notify(wish.userId, { type: "WANTED", title: `Still hoping for ${wish.name}?`, body: "They were on the wanted list for two months, so they came off it. Add them again if you still want them.", href: "/wanted" });
  }
  return old.length;
}

export async function runJobs() {
  await db.accountToken.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  // Everybody from before there were scales gets one. After that there is nobody left to do.
  const scaled = await (await import("./scale/setting")).fillScales();
  if (scaled) console.log(`Jobs: gave ${scaled} characters a scale.`);
  // Loaded only now, because its code needs Next.js to be running.
  const { postWaiting } = await import("./forum");
  const [posted, locked] = [await postWaiting(), await lockQuietThreads()];
  await expireWanted();
  await settleBoosters();
  await (await import("./npcs/office")).sweepNpcs();
  // Everybody in play gets a phone, whoever missed out on theirs included. After that it is only tidying up.
  const { settlePhones } = await import("./phone/accounts");
  const phones = await settlePhones();
  await (await import("./phone/statuses")).sweepStatuses();
  await (await import("./phone/images")).sweepPhotos();
  // The comic rack: comics nobody came back for, pictures nobody used, and the votes of the month that is over.
  await (await import("./comics/runs")).sweepRuns();
  await (await import("./comics/pictures")).sweepPictures();
  await (await import("./comics/prizes")).settleMonths();
  // The Atlas: who holds what, in case anything was missed, and notices that are over.
  await (await import("./atlas/territory")).sweepAtlas();
  await db.draft.deleteMany({ where: { savedAt: { lt: new Date(Date.now() - DRAFT_DAYS * DAY) } } });
  if (phones) console.log(`Jobs: switched ${phones} phones on or off.`);
  if (posted || locked) console.log(`Jobs: put up ${posted} waiting posts and pictures, locked ${locked} quiet threads.`);
  return { posted, locked };
}
