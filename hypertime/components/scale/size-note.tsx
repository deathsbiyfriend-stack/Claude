import { listOf } from "@/lib/nemesis/words";
import { mismatchLines, type Mismatch, type Tool } from "@/lib/scale/match";
import { SCALE } from "@/lib/scale/rules";
import { cn } from "@/lib/utils";
import Link from "../link";
import { ScaleBars } from "./badge";

/** Before a fight between people of different sizes: what it means, and whether the smaller side has anything for it. */
export function SizeNote({ match, tools, className }: { match: Mismatch | null; /** What the smaller side has on their sheets. Left out where nobody has looked. */ tools?: Tool[] | null; className?: string }) {
  if (!match) return null;
  const { big, small, gap } = match;
  const [first, second] = mismatchLines(match);
  const bare = tools && tools.length === 0 && gap > SCALE.one;
  return (
    <div className={cn("sc-strip flex flex-col gap-x-4 gap-y-2 rounded-r-sm sm:flex-row py-3 pr-4 pl-3.5", className)} data-tone={bare ? "out" : "through"} data-testid="size-note">
      <span className="flex shrink-0 items-end gap-1.5 self-start text-3xl">
        <ScaleBars scale={small.scale} />
        <ScaleBars scale={big.scale} />
      </span>
      <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
        <p className="font-bold">{first}</p>
        <p>
          {second}{" "}
          <Link href="/rules#scale" className="inline-link">
            How scales work
          </Link>
        </p>
        {tools && tools.length > 0 && <p>What gets through: {listOf(tools.slice(0, 4).map((t) => `${t.attack} of ${t.who} (${t.why})`))}.</p>}
        {bare && <p className="font-semibold text-crimson-ink">Nobody on that side has an attack that {big.name} is weak to, or an equalizer. All they have is leverage and a plan.</p>}
      </div>
    </div>
  );
}
