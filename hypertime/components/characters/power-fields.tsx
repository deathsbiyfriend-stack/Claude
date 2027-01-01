"use client";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { useWatch, type Control, type FieldErrors, type UseFormRegister, type UseFormSetValue } from "react-hook-form";
import type { z } from "zod";
import { COMMON_SOURCES, DAMAGE, DAMAGE_KEYS, DRAWBACK_KEYS, DRAWBACKS, EXTRAS, extraOf, extrasFor, extraSuits, guardedBy, ORIGIN_KEYS, ORIGINS, WEAKNESS_KINDS, weaknessLine, type DamageType, type Drawback, type ExtraKey, type Weakness, type WeaknessKind } from "@/lib/powers";
import { ATTRIBUTE_KEYS, type StatBlock } from "@/lib/attributes";
import { previewOf, type Moving } from "@/lib/mending";
import { RULES } from "@/lib/rules";
import type { AbilitySpec, Rank } from "@/lib/stats";
import { isTwist, kindOf, lengthsOf, REACH, readSupport, SUPPORT_KINDS, TWISTS, twistsFor, type SupportKind } from "@/lib/support";
import type { CharacterInput, characterSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { Field, FormError, selectClass } from "../field";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

type Props = { register: UseFormRegister<CharacterInput>; control: Control<CharacterInput, unknown, z.output<typeof characterSchema>>; setValue: UseFormSetValue<CharacterInput>; errors: FieldErrors<CharacterInput> };

export const SourceNames = () => (
  <datalist id="source-names">
    {COMMON_SOURCES.map((s) => (
      <option key={s} value={s} />
    ))}
  </datalist>
);

const typeOptions = DAMAGE_KEYS.map((key) => (
  <option key={key} value={key}>
    {DAMAGE[key].label}: {DAMAGE[key].does.toLowerCase()}
  </option>
));

/** Where a move comes from, and what it is made of. The same for attacks and support moves. */
function Origins({ index, register, control, setValue, errors, hint }: Props & { index: number; hint: string }) {
  const a = useWatch({ control, name: `abilities.${index}` });
  const bad = errors.abilities?.[index];
  const key = (name: string) => `ability-${index}-${name}`;
  return (
    <>
      <Field id={key("origin")} label="Comes from" hint={ORIGINS[a.origin ?? "innate"].does}>
        <select id={key("origin")} {...register(`abilities.${index}.origin`)} className={selectClass}>
          {ORIGIN_KEYS.map((k) => (
            <option key={k} value={k}>
              {ORIGINS[k].label}
            </option>
          ))}
        </select>
      </Field>
      <Sources id={key("sources")} hint={hint} value={a.sources ?? []} error={bad?.sources?.message ?? bad?.sources?.[0]?.message ?? bad?.sources?.[1]?.message} onChange={(next) => setValue(`abilities.${index}.sources`, next, { shouldDirty: true, shouldValidate: Boolean(bad) })} />
    </>
  );
}

/** What a support move does, for whom and for how long, with the numbers it has on this sheet. */
export function SupportMove({ index, register, control, setValue, errors, rank }: Props & { index: number; rank: Rank }) {
  const sheet = useWatch({ control });
  const a = useWatch({ control, name: `abilities.${index}` });
  const bad = errors.abilities?.[index];
  const key = (name: string) => `ability-${index}-${name}`;
  const kind = a.support ?? null;
  const info = kind && kindOf(kind);
  const lengths = kind ? lengthsOf(kind) : [];
  const set = (field: "support" | "reach" | "lasts" | "twist" | "extra" | "cooldown" | "cost", value: string | number | null) => setValue(`abilities.${index}.${field}`, value as never, { shouldDirty: true, shouldValidate: Boolean(bad) });
  const chooseKind = (next: SupportKind | null) => {
    set("support", next);
    if (!next) return;
    const now = readSupport({ support: next, reach: a.reach, lasts: a.lasts, twist: a.twist })!;
    for (const field of ["reach", "lasts", "twist"] as const) set(field, now[field]);
    // Some of them need a longer wait or a bigger price. Setting it for them beats telling them off.
    const needs = kindOf(next);
    if (!(a.cost >= needs.minCost)) set("cost", needs.minCost);
    if (!(a.cooldown >= needs.minCooldown)) set("cooldown", needs.minCooldown);
  };
  const more = a.twist ?? a.extra ?? "";
  const chooseMore = (next: string) => {
    set("twist", isTwist(next) ? next : null);
    set("extra", next === "ultimate" ? next : null);
    const wait = extraOf("ultimate")!.minCooldown ?? 0;
    if (next === "ultimate" && !(a.cooldown >= wait)) set("cooldown", wait);
  };
  const support = readSupport(a);
  const stats = Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, Number(sheet.stats?.[k]) || 0])) as StatBlock;
  const passives = (sheet.abilities ?? []).filter((x) => x?.type === "PASSIVE").map((x) => ({ ...x, type: "PASSIVE" })) as AbilitySpec[];

  return (
    <div className="mt-4 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={key("support")} label="What it does" error={bad?.support?.message} hint={info ? info.does : "Heal, shield, or stand in front of somebody"} className="sm:col-span-2">
          <select id={key("support")} value={kind ?? ""} onChange={(e) => chooseKind((e.target.value || null) as SupportKind | null)} aria-invalid={Boolean(bad?.support)} aria-describedby={`${key("support")}-note`} className={selectClass}>
            <option value="">Choose one</option>
            {[false, true].map((team) => (
              <optgroup key={String(team)} label={team ? "With others on your side" : "Anywhere, in duels too"}>
                {SUPPORT_KINDS.filter((k) => Boolean(kindOf(k).team) === team).map((k) => (
                  <option key={k} value={k}>
                    {kindOf(k).label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        {info && (
          <>
            {info.reach.length > 1 && (
              <Field id={key("reach")} label="Who it is for" error={bad?.reach?.message} hint={a.reach && a.reach !== "ally" && a.reach !== "self" ? "The more people, the less for each of them" : "In a duel there is only yourself"}>
                <select id={key("reach")} value={a.reach ?? ""} onChange={(e) => set("reach", e.target.value)} aria-invalid={Boolean(bad?.reach)} aria-describedby={`${key("reach")}-note`} className={selectClass}>
                  {info.reach.map((k) => (
                    <option key={k} value={k}>
                      {REACH[k].label}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {lengths.length > 0 && (
              <Field id={key("lasts")} label="For how long" error={bad?.lasts?.message} hint="The longer, the less each time">
                <select id={key("lasts")} value={a.lasts ?? ""} onChange={(e) => set("lasts", Number(e.target.value))} aria-invalid={Boolean(bad?.lasts)} aria-describedby={`${key("lasts")}-note`} className={selectClass}>
                  {lengths.map((n) => (
                    <option key={n} value={n}>
                      {n} {kind === "haven" ? "round" : "turn"}
                      {n > 1 && "s"}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field id={key("twist")} label="Extra (optional)" error={bad?.twist?.message ?? bad?.extra?.message} hint={isTwist(a.twist) ? TWISTS[a.twist].does : (extraOf(a.extra)?.does ?? "One thing that is special about it")}>
              <select id={key("twist")} value={more} onChange={(e) => chooseMore(e.target.value)} aria-describedby={`${key("twist")}-note`} className={selectClass}>
                <option value="">None</option>
                {twistsFor(kind!).map((k) => (
                  <option key={k} value={k}>
                    {TWISTS[k].label}
                    {TWISTS[k].price > 0 && `, +${TWISTS[k].price} energy`}
                  </option>
                ))}
                {!info.flat && <option value="ultimate">{EXTRAS.ultimate.label}</option>}
              </select>
            </Field>
            <Origins index={index} register={register} control={control} setValue={setValue} errors={errors} hint="Kryptonite, or yellow light. Somebody who cannot stand that gets nothing out of it themselves. Two at most, with a comma." />
          </>
        )}
      </div>
      {support && <SupportPreview move={{ id: "x", name: a.name || "This", type: "SUPPORT", attribute: a.attribute in stats ? a.attribute : "energy", cost: a.cost || 0, cooldown: a.cooldown || 0, damageType: null, extra: a.extra === "ultimate" ? "ultimate" : null, origin: "innate", sources: [], support }} stats={stats} rank={rank} passives={passives} />}
    </div>
  );
}

/** What it would do in a fight for somebody with the same HP, worked out the way a fight does it. */
function SupportPreview({ move, stats, rank, passives }: { move: Moving; stats: StatBlock; rank: Rank; passives: AbilitySpec[] }) {
  const lines = previewOf(move, { stats, rank, abilities: passives });
  return (
    <div className="rounded-md border-l-[6px] border-good bg-well p-4" aria-live="polite" data-testid="support-preview">
      <p className="text-sm text-muted-foreground">On this sheet, in a fight</p>
      <p className="display num mt-1 text-4xl text-good">{lines.big}</p>
      <ul className="mt-1.5 space-y-0.5 text-sm">
        {lines.more.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </div>
  );
}

/** What an active ability is made of: its damage type, its one extra, and where it comes from. */
export function AttackFields({ index, register, control, setValue, errors }: Props & { index: number }) {
  const a = useWatch({ control, name: `abilities.${index}` });
  const bad = errors.abilities?.[index];
  const key = (name: string) => `ability-${index}-${name}`;
  const extra = extraOf(a.extra);
  const set = (field: "extra" | "cooldown" | "cost" | "damageType", value: ExtraKey | DamageType | number | null) => setValue(`abilities.${index}.${field}`, value as never, { shouldDirty: true, shouldValidate: Boolean(bad) });

  const chooseType = (type: DamageType | null) => {
    set("damageType", type);
    if (a.extra && !extraSuits(a.extra, type)) set("extra", null);
  };
  const chooseExtra = (next: ExtraKey | null) => {
    set("extra", next);
    // Some extras need a longer wait or a bigger price. Setting it for them beats telling them off.
    const needs = extraOf(next);
    if (needs?.minCooldown && !(a.cooldown >= needs.minCooldown)) set("cooldown", needs.minCooldown);
    if (needs?.minCost && !(a.cost >= needs.minCost)) set("cost", needs.minCost);
  };

  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      <Field id={key("damageType")} label="Damage type" error={bad?.damageType?.message} hint={a.damageType ? `${guardedBy(a.damageType) === "intelligence" ? "Intelligence" : "Durability"} protects against this` : "What it hurts with"}>
        <select id={key("damageType")} value={a.damageType ?? ""} onChange={(e) => chooseType((e.target.value || null) as DamageType | null)} aria-invalid={Boolean(bad?.damageType)} aria-describedby={`${key("damageType")}-note`} className={selectClass}>
          <option value="">Choose one</option>
          {typeOptions}
        </select>
      </Field>
      <Field id={key("extra")} label="Extra (optional)" error={bad?.extra?.message} hint={extra ? extra.does : "One thing it does besides damage"}>
        <select id={key("extra")} value={a.extra ?? ""} disabled={!a.damageType} onChange={(e) => chooseExtra((e.target.value || null) as ExtraKey | null)} aria-describedby={`${key("extra")}-note`} className={cn(selectClass, "disabled:opacity-60")}>
          <option value="">None</option>
          {a.damageType &&
            extrasFor(a.damageType).map((k) => {
              const price = EXTRAS[k].price(a.cost || 0);
              return (
                <option key={k} value={k}>
                  {EXTRAS[k].label}
                  {price > 0 && `, +${price} energy`}
                </option>
              );
            })}
        </select>
      </Field>
      <Origins index={index} register={register} control={control} setValue={setValue} errors={errors} hint="Kryptonite, or yellow light. Finds the people who are weak to it. Two at most, with a comma." />
    </div>
  );
}

/** Up to two names, typed with a comma between them. */
function Sources({ id, value, error, hint, onChange }: { id: string; value: string[]; error?: string; hint: string; onChange: (next: string[]) => void }) {
  const [text, setText] = useState(value.join(", "));
  return (
    <Field id={id} label="Made of (optional)" error={error} hint={hint}>
      <Input
        id={id}
        value={text}
        list={text.includes(",") ? undefined : "source-names"}
        autoComplete="off"
        onChange={(e) => {
          setText(e.target.value);
          onChange(e.target.value.split(",").map((s) => s.trim()).filter(Boolean));
        }}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-note`}
      />
    </Field>
  );
}

const BLANK: Record<WeaknessKind, Weakness> = {
  broad: { kind: "broad", type: "kinetic", why: "" },
  specific: { kind: "specific", source: "", why: "" },
  suppress: { kind: "suppress", source: "", why: "" },
  drawback: { kind: "drawback", drawback: "drain", why: "" },
};

/** The step where every character gets something to be afraid of, and one thing they shrug off. */
export function WeaknessStep({ register, control, setValue, errors }: Props) {
  const weaknesses = (useWatch({ control, name: "weaknesses" }) ?? []) as Weakness[];
  const resistance = useWatch({ control, name: "resistance" });
  const problem = errors.weaknesses?.message ?? errors.weaknesses?.root?.message;
  const save = (next: Weakness[]) => setValue("weaknesses", next, { shouldDirty: true, shouldValidate: Boolean(errors.weaknesses || errors.resistance) });
  const [first, second] = weaknesses;
  const broad = first?.kind === "broad" ? first : null;

  return (
    <div className="max-w-4xl space-y-12">
      <SourceNames />
      <section>
        <h2 className="text-2xl">What hurts them most</h2>
        <p className="mb-4 text-muted-foreground">Everybody has one. Hits of this type do {Math.round((RULES.broadWeakness - 1) * 100)}% more to them.</p>
        <FormError>{problem}</FormError>
        <fieldset className={cn(problem && "mt-4")}>
          <legend className="sr-only">Weak to this damage type</legend>
          <TypeGrid name="weak-type" value={broad?.type ?? null} blocked={[resistance?.type, second?.kind === "broad" ? second.type : null]} onChange={(type) => save([{ kind: "broad", type, why: broad?.why ?? "" }, ...(second ? [second] : [])])} />
        </fieldset>
        {broad && (
          <Field id="weakness-0-why" label="Why? (optional)" hint="Shown on their page" error={errors.weaknesses?.[0]?.why?.message} className="mt-4">
            <Input id="weakness-0-why" {...register("weaknesses.0.why")} placeholder="Their armor conducts" aria-describedby="weakness-0-why-note" />
          </Field>
        )}
      </section>

      <section>
        <h2 className="text-2xl">A second weakness (optional)</h2>
        <p className="mb-4 text-muted-foreground">For the ones everybody knows about, such as Kryptonite, or yellow for a Green Lantern.</p>
        {!second ? (
          <Button type="button" variant="outline" className="h-14 w-full border-2 border-dashed" disabled={!broad} onClick={() => save([first, BLANK.specific])}>
            <Plus /> {broad ? "Add another weakness" : "Choose the first one before this"}
          </Button>
        ) : (
          <SecondWeakness key={second.kind} weakness={second} taken={broad?.type ?? null} resisted={resistance?.type ?? null} errors={errors} onChange={(next) => save([first, next])} onRemove={() => save([first])} />
        )}
      </section>

      <section>
        <h2 className="text-2xl">What they shrug off (optional)</h2>
        <p className="mb-4 text-muted-foreground">One damage type does {Math.round(RULES.minorResistance * 100)}% less to them. The first is free, and the shop sells more once they are approved.</p>
        <FormError>{errors.resistance?.message ?? errors.resistance?.root?.message}</FormError>
        <fieldset className={cn(errors.resistance && "mt-4")}>
          <legend className="sr-only">Resists this damage type</legend>
          <TypeGrid name="resist-type" value={resistance?.type ?? null} blocked={weaknesses.map((w) => (w.kind === "broad" ? w.type : null))} onChange={(type) => setValue("resistance", { type, origin: resistance?.origin ?? "innate" }, { shouldDirty: true, shouldValidate: Boolean(errors.resistance || errors.weaknesses) })} />
        </fieldset>
        {resistance && (
          <div className="mt-4 flex flex-wrap items-end gap-4">
            <Field id="resistance-origin" label="Comes from" hint={ORIGINS[resistance.origin].does} className="min-w-0 flex-1 basis-60">
              <select id="resistance-origin" {...register("resistance.origin")} className={selectClass} aria-describedby="resistance-origin-note">
                {ORIGIN_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {ORIGINS[k].label}
                  </option>
                ))}
              </select>
            </Field>
            <Button type="button" variant="ghost" onClick={() => setValue("resistance", null, { shouldDirty: true, shouldValidate: true })}>
              <X /> No resistance
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}

function TypeGrid({ name, value, blocked, onChange }: { name: string; value: DamageType | null; blocked: (DamageType | null | undefined)[]; onChange: (type: DamageType) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
      {DAMAGE_KEYS.map((key) => {
        const off = blocked.includes(key) && value !== key;
        return (
          <label key={key} className={cn("flex cursor-pointer flex-col rounded-md border border-input px-3.5 py-2.5 transition-colors hover:bg-accent has-checked:border-gold has-checked:bg-accent has-checked:shadow-[inset_0_0_0_1px_var(--gold)] has-focus-visible:ring-3 has-focus-visible:ring-ring/60", off && "cursor-not-allowed opacity-50 hover:bg-transparent")}>
            <input type="radio" name={name} value={key} className="sr-only" checked={value === key} disabled={off} onChange={() => onChange(key)} />
            <span className="leading-tight font-bold">{DAMAGE[key].label}</span>
            <span className="text-sm leading-snug text-muted-foreground">{DAMAGE[key].does}</span>
          </label>
        );
      })}
    </div>
  );
}

function SecondWeakness({ weakness: w, taken, resisted, errors, onChange, onRemove }: { weakness: Weakness; taken: DamageType | null; resisted: DamageType | null; errors: FieldErrors<CharacterInput>; onChange: (next: Weakness) => void; onRemove: () => void }) {
  const bad = errors.weaknesses?.[1] as Partial<Record<"kind" | "type" | "source" | "drawback" | "why", { message?: string }>> | undefined;
  const free = DAMAGE_KEYS.filter((k) => k !== taken && k !== resisted);
  const written = w.kind !== "specific" && w.kind !== "suppress" ? true : w.source.trim().length > 1;
  return (
    <div className="rounded-md bg-card p-5">
      <div className="flex gap-3">
        <Field id="weakness-1-kind" label="Kind" error={bad?.kind?.message} hint={WEAKNESS_KINDS[w.kind].does} className="min-w-0 flex-1">
          <select id="weakness-1-kind" value={w.kind} onChange={(e) => onChange({ ...BLANK[e.target.value as WeaknessKind], ...(e.target.value === "broad" && { type: free[0] }), why: w.why } as Weakness)} aria-describedby="weakness-1-kind-note" className={selectClass}>
            {(["specific", "suppress", "drawback", "broad"] as const).map((k) => (
              <option key={k} value={k}>
                {WEAKNESS_KINDS[k].label}
              </option>
            ))}
          </select>
        </Field>
        <Button type="button" variant="ghost" size="icon" className="mt-7.5" onClick={onRemove} aria-label="Remove the second weakness">
          <X />
        </Button>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {w.kind === "broad" && (
          <Field id="weakness-1-type" label="Damage type" error={bad?.type?.message}>
            <select id="weakness-1-type" value={w.type} onChange={(e) => onChange({ ...w, type: e.target.value as DamageType })} className={selectClass}>
              {free.map((k) => (
                <option key={k} value={k}>
                  {DAMAGE[k].label}
                </option>
              ))}
            </select>
          </Field>
        )}
        {w.kind === "drawback" && (
          <Field id="weakness-1-drawback" label="Limit" error={bad?.drawback?.message} hint={DRAWBACKS[w.drawback].does}>
            <select id="weakness-1-drawback" value={w.drawback} onChange={(e) => onChange({ ...w, drawback: e.target.value as Drawback })} aria-describedby="weakness-1-drawback-note" className={selectClass}>
              {DRAWBACK_KEYS.map((k) => (
                <option key={k} value={k}>
                  {DRAWBACKS[k].label}
                </option>
              ))}
            </select>
          </Field>
        )}
        {(w.kind === "specific" || w.kind === "suppress") && (
          <Field id="weakness-1-source" label="What is it?" error={bad?.source?.message} hint="Attacks made of this set it off">
            <Input id="weakness-1-source" value={w.source} list="source-names" autoComplete="off" onChange={(e) => onChange({ ...w, source: e.target.value })} aria-invalid={Boolean(bad?.source)} aria-describedby="weakness-1-source-note" placeholder={w.kind === "suppress" ? "Yellow light" : "Kryptonite"} />
          </Field>
        )}
        <Field id="weakness-1-why" label={w.kind === "specific" || w.kind === "suppress" ? "Why?" : "Why? (optional)"} error={bad?.why?.message} hint="How it fits their story">
          <Input id="weakness-1-why" value={w.why} onChange={(e) => onChange({ ...w, why: e.target.value })} aria-invalid={Boolean(bad?.why)} aria-describedby="weakness-1-why-note" />
        </Field>
      </div>
      {written && <p className="mt-4 font-semibold text-gold-ink">{weaknessLine(w)}</p>}
    </div>
  );
}
