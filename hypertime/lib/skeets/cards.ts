import { readDesign } from "../cards/design";
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, type MessageActionRowComponentBuilder } from "discord.js";
import type { CharacterSheet } from "../characters";
import { abilityEffect, type AbilityKind } from "../ability-text";
import { toAttributeKey } from "../attributes";
import type { CombatLog, TurnEvent } from "../combat-engine";
import { tierName } from "../boosters/perks";
import { immunityName } from "../immunity";
import { suggestion } from "../scale/canon";
import type { Spent } from "../scale/deeds";
import type { GapLog } from "../scale/gap";
import { SCALE, scaleName } from "../scale/rules";
import { gapTitle, scaleEvent, spentLine } from "../scale/words";
import { DAMAGE, extraOf, immunityLine, powersOf, readStatuses, resistanceLine, STATUS, statusName, staysOn, weaknessLine } from "../powers";
import type { Queue } from "../moderation-queue";
import { isMove } from "../stats";
import { readMove, twistOf, type SupportFields } from "../support";
import { mendingEvent, supportLine } from "../support-words";
import { rangeWords } from "../npcs/limits";
import { siteUrl } from "../site-url";
import { teamLine } from "../teams";
import { FIXED_POINT_WORDS, fixedPointWarning, years, type StreamEra } from "../timeline/stream";
import type { Wanted } from "../wanted";
import { recordWords } from "../skirmish/words";
import { bar, clip, count, excerpt, plain, statBars, toDiscord } from "./text";

export const COLOR = { gold: 0xffc629, blue: 0x2f8bff, green: 0x26c268, red: 0xe0263f, quiet: 0x7d8bb8 } as const;

export type Row = ActionRowBuilder<MessageActionRowComponentBuilder>;
export type Card = { content?: string; embeds?: EmbedBuilder[]; components?: Row[] };

export const row = (...parts: MessageActionRowComponentBuilder[]): Row => new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(...parts);
export const button = (id: string, label: string, style: ButtonStyle = ButtonStyle.Secondary, disabled = false) => new ButtonBuilder().setCustomId(id).setLabel(clip(label, 80)).setStyle(style).setDisabled(disabled);
export const link = (href: string, label: string) => new ButtonBuilder().setURL(at(href)).setLabel(label).setStyle(ButtonStyle.Link);
export const at = (href: string) => (href.startsWith("/") ? siteUrl() + href : href);

export const embed = (title: string, color: number = COLOR.gold) => new EmbedBuilder().setTitle(clip(title, 256)).setColor(color);
export const withPicture = (e: EmbedBuilder, url: string | null | undefined) => (url ? e.setThumbnail(at(url)) : e);

export const calledBy = (c: { name: string; alias: string | null }) => c.alias || c.name;
export const hex = (color: string | null | undefined, fallback: number = COLOR.gold) => (color && /^#[0-9a-f]{6}$/i.test(color) ? parseInt(color.slice(1), 16) : fallback);

type Ability = { name: string; description: string; type: AbilityKind; attribute: string; cost: number; cooldown: number; damageType: string | null; extra: string | null; origin: string; sources: string[] } & SupportFields;
const abilityLine = (a: Ability) => {
  const make = readMove(a);
  const more = isMove(a) ? [(extraOf(make.extra) ?? twistOf(make.twist))?.label, make.sources.length > 0 && `made of ${make.sources.map(plain).join(" and ")}`, make.origin === "gear" && "from gear"].filter(Boolean) : [];
  return `**${plain(a.name)}**. ${abilityEffect({ ...a, ...make, attribute: toAttributeKey(a.attribute) })}${more.length ? `. ${more.join(", ")}` : ""}`;
};
/** A field may hold 1,024 characters. The numbers go in first, and the descriptions share what is left, if it is worth having. */
export const abilityList = (abilities: Ability[]) => {
  const lines = abilities.map(abilityLine);
  const room = Math.floor((1000 - lines.join("\n").length) / abilities.length) - 1;
  return lines.map((line, i) => (room >= 30 ? `${line}\n${clip(excerpt(abilities[i].description, room), room)}` : line)).join("\n");
};

/** Weaknesses first, then whatever does less to them. */
const powerLines = ({ weaknesses, resistances, immunity }: ReturnType<typeof powersOf>) => [...weaknesses.map((w) => `🔻 ${plain(weaknessLine(w))}`), ...resistances.map((r) => `🛡️ ${resistanceLine(r)}`), ...(immunity ? [`💠 ${plain(immunityLine(immunity))}`] : [])];
export const immunityWords = (r: { kind: string; subject: string; weakness: string; grantedBy: { username: string } | null; reviewedBy: { username: string } | null }) =>
  `${plain(immunityName(r))}. In return, weak to **${plain(r.weakness)}**.\nAgreed by ${[r.grantedBy, r.reviewedBy].map((u) => (u ? plain(u.username) : "somebody who left")).join(" and ")}.`;

export function sheetCard(c: CharacterSheet) {
  const teams = c.memberships.map((m) => m.faction);
  // The card somebody designed on the website sets the colour here too, and lends its title and quote.
  const look = c.looks[0] && readDesign(c.looks[0].design);
  const words = look && [look.title && `**${plain(look.title)}**`, look.quote && `*“${plain(look.quote)}”*`].filter(Boolean).join("\n");
  const e = embed(plain(calledBy(c)), hex(look?.accent ?? teams[0]?.color))
    .setURL(at(`/characters/${c.id}`))
    .setDescription(`${c.isNpc ? `${c.alias ? `${plain(c.name)}. ` : ""}${c.isSystemNpc ? "An NPC of the forum. Anybody can write as them." : `An NPC of **${plain(c.user.username)}**`}` : `${c.alias ? `${plain(c.name)}, played` : "Played"} by **${plain(c.user.username)}**`}${teams.length > 0 ? `\n${plain(teamLine(teams.map((t) => t.name)))}` : ""}${words ? `\n${words}` : ""}\n${statBars(c.stats)}`)
    .addFields(
      { name: "Rank", value: `${c.rank.rankName}\n${count(c.stats.total, "point")}`, inline: true },
      { name: "Scale", value: `${scaleName(c.stats.scale)}\n${c.stats.might} might${c.place ? `, #${c.place}` : c.approved && c.unranked ? "\nBeyond the ranking" : ""}`, inline: true },
      { name: "In a fight", value: `${c.hp} HP\n${c.energyPool} energy`, inline: true },
      { name: "Record", value: `${count(c.record.wins, "win")}\n${count(c.record.losses, "loss", "losses")}${c.skirmishWins + c.skirmishLosses > 0 ? `\nSkirmishes: ${recordWords(c.skirmishWins, c.skirmishLosses)}` : ""}`, inline: true },
    );
  if (c.abilities.length) e.addFields({ name: "Abilities", value: clip(abilityList(c.abilities), 1024) });
  const powers = powerLines(c.powers);
  if (powers.length) e.addFields({ name: "Weaknesses", value: clip(powers.join("\n"), 1024) });
  if (c.cosmetics.length) e.addFields({ name: "Wearing", value: clip(c.cosmetics.map((x) => plain(x.item.name)).join(", "), 1024) });
  if (!c.approved) e.setFooter({ text: c.droppedAt ? (c.isNpc ? "Deleted" : "No longer in play") : c.moderationStatus === "PENDING" ? "Waiting for a moderator. Only you can see this." : "Needs changes. Only you can see this." });
  return withPicture(e, c.portraitUrl);
}

// ---- The review queue

const LONG = 3200;
const cutShort = (text: string) => (text.length > LONG ? "\n\n**This is cut short.** Read the rest on the website before you decide." : "");
const waiting = (at: Date) => `<t:${Math.floor(at.getTime() / 1000)}:R>`;

export const reviewButtons = (type: "CHARACTER" | "CODEX" | "IMMUNITY" | "SCALE" | "TIMELINE_EVENT" | "THREAT_FILE" | "COMIC_RUN" | "COMIC_COVER" | "COMIC_AD" | "NO_PRIZE" | "MAP_PIN", id: string, seen: Date, href: string) =>
  row(button(`rv:approve:${type}:${id}:${seen.getTime()}`, "Approve", ButtonStyle.Success), button(`rv:deny:${type}:${id}:${seen.getTime()}`, "Deny", ButtonStyle.Danger), link(href, "Open on the website"));

/** Boosters are read sooner, so their cards say so. */
const fromBooster = (tier: number, what: string) => (tier > 0 ? `§ Booster ${tierName(tier)}. ${what}` : what);

export type Rivals = { holder: string | null; others: number };

/** How strong an NPC is, next to what its player can have. */
const fitOf = (c: Queue["npcs"][number]) => {
  if (!c.strongest || !c.range) return `❌ ${plain(c.user.username)} has no approved character.`;
  return `${c.fits ? "✅" : "❌"} ${c.stats?.total ?? 0} points, and it can be ${rangeWords(c.range)}. Their strongest is ${plain(c.strongest.name)}, with ${c.strongest.total}.`;
};
export const npcReview = (c: Queue["npcs"][number]) => sheetReview(c, "NPC", [{ name: "Strength", value: fitOf(c) }], "/moderation?tab=npcs");
export const characterReview = (c: Queue["characters"][number], rivals: Rivals) => {
  const notes = [rivals.holder && `Already played by **${plain(rivals.holder)}**.`, rivals.others > 0 && `${count(rivals.others, "other person has", "other people have")} tried out for the same character. Vote in casting first.`].filter(Boolean);
  return sheetReview(c, "character", notes.length > 0 ? [{ name: "⚠️ Anomaly detected", value: notes.join("\n") }] : [], "/moderation?tab=characters");
};

/** Somebody whose scale is a whole step away from where the built-in list has them deserves a second look. */
const sizeCheck = (c: Queue["characters"][number]) => {
  const usual = suggestion(c);
  return usual && c.stats && Math.abs(usual.scale - c.stats.scale) >= SCALE.underdog ? [{ name: "Scale", value: `${plain(usual.as)} usually stands at **${scaleName(usual.scale)}**. Ask yourself whether this fits.` }] : [];
};

function sheetReview(c: Queue["characters"][number], what: "character" | "NPC", more: { name: string; value: string }[], href: string) {
  const text = toDiscord(c.backstory, siteUrl());
  const e = embed(plain(calledBy(c)), COLOR.blue)
    .setURL(at(`/characters/${c.id}`))
    .setAuthor({ name: fromBooster(c.user.boosterTier, c.reviewedSheet ? `${what === "NPC" ? what : "Character"}, edited and sent in again` : `New ${what}`) })
    .setDescription(`${c.alias ? `${plain(c.name)}. ` : ""}${what === "NPC" ? "Supporting cast" : c.kind === "CANON" ? "Canon" : "Original"}${c.species ? `, ${plain(c.species)}` : ""}. Sent in by **${plain(c.user.username)}** ${waiting(c.submittedAt)}.\n\n${clip(text, LONG)}${cutShort(text)}`);
  if (c.stats) e.addFields({ name: `${c.stats.total} points, ${c.stats.rank}, ${scaleName(c.stats.scale)}`, value: statBars(c.stats) }, ...sizeCheck(c));
  if (c.abilities.length) e.addFields({ name: "Abilities", value: clip(abilityList(c.abilities), 1024) });
  const powers = powerLines(powersOf(c));
  if (powers.length) e.addFields({ name: "Weaknesses", value: clip(powers.join("\n"), 1024) });
  if (c.memberships.length > 0) e.addFields({ name: c.memberships.length > 1 ? "Teams" : "Team", value: plain(teamLine(c.memberships.map((m) => m.faction.name))) });
  if (c.lastRequest) e.addFields({ name: "What was asked for last time", value: clip(plain(c.lastRequest), 700) });
  if (more.length > 0) e.addFields(more);
  return { embeds: [withPicture(e, c.portraitUrl)], components: [reviewButtons("CHARACTER", c.id, c.updatedAt, href)] };
}

export function codexReview(c: Queue["codex"][number]) {
  const e = embed(plain(c.title), COLOR.blue)
    .setURL(at(`/codex/${c.id}`))
    .setAuthor({ name: `Codex entry, ${c.category.toLowerCase()}` })
    .setDescription(`Imported by **${plain(c.importedBy?.username ?? "someone who left")}** ${waiting(c.createdAt)}.\n\n${clip(plain(c.summary) || "No summary.", 1200)}`);
  return { embeds: [e], components: [reviewButtons("CODEX", c.id, c.createdAt, "/moderation?tab=codex")] };
}

/** Somebody in play who would like another scale. One yes is enough. */
export function scaleReview(r: Queue["scales"][number]) {
  const e = embed(`${plain(calledBy(r))}: ${scaleName(r.stats.scale)} to ${scaleName(r.scaleAsk)}`, COLOR.blue)
    .setURL(at("/moderation?tab=scales"))
    .setAuthor({ name: "Scale request" })
    .setDescription(`Asked for by **${plain(r.user.username)}** ${waiting(r.scaleAskAt)}.\n\n${clip(plain(r.scaleAskWhy || "They did not say why."), 1500)}`)
    .addFields({ name: "On the built-in list", value: r.usual ? `${plain(r.usual.as)} usually stands at **${scaleName(r.usual.scale)}**` : "Nobody by this name, so go by their story" });
  return { embeds: [withPicture(e, r.portraitUrl)], components: [reviewButtons("SCALE", r.id, r.scaleAskAt, "/moderation?tab=scales")] };
}

/** The first yes leaves this waiting, with whoever said it on the card. */
export function immunityReview(r: Queue["immunities"][number]) {
  const e = embed(`${plain(calledBy(r.character))}: ${plain(immunityName(r))}`, COLOR.blue)
    .setURL(at("/moderation?tab=immunity"))
    .setAuthor({ name: `Immunity request, ${r.status === "GRANTED" ? "1 of 2" : "0 of 2"} agreed` })
    .setDescription(`Asked for by **${plain(r.character.user.username)}** ${waiting(r.createdAt)}.\n\n${clip(plain(r.reason), 1500)}`)
    .addFields({ name: `In return, weak to ${clip(plain(r.weakness), 60)}`, value: clip(plain(r.weaknessReason), 700) });
  const now = powerLines(powersOf({ ...r.character, immunities: [] }));
  if (now.length) e.addFields({ name: "On the sheet now", value: clip(now.join("\n"), 1024) });
  if (r.status === "GRANTED") e.addFields({ name: "Needs one more", value: `**${plain(r.grantedBy?.username ?? "Somebody who left")}** said yes. The second yes has to come from somebody else.` });
  return { embeds: [withPicture(e, r.character.portraitUrl)], components: [reviewButtons("IMMUNITY", r.id, r.createdAt, "/moderation?tab=immunity")] };
}

export function eventReview(e: Queue["events"][number]) {
  const text = toDiscord(e.description, siteUrl());
  const card = embed(plain(e.title), COLOR.blue)
    .setURL(at(`/timeline#event-${e.id}`))
    .setAuthor({ name: fromBooster(e.author.boosterTier, e.lastRequest ? "Event for the Time Stream, sent in again" : "Event for the Time Stream") })
    .setDescription(`Sent in by **${plain(e.author.username)}** ${waiting(e.updatedAt)}.\n\n${clip(text, LONG)}${cutShort(text)}`)
    .addFields({ name: `${plain(e.era.name)}, years ${years(e.era)}`, value: [e.before ? `after *${plain(e.before.title)}*` : "at the start of the era", `**${plain(e.title)}**${e.dateLabel ? `, ${plain(e.dateLabel)}` : ""}`, e.after ? `before *${plain(e.after.title)}*` : "with nothing after it yet"].join("\n") });
  if (e.characters.length) card.addFields({ name: "Characters", value: clip(e.characters.map((c) => plain(c.name)).join(", "), 1024) });
  if (e.causedBy) card.addFields({ name: "Caused by", value: `[${plain(e.causedBy.title)}](${at(`/timeline#event-${e.causedBy.id}`)})` });
  if (e.thread) card.addFields({ name: "Told in", value: `[${plain(e.thread.title)}](${at(`/threads/${e.thread.id}`)})` });
  if (e.fixedPoints.length) card.addFields({ name: "⚠️ Anomaly detected", value: clip(plain(fixedPointWarning(e.fixedPoints)), 1024) });
  if (e.lastRequest) card.addFields({ name: "What was asked for last time", value: clip(plain(e.lastRequest), 700) });
  return { embeds: [withPicture(card, e.characters[0]?.portraitUrl)], components: [reviewButtons("TIMELINE_EVENT", e.id, e.updatedAt, "/moderation?tab=timeline")] };
}

/** For the news channel: a Fixed Point is on the line. */
export function fixedPointCard(e: { id: string; title: string; description: string; dateLabel: string | null; era: Pick<StreamEra, "name" | "startYear" | "endYear">; author: { username: string } }) {
  return {
    embeds: [
      embed(`⭐ ${plain(e.title)}`, COLOR.gold)
        .setURL(at(`/timeline#event-${e.id}`))
        .setAuthor({ name: FIXED_POINT_WORDS })
        .setDescription(excerpt(e.description, 600))
        .setFooter({ text: [`${e.era.name}, years ${years(e.era)}`, e.dateLabel, `Written by ${e.author.username}`].filter(Boolean).join(" · ") }),
    ],
    components: [row(link(`/timeline#event-${e.id}`, "See it on the Time Stream"))],
  };
}

// ---- Threads and fights

export type FeedThread = { id: string; title: string; locked: boolean; /** How its author closed it. */ ending: string | null; board: string; author: string; speaker: string | null; portrait: string | null; content: string; color: string | null; replies: number; latest: string | null };

export function threadCard(t: FeedThread): Card {
  const e = embed(plain(t.title), hex(t.color, COLOR.blue))
    .setURL(at(`/threads/${t.id}`))
    .setAuthor({ name: `${t.speaker ?? t.author} in ${t.board}` })
    .setDescription(excerpt(t.content, 300) || "Pictures only. Open it to see.")
    .setFooter({ text: [t.replies ? count(t.replies, "reply", "replies") : "No replies yet", t.latest && `latest from ${t.latest}`, t.locked && (t.ending === "THE_END" ? "the end" : t.ending === "CONTINUED" ? "to be continued" : "locked")].filter(Boolean).join(", ") });
  return { embeds: [withPicture(e, t.portrait)], components: [row(link(`/threads/${t.id}`, t.locked ? "Read it" : "Read and reply"))] };
}

export const playLink = (name: string) => `/characters/new?as=${encodeURIComponent(name)}`;

export function wantedCard(w: Wanted): Card {
  const wishes = w.wishes.slice(0, 8).map((wish) => `**${plain(wish.user.username)}**${wish.note ? `: ${plain(wish.note)}` : " would like to see them"}`);
  if (w.wishes.length > 8) wishes.push(`and ${w.wishes.length - 8} more`);
  return { embeds: [embed(`Wanted: ${plain(w.name)}`).setURL(at("/wanted")).setDescription(wishes.join("\n"))], components: [row(link(playLink(w.name), "Play them"), button(`wanted:too:${w.key}`, "I want them too"))] };
}

export type Corner = { characterId: string; name: string; hp: number; maxHp: number; energy: number; maxEnergy: number; defending?: boolean; statuses?: unknown };
export const cornerField = (f: Corner, mark = "") => ({
  name: `${mark}${clip(f.name, 80)}`,
  value: `${bar(f.hp, f.maxHp)} ${f.hp}/${f.maxHp} HP\n${bar(f.energy, f.maxEnergy)} ${f.energy}/${f.maxEnergy} energy${f.defending ? "\nOn guard" : ""}${readStatuses(f.statuses).map((s) => `\n${statusName(s)}${staysOn(s) ? "" : `, ${count(s.turns, "turn")}`}`).join("")}`,
  inline: true,
});

/** What else happened on a turn, in a few words. */
export function aside(e: TurnEvent): string | null {
  if (e.type === "time") return "Time ran out.";
  if (e.type === "regrow" || e.type === "unfocused") return plain(mendingEvent(e));
  if (e.type === "tide" || e.type === "defied" || e.type === "low") return plain(scaleEvent(e));
  const who = plain(e.who);
  if (e.type === "status") return e.shrugged ? null : `${who} is ${STATUS[e.status].label.toLowerCase()}.`;
  if (e.type === "tick") return e.damage > 0 ? `${STATUS[e.status].label} took ${e.damage} more from ${who}.` : null;
  return e.type === "lost" ? `${who} lost a turn.` : null;
}

/** What size did to a hit, when it did something worth a word, and what somebody spent on it. */
export function sizeWords(gap: GapLog | null | undefined, spent?: Spent | null) {
  const title = gap && gapTitle(gap);
  return [spent && `${spentLine(spent)}.`, title && `*${plain(title)}.*`].filter(Boolean).join(" ") || null;
}

export function turnLine(log: CombatLog) {
  return [whatHappened(log), sizeWords(log.attack?.gap, log.spent), ...(log.events ?? []).map(aside)].filter(Boolean).join(" ");
}

function whatHappened(log: CombatLog) {
  const actor = `**${plain(log.actor.name)}**`;
  if (log.action === "yield") return `${actor} yielded.`;
  if (log.action === "defend") return `${actor} took a guard${log.energyRestored ? ` and got ${log.energyRestored} energy back` : ""}.`;
  if (log.action === "prepare") return `${actor} prepared for what comes next.`;
  if (log.action === "item") return `${actor} used ${plain(log.move)} and healed ${log.healed} HP.`;
  if (log.support) return plain(supportLine(log.actor.name, log.move, log.support)).replace(plain(log.actor.name), actor);
  const type = log.attack?.type ? ` ${DAMAGE[log.attack.type].label.toLowerCase()}` : "";
  const twists = (log.attack?.changes ?? []).map((c) => (c.kind === "suppressed" ? `⚠️ **SUPPRESSED** by ${plain(c.label.replace(/^Suppressed by /, ""))}` : plain(c.label)));
  return `${actor} used ${plain(log.move)} for **${log.damage}**${type} damage${twists.length ? ` (${twists.join(", ")})` : ""}.${log.shielded ? ` A shield took ${log.shielded} of it.` : ""}${log.returned ? ` ${plain(log.target.name)} got ${log.returned} HP back out of it.` : ""}${log.healed > 0 ? ` It healed them for ${log.healed}.` : ""}`;
}
