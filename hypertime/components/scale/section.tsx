"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { api, ClientError, useRequest } from "@/lib/client";
import type { Usual } from "@/lib/scale/canon";
import { beyondPlayers, RESTRAINTS, scaleName, SCALES, stepOf, type Restraint } from "@/lib/scale/rules";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import { Textarea } from "../ui/textarea";
import { ScaleBadge } from "./badge";
import { RestraintPicker, ScalePicker } from "./picker";
import { DecideScale } from "./decide";

export type Sized = { id: string; name: string; scale: number; restraint: Restraint | null; usual: Usual | null; ask: { scale: number; why: string } | null };
type Can = { /** Their player, for somebody in play. */ ask: boolean; restrain: boolean; /** The staff. */ set: boolean; decide: boolean; admin: boolean };

/** Sends something about somebody's scale, and keeps the dialog open with the problem in it when that fails. */
function useScale(id: string) {
  const router = useRouter();
  const request = useRequest();
  const [open, setOpen] = useState(false);
  const [bad, setBad] = useState<Record<string, string>>({});
  const send = <T,>(method: "POST" | "PUT", json: object, done: (answer: T) => string) =>
    request.run(async () => {
      setBad({});
      try {
        toast.success(done(await api<T>(`/api/characters/${id}/scale`, { method, json })));
      } catch (e) {
        if (e instanceof ClientError) setBad(e.fields);
        throw e;
      }
      setOpen(false);
      router.refresh();
    });
  return { ...request, open, setOpen, bad, send };
}

function Shell({ label, title, about, state, onSubmit, yes, disabled, children }: { label: string; title: string; about: string; state: ReturnType<typeof useScale>; onSubmit: () => void; yes: string; disabled?: boolean; children: ReactNode }) {
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => state.setOpen(true)}>
        {label}
      </Button>
      <Dialog open={state.open} onOpenChange={state.setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogTitle className="text-2xl">{title}</DialogTitle>
          <DialogDescription>{about}</DialogDescription>
          <form
            className="space-y-5"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              onSubmit();
            }}
          >
            {children}
            <FormError>{state.error}</FormError>
            <Button type="submit" variant="gold" disabled={state.pending || disabled}>
              {state.pending ? "One moment" : yes}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Ask({ c }: { c: Sized }) {
  const state = useScale(c.id);
  const [scale, setScale] = useState(c.scale);
  const [why, setWhy] = useState("");
  const known = c.usual?.scale === scale;
  return (
    <Shell
      label="Ask for another scale"
      title={`How big is ${c.name}?`}
      about="Points say how far they have come. A scale says what they are. It is about who they are in the stories, and not about how well they have done here."
      state={state}
      yes={known ? "Use this scale" : "Ask the moderators"}
      disabled={scale === c.scale}
      onSubmit={() => void state.send<{ status: "SET" | "ASKED" }>("POST", { action: "ask", scale, why }, ({ status }) => (status === "SET" ? `${c.name} is ${scaleName(scale)} now` : "The moderators have it. You will be told either way."))}
    >
      <ScalePicker value={scale} onChange={setScale} usual={c.usual} error={state.bad.scale} />
      {!known && scale !== c.scale && (
        <Field id="scale-why" label="What makes you say so?" hint="Something they have done, here or in the comics." error={state.bad.why}>
          <Textarea id="scale-why" value={why} onChange={(e) => setWhy(e.target.value)} rows={3} maxLength={600} aria-invalid={Boolean(state.bad.why)} aria-describedby="scale-why-note" />
        </Field>
      )}
    </Shell>
  );
}

function Restrain({ c }: { c: Sized }) {
  const state = useScale(c.id);
  const [restraint, setRestraint] = useState<Restraint>(c.restraint ?? "LAST");
  return (
    <Shell label="Change how they fight" title={`How does ${c.name} treat somebody much smaller?`} about="It only matters in a fight against somebody two steps below them. It makes them no stronger, so nobody has to approve it." state={state} yes="Save" onSubmit={() => void state.send("POST", { action: "restraint", restraint }, () => "Saved")}>
      <RestraintPicker value={restraint} onChange={setRestraint} />
    </Shell>
  );
}

/** For the staff. It counts at once, and their player is told. */
export function SetScale({ c, admin, label = "Set their scale" }: { c: Omit<Sized, "ask">; admin: boolean; label?: string }) {
  const state = useScale(c.id);
  const [scale, setScale] = useState(c.scale);
  const [restraint, setRestraint] = useState<Restraint | null>(c.restraint);
  const [reason, setReason] = useState("");
  return (
    <Shell
      label={label}
      title={`How big is ${c.name}?`}
      about="This counts at once. A fight that has begun goes on with the scale it began with."
      state={state}
      yes="Save"
      disabled={scale === c.scale && restraint === c.restraint}
      onSubmit={() => void state.send("PUT", { scale, restraint, reason }, () => `${c.name} is ${scaleName(scale)} now`)}
    >
      <ScalePicker value={scale} onChange={setScale} usual={c.usual} admin={admin} error={state.bad.scale} />
      {beyondPlayers(scale) && !beyondPlayers(c.scale) && <p className="font-semibold">Nobody this big has a place in the ranking, so {c.name} leaves it.</p>}
      <RestraintPicker value={restraint} onChange={setRestraint} />
      <Field id={`scale-reason-${c.id}`} label="Why? (optional)" hint="Their player sees this">
        <Textarea id={`scale-reason-${c.id}`} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500} aria-describedby={`scale-reason-${c.id}-note`} />
      </Field>
    </Shell>
  );
}

/** On a character page: how big they are, what that means, and what the people who look after them can do about it. */
export function ScaleSection({ character: c, can, place }: { character: Sized; can: Can; /** Their place on this step. */ place: number | null }) {
  const state = useScale(c.id);
  const own = SCALES[stepOf(c.scale)];
  return (
    <section id="scale" className="scroll-mt-24" data-testid="scale-section">
      <h2 className="mb-3 text-3xl">Scale</h2>
      <div className="space-y-3 rounded-md bg-card p-4">
        <ScaleBadge scale={c.scale} />
        <p>{own.does}</p>
        {place && (
          <p className="text-sm">
            <strong className="num">#{place}</strong> among everybody on this step.
          </p>
        )}
        {own.leverage > 0 && (
          <p className="text-sm text-muted-foreground">
            Against somebody a step bigger, {c.name} starts with <span className="num font-bold text-foreground">{own.leverage}</span> leverage.
          </p>
        )}
        {c.restraint && (
          <p className="text-sm">
            <strong>{RESTRAINTS[c.restraint].label}.</strong> <span className="text-muted-foreground">{RESTRAINTS[c.restraint].does}</span>
          </p>
        )}
        {c.ask && (
          <div className="space-y-3 border-t pt-3" data-testid="scale-ask">
            <p>
              <strong>{scaleName(c.ask.scale)}</strong> was asked for, and waits for a moderator.
            </p>
            {c.ask.why && <p className="text-sm [overflow-wrap:anywhere] whitespace-pre-line text-muted-foreground">{c.ask.why}</p>}
            {can.decide && <DecideScale id={c.id} name={c.name} asked={c.ask.scale} now={c.scale} usual={c.usual} admin={can.admin} />}
            {can.ask && (
              <Button variant="ghost" size="sm" disabled={state.pending} onClick={() => void state.send("POST", { action: "withdraw" }, () => "Request taken back")}>
                Take it back
              </Button>
            )}
            <FormError>{state.error}</FormError>
          </div>
        )}
        {(can.ask || can.restrain || can.set) && (
          <div className="flex flex-wrap gap-2 border-t pt-3">
            {can.ask && !c.ask && <Ask key={`ask-${c.scale}`} c={c} />}
            {can.restrain && <Restrain key={`restrain-${c.restraint}`} c={c} />}
            {can.set && <SetScale key={`set-${c.scale}-${c.restraint}`} c={c} admin={can.admin} />}
          </div>
        )}
      </div>
    </section>
  );
}
