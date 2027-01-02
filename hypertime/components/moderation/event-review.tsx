import { TriangleAlert } from "lucide-react";
import Link from "@/components/link";
import type { EventQueue } from "@/lib/timeline/read";
import { fixedPointWarning } from "@/lib/timeline/stream";
import { PlaceLine } from "../atlas/place-line";
import { Story } from "../story";
import { MiniSpine } from "../timeline/mini-spine";
import { Faces } from "../timeline/node";

/** An event as its writer sent it in, and the place on the line it asks for. */
export function EventReview({ event: e }: { event: EventQueue[number] }) {
  return (
    <div className="space-y-7">
      <div>
        {e.dateLabel && <p className="mb-1.5 font-semibold text-muted-foreground">{e.dateLabel}</p>}
        <h2 className="display text-4xl [overflow-wrap:anywhere]">{e.title}</h2>
      </div>
      {e.lastRequest && (
        <div className="rounded-md border border-gold/60 bg-gold/10 px-4 py-3">
          <p className="font-bold">It was sent back before, with this</p>
          <p className="mt-0.5 whitespace-pre-line">{e.lastRequest}</p>
        </div>
      )}
      <Story>{e.description}</Story>
      {e.fixedPoints.length > 0 && (
        <p className="flex gap-3 rounded-md border border-gold/60 bg-gold/10 px-4 py-3" data-testid="fixed-warning">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-gold-ink" aria-hidden />
          <span>
            {fixedPointWarning(e.fixedPoints)}
          </span>
        </p>
      )}
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        <section>
          <h3 className="mb-2.5 text-lg">Where it goes</h3>
          <MiniSpine era={e.era} before={e.before} after={e.after} title={e.title} fixed={e.type === "FIXED_POINT"} />
        </section>
        {(e.characters.length > 0 || e.thread || e.causedBy || e.place) && (
          <dl className="space-y-4">
            {e.characters.length > 0 && (
              <div>
                <dt className="mb-1.5 text-sm text-muted-foreground">Characters</dt>
                <dd className="flex flex-wrap gap-2">
                  {e.characters.map((c) => (
                    <Link key={c.id} href={`/characters/${c.id}`} className="flex items-center gap-2.5 rounded-md bg-card py-1.5 pr-3.5 pl-1.5 font-bold hover:bg-accent">
                      <Faces faces={[c]} size={26} />
                      {c.name}
                    </Link>
                  ))}
                </dd>
              </div>
            )}
            {e.place && (
              <div>
                <dt className="mb-0.5 text-sm text-muted-foreground">Where</dt>
                <dd>
                  <PlaceLine place={e.place} className="font-bold" />
                </dd>
              </div>
            )}
            {e.causedBy && (
              <div>
                <dt className="mb-0.5 text-sm text-muted-foreground">Caused by</dt>
                <dd>
                  <Link href={`/timeline#event-${e.causedBy.id}`} className="inline-link font-bold">
                    {e.causedBy.title}
                  </Link>
                </dd>
              </div>
            )}
            {e.thread && (
              <div>
                <dt className="mb-0.5 text-sm text-muted-foreground">Told in</dt>
                <dd>
                  <Link href={`/threads/${e.thread.id}`} className="inline-link font-bold">
                    {e.thread.title}
                  </Link>
                </dd>
              </div>
            )}
          </dl>
        )}
      </div>
    </div>
  );
}
