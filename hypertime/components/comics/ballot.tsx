"use client";
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/client";
import { issueName, VARIANTS } from "@/lib/comics/kinds";
import type { Ballot } from "@/lib/comics/read";
import { cn } from "@/lib/utils";
import { ComicCover } from "./cover";

/** One vote a month for a cover and one for a letter. It can move until the month is over. */
function useVote(kind: "cover" | "letter", first: string | null, signedIn: boolean) {
  const router = useRouter();
  const [voted, setVoted] = useState(first);
  const [busy, setBusy] = useState(false);
  const vote = async (id: string) => {
    if (!signedIn) return router.push("/login?next=/comics/cover-of-the-month");
    setBusy(true);
    try {
      const got = await api<{ voted: string | null }>(`/api/comics/${kind}-of-month/vote`, { json: { [`${kind}Id`]: id } });
      setVoted(got.voted);
      toast.success(got.voted ? "Your vote is in. You can move it until the month is over." : "You took your vote back.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return { voted, busy, vote };
}
const VoteButton = ({ on, own, busy, onVote, name }: { on: boolean; own: boolean; busy: boolean; onVote: () => void; name: string }) =>
  own ? (
    <p className="text-sm text-muted-foreground">It is yours</p>
  ) : (
    <Button size="sm" variant={on ? "gold" : "outline"} aria-pressed={on} disabled={busy} onClick={onVote} aria-label={on ? `Take back your vote for ${name}` : `Vote for ${name}`}>
      {on && <Check aria-hidden />} {on ? "Your vote" : "Vote"}
    </Button>
  );

export function CoverBallot({ ballot, signedIn }: { ballot: Ballot; signedIn: boolean }) {
  const { voted, busy, vote } = useVote("cover", ballot.voted, signedIn);
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
      {ballot.covers.map((c) => {
        const name = c.number ? issueName(c.run.title, c.number) : c.run.title;
        const on = voted === c.cover.id;
        return (
          <li key={c.cover.id} className="flex flex-col" data-testid="ballot-cover">
            <Link href={`/comics/runs/${c.run.id}`} className={cn("block rounded-sm outline-none focus-visible:ring-4 focus-visible:ring-ring", on && "ring-4 ring-gold")}>
              <ComicCover cover={c.cover} title={c.run.title} number={c.number ?? undefined} finish={c.finish ?? undefined} sizes="(min-width: 1024px) 220px, 45vw" className="shadow-md" />
              <span className="mt-2 block leading-tight font-bold [overflow-wrap:anywhere]">{name}</span>
            </Link>
            <p className="mb-2 text-sm text-muted-foreground">
              {c.type && `${VARIANTS[c.type].name} cover, `}
              {c.type ? "by" : "By"} {c.by}
            </p>
            <div className="mt-auto">
              <VoteButton on={on} own={c.own} busy={busy} onVote={() => void vote(c.cover.id)} name={`the cover of ${name}`} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function LetterBallot({ ballot, signedIn }: { ballot: Ballot; signedIn: boolean }) {
  const { voted, busy, vote } = useVote("letter", ballot.voted, signedIn);
  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {ballot.letters.map((l) => {
        const on = voted === l.id;
        return (
          <li key={l.id} className={cn("flex flex-col overflow-hidden rounded-md bg-card", on && "ring-4 ring-gold")} data-testid="ballot-letter">
            <div className="cx-paper flex-1 p-5 sm:p-6">
            {l.subject && <h3 className="text-xl [overflow-wrap:anywhere]">{l.subject}</h3>}
            <p className="mt-1.5 line-clamp-[10] font-(family-name:--font-prose) leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{l.body}</p>
            <p className="mt-3 text-sm font-semibold">
              {l.author.username}, to{" "}
              <Link href={`/comics/runs/${l.run.id}#letters`} className="underline underline-offset-2">
                {l.run.title}
              </Link>
            </p>
            </div>
            <div className="px-5 py-3 sm:px-6">
              <VoteButton on={on} own={l.own} busy={busy} onVote={() => void vote(l.id)} name={`the letter by ${l.author.username}`} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
