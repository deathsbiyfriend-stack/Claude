"use client";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import { api, ClientError, useRequest } from "@/lib/client";
import { sizeOf } from "@/lib/scale/gap";
import { PLAIN_SCALE, SCALE, scaleName } from "@/lib/scale/rules";
import { Chip } from "../combat/parts";
import { Field, FormError, selectClass } from "../field";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { ScaleBars } from "./badge";

type Shifted = { characterId: string; name: string; scale?: number; shift?: number; shiftNote?: string | null };
const WORDS: Record<number, string> = { [SCALE.shifts[0]]: "Two steps smaller", [SCALE.shifts[1]]: "One step smaller", 0: "As on their sheet", [SCALE.shifts[2]]: "One step bigger" };

/** How big somebody is in this fight, and what the staff made of it. */
export const SizeChips = ({ of }: { of: Shifted }) => (
  <>
    <Chip title={of.shift ? `${scaleName(of.scale ?? PLAIN_SCALE)} on their sheet` : "Their scale"}>
      <ScaleBars scale={sizeOf(of)} className="mr-1.5 text-[0.8rem]" />
      {scaleName(sizeOf(of))}
    </Chip>
    {Boolean(of.shift) && (
      <Chip tone={of.shift! > 0 ? "good" : "bad"} title="The staff decided this, for this fight only">
        {of.shiftNote}: {WORDS[of.shift!].toLowerCase()}
      </Chip>
    )}
  </>
);

/** For the staff, while a fight is on: a red sun, a power dampener or an amplifier, for one person and this fight only. */
export function ShiftTool({ encounterId, fighters }: { encounterId: string; fighters: Shifted[] }) {
  const router = useRouter();
  const id = useId();
  const { run, pending, error } = useRequest();
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState(fighters[0]?.characterId ?? "");
  const now = fighters.find((f) => f.characterId === who);
  const [shift, setShift] = useState<number>(SCALE.shifts[1]);
  const [note, setNote] = useState("");
  const [bad, setBad] = useState<string>();
  // One from before there were scales plays on without them.
  if (fighters.every((f) => f.scale === undefined)) return null;
  if (!open)
    return (
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        Change somebody&rsquo;s size (staff)
      </Button>
    );
  return (
    <form
      className="w-full space-y-3"
      data-testid="shift-tool"
      onSubmit={(e) => {
        e.preventDefault();
        setBad(undefined);
        void run(async () => {
          try {
            await api(`/api/fights/${encounterId}/shift`, { json: { characterId: who, shift, note } });
          } catch (e) {
            if (e instanceof ClientError) setBad(e.fields.note);
            throw e;
          }
          toast.success(`${now?.name}: ${WORDS[shift].toLowerCase()}`);
          setOpen(false);
          setNote("");
          router.refresh();
        });
      }}
    >
      <p>
        <strong>For this fight only.</strong> <span className="text-muted-foreground">A red sun, a dampener, a source of power: something in the scene that makes somebody smaller or bigger than they are.</span>
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field id={`${id}-who`} label="Who">
          <select id={`${id}-who`} value={who} onChange={(e) => setWho(e.target.value)} className={selectClass}>
            {fighters.map((f) => (
              <option key={f.characterId} value={f.characterId}>
                {f.name}
              </option>
            ))}
          </select>
        </Field>
        <Field id={`${id}-shift`} label="How much">
          <select id={`${id}-shift`} value={shift} onChange={(e) => setShift(Number(e.target.value))} className={selectClass}>
            {[...SCALE.shifts, 0].sort((a, b) => a - b).map((s) => (
              <option key={s} value={s}>
                {WORDS[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field id={`${id}-note`} label="What it is" hint={shift === 0 ? "Not needed" : "Everybody sees this on them"} error={bad}>
          <Input id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder="A red sun" autoComplete="off" disabled={shift === 0} aria-describedby={`${id}-note-note`} />
        </Field>
      </div>
      <FormError>{bad ? null : error}</FormError>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "One moment" : "Change it"}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
          Never mind
        </Button>
      </div>
    </form>
  );
}
