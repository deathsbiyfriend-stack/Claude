import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CharacterForm } from "@/components/characters/character-form";
import Link from "@/components/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { EMPTY_CHARACTER } from "@/lib/character-defaults";
import { characterFormData, pointCap } from "@/lib/characters";
import { db } from "@/lib/db";
import { getRanks } from "@/lib/economy";
import { npcFormData } from "@/lib/npcs/cast";
import { getViewer, isMod } from "@/lib/viewer";

export const metadata: Metadata = { title: "Create a character" };

export default async function NewCharacterPage({ searchParams }: PageProps<"/characters/new">) {
  const [viewer, { as, npc }] = await Promise.all([getViewer(), searchParams]);
  const wanted = typeof as === "string" ? as.trim().slice(0, 60) : "";
  const startNpc = npc === "1" && !wanted;
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/characters/new${wanted ? `?as=${encodeURIComponent(wanted)}` : startNpc ? "?npc=1" : ""}`)}`);
  if (viewer.needsConfirm) redirect("/confirm");
  const [ranks, data, cast, characters] = await Promise.all([getRanks(), characterFormData(viewer.id), npcFormData(viewer), db.character.count({ where: { userId: viewer.id, isNpc: false } })]);
  return (
    <div className="group/sheet page pb-16">
      {/* Everyone lands here after signing up, so there has to be a way past it. */}
      <PageHeader
        title={
          <>
            Create <span className="group-has-data-[cast=npc]/sheet:hidden">a character</span>
            <span className="hidden group-has-data-[cast=npc]/sheet:inline">an NPC</span>
          </>
        }
        actions={
          characters === 0 && !startNpc && (
            <Button asChild variant="outline" size="lg">
              <Link href="/">Skip for now</Link>
            </Button>
          )
        }
      >
        {characters === 0 && !startNpc && "Only here to read? Skip this. You can make a character whenever you like."}
      </PageHeader>
      <CharacterForm defaults={EMPTY_CHARACTER} wanted={wanted} startNpc={startNpc} cast={cast} staff={isMod(viewer)} admin={viewer.role === "ADMIN"} pointCap={pointCap(ranks)} {...data} />
    </div>
  );
}
