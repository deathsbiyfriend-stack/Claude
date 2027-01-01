import Link from "@/components/link";
import type { Queue } from "@/lib/moderation-queue";
import { readWeaknesses, weaknessLine } from "@/lib/powers";
import { isRestraint, RESTRAINTS } from "@/lib/scale/rules";
import { Portrait } from "../avatar";
import { EmptyState } from "../page-header";
import { DecideScale } from "../scale/decide";
import { ScaleBadge } from "../scale/badge";
import { TimeAgo } from "../time-ago";

/** Players who think somebody of theirs is bigger or smaller than they are now. */
export function ScaleDesk({ requests, viewer }: { requests: Queue["scales"]; viewer: { id: string; admin: boolean } | null }) {
  if (requests.length === 0) return <EmptyState title="Nobody is asking for another scale">Players ask from their character&rsquo;s page. One yes is enough.</EmptyState>;
  return (
    <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {requests.map((r) => {
        const name = r.alias || r.name;
        return (
          <li key={`${r.id}:${r.scaleAsk}`} className="space-y-4 rounded-md bg-card p-5" data-testid="scale-request">
            <div className="flex gap-4">
              <Portrait src={r.portraitUrl} name={name} className="w-16 shrink-0 self-start" sizes="64px" />
              <div className="min-w-0">
                <h2 className="text-2xl leading-tight [overflow-wrap:anywhere]">
                  <Link href={`/characters/${r.id}`} className="hover:underline">
                    {name}
                  </Link>
                </h2>
                <p className="mt-1 flex flex-wrap items-center gap-2">
                  <ScaleBadge scale={r.stats.scale} /> <span className="text-sm text-muted-foreground">to</span> <ScaleBadge scale={r.scaleAsk} />
                </p>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {r.isNpc ? "An NPC of" : r.kind === "CANON" ? "Canon, played by" : "Original, played by"} {r.user.username}, asked <TimeAgo date={r.scaleAskAt} />
                </p>
              </div>
            </div>
            <dl className="space-y-3 [&_dd]:[overflow-wrap:anywhere] [&_dt]:text-sm [&_dt]:text-muted-foreground">
              <div>
                <dt>Why</dt>
                <dd className="whitespace-pre-line">{r.scaleAskWhy || "They did not say."}</dd>
              </div>
              <div>
                <dt>On the sheet now</dt>
                <dd>{[`${r.stats.total} points`, ...readWeaknesses(r.weaknesses).map(weaknessLine), ...(isRestraint(r.restraint) ? [RESTRAINTS[r.restraint].label] : [])].join(". ")}</dd>
              </div>
            </dl>
            <details>
              <summary className="cursor-pointer font-semibold hover:underline">Read their story</summary>
              <p className="mt-2 max-h-72 overflow-y-auto whitespace-pre-line text-muted-foreground [overflow-wrap:anywhere]">{r.backstory}</p>
            </details>
            {r.userId === viewer?.id && !viewer.admin ? (
              <p className="rounded-md border border-input px-4 py-3">This one is yours, so somebody else has to decide.</p>
            ) : (
              <DecideScale id={r.id} name={name} asked={r.scaleAsk} now={r.stats.scale} usual={r.usual} admin={Boolean(viewer?.admin)} />
            )}
          </li>
        );
      })}
    </ul>
  );
}
