import { readFile } from "node:fs/promises";
import { db } from "../lib/db";
import type { Me } from "../lib/phone/accounts";
import { openChat, react, sendMessage } from "../lib/phone/chats";
import { createGroup } from "../lib/phone/groups";
import { savePhoto } from "../lib/phone/images";
import { addComment, createPost, follow, likePost, postSchema, vote } from "../lib/phone/pulse";
import { addStatus, answerStatus } from "../lib/phone/statuses";
import type { Viewer } from "../lib/roles";

type Cast = Record<"bruce" | "clark" | "diana" | "arthur" | "wally" | "hal", { viewer: Viewer; characterId: string }>;
const MINUTE = 60_000;

/** Fills the phones: who follows whom, a day of Pulse, a few chats and a story or two. */
export async function demoPhones(cast: Cast) {
  const phone = async ({ viewer, characterId }: Cast["bruce"]): Promise<Me> => {
    const a = await db.phoneAccount.findUniqueOrThrow({ where: { characterId }, select: { id: true, handle: true, displayName: true } });
    return { id: a.id, handle: a.handle, name: a.displayName, characterId, userId: viewer.id, viewer };
  };
  const [bruce, clark, diana, arthur, wally, hal] = await Promise.all([cast.bruce, cast.clark, cast.diana, cast.arthur, cast.wally, cast.hal].map(phone));
  const everyone = [bruce, clark, diana, arthur, wally, hal];
  for (const a of everyone) for (const b of everyone) if (a !== b && !(a === bruce && b !== clark && b !== diana)) await follow(a, b.handle, true);

  const art = async (me: Me, file: string, alt: string) => ({ id: (await savePhoto(me, new File([new Uint8Array(await readFile(`public/art/${file}.webp`))], `${file}.webp`, { type: "image/webp" }), "PHOTO")).id, alt });
  let ago = 26 * 60;
  const say = async (me: Me, content: string, more: object = {}) => {
    const post = await createPost(me, postSchema.parse({ content, ...more }));
    ago -= 70 + ((ago * 37) % 90);
    await db.pulsePost.update({ where: { id: post.id }, data: { createdAt: new Date(Date.now() - Math.max(3, ago) * MINUTE) } });
    return post;
  };
  const likes = async (id: string, ...who: Me[]) => {
    for (const w of who) await likePost(w, id, true);
  };

  const coffee = await say(wally, "Ran to Metropolis for coffee. Ran back because I forgot the coffee. #speedforce");
  await likes(coffee.id, clark, hal, diana);
  const offer = await addComment(hal, coffee.id, { content: "You could have asked. I was in orbit.", image: null });
  const tip = await addComment(clark, coffee.id, { content: "There is a very good place on 5th. You ran past it four times.", image: null });
  const regret = await addComment(wally, coffee.id, { content: "I know. I could smell it. Four times.", image: null, answers: tip.id });
  await addComment(wally, coffee.id, { content: "The last time you brought me coffee it was green.", image: null, answers: offer.id });
  await addComment(diana, coffee.id, { content: "Five. I was sitting in the window.", image: null, answers: regret.id });
  await addComment(wally, coffee.id, { content: "You waved??", image: null, answers: regret.id });
  const sunrise = await say(clark, "Early shift. The view from up here never gets old. #metropolis", { images: [await art(clark, "boards/metropolis", "Metropolis at sunrise, from above the clouds")] });
  await likes(sunrise.id, diana, wally, hal, arthur);
  await say(arthur, "To whoever dropped a shopping trolley into the Mariana Trench: I have it. We should talk.");
  const poll = await say(hal, "Settling this once and for all. Best way to travel?", { poll: { options: ["Flight", "Running", "Boom tube", "A horse, honestly"], days: 7 } });
  const [flight, running, , horse] = poll.poll!.options;
  for (const [who, option] of [[clark, flight], [hal, flight], [wally, running], [diana, horse]] as const) await vote(who, poll.poll!.id, option.id);
  const training = await say(diana, "Sparring at the Watchtower at six. Bring your own shield. @greenlantern, that does not mean one you made up on the way.", { images: [await art(diana, "boards/watchtower", "The Watchtower with Earth behind it"), await art(diana, "boards/themyscira", "The shore of Themyscira")] });
  await likes(training.id, clark, wally, arthur);
  await addComment(hal, training.id, { content: "It is a perfectly good shield.", image: null });
  const thread = await db.thread.findFirst({ where: { posts: { some: { characterId: bruce.characterId } } }, select: { id: true } });
  const night = await say(bruce, "Go home. All of you. #gotham", { threadId: thread?.id });
  await likes(night.id, diana, clark, wally, hal, arthur);
  await addComment(wally, night.id, { content: "He posted!! Everybody be cool.", image: null });
  await addComment(clark, night.id, { content: "Good night, Bruce.", image: null });
  await say(wally, "New personal best: 0.3 seconds to regret something. #speedforce #gotham", { visibility: "FRIENDS" });

  await addStatus(hal, { content: "Off world until Thursday. If the sun goes out, that was not me.", image: null, visibility: "PUBLIC", ground: "oa", font: "future" });
  const up = await addStatus(clark, { content: "Look up.", image: await art(clark, "worlds-finest", "Two heroes above the city"), visibility: "PUBLIC", ground: "metropolis" });
  const race = await addStatus(wally, { content: "Who wants to race?", image: null, visibility: "PUBLIC", ground: "speedforce", font: "splash" });
  await addStatus(wally, { content: "Never mind. I won.", image: null, visibility: "PUBLIC", ground: "#c1121f", font: "marker" });
  await answerStatus(diana, race.id, { content: "On foot, or may I bring the horse?" });
  await answerStatus(hal, up.id, { content: "Waving. Did you see?" });

  const pair = await openChat(clark, bruce.handle);
  await sendMessage(clark, pair.id, { content: "Are you coming tonight? Diana asked.", image: null });
  await sendMessage(bruce, pair.id, { content: "No.", image: null });
  await sendMessage(clark, pair.id, { content: "She said you would say that.", image: null });
  const last = await sendMessage(clark, pair.id, { content: "She also said to tell you that there will be sandwiches.", image: null });
  await react(bruce, last.id, "👍");
  const car = await openChat(wally, bruce.handle);
  await sendMessage(wally, car.id, { content: "Hypothetically, how attached are you to the left headlight of the car?", image: null });
  const league = await createGroup(clark, { participantHandles: [diana.handle, bruce.handle, wally.handle, hal.handle], name: "Definitely not a meeting", avatarImageId: null });
  await sendMessage(clark, league.id, { content: "Thursday, nine o’clock. It is a meeting. The name was Wally’s idea.", image: null });
  await sendMessage(wally, league.id, { content: "It is a great name", image: null });
  await sendMessage(wally, league.id, { content: "Can we do it at the pizza place", image: null });
  await sendMessage(diana, league.id, { content: "I second the pizza place.", image: null });
  // The news desks wrote about all of them at once, so that goes back to before the day begins.
  const news = await db.pulsePost.findMany({ where: { author: { characterId: null } }, orderBy: { createdAt: "asc" }, select: { id: true } });
  for (const [i, n] of news.entries()) await db.pulsePost.update({ where: { id: n.id }, data: { createdAt: new Date(Date.now() - (30 + (news.length - i) * 1.7) * 60 * MINUTE) } });
  // The bell on the forum belongs to the other demo data.
  await db.notification.deleteMany({ where: { type: "PHONE" } });
}
