"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { FormError } from "@/components/field";
import { Button } from "@/components/ui/button";
import { api, useRequest } from "@/lib/client";
import { COVER, fromTemplate, TEMPLATE_KEYS, TEMPLATES, type TemplateKey } from "@/lib/comics/cover-design";
import { drawCover, type CoverFacts } from "@/lib/comics/cover-draw";
import { PRESETS } from "@/lib/comics/interior";
import type { Rating, RunType } from "@/lib/comics/kinds";
import { cn } from "@/lib/utils";
import { StyleSample } from "./style-sample";
import { noDetails, RunDetails, toRun, type Details } from "./run-details";
import { Sequence } from "./sequence";
import { ThreadFinder, ThreadLine, type Thread } from "./thread-finder";
import { useLetters } from "./use-letters";

const SUITS: Record<RunType, TemplateKey> = { SOLO: "SILVER", TEAM_BOOK: "ENSEMBLE", ARC: "BRONZE", LIMITED_SERIES: "CONTEMPORARY", ONGOING_SERIES: "MODERN", ONE_SHOT: "INDIE", ANNUAL: "GOLDEN", EVENT: "EVENT" };

/** From a thread to a comic: which threads, what it is called, and how it looks. */
export function NewRun({ first, factions, imprints, facts }: { first: Thread | null; factions: { slug: string; name: string }[]; imprints: { id: string; name: string }[]; facts: CoverFacts }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [threads, setThreads] = useState<Thread[]>(first ? [first] : []);
  const [d, setD] = useState<Details>({ ...noDetails, title: first?.title.slice(0, 80) ?? "" });
  const [preset, setPreset] = useState(PRESETS[0].key);
  const [chosen, setTemplate] = useState<TemplateKey | null>(null);
  const template = chosen ?? SUITS[d.type];
  const single = d.type === "ONE_SHOT" && threads.length > 1;
  return (
    <form
      className="space-y-14"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const { id } = await api<{ id: string }>("/api/comics/runs", { json: { ...toRun(d), preset, template, threads: threads.map((t) => t.id) } });
          router.push(`/comics/runs/${id}`);
        });
      }}
    >
      <Step n={1} title="Which threads?" about="Every thread becomes one issue, in this order. You can add more at any time.">
        <div className="grid items-start gap-6 lg:grid-cols-2">
          {threads.length === 0 ? (
            <p className="rounded-md border-2 border-dashed border-input p-6 text-muted-foreground">Pick the thread for issue #1. You can also start without one, and design the covers first.</p>
          ) : (
            <Sequence items={threads} onChange={setThreads} name={(t) => t.title}>
              {(t, at) => (
                <div className="flex items-center gap-3">
                  <strong className="w-9 shrink-0 text-right text-xl">#{at + 1}</strong>
                  <ThreadLine thread={t} />
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Take out ${t.title}`} onClick={() => setThreads(threads.filter((x) => x.id !== t.id))}>
                    <X />
                  </Button>
                </div>
              )}
            </Sequence>
          )}
          <ThreadFinder
            skip={threads.map((t) => t.id)}
            onPick={(t) => {
              setThreads([...threads, t]);
              if (!d.title) setD({ ...d, title: t.title.slice(0, 80) });
            }}
          />
        </div>
        {single && <p className="mt-3 font-semibold text-destructive">A one-shot has one issue. Take threads out, or choose another kind of comic below.</p>}
        {fields.threads && <p className="mt-3 font-semibold text-destructive">{fields.threads}</p>}
      </Step>
      <Step n={2} title="What is it?">
        <RunDetails value={d} onChange={setD} fields={fields} factions={factions} imprints={imprints} />
      </Step>
      <Step n={3} title="How does it look?" about="You can change every part of this later, in the Cover Studio and the Interior Studio.">
        <h3 className="mb-3 text-2xl">The first cover</h3>
        <TemplatePicker title={d.title} subtitle={d.subtitle} rating={d.codeRating} annual={d.type === "ANNUAL"} facts={facts} value={template} onChange={setTemplate} />
        <h3 className="mt-8 mb-3 text-2xl">The pages inside</h3>
        <div role="radiogroup" aria-label="House style" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {PRESETS.map((p) => (
            <button key={p.key} type="button" role="radio" aria-checked={preset === p.key} onClick={() => setPreset(p.key)} className="flex flex-col justify-start rounded-md border-2 border-input bg-card p-2.5 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:border-gold aria-checked:bg-accent">
              <StyleSample interior={p.config} />
              <span className="mt-2 block font-bold">{p.name}</span>
              <span className="block text-sm leading-snug text-muted-foreground">{p.about}</span>
            </button>
          ))}
        </div>
      </Step>
      <div className="space-y-4">
        <FormError>{Object.keys(fields).length > 0 ? "Something above is not right yet. Look for the red words." : error}</FormError>
        <Button type="submit" size="lg" variant="gold" disabled={pending || single || d.title.trim().length < 2 || d.blurb.trim().length < 10}>
          {pending ? "Setting it up..." : "Make the comic"}
        </Button>
        <p className="text-muted-foreground">It starts as a draft. Only you see it, until you send it to the editors.</p>
      </div>
    </form>
  );
}

const Step = ({ n, title, about, children }: { n: number; title: string; about?: string; children: ReactNode }) => (
  <section className="grid gap-x-6 gap-y-4 md:grid-cols-[3.5rem_1fr]">
    <span className="cx-step" aria-hidden>
      {n}
    </span>
    <div className="min-w-0">
      <h2 className="text-3xl">{title}</h2>
      {about && <p className="mt-1 max-w-2xl text-muted-foreground">{about}</p>}
      <div className="mt-5">{children}</div>
    </div>
  </section>
);

/** The nine templates with this title on them. */
function TemplatePicker({ title, subtitle, rating, annual, facts, value, onChange }: { title: string; subtitle: string; rating: Rating; annual: boolean; facts: CoverFacts; value: TemplateKey; onChange: (key: TemplateKey) => void }) {
  const letters = useLetters([...TEMPLATE_KEYS.map((k) => TEMPLATES[k].look.logo.font), "print", "headline", "caption", "comic"]);
  const drawn = useMemo(() => {
    if (!letters) return null;
    return TEMPLATE_KEYS.map((key) => {
      const design = fromTemplate(key, { title: title.trim() || "Your title" });
      design.logo.subtitle = subtitle.slice(0, 70);
      return drawCover(design, { ...facts, rating, annual }, letters, `n-${key}`);
    });
  }, [letters, title, subtitle, rating, annual, facts]);
  return (
    <div role="radiogroup" aria-label="Cover" className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
      {TEMPLATE_KEYS.map((key, i) => (
        <button key={key} type="button" role="radio" aria-checked={value === key} title={TEMPLATES[key].about} onClick={() => onChange(key)} className={cn("rounded-md border-2 border-transparent p-1.5 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:border-gold aria-checked:bg-accent")}>
          {drawn ? <svg viewBox={`0 0 ${COVER.width} ${COVER.height}`} aria-hidden className="block aspect-[2/3] w-full" dangerouslySetInnerHTML={{ __html: drawn[i] }} /> : <span className="block aspect-[2/3] w-full animate-pulse bg-accent" />}
          <span className="mt-1 block text-sm leading-tight font-bold">{TEMPLATES[key].name}</span>
        </button>
      ))}
    </div>
  );
}
