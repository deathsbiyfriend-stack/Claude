"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { api, useRequest } from "@/lib/client";
import type { ComicQueue } from "@/lib/comics/desk";
import { readTime, RUN_TYPES } from "@/lib/comics/kinds";
import { ComicCover, RatingMark } from "../comics/cover";
import { FormError } from "../field";
import { EmptyState } from "../page-header";
import { Story } from "../story";
import { TimeAgo } from "../time-ago";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt className="text-sm text-muted-foreground">{name}</dt>
    <dd className="font-bold [overflow-wrap:anywhere]">{children}</dd>
  </div>
);

/** A whole comic. Its words are on the forum already, so this is about the rating, the blurb and the pictures. */
export function RunReview({ run: r }: { run: ComicQueue["runs"][number] }) {
  return (
    <div className="space-y-7">
      <div className="flex flex-wrap gap-6">
        <ComicCover cover={r.cover} title={r.title} line={r.subtitle} sizes="200px" className="w-48 self-start shadow-lg" />
        <div className="min-w-0 flex-1 basis-64">
          <RatingMark rating={r.codeRating} />
          <h2 className="display mt-2 text-4xl [overflow-wrap:anywhere]">{r.title}</h2>
          {r.subtitle && <p className="mt-1 text-lg font-semibold text-gold-ink">{r.subtitle}</p>}
          <p className="mt-3 max-w-[65ch] text-lg whitespace-pre-line [overflow-wrap:anywhere]">{r.blurb}</p>
          <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
            <Fact name="Kind">{RUN_TYPES[r.type].name}</Fact>
            <Fact name="Issues">{r.issueCount}</Fact>
            <Fact name="Reading it takes">{readTime(r.wordCount).toLowerCase()}</Fact>
            {r.genres.length > 0 && <Fact name="Genres">{r.genres.join(", ")}</Fact>}
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild variant="gold">
              <Link href={`/comics/runs/${r.id}/read`}>Read it</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/comics/runs/${r.id}`}>See its page</Link>
            </Button>
          </div>
          {r.cover?.waiting && <p className="mt-3 text-muted-foreground">The picture on its cover has not been checked yet. If you approve the comic, the cover goes up with it.</p>}
        </div>
      </div>
      <section>
        <h3 className="mb-2 text-xl">Issues</h3>
        <ol className="divide-y divide-border rounded-md border">
          {r.issues.map((i) => (
            <li key={i.id} className="px-4 py-2.5">
              <p className="font-bold [overflow-wrap:anywhere]">
                #{i.issueNumber} {i.title}
              </p>
              <p className="text-sm text-muted-foreground">
                From{" "}
                <Link href={`/threads/${i.thread.id}`} className="inline-link">
                  {i.thread.title}
                </Link>
                . {readTime(i.wordCount)}.
              </p>
              {i.nextIssueTeaser && <p className="mt-1 [overflow-wrap:anywhere]">Next: {i.nextIssueTeaser}</p>}
            </li>
          ))}
        </ol>
      </section>
      {r.soapboxBody && (
        <section>
          <h3 className="mb-2 text-xl">Soapbox{r.soapboxTitle && `: ${r.soapboxTitle}`}</h3>
          <Story>{r.soapboxBody}</Story>
        </section>
      )}
    </div>
  );
}

export const USES: Record<ComicQueue["pictures"][number]["use"], string> = { COVER: "for a cover", SPLASH: "for a splash page", PIN_UP: "for a pin-up", AD: "for a house ad", SOAPBOX: "for the Soapbox", LOGO: "as the logo of an imprint" };
export function PictureReview({ picture: p }: { picture: ComicQueue["pictures"][number] }) {
  return (
    <figure>
      <Image src={p.file} alt={p.alt || "A picture somebody sent in"} width={p.width} height={p.height} sizes="(min-width: 1280px) 640px, 100vw" className="max-h-[72dvh] w-auto max-w-full rounded-md" unoptimized />
      <figcaption className="mt-3 text-lg">
        Sent in {USES[p.use]}.{p.alt && ` It is said to show: ${p.alt}`}
      </figcaption>
    </figure>
  );
}

export function AdReview({ ad: a }: { ad: ComicQueue["ads"][number] }) {
  return (
    <div className="max-w-xl space-y-4">
      <p className="text-muted-foreground">
        An ad inside{" "}
        <Link href={`/comics/runs/${a.run.id}`} className="inline-link">
          {a.run.title}
        </Link>
      </p>
      <h2 className="display text-4xl [overflow-wrap:anywhere]">{a.headline}</h2>
      {a.picture && <Image src={a.picture.file} alt={a.picture.alt || "The picture of the ad"} width={a.picture.width} height={a.picture.height} sizes="560px" className="max-h-96 w-auto max-w-full rounded-md" unoptimized />}
      {a.body && <p className="text-lg whitespace-pre-line [overflow-wrap:anywhere]">{a.body}</p>}
    </div>
  );
}

export function NoPrizeReview({ prize: p }: { prize: ComicQueue["noPrizes"][number] }) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-muted-foreground">
          Found in{" "}
          <Link href={`/comics/runs/${p.run.id}`} className="inline-link">
            {p.run.title}
            {p.issue && ` #${p.issue.issueNumber}`}
          </Link>
        </p>
        <h2 className="display mt-1 text-4xl">Is this a mistake?</h2>
      </div>
      <p className="max-w-[65ch] text-lg whitespace-pre-line [overflow-wrap:anywhere]">{p.description}</p>
      {p.explanation && (
        <section>
          <h3 className="mb-1 text-xl">Why it is not a mistake at all</h3>
          <p className="max-w-[65ch] text-lg whitespace-pre-line [overflow-wrap:anywhere]">{p.explanation}</p>
        </section>
      )}
      <p className="text-muted-foreground">Approve it, and they get the No-Prize: an envelope with nothing in it, and a badge. Deny it when there is no mistake.</p>
    </div>
  );
}

/** Letters that somebody reported. Taking one down tells its writer why. */
export function ReportedLetters({ letters }: { letters: ComicQueue["letters"] }) {
  if (letters.length === 0) return null;
  return (
    <section className="mb-10">
      <h2 className="mb-3 text-2xl">Letters somebody reported</h2>
      <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {letters.map((l) => (
          <Reported key={l.id} letter={l} />
        ))}
      </ul>
    </section>
  );
}
function Reported({ letter: l }: { letter: ComicQueue["letters"][number] }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [reason, setReason] = useState("");
  const [ask, setAsk] = useState(false);
  return (
    <li className="min-w-0 space-y-4 self-start rounded-md bg-card p-5" data-testid="reported-letter">
      <p className="text-sm text-muted-foreground">
        <Link href={`/u/${l.author.username}`} className="font-semibold text-foreground hover:underline">
          {l.author.username}
        </Link>{" "}
        to{" "}
        <Link href={`/comics/runs/${l.run.id}`} className="inline-link">
          {l.run.title}
        </Link>
      </p>
      <div className="rounded-md bg-background px-4 py-3">
        {l.subject && <p className="font-bold [overflow-wrap:anywhere]">{l.subject}</p>}
        <p className="text-lg whitespace-pre-line [overflow-wrap:anywhere]">{l.body}</p>
      </div>
      <p>
        <strong>{l.reportedBy?.username ?? "Somebody"} says:</strong> {l.reportNote} {l.reportedAt && <TimeAgo date={l.reportedAt} className="text-sm text-muted-foreground" />}
      </p>
      <FormError>{error}</FormError>
      {ask ? (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api(`/api/comics/letters/${l.id}?reason=${encodeURIComponent(reason.trim())}`, { method: "DELETE" });
              toast.success("The letter is gone, and its writer knows why.");
              router.refresh();
            });
          }}
        >
          <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} aria-label="Why it has to go" placeholder="Why? Its writer reads this." className="min-w-0 flex-1 basis-56" />
          <Button type="submit" variant="destructive" disabled={pending || reason.trim().length < 3}>
            Take it down
          </Button>
          <Button type="button" variant="ghost" onClick={() => setAsk(false)}>
            Never mind
          </Button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={pending}
            onClick={() =>
              void run(async () => {
                await api(`/api/comics/letters/${l.id}/report`, { method: "DELETE" });
                toast.success("The letter stays.");
                router.refresh();
              })
            }
          >
            It can stay
          </Button>
          <Button variant="destructive" disabled={pending} onClick={() => setAsk(true)}>
            Take it down
          </Button>
        </div>
      )}
    </li>
  );
}

export const NothingFromTheRack = () => <EmptyState title="No comics are waiting">Players who are trusted with comics do not have to wait. Theirs go on the rack at once.</EmptyState>;
