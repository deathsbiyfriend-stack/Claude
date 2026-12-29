"use client";
import { Pencil, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { api, useRequest } from "@/lib/client";
import { Ask } from "./ask";

/** Whether an order helped. Everybody but its maker can say so. */
export function HelpfulVote({ id, vote, up, down, may }: { id: string; vote: boolean | null; up: number; down: number; may: boolean }) {
  const router = useRouter();
  const { run, pending } = useRequest();
  const [mine, setMine] = useState(vote);
  const press = (helpful: boolean) => {
    const to = mine === helpful ? null : helpful;
    void run(() => api(`/api/comics/reading-orders/${id}/vote`, { json: { helpful: to } })).then((ok) => {
      if (!ok) return void toast.error("Your vote did not arrive. Try again.");
      setMine(to);
      router.refresh();
    });
  };
  const count = (n: number, was: boolean) => n + (mine === was ? 1 : 0) - (vote === was ? 1 : 0);
  if (!may) return <p className="font-semibold text-muted-foreground">{up === 0 ? "No votes yet" : `${up} ${up === 1 ? "reader says" : "readers say"} this helped`}</p>;
  return (
    <div className="flex items-center gap-2" role="group" aria-label="Did this help?">
      <span className="mr-1 font-semibold">Did it help?</span>
      <Button variant={mine === true ? "default" : "outline"} aria-pressed={mine === true} disabled={pending} onClick={() => press(true)} aria-label={`Yes, ${count(up, true)}`}>
        <ThumbsUp aria-hidden /> {count(up, true)}
      </Button>
      <Button variant={mine === false ? "default" : "outline"} aria-pressed={mine === false} disabled={pending} onClick={() => press(false)} aria-label={`No, ${count(down, false)}`}>
        <ThumbsDown aria-hidden /> {count(down, false)}
      </Button>
    </div>
  );
}

export function OrderTools({ order: o }: { order: { id: string; title: string; isOfficial: boolean; can: { edit: boolean; moderate: boolean } } }) {
  const router = useRouter();
  const { run, pending } = useRequest();
  if (!o.can.edit && !o.can.moderate) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {o.can.moderate && (
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            void run(async () => {
              await api(`/api/comics/reading-orders/${o.id}/official`, { method: "PATCH", json: { official: !o.isOfficial } });
              toast.success(o.isOfficial ? "It is not official any more." : "It is official now, and at the front of the rack.");
              router.refresh();
            })
          }
        >
          {o.isOfficial ? "Not official any more" : "Make it official"}
        </Button>
      )}
      {o.can.edit && (
        <Button asChild variant="outline">
          <Link href={`/comics/reading-orders/${o.id}/edit`}>
            <Pencil aria-hidden /> Edit
          </Link>
        </Button>
      )}
      <DeleteThing name={o.title} at={`/api/comics/reading-orders/${o.id}`} then="/comics/reading-orders" why={!o.can.edit}>
        The list is gone for good. The comics in it stay where they are.
      </DeleteThing>
    </div>
  );
}

export const DeleteThing = ({ name, at, then, why, children }: { name: string; at: string; then: string; /** A moderator says why. */ why?: boolean; children: string }) => (
  <Ask
    trigger={
      <Button variant="outline">
        <Trash2 aria-hidden /> Delete
      </Button>
    }
    title={`Delete ${name}?`}
    field={why ? { label: "Why (its maker sees this)" } : undefined}
    verb="Delete it"
    danger
    no="Keep it"
    act={(reason) => api(`${at}${reason ? `?reason=${encodeURIComponent(reason)}` : ""}`, { method: "DELETE" })}
    done={`${name} is deleted.`}
    then={then}
  >
    {children}
  </Ask>
);
