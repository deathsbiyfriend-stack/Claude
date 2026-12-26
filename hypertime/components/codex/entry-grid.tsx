import Image from "next/image";
import type { ReactNode } from "react";
import Link from "@/components/link";
import { categoryLabel } from "@/lib/codex-labels";
import type { CodexCategory } from "@/generated/prisma/enums";
import { BLUR } from "../avatar";

export type EntryCard = { id: string; title: string; category: CodexCategory; summary: string; imageUrl: string | null; excerpt?: string };

/** ts_headline wraps each match in << and >>. Shown as marks, never as HTML. */
function Excerpt({ text }: { text: string }): ReactNode {
  const clean = text.replace(/[*_#>`[\]]+(?![>])/g, (m) => (m.includes(">>") ? ">>" : ""));
  return clean.split(/(<<.*?>>)/g).map((part, i) =>
    part.startsWith("<<") ? (
      <mark key={i} className="bg-gold/30 px-0.5 text-foreground">
        {part.slice(2, -2)}
      </mark>
    ) : (
      part.replace(/[<>]{2}/g, "")
    ),
  );
}

export function EntryGrid({ entries, showCategory }: { entries: EntryCard[]; showCategory?: boolean }) {
  return (
    <ul className="grid grid-cols-1 gap-x-1.5 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
      {entries.map((e) => (
        <li key={e.id} className="group relative flex min-h-32 overflow-hidden rounded-md bg-card transition-colors focus-within:bg-accent hover:bg-accent">
          {e.imageUrl && (
            <div className="relative w-28 shrink-0 bg-well">
              <Image src={e.imageUrl} alt="" fill sizes="320px" placeholder="blur" blurDataURL={BLUR} className="object-cover object-top" />
            </div>
          )}
          <div className="min-w-0 p-4">
            <h3 className="text-xl leading-tight [overflow-wrap:anywhere]">
              <Link href={`/codex/${e.id}`} className="outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-3 focus-visible:after:ring-ring focus-visible:after:ring-inset">
                {e.title}
              </Link>
            </h3>
            {showCategory && <p className="text-sm font-semibold text-gold-ink">{categoryLabel(e.category)}</p>}
            <p className="mt-1.5 line-clamp-3 text-sm leading-snug text-muted-foreground">{e.excerpt ? <Excerpt text={e.excerpt} /> : e.summary}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
