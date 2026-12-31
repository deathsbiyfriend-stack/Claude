"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { api, paidNote, useRequest } from "@/lib/client";
import type { Queue } from "@/lib/moderation-queue";
import { immunityLine, isDamageType, readResistances, readWeaknesses, resistanceLine, weaknessLine } from "@/lib/powers";
import { Portrait } from "../avatar";
import { Field, FormError } from "../field";
import { EmptyState } from "../page-header";
import { TimeAgo } from "../time-ago";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { useViewer } from "../viewer-context";

type Request = Queue["immunities"][number];

/** Requests for an immunity. The first yes waits here for a second, from somebody else. */
export function ImmunityDesk({ requests }: { requests: Request[] }) {
  if (requests.length === 0) return <EmptyState title="Nobody is asking for an immunity">Players ask from their character’s page. Two of you have to agree to each one.</EmptyState>;
  return (
    <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {requests.map((r) => (
        <Item key={`${r.id}:${r.status}`} request={r} />
      ))}
    </ul>
  );
}

function Item({ request: r }: { request: Request }) {
  const router = useRouter();
  const viewer = useViewer();
  const { run, pending, error } = useRequest();
  const [reason, setReason] = useState("");
  const name = r.character.alias || r.character.name;
  const second = r.status === "GRANTED";
  const stuck = r.character.userId === viewer?.id ? "This one is yours, so two other people have to decide." : r.grantedBy?.id === viewer?.id ? "You said yes. Somebody else has to confirm it." : null;
  const decide = (action: "GRANT" | "DENY") =>
    run(async () => {
      const { status, coins } = await api<{ status: string; coins?: number }>(`/api/immunity/${r.id}`, { json: { action, reason: reason || undefined } });
      toast.success(status === "GRANTED" ? "One yes. It needs a second from somebody else." : status === "ACTIVE" ? `${name} is on the registry` : "Turned down", paidNote({ coins }));
      router.refresh();
    });

  return (
    <li className="space-y-4 rounded-md bg-card p-5">
      <div className="flex gap-4">
        <Portrait src={r.character.portraitUrl} name={name} className="w-16 shrink-0 self-start" sizes="64px" />
        <div className="min-w-0">
          <h2 className="text-2xl leading-tight [overflow-wrap:anywhere]">
            <Link href={`/characters/${r.character.id}`} className="hover:underline">
              {name}
            </Link>
          </h2>
          <p className="font-semibold text-gold-ink">{immunityLine(r.kind === "type" && isDamageType(r.subject) ? { kind: "type", type: r.subject } : { kind: "source", source: r.subject })}</p>
          <p className="text-sm text-muted-foreground">
            Asked by {r.character.user.username}, <TimeAgo date={r.createdAt} />
          </p>
        </div>
      </div>
      <dl className="space-y-3 [&_dd]:[overflow-wrap:anywhere] [&_dt]:text-sm [&_dt]:text-muted-foreground">
        <div>
          <dt>Why</dt>
          <dd className="whitespace-pre-line">{r.reason}</dd>
        </div>
        <div>
          <dt>In return, weak to {r.weakness}</dt>
          <dd>{r.weaknessReason}</dd>
        </div>
        <div>
          <dt>On the sheet now</dt>
          <dd>{[...readWeaknesses(r.character.weaknesses).map(weaknessLine), ...readResistances(r.character.resistances).map(resistanceLine)].join(". ")}</dd>
        </div>
      </dl>
      {second && <p className="font-semibold">{r.grantedBy?.username ?? "Somebody"} said yes. One more and it takes effect.</p>}
      {stuck ? (
        <p className="rounded-md border border-input px-4 py-3">{stuck}</p>
      ) : (
        <>
          <Field id={`immunity-${r.id}`} label="Comment" hint="Needed when you turn it down. The player sees it.">
            <Textarea id={`immunity-${r.id}`} value={reason} rows={2} onChange={(e) => setReason(e.target.value)} aria-describedby={`immunity-${r.id}-note`} />
          </Field>
          <FormError>{error}</FormError>
          <div className="flex flex-wrap gap-2">
            <Button disabled={pending} onClick={() => decide("GRANT")}>
              {second ? "Confirm (2 of 2)" : "Say yes (1 of 2)"}
            </Button>
            <Button variant="destructive" disabled={pending} onClick={() => decide("DENY")}>
              Turn down
            </Button>
          </div>
        </>
      )}
    </li>
  );
}
