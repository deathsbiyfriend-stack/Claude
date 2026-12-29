"use client";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { selectClass } from "@/components/field";
import { Input } from "@/components/ui/input";
import { GENRES, RATINGS, RUN_STATUS, RUN_TYPES } from "@/lib/comics/kinds";
import type { RackFilters as Filters } from "@/lib/comics/read";
import { cn } from "@/lib/utils";

type Asked = Omit<Filters, "page">;

/** Finds a comic. Works without scripts as well: it is a plain form. */
export function RackFilters({ action, asked, factions, sorts, back }: { action: string; asked: Asked; factions: { slug: string; name: string }[]; sorts: Record<string, string>; /** The back issues are all finished, so there is no status to choose. */ back?: boolean }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const go = () => {
    const wanted = [...new FormData(form.current!)].filter((e): e is [string, string] => typeof e[1] === "string" && e[1].trim() !== "" && !(e[0] === "sort" && e[1] === "newest"));
    const query = new URLSearchParams(wanted).toString();
    start(() => router.push(`${action}${query ? `?${query}` : ""}#rack`, { scroll: false }));
  };
  const pick = (name: keyof Asked, label: string, any: string | null, options: [string, string][]) => (
    <select key={`${name}:${asked[name] ?? ""}`} name={name} aria-label={label} defaultValue={asked[name] ?? ""} onChange={go} className={cn(selectClass, "w-auto max-w-full min-w-0 flex-[1_1_9rem]", asked[name] && name !== "sort" && "border-gold")}>
      {any && <option value="">{any}</option>}
      {options.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </select>
  );
  const names = <T extends Record<string, { name: string }>>(of: T) => Object.entries(of).map(([k, v]) => [k, v.name] as [string, string]);
  return (
    <form
      ref={form}
      action={`${action}#rack`}
      role="search"
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
      className="flex flex-wrap gap-2"
    >
      <div className="relative flex-[3_1_16rem]">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input key={asked.q} name="q" type="search" enterKeyHint="search" defaultValue={asked.q} aria-label="Search comics" placeholder="Title, series or writer" className="h-10 pl-9" />
      </div>
      {!back && pick("status", "Status", "Any status", (["CANON", "ONGOING", "COMPLETED", "HIATUS", "CANCELLED"] as const).map((s) => [s, RUN_STATUS[s].name]))}
      {pick("type", "Kind of comic", "Any kind", names(RUN_TYPES))}
      {pick("genre", "Genre", "Any genre", GENRES.map((g) => [g, g]))}
      {pick("faction", "Team", "Any team", factions.map((f) => [f.slug, f.name]))}
      {pick("rating", "Rating", "Any rating", names(RATINGS))}
      {pick("sort", "Sort by", null, Object.entries(sorts))}
      {asked.series && <input type="hidden" name="series" value={asked.series} />}
      <button type="submit" className="sr-only">
        Search
      </button>
    </form>
  );
}
