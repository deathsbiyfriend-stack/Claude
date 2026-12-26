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
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Create a character" };

export default async function NewCharacterPage({ searchParams }: PageProps<"/characters/new">) {
  const [viewer, { as }] = await Promise.all([getViewer(), searchParams]);
  const wanted = typeof as === "string" ? as.trim().slice(0, 60) : "";
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/characters/new${wanted && `?as=${encodeURIComponent(wanted)}`}`)}`);
  if (viewer.needsConfirm) redirect("/confirm");
  const [ranks, data, characters] = await Promise.all([getRanks(), characterFormData(viewer.id), db.character.count({ where: { userId: viewer.id } })]);
  return (
    <div className="page pb-16">
      {/* Everyone lands here after signing up, so there has to be a way past it. */}
      <PageHeader
        title="Create a character"
        actions={
          characters === 0 && (
            <Button asChild variant="outline" size="lg">
              <Link href="/">Skip for now</Link>
            </Button>
          )
        }
      >
        {characters === 0 && "Only here to read? Skip this. You can make a character whenever you like."}
      </PageHeader>
      <CharacterForm defaults={EMPTY_CHARACTER} wanted={wanted} pointCap={pointCap(ranks)} {...data} />
    </div>
  );
}
