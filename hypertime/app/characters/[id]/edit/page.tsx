import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { CharacterForm } from "@/components/characters/character-form";
import { PageHeader } from "@/components/page-header";
import { pickStats, toAttributeKey } from "@/lib/attributes";
import { characterFormData, getCharacter, pointCap } from "@/lib/characters";
import { getRanks } from "@/lib/economy";
import { readMake, readResistances, readWeaknesses } from "@/lib/powers";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Edit character" };

export default async function EditCharacterPage({ params }: PageProps<"/characters/[id]/edit">) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/characters/${id}/edit`)}`);
  if (viewer.needsConfirm) redirect("/confirm");
  const c = z.uuid().safeParse(id).success ? await getCharacter(id, viewer) : null;
  if (!c?.mine || c.droppedAt) notFound();
  const free = readResistances(c.resistances).find((r) => r.from === "sheet");
  const [ranks, data] = await Promise.all([getRanks(), characterFormData(viewer.id, c.id)]);

  return (
    <div className="page pb-16">
      <PageHeader title={`Edit ${c.alias || c.name}`}>{c.approved ? "Saving sends the sheet back to the moderators. The character cannot post or fight until they approve it." : c.modComment}</PageHeader>
      <CharacterForm
        characterId={c.id}
        // A canon character who was turned down gave their slot back.
        holdsPlace={c.kind === "ORIGINAL" || c.claimedAs !== null || c.moderationStatus !== "DENIED"}
        pointCap={pointCap(ranks, c.stats.total)}
        defaults={{
          name: c.name,
          kind: c.kind,
          alias: c.alias ?? "",
          species: c.species ?? "",
          factionIds: c.memberships.map((m) => m.factionId),
          backstory: c.backstory,
          portraitUrl: c.portraitUrl,
          stats: pickStats(c.stats),
          abilities: c.abilities.map((a) => ({ name: a.name, description: a.description, type: a.type, attribute: toAttributeKey(a.attribute), cost: a.cost, cooldown: a.cooldown, ...readMake(a) })),
          weaknesses: readWeaknesses(c.weaknesses),
          resistance: free ? { type: free.type, origin: free.origin } : null,
          cosmetics: c.cosmetics.map((x) => x.itemId),
        }}
        {...data}
      />
    </div>
  );
}
