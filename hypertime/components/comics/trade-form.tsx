"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Field, FormError } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api, useRequest } from "@/lib/client";
import type { TradeExtras } from "@/lib/comics/schemas";
import { IssueListEditor, type Listed } from "./issue-list-editor";

type Trade = { id: string; title: string; subtitle: string | null; spineText: string | null; backBlurb: string | null; volumeNumber: number; extras: TradeExtras; issues: Listed[]; coverId: string | null };
const EXTRAS: [keyof TradeExtras, string, string][] = [
  ["covers", "The covers", "Every issue starts with its own cover."],
  ["pinUps", "The pin-ups", "Full pages of art, where they were."],
  ["soapbox", "The Soapbox", "What you had to say, at the end of the last issue."],
];

/** Binds issues into a book, or changes one. */
export function TradeForm({ trade }: { trade?: Trade }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [title, setTitle] = useState(trade?.title ?? "");
  const [subtitle, setSubtitle] = useState(trade?.subtitle ?? "");
  const [spineText, setSpine] = useState(trade?.spineText ?? "");
  const [backBlurb, setBlurb] = useState(trade?.backBlurb ?? "");
  const [volume, setVolume] = useState(String(trade?.volumeNumber ?? 1));
  const [extras, setExtras] = useState<TradeExtras>(trade?.extras ?? { covers: true, pinUps: true, soapbox: true });
  const [issues, setIssues] = useState<Listed[]>(trade?.issues ?? []);
  const made = useRef(trade?.id);
  const save = (to: "book" | "cover") =>
    void run(async () => {
      const json = { title, subtitle, spineText, backBlurb, volumeNumber: Number(volume) || 0, extras };
      if (made.current) await api(`/api/comics/trades/${made.current}`, { method: "PATCH", json });
      else made.current = (await api<{ id: string }>("/api/comics/trades", { json })).id;
      const id = made.current;
      await api(`/api/comics/trades/${id}`, { method: "PATCH", json: { issues: issues.map((i) => i.id) } });
      toast.success(trade ? "Saved" : "Your book is bound");
      router.push(to === "cover" ? (trade?.coverId ? `/comics/covers/${trade.coverId}` : `/comics/covers/new?trade=${id}`) : `/comics/trades/${id}`);
      router.refresh();
    });
  const ready = title.trim().length >= 2 && issues.length > 0;
  return (
    <form
      className="space-y-10"
      onSubmit={(e) => {
        e.preventDefault();
        save("book");
      }}
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Field id="trade-title" label="Title" error={fields.title}>
          <Input id="trade-title" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field id="trade-sub" label="Subtitle (optional)" error={fields.subtitle}>
          <Input id="trade-sub" value={subtitle} maxLength={120} onChange={(e) => setSubtitle(e.target.value)} placeholder="Volume one: Wet paint" />
        </Field>
        <Field id="trade-spine" label="On the spine" hint="Leave it empty to use the title." error={fields.spineText}>
          <Input id="trade-spine" value={spineText} maxLength={60} onChange={(e) => setSpine(e.target.value)} />
        </Field>
        <Field id="trade-volume" label="Volume" error={fields.volumeNumber}>
          <Input id="trade-volume" type="number" min={1} max={999} value={volume} onChange={(e) => setVolume(e.target.value)} className="w-28" />
        </Field>
        <Field id="trade-back" label="On the back cover" hint={`${backBlurb.length} of 1200`} error={fields.backBlurb} className="lg:col-span-2">
          <Textarea id="trade-back" value={backBlurb} maxLength={1200} rows={5} onChange={(e) => setBlurb(e.target.value)} />
        </Field>
      </div>
      <fieldset>
        <legend className="mb-3 text-2xl font-bold [font-stretch:84%]">What goes in with the stories</legend>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {EXTRAS.map(([key, name, about]) => (
            <label key={key} className="flex cursor-pointer items-start gap-3 rounded-md bg-card p-4">
              <Switch checked={extras[key]} onCheckedChange={(on) => setExtras({ ...extras, [key]: on })} className="mt-1" />
              <span>
                <span className="block font-bold">{name}</span>
                <span className="block text-sm text-muted-foreground">{about}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">Ads stay out of books, the way they always have.</p>
      </fieldset>
      <section>
        <h2 className="mb-3 text-2xl">The issues</h2>
        <IssueListEditor issues={issues} onChange={setIssues} mine most={100} />
      </section>
      <FormError>{Object.keys(fields).length === 0 && error}</FormError>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" variant="gold" disabled={pending || !ready}>
          {pending ? "One moment" : trade ? "Save" : "Bind it"}
        </Button>
        <Button type="button" size="lg" variant="outline" disabled={pending || !ready} onClick={() => save("cover")}>
          {trade ? "Save, and design the cover" : "Bind it, and design the cover"}
        </Button>
      </div>
    </form>
  );
}
