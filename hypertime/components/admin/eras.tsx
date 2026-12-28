"use client";
import { Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { years, type StreamEra } from "@/lib/timeline/stream";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";

export function EraEditor({ eras }: { eras: StreamEra[] }) {
  return (
    <ol className="max-w-4xl space-y-4">
      {eras.map((era) => (
        // Starts over from what was saved once that comes back.
        <li key={`${era.id}${era.name}${era.description}${era.color}`}>{era.protected ? <Present era={era} /> : <EraForm era={era} />}</li>
      ))}
    </ol>
  );
}

function Present({ era }: { era: StreamEra }) {
  return (
    <div className="rounded-md bg-gold p-5 text-(--on-gold) sm:px-7">
      <p className="flex flex-wrap items-baseline gap-x-5">
        <span className="num display text-4xl">{years(era)}</span>
        <span className="display text-3xl">{era.name}</span>
      </p>
      <p className="mt-1.5 text-lg">{era.description}</p>
      <p className="mt-3 flex items-center gap-2 font-bold">
        <Lock className="size-4.5" aria-hidden /> The present is fixed.
      </p>
    </div>
  );
}

function EraForm({ era }: { era: StreamEra }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [form, setForm] = useState({ name: era.name, description: era.description, color: era.color });
  const changed = form.name !== era.name || form.description !== era.description || form.color.toLowerCase() !== era.color.toLowerCase();
  const id = `era-${era.order}`;
  return (
    <form
      className="overflow-hidden rounded-md bg-card"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api(`/api/timeline/eras/${era.id}`, { method: "PATCH", json: form });
          toast.success(`${form.name} is saved`);
          router.refresh();
        });
      }}
    >
      <p className="flex flex-wrap items-baseline gap-x-5 border-t-3 px-5 py-3.5 sm:px-7" style={{ borderColor: form.color, background: `linear-gradient(100deg, color-mix(in oklab, ${form.color} 30%, var(--card)), color-mix(in oklab, ${form.color} 11%, var(--card)) 58%)` }} aria-hidden>
        <span className="num display text-4xl" style={{ color: `color-mix(in oklab, ${form.color} 62%, var(--foreground))` }}>
          {years(era)}
        </span>
        <span className="display truncate text-3xl">{form.name || "No name"}</span>
      </p>
      <div className="space-y-5 p-5 sm:px-7">
        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_11rem]">
          <Field id={`${id}-name`} label="Name" error={fields.name}>
            <Input id={`${id}-name`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={40} required />
          </Field>
          <Field id={`${id}-color`} label="Colour" error={fields.color}>
            <div className="flex gap-2">
              <input type="color" aria-label="Pick a colour" value={/^#[0-9a-f]{6}$/i.test(form.color) ? form.color : era.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="h-10 w-12 shrink-0 cursor-pointer rounded-md border border-input bg-field p-1" />
              <Input id={`${id}-color`} value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} maxLength={7} className="num" />
            </div>
          </Field>
        </div>
        <Field id={`${id}-text`} label="Description" error={fields.description}>
          <Textarea id={`${id}-text`} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} maxLength={240} required />
        </Field>
        <FormError>{error}</FormError>
        <Button type="submit" disabled={pending || !changed}>
          Save
        </Button>
      </div>
    </form>
  );
}
