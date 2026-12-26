import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CharacterForm } from "@/components/characters/character-form";
import { PageHeader } from "@/components/page-header";
import { EMPTY_CHARACTER } from "@/lib/character-defaults";
import { characterFormData, pointCap } from "@/lib/characters";
import { getRanks } from "@/lib/economy";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Create a character" };

export default async function NewCharacterPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/characters/new");
  if (viewer.needsConfirm) redirect("/confirm");
  const [ranks, data] = await Promise.all([getRanks(), characterFormData(viewer.id)]);
  return (
    <div className="page pb-16">
      <PageHeader title="Create a character" />
      <CharacterForm defaults={{ ...EMPTY_CHARACTER, kind: data.allowed.canon < data.allowed.slots ? "CANON" : "ORIGINAL" }} pointCap={pointCap(ranks)} {...data} />
    </div>
  );
}
