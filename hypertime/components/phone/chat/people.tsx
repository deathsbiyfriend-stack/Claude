"use client";
import { Check, Search } from "lucide-react";
import { useDeferredValue, useState, type ReactNode } from "react";
import type { Face as FaceType } from "@/lib/phone/view";
import { cn } from "@/lib/utils";
import { Body, Empty, Face, Pill, Tick, Trouble, Waiting } from "../bits";
import { useData } from "../use-phone";

type Props = { exclude?: string[]; foot?: ReactNode } & (
  | { mode: "single"; onPick: (face: FaceType) => void }
  | { mode: "multi"; chosen: FaceType[]; onChange: (chosen: FaceType[]) => void; most: number; least?: number; label: string; onDone: () => void; busy?: boolean }
);

/** Chooses one person or several, for a new message, a new group, and for adding people to one. */
export function ContactPicker(props: Props) {
  const { exclude = [], foot } = props;
  const [q, setQ] = useState("");
  const { data, error, reload } = useData<{ people: FaceType[] }>("contacts", 30_000);
  const needle = useDeferredValue(q).trim().toLowerCase().replace(/^@/, "");
  const multi = props.mode === "multi";
  // The whole list is here already, so looking through it takes no time at all.
  const shown = data?.people.filter((p) => !exclude.includes(p.id) && !(multi && p.desk) && (!needle || p.handle.includes(needle) || p.name.toLowerCase().includes(needle)));
  const chosen = multi ? props.chosen : [];
  const toggle = (p: FaceType) => multi && props.onChange(chosen.some((c) => c.id === p.id) ? chosen.filter((c) => c.id !== p.id) : [...chosen, p]);
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="contact-picker">
      <div className="grid gap-[0.6em] px-[0.9em] pb-[0.7em]">
        <div className="ph-search">
          <Search className="size-[1.15em] shrink-0" aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or @handle" aria-label="Search people" maxLength={80} />
        </div>
        {chosen.length > 0 && (
          <ul className="ph-chosen" aria-label="Chosen">
            {chosen.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => toggle(p)} aria-label={`Take ${p.name} out`}>
                  <Face face={p} size={40} />
                  <span>{p.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Body keep={false}>
        {error ? (
          <Trouble text={error} again={() => void reload()} />
        ) : !shown ? (
          <Waiting rows={6} />
        ) : shown.length === 0 ? (
          <Empty title={needle ? `Nobody called “${q.trim()}”` : "Nobody to write to yet"}>{needle ? "Try part of their name or handle." : "Every character who is in play has a phone."}</Empty>
        ) : (
          <ul>
            {shown.map((p) => {
              const on = chosen.some((c) => c.id === p.id);
              const full = multi && !on && chosen.length >= props.most;
              return (
                <li key={p.id}>
                  <button type="button" className={cn("ph-row w-full text-left", full && "opacity-50")} onClick={() => (props.mode === "single" ? props.onPick(p) : toggle(p))} disabled={full} aria-pressed={multi ? on : undefined}>
                    <Face face={p} size={40} />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate font-bold">
                        {p.name} {p.verified && <Tick />}
                      </span>
                      <span className="block truncate text-[0.88em] text-muted-foreground">
                        @{p.handle}
                        {p.desk && " · News desk"}
                      </span>
                    </span>
                    {multi && (
                      <span className="ph-box" data-on={on || undefined}>
                        {on && <Check className="size-[1em]" strokeWidth={3.5} />}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Body>
      {multi && (
        <div className="ph-compose grid gap-[0.5em]">
          {foot}
          <Pill solid disabled={chosen.length < (props.least ?? 1) || props.busy} onClick={props.onDone}>
            {props.label}
            {chosen.length > 0 && <span className="num ph-tally">{chosen.length}</span>}
          </Pill>
          {(props.least ?? 1) > 1 && chosen.length < props.least! && <p className="text-center text-[0.88em] text-muted-foreground">{chosen.length === 0 ? `Choose at least ${props.least}.` : `Choose ${props.least! - chosen.length} more.`}</p>}
        </div>
      )}
    </div>
  );
}
