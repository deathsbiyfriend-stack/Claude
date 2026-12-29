import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "@/components/link";
import { ThreatFileEditor } from "@/components/nemesis/editor";
import { MakeNemesis } from "@/components/nemesis/nemesis-tools";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { arenaBy, openArenas } from "@/lib/nemesis/arenas";
import { nemesisOf } from "@/lib/nemesis/nemesis";
import { couldBeNemesis, forTheEditor } from "@/lib/nemesis/read";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Threat file" };

export default async function BuildPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/nemesis/build");
  if (viewer.needsConfirm) redirect("/confirm");
  const mine = await nemesisOf(viewer.id);
  if (!mine) {
    const cast = await couldBeNemesis(viewer.id);
    return (
      <div className="page max-w-5xl pb-16">
        <PageHeader title="Threat file">Choose who it is about first. Your Nemesis can be a character you play, or one of your NPCs.</PageHeader>
        {cast.length === 0 ? (
          <EmptyState
            title="Nobody to choose from yet"
            action={
              <Button asChild variant="gold">
                <Link href="/characters/new">Create a character</Link>
              </Button>
            }
          >
            Once a moderator has approved one of your characters, they can be your Nemesis.
          </EmptyState>
        ) : (
          <ul className="space-y-1.5">
            {cast.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-md bg-card p-4">
                <p className="min-w-0 flex-1 basis-52">
                  <span className="block text-xl font-bold [overflow-wrap:anywhere]">{c.name}</span>
                  <span className="text-muted-foreground">{c.isNpc ? "One of your NPCs" : "You play them"}</span>
                </p>
                <MakeNemesis character={c} />
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }
  const [arenas, kept, more] = await Promise.all([openArenas(), arenaBy(mine.file?.arena ?? null), forTheEditor(mine.character.id, viewer)]);
  // An arena that was put away stays with whoever had it.
  const places = kept && !arenas.some((a) => a.key === kept.key) ? [...arenas, kept] : arenas;
  return (
    <div className="page pb-16">
      <PageHeader title={`Threat file: ${mine.character.name}`}>
        How they fight once others team up against them, and how they can be stopped.
        {mine.status === "DENIED" && mine.modComment && (
          <span className="mt-4 block rounded-md border border-gold/60 bg-gold/10 px-4 py-3 text-base text-foreground">
            <span className="block font-bold">What the moderator said</span>
            {mine.modComment}
          </span>
        )}
      </PageHeader>
      {more ? (
        <ThreatFileEditor characterId={mine.character.id} who={mine.subject} file={mine.file} arenas={places} boss={more.boss} against={more.against} trusted={more.trusted} />
      ) : (
        <EmptyState title="Their sheet is not finished">Once a moderator has approved {mine.character.name}, you can write their threat file.</EmptyState>
      )}
    </div>
  );
}
