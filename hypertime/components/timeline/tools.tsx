"use client";
import { ArrowDownToLine, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import type { CSSProperties, Ref } from "react";
import { selectClass } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Zoom } from "@/lib/timeline/layout";
import { KINDS, years, type Filter, type StreamBranch, type StreamEra, type StreamFace, type StreamTeam } from "@/lib/timeline/stream";
import { cn } from "@/lib/utils";
import { Picker } from "./picker";

type Props = {
  ref?: Ref<HTMLDivElement>;
  eras: StreamEra[];
  /** The era the reader is in, from 1. */
  here: number;
  teams: StreamTeam[];
  people: StreamFace[];
  kinds: string[];
  filter: Filter;
  onFilter: (change: Partial<Filter>) => void;
  q: string;
  onSearch: (q: string) => void;
  zoom: Zoom;
  onZoom: (zoom: Zoom) => void;
  onEra: (order: number) => void;
  onNow: () => void;
  onAdd: () => void;
  branches: StreamBranch[] | null;
  branch: string | null;
  onBranch: (id: string | null) => void;
  /** The name of the event whose story is being followed. */
  following: string | null;
  onUnfollow: () => void;
};

/** Stays at the top while somebody travels: where they are, and what they want to see. */
export function StreamTools({ ref, eras, here, teams, people, kinds, filter, onFilter, q, onSearch, zoom, onZoom, onEra, onNow, onAdd, branches, branch, onBranch, following, onUnfollow }: Props) {
  const active = [filter.era, filter.faction, filter.character, filter.types.length > 0, branch].filter(Boolean).length;
  const clear = () => onFilter({ era: null, faction: null, character: null, types: [] });
  const chips = [
    filter.era && { key: "era", label: eras.find((e) => e.id === filter.era)?.name, off: () => onFilter({ era: null }) },
    filter.faction && { key: "team", label: teams.find((t) => t.slug === filter.faction)?.name, off: () => onFilter({ faction: null }) },
    filter.character && { key: "who", label: people.find((p) => p.id === filter.character)?.name, off: () => onFilter({ character: null }) },
    filter.types.length > 0 && { key: "kind", label: KINDS.filter((k) => filter.types.includes(k.value)).map((k) => `${k.label}s`).join(" and "), off: () => onFilter({ types: [] }) },
    q && { key: "q", label: `“${q}”`, off: () => onSearch("") },
    following && { key: "story", label: `The story of “${following}”`, off: onUnfollow },
  ].filter((c) => c !== null && c !== false && c !== "");

  return (
    <div ref={ref} className="sticky top-16 z-20 border-y bg-background" data-testid="stream-tools">
      <div className="page flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
        <nav aria-label="Eras" className="relative min-w-0 flex-1 basis-full pb-1 lg:basis-120">
          <ol className="grid grid-cols-5 gap-1">
            {eras.map((e) => (
              <li key={e.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => onEra(e.order)}
                  aria-current={here === e.order ? "true" : undefined}
                  title={`${e.name}, years ${years(e)}`}
                  className={cn("block w-full truncate rounded-sm px-1.5 py-1 text-center text-sm font-bold [font-stretch:86%] text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60", here === e.order && "text-foreground")}
                >
                  <span className="max-md:hidden">{e.name}</span>
                  <span className="num md:hidden" aria-hidden>
                    {e.protected ? e.name : years(e)}
                  </span>
                  <span className="sr-only md:hidden">{e.name}</span>
                </button>
              </li>
            ))}
          </ol>
          <span className="absolute inset-x-0 bottom-0 grid h-[3px] grid-cols-5 gap-1" aria-hidden>
            {eras.map((e) => (
              <span key={e.id} className="overflow-hidden rounded-full bg-input">
                <span className="block h-full origin-left" style={{ background: e.color, transform: `scaleX(clamp(0, calc(var(--far, 0) - ${e.order - 1}), 1))` } as CSSProperties} />
              </span>
            ))}
          </span>
        </nav>

        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2 lg:flex-none">
          <label className="relative min-w-0 flex-1 lg:w-44">
            <span className="sr-only">Search the Time Stream</span>
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input type="search" value={q} onChange={(e) => onSearch(e.target.value)} placeholder="Search" maxLength={80} className="h-9 w-full rounded-md border border-input bg-field pr-2 pl-8.5 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-search-cancel-button]:hidden" />
          </label>

          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 px-2.5" aria-label={active ? `Filters, ${active} on` : "Filters"}>
                <SlidersHorizontal />
                <span className="max-sm:hidden">Filters</span>
                {active > 0 && <span className="num rounded-full bg-gold px-1.5 text-xs font-extrabold text-(--on-gold)">{active}</span>}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 gap-4 p-4">
              <Choose label="Era">
                <select value={filter.era ?? ""} onChange={(e) => onFilter({ era: e.target.value || null })} className={selectClass}>
                  <option value="">All eras</option>
                  {eras.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </Choose>
              <Choose label="Faction">
                <select value={filter.faction ?? ""} onChange={(e) => onFilter({ faction: e.target.value || null })} className={selectClass}>
                  <option value="">All</option>
                  {teams.map((t) => (
                    <option key={t.slug} value={t.slug}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </Choose>
              <div className="space-y-1.5">
                <span className="block font-bold" id="who-label">
                  Character
                </span>
                <Picker label="Character" placeholder="Anybody" value={[filter.character ?? ""]} choices={[{ value: "", label: "Anybody" }, ...people.map((p) => ({ value: p.id, label: p.name }))]} onChange={([id]) => onFilter({ character: id || null })} />
              </div>
              <fieldset className="space-y-1.5">
                <legend className="mb-1.5 font-bold">Show</legend>
                {KINDS.filter((k) => kinds.includes(k.value)).map((k) => (
                  <label key={k.value} className="flex h-8 items-center gap-2.5 text-[0.9375rem]">
                    <input
                      type="checkbox"
                      className="size-4.5 accent-(--primary)"
                      checked={filter.types.length === 0 || filter.types.includes(k.value)}
                      onChange={(e) => {
                        const on = kinds.filter((v) => (v === k.value ? e.target.checked : filter.types.length === 0 || filter.types.includes(v)));
                        onFilter({ types: on.length === kinds.length ? [] : on });
                      }}
                    />
                    {k.label}
                  </label>
                ))}
              </fieldset>
              {branches && branches.length > 0 && (
                <Choose label="Branch">
                  <select value={branch ?? ""} onChange={(e) => onBranch(e.target.value || null)} className={selectClass}>
                    <option value="">The main stream</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                        {b.archived && " (archived)"}
                      </option>
                    ))}
                  </select>
                </Choose>
              )}
              {active > 0 && (
                <Button variant="secondary" size="sm" onClick={clear}>
                  Show everything
                </Button>
              )}
            </PopoverContent>
          </Popover>

          <div role="group" aria-label="Zoom" className="flex h-9 shrink-0 overflow-hidden rounded-md border border-input">
            {(["detail", "overview"] as const).map((z) => (
              <button key={z} type="button" aria-pressed={zoom === z} aria-label={z === "detail" ? "Detail" : "Overview"} title={z === "detail" ? "Detail" : "Overview: dots only"} onClick={() => onZoom(z)} className={cn("grid w-9 place-items-center outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset", zoom === z && "bg-secondary")}>
                {z === "detail" ? <DetailIcon /> : <OverviewIcon />}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" className="h-9 px-2.5" onClick={onNow} aria-label="Jump to Now">
            <ArrowDownToLine />
            <span className="max-lg:hidden">Jump to Now</span>
          </Button>
          <Button variant="gold" size="sm" className="h-9 px-2.5" onClick={onAdd} aria-label="Add an event">
            <Plus />
          </Button>
        </div>
      </div>
      {chips.length > 0 && (
        <ul className="page flex flex-wrap gap-1.5 pb-2" aria-label="Showing only">
          {chips.map((c) => (
            <li key={c.key} className="min-w-0">
              <button type="button" onClick={c.off} className="flex h-7 max-w-72 items-center gap-1.5 rounded-sm bg-secondary pr-1.5 pl-2.5 text-sm font-semibold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60">
                <span className="truncate">{c.label}</span>
                <X className="size-3.5 shrink-0" aria-hidden />
                <span className="sr-only">Remove</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Choose({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block font-bold">{label}</span>
      {children}
    </label>
  );
}

const DetailIcon = () => (
  <svg viewBox="0 0 20 20" className="size-5" fill="currentColor" aria-hidden>
    <rect x="3.2" y="2" width="1.6" height="16" rx=".8" opacity=".5" />
    <circle cx="4" cy="5.5" r="2" />
    <circle cx="4" cy="14.5" r="2" />
    <rect x="8" y="2.5" width="10" height="6" rx="1" />
    <rect x="8" y="11.5" width="10" height="6" rx="1" />
  </svg>
);
const OverviewIcon = () => (
  <svg viewBox="0 0 20 20" className="size-5" fill="currentColor" aria-hidden>
    <rect x="9.2" y="1" width="1.6" height="18" rx=".8" opacity=".5" />
    <circle cx="10" cy="3.5" r="1.7" />
    <circle cx="10" cy="8" r="1.7" />
    <circle cx="10" cy="12.5" r="1.7" />
    <circle cx="10" cy="17" r="1.7" />
  </svg>
);
