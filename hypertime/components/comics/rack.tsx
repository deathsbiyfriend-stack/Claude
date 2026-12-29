import type { ReactNode } from "react";
import Link from "@/components/link";
import { RUN_TYPES, RUN_STATUS } from "@/lib/comics/kinds";
import type { RackRun, ReaderIssue } from "@/lib/comics/read";
import { cn } from "@/lib/utils";
import { ComicCover } from "./cover";

/** The wire rack: every comic leans back behind a rail, with its ticket on it. */
export const Rack = ({ children, className, few }: { children: ReactNode; className?: string; /** For a short row next to something else. */ few?: boolean }) => (
  <ul className={cn("cx-rack", className)} data-few={few || undefined}>
    {children}
  </ul>
);

const whole = "outline-none after:absolute after:inset-0 after:z-10 after:rounded-md focus-visible:after:ring-4 focus-visible:after:ring-ring";
export function Slot({ cover, ticket, title, href, children, tone }: { cover: ReactNode; ticket?: ReactNode; title: ReactNode; href: string; children?: ReactNode; tone?: "gold" | "red" | "blue" }) {
  return (
    <li className="cx-slot group" data-testid="slot">
      <span className="cx-lean">{cover}</span>
      <span className="cx-rail" aria-hidden />
      {ticket && (
        <span className="cx-ticket" data-tone={tone}>
          {ticket}
        </span>
      )}
      <div className="px-0.5 pt-3">
        <h3 className="text-lg leading-tight [overflow-wrap:anywhere]">
          <Link href={href} className={whole}>
            {title}
          </Link>
        </h3>
        {children && <div className="mt-1 text-sm leading-snug text-muted-foreground">{children}</div>}
      </div>
    </li>
  );
}

export const RunSlot = ({ run: r, sizes = "(min-width: 1280px) 190px, (min-width: 640px) 25vw, 45vw" }: { run: RackRun; sizes?: string }) => {
  const over = r.status === "COMPLETED" || r.status === "CANCELLED" || r.status === "HIATUS";
  return (
    <Slot
      href={`/comics/runs/${r.id}`}
      title={r.title}
      cover={<ComicCover cover={r.cover} title={r.title} line={r.subtitle} sizes={sizes} />}
      ticket={over ? RUN_STATUS[r.status].name : r.fresh ? (r.issues > 1 && r.latest ? `#${r.latest.issueNumber} just in` : "New") : r.type === "ANNUAL" ? "Giant-size" : `${r.issues} ${r.issues === 1 ? "issue" : "issues"}`}
      tone={over ? undefined : r.fresh ? "red" : r.type === "ANNUAL" || r.type === "EVENT" ? "blue" : "gold"}
    >
      {RUN_TYPES[r.type].name} by {r.owner.username}
      {r.pulling && <span className="block font-semibold text-gold-ink">On your pull list</span>}
    </Slot>
  );
};

/** One issue, when it stands on its own: in a reading order, a pull list, or where somebody stopped. */
export const IssueCover = ({ issue: i, sizes = "96px", className }: { issue: Pick<ReaderIssue, "cover" | "runTitle" | "number" | "title">; sizes?: string; className?: string }) => <ComicCover cover={i.cover} title={i.runTitle} number={i.number} line={i.title} sizes={sizes} className={className} />;
