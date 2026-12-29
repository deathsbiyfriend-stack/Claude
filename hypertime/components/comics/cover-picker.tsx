"use client";
import { useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import Link from "@/components/link";
import type { MyCover } from "@/lib/comics/read";
import { ComicCover } from "./cover";

/** Pick one of the covers you designed. */
export function CoverPicker({ covers, value, onPick, design, none, trigger }: { covers: MyCover[]; value: string | null; onPick: (id: string | null) => void; /** Where to design a new one for this. */ design: string; /** What it means to have none. */ none?: string; trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pick = (id: string | null) => {
    setOpen(false);
    if (id !== value) onPick(id);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogTitle className="pr-8 text-2xl">Pick a cover</DialogTitle>
        <DialogDescription>
          These are the covers in your Long Box. You can also <Link href={design} className="inline-link">design a new one</Link>.
        </DialogDescription>
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {none && (
            <li>
              <button type="button" aria-pressed={value === null} onClick={() => pick(null)} className="block w-full rounded-sm text-left outline-none focus-visible:ring-4 focus-visible:ring-ring aria-pressed:ring-4 aria-pressed:ring-gold">
                <span className="grid aspect-[2/3] place-items-center rounded-sm border-2 border-dashed border-input p-2 text-center text-sm font-semibold">{none}</span>
              </button>
            </li>
          )}
          {covers.filter((c) => !c.book).map((c) => (
            <li key={c.id}>
              <button type="button" aria-pressed={value === c.id} onClick={() => pick(c.id)} className="block w-full rounded-sm text-left outline-none focus-visible:ring-4 focus-visible:ring-ring aria-pressed:ring-4 aria-pressed:ring-gold">
                <ComicCover cover={c} title={c.name} sizes="140px" />
                <span className="mt-1.5 block text-sm leading-tight font-bold [overflow-wrap:anywhere]">{c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
