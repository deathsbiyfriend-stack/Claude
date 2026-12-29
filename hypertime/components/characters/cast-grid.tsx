"use client";
import type { ReactNode } from "react";
import Link from "@/components/link";
import type { CardView } from "@/lib/cards/view";
import { Card } from "../cards/card";

/** Supporting cast, each with the card their player made for them. `under` is whatever belongs below one of them. */
export function CastGrid({ cast }: { cast: { view: CardView; under?: ReactNode }[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] sm:gap-x-4" data-testid="cast">
      {cast.map(({ view, under }) => {
        const href = `/characters/${view.id}`;
        return (
          <li key={view.id} className="flex min-w-0 flex-col gap-2.5">
            <Card
              view={view}
              variant="mini"
              px={200}
              className="max-w-none"
              linkPortrait={(portrait) => (
                <Link href={href} tabIndex={-1} aria-hidden>
                  {portrait}
                </Link>
              )}
              linkName={(name) => (
                <Link href={href} className="hover:underline">
                  {name}
                </Link>
              )}
            />
            {under}
          </li>
        );
      })}
    </ul>
  );
}
