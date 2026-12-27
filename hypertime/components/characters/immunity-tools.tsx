"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { api, ClientError, useRequest } from "@/lib/client";
import { DAMAGE, DAMAGE_KEYS, type DamageType } from "@/lib/powers";
import { Field, FormError, selectClass } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { SourceNames } from "./power-fields";

/** Asking for an immunity. It says what it costs before anybody writes a word. */
export function AskImmunity({ character, sources, weakTypes }: { character: { id: string; name: string }; sources: string[]; weakTypes: DamageType[] }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [open, setOpen] = useState(false);
  const [bad, setBad] = useState<Record<string, string>>({});
  const types = DAMAGE_KEYS.filter((k) => k !== "kinetic" && !weakTypes.includes(k));

  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const [kind, ...subject] = String(form.get("subject")).split(":");
    setBad({});
    void run(async () => {
      try {
        await api(`/api/characters/${character.id}/immunity`, { json: { kind, subject: subject.join(":"), reason: form.get("reason"), weakness: form.get("weakness"), weaknessReason: form.get("weaknessReason") } });
      } catch (problem) {
        if (problem instanceof ClientError) setBad(problem.fields);
        throw problem;
      }
      setOpen(false);
      toast.success("The moderators have it", { description: "Two of them have to agree. You will be told either way." });
      router.refresh();
    });
  };

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Ask for an immunity
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogTitle className="text-2xl">Ask for an immunity</DialogTitle>
          <DialogDescription>These are rare. Two moderators have to agree, everyone can see it, and it costs {character.name} one more weakness and one passive ability.</DialogDescription>
          <SourceNames />
          <form onSubmit={send} className="space-y-4">
            <Field id="immune-subject" label="Immune to" error={bad.subject}>
              <select id="immune-subject" name="subject" className={selectClass}>
                {types.map((k) => (
                  <option key={k} value={`type:${k}`}>
                    {DAMAGE[k].label} damage
                  </option>
                ))}
                {sources.map((s) => (
                  <option key={s} value={`source:${s}`}>
                    Being shut down by {s}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="immune-reason" label="Why should they have it?" hint="What in their story makes this true?" error={bad.reason}>
              <Textarea id="immune-reason" name="reason" rows={3} aria-invalid={Boolean(bad.reason)} aria-describedby="immune-reason-note" />
            </Field>
            <Field id="immune-weakness" label="What are they weak to in return?" hint="One particular thing, such as Kryptonite. Attacks made of it do half as much again." error={bad.weakness}>
              <Input id="immune-weakness" name="weakness" list="source-names" autoComplete="off" aria-invalid={Boolean(bad.weakness)} aria-describedby="immune-weakness-note" />
            </Field>
            <Field id="immune-weakness-reason" label="How do the two fit together?" error={bad.weaknessReason}>
              <Input id="immune-weakness-reason" name="weaknessReason" aria-invalid={Boolean(bad.weaknessReason)} />
            </Field>
            <FormError>{error}</FormError>
            <Button type="submit" variant="gold" disabled={pending}>
              {pending ? "Sending" : "Send to the moderators"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function EndImmunity({ id, active, mine, name }: { id: string; active: boolean; mine: boolean; name: string }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const label = !active ? "Take back the request" : mine ? "Give up the immunity" : "End the immunity";
  const end = () =>
    run(async () => {
      await api(`/api/immunity/${id}`, { json: { action: "END", reason: reason || undefined } });
      setOpen(false);
      toast.success(active ? `${name}’s immunity has ended` : "Request taken back");
      router.refresh();
    });
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle className="text-2xl">{label}?</DialogTitle>
          <DialogDescription>{active ? "The extra weakness that came with it goes too, and somebody else can have the place. The registry keeps a note of it." : "You can ask again later."}</DialogDescription>
          {active && !mine && (
            <Field id="end-reason" label="Why?" hint="Their player and the public registry both see this">
              <Textarea id="end-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} aria-describedby="end-reason-note" />
            </Field>
          )}
          <FormError>{error}</FormError>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" disabled={pending} onClick={end}>
              {label}
            </Button>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Keep it
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
