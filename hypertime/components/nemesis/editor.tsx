"use client";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ATTRIBUTE_KEYS, ATTRIBUTES, type AttributeKey } from "@/lib/attributes";
import { api, useRequest } from "@/lib/client";
import type { Fighter } from "@/lib/combat-engine";
import { effectLine, type Arena } from "@/lib/nemesis/arena";
import { attacksOf, blankFile, BOSS, bossHp, checksOf, fileProblems, GOAL_SIZES, goalRounds, GOALS_LEAST, GOALS_MOST, mostShift, openFile, pointsFor, SPOT_HITS, SPOT_STATUSES, TIER_KEYS, TIERS, WAYS, whenLine, type FileSubject, type Goal, type Phase, type ThreatFile, type TierKey, type Way, type WayKey, type WeakPoint } from "@/lib/nemesis/file";
import { reading } from "@/lib/nemesis/forecast";
import type { ReadingKey } from "@/lib/nemesis/words";
import { nameKey } from "@/lib/names";
import { DAMAGE, DAMAGE_KEYS, STATUS } from "@/lib/powers";
import { cn } from "@/lib/utils";
import { Field, FormError, selectClass } from "../field";
import { DraftNote, OtherVersion } from "../forum/draft-note";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { useDraft, type DraftKind } from "../use-draft";
import { Checks, FileView, ReadingNote } from "./bits";

type Props = {
  characterId: string;
  who: FileSubject;
  file: ThreatFile | null;
  arenas: Arena[];
  /** Themselves at full strength, and somebody ordinary from this forum to try them on. */
  boss: Fighter;
  against: Fighter[];
  trusted: boolean;
};

const box = "rounded-md bg-card p-5 sm:p-6";
const pick = "flex cursor-pointer items-start gap-3 rounded-md border border-input px-4 py-3 transition-colors hover:bg-accent has-checked:border-gold has-checked:bg-accent has-checked:shadow-[inset_0_0_0_1px_var(--gold)] has-focus-visible:ring-3 has-focus-visible:ring-ring/60";
const small = "h-10 rounded-md border border-input bg-field px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const ADVICE: Partial<Record<ReadingKey, string>> = {
  hopeless: "Another way to stop them would help, or a weak point that more heroes can hit, or fewer rounds to hold out. You can open the fight like this, and heroes can see it coming.",
  easy: "They may not last long. A bigger threat has more HP, and an attack announced a turn ahead keeps everybody awake.",
};

/** A draft from this same form, or nothing if it is from something else. */
function fromDraft(blank: ThreatFile): DraftKind<ThreatFile> {
  const lists = ["phases", "legendary", "weakPoints", "goals", "ways"] as const;
  return {
    blank,
    worth: (d) => JSON.stringify(d) !== JSON.stringify(blank),
    read: (stored) => {
      const d = { ...blank, ...stored } as ThreatFile;
      return TIER_KEYS.includes(d.tier) && lists.every((k) => Array.isArray(d[k])) && d.phases.length > 0 && typeof d.intro === "string" && typeof d.defeat === "string" ? d : blank;
    },
    fromText: () => blank,
  };
}

const Section = ({ title, about, error, children }: { title: string; about?: ReactNode; error?: string; children: ReactNode }) => (
  <section className={box}>
    <h2 className="text-2xl">{title}</h2>
    {about && <p className="mt-1 max-w-2xl text-muted-foreground">{about}</p>}
    <div className="mt-4 space-y-4">{children}</div>
    {error && (
      <p role="alert" className="mt-3 font-semibold text-destructive">
        {error}
      </p>
    )}
  </section>
);
const Num = ({ value, least, most, label, onChange, className }: { value: number; least: number; most: number; label: string; onChange: (n: number) => void; className?: string }) => (
  <Input type="number" inputMode="numeric" aria-label={label} value={Number.isFinite(value) ? value : ""} min={least} max={most} onChange={(e) => onChange(Math.min(most, Math.trunc(Number(e.target.value) || 0)))} onBlur={() => value < least && onChange(least)} className={cn("w-20 text-center font-bold", className)} />
);
const Drop = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={onClick}>
    <Trash2 />
  </Button>
);
const AttributeSelect = ({ value, label, onChange }: { value: AttributeKey; label: string; onChange: (key: AttributeKey) => void }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as AttributeKey)} className={small}>
    {ATTRIBUTE_KEYS.map((k) => (
      <option key={k} value={k}>
        {ATTRIBUTES[k].label}
      </option>
    ))}
  </select>
);

export function ThreatFileEditor({ characterId, who, file, arenas, boss, against, trusted }: Props) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [kind] = useState(() => fromDraft(file ?? blankFile(who)));
  const draft = useDraft(`threat:${characterId}`, kind);
  const { keeper } = draft;
  const d = draft.data;
  const set = (patch: Partial<ThreatFile>) => keeper.set(patch);
  // What is wrong shows once they have tried to send it, and from then on it keeps up with them.
  const [tried, setTried] = useState(false);
  const problems = useMemo(() => {
    const found = fileProblems(d, who);
    if (d.intro.trim().length < 20) found.push({ at: "intro", message: "The opening words need at least 20 characters." });
    if (d.defeat.trim().length < 10) found.push({ at: "defeat", message: "The last words need at least 10 characters." });
    d.phases.forEach((p, i) => p.name.trim().length < 2 && found.push({ at: `phases.${i}.name`, message: "Give this phase a name." }));
    d.weakPoints.forEach((w, i) => w.name.trim().length < 2 && found.push({ at: `weakPoints.${i}.name`, message: "Give it a name." }));
    d.goals.forEach((g, i) => g.name.trim().length < 3 && found.push({ at: `goals.${i}.name`, message: "Say what has to be done." }));
    for (const w of d.ways) if (w.how === "riddle") {
      if (w.question.trim().length < 10) found.push({ at: "question", message: "Write the riddle." });
      if (w.answer.trim().length < 2) found.push({ at: "answer", message: "Write the answer." });
    }
    return found;
  }, [d, who]);
  const wrong = (at: string) => (tried ? problems.find((p) => p.at === at)?.message : undefined) ?? fields[at];
  const tier = TIERS[d.tier];
  const attacks = attacksOf(who.abilities);
  const arena = arenas.find((a) => a.key === d.arena) ?? null;

  // It plays the fight out a few times, so it waits until they stop typing.
  const slow = useDeferredValue(d);
  const forecast = useMemo(() => (fileProblems(slow, who).length === 0 ? reading(slow, arenas.find((a) => a.key === slow.arena) ?? null, boss, against.slice(0, TIERS[slow.tier].against)) : null), [slow, who, arenas, boss, against]);

  const changeTier = (next: TierKey) => {
    const t = TIERS[next];
    set({ tier: next, phases: d.phases.slice(0, t.phases), ways: d.ways.slice(0, t.ways).map((w) => (w.how === "holdout" ? { ...w, round: Math.max(w.round, t.holdout) } : w)), rage: d.rage === null ? null : Math.max(d.rage, t.rage), weakPoints: d.weakPoints.map((w) => ({ ...w, phase: Math.min(w.phase, t.phases) })) });
  };
  const at = <K extends "phases" | "weakPoints" | "goals">(key: K, i: number, patch: Partial<ThreatFile[K][number]>) => set({ [key]: d[key].map((x, n) => (n === i ? { ...x, ...patch } : x)) } as Partial<ThreatFile>);
  const without = <K extends "phases" | "weakPoints" | "goals">(key: K, i: number) => set({ [key]: d[key].filter((_, n) => n !== i) } as Partial<ThreatFile>);
  const way = <H extends WayKey>(how: H) => d.ways.find((w) => w.how === how) as Extract<Way, { how: H }> | undefined;
  const setWay = (next: Way) => set({ ways: d.ways.map((w) => (w.how === next.how ? next : w)) });
  const toggleWay = (how: WayKey) => {
    if (way(how)) return set({ ways: d.ways.filter((w) => w.how !== how) });
    const fresh: Way = how === "holdout" ? { how, round: tier.holdout } : how === "spot" ? { how, hits: 5 } : how === "riddle" ? { how, question: "", answer: "", clues: ["", "", ""] } : { how };
    // An Elite has room for one, so choosing another swaps them.
    set({ ways: [...d.ways.slice(0, tier.ways === 1 ? 0 : tier.ways - 1), fresh], ...(how === "goals" && d.goals.length === 0 && { goals: [{ name: "", attribute: "intelligence", size: 4 }, { name: "", attribute: "speed", size: 3 }] satisfies Goal[] }) });
  };
  const toggleLegendary = (name: string) => set({ legendary: d.legendary.includes(name) ? d.legendary.filter((n) => n !== name) : [...d.legendary, name].slice(-BOSS.legendary) });

  const save = () => {
    setTried(true);
    if (problems.length > 0) return void requestAnimationFrame(() => document.querySelector("[role=alert], [aria-invalid=true]")?.scrollIntoView({ block: "center", behavior: "smooth" }));
    void run(async () => {
      const clean = { ...d, ways: d.ways.map((w) => (w.how === "riddle" ? { ...w, clues: w.clues.map((c) => c.trim()).filter(Boolean) } : w)) };
      const { status } = await keeper.send(() => api<{ status: string }>("/api/nemesis/build", { method: file ? "PATCH" : "POST", json: clean }));
      toast.success(status === "APPROVED" ? "The threat file is ready" : "The threat file is with the moderators", { description: status === "APPROVED" ? `${who.name} can open a fight now.` : "You will be told as soon as somebody has read it." });
      router.push("/nemesis");
      router.refresh();
    });
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <form
        className="min-w-0 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <OtherVersion draft={draft} />
        <Section title="How big a threat are they?" error={wrong("tier")}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Tier">
            {TIER_KEYS.map((key) => (
              <label key={key} className={pick}>
                <input type="radio" name="tier" className="sr-only" checked={d.tier === key} onChange={() => changeTier(key)} />
                <span>
                  <span className="display block text-3xl">{TIERS[key].label}</span>
                  <span className="mt-1 block text-muted-foreground">
                    Faces {BOSS.heroesMin} to {TIERS[key].heroes} heroes, best with {TIERS[key].against}. Up to {TIERS[key].phases} phases, {TIERS[key].ways === 1 ? "one other way" : "two other ways"} to be stopped, and {TIERS[key].points} legendary points a round.
                  </span>
                  <span className="mt-1.5 block font-bold">
                    <span className="num">{bossHp(boss.maxHp, key, TIERS[key].against)}</span> HP against {TIERS[key].against}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            They fight with the points, attacks and weaknesses on their sheet. A threat file never makes anybody stronger. It says how they fight, and how they can be stopped.
          </p>
        </Section>

        <Section title="What do they say?">
          <Field id="intro" label="Opening words" hint="The first thing everybody reads when the fight begins." error={wrong("intro")}>
            <Textarea id="intro" value={d.intro} onChange={(e) => set({ intro: e.target.value })} rows={4} maxLength={1200} aria-describedby="intro-note" aria-invalid={Boolean(wrong("intro"))} className="font-(family-name:--font-prose)" />
          </Field>
          <Field id="defeat" label="Last words" hint="Kept secret until somebody beats them." error={wrong("defeat")}>
            <Textarea id="defeat" value={d.defeat} onChange={(e) => set({ defeat: e.target.value })} rows={3} maxLength={1200} aria-describedby="defeat-note" aria-invalid={Boolean(wrong("defeat"))} className="font-(family-name:--font-prose)" />
          </Field>
        </Section>

        <Section
          title="How can they be stopped?"
          about={<>Taking the last of their HP always works. Give the heroes {tier.ways === 1 ? "one other way" : "one or two other ways"}, so that it takes more than force.</>}
          error={wrong("ways") ?? wrong("question") ?? wrong("answer")}
        >
          <div className="space-y-2">
            {(Object.keys(WAYS) as WayKey[]).map((how) => {
              const on = Boolean(way(how));
              const [holdout, spot, riddle] = [way("holdout"), way("spot"), way("riddle")];
              return (
                <div key={how} className={cn("rounded-md border border-input", on && "border-gold bg-accent shadow-[inset_0_0_0_1px_var(--gold)]")}>
                  <label className="flex cursor-pointer items-start gap-3 px-4 py-3">
                    <input type={tier.ways === 1 ? "radio" : "checkbox"} name={tier.ways === 1 ? "way" : `way-${how}`} checked={on} onChange={() => toggleWay(how)} className="mt-1 size-4.5 shrink-0 accent-(--primary)" />
                    <span>
                      <span className="block font-bold">{WAYS[how].label}</span>
                      <span className="block text-muted-foreground">{WAYS[how].does}</span>
                    </span>
                  </label>
                  {on && how === "holdout" && holdout && (
                    <p className="flex flex-wrap items-center gap-2 border-t px-4 py-3">
                      From the end of round <Num label="Round" value={holdout.round} least={tier.holdout} most={15} onChange={(round) => setWay({ how: "holdout", round })} /> on, at least half of them have to be standing.
                    </p>
                  )}
                  {on && how === "spot" && spot && (
                    <p className="flex flex-wrap items-center gap-2 border-t px-4 py-3">
                      Hits it takes, for each hero:
                      <select aria-label="Hits for each hero" value={spot.hits} onChange={(e) => setWay({ how: "spot", hits: Number(e.target.value) as 4 | 5 | 6 })} className={small}>
                        {SPOT_HITS.map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </p>
                  )}
                  {on && how === "goals" && <p className="border-t px-4 py-3 text-muted-foreground">Write the objectives below.</p>}
                  {on && how === "riddle" && riddle && (
                    <div className="space-y-4 border-t px-4 py-4">
                      <Field id="question" label="The riddle" error={wrong("question")}>
                        <Textarea id="question" value={riddle.question} onChange={(e) => setWay({ ...riddle, question: e.target.value })} rows={2} maxLength={400} className="min-h-18" aria-describedby="question-note" />
                      </Field>
                      <Field id="answer" label="The answer" hint="One on each line, if several are right. Capitals, spaces and full stops do not matter. Only you and the staff ever see it." error={wrong("answer")}>
                        <Textarea id="answer" value={riddle.answer} onChange={(e) => setWay({ ...riddle, answer: e.target.value })} rows={2} maxLength={300} className="min-h-18" aria-describedby="answer-note" />
                      </Field>
                      <fieldset>
                        <legend className="mb-1.5 font-bold">Clues (optional)</legend>
                        <div className="space-y-2">
                          {[0, 1, 2].map((i) => (
                            <Input key={i} aria-label={`Clue ${i + 1}`} placeholder={`Comes out in round ${i * BOSS.clueEvery + 3}`} value={riddle.clues[i] ?? ""} maxLength={160} onChange={(e) => setWay({ ...riddle, clues: [0, 1, 2].map((n) => (n === i ? e.target.value : (riddle.clues[n] ?? ""))) })} />
                          ))}
                        </div>
                      </fieldset>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Section>

        <Section
          title="Objectives"
          about={
            way("goals") ? (
              <>What the heroes have to do to take the plan apart. It should come to {GOALS_LEAST} to {GOALS_MOST} rounds of work. Each one leaves you exposed when it is done.</>
            ) : (
              <>Optional. Things in the scene the heroes can do instead of hitting you. Each one leaves you exposed when it is done.</>
            )
          }
          error={wrong("goals")}
        >
          {d.goals.map((g, i) => (
            <div key={i} className="flex flex-wrap items-start gap-2">
              <div className="min-w-0 flex-1 basis-56">
                <Input aria-label={`Objective ${i + 1}`} placeholder={["Get everybody off the bridge", "Cut the power to the machine", "Find the second bomb"][i] ?? "What has to be done"} value={g.name} maxLength={60} onChange={(e) => at("goals", i, { name: e.target.value })} aria-invalid={Boolean(wrong(`goals.${i}.name`))} />
                {wrong(`goals.${i}.name`) && <p className="mt-1 text-sm font-semibold text-destructive">{wrong(`goals.${i}.name`)}</p>}
              </div>
              <select aria-label="How much work it is" value={g.size} onChange={(e) => at("goals", i, { size: Number(e.target.value) as Goal["size"] })} className={small}>
                {Object.entries(GOAL_SIZES).map(([n, label]) => (
                  <option key={n} value={n}>
                    {label} ({n})
                  </option>
                ))}
              </select>
              <AttributeSelect label="What makes it faster" value={g.attribute} onChange={(attribute) => at("goals", i, { attribute })} />
              <Drop label="Take this objective out" onClick={() => without("goals", i)} />
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-4">
            {d.goals.length < BOSS.goals && (
              <Button type="button" variant="outline" onClick={() => set({ goals: [...d.goals, { name: "", attribute: "intelligence", size: 2 }] })}>
                <Plus /> Add an objective
              </Button>
            )}
            {d.goals.length > 0 && (
              <p className="text-muted-foreground">
                <span className="num font-bold text-foreground">{goalRounds(d.goals)}</span> rounds of work in all, with everybody on it.
              </p>
            )}
          </div>
        </Section>

        <Section
          title="Weak points"
          about={<>Where it hurts. A weak point answers to one kind of damage, and to precise attacks, for half as much again. {who.weaknesses.length > 0 ? `The ${who.weaknesses.length === 1 ? "weakness" : `${who.weaknesses.length} weaknesses`} on their sheet count as well.` : `${who.name} has no weakness on their sheet, so they need at least one here.`}</>}
          error={wrong("weakPoints")}
        >
          {d.weakPoints.map((w, i) => (
            <div key={i} className="space-y-2 border-b pb-4 last:border-0 last:pb-0">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <Input aria-label={`Weak point ${i + 1}`} placeholder={["The battery in the suit", "A cracked rib"][i] ?? "What it is"} value={w.name} maxLength={40} onChange={(e) => at("weakPoints", i, { name: e.target.value })} aria-invalid={Boolean(wrong(`weakPoints.${i}.name`))} />
                  {(wrong(`weakPoints.${i}.name`) ?? wrong(`weakPoints.${i}.type`) ?? wrong(`weakPoints.${i}.phase`)) && <p className="mt-1 text-sm font-semibold text-destructive">{wrong(`weakPoints.${i}.name`) ?? wrong(`weakPoints.${i}.type`) ?? wrong(`weakPoints.${i}.phase`)}</p>}
                </div>
                <Drop label="Take this weak point out" onClick={() => without("weakPoints", i)} />
              </div>
              <div className="flex flex-wrap gap-2">
                <select aria-label="What it answers to" value={w.type} onChange={(e) => at("weakPoints", i, { type: e.target.value as WeakPoint["type"] })} className={small}>
                  {DAMAGE_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {DAMAGE[k].label}
                    </option>
                  ))}
                </select>
                <select aria-label="What a hit leaves behind" value={w.leaves ?? ""} onChange={(e) => at("weakPoints", i, { leaves: (e.target.value || null) as WeakPoint["leaves"] })} className={small}>
                  <option value="">Leaves nothing</option>
                  {SPOT_STATUSES.map((k) => (
                    <option key={k} value={k}>
                      Leaves them {STATUS[k].label.toLowerCase()}
                    </option>
                  ))}
                </select>
                {d.phases.length > 1 && (
                  <select aria-label="When it can be hit" value={w.phase} onChange={(e) => at("weakPoints", i, { phase: Number(e.target.value) })} className={small}>
                    {d.phases.map((p, n) => (
                      <option key={n} value={n + 1}>
                        {n === 0 ? "From the start" : `From phase ${n + 1}`}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          ))}
          {d.weakPoints.length < BOSS.weakPoints && (
            <Button type="button" variant="outline" onClick={() => set({ weakPoints: [...d.weakPoints, { name: "", type: DAMAGE_KEYS.find((k) => !d.weakPoints.some((w) => w.type === k)) ?? "kinetic", leaves: null, phase: 1 }] })}>
              <Plus /> Add a weak point
            </Button>
          )}
        </Section>

        <Section title="Phases" about="Each new phase shakes off whatever they were suffering from and gives a quarter of their energy back. They can move points from one attribute to another, and use different attacks." error={wrong("phases")}>
          <ol className="space-y-3">
            {d.phases.map((p, i) => (
              <PhaseForm key={i} index={i} phase={p} file={d} who={who} wrong={wrong} onChange={(patch) => at("phases", i, patch)} onDrop={i > 0 ? () => without("phases", i) : undefined} />
            ))}
          </ol>
          {d.phases.length < tier.phases && (
            <Button type="button" variant="outline" onClick={() => set({ phases: [...d.phases, { name: "", words: "", when: { on: "hp", at: d.phases.length === 1 ? 50 : 25 }, shift: null, moves: null }] })}>
              <Plus /> Add a phase
            </Button>
          )}
        </Section>

        <Section title="The big ones" error={wrong("telegraph") ?? wrong("legendary")}>
          {attacks.length === 0 ? (
            <p className="text-muted-foreground">{who.name} has no attacks on their sheet yet, so they only strike.</p>
          ) : (
            <>
              <Field id="telegraph" label="Announced a turn ahead" hint="One attack that hits every hero at once, for three quarters of its damage each. The heroes see it coming, and can break it with enough damage or by hitting a weak point.">
                <select id="telegraph" value={d.telegraph ?? ""} onChange={(e) => set({ telegraph: e.target.value || null, legendary: d.legendary.filter((n) => n !== e.target.value) })} className={selectClass} aria-describedby="telegraph-note">
                  <option value="">None</option>
                  {attacks.map((a) => (
                    <option key={a.id}>{a.name}</option>
                  ))}
                </select>
              </Field>
              <fieldset>
                <legend className="font-bold">Legendary attacks</legend>
                <p className="mb-2 text-sm text-muted-foreground">
                  Up to {BOSS.legendary}. They can come between the heroes’ moves and cost points instead of energy, once each round. You get {tier.points} points a round.
                </p>
                <div className="flex flex-wrap gap-2">
                  {attacks
                    .filter((a) => !d.telegraph || nameKey(a.name) !== nameKey(d.telegraph))
                    .map((a) => (
                      <label key={a.id} className={cn(pick, "items-center py-2")}>
                        <input type="checkbox" className="size-4.5 accent-(--primary)" checked={d.legendary.includes(a.name)} onChange={() => toggleLegendary(a.name)} />
                        <span className="font-semibold">{a.name}</span>
                        <span className="text-sm text-muted-foreground">{pointsFor(a) === 1 ? "1 point" : `${pointsFor(a)} points`}</span>
                      </label>
                    ))}
                </div>
              </fieldset>
            </>
          )}
        </Section>

        <Section title="Where it happens" about="An arena plays no favourites. Whatever it does, it does to everybody, you included." error={wrong("arena")}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Arena">
            {[null, ...arenas].map((a) => (
              <label key={a?.key ?? "none"} className={pick}>
                <input type="radio" name="arena" className="sr-only" checked={d.arena === (a?.key ?? null)} onChange={() => set({ arena: a?.key ?? null })} />
                <span>
                  <span className="block font-bold">{a?.name ?? "Nowhere in particular"}</span>
                  <span className="block text-sm text-muted-foreground">{a ? a.about : "Nothing about the place matters."}</span>
                  {a && <span className="mt-1 block text-sm font-semibold">{a.effects.map(effectLine).join(" ")}</span>}
                </span>
              </label>
            ))}
          </div>
        </Section>

        <Section title="Breaking point" about="Optional, and good against a fight that drags on. From this round they hit half as hard again and get one more legendary point, and their guard is halved." error={wrong("rage")}>
          <label className="flex flex-wrap items-center gap-3">
            <input type="checkbox" checked={d.rage !== null} onChange={(e) => set({ rage: e.target.checked ? tier.rage + 1 : null })} className="size-4.5 accent-(--primary)" />
            <span className="font-semibold">They have one</span>
            {d.rage !== null && (
              <span className="flex items-center gap-2">
                in round <Num label="Round of the breaking point" value={d.rage} least={tier.rage} most={BOSS.lastRound} onChange={(rage) => set({ rage })} />
              </span>
            )}
          </label>
        </Section>
        <FormError>{error}</FormError>
      </form>

      <aside className="space-y-4 lg:sticky lg:top-20">
        <div className={box}>
          <h2 className="mb-2 text-2xl">So far</h2>
          <Checks checks={checksOf(d, who)} />
          <div className="mt-5">
            {forecast ? (
              <>
                <p className="mb-2 text-sm text-muted-foreground">Against {tier.against} heroes of ordinary strength for this forum, on the same step of the ladder:</p>
                <ReadingNote value={forecast} />
                {ADVICE[forecast] && <p className="mt-2 text-sm text-muted-foreground">{ADVICE[forecast]}</p>}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Once nothing is missing, you will see here how it might go.</p>
            )}
          </div>
          {tried && problems.length > 0 && (
            <ul className="mt-4 space-y-1.5 border-t pt-4 font-semibold text-destructive" role="alert">
              {[...new Set(problems.map((p) => p.message))].slice(0, 5).map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
          <Button type="button" variant="gold" size="lg" className="mt-5 w-full" disabled={pending} onClick={save}>
            {pending ? "One moment" : trusted ? "Save the threat file" : "Send it to the moderators"}
          </Button>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <Preview file={d} arena={arena} name={who.name} />
            <DraftNote draft={draft} />
          </div>
          {!trusted && <p className="mt-2 text-sm text-muted-foreground">A moderator reads it first, and again after every change.</p>}
        </div>
      </aside>
    </div>
  );
}

function PhaseForm({ index: i, phase: p, file, who, wrong, onChange, onDrop }: { index: number; phase: Phase; file: ThreatFile; who: FileSubject; wrong: (at: string) => string | undefined; onChange: (patch: Partial<Phase>) => void; onDrop?: () => void }) {
  const [open, setOpen] = useState(i > 0);
  const attacks = attacksOf(who.abilities);
  const w = p.when;
  const from = p.shift?.from ?? ATTRIBUTE_KEYS.reduce((a, b) => (who.stats[b] > who.stats[a] ? b : a));
  const most = mostShift(who.stats, from);
  // The announced attack and ultimates have rules of their own.
  const pool = attacks.filter((a) => a.extra !== "ultimate" && a.name !== file.telegraph);
  return (
    <li className="rounded-md border border-input">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="display num text-3xl text-crimson-ink">{i + 1}</span>
        <div className="min-w-0 flex-1">
          <Input aria-label={`Name of phase ${i + 1}`} placeholder={i === 0 ? "How it starts" : "What changes"} value={p.name} maxLength={40} onChange={(e) => onChange({ name: e.target.value })} className="font-bold" aria-invalid={Boolean(wrong(`phases.${i}.name`))} />
          {wrong(`phases.${i}.name`) && <p className="mt-1 text-sm font-semibold text-destructive">{wrong(`phases.${i}.name`)}</p>}
        </div>
        <Button type="button" variant="ghost" size="icon" aria-expanded={open} aria-label={open ? "Fold this phase away" : "Open this phase"} onClick={() => setOpen(!open)}>
          {open ? <ChevronUp /> : <ChevronDown />}
        </Button>
        {onDrop && <Drop label={`Take phase ${i + 1} out`} onClick={onDrop} />}
      </div>
      {!open && <p className="px-4 pb-3 text-sm text-muted-foreground">{whenLine(w)}.</p>}
      {open && (
        <div className="space-y-4 border-t px-4 py-4">
          {i > 0 && w && (
            <div>
              <p className="mb-1.5 font-bold">Begins</p>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="When this phase begins"
                  value={w.on}
                  onChange={(e) => {
                    const on = e.target.value as NonNullable<Phase["when"]>["on"];
                    onChange({ when: on === "hp" ? { on, at: 50 } : on === "round" ? { on, at: 4 } : on === "goals" ? { on, at: 1 } : { on, ability: attacks[0]?.name ?? "" } });
                  }}
                  className={small}
                >
                  <option value="hp">when they are down to</option>
                  <option value="round">in round</option>
                  {file.goals.length > 0 && <option value="goals">once this many objectives are done</option>}
                  {attacks.length > 0 && <option value="landed">once this attack has landed</option>}
                </select>
                {w.on === "hp" && (
                  <>
                    <Num label="Percent of their HP" value={w.at} least={10} most={90} onChange={(at) => onChange({ when: { on: "hp", at } })} /> % of their HP
                  </>
                )}
                {w.on === "round" && <Num label="Round" value={w.at} least={2} most={BOSS.lastRound} onChange={(at) => onChange({ when: { on: "round", at } })} />}
                {w.on === "goals" && <Num label="Objectives" value={w.at} least={1} most={Math.max(1, file.goals.length)} onChange={(at) => onChange({ when: { on: "goals", at } })} />}
                {w.on === "landed" && (
                  <select aria-label="Attack" value={w.ability} onChange={(e) => onChange({ when: { on: "landed", ability: e.target.value } })} className={small}>
                    {attacks.map((a) => (
                      <option key={a.id}>{a.name}</option>
                    ))}
                  </select>
                )}
              </div>
              {wrong(`phases.${i}.when`) && <p className="mt-1 text-sm font-semibold text-destructive">{wrong(`phases.${i}.when`)}</p>}
            </div>
          )}
          {i > 0 && (
            <Field id={`words-${i}`} label="What everybody sees (optional)" hint="A surprise until it happens.">
              <Textarea id={`words-${i}`} value={p.words} onChange={(e) => onChange({ words: e.target.value })} rows={2} maxLength={600} className="min-h-18 font-(family-name:--font-prose)" aria-describedby={`words-${i}-note`} />
            </Field>
          )}
          <div>
            <label className="flex items-center gap-2.5 font-bold">
              <input type="checkbox" checked={p.shift !== null} disabled={most < 1 && p.shift === null} onChange={(e) => onChange({ shift: e.target.checked ? { from, to: from === "strength" ? "speed" : "strength", points: Math.max(1, Math.floor(most / 2)) } : null })} className="size-4.5 accent-(--primary)" />
              Move points around
            </label>
            {p.shift && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Num label="Points" value={p.shift.points} least={1} most={Math.max(1, most)} onChange={(points) => onChange({ shift: { ...p.shift!, points } })} /> from
                <AttributeSelect label="From" value={p.shift.from} onChange={(next) => onChange({ shift: { ...p.shift!, from: next, points: Math.max(1, Math.min(p.shift!.points, mostShift(who.stats, next))) } })} /> to
                <AttributeSelect label="To" value={p.shift.to} onChange={(to) => onChange({ shift: { ...p.shift!, to } })} />
                <span className="text-sm text-muted-foreground">{most} at most</span>
              </div>
            )}
            {wrong(`phases.${i}.shift`) && <p className="mt-1 text-sm font-semibold text-destructive">{wrong(`phases.${i}.shift`)}</p>}
          </div>
          {pool.length > 1 && (
            <fieldset>
              <legend className="mb-1.5 font-bold">Attacks in this phase</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {pool.map((a) => {
                  const on = p.moves === null || p.moves.includes(a.name);
                  return (
                    <label key={a.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => {
                          const now = p.moves ?? pool.map((x) => x.name);
                          const next = on ? now.filter((n) => n !== a.name) : [...now, a.name];
                          // All of them, or none, both mean that nothing is held back.
                          onChange({ moves: next.length === 0 || pool.every((x) => next.includes(x.name)) ? null : next });
                        }}
                        className="size-4.5 accent-(--primary)"
                      />
                      {a.name}
                    </label>
                  );
                })}
              </div>
              {wrong(`phases.${i}.moves`) && <p className="mt-1 text-sm font-semibold text-destructive">{wrong(`phases.${i}.moves`)}</p>}
            </fieldset>
          )}
        </div>
      )}
    </li>
  );
}

function Preview({ file, arena, name }: { file: ThreatFile; arena: Arena | null; name: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          See it as the heroes do
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] max-w-3xl overflow-y-auto">
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">What you are up against: {name}</DialogTitle>
        <DialogDescription>The words of later phases, the last words and the answer to a riddle stay hidden.</DialogDescription>
        <FileView file={{ ...openFile(file), defeat: "", phases: file.phases.map((p, i) => (i === 0 ? p : { ...p, words: "" })) }} arena={arena} />
      </DialogContent>
    </Dialog>
  );
}
