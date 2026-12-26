import type { Metadata } from "next";
import { RemoveWanted, WantedForm } from "@/components/characters/wanted-tools";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { isMod } from "@/lib/roles";
import { RULES } from "@/lib/rules";
import { getViewer } from "@/lib/viewer";
import { wantedList } from "@/lib/wanted";

export const metadata: Metadata = { title: "Wanted characters" };

export default async function WantedPage() {
  const [viewer, wanted] = await Promise.all([getViewer(), wantedList()]);
  const mine = wanted.flatMap((w) => w.wishes).filter((w) => w.user.id === viewer?.id).length;
  return (
    <div className="page pb-16">
      <PageHeader title="Wanted">Characters people hope somebody will play. Take one on, and whoever asked for them is told.</PageHeader>
      <div className="grid grid-cols-1 items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <aside className="lg:order-2">
          {viewer ? (
            <WantedForm left={RULES.wantedMax - mine} />
          ) : (
            <p className="rounded-md bg-card p-5 text-muted-foreground">
              Is somebody missing?{" "}
              <Link href="/login?next=/wanted" className="inline-link">
                Sign in
              </Link>{" "}
              to add them.
            </p>
          )}
        </aside>
        {wanted.length === 0 ? (
          <EmptyState title="Nobody is on the list yet">Add the character you would most like to share a story with.</EmptyState>
        ) : (
          <ul className="space-y-1.5">
            {wanted.map((w) => (
              <li key={w.key} className="flex flex-wrap items-start gap-x-6 gap-y-4 rounded-md bg-card p-5 sm:px-6">
                <div className="min-w-0 flex-1 basis-56">
                  <h2 className="text-3xl leading-none [overflow-wrap:anywhere]">{w.name}</h2>
                  <ul className="mt-3 space-y-2">
                    {w.wishes.map((wish) => (
                      <li key={wish.id} className="flex flex-wrap items-baseline gap-x-3 [overflow-wrap:anywhere]">
                        <span>
                          <Link href={`/u/${wish.user.username}`} className="inline-link font-bold">
                            {wish.user.username}
                          </Link>
                          {wish.note && <span className="text-muted-foreground">: {wish.note}</span>}
                        </span>
                        {(wish.user.id === viewer?.id || isMod(viewer)) && <RemoveWanted id={wish.id} name={w.name} own={wish.user.id === viewer?.id} />}
                      </li>
                    ))}
                  </ul>
                </div>
                <Button asChild variant="outline">
                  <Link href={`/characters/new?as=${encodeURIComponent(w.name)}`}>
                    Play them<span className="sr-only"> ({w.name})</span>
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
