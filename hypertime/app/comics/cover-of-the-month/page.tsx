import type { Metadata } from "next";
import { CoverBallot, LetterBallot } from "@/components/comics/ballot";
import { ComicCover } from "@/components/comics/cover";
import { Shelves } from "@/components/comics/shelves";
import Link from "@/components/link";
import { PageHeader } from "@/components/page-header";
import { monthName } from "@/lib/comics/kinds";
import { ballot, type Winner } from "@/lib/comics/read";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Cover of the Month", description: "Vote for the best cover and the best letter of the month." };

const whole = "outline-none after:absolute after:inset-0 after:z-10 after:rounded-md focus-visible:after:ring-4 focus-visible:after:ring-ring";
const votes = (n: number) => `${n} ${n === 1 ? "vote" : "votes"}`;

export default async function CoverOfTheMonth() {
  const viewer = await getViewer();
  const [covers, letters] = await Promise.all([ballot(viewer, "COVER"), ballot(viewer, "LETTER")]);
  const [champion, ...wall] = covers.past;
  return (
    <div className="page space-y-16 pb-16">
      <div>
        <PageHeader title="Cover of the Month" className="pb-3">You have one vote a month for a cover, and one for a letter. The votes are counted when the month is over.</PageHeader>
        <Shelves here="/comics/cover-of-the-month" />
      </div>

      {champion && (
        <section className="cx-champion" aria-label={`The winner of ${monthName(champion.month)}`} data-testid="champion">
          {champion.cover ? <ComicCover cover={champion.cover} title={champion.title} sizes="260px" className="w-52 shrink-0 shadow-2xl sm:w-64" /> : null}
          <div>
            <p className="text-lg font-bold">{monthName(champion.month)}</p>
            <h2 className="display text-4xl [overflow-wrap:anywhere] sm:text-6xl">{champion.runId ? <Link href={`/comics/runs/${champion.runId}`} className="hover:underline">{champion.title}</Link> : champion.title}</h2>
            <p className="mt-3 text-xl font-semibold">
              Cover by {champion.username}, with {votes(champion.votes)}
            </p>
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-5 text-3xl">Covers in the running for {monthName(covers.month)}</h2>
        {covers.covers.length === 0 ? <p className="rounded-md bg-card p-5 text-muted-foreground">No covers yet. Every cover of a comic on the rack takes part, until it has won once.</p> : <CoverBallot ballot={covers} signedIn={!!viewer} />}
      </section>

      <section id="letters" className="scroll-mt-20">
        <h2 className="mb-5 text-3xl">Letter of the Month</h2>
        {letters.letters.length === 0 ? <p className="rounded-md bg-card p-5 text-muted-foreground">No letters yet. Every letter that is printed on a letters page takes part, until it has won once.</p> : <LetterBallot ballot={letters} signedIn={!!viewer} />}
      </section>

      {(wall.length > 0 || letters.past.length > 0) && (
        <section>
          <h2 className="mb-5 text-3xl">The wall</h2>
          {wall.length > 0 && (
            <ul className="mb-8 grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-5 lg:grid-cols-8">
              {wall.map((w) => (
                <li key={w.id} className="relative">
                  {w.cover ? <ComicCover cover={w.cover} title={w.title} sizes="140px" className="shadow-md" /> : <div className="grid aspect-[2/3] place-items-center rounded-sm bg-card p-2 text-center text-sm text-muted-foreground">Off the shelves</div>}
                  <p className="mt-2 text-sm font-bold text-gold-ink">{monthName(w.month)}</p>
                  <p className="leading-tight font-bold [overflow-wrap:anywhere]">{w.runId ? <Link href={`/comics/runs/${w.runId}`} className={whole}>{w.title}</Link> : w.title}</p>
                  <p className="text-sm text-muted-foreground">{w.username}</p>
                </li>
              ))}
            </ul>
          )}
          {letters.past.length > 0 && (
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {letters.past.map((w) => (
                <Letter key={w.id} winner={w} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

const Letter = ({ winner: w }: { winner: Winner }) => (
  <li className="cx-paper rounded-md p-5">
    <p className="font-bold">
      Letter of the Month, {monthName(w.month)}
    </p>
    {w.letter && <p className="mt-2 line-clamp-5 font-(family-name:--font-prose) leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{w.letter}</p>}
    <p className="mt-2 text-sm font-semibold">
      {w.username}, to {w.runId ? <Link href={`/comics/runs/${w.runId}#letters`} className="underline underline-offset-2">{w.title}</Link> : w.title}. {votes(w.votes)[0].toUpperCase() + votes(w.votes).slice(1)}
    </p>
  </li>
);
