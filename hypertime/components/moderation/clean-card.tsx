"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { calledBy, type CardView } from "@/lib/cards/view";
import { api, useRequest } from "@/lib/client";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";

const CHOICE = "flex cursor-pointer items-center gap-3 rounded-md border border-input p-2.5 font-semibold hover:bg-accent has-checked:border-gold has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/60";

/** Moderators: take pictures or words off somebody's card. */
export function CleanCard({ view }: { view: CardView }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [pictures, setPictures] = useState<string[]>([]);
  const [words, setWords] = useState(false);
  const [reason, setReason] = useState("");
  const { title, status, quote, song } = view.design;
  const written = [title, status, quote, song].filter(Boolean);
  if (written.length === 0 && view.pictures.length === 0) return null;
  return (
    <details className="rounded-md bg-muted p-3">
      <summary className="cursor-pointer font-semibold">Moderators: take something off this card</summary>
      <form
        className="mt-3 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await api(`/api/moderation/cards/${view.id}`, { method: "DELETE", json: { reason, pictures, words } });
            toast.success(`${calledBy(view)}’s card was changed`);
            setPictures([]);
            setWords(false);
            setReason("");
            router.refresh();
          });
        }}
      >
        {view.pictures.map((p, i) => (
          <label key={p.id} className={CHOICE}>
            <input type="checkbox" className="size-4.5 shrink-0 accent-[var(--gold)]" checked={pictures.includes(p.id)} onChange={(e) => setPictures(e.target.checked ? [...pictures, p.id] : pictures.filter((id) => id !== p.id))} />
            <Image src={p.src} alt="" width={48} height={48} className="size-12 shrink-0 rounded-sm object-cover" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{p.alt || `Picture ${i + 1}`}</span>
          </label>
        ))}
        {written.length > 0 && (
          <label className={CHOICE}>
            <input type="checkbox" className="size-4.5 shrink-0 accent-[var(--gold)]" checked={words} onChange={(e) => setWords(e.target.checked)} />
            <span className="min-w-0">
              Everything they wrote, on all their looks
              <span className="block truncate text-sm font-normal text-muted-foreground">{written.join(" · ")}</span>
            </span>
          </label>
        )}
        <Field id="clean-reason" label="Reason" hint={`Only ${view.player} and the moderators see this.`} error={fields.reason}>
          <Textarea id="clean-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={1000} aria-describedby="clean-reason-note" aria-invalid={Boolean(fields.reason)} />
        </Field>
        {!fields.reason && <FormError>{error}</FormError>}
        <Button type="submit" variant="destructive" disabled={pending || (!words && pictures.length === 0)}>
          {pending ? "Taking it off" : "Take it off"}
        </Button>
      </form>
    </details>
  );
}
