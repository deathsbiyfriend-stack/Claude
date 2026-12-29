"use client";
import { Search } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { api, errorMessage } from "@/lib/client";

/** Type a few letters, and pick what comes up. Shows the newest things before anybody typed. */
export function Finder<T extends { id: string }>({ id, from, read, row, onPick, skip, label, placeholder, empty, className }: { id: string; /** The address, up to and including "q=". */ from: string; read: (answer: never) => T[]; row: (item: T) => ReactNode; onPick: (item: T) => void; /** Already chosen. */ skip?: readonly string[]; label: string; placeholder: string; empty: ReactNode; className?: string }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<T[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const reader = useRef(read);
  useEffect(() => {
    let gone = false;
    const wait = setTimeout(
      () =>
        api<never>(from + encodeURIComponent(q.trim())).then(
          (r) => {
            if (gone) return;
            setProblem(null);
            setFound(reader.current(r));
          },
          (e) => !gone && setProblem(errorMessage(e)),
        ),
      q ? 250 : 0,
    );
    return () => {
      gone = true;
      clearTimeout(wait);
    };
  }, [q, from]);
  const rows = found?.filter((f) => !skip?.includes(f.id));
  return (
    <div className={className}>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input id={id} type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} aria-label={label} placeholder={placeholder} autoComplete="off" className="h-10 pl-9" />
      </div>
      <div className="mt-2 max-h-72 overflow-y-auto overscroll-contain rounded-md border border-input" aria-live="polite" aria-busy={!found}>
        {problem ? (
          <p className="p-4 font-semibold text-destructive">{problem}</p>
        ) : !rows ? (
          <p className="p-4 text-muted-foreground">Looking...</p>
        ) : rows.length === 0 ? (
          <div className="p-4 text-muted-foreground">{q ? "Nothing found." : empty}</div>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => onPick(r)} className="flex w-full items-center gap-3 px-3 py-2 text-left outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset">
                  {row(r)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
