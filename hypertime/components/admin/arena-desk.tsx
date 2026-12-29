"use client";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { ARENA_KINDS, ARENA_STATUSES, effectLine, type ArenaEffect, type ArenaKind } from "@/lib/nemesis/arena";
import type { ArenaRow } from "@/lib/nemesis/arenas";
import { DAMAGE, DAMAGE_KEYS, EXTRA_KEYS, EXTRAS, STATUS, type DamageType, type ExtraKey, type StatusKey } from "@/lib/powers";
import { cn } from "@/lib/utils";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";

const NEW = "+";
const small = "h-10 rounded-md border border-input bg-field px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** The places a boss fight can happen in. Everybody in an arena feels the same of it. */
export function ArenaDesk({ arenas }: { arenas: ArenaRow[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="max-w-4xl space-y-5">
      {editing === NEW ? (
        <ArenaForm onDone={() => setEditing(null)} />
      ) : (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button variant="gold" onClick={() => setEditing(NEW)}>
            <Plus /> Add an arena
          </Button>
          <p className="min-w-0 flex-1 basis-64 text-muted-foreground">Whoever writes a threat file picks one of these. Whatever an arena does, it does to both sides.</p>
        </div>
      )}
      <ul className="space-y-1.5">
        {arenas.map((a) =>
          editing === a.key ? (
            <li key={a.key}>
              <ArenaForm arena={a} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={a.key} className={cn("flex flex-wrap items-start gap-x-5 gap-y-3 rounded-md bg-card p-4", a.hidden && "opacity-65")} data-testid="arena-row">
              <div className="min-w-0 flex-1 basis-72">
                <h2 className="text-xl">
                  {a.name}
                  {a.hidden && <span className="ml-2 text-base font-semibold text-muted-foreground">Put away</span>}
                </h2>
                <p className="text-muted-foreground">{a.about}</p>
                <p className="mt-1 font-semibold">{a.effects.map(effectLine).join(" ")}</p>
                {a.used > 0 && <p className="mt-1 text-sm text-muted-foreground">{a.used === 1 ? "One threat file uses it." : `${a.used} threat files use it.`}</p>}
              </div>
              <Button variant="outline" size="sm" onClick={() => setEditing(a.key)}>
                Edit
              </Button>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}

const FRESH: Record<ArenaKind, ArenaEffect> = {
  type: { kind: "type", type: "electric", by: 25 },
  ban: { kind: "ban", extra: "precise" },
  status: { kind: "status", status: "exposed", every: 3 },
  tick: { kind: "tick", share: 2, from: 3 },
  mend: { kind: "mend", share: 2 },
  barren: { kind: "barren" },
  mirrors: { kind: "mirrors" },
  cover: { kind: "cover", by: 25 },
};
const Num = ({ value, label, onChange }: { value: number; label: string; onChange: (n: number) => void }) => <Input type="number" aria-label={label} value={value} onChange={(e) => onChange(Math.trunc(Number(e.target.value) || 0))} className="w-20 text-center font-bold" />;

function ArenaForm({ arena, onDone }: { arena?: ArenaRow; onDone: () => void }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [name, setName] = useState(arena?.name ?? "");
  const [about, setAbout] = useState(arena?.about ?? "");
  const [hidden, setHidden] = useState(arena?.hidden ?? false);
  const [effects, setEffects] = useState<ArenaEffect[]>(arena?.effects ?? [FRESH.type]);
  const set = (i: number, next: ArenaEffect) => setEffects(effects.map((e, n) => (n === i ? next : e)));
  return (
    <form
      className="space-y-5 rounded-md border-l-4 border-gold bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api(arena ? `/api/admin/arenas/${arena.key}` : "/api/admin/arenas", { method: arena ? "PATCH" : "POST", json: { name, about, hidden, effects } });
          toast.success(arena ? "Arena changed" : "Arena added");
          router.refresh();
          onDone();
        });
      }}
    >
      <Field id="arena-name" label="Name" error={fields.name}>
        <Input id="arena-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required aria-describedby="arena-name-note" />
      </Field>
      <Field id="arena-about" label="What it is like there" error={fields.about}>
        <Textarea id="arena-about" value={about} onChange={(e) => setAbout(e.target.value)} rows={2} maxLength={240} required aria-describedby="arena-about-note" className="min-h-18" />
      </Field>
      <fieldset className="space-y-2.5">
        <legend className="mb-1.5 font-bold">What it does to everybody</legend>
        {effects.map((e, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <select aria-label="What it does" value={e.kind} onChange={(v) => set(i, FRESH[v.target.value as ArenaKind])} className={cn(small, "max-w-full")}>
              {(Object.keys(ARENA_KINDS) as ArenaKind[]).map((k) => (
                <option key={k} value={k}>
                  {ARENA_KINDS[k].label}
                </option>
              ))}
            </select>
            {e.kind === "type" && (
              <>
                <select aria-label="Damage" value={e.type} onChange={(v) => set(i, { ...e, type: v.target.value as DamageType })} className={small}>
                  {DAMAGE_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {DAMAGE[k].label}
                    </option>
                  ))}
                </select>
                <Num label="Percent more, or less with a minus" value={e.by} onChange={(by) => set(i, { ...e, by })} /> %
              </>
            )}
            {e.kind === "ban" && (
              <select aria-label="Attack" value={e.extra} onChange={(v) => set(i, { ...e, extra: v.target.value as ExtraKey })} className={small}>
                {EXTRA_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {EXTRAS[k].label}
                  </option>
                ))}
              </select>
            )}
            {e.kind === "status" && (
              <>
                <select aria-label="What happens" value={e.status} onChange={(v) => set(i, { ...e, status: v.target.value as StatusKey })} className={small}>
                  {ARENA_STATUSES.map((k) => (
                    <option key={k} value={k}>
                      {STATUS[k].label}
                    </option>
                  ))}
                </select>
                every <Num label="Rounds" value={e.every} onChange={(every) => set(i, { ...e, every })} /> rounds
              </>
            )}
            {(e.kind === "tick" || e.kind === "mend") && (
              <>
                <Num label="Percent of their full HP" value={e.share} onChange={(share) => set(i, { ...e, share })} /> %
              </>
            )}
            {e.kind === "tick" && (
              <>
                from round <Num label="From round" value={e.from} onChange={(from) => set(i, { ...e, from })} />
              </>
            )}
            {e.kind === "cover" && (
              <>
                <Num label="Percent more guard" value={e.by} onChange={(by) => set(i, { ...e, by })} /> %
              </>
            )}
            {effects.length > 1 && (
              <Button type="button" variant="ghost" size="icon" aria-label="Take this out" onClick={() => setEffects(effects.filter((_, n) => n !== i))}>
                <Trash2 />
              </Button>
            )}
          </div>
        ))}
        {effects.length < 3 && (
          <Button type="button" variant="outline" size="sm" onClick={() => setEffects([...effects, FRESH.cover])}>
            <Plus /> One more
          </Button>
        )}
        {fields.effects && <p className="font-semibold text-destructive">{fields.effects}</p>}
      </fieldset>
      <label className="flex items-center gap-2.5">
        <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} className="size-4.5 accent-(--primary)" />
        Put it away. Threat files that use it keep it, and nobody else can pick it.
      </label>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="gold" disabled={pending || !name.trim() || !about.trim()}>
          {pending ? "One moment" : arena ? "Save" : "Add the arena"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
