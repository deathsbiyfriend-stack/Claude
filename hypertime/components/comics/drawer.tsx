"use client";
import { ChevronDown } from "lucide-react";
import { useId, type ReactNode } from "react";
import { HexField } from "@/components/cards/studio/parts";
import { cn } from "@/lib/utils";

/** One part of a studio, as a drawer that opens. */
export function Layer({ title, now, open, onOpen, children }: { title: string; now: string; open: boolean; onOpen: () => void; children: ReactNode }) {
  const id = useId();
  return (
    <section className={cn("overflow-hidden rounded-md bg-card", open && "ring-2 ring-gold")} data-layer={title}>
      <h2 className="font-sans">
        <button type="button" onClick={onOpen} aria-expanded={open} aria-controls={id} className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none hover:bg-accent focus-visible:bg-accent">
          <span className="text-lg font-bold [font-stretch:90%]">{title}</span>
          <span className="min-w-0 flex-1 truncate text-right text-[0.9375rem] font-normal text-muted-foreground">{now}</span>
          <ChevronDown aria-hidden className={cn("size-5 shrink-0 transition-transform", open && "rotate-180")} />
        </button>
      </h2>
      {open && (
        <div id={id} className="space-y-5 px-4 pt-2 pb-5">
          {children}
        </div>
      )}
    </section>
  );
}

/** A row of colours to choose. */
export const Colors = ({ items }: { items: [string, string, (hex: string) => void][] }) => {
  const id = useId();
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {items.map(([label, value, onChange], i) => (
        <HexField key={label} id={`${id}-${i}`} label={label} hint="" value={value} onChange={onChange} />
      ))}
    </div>
  );
};
