"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useFieldArray, useForm, useWatch, type Control, type FieldErrors, type FieldPath, type UseFormRegister, type UseFormSetValue } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { ABILITY_TYPES, abilityEffect, abilityNotes, type AbilityKind, sentences } from "@/lib/ability-text";
import { ATTRIBUTE_KEYS, ATTRIBUTE_LIST, ATTRIBUTES, type AttributeKey, type StatBlock } from "@/lib/attributes";
import type { Allowance } from "@/lib/characters";
import { api, ClientError, errorMessage } from "@/lib/client";
import { nameKey } from "@/lib/names";
import { DAMAGE, weaknessLine, type Weakness } from "@/lib/powers";
import { RULES } from "@/lib/rules";
import { EMPTY_CHARACTER, type CharacterDraft } from "@/lib/character-defaults";
import { characterSchema, type CharacterInput } from "@/lib/schemas";
import { abilityLimits, attributeCeiling, calculateTotal, getRank, maxHp, resolveAttack } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "../animated-number";
import { Portrait } from "../avatar";
import { toLoadout } from "../cosmetics";
import { Field, FormError } from "../field";
import { DraftNote, OtherVersion } from "../forum/draft-note";
import { ImageUpload } from "../image-upload";
import { RankBadge } from "../rank-badge";
import { useRanks } from "../ranks-context";
import { StatPanels } from "../stat-panels";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { useDraft, type DraftKind } from "../use-draft";
import { LoadoutEditor, type Wearable } from "./loadout";
import { KindPicker, whyNot } from "./kind-picker";
import { AttackFields, selectClass, SourceNames, WeaknessStep } from "./power-fields";

type Output = z.output<typeof characterSchema>;
const STEPS: { title: string; fields: FieldPath<CharacterInput>[] }[] = [
  { title: "Identity", fields: ["kind", "name", "alias", "species", "factionId", "backstory", "portraitUrl"] },
  { title: "Stats", fields: ["stats"] },
  { title: "Abilities", fields: ["abilities"] },
  { title: "Weakness", fields: ["weaknesses", "resistance"] },
  { title: "Loadout", fields: ["cosmetics"] },
  { title: "Submit", fields: [] },
];

/** Shapes, not totals. Each is scaled to the points this character has. */
const BUILDS: { name: string; shape: StatBlock }[] = [
  { name: "Powerhouse", shape: { strength: 34, speed: 10, intelligence: 8, durability: 25, energy: 9, combat: 13 } },
  { name: "Speedster", shape: { strength: 8, speed: 38, intelligence: 14, durability: 13, energy: 18, combat: 8 } },
  { name: "Strategist", shape: { strength: 9, speed: 15, intelligence: 33, durability: 14, energy: 8, combat: 20 } },
  { name: "Conduit", shape: { strength: 6, speed: 14, intelligence: 16, durability: 17, energy: 38, combat: 8 } },
  { name: "Martial artist", shape: { strength: 13, speed: 20, intelligence: 13, durability: 14, energy: 6, combat: 33 } },
];

/** A new sheet is a lot of typing, so it is kept like any other writing. Changes to a finished sheet start from the sheet instead. */
const sheetKind = (wanted: string): DraftKind<CharacterDraft> => {
  const read = (found: Record<string, unknown>): CharacterDraft => ({ ...EMPTY_CHARACTER, ...found, abilities: (Array.isArray(found.abilities) ? found.abilities : []).map((a: object) => ({ damageType: null, extra: null, origin: "innate", sources: [], ...a })) }) as unknown as CharacterDraft;
  return {
    blank: wanted ? { ...EMPTY_CHARACTER, kind: "CANON", name: wanted } : EMPTY_CHARACTER,
    worth: (d) => Boolean(d.name || d.alias || d.backstory),
    read,
    fromText: (text) => {
      try {
        return read(JSON.parse(text));
      } catch {
        return EMPTY_CHARACTER;
      }
    },
  };
};

export function CharacterForm({ characterId, defaults, wanted = "", pointCap, owned, factions, allowed, holdsPlace = false }: { characterId?: string; defaults: CharacterDraft; /** Somebody from the wanted list, to start a new sheet with. */ wanted?: string; pointCap: number; owned: Wearable[]; factions: { id: string; name: string; motto: string }[]; allowed: Allowance; /** Whether this character already has their slot or token, so sending them in again takes nothing. */ holdsPlace?: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(characterId ? STEPS.length - 1 : 0);
  const [serverError, setServerError] = useState<string | null>(null);
  const [sheet] = useState(() => sheetKind(wanted));
  const draft = useDraft(characterId ? null : "character", sheet);
  const { keeper } = draft;
  const top = useRef<HTMLDivElement>(null);
  const form = useForm<CharacterInput, unknown, Output>({ resolver: zodResolver(characterSchema), defaultValues: characterId ? defaults : sheet.blank, mode: "onTouched" });
  const { register, control, handleSubmit, trigger, setValue, setError, reset, getValues, formState } = form;
  const { errors, isSubmitting } = formState;

  useEffect(() => {
    if (characterId) return;
    const subscription = form.watch(() => keeper.set(getValues() as CharacterDraft));
    return () => subscription.unsubscribe();
  }, [characterId, form, getValues, keeper]);
  // The draft arrived, or they swapped to another one.
  useEffect(() => {
    if (draft.turn) reset(keeper.read().data);
  }, [draft.turn, keeper, reset]);
  // A draft of somebody else, found when they came here to play one from the wanted list.
  const { name, alias } = draft.data;
  const unfinished = wanted && draft.back && ![name, alias].some((n) => n && nameKey(n) === nameKey(wanted)) ? alias || name || "somebody" : null;

  const go = (next: number) => {
    setStep(next);
    setReached((r) => Math.max(r, next));
    top.current?.scrollIntoView({ block: "start" });
  };
  const kind: CharacterInput["kind"] | undefined = useWatch({ control, name: "kind" });
  const blocked = holdsPlace && kind === defaults.kind ? null : whyNot(kind, allowed);
  const overCap = calculateTotal(useWatch({ control, name: "stats" })) > pointCap;

  const submit = handleSubmit(
    async (value) => {
      setServerError(null);
      try {
        const { id, tokenSpent } = await keeper.send(() => api<{ id: string; tokenSpent?: boolean }>(characterId ? `/api/characters/${characterId}` : "/api/characters", { method: characterId ? "PATCH" : "POST", json: value }), keeper.read().data);
        toast.success(`${value.alias || value.name} is with the moderators`, { description: tokenSpent ? "One OC token spent. You will be told as soon as they have looked." : "You will be told as soon as they have looked." });
        router.push(`/characters/${id}`);
        router.refresh();
      } catch (e) {
        if (e instanceof ClientError) for (const [path, message] of Object.entries(e.fields)) setError(path as FieldPath<CharacterInput>, { message });
        setServerError(errorMessage(e));
      }
    },
    (invalid) => {
      // Take them to the first step with a problem in it.
      const index = STEPS.findIndex((s) => s.fields.some((f) => f in invalid));
      if (index >= 0) go(index);
    },
  );

  return (
    <div ref={top} className="scroll-mt-24">
      {unfinished && (
        <div className="mb-8 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-md bg-card p-5">
          <p className="min-w-0 flex-1 basis-60 [overflow-wrap:anywhere]">
            You were in the middle of <strong>{unfinished}</strong>, so that is what you see here.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              keeper.startOver();
              setStep(0);
              setReached(0);
            }}
          >
            Start over as {wanted}
          </Button>
        </div>
      )}
      <OtherVersion draft={draft} />
      <ol className="mb-8 grid grid-cols-3 gap-x-1 gap-y-2 sm:grid-cols-6">
        {STEPS.map((s, i) => {
          const broken = s.fields.some((f) => f in errors) || (i === 1 && overCap);
          return (
            <li key={s.title}>
              <button
                type="button"
                disabled={i > reached}
                aria-current={i === step ? "step" : undefined}
                onClick={() => go(i)}
                className={cn(
                  "flex w-full items-center gap-2 border-t-4 border-border pt-2.5 pb-1 text-left font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/60 disabled:cursor-default disabled:text-muted-foreground max-sm:text-sm",
                  i <= step && "border-gold",
                  broken && "border-crimson",
                )}
              >
                <span className="truncate">{s.title}</span>
                {i < reached && !broken && i !== step && <Check className="size-4 shrink-0 text-good max-sm:hidden" aria-label="Done" />}
              </button>
            </li>
          );
        })}
      </ol>

      <form onSubmit={submit} noValidate>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.18 }}>
            {step === 0 && (
              <div className="space-y-8">
                <KindPicker value={kind} onChange={(next) => setValue("kind", next, { shouldDirty: true, shouldValidate: true })} allowed={allowed} blocked={blocked} current={characterId ? defaults.kind : undefined} error={errors.kind?.message} />
                <Identity register={register} control={control} setValue={setValue} errors={errors} factions={factions} />
              </div>
            )}
            {step === 1 && <Stats control={control} setValue={setValue} errors={errors} pointCap={pointCap} />}
            {step === 2 && <Abilities register={register} control={control} setValue={setValue} errors={errors} />}
            {step === 3 && <WeaknessStep register={register} control={control} setValue={setValue} errors={errors} />}
            {step === 4 && <Look owned={owned} selected={getValues("cosmetics") ?? []} onChange={(ids) => setValue("cosmetics", ids, { shouldDirty: true })} />}
            {step === 5 && <Review control={control} owned={owned} editing={Boolean(characterId)} />}
          </motion.div>
        </AnimatePresence>

        <div className="mt-10 space-y-4 border-t pt-6">
          <FormError>{serverError ?? (step === STEPS.length - 1 ? blocked : null)}</FormError>
          <div className="flex flex-wrap gap-2.5">
            {step > 0 && (
              <Button type="button" variant="outline" size="lg" onClick={() => go(step - 1)}>
                Back
              </Button>
            )}
            {step < STEPS.length - 1 ? (
              <Button
                key="next"
                type="button"
                size="lg"
                disabled={step === 1 && overCap}
                onClick={async () => {
                  if (await trigger(STEPS[step].fields, { shouldFocus: true })) go(step + 1);
                }}
              >
                Next: {STEPS[step + 1].title.toLowerCase()}
              </Button>
            ) : (
              <Button key="submit" type="submit" variant="gold" size="lg" disabled={isSubmitting || overCap || blocked !== null}>
                {isSubmitting ? "Sending" : "Send for review"}
              </Button>
            )}
            <span className="flex items-center text-sm text-muted-foreground">
              <DraftNote draft={draft} />
            </span>
          </div>
        </div>
      </form>
    </div>
  );
}

type StepProps = { register: UseFormRegister<CharacterInput>; control: Control<CharacterInput, unknown, Output>; setValue: UseFormSetValue<CharacterInput>; errors: FieldErrors<CharacterInput> };

function Identity({ register, control, setValue, errors, factions }: StepProps & { factions: { id: string; name: string; motto: string }[] }) {
  const [portrait, name, story, factionId] = useWatch({ control, name: ["portraitUrl", "name", "backstory", "factionId"] });
  return (
    <div className="grid grid-cols-1 gap-x-12 gap-y-8 md:grid-cols-[14rem_minmax(0,1fr)]">
      <div className="space-y-4 max-md:flex max-md:items-start max-md:gap-5">
        <Portrait src={portrait} name={name || "your character"} className="w-32 md:w-full" sizes="224px" />
        <ImageUpload kind="portrait" value={portrait ?? null} onChange={(url) => setValue("portraitUrl", url, { shouldDirty: true })} label="Upload a portrait" />
      </div>
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field id="name" label="Name" hint="Barry Allen, Diana of Themyscira" error={errors.name?.message}>
            <Input id="name" {...register("name")} aria-invalid={Boolean(errors.name)} aria-describedby="name-note" />
          </Field>
          <Field id="alias" label="Alias (optional)" hint="The Flash, Wonder Woman. Shown on posts when set." error={errors.alias?.message}>
            <Input id="alias" {...register("alias")} aria-describedby="alias-note" />
          </Field>
          <Field id="species" label="Species (optional)" error={errors.species?.message}>
            <Input id="species" {...register("species")} placeholder="Human, Kryptonian, Amazon" />
          </Field>
          <Field id="factionId" label="Faction (optional)" hint={factions.find((f) => f.id === factionId)?.motto}>
            <select
              id="factionId"
              value={factionId ?? ""}
              onChange={(e) => setValue("factionId", e.target.value || null, { shouldDirty: true })}
              className="h-10 w-full rounded-md border border-input bg-field px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <option value="">No faction</option>
              {factions.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field id="backstory" label="Backstory" error={errors.backstory?.message} hint={`What they want, and what gets in the way. ${story?.length ?? 0} characters; at least 80.`}>
          <Textarea id="backstory" {...register("backstory")} rows={12} aria-invalid={Boolean(errors.backstory)} aria-describedby="backstory-note" className="min-h-80 px-4 py-3 font-prose !text-[1.0625rem] leading-relaxed" />
        </Field>
      </div>
    </div>
  );
}

function scaleBuild(shape: StatBlock, cap: number): StatBlock {
  const total = calculateTotal(shape);
  const ceiling = attributeCeiling(cap);
  const next = Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, Math.min(ceiling, Math.max(RULES.attributeMin, Math.floor((shape[k] / total) * cap)))])) as StatBlock;
  // Rounding down leaves a few points over. Give them to the smallest attributes.
  for (let left = cap - calculateTotal(next); left > 0; left--) {
    const lowest = [...ATTRIBUTE_KEYS].sort((a, b) => next[a] - next[b])[0];
    next[lowest] += 1;
  }
  return next;
}

function Stats({ control, setValue, errors, pointCap }: Omit<StepProps, "register"> & { pointCap: number }) {
  const ranks = useRanks();
  const stats = useWatch({ control, name: "stats" });
  const [start] = useState(stats);
  const safe = Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, Number.isFinite(stats[k]) ? stats[k] : 0])) as StatBlock;
  const total = calculateTotal(safe);
  const left = pointCap - total;
  const rank = getRank(total, ranks);
  const strike = resolveAttack({ stats: safe, rank, abilities: [] }, { stats: safe, rank, abilities: [] });
  const set = (key: AttributeKey, value: number) => setValue("stats", { ...safe, [key]: value }, { shouldDirty: true, shouldValidate: Boolean(errors.stats) });

  return (
    <div className="grid grid-cols-1 gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        <p className="flex items-baseline gap-3" aria-live="polite">
          <AnimatedNumber value={Math.abs(left)} className={cn("display num text-7xl", left < 0 ? "text-crimson-ink" : "text-gold-ink")} />
          <span className="text-lg text-muted-foreground">{left < 0 ? `${left === -1 ? "point" : "points"} too many` : `of ${pointCap} points left to place`}</span>
        </p>
        <div className="space-y-4">
          {ATTRIBUTE_LIST.map(({ key, label, does, color }) => {
            const ceiling = Math.max(attributeCeiling(pointCap), start[key]);
            const message = errors.stats?.[key]?.message;
            return (
              <div key={key}>
                <div className="flex items-end justify-between gap-4">
                  <label htmlFor={`stat-${key}`} className="min-w-0">
                    <span className="block text-lg leading-tight font-bold">{label}</span>
                    <span className="block text-sm text-muted-foreground">{does}</span>
                  </label>
                  <Input
                    id={`stat-${key}`}
                    type="number"
                    inputMode="numeric"
                    min={RULES.attributeMin}
                    max={ceiling}
                    value={Number.isFinite(stats[key]) ? stats[key] : ""}
                    onChange={(e) => set(key, e.target.value === "" ? Number.NaN : Math.min(ceiling, Math.trunc(Number(e.target.value))))}
                    onBlur={() => set(key, Math.max(RULES.attributeMin, safe[key]))}
                    aria-describedby={message ? `stat-${key}-error` : undefined}
                    className="num w-18 shrink-0 text-center !text-lg font-extrabold"
                  />
                </div>
                <input type="range" aria-label={`${label} slider`} min={RULES.attributeMin} max={ceiling} value={safe[key]} onChange={(e) => set(key, Number(e.target.value))} className="range mt-1" style={{ "--fill": `${((safe[key] - RULES.attributeMin) / (ceiling - RULES.attributeMin)) * 100}%`, "--tone": color } as CSSProperties} />
                {message && (
                  <p id={`stat-${key}-error`} className="text-sm font-semibold text-destructive">
                    {message}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-7">
        <div>
          <p className="mb-2 font-bold">Start from a build</p>
          <div className="flex flex-wrap gap-2">
            {BUILDS.map((b) => (
              <Button key={b.name} type="button" variant="outline" size="sm" onClick={() => setValue("stats", scaleBuild(b.shape, pointCap), { shouldDirty: true, shouldValidate: true })}>
                {b.name}
              </Button>
            ))}
          </div>
        </div>
        <StatPanels stats={safe} scale={attributeCeiling(pointCap)} height="h-56 sm:h-72" />
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t pt-5 sm:grid-cols-4">
          <div>
            <dt className="mb-1 text-sm text-muted-foreground">Rank</dt>
            <dd>
              <RankBadge rank={rank.rankName} />
            </dd>
          </div>
          {[
            ["HP", maxHp(safe, rank)],
            ["Energy", safe.energy],
            ["Strike", strike.log.attack],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd>
                <AnimatedNumber value={value as number} className="num text-2xl font-extrabold" />
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-muted-foreground">
          One attribute can hold at most {attributeCeiling(pointCap)}, and none can go below {RULES.attributeMin}.
        </p>
      </div>
    </div>
  );
}

function Abilities({ register, control, setValue, errors }: StepProps) {
  const { fields, append, remove } = useFieldArray({ control, name: "abilities" });
  const abilities = useWatch({ control, name: "abilities" });
  const energy = useWatch({ control, name: "stats.energy" });
  const ranks = useRanks();
  const rank = getRank(calculateTotal(useWatch({ control, name: "stats" })), ranks);
  const room = abilityLimits(rank.order);
  const problem = errors.abilities?.message ?? errors.abilities?.root?.message;

  return (
    <div className="space-y-10">
      <SourceNames />
      <FormError>{problem}</FormError>
      {(Object.keys(ABILITY_TYPES) as AbilityKind[]).map((type) => {
        const info = ABILITY_TYPES[type];
        const more = ranks.find((r) => r.order > rank.order && abilityLimits(r.order)[type] > room[type]);
        const mine = fields.map((f, index) => ({ f, index })).filter(({ index }) => abilities[index]?.type === type);
        return (
          <section key={type}>
            <h2 className="text-2xl">{info.label}</h2>
            <p className="mb-3 text-muted-foreground">
              {info.does} Up to {room[type]}.
              {mine.length > room[type] && <strong className="text-destructive"> That is {mine.length - room[type]} too many for {rank.rankName}.</strong>}
              {more && ` Room for one more at ${more.rankName}, from ${more.minTotal} points.`}
            </p>
            <div className="space-y-3">
              {mine.map(({ f, index }) => {
                const a = abilities[index];
                const bad = errors.abilities?.[index];
                const key = (name: string) => `ability-${index}-${name}`;
                return (
                  <div key={f.id} className="rounded-md bg-card p-5">
                    <div className="flex gap-3">
                      <Field id={key("name")} label="Name" error={bad?.name?.message} className="flex-1">
                        <Input id={key("name")} {...register(`abilities.${index}.name`)} aria-invalid={Boolean(bad?.name)} />
                      </Field>
                      <Button type="button" variant="ghost" size="icon" className="mt-7.5" onClick={() => remove(index)} aria-label={`Remove ${a.name || "this ability"}`}>
                        <X />
                      </Button>
                    </div>
                    <Field id={key("description")} label="What it looks like" error={bad?.description?.message} className="mt-4">
                      <Textarea id={key("description")} {...register(`abilities.${index}.description`)} rows={2} className="min-h-18" aria-invalid={Boolean(bad?.description)} />
                    </Field>
                    {type !== "TRAVEL" && (
                      <div className={cn("mt-4 grid gap-4", type === "ACTIVE" && "sm:grid-cols-3")}>
                        <Field id={key("attribute")} label={type === "ACTIVE" ? "Hits with" : "Raises"}>
                          <select id={key("attribute")} {...register(`abilities.${index}.attribute`)} className={cn(selectClass, type === "PASSIVE" && "sm:w-60")}>
                            {ATTRIBUTE_LIST.map((x) => (
                              <option key={x.key} value={x.key}>
                                {x.label}
                              </option>
                            ))}
                          </select>
                        </Field>
                        {type === "ACTIVE" && (
                          <>
                            <Field id={key("cost")} label="Energy cost" error={bad?.cost?.message} hint={`0 to ${Math.min(RULES.maxCost, energy)}`}>
                              <Input id={key("cost")} type="number" min={0} max={Math.min(RULES.maxCost, energy)} {...register(`abilities.${index}.cost`, { valueAsNumber: true })} aria-invalid={Boolean(bad?.cost)} aria-describedby={`${key("cost")}-note`} />
                            </Field>
                            <Field id={key("cooldown")} label="Cooldown" error={bad?.cooldown?.message} hint={`Turns to wait, 0 to ${RULES.maxCooldown}`}>
                              <Input id={key("cooldown")} type="number" min={0} max={RULES.maxCooldown} {...register(`abilities.${index}.cooldown`, { valueAsNumber: true })} aria-invalid={Boolean(bad?.cooldown)} aria-describedby={`${key("cooldown")}-note`} />
                            </Field>
                          </>
                        )}
                      </div>
                    )}
                    {type === "ACTIVE" && <AttackFields index={index} register={register} control={control} setValue={setValue} errors={errors} />}
                    {type !== "TRAVEL" && <p className="mt-4 font-semibold text-gold-ink">{abilityEffect({ ...a, type, cost: a.cost || 0, cooldown: a.cooldown || 0 })}</p>}
                  </div>
                );
              })}
              {mine.length < room[type] && (
                <Button type="button" variant="outline" className="h-14 w-full border-2 border-dashed" onClick={() => append({ name: "", description: "", type, attribute: "energy", cost: type === "ACTIVE" ? Math.min(8, energy) : 0, cooldown: type === "ACTIVE" ? 1 : 0, damageType: null, extra: null, origin: "innate", sources: [] })}>
                  <Plus /> Add {type === "ACTIVE" ? "an active ability" : type === "PASSIVE" ? "a passive ability" : "a travel ability"}
                </Button>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function Look({ owned, selected, onChange }: { owned: Wearable[]; selected: string[]; onChange: (ids: string[]) => void }) {
  const initial = Object.fromEntries(owned.filter((w) => selected.includes(w.id)).map((w) => [w.type, w]));
  return (
    <div className="max-w-4xl space-y-5">
      <p className="text-lg text-muted-foreground">Cosmetics only. Nothing here changes a fight, and you can swap it any time.</p>
      <LoadoutEditor owned={owned} initial={initial} onChange={onChange} />
    </div>
  );
}

function Review({ control, owned, editing }: { control: StepProps["control"]; owned: Wearable[]; editing: boolean }) {
  const ranks = useRanks();
  const value = useWatch({ control }) as CharacterInput;
  const total = calculateTotal(value.stats);
  const loadout = toLoadout(owned.filter((w) => value.cosmetics?.includes(w.id)).map((w) => ({ type: w.type, item: { design: w.design } })));
  return (
    <div className="grid grid-cols-1 gap-x-12 gap-y-8 md:grid-cols-[14rem_minmax(0,1fr)]">
      <Portrait src={value.portraitUrl} name={value.name} loadout={loadout} className="w-40 md:w-full" sizes="224px" />
      <div className="space-y-6">
        <div>
          <h2 className="display text-5xl [overflow-wrap:anywhere]">{value.alias || value.name || "Unnamed"}</h2>
          <p className="mt-2 text-lg text-muted-foreground">{[value.alias && value.name, value.species].filter(Boolean).join(", ")}</p>
          <div className="mt-3 flex items-center gap-4">
            <RankBadge rank={getRank(total, ranks).rankName} />
            <span className="num font-bold">{total} points</span>
          </div>
        </div>
        <StatPanels stats={value.stats} scale={Math.max(40, ...ATTRIBUTE_KEYS.map((k) => value.stats[k])) * 1.08} height="h-36 sm:h-44" />
        {value.abilities.length > 0 && (
          <ul className="space-y-1.5">
            {value.abilities.map((a, i) => (
              <li key={i}>
                <span className="font-bold">{a.name || "Unnamed ability"}</span> <span className="text-muted-foreground">{sentences([abilityEffect({ ...a, cost: a.cost || 0, cooldown: a.cooldown || 0, attribute: a.attribute in ATTRIBUTES ? a.attribute : "energy" }), ...abilityNotes(a)])}</span>
              </li>
            ))}
          </ul>
        )}
        <ul className="space-y-1.5">
          {(value.weaknesses as Weakness[]).map((w, i) => (
            <li key={i}>{weaknessLine(w)}</li>
          ))}
          {value.resistance && <li>Resists {DAMAGE[value.resistance.type].label.toLowerCase()} damage</li>}
        </ul>
        <p className="max-w-xl text-lg">
          {editing
            ? "A moderator reads every change. Until they approve it, this character cannot post or fight."
            : "A moderator reads every new sheet. They will approve it, or send it back with what to change. An approved character earns you 50 coins."}
        </p>
      </div>
    </div>
  );
}
