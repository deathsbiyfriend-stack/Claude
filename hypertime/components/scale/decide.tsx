"use client";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import type { Usual } from "@/lib/scale/canon";
import { ALL_SCALES, beyondPlayers, scaleName } from "@/lib/scale/rules";
import { Field, FormError, selectClass } from "../field";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

/** Yes, no, or something in between, to somebody who asked for another scale. */
export function DecideScale({ id, name, asked, now, usual, admin }: { id: string; name: string; asked: number; now: number; usual: Usual | null; admin: boolean }) {
  const router = useRouter();
  const key = useId();
  const { run, pending, error } = useRequest();
  const [scale, setScale] = useState(asked);
  const [reason, setReason] = useState("");
  const decide = (action: "GRANT" | "DENY") =>
    run(async () => {
      const { coins } = await api<{ coins: number }>(`/api/characters/${id}/scale`, { method: "PATCH", json: { action, scale: action === "GRANT" ? scale : null, asked, reason } });
      toast.success(action === "GRANT" ? `${name} is ${scaleName(scale)} now` : `${name} stays ${scaleName(now)}`, { description: coins > 0 ? `You earned ${coins} coins for deciding.` : undefined });
      router.refresh();
    });
  const choices = ALL_SCALES.filter((s) => s !== now && (admin || !beyondPlayers(s)));
  return (
    <div className="space-y-3" data-testid="decide-scale">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field id={`${key}-scale`} label="Make them" hint={usual ? `${usual.as} is usually ${scaleName(usual.scale)}` : "Not on the built-in list"}>
          <select id={`${key}-scale`} value={scale} onChange={(e) => setScale(Number(e.target.value))} className={selectClass} aria-describedby={`${key}-scale-note`}>
            {choices.map((s) => (
              <option key={s} value={s}>
                {scaleName(s)}
                {s === asked ? " (asked for)" : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field id={`${key}-reason`} label="A word about it" hint="Needed for a no. Their player reads it.">
          <Input id={`${key}-reason`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoComplete="off" aria-describedby={`${key}-reason-note`} />
        </Field>
      </div>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="gold" disabled={pending} onClick={() => void decide("GRANT")}>
          Make them {scaleName(scale)}
        </Button>
        <Button size="sm" variant="outline" disabled={pending || reason.trim().length < 3} onClick={() => void decide("DENY")}>
          No, they stay {scaleName(now)}
        </Button>
      </div>
    </div>
  );
}
