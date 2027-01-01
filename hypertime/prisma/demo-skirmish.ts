import { db } from "../lib/db";
import { act, beginSkirmish, joinSkirmish, openSkirmish } from "../lib/skirmish/fights";
import type { Viewer } from "../lib/roles";

type Person = { viewer: Viewer; characterId: string };

/** Two skirmishes to look at: one in its second round, and one that still has room. */
export async function demoSkirmishes({ bruce, diana, clark, arthur, john }: Record<"bruce" | "diana" | "clark" | "arthur" | "john", Person>) {
  const rules = { roomA: 2, roomB: 2, join: "OPEN" as const, allReady: false, hours: 24, limit: 10, friendlyFire: false };
  const night = await openSkirmish(bruce.viewer, {
    ...rules,
    nameA: "Contingency",
    nameB: "Worlds’ Finest",
    place: {
      title: "Sparring night on the Watchtower",
      category: "watchtower",
      content: "Bruce had booked the training deck for an hour and the medical bay for the hour after it, which told everybody all they needed to know about the evening.\n\n\"Two against two,\" he said. \"Nothing leaves this room. Nobody holds back.\" He looked at Clark when he said it. \"*Almost* nobody holds back.\"",
    },
    characterId: bruce.characterId,
    npcs: [],
    invites: [],
  });
  await joinSkirmish(diana.viewer, night.id, { characterId: diana.characterId, side: "A" });
  await joinSkirmish(clark.viewer, night.id, { characterId: clark.characterId, side: "B" });
  await joinSkirmish(arthur.viewer, night.id, { characterId: arthur.characterId, side: "B" });
  await beginSkirmish(bruce.viewer, night.id);

  const rows = await db.ability.findMany({ where: { characterId: { in: [bruce.characterId, diana.characterId, clark.characterId, arthur.characterId] } } });
  const ab = (name: string, on?: string[]) => ({ type: "ability" as const, abilityId: rows.find((a) => a.name === name)!.id, ...(on && { on }) });
  const move = (who: Person, round: number, side: "A" | "B", action: Parameters<typeof act>[2]["action"], narration = "") => act(who.viewer, night.id, { characterId: who.characterId, round, side, action, narration });
  await move(clark, 1, "B", ab("Heat vision", [diana.characterId]), "\"Sorry,\" said Clark, and meant it, and the deck plating under Diana’s boots went the colour of a sunrise.");
  await move(diana, 1, "A", ab("Lasso of Truth", [clark.characterId]), "She came through it with her arms crossed in front of her face and the lasso already in the air.\n\n\"Do not be sorry,\" she told him. \"Be *quicker*.\"");
  await move(arthur, 1, "B", { type: "strike", on: bruce.characterId });
  await move(bruce, 1, "A", ab("Field kit", [diana.characterId]), "He was not where Arthur’s fist went. He was beside Diana, with something cold and blue in a spray can and no expression whatsoever.\n\n\"Left shoulder,\" he said. \"Hold still.\"");
  await move(clark, 2, "B", ab("Stand behind me", [arthur.characterId]), "Clark looked at the can, and at Bruce, and took one long step to the left until he was standing in front of Arthur.");

  await openSkirmish(john.viewer, {
    ...rules,
    roomA: 3,
    roomB: 3,
    nameA: "Green Lanterns",
    nameB: "Anybody brave enough",
    hours: null,
    place: {
      title: "Yellow paint and bad ideas",
      category: "oa",
      content: "Somebody had painted the training hall yellow.\n\n\"It is an *exercise*,\" John explained, to a room full of people who were visibly going over their options. \"You will not always get to pick the room.\" He set his helmet down on the one green tile he had left in the middle of the floor. \"We take all comers. Who is on the other side?\"",
    },
    characterId: john.characterId,
    npcs: [],
    invites: [],
  });
}
