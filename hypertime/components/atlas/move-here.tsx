"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { MyPlace } from "@/lib/atlas/presence";
import { whereLine } from "@/lib/atlas/rules";
import { api, useRequest } from "@/lib/client";
import { Face } from "./face";
import type { Moved } from "./whereabouts";

type Props = { mine: MyPlace[]; regionId: string; pinId?: string; name: string; onMoved: () => unknown; size?: "sm" | "default" };
/** Whoever somebody can send to a place, with one press each. */
export function MoveHere({ mine, regionId, pinId, name, onMoved, size = "sm" }: Props) {
  const [open, setOpen] = useState(false);
  const { run, pending, error } = useRequest();
  const elsewhere = mine.filter((m) => m.regionId !== regionId || m.mode === "IN_TRANSIT" || m.mode === "UNKNOWN" || (pinId && m.pinId !== pinId));
  if (elsewhere.length === 0) return null;
  const go = async (id: string, who: string) => {
    const moved = await run(() => api<Moved>(`/api/characters/${id}/presence/move`, { json: { regionId, pinId: pinId ?? null } }));
    if (!moved) return;
    toast.success(`${who} is in ${moved.where.place} now.`);
    setOpen(false);
    await onMoved();
  };
  return (
    <div>
      <Button size={size} variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
        Move somebody here
      </Button>
      {open && (
        <ul className="mt-2 max-h-56 overflow-y-auto rounded-md border bg-popover p-1" aria-label={`Move to ${name}`}>
          {elsewhere.map((m) => (
            <li key={m.id}>
              <button type="button" disabled={pending} className="flex w-full items-center gap-3 rounded-sm px-2 py-1.5 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50" onClick={() => void go(m.id, m.name)}>
                <Face name={m.name} src={m.portraitUrl} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{m.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">{whereLine(m.where)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** The same on a page that comes from the server. */
export function MoveHerePage(props: Omit<Props, "onMoved">) {
  const router = useRouter();
  return <MoveHere {...props} size="default" onMoved={() => router.refresh()} />;
}
