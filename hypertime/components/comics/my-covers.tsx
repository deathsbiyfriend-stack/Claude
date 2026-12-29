"use client";
import { Trash2 } from "lucide-react";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/client";
import type { MyCover } from "@/lib/comics/read";
import { Ask } from "./ask";
import { ComicCover } from "./cover";

export function MyCovers({ covers }: { covers: MyCover[] }) {
  if (covers.length === 0) return <p className="rounded-md bg-card p-5 text-muted-foreground">Covers you design in the Cover Studio are kept here, whether you use them or not.</p>;
  return (
    <ul className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-7">
      {covers.map((c) => (
        <li key={c.id} className="group relative" data-testid="my-cover">
          <Link href={`/comics/covers/${c.id}`} className="block rounded-sm outline-none focus-visible:ring-4 focus-visible:ring-ring">
            <ComicCover cover={c} title={c.name} sizes="(min-width: 1024px) 160px, 33vw" className="shadow-md transition-transform group-hover:-translate-y-1" />
            <span className="mt-2 block leading-tight font-bold [overflow-wrap:anywhere]">{c.name}</span>
          </Link>
          <p className="text-sm text-muted-foreground">{c.used > 0 ? "In use" : "Not used yet"}</p>
          {c.used === 0 && (
            <Ask
              trigger={
                <Button variant="secondary" size="icon-sm" className="absolute top-1.5 right-1.5 shadow" aria-label={`Delete ${c.name}`}>
                  <Trash2 />
                </Button>
              }
              title={`Delete ${c.name}?`}
              verb="Delete it"
              danger
              no="Keep it"
              act={() => api(`/api/comics/covers/${c.id}`, { method: "DELETE" })}
              done="The cover is gone."
            >
              The design and its print go for good. The picture on it goes as well, if nothing else uses it.
            </Ask>
          )}
        </li>
      ))}
    </ul>
  );
}
