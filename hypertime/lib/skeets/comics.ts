import type { EmbedBuilder } from "discord.js";
import { readable } from "../comics/access";
import { coverSelect, showCover } from "../comics/covers";
import type { ComicQueue } from "../comics/desk";
import { readHref } from "../comics/issues";
import { genresOf, monthName, RATINGS, RUN_STATUS, RUN_TYPES } from "../comics/kinds";
import { db } from "../db";
import type { Prisma } from "../../generated/prisma/client";
import { at, button, COLOR, embed, link, reviewButtons, row, withPicture } from "./cards";
import { clip, count, plain } from "./text";

/** The comic rack on Discord: what is new, who won the month, and what waits for a moderator. */

export const comicSelect = {
  id: true, title: true, subtitle: true, blurb: true, type: true, status: true, codeRating: true, tags: true, wordCount: true, newestAt: true,
  owner: { select: { username: true } },
  cover: { select: coverSelect },
  issues: { where: readable, orderBy: { issueNumber: "desc" }, select: { id: true, issueNumber: true, title: true, cover: { select: coverSelect } } },
} satisfies Prisma.ComicRunSelect;
export type Comic = Prisma.ComicRunGetPayload<{ select: typeof comicSelect }>;

const page = (id: string) => `/comics/runs/${id}`;
/** Everybody in a channel sees the same card, so it only ever holds what a guest may see. */
const poster = (e: EmbedBuilder, src: string | null | undefined) => (src ? e.setImage(at(src)) : e);
const coverOf = (c: Comic, issue?: Comic["issues"][number]) => (showCover(issue?.cover, null) ?? showCover(c.cover, null))?.src;

/** The first time a comic is on the rack, and every issue after that. */
export function comicCard(c: Comic, first: boolean) {
  const latest = c.issues[0];
  const adult = c.codeRating === "ADULTS_ONLY";
  const kind = `${RUN_TYPES[c.type].name} by **${plain(c.owner.username)}**`;
  const e = embed(first ? plain(c.title) : `${plain(c.title)} #${latest.issueNumber}`, COLOR.red).setURL(at(page(c.id)));
  if (adult) e.setDescription(`${kind}\n\nRated **${RATINGS.ADULTS_ONLY.name}**. The website asks whether you are 18 before it opens.`);
  else
    poster(
      e.setDescription([kind, !first && latest.title && `**${plain(latest.title)}**`, first && plain(clip(c.blurb.replace(/\s+/g, " ").trim(), 700))].filter(Boolean).join("\n\n")).setFooter({ text: [RATINGS[c.codeRating].name, first && count(c.issues.length, "issue"), ...(first ? genresOf(c.tags).slice(0, 4) : [])].filter(Boolean).join(" · ") }),
      coverOf(c, first ? undefined : latest),
    );
  return { embeds: [e], components: [row(link(adult ? page(c.id) : readHref(c.id, first ? c.issues.at(-1)!.issueNumber : latest.issueNumber), "Read it"), button(`comic:pull:${c.id}`, "Follow it"), ...(first && !adult ? [link(page(c.id), "See its page")] : []))] };
}

/** One comic, for whoever asks about it. */
export function lookCard(c: Comic, pulls: number) {
  const list = c.issues.slice(0, 8).map((i) => `**[#${i.issueNumber}${i.title ? ` ${plain(i.title)}` : ""}](${at(readHref(c.id, i.issueNumber))})**`);
  const e = embed(plain(c.title), COLOR.red)
    .setURL(at(page(c.id)))
    .setAuthor({ name: `${RUN_TYPES[c.type].name}, ${c.status === "ONGOING" ? "still going" : RUN_STATUS[c.status].name.toLowerCase()}` })
    .setDescription([c.subtitle && `*${plain(c.subtitle)}*`, plain(clip(c.blurb.replace(/\s+/g, " ").trim(), 1200)), `By **${plain(c.owner.username)}**${pulls > 0 ? `. ${count(pulls, "reader")} on the pull list` : ""}.`].filter(Boolean).join("\n\n"))
    .addFields({ name: "Issues", value: list.length ? clip(`${list.join("\n")}${c.issues.length > list.length ? `\nand ${count(c.issues.length - list.length, "earlier issue")}` : ""}`, 1024) : "None yet." })
    .setFooter({ text: [RATINGS[c.codeRating].name, ...genresOf(c.tags).slice(0, 4)].join(" · ") });
  return { embeds: [withPicture(e, coverOf(c))], components: [row(...(c.issues.length ? [link(readHref(c.id, c.issues.at(-1)!.issueNumber), "Read it")] : []), button(`comic:pull:${c.id}`, "Follow it"), link(page(c.id), "Open its page"))] };
}

export type MonthWinner = { kind: "COVER" | "LETTER"; month: string; title: string; username: string; votes: number; cover: string | null; words: string | null; runId: string | null };
/** The votes of a month, counted. */
export function monthCard(month: string, list: MonthWinner[]) {
  const cover = list.find((w) => w.kind === "COVER");
  const letter = list.find((w) => w.kind === "LETTER");
  const e = embed(cover ? `Cover of the Month: ${plain(cover.title)}` : "Letter of the Month").setURL(at("/comics/cover-of-the-month")).setAuthor({ name: monthName(month) });
  if (cover) poster(e.setDescription(`By **${plain(cover.username)}**, with ${count(cover.votes, "vote")}.`), cover.cover);
  if (letter) {
    const text = `${letter.words ? `> ${plain(clip(letter.words.replace(/\s+/g, " ").trim(), 500))}\n` : ""}**${plain(letter.username)}**, about ${plain(letter.title)}. ${count(letter.votes, "vote")}.`;
    if (cover) e.addFields({ name: "Letter of the Month", value: text });
    else e.setDescription(text);
  }
  return { embeds: [e], components: [row(...(cover?.runId ? [link(page(cover.runId), "Open the comic")] : []), link("/comics/cover-of-the-month", "Vote for this month"))] };
}

// ---- For moderators

const since = (d: Date) => `<t:${Math.floor(d.getTime() / 1000)}:R>`;
const ART: Record<ComicQueue["pictures"][number]["use"], string> = { COVER: "a cover", SPLASH: "a splash page", PIN_UP: "a pin-up", AD: "an ad", SOAPBOX: "a soapbox column", LOGO: "an imprint’s logo" };
export function runReview(r: ComicQueue["runs"][number]) {
  const issues = r.issues.map((i) => `**#${i.issueNumber}** [${plain(i.title || i.thread.title)}](${at(`/threads/${i.thread.id}`)}), ${count(i.wordCount, "word")}`);
  const e = embed(plain(r.title), COLOR.blue)
    .setURL(at(page(r.id)))
    .setAuthor({ name: `${RUN_TYPES[r.type].name} for the comic rack, rated ${RATINGS[r.codeRating].name}` })
    .setDescription(`Sent in by **${plain(r.owner.username)}**${r.submittedAt ? ` ${since(r.submittedAt)}` : ""}.\n\n${plain(clip(r.blurb, 2000))}${r.cover?.waiting ? "\n\nIts cover goes up together with it." : ""}`)
    .addFields({ name: count(r.issueCount, "issue"), value: clip(issues.join("\n") || "None", 1024) });
  if (r.soapboxBody) e.addFields({ name: `Soapbox${r.soapboxTitle ? `: ${plain(clip(r.soapboxTitle, 80))}` : ""}`, value: plain(clip(r.soapboxBody, 900)) });
  return { embeds: [r.cover?.src ? withPicture(e, r.cover.src) : e], components: [reviewButtons("COMIC_RUN", r.id, r.updatedAt, "/moderation?tab=comics")] };
}
export function pictureReview(p: ComicQueue["pictures"][number]) {
  const e = embed(p.alt ? plain(p.alt) : "A picture for the comic rack", COLOR.blue)
    .setURL(at("/moderation?tab=comic-art"))
    .setAuthor({ name: `Picture for ${ART[p.use]}` })
    .setDescription(`Sent in by **${plain(p.owner.username)}** ${since(p.createdAt)}. Nobody else sees it until you say yes.`);
  return { embeds: [poster(e, p.file)], components: [reviewButtons("COMIC_COVER", p.id, p.updatedAt, "/moderation?tab=comic-art")] };
}
export function adReview(a: ComicQueue["ads"][number]) {
  const e = embed(plain(a.headline), COLOR.blue)
    .setURL(at("/moderation?tab=comic-art"))
    .setAuthor({ name: `Ad in ${clip(a.run.title, 100)}` })
    .setDescription(`Sent in by **${plain(a.run.owner.username)}** ${since(a.createdAt)}.${a.body ? `\n\n${plain(clip(a.body, 2000))}` : ""}`);
  return { embeds: [poster(e, a.picture?.file)], components: [reviewButtons("COMIC_AD", a.id, a.updatedAt, "/moderation?tab=comic-art")] };
}
export function noPrizeReview(n: ComicQueue["noPrizes"][number]) {
  const e = embed(`A mistake in ${plain(n.run.title)}${n.issue ? ` #${n.issue.issueNumber}` : ""}?`, COLOR.blue)
    .setURL(at(n.issue ? readHref(n.run.id, n.issue.issueNumber) : page(n.run.id)))
    .setAuthor({ name: "Report for a No-Prize" })
    .setDescription(`Found by **${plain(n.reporter.username)}** ${since(n.createdAt)}.\n\n${plain(clip(n.description, 1800))}\n\nApprove it if they are right, and they win.`);
  if (n.explanation) e.addFields({ name: "Why it is not a mistake at all", value: plain(clip(n.explanation, 1000)) });
  return { embeds: [e], components: [reviewButtons("NO_PRIZE", n.id, n.createdAt, "/moderation?tab=no-prizes")] };
}
/** Whether something from the rack still waits. Null when it is not from there. */
export async function comicPending(type: string, id: string) {
  const waiting = { where: { id, moderationStatus: "PENDING" as const } };
  if (type === "COMIC_RUN") return (await db.comicRun.count({ where: { id, status: "SUBMITTED", deletedAt: null } })) > 0;
  if (type === "COMIC_COVER") return (await db.comicPicture.count(waiting)) > 0;
  if (type === "COMIC_AD") return (await db.comicHouseAd.count(waiting)) > 0;
  if (type === "NO_PRIZE") return (await db.comicNoPrize.count({ where: { id, status: "SUBMITTED" } })) > 0;
  return null;
}
