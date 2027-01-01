import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { CharacterForm } from "@/components/characters/character-form";
import { PageHeader } from "@/components/page-header";
import { pickStats, toAttributeKey } from "@/lib/attributes";
import { characterFormData, getCharacter, pointCap } from "@/lib/characters";
import { getRanks } from "@/lib/economy";
import { npcFormData } from "@/lib/npcs/cast";
import { readResistances, readWeaknesses } from "@/lib/powers";
import { readMove } from "@/lib/support";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Edit character" };

export default async function EditCharacterPage({ params }: PageProps<"/characters/[id]/edit">) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/characters/${id}/edit`)}`);
  if (viewer.needsConfirm) redirect("/confirm");
  const c = z.uuid().safeParse(id).success ? await getCharacter(id, viewer) : null;
  if (!c?.keeps || c.droppedAt) notFound();
  const free = readResistances(c.resistances).find((r) => r.from === "sheet");
  const [ranks, data, cast] = await Promise.all([getRanks(), characterFormData(viewer.id, c.id), c.isNpc ? npcFormData(viewer, c.id) : undefined]);

  return (
    <div className="page pb-16">
      <PageHeader title={`Edit ${c.alias || c.name}`}>{c.isNpc ? (c.moderationStatus === "DENIED" ? c.modComment : c.approved ? "Whatever you save counts at once." : "A moderator still has to read this sheet.") : c.approved ? "Saving sends the sheet back to the moderators. The character cannot post or fight until they approve it." : c.modComment}</PageHeader>
      <CharacterForm
        characterId={c.id}
        cast={cast}
        admin={viewer.role === "ADMIN"}
        // A canon character who was turned down gave their slot back.
        holdsPlace={c.isNpc ? c.moderationStatus !== "DENIED" : c.kind === "ORIGINAL" || c.claimedAs !== null || c.moderationStatus !== "DENIED"}
        pointCap={pointCap(ranks, c.stats.total)}
        defaults={{
          npc: c.isNpc,
          forForum: c.isSystemNpc,
          name: c.name,
          kind: c.kind,
          alias: c.alias ?? "",
          species: c.species ?? "",
          factionIds: c.memberships.map((m) => m.factionId),
          backstory: c.backstory,
          portraitUrl: c.portraitUrl,
          stats: pickStats(c.stats),
          scale: c.scaleAsk && !c.approved ? c.scaleAsk.scale : c.stats.scale,
          restraint: c.restraint,
          abilities: c.abilities.map((a) => ({ name: a.name, description: a.description, type: a.type, attribute: toAttributeKey(a.attribute), cost: a.cost, cooldown: a.cooldown, ...readMove(a) })),
          weaknesses: readWeaknesses(c.weaknesses),
          resistance: free ? { type: free.type, origin: free.origin } : null,
          cosmetics: c.cosmetics.map((x) => x.itemId),
        }}
        {...data}
      />
    </div>
  );
}
