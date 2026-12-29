import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TakeBack } from "@/components/comics/letter-box";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { myLetters } from "@/lib/comics/letters-page";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Letters you wrote" };

const WORDS = { SUBMITTED: "In the post", PUBLISHED: "Printed", DECLINED: "Not printed" } as const;

export default async function MyLettersPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/me/letters");
  const letters = await myLetters(viewer);
  return (
    <div className="page pb-16">
      <PageHeader title="Letters you wrote" actions={<Button asChild variant="outline"><Link href="/me/shelf">Your Long Box</Link></Button>}>
        Whoever makes the comic decides what goes on its letters page.
      </PageHeader>
      {letters.length === 0 ? (
        <EmptyState title="You have not written any yet" action={<Button asChild variant="gold"><Link href="/rack">Find something to write about</Link></Button>}>
          Every comic on the rack has a letters page.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {letters.map((l) => (
            <li key={l.id} className="flex flex-col rounded-md bg-card p-5" data-testid="my-letter">
              <p className="flex flex-wrap items-center gap-x-3 text-sm">
                <span className={cn("rounded-sm px-2 font-bold", l.status === "PUBLISHED" ? "bg-gold text-(--on-gold)" : "bg-accent")}>{WORDS[l.status]}</span>
                <span className="text-muted-foreground">
                  To{" "}
                  <Link href={`/comics/runs/${l.runId}#letters`} className="inline-link">
                    {l.runTitle}
                  </Link>
                  , <TimeAgo date={l.createdAt} />
                </span>
              </p>
              {l.subject && <h2 className="mt-3 text-xl [overflow-wrap:anywhere]">{l.subject}</h2>}
              <p className="mt-2 line-clamp-6 font-(family-name:--font-prose) leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{l.body}</p>
              {l.response && <blockquote className="mt-3 border-l-4 border-gold pl-4 whitespace-pre-line italic [overflow-wrap:anywhere]">{l.response}</blockquote>}
              <div className="mt-auto pt-4">
                <TakeBack id={l.id} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
