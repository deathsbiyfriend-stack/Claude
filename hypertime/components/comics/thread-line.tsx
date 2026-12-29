import { BookImage, BookOpen } from "lucide-react";
import Link from "@/components/link";
import type { ThreadComic } from "@/lib/comics/around";

/** On a thread: the comic it is an issue of, or a way to make it one. */
export function ThreadLine({ comic: { issue, offer }, threadId }: { comic: ThreadComic; threadId: string }) {
  if (issue)
    return (
      <p className="cx-thread-line" data-testid="thread-comic">
        <span className="cx-thread-number" aria-hidden>
          #{issue.number}
        </span>
        <span className="min-w-0 py-1.5">
          Part of{" "}
          <Link href={`/comics/runs/${issue.runId}`} className="font-bold hover:underline">
            {issue.title} #{issue.number}
          </Link>
          {issue.draft && <span className="text-muted-foreground">, which is not on the rack yet</span>}
        </span>
        <Link href={issue.read} className="ml-auto flex shrink-0 items-center gap-1.5 self-stretch px-3.5 font-bold text-gold-ink outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60">
          <BookOpen className="size-4.5" aria-hidden /> Read<span className="max-sm:sr-only"> the comic</span>
        </Link>
      </p>
    );
  return offer ? (
    <Link href={`/comics/runs/new?thread=${threadId}`} className="inline-link inline-flex items-center gap-2 font-semibold">
      <BookImage className="size-4.5" aria-hidden /> Turn it into a comic
    </Link>
  ) : null;
}
