import Link from "@/components/link";
import { cn } from "@/lib/utils";

const SHELVES = [
  ["/rack", "The rack"],
  ["/comics/reading-orders", "Reading orders"],
  ["/comics/weave", "Continuity Weave"],
  ["/rack/back-issues", "Back issues"],
  ["/comics/trades", "Trades"],
  ["/comics/cover-of-the-month", "Cover of the Month"],
  ["/registry/first-appearances", "First appearances"],
  ["/registry/no-prizes", "No-Prizes"],
] as const;

/** The other places comics are, under the sign of the rack. */
export function Shelves({ here }: { here: (typeof SHELVES)[number][0] | "/rack/newsstand" }) {
  return (
    <nav aria-label="Comics" className="mt-3 -mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-1 sm:w-auto sm:flex-wrap">
        {SHELVES.map(([href, label]) => (
          <li key={href}>
            <Link href={href} aria-current={here === href ? "page" : undefined} className={cn("block rounded-md border border-transparent px-3 py-1.5 font-semibold whitespace-nowrap hover:bg-accent", here === href && "border-gold bg-accent")}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
