import type { Metadata } from "next";
import { Portrait } from "@/components/avatar";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { immunityName, immunityRoom, registry } from "@/lib/immunity";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Immunity registry", description: "Every character who is immune to something, and what it cost them." };

const day = (date: Date | null) => (date ? date.toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");

export default async function RegistryPage() {
  const [rows, room] = await Promise.all([registry(), immunityRoom()]);
  return (
    <div className="page pb-16">
      <PageHeader title="Immunity registry">
        Every character who is immune to something, who agreed to it, and what they are weak to in return. {room.taken} of {room.most} {room.most === 1 ? "place is" : "places are"} taken.{" "}
        <Link href="/rules#powers" className="inline-link">
          How immunity works
        </Link>
      </PageHeader>
      {rows.length === 0 ? (
        <EmptyState title="Nobody is immune to anything">Which is how most fights are the most fun.</EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-1.5 lg:grid-cols-2">
          {rows.map((r) => {
            const name = r.character.alias || r.character.name;
            const ended = r.status === "ENDED";
            return (
              <li key={r.id} className={cn("flex gap-4 rounded-md bg-card p-5", ended && "opacity-75")}>
                <Portrait src={r.character.portraitUrl} name={name} className="w-16 shrink-0 self-start" sizes="64px" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-2xl [overflow-wrap:anywhere]">
                    <Link href={`/characters/${r.character.id}`} className="hover:underline">
                      {name}
                    </Link>
                  </h2>
                  <p className={cn("font-semibold", ended ? "line-through" : "text-gold-ink")}>{immunityName(r)}</p>
                  <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 [&_dd]:[overflow-wrap:anywhere] [&_dt]:text-muted-foreground">
                    <dt>Weak to</dt>
                    <dd>{r.weakness}</dd>
                    <dt>Granted by</dt>
                    <dd>{r.grantedBy?.username ?? "Somebody who left"}</dd>
                    <dt>Confirmed by</dt>
                    <dd>{r.reviewedBy?.username ?? "Somebody who left"}</dd>
                    <dt>Since</dt>
                    <dd>{day(r.reviewedAt)}</dd>
                    <dt>Status</dt>
                    <dd>{ended ? `Ended ${day(r.endedAt)}. ${r.endedReason ?? ""}` : "In force"}</dd>
                  </dl>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
