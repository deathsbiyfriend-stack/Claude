"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Field, FormError } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, useRequest } from "@/lib/client";
import { COMICS } from "@/lib/comics/kinds";
import type { RunChoice } from "@/lib/comics/read";
import { ComicCover } from "./cover";
import { Finder } from "./finder";

export const RunLine = ({ run: r }: { run: RunChoice }) => (
  <>
    <ComicCover cover={r.cover} title={r.title} sizes="32px" className="w-8 shrink-0" />
    <span className="min-w-0">
      <span className="block truncate font-bold">{r.title}</span>
      <span className="block truncate text-sm text-muted-foreground">by {r.by}</span>
    </span>
  </>
);

/** For moderators: what stands on the newsstand this month. */
export function PickDesk({ picks }: { picks: { id: string; title: string }[] }) {
  const router = useRouter();
  const [run, setRun] = useState<RunChoice | null>(null);
  const [blurb, setBlurb] = useState("");
  const add = useRequest();
  const drop = useRequest();
  const full = picks.length >= COMICS.picksPerMonth;
  return (
    <section className="mb-8 rounded-md border-2 border-gold p-5" aria-labelledby="pick-desk">
      <h3 id="pick-desk" className="text-2xl">Your picks this month</h3>
      <p className="mt-1 text-muted-foreground">
        {picks.length} of {COMICS.picksPerMonth}. Only moderators see this box.
      </p>
      {picks.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {picks.map((p) => (
            <li key={p.id} className="flex items-center gap-1 rounded-md bg-accent py-1 pr-1 pl-3 font-semibold">
              {p.title}
              <Button variant="ghost" size="icon-sm" aria-label={`Take ${p.title} off the newsstand`} disabled={drop.pending} onClick={() => void drop.run(() => api(`/api/comics/picks/${p.id}`, { method: "DELETE" }).then(() => router.refresh()))}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <FormError>{drop.error}</FormError>
      {full ? null : !run ? (
        <Finder<RunChoice> id="pick-run" className="mt-4 max-w-xl" from="/api/comics/search?q=" read={(r: never) => (r as { runs: RunChoice[] }).runs} row={(r) => <RunLine run={r} />} onPick={setRun} label="Find a comic to pick" placeholder="Find a comic to pick" empty="There are no comics on the rack yet." />
      ) : (
        <form
          className="mt-4 max-w-xl space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void add.run(async () => {
              await api("/api/comics/picks", { json: { runId: run.id, blurb } });
              toast.success(`${run.title} is on the newsstand.`);
              setRun(null);
              setBlurb("");
              router.refresh();
            });
          }}
        >
          <div className="flex items-center gap-3">
            <RunLine run={run} />
            <Button type="button" variant="ghost" size="sm" onClick={() => setRun(null)}>
              Another one
            </Button>
          </div>
          <Field id="pick-blurb" label="Why should people read it?" hint={`${blurb.length} of 300`} error={add.fields.blurb}>
            <Textarea id="pick-blurb" value={blurb} maxLength={300} rows={3} onChange={(e) => setBlurb(e.target.value)} />
          </Field>
          <FormError>{!add.fields.blurb && add.error}</FormError>
          <Button type="submit" variant="gold" disabled={add.pending || blurb.trim().length < 10}>
            Put it on the newsstand
          </Button>
        </form>
      )}
    </section>
  );
}
