import type { WaitingPin } from "../atlas/pins";
import { PIN_ICONS } from "../atlas/icons";
import { directory, placeHref, placeName, type Place } from "../atlas/directory";
import type { Happening } from "../atlas/happening";
import { HAPPENINGS, LONER, whereLine } from "../atlas/rules";
import type { PersonCard, PlacePage } from "../atlas/view";
import { ApiError } from "../api";
import { choice } from "./ask";
import { at, COLOR, embed, hex, link, reviewButtons, row, withPicture } from "./cards";
import { clip, count, plain, stack } from "./text";

/** The Atlas on Discord: where somebody is, who is somewhere, and addresses that wait for a moderator. */
const MARK: Record<Happening["kind"], string> = { THREAD: "🔵", BOSS: "🔴", EVENT: "🟠", CRISIS: "🔥", CUSTOM: "🟣" };
export const happeningLine = (h: Happening, where?: string | null) => `${MARK[h.kind]} ${h.href ? `**[${plain(clip(h.title, 90))}](${at(h.href)})**` : `**${plain(clip(h.title, 90))}**`}${where ? `, ${plain(where)}` : `, ${HAPPENINGS[h.kind].name.toLowerCase()}`}`;

export function personFound(p: PersonCard) {
  const e = embed(plain(p.name), hex(p.team?.color))
    .setURL(at(`/characters/${p.id}`))
    .setAuthor({ name: "The Atlas" })
    .setDescription(`**${plain(whereLine(p.where))}**${p.where.mode === "UNKNOWN" ? ". Their phone is off, or nobody has said where they are yet." : "."}`);
  if (p.home && p.where.mode !== "HOME") e.addFields({ name: "Home", value: plain(p.home), inline: true });
  if (p.scenes.length) e.addFields({ name: "In a scene", value: stack(p.scenes.map((s) => `**[${plain(clip(s.title, 80))}](${at(`/threads/${s.id}`)})**${s.place ? `, ${plain(s.place)}` : ""}`), 1000) });
  if (p.pulse) e.addFields({ name: "Last heard on Pulse", value: `${plain(p.pulse.text)}\n<t:${Math.floor(Date.parse(p.pulse.when) / 1000)}:R>` });
  return { embeds: [withPicture(e, p.face)], components: [row(link(`/maps?who=${p.id}`, "Show them on the map"), link(`/characters/${p.id}`, "Their sheet"))] };
}

export function placeFound(d: PlacePage) {
  const holder = d.place.control === LONER.slug ? "Held by nobody in particular" : d.place.control === "DISPUTED" ? "Disputed" : d.place.control ? `Held by ${d.teams.find((t) => t.slug === d.place.control)?.name ?? "a team"}` : "Nobody holds it";
  const e = embed(plain(d.place.name), hex(d.place.color))
    .setURL(at(d.place.href))
    .setAuthor({ name: d.world.parent && d.world.name !== d.place.name ? `${d.world.name}, on the Atlas` : "The Atlas" })
    .setDescription([plain(d.place.about), `**${holder}.**`].filter(Boolean).join("\n\n"));
  const names = d.people.slice(0, 18).map((p) => `[${plain(p.name)}](${at(`/characters/${p.id}`)})${p.inside ? ` (${plain(p.inside)})` : ""}`);
  e.addFields({ name: d.people.length ? `${count(d.people.length, "person", "people")} here` : "Who is here", value: names.length ? clip(`${names.join(", ")}${d.people.length > names.length ? ` and ${d.people.length - names.length} more` : ""}`, 1024) : "Nobody, as far as their phones say." });
  if (d.happening.length) e.addFields({ name: "Happening now", value: stack(d.happening.slice(0, 8).map((h) => happeningLine(h)), 1000) });
  return { embeds: [e], components: [row(link(d.place.href, "Open this place"), link(`/maps/${d.place.opens?.key ?? d.world.key}`, "Open the map"))] };
}

export function pinReview(p: WaitingPin) {
  const e = embed(plain(p.name), COLOR.blue)
    .setURL(at("/moderation?tab=maps"))
    .setAuthor({ name: `${p.boosterTier > 0 ? "§ Booster. " : ""}Address for the Atlas` })
    .setDescription(`Sent in by **${plain(p.owner?.username ?? "somebody who left")}** <t:${Math.floor(p.createdAt.getTime() / 1000)}:R>.\n\n${p.about ? plain(p.about) : "*No description.*"}`)
    .addFields({ name: "Where", value: plain(p.place ?? `Out in the open, on the map of ${p.world.name}`), inline: true }, { name: "Shown as", value: p.icon in PIN_ICONS ? PIN_ICONS[p.icon as keyof typeof PIN_ICONS] : p.icon, inline: true });
  return { embeds: [e], components: [reviewButtons("MAP_PIN", p.id, p.updatedAt, "/moderation?tab=maps")] };
}

/** Places somebody can be in, by their own name or their city’s. */
const open = async () => [...(await directory()).place.values()].filter((p) => p.kind === "PLACE" && !p.isHidden);
export async function placeChoicesFor(q: string) {
  const dir = await directory();
  const typed = q.trim().toLowerCase();
  const all = (await open()).map((p) => ({ p, name: placeName(dir, p.id)! }));
  return all.filter((x) => x.name.toLowerCase().includes(typed)).sort((a, b) => Number(!a.name.toLowerCase().startsWith(typed)) - Number(!b.name.toLowerCase().startsWith(typed))).slice(0, 25).map((x) => choice(x.name, x.p.id));
}
export async function findPlace(text: string): Promise<Place> {
  const typed = text.trim().toLowerCase();
  const dir = await directory();
  const all = await open();
  const found = all.find((p) => p.id === typed) ?? all.find((p) => p.name.toLowerCase() === typed || placeName(dir, p.id)!.toLowerCase() === typed) ?? all.find((p) => p.name.toLowerCase().includes(typed));
  if (!found) throw new ApiError(404, `There is no place called “${clip(plain(text), 60)}” on the Atlas.`);
  return found;
}
export { placeHref, placeName };
